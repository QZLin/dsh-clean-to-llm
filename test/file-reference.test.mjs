import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

import * as fileReference from '@local/harness-text-switch/file-reference'

const target = 'context:file-reference'
const guidance = 'Tokens prefixed with @ are paths the user explicitly referenced.'

function mount() {
  const listeners = new Map()
  fileReference.apply({
    on(event, listener, options) {
      listeners.set(event, listener)
      if (event === 'agent/pre-step') assert.deepEqual(options, { prepend: true })
      return () => {}
    },
  })
  return listeners
}

function snapshot(sections) {
  return {
    role: 'user',
    source: { kind: 'runtime-context', form: 'snapshot', sections, revision: 3 },
    content: [{ type: 'text', text: `<system-reminder>\nThis snapshot replaces earlier versions.\n\n${sections.map(part => part.text).join('\n\n')}\n</system-reminder>` }],
  }
}

test('file-reference blanks all matching sections and removes contexts before refresh', async () => {
  const listeners = mount()
  const other = { name: 'other', text: 'Keep this verbatim.' }
  const presentation = {
    sections: [other, { name: target, text: guidance, interpolate: true }, { name: target, text: guidance }],
    contexts: [{ name: target, text: guidance }, other, { name: target, text: guidance }],
  }
  const result = await listeners.get('system-prompt/assemble')({}, {}, async () => presentation)
  assert.equal(result, presentation)
  assert.deepEqual(result.sections, [other, { name: target, text: '', interpolate: true }, { name: target, text: '' }])
  assert.deepEqual(result.contexts, [other])
  assert.equal(result.sections[0], other)
})

test('file-reference filters structured system-reminders while preserving unrelated facts and user text', async () => {
  const listeners = mount()
  const reminder = snapshot([
    { name: 'working-directory:current', text: 'Current working directory: C:\\workspace.' },
    { name: target, text: guidance },
    { name: 'other', text: 'Keep this fact.' },
  ])
  reminder.content.push({ type: 'image', url: 'unchanged' })
  const user = { source: { kind: 'user' }, content: [{ type: 'text', text: `Read @src/index.ts. ${guidance}\n<system-reminder>user quotation</system-reminder>` }] }
  const decision = { kind: 'continue', messages: [user, reminder], metadata: 'keep' }
  const result = await listeners.get('agent/pre-step')({}, async () => decision)
  assert.equal(result.messages[0], user)
  assert.equal(result.metadata, 'keep')
  const filtered = result.messages[1]
  assert.deepEqual(filtered.source.sections.map(part => part.name), ['working-directory:current', 'other'])
  assert.equal(filtered.source.revision, 3)
  assert.match(filtered.content[0].text, /^<system-reminder>\nThis snapshot replaces earlier versions\./)
  assert.match(filtered.content[0].text, /Current working directory/)
  assert.match(filtered.content[0].text, /Keep this fact/)
  assert.doesNotMatch(filtered.content[0].text, /Tokens prefixed/)
  assert.equal(filtered.content[1], reminder.content[1])
  assert.equal(reminder.source.sections.length, 3, 'do not mutate logged snapshots')
})

test('an empty filtered snapshot explicitly retires earlier runtime context', async () => {
  const result = await mount().get('agent/pre-step')({}, async () => ({
    kind: 'continue', messages: [snapshot([{ name: target, text: guidance }])],
  }))
  assert.deepEqual(result.messages[0].source.sections, [])
  assert.match(result.messages[0].content[0].text, /Earlier runtime-context snapshots no longer apply/)
  assert.doesNotMatch(result.messages[0].content[0].text, /Tokens prefixed/)
})

test('absent guidance, rejected steps and decisions without messages are unchanged', async () => {
  const listener = mount().get('agent/pre-step')
  const unrelated = snapshot([{ name: 'other', text: 'Keep.' }])
  const result = await listener({}, async () => ({ kind: 'continue', messages: [unrelated] }))
  assert.equal(result.messages[0], unrelated)
  for (const decision of [{ kind: 'reject', messages: [snapshot([{ name: target, text: guidance }])] }, { kind: 'continue' }]) {
    assert.equal(await listener({}, async () => decision), decision)
  }
})

test('the file-reference switch is bundled with both localized labels', () => {
  const patch = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8')
  assert.match(patch, /id: harness-text-off-file-reference\s+name: '@local\/harness-text-switch\/file-reference'/)
  for (const language of ['en', 'zh']) {
    const locale = JSON.parse(readFileSync(new URL(`../locale/file-reference/${language}.json`, import.meta.url), 'utf8'))
    assert.ok(locale.meta.title)
    assert.match(locale.meta.description, /context:file-reference/)
  }
})
