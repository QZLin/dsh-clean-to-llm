/**
 * Hide dsh's skill-discovery reminder when the current catalog has no usable
 * skills. dsh's `tool-skill` publishes this as a user message with source kind
 * `skill-catalog`; removing only empty catalogs keeps the prompt free of skill
 * text when no skill is enabled while preserving normal catalogs and explicit
 * `<skill_content>` loads. Observe the actual registry, not catalog messages:
 * dsh deliberately omits the first complete empty catalog. Filter the completed
 * assembly, not just pre-step: its tool declarations were already captured.
 *
 * @module @local/harness-text-switch/skill-prompt-off
 */
/** Cordis plugin name. */
export declare const name = "skill-prompt-off-when-empty";
/** Services needed for scoped discovery, final declarations, and call guards. */
export declare const inject: string[];
interface PromptMessage {
    readonly source: unknown;
}
interface SkillAgent {
    readonly session: object;
}
interface SkillSummary {
    readonly name: string;
    readonly invocation: {
        readonly modelInvocable: boolean;
    };
    readonly resourceBase?: {
        readonly kind: string;
        readonly host?: string;
    };
}
interface AssemblyContext {
    readonly agent?: SkillAgent;
    readonly signal?: CancellationSignal;
}
interface CompletedAssembly {
    tools: {
        readonly name: string;
        readonly [key: string]: unknown;
    }[];
    readonly [key: string]: unknown;
}
interface SystemPromptService {
    assemble(context?: AssemblyContext): Promise<CompletedAssembly>;
}
/** Optional exact exclusions, matching a tool-skill instance's configuration. */
export interface SkillPromptConfig {
    readonly excludedSkills?: readonly string[];
}
interface SkillLookup {
    readonly scope: SkillAgent;
    readonly cwd: string;
    readonly host?: string;
    readonly signal?: CancellationSignal | undefined;
}
interface ToolGuardCall {
    readonly name: string;
    readonly agent?: SkillAgent;
}
export interface SkillPromptContext {
    readonly systemPrompt: SystemPromptService;
    readonly skills: {
        snapshot(lookup: SkillLookup): Promise<{
            readonly skills: readonly SkillSummary[];
            readonly complete: boolean;
        }>;
    };
    readonly workingDirectory: {
        host(session: object): {
            readonly cwd: string;
            readonly id: string;
        } | undefined;
        ensure(agent: SkillAgent, signal?: CancellationSignal): Promise<string>;
    };
    readonly tools: {
        guard(listener: (call: ToolGuardCall) => {
            readonly reason: string;
        } | undefined): () => void;
    };
    get(name: 'toolExecHosts'): {
        readonly allowHostSwitch?: boolean;
    } | undefined;
    effect(callback: () => () => void): unknown;
    on(event: 'system-prompt/assemble', listener: (assembly: unknown, context: AssemblyContext, next: () => Promise<unknown>) => Promise<unknown>): () => void;
    on(event: 'agent/pre-step', listener: (payload: {
        readonly agent: SkillAgent;
        readonly signal: CancellationSignal;
    }, next: () => Promise<SkillPromptDecision>) => Promise<SkillPromptDecision>, options?: {
        readonly prepend?: boolean;
    }): () => void;
}
export interface SkillPromptDecision {
    readonly kind: 'reject' | 'enter';
    readonly messages?: PromptMessage[];
    readonly [key: string]: unknown;
}
interface CancellationSignal {
    readonly aborted: boolean;
}
/** Remove empty skill catalog reminders, preserving normal catalogs and other messages. */
export declare function removeSkillCatalogMessages<T extends PromptMessage>(messages: readonly T[]): T[];
/** Register complete-empty catalog filtering and final native tool declaration filtering. */
export declare function apply(ctx: SkillPromptContext, config?: SkillPromptConfig): void;
export {};
