/** Hide file-reference guidance in both system sections and runtime reminders. */
import { segmentAgentApply, segmentApply, type AgentPromptEventContext, type PromptEventContext } from './filter.js'

export const name = 'harness-text-off-file-reference'
export const inject = ['systemPrompt', 'agents']

export function apply(ctx: PromptEventContext & AgentPromptEventContext): void {
  segmentApply('file-reference')(ctx)
  segmentAgentApply('file-reference')(ctx)
}
