/**
 * Switch: the runtime-context line `Current DeepSeek Harness Web GUI URL: "…"`
 * (registry context `app:web-surface`).
 * @module @local/harness-text-switch/gui-url
 */
import { type AgentPromptEventContext, type PromptEventContext } from './filter.js';
/** Cordis plugin name. */
export declare const name = "harness-text-off-gui-url";
/** The prompt registry whose assembly this row edits. */
export declare const inject: string[];
/**
 * Register the switch.
 * @param ctx - plugin context with the `systemPrompt` service.
 */
export declare function apply(ctx: PromptEventContext & AgentPromptEventContext): void;
