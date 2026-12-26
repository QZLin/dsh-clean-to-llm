/** Switch the approval policy section out of runtime-context reminders. */
import { type AgentPromptEventContext, type PromptEventContext } from './filter.js';
export declare const name = "harness-text-off-approval-policy";
export declare const inject: string[];
export declare function apply(ctx: PromptEventContext & AgentPromptEventContext): void;
