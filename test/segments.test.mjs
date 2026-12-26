import assert from 'node:assert/strict'
import test from 'node:test'

import * as checkoutParagraph from '@local/harness-text-switch/checkout-paragraph'
import * as checkoutPath from '@local/harness-text-switch/checkout-path'
import * as guiParagraph from '@local/harness-text-switch/gui-paragraph'
import * as guiUrl from '@local/harness-text-switch/gui-url'
import * as sandboxPolicy from '@local/harness-text-switch/sandbox-policy'
import * as approvalPolicy from '@local/harness-text-switch/approval-policy'
import { removeRuntimeContextSegment } from '../lib/filter.js'

const MODULES = { guiParagraph, checkoutParagraph, guiUrl, checkoutPath, sandboxPolicy, approvalPolicy }

/** An assembly shaped like the real one: extra contributors on both sides. */
const assembly = () => ({
  sections: [
    { name: 'harness:identity', text: 'You are an AI agent powered by DeepSeek Harness.' },
    { name: 'deployment:persona-prefix', text: 'You are a coding agent.' },
    { name: 'harness:source', text: 'The runtime context names the checkout.' },
    { name: 'app:web-surface', text: 'You are interacting through the Web GUI.' },
  ],
  contexts: [
    { name: 'working-directory:current', text: 'Working directory: /tmp' },
    { name: 'harness:source', text: 'Current checkout: "…".' },
    { name: 'app:web-surface', text: 'Current Web GUI URL: "…".' },
  ],
})

/** Collect the listeners a plugin registers, as Cordis would. */
function fakeContext() {
  const listeners = []
  return {
    listeners,
    on(event, listener) {
      assert.ok(event === 'system-prompt/assemble' || event === 'agent/pre-step')
      listeners.push({ event, listener })
      return () => {}
    },
  }
}

/** Mount one module and run its listeners over a fresh assembly. */
function run(module) {
  const ctx = fakeContext()
  module.apply(ctx)
  const listeners = ctx.listeners.filter(entry => entry.event === 'system-prompt/assemble')
  const value = assembly()
  return listeners.reduce(
    (previous, entry) => previous.then(target => entry.listener(target, {}, async () => target)),
    Promise.resolve(value),
  )
}

const names = parts => parts.map(part => part.name)

test('each subpath exports a named Cordis plugin that injects systemPrompt', () => {
  for (const [key, module] of Object.entries(MODULES)) {
    assert.equal(typeof module.name, 'string', key)
    const wantsAgent = key === 'guiUrl' || key === 'checkoutPath' || key === 'sandboxPolicy' || key === 'approvalPolicy'
    assert.deepEqual([...module.inject], wantsAgent ? ['systemPrompt', 'agents'] : ['systemPrompt'], key)
    assert.equal(typeof module.apply, 'function', key)
    assert.match(module.name, /^harness-text-off-/)
  }
  const pluginNames = Object.values(MODULES).map(module => module.name)
  assert.equal(new Set(pluginNames).size, 6, 'plugin names must be unique')
})

test('gui-paragraph blanks only the app:web-surface section', async () => {
  const result = await run(guiParagraph)
  assert.deepEqual(names(result.sections), ['harness:identity', 'deployment:persona-prefix', 'harness:source', 'app:web-surface'])
  assert.equal(result.sections[3].text, '')
  assert.deepEqual(names(result.contexts), ['working-directory:current', 'harness:source', 'app:web-surface'])
})

test('checkout-paragraph blanks only the harness:source section', async () => {
  const result = await run(checkoutParagraph)
  assert.deepEqual(names(result.sections), ['harness:identity', 'deployment:persona-prefix', 'harness:source', 'app:web-surface'])
  assert.equal(result.sections[2].text, '')
  assert.deepEqual(names(result.contexts), ['working-directory:current', 'harness:source', 'app:web-surface'])
})

test('gui-url blanks only the app:web-surface context', async () => {
  const result = await run(guiUrl)
  assert.deepEqual(names(result.sections), ['harness:identity', 'deployment:persona-prefix', 'harness:source', 'app:web-surface'])
  assert.deepEqual(names(result.contexts), ['working-directory:current', 'harness:source', 'app:web-surface'])
  assert.equal(result.contexts[2].text, '')
})

test('checkout-path blanks only the harness:source context', async () => {
  const result = await run(checkoutPath)
  assert.deepEqual(names(result.sections), ['harness:identity', 'deployment:persona-prefix', 'harness:source', 'app:web-surface'])
  assert.deepEqual(names(result.contexts), ['working-directory:current', 'harness:source', 'app:web-surface'])
  assert.equal(result.contexts[1].text, '')
})

test('all four together leave every other contribution in order', async () => {
  const ctx = fakeContext()
  for (const module of Object.values(MODULES)) module.apply(ctx)
  const promptListeners = ctx.listeners.filter(entry => entry.event === 'system-prompt/assemble')
  assert.equal(promptListeners.length, 6)
  const result = await promptListeners.reduce(
    (previous, entry) => previous.then(target => entry.listener(target, {}, async () => target)),
    Promise.resolve(assembly()),
  )
  assert.deepEqual(names(result.sections), ['harness:identity', 'deployment:persona-prefix', 'harness:source', 'app:web-surface'])
  assert.deepEqual(names(result.contexts), ['working-directory:current', 'harness:source', 'app:web-surface'])
  assert.equal(result.sections[2].text, '')
  assert.equal(result.sections[3].text, '')
  assert.equal(result.contexts[1].text, '')
  assert.equal(result.contexts[2].text, '')
})

test('an absent entry is not an error, and untouched text is never rewritten', async () => {
  const ctx = fakeContext()
  guiParagraph.apply(ctx)
  const empty = { sections: [], contexts: [] }
  const result = await ctx.listeners[0].listener(empty, {}, async () => empty)
  assert.deepEqual(result, { sections: [], contexts: [] })

  const kept = assembly()
  kept.sections[3].text = 'verbatim wording the plugin must not edit'
  const same = await ctx.listeners[0].listener(kept, {}, async () => kept)
  assert.equal(same.contexts[2].text, 'Current Web GUI URL: "…".')
  assert.equal(same.sections[0].text, 'You are an AI agent powered by DeepSeek Harness.')
})

test('URL and checkout-path switches filter their structured runtime-context reminders', () => {
  const message = {
    content: [{ type: 'text', text: '<system-reminder>\nThe following information describes your current session:\n\nCurrent checkout: "/repo".\n\nCurrent Web GUI URL: "http://gui".\n\nOther fact.\n</system-reminder>' }],
    source: {
      kind: 'runtime-context', form: 'snapshot', sections: [
        { name: 'harness:source', text: 'Current checkout: "/repo".' },
        { name: 'app:web-surface', text: 'Current Web GUI URL: "http://gui".' },
        { name: 'other', text: 'Other fact.' },
      ],
    },
  }
  const withoutGui = removeRuntimeContextSegment(message, 'app:web-surface')
  assert.equal(withoutGui.source.sections.map(section => section.name).join(','), 'harness:source,other')
  assert.match(withoutGui.content[0].text, /Current checkout/)
  assert.doesNotMatch(withoutGui.content[0].text, /Web GUI URL/)
  const withoutCheckout = removeRuntimeContextSegment(message, 'harness:source')
  assert.equal(withoutCheckout.source.sections.map(section => section.name).join(','), 'app:web-surface,other')
  assert.doesNotMatch(withoutCheckout.content[0].text, /Current checkout/)
  assert.match(withoutCheckout.content[0].text, /Web GUI URL/)
})
