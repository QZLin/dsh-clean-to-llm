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
| Hide sandbox policy reminders | `sandbox:policy` runtime-context section | context `sandbox:policy` |
| Hide approval policy reminders | `approval:policy` runtime-context section | context `approval:policy` |
| Hide file-reference guidance | `Tokens prefixed with @ are paths the user explicitly referenced …` | section and context `context:file-reference` |

All four text entries come from `@deepseek-ai/dsh-harness-dev-context`, mounted
by the shipped `@deepseek-ai/dsh-web-app` bundle. Each row registers one
`system-prompt/assemble` listener that awaits `next()` and filters exactly one
named entry — by registry name, never by matching wording. Paragraph sections
keep their name with empty text, letting dsh 0.3 withdraw already admitted
instructions. Runtime-context entries are **removed from the assembly array**,
not blanked: dsh's request-admission `refreshContext()` re-reads every retained
entry from its provider, restoring blanked text. It also replaces pre-step
runtime-context messages before sending a request, so a pre-step reminder filter
alone is insufficient. Removing the optional entry before that refresh prevents
the URL, checkout path, sandbox policy, and approval policy from reappearing in
the final `<system-reminder>`. Other runtime facts and enforcement stay intact.

The **Hide file-reference guidance** row (`harness-text-off-file-reference`) uses
the same filtering for both the `context:file-reference` system section and any
runtime-context contribution with that name. It also filters structured pre-step
`<system-reminder>` snapshots, preserving their other facts and framing. Keeping
an empty named system section withdraws guidance already admitted to a Session;
removing the context prevents request refresh from restoring it. This switch only
hides the injected guidance: user `@path` text, file discovery, file contents and
the separate `ui:deliverable-file-references` output-link guidance stay unchanged.
The row is enabled by default with this bundle (enabled means **hide**); disable
it in Plugins to restore the guidance on the next request.

```ts
ctx.on('system-prompt/assemble', async (assembly, _context, next) => {
  const resolved = await next()
  return removeSegment(resolved, { section: 'app:web-surface' })
})
```

## Part 2 — Skill switches

| Switch (Plugins row) | Effect | Togglable in Plugins |
|---|---|---|
| Disable the Windows ACL diagnosis skill | Shadows `diagnose-windows-sandbox-acl` with a non-invocable skill entry, so neither the model nor a user command can load it | Yes |
| Hide skill prompts when no skills are available | Removes complete-empty `skill-catalog` reminders and the native `skill` declaration when no model-invocable skill is available; a guard refuses hidden calls, while normal catalogs and explicit `<skill_content>` bodies remain | Yes |

The ACL switch hides one skill while leaving the Windows sandbox backend mounted.
The catalog switch queries the actual skill snapshot with the calling agent's
scope, directory, host and cancellation signal. It does not depend on a catalog
message: DSH omits the first complete empty catalog. It filters the **completed
prompt assembly's native tool schemas**, because DSH captures tools before the
pre-step event and the presentation waterfall does not own those schemas.
There is no persistent tool restriction to prevent rediscovery. Adding a
model-invocable skill restores the schema and successful calls on the very next
request; removing it hides the schema again. An invocation guard rejects calls
when that agent's last observation confirmed no usable model-invocable skills.

Incomplete discovery is not treated as an empty catalog: its warning and tool
declaration remain. User-only skills do not make the model tool available, but
explicit user invocations still load their instructions. If a tool-skill instance
uses `excludedSkills`, mirror those exact names in this switch's `excludedSkills`
config so its registry observation matches that instance's catalog.

This is a model-facing native declaration switch, not a global unregister: the
Plugins page/unscoped registry may still list the `skill` registration. Keep it
mounted so skills can return. Check the latest request's `tools` to verify the
switch. PTC SDK bindings are not removed by this native schema filter.

## Part 3 — Office off

Three pieces, because Office is three different things:

| What | How it is switched off | Togglable in Plugins |
|---|---|---|
| `officeKit` engine — rendering, conversion, recalculation, the LibreOffice backend, the `~/.dsh/office-kit/outputs` bookkeeping | row `office-kit` overridden with `disabled: true` in `cordis.patch.yml` | No |
| The four bundled skills — `office`, `office-docx`, `office-xlsx`, `office-pptx` | row `skill-office` overridden with `disabled: true` | No |
| `load_workspace_dependencies` — the bundled Python / Node.js / pnpm payload locator | row `workspace-dependencies` overridden with `disabled: true` | No |
| dsh 0.2 `office_render`, `office_convert`, `office_recalculate`; dsh 0.3 `document_render`, `document_convert`, `document_recalculate` | row `harness-office-off-guard` registers `ctx.tools.guard(...)`, denying them for every agent | Yes — its own switch |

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

