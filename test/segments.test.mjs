import assert from 'node:assert/strict'
import test from 'node:test'

import * as checkoutParagraph from '@local/harness-text-switch/checkout-paragraph'
import * as checkoutPath from '@local/harness-text-switch/checkout-path'
import * as guiParagraph from '@local/harness-text-switch/gui-paragraph'
import * as guiUrl from '@local/harness-text-switch/gui-url'

const MODULES = { guiParagraph, checkoutParagraph, guiUrl, checkoutPath }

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
      assert.equal(event, 'system-prompt/assemble')
      listeners.push(listener)
      return () => {}
    },
  }
}

/** Mount one module and run its listeners over a fresh assembly. */
function run(module) {
  const ctx = fakeContext()
  module.apply(ctx)
  assert.equal(ctx.listeners.length, 1, `${module.name} must register exactly one listener`)
  const value = assembly()
  return ctx.listeners.reduce(
    (previous, listener) => previous.then(target => listener(target, {}, async () => target)),
    Promise.resolve(value),
  )
}

const names = parts => parts.map(part => part.name)

test('each subpath exports a named Cordis plugin that injects systemPrompt', () => {
  for (const [key, module] of Object.entries(MODULES)) {
    assert.equal(typeof module.name, 'string', key)
    assert.deepEqual([...module.inject], ['systemPrompt'], key)
    assert.equal(typeof module.apply, 'function', key)
    assert.match(module.name, /^harness-text-off-/)
  }
  const pluginNames = Object.values(MODULES).map(module => module.name)
  assert.equal(new Set(pluginNames).size, 4, 'plugin names must be unique')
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
  assert.equal(ctx.listeners.length, 4)
  const result = await ctx.listeners.reduce(
    (previous, listener) => previous.then(target => listener(target, {}, async () => target)),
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
  const result = await ctx.listeners[0](empty, {}, async () => empty)
  assert.deepEqual(result, { sections: [], contexts: [] })

  const kept = assembly()
  kept.sections[3].text = 'verbatim wording the plugin must not edit'
  const same = await ctx.listeners[0](kept, {}, async () => kept)
  assert.equal(same.contexts[2].text, 'Current Web GUI URL: "…".')
  assert.equal(same.sections[0].text, 'You are an AI agent powered by DeepSeek Harness.')
})
