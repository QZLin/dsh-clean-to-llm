import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'

import * as guiUrl from '@local/harness-text-switch/gui-url'
import * as checkoutPath from '@local/harness-text-switch/checkout-path'
import * as sandboxPolicy from '@local/harness-text-switch/sandbox-policy'
import * as approvalPolicy from '@local/harness-text-switch/approval-policy'
import * as fileReference from '@local/harness-text-switch/file-reference'

// Point this at a separate DSH installation/extraction. No live host, credentials,
// network calls, or changes to the installed runtime are needed.
assert.ok(process.env.DSH_RUNTIME_ROOT, 'Set DSH_RUNTIME_ROOT to a DSH directory containing package.json and node_modules')
const requireRuntime = createRequire(resolve(process.env.DSH_RUNTIME_ROOT, 'package.json'))
const load = name => import(pathToFileURL(requireRuntime.resolve(`@deepseek-ai/${name}`)).href)
const { Context } = await load('cordis')
const { default: Llm, LlmAdapter, createUserMessage } = await load('dsh-llm')
const { default: SessionStore } = await load('dsh-session-store')
const { default: SessionData } = await load('dsh-session-data-persisted')
const { default: Projections } = await load('dsh-session-projection')
const { default: SystemPrompt, renderContextSections, renderPrompt } = await load('dsh-system-prompt')
const { default: Tools } = await load('dsh-tools')
const Native = await load('dsh-tool-registry-native')
const { default: Agents } = await load('dsh-agent')
const { default: AgentLoop } = await load('dsh-agent-loop')

const targets = [
  [guiUrl, 'app:web-surface', 'Current DeepSeek Harness Web GUI URL: "http://gui".'],
  [checkoutPath, 'harness:source', 'Current DeepSeek Harness implementation checkout: "C:\\repo".'],
  [sandboxPolicy, 'sandbox:policy', 'Current DSH file policy: danger-full-access.'],
  [approvalPolicy, 'approval:policy', 'Approval prompts are disabled in this session.'],
  [fileReference, 'context:file-reference', 'Tokens prefixed with @ are paths the user explicitly referenced.'],
]

