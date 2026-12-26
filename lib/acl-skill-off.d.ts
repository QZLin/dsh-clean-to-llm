/**
 * Hide the bundled Windows ACL diagnosis skill from model and user invocation.
 *
 * dsh registers the real skill through the global skill registry. A lower-rank
 * candidate with the same name wins that registry entry, so this switch can
 * disable only this skill without unloading the sandbox backend or changing
 * other skills.
 *
 * @module @local/harness-text-switch/acl-skill-off
 */
/** Cordis plugin name. */
export declare const name = "sandbox-acl-skill-off";
/** The skill registry whose catalog this row shadows. */
export declare const inject: string[];
/** The built-in skill name supplied by dsh's Windows ACL sandbox package. */
export declare const ACL_DIAGNOSIS_SKILL = "diagnose-windows-sandbox-acl";
/** The candidate has no model or user invocation route. */
export declare const DISABLED_INVOCATION: {
    readonly modelInvocable: false;
    readonly userInvocable: false;
};
interface SkillCandidate {
    readonly name: string;
    readonly description: string;
    readonly invocation: typeof DISABLED_INVOCATION;
    readonly provider: string;
    readonly source: string;
    readonly rank: number;
    readonly locator: null;
}
interface SkillProvider {
    readonly name: string;
    list(): Promise<readonly SkillCandidate[]>;
    get(): Promise<undefined>;
}
interface SkillRegistryContext {
    skills: {
        registerProvider(create: () => SkillProvider): () => void;
    };
}
/** The low rank makes this entry win over dsh's bundled rank 600 candidate. */
export declare const DISABLED_CANDIDATE: SkillCandidate;
/** Register the shadow candidate. */
export declare function apply(ctx: SkillRegistryContext): void;
export {};
