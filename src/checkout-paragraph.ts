/**
 * Switch: the system-prompt paragraph "The runtime context names the DeepSeek
 * Harness implementation checkout …" (registry section `harness:source`).
 * @module @local/harness-text-switch/checkout-paragraph
 */

import { segmentApply, type PromptEventContext } from './filter.js'

/** Cordis plugin name. */
export const name = 'harness-text-off-checkout-paragraph'

/** The prompt registry whose assembly this row edits. */
export const inject = ['systemPrompt']

/**
 * Register the switch.
 * @param ctx - plugin context with the `systemPrompt` service.
 */
export function apply(ctx: PromptEventContext): void {
  segmentApply('checkout-paragraph')(ctx)
}
