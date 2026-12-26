/**
 * Hide dsh's skill-discovery reminder when the current catalog has no usable
 * skills. dsh's `tool-skill` publishes this as a user message with source kind
 * `skill-catalog`; removing only empty catalogs keeps the prompt free of skill
 * text when no skill is enabled while preserving normal catalogs and explicit
 * `<skill_content>` loads. The same state also denies the model-facing
 * `skill` tool for that agent until a non-empty catalog returns.
 *
 * @module @local/harness-text-switch/skill-prompt-off
 */

/** Cordis plugin name. */
export const name = 'skill-prompt-off-when-empty'

/** The agent service owns the pre-step waterfall used by dsh's skill catalog. */
export const inject = ['agents']

interface SkillCatalogSource {
  readonly kind: 'skill-catalog'
  readonly entries?: readonly unknown[]
}

interface PromptMessage {
  readonly source: unknown
}

interface SkillAgent {
  readonly ctx: {
    tools: {
      restrict(filter: { readonly deny: readonly string[] }): () => void
    }
  }
}

export interface SkillPromptDecision {
  readonly kind: 'reject' | 'enter'
  readonly messages?: PromptMessage[]
  readonly [key: string]: unknown
}

interface CancellationSignal {
  readonly aborted: boolean
}

export interface SkillPromptContext {
  on(
    event: 'agent/pre-step',
    listener: (
      payload: { readonly agent: SkillAgent; readonly signal: CancellationSignal },
      next: () => Promise<SkillPromptDecision>,
    ) => Promise<SkillPromptDecision>,
    options?: { readonly prepend?: boolean },
  ): () => void
}

const skillRestrictions = new WeakMap<object, () => void>()

function isEmptySkillCatalogMessage(message: PromptMessage): boolean {
  const source = message.source as Partial<SkillCatalogSource> | null | undefined
  return source?.kind === 'skill-catalog' && Array.isArray(source.entries) && source.entries.length === 0
}

/** Remove empty skill catalog reminders, preserving normal catalogs and other messages. */
export function removeSkillCatalogMessages<T extends PromptMessage>(messages: readonly T[]): T[] {
  return messages.filter(message => !isEmptySkillCatalogMessage(message))
}

function catalogState(messages: readonly PromptMessage[]): 'empty' | 'nonempty' | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const source = messages[index]?.source as Partial<SkillCatalogSource> | null | undefined
    if (source?.kind !== 'skill-catalog' || !Array.isArray(source.entries)) continue
    return source.entries.length === 0 ? 'empty' : 'nonempty'
  }
  return undefined
}

function updateSkillToolRestriction(agent: SkillAgent, state: 'empty' | 'nonempty' | undefined): void {
  const current = skillRestrictions.get(agent)
  if (state === 'empty' && current === undefined) {
    skillRestrictions.set(agent, agent.ctx.tools.restrict({ deny: ['skill'] }))
  } else if (state === 'nonempty' && current !== undefined) {
    current()
    skillRestrictions.delete(agent)
  }
}

/** Register the empty skill-catalog and skill-tool filter. */
export function apply(ctx: SkillPromptContext): void {
  ctx.on('agent/pre-step', async ({ agent, signal }, next) => {
    const decision = await next()
    if (decision.kind === 'reject' || decision.messages === undefined || signal.aborted) return decision
    updateSkillToolRestriction(agent, catalogState(decision.messages))
    return { ...decision, messages: removeSkillCatalogMessages(decision.messages) }
  }, { prepend: true })
}
