import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import * as skillPromptOff from '@local/harness-text-switch/skill-prompt-off'

assert.ok(process.env.DSH_RUNTIME_ROOT, 'Set DSH_RUNTIME_ROOT to a DSH directory containing package.json and node_modules')
const requireRuntime = createRequire(resolve(process.env.DSH_RUNTIME_ROOT, 'package.json'))
const load = name => import(pathToFileURL(requireRuntime.resolve(`@deepseek-ai/${name}`)).href)
const { Context } = await load('cordis')
const { default: Llm, LlmAdapter, createUserMessage } = await load('dsh-llm')
const { default: SessionStore } = await load('dsh-session-store')
const { default: SessionData } = await load('dsh-session-data-persisted')
const { default: Projections } = await load('dsh-session-projection')
const { default: SystemPrompt } = await load('dsh-system-prompt')
const { default: Tools, defineTool } = await load('dsh-tools')
const Native = await load('dsh-tool-registry-native')
const { default: Agents } = await load('dsh-agent')
const { default: AgentLoop } = await load('dsh-agent-loop')
const { default: Skills } = await load('dsh-skill')
const ToolSkill = await load('dsh-tool-skill')

class RecordingAdapter extends LlmAdapter {
  requests = []
  nextCall = undefined
  async resolveModel(provider, model) { return { provider, id: model, name: model } }
  async *stream(request) {
    this.requests.push(request)
    const name = this.nextCall
    this.nextCall = undefined
    if (name !== undefined) {
      const call = { type: 'tool-call', id: `call-${this.requests.length}`, name: 'skill', arguments: JSON.stringify({ name }) }
      yield { type: 'block-start', index: 0, blockType: 'tool-call' }
      yield { type: 'tool-call-delta', index: 0, id: call.id, name: call.name, argumentsDelta: call.arguments }
      yield { type: 'block-end', index: 0, block: call }
      yield { type: 'finish', reason: { kind: 'tool-calls' } }
    } else {
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'text-delta', index: 0, text: 'ok' }
      yield { type: 'block-end', index: 0, block: { type: 'text', text: 'ok' } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    }
  }
}

const sample = { name: 'sample-skill', description: 'A virtual test skill.', source: 'custom', content: 'Follow these sample instructions.' }
const namesOf = request => request.tools.map(tool => tool.name)
const catalogsOf = request => request.messages.filter(message => message.source?.kind === 'skill-catalog')
const resultOf = agent => agent.session.snapshotEvents().findLast(event => event.type === 'tool/result')?.data

async function harness({ enabled = true, config = {}, toolConfig = {} } = {}) {
  const ctx = new Context()
  // Only the working-directory I/O boundary is a fixture; the registry, loader,
  // tool capture, prompt assembly, call guards and agent loop are actual DSH.
  ctx.provide('workingDirectory', { host() { return undefined }, async ensure() { return process.cwd() } })
  for (const plugin of [Llm, SessionStore, SessionData, Projections, SystemPrompt, Tools, Native, Agents, Skills]) await ctx.plugin(plugin)
  await ctx.plugin(AgentLoop, {})
  await ctx.plugin(ToolSkill, toolConfig)
  ctx.tools.register(defineTool({
    name: 'unrelated', description: 'An unrelated test tool.', parameters: {},
    output: { schema: { type: 'object', properties: { ok: { type: 'boolean', required: true } }, additionalProperties: false } },
    async execute() { return { ok: true } },
  }))
  const adapter = new RecordingAdapter()
  ctx.llm.registerAdapter(['recording'], adapter)
  const fiber = enabled ? ctx.plugin(skillPromptOff, config) : undefined
  if (fiber !== undefined) await fiber
  const create = id => ctx.agentLoop.create(id, { provider: 'recording', model: 'recording' })
  const agent = await create('skill-tool-regression')
  async function send(subject = agent, text = 'Test skill declarations.') {
    const count = adapter.requests.length
    const idle = new Promise(resolve => {
      const remove = ctx.on('agent/status', ({ agent: current, status }) => {
        if (current === subject && status === 'idle') { remove(); resolve() }
      })
    })
    subject.followup(createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } }))
    await idle
    assert.ok(adapter.requests.length > count, 'the real loop must reach the adapter on every turn')
    return adapter.requests.at(-1)
  }
  return { ctx, adapter, agent, fiber, create, send }
}

test('stock DSH emits no initial empty catalog but still declares skill', { timeout: 15000 }, async () => {
  const h = await harness({ enabled: false })
  try {
    const request = await h.send()
    assert.deepEqual(catalogsOf(request), [])
    assert.ok(namesOf(request).includes('skill'))
  } finally { await h.ctx.fiber.dispose() }
})

