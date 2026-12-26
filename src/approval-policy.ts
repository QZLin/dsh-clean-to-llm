/** Switch the approval policy section out of runtime-context reminders. */
import { segmentAgentApply, segmentApply, type AgentPromptEventContext, type PromptEventContext } from './filter.js'

export const name = 'harness-text-off-approval-policy'
export const inject = ['systemPrompt', 'agents']

export function apply(ctx: PromptEventContext & AgentPromptEventContext): void {
  segmentApply('approval-policy')(ctx)
  segmentAgentApply('approval-policy')(ctx)
}
