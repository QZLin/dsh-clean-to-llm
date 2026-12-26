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
export const name = 'skill-prompt-off-when-empty'

/** Services needed for scoped discovery, final declarations, and call guards. */
export const inject = ['agents', 'systemPrompt', 'skills', 'tools', 'workingDirectory']

interface SkillCatalogSource {
  readonly kind: 'skill-catalog'
  readonly entries?: readonly unknown[]
  readonly incomplete?: boolean
}

interface PromptMessage {
  readonly source: unknown
}

interface SkillAgent {
  readonly session: object
}

interface SkillSummary {
  readonly name: string
  readonly invocation: { readonly modelInvocable: boolean }
  readonly resourceBase?: { readonly kind: string; readonly host?: string }
}

interface AssemblyContext {
  readonly agent?: SkillAgent
  readonly signal?: CancellationSignal
}

interface CompletedAssembly {
  tools: { readonly name: string; readonly [key: string]: unknown }[]
  readonly [key: string]: unknown
}

interface SystemPromptService {
  assemble(context?: AssemblyContext): Promise<CompletedAssembly>
}

/** Optional exact exclusions, matching a tool-skill instance's configuration. */
export interface SkillPromptConfig {
  readonly excludedSkills?: readonly string[]
}

interface SkillLookup {
  readonly scope: SkillAgent
  readonly cwd: string
  readonly host?: string
  readonly signal?: CancellationSignal | undefined
}

interface ToolGuardCall {
  readonly name: string
  readonly agent?: SkillAgent
}

export interface SkillPromptContext {
  readonly systemPrompt: SystemPromptService
  readonly skills: {
    snapshot(lookup: SkillLookup): Promise<{ readonly skills: readonly SkillSummary[]; readonly complete: boolean }>
  }
  readonly workingDirectory: {
    host(session: object): { readonly cwd: string; readonly id: string } | undefined
    ensure(agent: SkillAgent, signal?: CancellationSignal): Promise<string>
  }
  readonly tools: {
    guard(listener: (call: ToolGuardCall) => { readonly reason: string } | undefined): () => void
  }
  get(name: 'toolExecHosts'): { readonly allowHostSwitch?: boolean } | undefined
  effect(callback: () => () => void): unknown
  on(
    event: 'system-prompt/assemble',
    listener: (assembly: unknown, context: AssemblyContext, next: () => Promise<unknown>) => Promise<unknown>,
  ): () => void
  on(
    event: 'agent/pre-step',
    listener: (
      payload: { readonly agent: SkillAgent; readonly signal: CancellationSignal },
      next: () => Promise<SkillPromptDecision>,
    ) => Promise<SkillPromptDecision>,
    options?: { readonly prepend?: boolean },
  ): () => void
}

export interface SkillPromptDecision {
  readonly kind: 'reject' | 'enter'
  readonly messages?: PromptMessage[]
  readonly [key: string]: unknown
}

interface CancellationSignal {
  readonly aborted: boolean
}

function isEmptySkillCatalogMessage(message: PromptMessage): boolean {
  const source = message.source as Partial<SkillCatalogSource> | null | undefined
  return source?.kind === 'skill-catalog' && source.incomplete !== true && Array.isArray(source.entries) && source.entries.length === 0
}

/** Remove empty skill catalog reminders, preserving normal catalogs and other messages. */
export function removeSkillCatalogMessages<T extends PromptMessage>(messages: readonly T[]): T[] {
  return messages.filter(message => !isEmptySkillCatalogMessage(message))
}

async function emptyCatalog(ctx: SkillPromptContext, agent: SkillAgent, signal: CancellationSignal | undefined, excluded: ReadonlySet<string>): Promise<boolean> {
  if (signal?.aborted) return false
  const host = ctx.workingDirectory.host(agent.session)
  const lookup: SkillLookup = host === undefined
    ? { scope: agent, cwd: await ctx.workingDirectory.ensure(agent, signal), signal }
    : { scope: agent, cwd: host.cwd, host: host.id, signal }
  const snapshot = await ctx.skills.snapshot(lookup)
  if (signal?.aborted || !snapshot.complete) return false
  return !snapshot.skills.some(skill => {
    if (!skill.invocation.modelInvocable || excluded.has(skill.name)) return false
    if (lookup.host === undefined || ctx.get('toolExecHosts')?.allowHostSwitch !== false) return true
    const base = skill.resourceBase
    return base === undefined || base.kind === 'url' || (base.kind === 'directory' && base.host === lookup.host)
  })
}

/** Register complete-empty catalog filtering and final native tool declaration filtering. */
export function apply(ctx: SkillPromptContext, config: SkillPromptConfig = {}): void {
  const excluded = new Set(config.excludedSkills)
  const observations = new WeakMap<AssemblyContext, boolean>()
  let disabled = new WeakMap<SkillAgent, boolean>()

  // This event is scoped by Cordis: only assemblies covered by this plugin are
  // observed. Tool schemas are NOT part of the event's presentation object.
  ctx.on('system-prompt/assemble', async (_assembly, context, next) => {
    const assembly = await next()
    if (context.agent === undefined) return assembly
    const empty = await emptyCatalog(ctx, context.agent, context.signal, excluded)
    if (!context.signal?.aborted) {
      observations.set(context, empty)
      disabled.set(context.agent, empty)
    }
    return assembly
  })

  // DSH 0.3 exposes no tool-declaration waterfall. Wrap the public completed
  // assemble() result instead. Preserve `this` so scoped service calls retain
  // their Cordis caller, and unwrap the service only to install/dispose this
  // method once rather than patching a traced method proxy.
  ctx.effect(() => {
    const traced = ctx.systemPrompt
    const raw = (traced as unknown as Record<symbol, SystemPromptService | undefined>)[Symbol.for('cordis.original')] ?? traced
    const descriptor = Object.getOwnPropertyDescriptor(raw, 'assemble')
    const original = raw.assemble
    let active = true
    async function assemble(this: SystemPromptService, context: AssemblyContext = {}): Promise<CompletedAssembly> {
      observations.delete(context)
      const result = await original.call(this, context)
      const empty = observations.get(context)
      observations.delete(context)
      if (active && empty === true) result.tools = result.tools.filter(tool => tool.name !== 'skill')
      return result
    }
    raw.assemble = assemble
    return () => {
      active = false
      disabled = new WeakMap()
      // Do not overwrite another plugin's later wrapper. Our inactive wrapper
      // can remain in that chain without filtering or resurrecting restrictions.
      if (raw.assemble !== assemble) return
      if (descriptor === undefined) Reflect.deleteProperty(raw, 'assemble')
      else Object.defineProperty(raw, 'assemble', descriptor)
    }
  })

  ctx.tools.guard(call => {
    if (call.name !== 'skill' || call.agent === undefined || disabled.get(call.agent) !== true) return undefined
    return { reason: 'No model-invocable skills are available. The skill tool is hidden by skill-prompt-off-when-empty.' }
  })

  ctx.on('agent/pre-step', async ({ signal }, next) => {
    const decision = await next()
    if (decision.kind === 'reject' || decision.messages === undefined || signal.aborted) return decision
    return { ...decision, messages: removeSkillCatalogMessages(decision.messages) }
  }, { prepend: true })
}
