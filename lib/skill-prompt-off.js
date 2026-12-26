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
export const name = 'skill-prompt-off-when-empty';
/** The agent service owns the pre-step waterfall used by dsh's skill catalog. */
export const inject = ['agents'];
const skillRestrictions = new WeakMap();
function isEmptySkillCatalogMessage(message) {
    const source = message.source;
    return source?.kind === 'skill-catalog' && Array.isArray(source.entries) && source.entries.length === 0;
}
/** Remove empty skill catalog reminders, preserving normal catalogs and other messages. */
export function removeSkillCatalogMessages(messages) {
    return messages.filter(message => !isEmptySkillCatalogMessage(message));
}
function catalogState(messages) {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
        const source = messages[index]?.source;
        if (source?.kind !== 'skill-catalog' || !Array.isArray(source.entries))
            continue;
        return source.entries.length === 0 ? 'empty' : 'nonempty';
    }
    return undefined;
}
function updateSkillToolRestriction(agent, state) {
    const current = skillRestrictions.get(agent);
    if (state === 'empty' && current === undefined) {
        skillRestrictions.set(agent, agent.ctx.tools.restrict({ deny: ['skill'] }));
    }
    else if (state === 'nonempty' && current !== undefined) {
        current();
        skillRestrictions.delete(agent);
    }
}
/** Register the empty skill-catalog and skill-tool filter. */
export function apply(ctx) {
    ctx.on('agent/pre-step', async ({ agent, signal }, next) => {
        const decision = await next();
        if (decision.kind === 'reject' || decision.messages === undefined || signal.aborted)
            return decision;
        updateSkillToolRestriction(agent, catalogState(decision.messages));
        return { ...decision, messages: removeSkillCatalogMessages(decision.messages) };
    }, { prepend: true });
}
//# sourceMappingURL=skill-prompt-off.js.map