/**
 * Switch: the system-prompt paragraph "The runtime context names the DeepSeek
 * Harness implementation checkout …" (registry section `harness:source`).
 * @module @local/harness-text-switch/checkout-paragraph
 */
import { type PromptEventContext } from './filter.js';
/** Cordis plugin name. */
export declare const name = "harness-text-off-checkout-paragraph";
/** The prompt registry whose assembly this row edits. */
export declare const inject: string[];
/**
 * Register the switch.
 * @param ctx - plugin context with the `systemPrompt` service.
 */
export declare function apply(ctx: PromptEventContext): void;
