/**
 * Drop one named contribution from the prompt assembly `system-prompt/assemble`
 * hands to waterfall listeners.
 *
 * `@deepseek-ai/dsh-harness-dev-context` (the built-in `harness-dev-context`
 * row of `@deepseek-ai/dsh-web-app`) contributes exactly four entries: two
 * system-prompt sections and two runtime-context entries. This module blanks
 * one of them by name and touches nothing else, so each text can be switched
 * off on its own.
 *
 * Keeping a named section with empty text matters on dsh 0.3: omitting a
 * previously admitted section leaves its old instructions in the Session,
 * while an explicit empty section records that those instructions no longer
 * apply. dsh 0.2 drops empty text when it renders the prompt, so the same
 * presentation remains compatible there.
 *
 * Name filtering is used rather than text matching: the section and context
 * names are stable registry keys, while the wording after the value in the
 * legacy paragraphs belongs to a module the switch must not edit.
 * @module @local/harness-text-switch
 */

/** A prompt section or runtime-context entry as it reaches the waterfall. */
export interface NamedPromptPart {
  readonly name: string
  readonly text?: string
  readonly interpolate?: boolean
}

/** The mutable presentation the assembly waterfall passes and returns. */
export interface PromptPresentation {
  sections: NamedPromptPart[]
  contexts: NamedPromptPart[]
}

/** What one switch removes: a section name, a context name, or both. */
export interface SegmentRule {
  readonly section?: string
  readonly context?: string
}

/**
 * The four switchable texts, keyed by the row that owns them.
 *
 * `gui-paragraph` and `gui-url` come from the `app:web-surface` registrations;
 * `checkout-paragraph` and `checkout-path` from the `harness:source` ones.
 */
export const SEGMENTS = {
  'gui-paragraph': { section: 'app:web-surface' },
  'checkout-paragraph': { section: 'harness:source' },
  'gui-url': { context: 'app:web-surface' },
  'checkout-path': { context: 'harness:source' },
} as const satisfies Record<string, SegmentRule>

/** One of the four switch names. */
export type SegmentName = keyof typeof SEGMENTS

/**
 * Blank every part `rule` names, in place, preserving the order of all parts.
 * @param presentation - the assembly to edit.
 * @param rule - the section and/or context name to blank.
 * @returns the same object, for the waterfall's return value.
 */
export function removeSegment(presentation: PromptPresentation, rule: SegmentRule): PromptPresentation {
  const targets: readonly [keyof PromptPresentation, string | undefined][] = [
    ['sections', rule.section],
    ['contexts', rule.context],
  ]
  for (const [key, name] of targets) {
    if (name === undefined) continue
    const parts = presentation[key]
    for (let index = 0; index < parts.length; index += 1) {
      const part = parts[index]
      if (part?.name === name) parts[index] = { ...part, text: '' }
    }
  }
  return presentation
}

/** The slice of the Cordis context this plugin uses. */
export interface PromptEventContext {
  /** Register a waterfall listener; Cordis disposes it with the plugin fiber. */
  on(
    event: 'system-prompt/assemble',
    listener: (
      assembly: PromptPresentation,
      context: unknown,
      next: () => Promise<PromptPresentation>,
    ) => Promise<PromptPresentation>,
  ): () => void
}

/**
 * Build the Cordis `apply` of one switch.
 *
 * The listener runs after `next()`, so it sees the assembly every other
 * contributor produced — including the complete-section and
 * runtime-context-suppression post-processing `assemble()` applies around the
 * waterfall — and edits that object in place, which keeps the outer listeners
 * and the caller looking at the same arrays.
 * @param segment - which of the four texts this row switches.
 * @returns an `apply` function taking the plugin context.
 */
export function segmentApply(segment: SegmentName): (ctx: PromptEventContext) => void {
  const rule = SEGMENTS[segment]
  return function apply(ctx: PromptEventContext): void {
    ctx.on('system-prompt/assemble', async (assembly, _context, next) => {
      const resolved = await next()
      return removeSegment(resolved, rule)
    })
  }
}
