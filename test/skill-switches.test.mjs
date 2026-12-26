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
  assert.deepEqual(skillPromptOff.removeSkillCatalogMessages([empty, nonEmpty, other]), [nonEmpty, other])
})

test('skill-prompt-off registers a pre-step filter and preserves non-empty decisions', async () => {
  const listeners = []
  const restrictions = []
  const agent = { ctx: { tools: { restrict(filter) {
    restrictions.push(filter)
    return () => { restrictions.push('restored') }
  } } } }
  skillPromptOff.apply({ on(event, listener) { assert.equal(event, 'agent/pre-step'); listeners.push(listener); return () => {} } })
  assert.equal(listeners.length, 1)
  const signal = new AbortController().signal
  const empty = { source: { kind: 'skill-catalog', entries: [] } }
  const other = { source: { kind: 'user' } }
  const result = await listeners[0]({ agent, signal }, async () => ({ kind: 'enter', messages: [empty, other], marker: 'kept' }))
  assert.deepEqual(result, { kind: 'enter', messages: [other], marker: 'kept' })
  assert.deepEqual(restrictions, [{ deny: ['skill'] }])

  const normal = { source: { kind: 'skill-catalog', entries: [{ name: 'office', description: 'Office' }] } }
  await listeners[0]({ agent, signal }, async () => ({ kind: 'enter', messages: [normal] }))
  assert.deepEqual(restrictions, [{ deny: ['skill'] }, 'restored'])
})
