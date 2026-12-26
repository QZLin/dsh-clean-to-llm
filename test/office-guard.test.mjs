import assert from 'node:assert/strict'
import test from 'node:test'

import * as officeGuard from '@local/harness-text-switch/office-guard'

/** Collect the guards a plugin registers, as Cordis would. */
function fakeContext() {
  const guards = []
  return {
    guards,
    tools: {
      guard(guard) {
        guards.push(guard)
        return () => {}
      },
    },
  }
}

test('office-guard exports a named Cordis plugin that injects tools', () => {
  assert.equal(officeGuard.name, 'office-off-guard')
  assert.deepEqual([...officeGuard.inject], ['tools'])
  assert.equal(typeof officeGuard.apply, 'function')
})

test('Office tools from dsh 0.2 and dsh 0.3 are refused', () => {
  for (const name of [
    'office_render', 'office_convert', 'office_recalculate',
    'document_render', 'document_convert', 'document_recalculate',
  ]) {
    const reason = officeGuard.officeDenial({ name })
    assert.equal(typeof reason, 'string', name)
    assert.match(reason, /switched off/)
    assert.match(reason, new RegExp(name))
  }
})

test('every other tool is left alone', () => {
  for (const name of ['bash', 'pwsh', 'read', 'skill', 'office', 'office_', 'office_render_extra']) {
    assert.equal(officeGuard.officeDenial({ name }), undefined, name)
  }
})

test('apply registers exactly one guard, and it denies through the tools service', () => {
  const ctx = fakeContext()
  officeGuard.apply(ctx)
  assert.equal(ctx.guards.length, 1)
  assert.equal(ctx.guards[0]({ name: 'office_convert' }), officeGuard.REASON)
  assert.equal(ctx.guards[0]({ name: 'write' }), undefined)
})

test('the denial names the switches so the model can tell the user what to flip', () => {
  assert.match(officeGuard.REASON, /office-kit|officeKit/)
  assert.match(officeGuard.REASON, /document_render/)
  assert.match(officeGuard.REASON, /Plugins/)
})
