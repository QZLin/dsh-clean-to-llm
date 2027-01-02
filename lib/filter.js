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
    'sandbox-policy': { context: 'sandbox:policy' },
    'approval-policy': { context: 'approval:policy' },
    'file-reference': { section: 'context:file-reference', context: 'context:file-reference' },
};
/**
 * Blank named sections and remove named contexts, preserving the other parts.
 * @param presentation - the assembly to edit.
 * @param rule - the section to blank and/or context to remove.
 * @returns the same object, for the waterfall's return value.
 */
export function removeSegment(presentation, rule) {
    const targets = [
        ['sections', rule.section],
        ['contexts', rule.context],
    ];
    for (const [key, name] of targets) {
        if (name === undefined)
            continue;
        const parts = presentation[key];
        for (let index = parts.length - 1; index >= 0; index -= 1) {
            const part = parts[index];
            if (part?.name !== name)
                continue;
            if (key === 'contexts')
                parts.splice(index, 1);
            else
                parts[index] = { ...part, text: '' };
        }
    }
    return presentation;
}
/**
 * Remove one named runtime-context contribution from its `<system-reminder>`
 * message while retaining the other contributions and the snapshot framing.
 * The structured `source.sections` names are the authority; message wording is
 * used only to preserve dsh's existing intro line.
 */
export function removeRuntimeContextSegment(message, name) {
    const source = message.source;
    if (source?.kind !== 'runtime-context' || source.form !== 'snapshot' || !Array.isArray(source.sections))
        return message;
    const sections = source.sections.filter(section => section.name !== name);
    if (sections.length === source.sections.length)
        return message;
    const textBlockIndex = message.content.findIndex(block => block.type === 'text' && typeof block.text === 'string');
    if (textBlockIndex < 0)
        return { ...message, source: { ...source, sections } };
    const original = message.content[textBlockIndex]?.text ?? '';
    const open = '<system-reminder>\n';
    const close = '\n</system-reminder>';
    const bodyStart = original.startsWith(open) ? original.indexOf('\n\n', open.length) : -1;
    const intro = bodyStart >= 0 ? original.slice(0, bodyStart + 2) : `${open}The following information describes your current session:\n\n`;
    const text = sections.length === 0
        ? '<system-reminder>\nCurrent runtime context: none. Earlier runtime-context snapshots no longer apply.\n</system-reminder>'
        : `${intro}${sections.map(section => section.text).join('\n\n')}${close}`;
    const content = message.content.map((block, index) => index === textBlockIndex ? { ...block, text } : block);
    return { ...message, content, source: { ...source, sections } };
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
export function segmentApply(segment) {
    const rule = SEGMENTS[segment];
    return function apply(ctx) {
        ctx.on('system-prompt/assemble', async (assembly, _context, next) => {
            const resolved = await next();
            return removeSegment(resolved, rule);
        });
    };
}
/** Register the runtime-context half of a line switch when it owns a context. */
export function segmentAgentApply(segment) {
    const rule = SEGMENTS[segment];
    const name = 'context' in rule ? rule.context : undefined;
    return function apply(ctx) {
        if (name === undefined)
            return;
        ctx.on('agent/pre-step', async (_payload, next) => {
            const decision = await next();
            if (decision.kind === 'reject' || decision.messages === undefined)
                return decision;
            return {
                ...decision,
                messages: decision.messages.map(message => removeRuntimeContextSegment(message, name)),
            };
        }, { prepend: true });
    };
}
//# sourceMappingURL=filter.js.map