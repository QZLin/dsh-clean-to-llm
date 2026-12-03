# Harness text and Office switches

A DSH bundle with independent switches. All of them are **Host** rows; the
package name is left over from the first version, which only carried the text
switches.

## Part 1 — one switch per text the built-in row adds

| Switch (Plugins row) | Text it removes | Registry entry |
|---|---|---|
| Hide the Web GUI paragraph | "You are interacting with the user through the DeepSeek Harness Web GUI whose URL the runtime context names …" | section `app:web-surface` |
| Hide the checkout paragraph | "The runtime context names the DeepSeek Harness implementation checkout …" | section `harness:source` |
| Hide the Web GUI URL line | `Current DeepSeek Harness Web GUI URL: "…"` | context `app:web-surface` |
| Hide the checkout path line | `Current DeepSeek Harness implementation checkout: "…"` | context `harness:source` |

All four come from `@deepseek-ai/dsh-harness-dev-context`, mounted by the
shipped `@deepseek-ai/dsh-web-app` bundle. Each row registers one
`system-prompt/assemble` listener that awaits `next()` and removes exactly one
named entry — by registry name, never by matching wording:

```ts
ctx.on('system-prompt/assemble', async (assembly, _context, next) => {
  const resolved = await next()
  return removeSegment(resolved, { section: 'app:web-surface' })
})
```

## Part 2 — Office off

Three pieces, because Office is three different things:

| What | How it is switched off | Togglable in Plugins |
|---|---|---|
| `officeKit` engine — rendering, conversion, recalculation, the LibreOffice backend, the `~/.dsh/office-kit/outputs` bookkeeping | row `office-kit` overridden with `disabled: true` in `cordis.patch.yml` | No |
| The four bundled skills — `office`, `office-docx`, `office-xlsx`, `office-pptx` | row `skill-office` overridden with `disabled: true` | No |
| `load_workspace_dependencies` — the bundled Python / Node.js / pnpm payload locator | row `workspace-dependencies` overridden with `disabled: true` | No |
| `office_render`, `office_convert`, `office_recalculate` | row `harness-office-off-guard` registers `ctx.tools.guard(...)`, denying them for every agent | Yes — its own switch |

Why the mix: a Host plugin cannot unload another row, and `ctx.tools.restrict()`
refuses a context-global caller (`tools.restrict() requires a scoped context`),
while `ctx.tools.guard()` is registered in the calling layer and the runtime
checks the **global** layer before any agent's layer — so a guard is the one
supported way a host row can refuse a tool for every agent. Disabling the three
shipped rows is a patch override; it works because this bundle is selected last,
so its patch is read after `@deepseek-ai/dsh-web-app`'s, and the profile patch
does not re-declare any of them.

`workspace-dependencies` is the third of those rows: on Desktop
`@deepseek-ai/dsh-web-app` mounts it only when `DSH_PRIMARY_RUNTIME` is set, and
its only in-installation consumer is `skill-office` (the `'workspace-dependencies'`
Python environment). With both switched off, the bundled payload is simply not
offered; a script that still wants Python uses the project's or user's own
interpreter, exactly as the `user` environment directs.

**The three Office tools never reach the model** even though `tool-office` stays
mounted in the `standard` and `ptc` presets: `dsh-tool-office` admits its tools
with `when: agent loaded an Office skill` (`activationSkills` defaults to the
four skills above). With `skill-office` disabled nothing can satisfy that
condition, so the schemas cost nothing and are never advertised. The guard is
the backstop for the routes that bypass it — a resumed Session whose request
header still declares the tools, or a preset that gets Office skills elsewhere.

Restoring Office: turn this whole bundle off in **Plugins** (that removes the
guard and all three overrides). Per-piece restoring means editing
`cordis.patch.yml`, since the three overridden rows belong to a built-in bundle
that has no Plugins page.

### Not covered

- The right Sidebar's document tab still renders Office files as a **viewer**
  (`ui-sidebar-documentpreview`); that reads bytes, it is not an Office capability.
- `tool-office` stays mounted and inert. It is not on our bundle's row list, so it
  has no switch; if you ever put Office skills back, its tools come back with them.
- Anything else that calls `load_workspace_dependencies` by name — for example a
  third-party skill that copied the Office guidance — gets a "tool not found"
  error once the row is off. Nothing in this installation does besides
  `skill-office`.

## Install

```sh
pnpm install
pnpm run build
```

**Plugins → Add plugin → pick this directory.** The build must exist: `lib/` is
what the row `name`s resolve to. A switch writes `disabled: true` for that row id
into `~/.dsh/profiles/<profile>/cordis.patch.yml`; turning it back on removes the
override. Text switches apply from the next request. The three Office overrides are
part of the bundle's own patch, so they need the bundle's composition to be
picked up — toggle the bundle off and on in Plugins, or restart DSH.

## Notes and limits

- A session whose already-logged first system message carries the removed texts
  gets that message rewritten on its next request, then stays stable.
- `DSH_WEB_URL` (the shell variable registered by the `web-runtime` row) is a
  separate registration and stays available inside `bash`/`pwsh` calls.
- Turning off a *line* while keeping its *paragraph* leaves the paragraph
  pointing at a runtime context the request no longer carries; the reverse is
  harmless.

## Develop

```sh
pnpm install
pnpm run verify    # tsc build + node --test
```

`test/` imports the package through its own `exports` map, so a broken subpath
export fails the tests rather than the running app.