class RecordingAdapter extends LlmAdapter {
  requests = []
  async resolveModel(provider, model) {
    return { provider, id: model, name: model }
  }
  async *stream(request) {
    this.requests.push(request)
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text: 'ok' }
    yield { type: 'block-end', index: 0, block: { type: 'text', text: 'ok' } }
    yield { type: 'usage', usage: { inputTokens: 1, outputTokens: 1 } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
}

async function harness() {
  const ctx = new Context()
  for (const plugin of [Llm, SessionStore, SessionData, Projections, SystemPrompt, Tools, Native, Agents]) {
    await ctx.plugin(plugin)
  }
  await ctx.plugin(AgentLoop, {})
  const adapter = new RecordingAdapter()
  ctx.llm.registerAdapter(['recording'], adapter)
  let revision = 0
  ctx.systemPrompt.context({ name: 'working-directory:current', order: 0, required: true, text: 'Current working directory: "C:\\workspace".' })
  for (const [, name, text] of targets) {
    ctx.systemPrompt.context({ name, order: 1, text: () => `${text} revision=${revision}` })
  }
  const agent = await ctx.agentLoop.create('reminder-regression', { provider: 'recording', model: 'recording' })
  async function send() {
    const idle = new Promise(resolve => {
      const remove = ctx.on('agent/status', ({ agent: subject, status }) => {
        if (subject === agent && status === 'idle') { remove(); resolve() }
      })
    })
    agent.followup(createUserMessage({ content: [{ type: 'text', text: 'Test runtime context.' }], source: { kind: 'user' } }))
    await idle
    assert.equal(adapter.requests.length > 0, true, 'the real loop must reach the recording adapter')
    return adapter.requests.at(-1)
  }
  return { ctx, agent, adapter, send, change: () => { revision++ } }
}

const latestRuntime = request => request.messages.findLast(message => message.source?.kind === 'runtime-context')
const textOf = message => message?.content.filter(block => block.type === 'text').map(block => block.text).join('\n') ?? ''

test('real DSH request refresh restores blanked contexts and ignores pre-step reminder edits', { timeout: 15000 }, async () => {
  const h = await harness()
  try {
    h.ctx.on('system-prompt/assemble', async (_assembly, _context, next) => {
      const assembly = await next()
      assembly.contexts = assembly.contexts.map(part => part.name === 'app:web-surface' ? { ...part, text: '' } : part)
      return assembly
    })
    h.ctx.on('agent/pre-step', async (_payload, next) => {
      const decision = await next()
      return { ...decision, messages: decision.messages.filter(message => message.source.kind !== 'runtime-context') }
    }, { prepend: true })
    const request = await h.send()
    assert.match(textOf(latestRuntime(request)), /http:\/\/gui/)
  } finally { await h.ctx.fiber.dispose() }
})

for (const [plugin, name, text] of targets) {
  test(`real DSH requests omit ${name} through refresh and restore it after switch disposal`, { timeout: 15000 }, async () => {
    const h = await harness()
    try {
      const fiber = h.ctx.plugin(plugin)
      await fiber
      const assembly = await h.ctx.systemPrompt.assemble({ scope: h.agent, agent: h.agent, session: h.agent.session })
      assert.ok(!renderContextSections(h.ctx.systemPrompt.refreshContext(assembly, { scope: h.agent, agent: h.agent })).some(section => section.name === name))
      for (let turn = 0; turn < 2; turn++) {
        const request = await h.send()
        const reminder = latestRuntime(request)
        assert.ok(!reminder.source.sections.some(section => section.name === name))
        assert.ok(!textOf(reminder).includes(text))
        assert.match(textOf(reminder), /Current working directory/)
        for (const [, otherName, otherText] of targets) if (otherName !== name) assert.ok(textOf(reminder).includes(otherText))
        h.change()
      }
      await fiber.dispose()
      h.change()
      assert.ok(textOf(latestRuntime(await h.send())).includes(text))
    } finally { await h.ctx.fiber.dispose() }
  })
}

test('all five context switches remove the named facts from the final real DSH request', { timeout: 15000 }, async () => {
  const h = await harness()
  try {
    for (const [plugin] of targets) await h.ctx.plugin(plugin)
    const request = await h.send()
    const reminder = latestRuntime(request)
    assert.deepEqual(reminder.source.sections.map(section => section.name), ['working-directory:current'])
    for (const [, , text] of targets) assert.ok(!textOf(reminder).includes(text))
    assert.match(textOf(reminder), /Current working directory/)
  } finally { await h.ctx.fiber.dispose() }
})

test('enabling switches in an existing Session replaces old facts with a filtered latest snapshot', { timeout: 15000 }, async () => {
  const h = await harness()
  try {
    const before = latestRuntime(await h.send())
    for (const [, , text] of targets) assert.ok(textOf(before).includes(text))
    for (const [plugin] of targets) await h.ctx.plugin(plugin)
    const after = latestRuntime(await h.send())
    assert.deepEqual(after.source.sections.map(section => section.name), ['working-directory:current'])
    for (const [, , text] of targets) assert.ok(!textOf(after).includes(text))
    assert.match(textOf(after), /replaces earlier versions/)
  } finally { await h.ctx.fiber.dispose() }
})

test('file-reference also withdraws an admitted system section and restores it after disposal', { timeout: 15000 }, async () => {
  const h = await harness()
  const guidance = 'File-reference system guidance: Tokens prefixed with @ are paths.'
  try {
    h.ctx.systemPrompt.section({ name: 'context:file-reference', order: 1, text: guidance })
    const assemble = () => h.ctx.systemPrompt.assemble({ scope: h.agent, agent: h.agent, session: h.agent.session })
    assert.ok(renderPrompt(await assemble()).includes(guidance))
    await h.send()
    const fiber = h.ctx.plugin(fileReference)
    await fiber
    const filtered = await assemble()
    assert.equal(filtered.sections.find(section => section.name === 'context:file-reference').text, '')
    assert.ok(!renderPrompt(filtered).includes(guidance))
    const request = await h.send()
    assert.ok(!latestRuntime(request).source.sections.some(section => section.name === 'context:file-reference'))
    await fiber.dispose()
    assert.ok(renderPrompt(await assemble()).includes(guidance))
    assert.ok(latestRuntime(await h.send()).source.sections.some(section => section.name === 'context:file-reference'))
  } finally { await h.ctx.fiber.dispose() }
})
