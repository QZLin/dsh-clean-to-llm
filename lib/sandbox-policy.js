/** Switch the sandbox policy section out of runtime-context reminders. */
import { segmentAgentApply, segmentApply } from './filter.js';
export const name = 'harness-text-off-sandbox-policy';
export const inject = ['systemPrompt', 'agents'];
export function apply(ctx) {
    segmentApply('sandbox-policy')(ctx);
    segmentAgentApply('sandbox-policy')(ctx);
}
//# sourceMappingURL=sandbox-policy.js.map