test('an empty registry removes skill from the first and subsequent real requests, retaining other tools', { timeout: 15000 }, async () => {
  const h = await harness()
  try {
    for (let turn = 0; turn < 2; turn++) {
      const request = await h.send()
      assert.deepEqual(namesOf(request), ['unrelated'])
      assert.deepEqual(catalogsOf(request), [])
    }
    assert.match(h.ctx.tools.checkGuards({ name: 'skill', agent: h.agent })?.reason ?? '', /No model-invocable skills/)
    h.adapter.nextCall = sample.name
    await h.send()
    assert.match(JSON.stringify(resultOf(h.agent)), /No model-invocable skills/)
  } finally { await h.ctx.fiber.dispose() }
})

test('adding a skill restores its schema and successful invocation immediately; removing it hides it again', { timeout: 15000 }, async () => {
  const h = await harness()
  try {
    assert.deepEqual(namesOf(await h.send()), ['unrelated'])
    const remove = h.ctx.skills.register(sample)
    h.adapter.nextCall = sample.name
    await h.send()
    assert.ok(namesOf(h.adapter.requests.at(-2)).includes('skill'))
    assert.equal(resultOf(h.agent)?.error, undefined)
    assert.match(JSON.stringify(resultOf(h.agent)), /Follow these sample instructions/)
    assert.ok(catalogsOf(h.adapter.requests.at(-2)).at(-1).source.entries.some(entry => entry.name === sample.name))
    remove()
    assert.deepEqual(namesOf(await h.send()), ['unrelated'])
  } finally { await h.ctx.fiber.dispose() }
})

test('user-only skills do not declare skill but explicit invocation content survives', { timeout: 15000 }, async () => {
  const h = await harness()
  try {
    h.ctx.skills.register({ ...sample, invocation: { modelInvocable: false, userInvocable: true } })
    const request = await h.send(h.agent, `/${sample.name}\nFollow this skill.`)
    assert.deepEqual(namesOf(request), ['unrelated'])
    assert.ok(request.messages.some(message => message.source?.kind === 'skill-invocation'))
  } finally { await h.ctx.fiber.dispose() }
})

test('incomplete empty discovery keeps the warning and does not wrongly withdraw skill', { timeout: 15000 }, async () => {
  const h = await harness()
  try {
    h.ctx.skills.registerProvider(() => ({ name: 'incomplete-test', async list() { return { candidates: [], complete: false } }, async get() { return undefined } }))
    const request = await h.send()
    assert.ok(namesOf(request).includes('skill'))
    assert.equal(catalogsOf(request).at(-1).source.incomplete, true)
  } finally { await h.ctx.fiber.dispose() }
})

test('model skill availability stays isolated between agents', { timeout: 15000 }, async () => {
  const h = await harness()
  try {
    const other = await h.create('skill-agent-with-skill')
    await other.ctx.inject(['skills'], scoped => { scoped.skills.register(sample) })
    assert.deepEqual(namesOf(await h.send()), ['unrelated'])
    assert.ok(namesOf(await h.send(other)).includes('skill'))
    assert.deepEqual(namesOf(await h.send()), ['unrelated'])
  } finally { await h.ctx.fiber.dispose() }
})

test('a scoped switch affects only its agent and restores assemble on unload', { timeout: 15000 }, async () => {
  const h = await harness({ enabled: false })
  try {
    const other = await h.create('skill-agent-unfiltered')
    const scoped = h.agent.ctx.plugin(skillPromptOff)
    await scoped
    assert.deepEqual(namesOf(await h.send()), ['unrelated'])
    assert.ok(namesOf(await h.send(other)).includes('skill'))
    await scoped.dispose()
    assert.ok(namesOf(await h.send()).includes('skill'))
    assert.equal(h.ctx.tools.checkGuards({ name: 'skill', agent: h.agent }), undefined)
  } finally { await h.ctx.fiber.dispose() }
})

test('exact exclusions can mirror the tool-skill instance without a first empty catalog', { timeout: 15000 }, async () => {
  const h = await harness({ config: { excludedSkills: [sample.name] }, toolConfig: { excludedSkills: [sample.name] } })
  try {
    h.ctx.skills.register(sample)
    const request = await h.send()
    assert.deepEqual(namesOf(request), ['unrelated'])
    assert.deepEqual(catalogsOf(request), [])
  } finally { await h.ctx.fiber.dispose() }
})
