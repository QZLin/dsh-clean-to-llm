/**
 * Switch: the system-prompt paragraph "You are interacting with the user
 * through the DeepSeek Harness Web GUI whose URL the runtime context names …"
 * (registry section `app:web-surface`).
 * @module @local/harness-text-switch/gui-paragraph
 */
import { type PromptEventContext } from './filter.js';
/** Cordis plugin name. */
export declare const name = "harness-text-off-gui-paragraph";
/** The prompt registry whose assembly this row edits. */
export declare const inject: string[];
/**
 * Register the switch.
 * @param ctx - plugin context with the `systemPrompt` service.
 */
export declare function apply(ctx: PromptEventContext): void;
