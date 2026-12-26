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
export const name = 'sandbox-acl-skill-off'

/** The skill registry whose catalog this row shadows. */
export const inject = ['skills']

/** The built-in skill name supplied by dsh's Windows ACL sandbox package. */
export const ACL_DIAGNOSIS_SKILL = 'diagnose-windows-sandbox-acl'

/** The candidate has no model or user invocation route. */
export const DISABLED_INVOCATION = { modelInvocable: false, userInvocable: false } as const

interface SkillCandidate {
  readonly name: string
  readonly description: string
  readonly invocation: typeof DISABLED_INVOCATION
  readonly provider: string
  readonly source: string
  readonly rank: number
  readonly locator: null
}

interface SkillProvider {
  readonly name: string
  list(): Promise<readonly SkillCandidate[]>
  get(): Promise<undefined>
}

interface SkillRegistryContext {
  skills: {
    registerProvider(create: () => SkillProvider): () => void
  }
}

/** The low rank makes this entry win over dsh's bundled rank 600 candidate. */
export const DISABLED_CANDIDATE: SkillCandidate = {
  name: ACL_DIAGNOSIS_SKILL,
  description: 'Disabled by the harness-text-switch profile.',
  invocation: DISABLED_INVOCATION,
  provider: 'harness-text-switch-acl-off',
  source: 'custom',
  rank: 0,
  locator: null,
}

/** Register the shadow candidate. */
export function apply(ctx: SkillRegistryContext): void {
  ctx.skills.registerProvider(() => ({
    name: 'harness-text-switch-acl-off',
    list: () => Promise.resolve([DISABLED_CANDIDATE]),
    get: () => Promise.resolve(undefined),
  }))
}
