/**
 * Hide dsh's skill-discovery reminder when the current catalog has no usable
 * skills. dsh's `tool-skill` publishes this as a user message with source kind
 * `skill-catalog`; removing only empty catalogs keeps the prompt free of skill
 * text when no skill is enabled while preserving normal catalogs and explicit
 * `<skill_content>` loads.
 *
 * @module @local/harness-text-switch/skill-prompt-off
 */
/** Cordis plugin name. */
export const name = 'skill-prompt-off-when-empty';
/** The agent service owns the pre-step waterfall used by dsh's skill catalog. */
export const inject = ['agents'];
function isEmptySkillCatalogMessage(message) {
    const source = message.source;
    return source?.kind === 'skill-catalog' && Array.isArray(source.entries) && source.entries.length === 0;
}
/** Remove empty skill catalog reminders, preserving normal catalogs and other messages. */
export function removeSkillCatalogMessages(messages) {
    return messages.filter(message => !isEmptySkillCatalogMessage(message));
}
/** Register the empty skill-catalog prompt filter. */
export function apply(ctx) {
    ctx.on('agent/pre-step', async (payload, next) => {
        const decision = await next();
        if (decision.kind === 'reject' || decision.messages === undefined || payload.signal.aborted)
            return decision;
        return { ...decision, messages: removeSkillCatalogMessages(decision.messages) };
    });
}
//# sourceMappingURL=skill-prompt-off.js.map