**The Office tools never reach the model** even though `tool-office` (dsh 0.2) or
`tool-document` (dsh 0.3) stays mounted in the `standard` and `ptc` presets:
the document plugin adds its tools after an Office skill loads and restores
tools declared by a resumed Session request header (`activationSkills` defaults
to the four skills above). With `skill-office` disabled nothing can satisfy the
normal activation path, so the schemas are not advertised. The guard is the
backstop for the routes that bypass it — a resumed Session whose request header
still declares the tools, or a preset that gets Office skills elsewhere.

Restoring Office: turn this whole bundle off in **Plugins** (that removes the
guard and all three overrides). Per-piece restoring means editing
`cordis.patch.yml`, since the three overridden rows belong to a built-in bundle
that has no Plugins page.

### Not covered

- The right Sidebar's document tab still renders Office files as a **viewer**
  (`ui-sidebar-documentpreview`); that reads bytes, it is not an Office capability.
- `tool-office` on dsh 0.2 and `tool-document` on dsh 0.3 stay mounted and inert.
  They are not on our bundle's row list, so they have no switch; if you ever put
  Office skills back, their tools come back with them.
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

After updating this linked plugin's code, reload the bundle or restart DSH to
replace the in-memory plugin modules. Old transcript messages are not erased;
check the newest runtime-context snapshot, which supersedes earlier snapshots.

## Compatibility

`package.json` declares `engines.dsh` for the 0.2.x and 0.3.x release lines. The
floor is deliberately below the release this bundle was built and verified
against (`0.2.2-rc.5`): the rows load on every supported host, and what a host
does not carry, it cannot switch:

| Part | First dsh release that carries it |
|---|---|
| the four text switches | `0.2.1-alpha.3`, the first `@deepseek-ai/dsh-web-app` that mounts `harness-dev-context` (registrations `app:web-surface`, `harness:source`) |
| the Office guard's old tool names | `0.2.2-rc.2`, the first `@deepseek-ai/dsh-tool-office` that registers `office_render`, `office_convert`, `office_recalculate` |
| the Office guard's dsh 0.3 tool names | `0.3.0-alpha.1`, the first `@deepseek-ai/dsh-tool-document` that registers `document_render`, `document_convert`, `document_recalculate` |
| the three Office row overrides | `0.2.2-rc.2`, the first `@deepseek-ai/dsh-web-app` that declares `office-kit`, `skill-office` and `workspace-dependencies` |

A missing piece is silent, not fatal: a patch override of a row the host does not
declare is skipped with a warning, and a switch blanks a registry name the host
never registered. On dsh 0.3, the text switch keeps the named section with empty
text so an already admitted Session records that the earlier instructions no
longer apply. A newer release is added to the range by the migration below,
which never raises the floor.

## CI

[`.github/workflows/dsh-migrate.yml`](.github/workflows/dsh-migrate.yml) runs
[QZLin/dsh-migrate-bot](https://github.com/QZLin/dsh-migrate-bot) `v3` nightly and
on manual dispatch. For the newest `dsh-v*` release it raises the plugin's own
version, adds the release to `engines.dsh` when the declared range does not admit
it, runs build, typecheck, test and a boot check, and proposes the result on the
branch `dsh-migrate/proposal`; a failed check makes that proposal a draft.
Nothing in it consults a model or repairs the sources, and no secret is needed.
The repository setting **Settings → Actions → General → Allow GitHub Actions to
create and approve pull requests** is what lets it open the pull request.
`package-lock.json` is ignored because the repository resolves with pnpm while
the Action installs with npm.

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

For final-request regression tests against a separate DSH installation/extraction
containing `package.json` and `node_modules`:

```sh
DSH_RUNTIME_ROOT=/path/to/dsh pnpm run test:runtime
```

This uses the real DSH systemPrompt and agent-loop with an in-process recording
adapter (no API keys or network requests). It reproduces the old blank-context
bug, checks all five context switches through request refresh and later turns,
and checks restoration after unloading each switch. Skill tests mount the actual
DSH skill registry and tool-skill plugin, testing the initial silent-empty
catalog, live skill addition/removal, successful tool execution after restoration,
user-only invocation, incomplete discovery, scoped agents and unloading. Run only
those tests with `DSH_RUNTIME_ROOT=/path/to/dsh pnpm run test:skills`.
Unit tests alone do not validate the final request-admission path.

`test/` imports the package through its own `exports` map, so a broken subpath
export fails the tests rather than the running app.
