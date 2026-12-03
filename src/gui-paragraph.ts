/**
 * Switch: the system-prompt paragraph "You are interacting with the user
 * through the DeepSeek Harness Web GUI whose URL the runtime context names …"
 * (registry section `app:web-surface`).
 * @module @local/harness-text-switch/gui-paragraph
 */

import { segmentApply, type PromptEventContext } from './filter.js'

/** Cordis plugin name. */
export const name = 'harness-text-off-gui-paragraph'

/** The prompt registry whose assembly this row edits. */
export const inject = ['systemPrompt']

/**
 * Register the switch.
 * @param ctx - plugin context with the `systemPrompt` service.
 */
export function apply(ctx: PromptEventContext): void {
  segmentApply('gui-paragraph')(ctx)
}
