/**
 * Switch: the runtime-context line `Current DeepSeek Harness implementation
 * checkout: "…"` (registry context `harness:source`).
 * @module @local/harness-text-switch/checkout-path
 */

import { segmentAgentApply, segmentApply, type AgentPromptEventContext, type PromptEventContext } from './filter.js'

/** Cordis plugin name. */
export const name = 'harness-text-off-checkout-path'

/** The prompt registry whose assembly this row edits. */
export const inject = ['systemPrompt', 'agents']

/**
 * Register the switch.
 * @param ctx - plugin context with the `systemPrompt` service.
 */
export function apply(ctx: PromptEventContext & AgentPromptEventContext): void {
  segmentApply('checkout-path')(ctx)
  segmentAgentApply('checkout-path')(ctx)
}
