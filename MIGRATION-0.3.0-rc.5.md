# DSH 0.3.0-rc.5 migration handoff

This repository targets **DSH `0.3.0-rc.5` only**. Upgrade the runtime and plugin graph together. This handoff does not authorize profile application, deployment, restart, or retained-state conversion.

The official target is the `dsh-v0.3.0-rc.5` tag of [deepseek-harness](https://github.com/deepseek-ai/deepseek-harness/tags), commit `42235f1263a2e7bd2e07617d27f498dcbb77a261`.

The [0.2.2-rc.5](MIGRATION-0.2.2-rc.5.md) and earlier handoffs remain unchanged historical records. This PR first targeted `0.3.0-rc.1` and moved through `0.3.0-rc.2`, `0.3.0-rc.3` and `0.3.0-rc.4` to `0.3.0-rc.5` before merging, so no separate rc.1 to rc.4 handoff exists.

## Migration scope

- All bundles, the plugin template and the root development graph pin DSH `0.3.0-rc.5` exactly, including the `@deepseek-ai/dsh` runtime-admission peer. Each bundle receives a patch-version increment.
- Cordis moves to `4.2.1`, Schemastery to `3.20.1`, `cordis-plugin-group` to `1.2.1` and pi-ai to `1.9.0`, matching the target's own pins.
- DSH 0.3.0 requires Node `^24.22.3 || >=26.13.1`. Every `engines.node` range follows it, and CI, `.agents/setup`, the README and the repository-setup skill move to Node `24.23.0`.

## Upstream changes the bundles follow

- **rc.4 to rc.5.** rc.5 lets PowerShell accept an omitted description at execution and keeps a shell result moved to a background job generic in the tool card. No bundle depends on either.
- **rc.3 to rc.4.** rc.4 only backports optional Bash runtime descriptions and the matching terminal card change. No bundle depends on either.
- **rc.2 to rc.3.** rc.3 ships vendor patch releases (Cordis `4.2.1`, Cosmokit `1.10.1`, Schemastery `3.20.1`, loader, include and group `1.2.1`, timer `1.3.1`), enables Computer use by default, limits the upstream Chat preset to web search and fetch, and adds an optional blocking timeout to user questions. No bundle referenced Computer use or the Chat preset's tools.
- **rc.1 to rc.2.** rc.2 moves the Computer use packages out of experimental and stops publishing `@deepseek-ai/dsh-cua-bundle`, which leaves the release-age exceptions. No bundle referenced Computer use. The other rc.2 changes are fixes (agent-loop legacy agents config, session panel folding, LLM listing logs) that no bundle API depends on.

- **Presets.** Upstream Standard replaced `tool-office` with `tool-document`, added the read-only `tool-cordis` before `present`, and dropped the `tool-fs` `applyPatch: false` config. Dispatch, Product mode and Project Steward re-sync those rows. Upstream also added a `chat` preset.
- **Loader expressions.** `cordis-plugin-loader` 1.2 evaluates `!!js` against the loader context, which no longer exposes `root`. The Product mode and Project Steward bundled-skill paths now use `createRequire(baseUrl)`, as upstream presets do.
- **Removed and renamed packages.** `dsh-tool-office` became `dsh-tool-document`; `dsh-tool-executor-native` and `dsh-tool-executor-ptc` became `dsh-tool-registry-native` and `dsh-tool-registry-ptc`. `dsh-tool-working-directory`, `client-ui-settings-plugins`, `settings-plugin-inventory`, `personalized-recommendations`, `experimental-cua-macos` and `experimental-ptc-runtime-python` are gone. No bundle source depended on them.
- **Sessions.** `Session` and the default `SessionStore` plugin moved to `dsh-session-store`; `dsh-session` keeps the log types and `checkSessionLog`. Sessions wrap data from the `sessionData` service (`dsh-session-data-persisted`), and `Session.create` is gone. System prompt, tools, agents, sandbox policy and approvals now inject `sessionProjections`, so every fixture mounts session data and projections first, and tools need a mounted root registry.
- **Tool registry.** `ToolsService.view(scope)` is gone; tests use `getAll(scope)` and `get(name, scope)`.
- **Connection and WebServer authentication.** WebServer routes default to `auth: 'required'` and receive the admitted Peer as a third handler argument. Connection mounts only its `/api` prefix route; the browser authenticates with the host sign-in cookie from `dsh-host-authentication-token`. The GitHub, Google auth and Google Drive routes keep their own origin and header checks and now also require that sign-in. `connection.browserPeer` is now an in-process Peer only: each browser request is admitted as its own Peer with the `owner` principal, so the Codex reconnect channel checks `peer.principal.kind === 'owner'` instead of comparing with `browserPeer`, as Dispatch already did. With pi-ai 1.9 the Codex model declares its default effort, so the native picker shows `Effort Off`.
- **System prompt.** Assemblies carry each section's `order` (and `complete`), and `renderPrompt` trims each section.
- **Worktree tools.** The Git Worktrees bundle replaced `create_worktree` with `enter_worktree` and `exit_worktree`, and the `working_directory` tool is gone. Worktree mode guidance, the READMEs and a Dispatch eligibility message name the new tools or none.
- **Opening a Session.** The Web client observes an opened Session read-only and creates its Agent only when the session controller resolves it, for example on the first prompt.
- **Agent loop.** Interrupting a turn before its step opens returns that turn's input to the head of the next-turn queue.

## Test support

- `tests/support/detached-session.mjs` builds the detached in-memory Session that tests previously got from `Session.create`.
- `tests/support/web-request.mjs` admits a request through the real `webserver/authorize` hook and dispatches it to a route with its Peer.
- The visual-test seeding plugin (`tests/real-ui/session-fixture.mjs`) creates each display history through `sessionData.create` and flushes the Session's own data instead of opening a separate persistence writer. The projection cache now serves checkpoint rows, so cold titles are read from `checkpointRowsForHeader`. Each seed releases its write handle so that the host can resume the Session, and fixtures that need a live Agent resolve it through `sessionController`.

## Required RPC-owner patch

The published `@deepseek-ai/dsh-client-connection@0.3.0-rc.5` artifact still reads `const owner = this.ctx` in its `rpc` getter. The [target-version RPC-owner patch](patches/dsh-client-connection-0.3.0-rc.5-rpc-owner.patch) is regenerated for the new build layout: it imports `getTraceable` alongside `Service` and resolves the owner with `getTraceable(this.ctx, this.ctx)`. The new `fetch` getter is left unpatched because no bundle uses it.

## Release-age exceptions

The global `minimumReleaseAge: 5760` stays. The exact-version exception list covers every locked package younger than the policy at the target, which is now only the DSH packages. The Cordis family, Cosmokit, Schemastery and pi-ai, pi-schema and pi-telemetry have aged past the policy and need no exception.

## Codex Fast bridge

`@deepseek-ai/dsh-llm-pi-ai@0.3.0-rc.5` keeps `current()`, `modelOf()`, `streamWithSnapshot()` and the runtime `adapters` map, and pi-ai `1.9.0` keeps the Codex `onPayload` and `service_tier` contract. The bridge therefore accepts the rc.5 adapter version with pi-ai `1.9.0` exactly, with no hook changes.

## Host operator acceptance sequence

The sequence in the [0.2.0-rc.2 handoff](MIGRATION-0.2.0-rc.2.md) still applies: back up retained state, apply the profile only with explicit approval, and restart through the usual service mechanism after selecting the verified checkout-local launcher. The host also needs Node `24.22.3` or newer before the restart.

## Validation results

Linux x86-64 cloud container, Node `24.23.0`, pnpm `12.21.0`.

| Check                                       | Result                                                       |
| ------------------------------------------- | ------------------------------------------------------------ |
| Network install with release-age exceptions | Passed; `pnpm peers check` reports no issues                 |
| Every bundle's `build` script               | Passed                                                       |
| `node scripts/check.mjs`                    | Passed: one profile recipe and 43 package references         |
| Full Node suite, `pnpm test`                | 1672 passed, 0 failed, 7 skipped                             |
| Browser and visual suites                   | Not run locally (no matching Playwright browser); left to CI |
