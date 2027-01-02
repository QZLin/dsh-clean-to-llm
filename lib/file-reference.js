/** Hide file-reference guidance in both system sections and runtime reminders. */
import { segmentAgentApply, segmentApply } from './filter.js';
export const name = 'harness-text-off-file-reference';
export const inject = ['systemPrompt', 'agents'];
export function apply(ctx) {
    segmentApply('file-reference')(ctx);
    segmentAgentApply('file-reference')(ctx);
}
//# sourceMappingURL=file-reference.js.map