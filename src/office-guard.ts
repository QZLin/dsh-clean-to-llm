/**
 * Refuse the three model-facing Office tools.
 *
 * dsh 0.2's `@deepseek-ai/dsh-tool-office` registers `office_render`,
 * `office_convert`, and `office_recalculate`; dsh 0.3's replacement
 * `@deepseek-ai/dsh-tool-document` registers the corresponding
 * `document_render`, `document_convert`, and `document_recalculate` names.
 * Both generations admit the tools only after an Office skill loads. With the
 * `skill-office` row disabled in this bundle nothing can satisfy that
 * condition, so the schemas normally never reach a model. This guard covers
 * the remaining routes — a resumed Session whose request header still
 * declares either generation's names, or a preset whose Office skills come
 * from somewhere else — by denying the call instead of running it against a
 * disabled `officeKit` service.
 *
 * `ctx.tools.guard()` appends to the calling context's guard layer, and the
 * runtime checks the global layer before any agent's layer, so a guard
 * registered here applies to every agent without a per-agent scope.
 * @module @local/harness-text-switch/office-guard
 */

/** Cordis plugin name. */
export const name = 'office-off-guard'

/** The tools registry whose guard chain this row extends. */
export const inject = ['tools']

/** Model-facing Office tool names across the dsh 0.2 and 0.3 generations. */
export const OFFICE_TOOLS = [
  'document_convert',
  'document_recalculate',
  'document_render',
  'office_convert',
  'office_recalculate',
  'office_render',
] as const

/** Denial text the model sees, naming the switch that caused it. */
export const REASON = 'Office support is switched off in this profile (harness-text-switch → office-off-guard): '
  + 'document_render, document_convert, document_recalculate, office_render, office_convert, office_recalculate, '
  + 'the bundled Office skills, and the officeKit rendering service are disabled. '
  + 'Work on the file with the filesystem and shell tools instead, or turn the Office switches back on in Plugins.'

/** The slice of one tool execution this guard reads. */
export interface ToolExecutionView {
  readonly name: string
}

/** The slice of the Cordis context this plugin uses. */
export interface OfficeGuardContext {
  tools: {
    /** Register a monotonic denial; Cordis disposes it with the plugin fiber. */
    guard(guard: (execution: ToolExecutionView) => string | undefined): () => void
  }
}

/**
 * Decide one call.
 * @param execution - the tool invocation about to run.
 * @returns the denial reason for an Office tool, otherwise `undefined`.
 */
export function officeDenial(execution: ToolExecutionView): string | undefined {
  return (OFFICE_TOOLS as readonly string[]).includes(execution.name) ? REASON : undefined
}

/**
 * Register the guard.
 * @param ctx - plugin context with the `tools` service.
 */
export function apply(ctx: OfficeGuardContext): void {
  ctx.tools.guard(officeDenial)
}
