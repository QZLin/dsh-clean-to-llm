/** Hide file-reference guidance in both system sections and runtime reminders. */
import { type AgentPromptEventContext, type PromptEventContext } from './filter.js';
export declare const name = "harness-text-off-file-reference";
export declare const inject: string[];
export declare function apply(ctx: PromptEventContext & AgentPromptEventContext): void;
