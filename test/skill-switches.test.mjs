import assert from 'node:assert/strict'
import test from 'node:test'

import * as aclSkillOff from '@local/harness-text-switch/acl-skill-off'
import * as skillPromptOff from '@local/harness-text-switch/skill-prompt-off'

test('acl-skill-off exports a named skills plugin with a non-invocable shadow candidate', async () => {
  assert.equal(aclSkillOff.name, 'sandbox-acl-skill-off')
  assert.deepEqual([...aclSkillOff.inject], ['skills'])
  assert.equal(aclSkillOff.DISABLED_CANDIDATE.name, 'diagnose-windows-sandbox-acl')
  assert.deepEqual(aclSkillOff.DISABLED_CANDIDATE.invocation, { modelInvocable: false, userInvocable: false })
  assert.equal(aclSkillOff.DISABLED_CANDIDATE.rank, 0)

  const providers = []
  aclSkillOff.apply({ skills: { registerProvider(create) { providers.push(create()); return () => {} } } })
  assert.equal(providers.length, 1)
  assert.deepEqual(await providers[0].list(), [aclSkillOff.DISABLED_CANDIDATE])
  assert.equal(await providers[0].get(), undefined)
})

test('skill-prompt-off removes only empty skill catalogs', () => {
  const empty = { source: { kind: 'skill-catalog', entries: [] } }
  const nonEmpty = { source: { kind: 'skill-catalog', entries: [{ name: 'office', description: 'Office' }] } }
  const other = { source: { kind: 'user' } }
  const incomplete = { source: { kind: 'skill-catalog', entries: [], incomplete: true } }
  assert.deepEqual(skillPromptOff.removeSkillCatalogMessages([empty, nonEmpty, other, incomplete]), [nonEmpty, other, incomplete])
})

function fixture(config = {}) {
  const listeners = new Map()
  const disposers = []
  const guards = []
  const lookups = []
  let snapshot = { skills: [], complete: true }
  const agent = { session: {} }
  const ctx = {
    systemPrompt: { async assemble(context = {}) {
      const result = { tools: [{ name: 'skill' }, { name: 'read' }], marker: 'preserved' }
      await listeners.get('system-prompt/assemble')({}, context, async () => ({}))
      return result
    } },
    skills: { async snapshot(lookup) { lookups.push(lookup); return snapshot } },
    workingDirectory: { host() { return undefined }, async ensure() { return '/workspace' } },
    tools: { guard(listener) { guards.push(listener); return () => {} } },
    get() { return undefined },
    effect(callback) { disposers.push(callback()); },
    on(event, listener) { listeners.set(event, listener); return () => {} },
  }
  const original = ctx.systemPrompt.assemble
  skillPromptOff.apply(ctx, config)
  return { ctx, agent, guards, listeners, lookups, original, setSnapshot(value) { snapshot = value }, dispose() { for (const dispose of disposers) dispose() } }
}

test('skill-prompt-off removes skill from completed declarations even when no catalog message was emitted', async () => {
  assert.deepEqual([...skillPromptOff.inject], ['agents', 'systemPrompt', 'skills', 'tools', 'workingDirectory'])
  const h = fixture()
  const result = await h.ctx.systemPrompt.assemble({ agent: h.agent })
  assert.deepEqual(result, { tools: [{ name: 'read' }], marker: 'preserved' })
  assert.equal(h.lookups[0].scope, h.agent)
  assert.equal(h.lookups[0].cwd, '/workspace')
  assert.match(h.guards[0]({ name: 'skill', agent: h.agent }).reason, /No model-invocable skills/)
  assert.equal(h.guards[0]({ name: 'read', agent: h.agent }), undefined)
  assert.equal(h.guards[0]({ name: 'skill', agent: { session: {} } }), undefined)

  h.setSnapshot({ skills: [{ name: 'sample', invocation: { modelInvocable: true } }], complete: true })
  assert.equal((await h.ctx.systemPrompt.assemble({ agent: h.agent })).tools[0].name, 'skill')
  assert.equal(h.guards[0]({ name: 'skill', agent: h.agent }), undefined)
  h.dispose()
  assert.equal(h.ctx.systemPrompt.assemble, h.original)
})

test('skill-prompt-off preserves incomplete discovery and does not treat user-only skills as model-invocable', async () => {
  const h = fixture()
  h.setSnapshot({ skills: [], complete: false })
  assert.equal((await h.ctx.systemPrompt.assemble({ agent: h.agent })).tools[0].name, 'skill')
  h.setSnapshot({ skills: [{ name: 'user-only', invocation: { modelInvocable: false } }], complete: true })
  assert.deepEqual((await h.ctx.systemPrompt.assemble({ agent: h.agent })).tools, [{ name: 'read' }])
  h.setSnapshot({ skills: [], complete: false })
  assert.equal((await h.ctx.systemPrompt.assemble({ agent: h.agent })).tools[0].name, 'skill')
  assert.equal(h.guards[0]({ name: 'skill', agent: h.agent }), undefined)
})

test('skill-prompt-off respects exact exclusions and preserves unrelated schemas on disposal', async () => {
  const h = fixture({ excludedSkills: ['sample'] })
  h.setSnapshot({ skills: [{ name: 'sample', invocation: { modelInvocable: true } }], complete: true })
  assert.deepEqual((await h.ctx.systemPrompt.assemble({ agent: h.agent })).tools, [{ name: 'read' }])
  h.dispose()
  assert.equal(h.guards[0]({ name: 'skill', agent: h.agent }), undefined)
  assert.equal((await h.ctx.systemPrompt.assemble({ agent: h.agent })).tools[0].name, 'skill')
})

test('skill-prompt-off filters pre-step catalogs without depending on them for tool state', async () => {
  const h = fixture()
  const signal = new AbortController().signal
  const empty = { source: { kind: 'skill-catalog', entries: [] } }
  const other = { source: { kind: 'user' } }
  const listener = h.listeners.get('agent/pre-step')
  const result = await listener({ agent: h.agent, signal }, async () => ({ kind: 'enter', messages: [empty, other], marker: 'kept' }))
  assert.deepEqual(result, { kind: 'enter', messages: [other], marker: 'kept' })
  const normal = { source: { kind: 'skill-catalog', entries: [{ name: 'office', description: 'Office' }] } }
  assert.deepEqual(await listener({ agent: h.agent, signal }, async () => ({ kind: 'enter', messages: [normal] })), { kind: 'enter', messages: [normal] })
})
