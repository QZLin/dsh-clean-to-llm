/**
 * Switch: the runtime-context line `Current DeepSeek Harness Web GUI URL: "…"`
 * (registry context `app:web-surface`).
 * @module @local/harness-text-switch/gui-url
 */

import { segmentAgentApply, segmentApply, type AgentPromptEventContext, type PromptEventContext } from './filter.js'

/** Cordis plugin name. */
export const name = 'harness-text-off-gui-url'

/** The prompt registry whose assembly this row edits. */
export const inject = ['systemPrompt', 'agents']

/**
 * Register the switch.
 * @param ctx - plugin context with the `systemPrompt` service.
 */
export function apply(ctx: PromptEventContext & AgentPromptEventContext): void {
  segmentApply('gui-url')(ctx)
  segmentAgentApply('gui-url')(ctx)
}
