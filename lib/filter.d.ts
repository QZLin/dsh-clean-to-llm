/**
 * Drop one named contribution from the prompt assembly `system-prompt/assemble`
 * hands to waterfall listeners.
 *
 * `@deepseek-ai/dsh-harness-dev-context` (the built-in `harness-dev-context`
 * row of `@deepseek-ai/dsh-web-app`) contributes exactly four entries: two
 * system-prompt sections and two runtime-context entries. This module blanks
 * sections and removes contexts by name, touching nothing else so each text
 * can be switched off on its own.
 *
 * Keeping a named section with empty text matters on dsh 0.3: omitting a
 * previously admitted section leaves its old instructions in the Session,
 * while an explicit empty section records that those instructions no longer
 * apply. dsh 0.2 drops empty text when it renders the prompt, so the same
 * presentation remains compatible there.
 * Contexts must instead be removed: dsh refreshes every retained context from
 * its provider immediately before sending a request, restoring blanked text
 * and replacing pre-step runtime-context reminders with the refreshed value.
 *
 * Name filtering is used rather than text matching: the section and context
 * names are stable registry keys, while the wording after the value in the
 * legacy paragraphs belongs to a module the switch must not edit.
 * @module @local/harness-text-switch
 */
/** A prompt section or runtime-context entry as it reaches the waterfall. */
export interface NamedPromptPart {
    readonly name: string;
    readonly text?: string;
    readonly interpolate?: boolean;
}
/** The mutable presentation the assembly waterfall passes and returns. */
export interface PromptPresentation {
    sections: NamedPromptPart[];
    contexts: NamedPromptPart[];
}
/** A pre-step message carrying dsh's structured runtime-context snapshot. */
export interface RuntimeContextMessage {
    readonly source?: unknown;
    readonly content: readonly {
        readonly type: string;
        readonly text?: string;
    }[];
    readonly [key: string]: unknown;
}
/** What one switch removes: a section name, a context name, or both. */
export interface SegmentRule {
    readonly section?: string;
    readonly context?: string;
}
/**
 * The four switchable texts, keyed by the row that owns them.
 *
 * `gui-paragraph` and `gui-url` come from the `app:web-surface` registrations;
 * `checkout-paragraph` and `checkout-path` from the `harness:source` ones.
 */
export declare const SEGMENTS: {
    readonly 'gui-paragraph': {
        readonly section: "app:web-surface";
    };
    readonly 'checkout-paragraph': {
        readonly section: "harness:source";
    };
    readonly 'gui-url': {
        readonly context: "app:web-surface";
    };
    readonly 'checkout-path': {
        readonly context: "harness:source";
    };
    readonly 'sandbox-policy': {
        readonly context: "sandbox:policy";
    };
    readonly 'approval-policy': {
        readonly context: "approval:policy";
    };
    readonly 'file-reference': {
        readonly section: "context:file-reference";
        readonly context: "context:file-reference";
    };
};
/** One of the independently switchable text names. */
export type SegmentName = keyof typeof SEGMENTS;
/**
 * Blank named sections and remove named contexts, preserving the other parts.
 * @param presentation - the assembly to edit.
 * @param rule - the section to blank and/or context to remove.
 * @returns the same object, for the waterfall's return value.
 */
export declare function removeSegment(presentation: PromptPresentation, rule: SegmentRule): PromptPresentation;
/**
 * Remove one named runtime-context contribution from its `<system-reminder>`
 * message while retaining the other contributions and the snapshot framing.
 * The structured `source.sections` names are the authority; message wording is
 * used only to preserve dsh's existing intro line.
 */
export declare function removeRuntimeContextSegment<T extends RuntimeContextMessage>(message: T, name: string): T;
/** The slice of the Cordis context this plugin uses. */
export interface PromptEventContext {
    /** Register a waterfall listener; Cordis disposes it with the plugin fiber. */
    on(event: 'system-prompt/assemble', listener: (assembly: PromptPresentation, context: unknown, next: () => Promise<PromptPresentation>) => Promise<PromptPresentation>): () => void;
}
/** The agent pre-step event used to filter runtime-context system reminders. */
export interface AgentPromptEventContext {
    on(event: 'agent/pre-step', listener: (payload: {
        readonly messages: RuntimeContextMessage[];
    }, next: () => Promise<{
        readonly kind: string;
        readonly messages?: RuntimeContextMessage[];
        readonly [key: string]: unknown;
    }>) => Promise<{
        readonly kind: string;
        readonly messages?: RuntimeContextMessage[];
        readonly [key: string]: unknown;
    }>, options?: {
        readonly prepend?: boolean;
    }): () => void;
}
/**
 * Build the Cordis `apply` of one switch.
 *
 * The listener runs after `next()` and edits the contributed arrays in place.
 * Complete-section restoration and runtime-context suppression happen outside
 * the waterfall; the later request refresh re-evaluates retained contexts but
 * does not re-add these optional context registrations once removed.
 * @param segment - which of the four texts this row switches.
 * @returns an `apply` function taking the plugin context.
 */
export declare function segmentApply(segment: SegmentName): (ctx: PromptEventContext) => void;
/** Register the runtime-context half of a line switch when it owns a context. */
export declare function segmentAgentApply(segment: SegmentName): (ctx: AgentPromptEventContext) => void;
