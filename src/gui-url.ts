/**
 * Switch: the runtime-context line `Current DeepSeek Harness Web GUI URL: "…"`
 * (registry context `app:web-surface`).
 * @module @local/harness-text-switch/gui-url
 */

import { segmentApply, type PromptEventContext } from './filter.js'

/** Cordis plugin name. */
export const name = 'harness-text-off-gui-url'

/** The prompt registry whose assembly this row edits. */
export const inject = ['systemPrompt']

/**
 * Register the switch.
 * @param ctx - plugin context with the `systemPrompt` service.
 */
export function apply(ctx: PromptEventContext): void {
  segmentApply('gui-url')(ctx)
}
