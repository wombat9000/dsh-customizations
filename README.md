# DSH customizations

This private repository keeps DSH plugin bundles and reproducible profile recipes for one user across several computers. Clone it on each computer, then apply the profiles you need. DSH keeps credentials, sessions, settings, and other runtime state outside this repository.

The plugins target DSH **`0.3.0-rc.4` only**. Existing consumers can stay on their previous commit until their host operator upgrades the runtime and plugin graph together. **Full validation pending.** The published target still requires the RPC-owner patch; its ownership regression fails without the patch and passes with it. See the [migration handoff](MIGRATION-0.3.0-rc.4.md) for scope, evidence gaps, retained-state cautions, and deployment boundaries.

## Prerequisites

Install these tools before you use the repository:

- The checkout-local, patched DSH `0.3.0-rc.4` launcher installed by the frozen dependency command below (a global DSH installation is not upgraded or used by `apply`)
- Node.js `^24.22.3 || >=26.13.1`
- pnpm 12.21.0, already available locally (not an unverified downloader shim)

Before dependency work in any checkout or worktree, follow the [repository setup skill](.agents/skills/repository-setup/SKILL.md). It covers dependency ownership, pinned executable availability, offline cache limitations, and approval boundaries. You can read this Markdown directly without a plugin.

Set `DSH_HOME` before applying a profile if your Harness home is not `~/.dsh`.

### Amp orbs

The executable `.agents/setup` prepares fresh Amp orbs with Node.js 24.23.0 (matching CI), the manifest-pinned pnpm, frozen workspace dependencies, and the matching Playwright Chromium and system dependencies. It checks the repository and builds Session Environment. Node downloads are checksum-verified; toolchains stay under `~/.local/share/dsh-customizations-orb`, and a checkout-scoped login-shell hook makes them available to agents and supervised services.

Network provisioning is approved for this orb lifecycle script only. Dependency lifecycle scripts remain disabled; the release-age policy and required DSH patch remain enforced. Normal agent dependency work still follows the offline-first setup procedure above. Setup refuses symlinked dependency directories and never applies a profile, authenticates a user, or starts a persistent DSH host.

Amp snapshots successful setup for reuse by fresh project orbs. Exact snapshots skip setup; stale snapshots retain installed tools and caches while setup reconciles the current lockfile. Warm setup skips existing toolchain/browser downloads and checks system packages before invoking apt. `.agents/resume` only checks readiness and never reinstalls dependencies. These files must reach the project's default branch before future orbs can use them. The browser is suitable for interaction tests; an x64 orb is not the Linux ARM64 container used for visual baselines.

## Apply the starter profile

Before applying to retained state, complete target validation and the [host operator acceptance steps](MIGRATION-0.3.0-rc.4.md#host-operator-acceptance-sequence), including backups and explicit deployment approval. The commands below are a procedure, not a report of a completed `0.3.0-rc.4` install or deployment.

The `personal-web` recipe selects the standard DSH base and Web bundles plus [Global Guidance](packages/dsh-global-guidance/README.md), [Session Environment](packages/dsh-session-environment/README.md), [OpenRouter](packages/dsh-openrouter/README.md), [Jev](packages/dsh-jev/README.md), [File Intuition](packages/dsh-file-intuition/README.md), [Session Recap](packages/dsh-session-recap/README.md), [Project Steward](packages/dsh-project-steward/README.md), [Product mode](packages/dsh-product-mode/README.md), [Dispatch](packages/dsh-dispatch/README.md), [Firecrawl](packages/dsh-web-firecrawl/README.md), [Google auth](packages/dsh-google-auth/README.md), [Google Drive](packages/dsh-google-drive/README.md), [GitHub](packages/dsh-github/README.md), [Linear](packages/dsh-linear/README.md), [Projects](packages/dsh-projects/README.md), [YouTube](packages/dsh-tool-youtube/README.md), [Image generation](packages/dsh-tool-imagegen/README.md), [Trivy](packages/dsh-tool-trivy/README.md), and [Browser recording](packages/dsh-browser-recording/README.md), targeting DSH `0.3.0-rc.4`. Configure the recap model and Firecrawl key through **Plugins → installed package → Configure** on the corresponding plugin row. Firecrawl replaces the profile's search/fetch providers; it requires a key before either web tool can run. Browser recording requires preinstalled browser/media tools in the subprocess execution environment and never records without an explicit user request.

Existing installations need a coordinated DSH and plugin upgrade, not a plugin-only restart on the old runtime. The host operator owns backups, legacy settings adoption, profile composition, and restart. No intermediate plugin release is required. After the upgrade, key changes take effect on the next request without a restart. Keys stay in DSH's credential store (or the launching environment), never in this repository.

1. After the setup procedure's ownership, executable, cache, and approval checks, install dependencies, validate the repository, and build Session Environment. If the offline install fails, stop; obtain separate approval for cache population rather than retrying online:

   ```sh
   pnpm install --offline --frozen-lockfile --ignore-scripts
   pnpm run check
   pnpm run build
   ```

2. Preview the commands without changing DSH:

   ```sh
   pnpm run apply -- personal-web --dry-run
   ```

3. Apply and validate the profile:

   ```sh
   pnpm run apply -- personal-web
   ```

4. Start it:

   ```sh
   ./node_modules/.bin/dsh --profile personal-web
   ```

The apply command submits the selected bundles together in recipe order, using `file:` snapshots for local bundles. It does not remove bundles already installed but absent from the recipe. Existing bundle order is retained by DSH; inspect `--dump-config` after updates.

**Required RPC-owner compatibility patch:** the published `@deepseek-ai/dsh-client-connection@0.3.0-rc.4` still needs [`dsh-client-connection-0.3.0-rc.4-rpc-owner.patch`](patches/dsh-client-connection-0.3.0-rc.4-rpc-owner.patch), which normalizes the consumer context with `getTraceable(this.ctx, this.ctx)`. The ownership regression fails against the unpatched target and passes with the patch; the installed target launcher graph also passes. Keep the target-version patch, pnpm 11 `patchedDependencies` in the [workspace policy](pnpm-workspace.yaml), and [lockfile](pnpm-lock.yaml) synchronized. See the [current migration handoff](MIGRATION-0.3.0-rc.4.md#required-rpc-owner-patch) for evidence and limitations.

The apply procedure verifies the checkout-local launcher and the required Connection implementation before writing a profile. The patch must reach each independent profile graph as well as the launcher graph. Preserve workspace YAML settings with a `.bak` backup, use exact target-version pins and narrow release-age exceptions, and resolve the complete profile graph offline with lifecycle scripts disabled. Refuse conflicting overrides and verify the profile's own Web/Connection resolution after the frozen install. Target-version application validation is pending. Missing cache entries remain a hard failure, never an automatic online retry. Review any partial profile changes after an install failure; application is not transactional.

Other launchers, including global `dsh`, are deliberately unsupported by `apply`; `DSH_BIN` may only name this checkout's `node_modules/.bin/dsh`. Keep this checkout at a durable path when using its launcher. No global package, running process, credentials, or history is modified automatically. Restart through your usual service mechanism only after explicitly selecting the verified target launcher. If published-artifact verification confirms the patch is required, carry it in a separately managed launcher's independent dependency graph and validate that graph separately. See the [0.3.0-rc.4 migration handoff](MIGRATION-0.3.0-rc.4.md), including existing settings, preset, and history cautions.

The repository-owned `@local/dsh-worktree` bundle and **Worktree coordinator** preset are retired in favor of DSH's native worktree implementation. Session Environment adds an optional, remembered per-session **Worktree** preference that guides agents to use DSH's supplied native tools lazily. The `personal-web` recipe selects DSH's shipped **Git Worktrees** bundle for its native service and `enter_worktree`/`exit_worktree` tools. The preference does not enforce isolation, and no old coordinator state is migrated. Updating the recipe does not uninstall the old bundle from existing profiles. Before removing it from a retained profile, review saved sessions and defaults that reference `worktree-coordinator`; those sessions need its declaration to mount. Profile changes require separate approval. Existing Git worktrees and their file changes remain untouched.

Project Steward bundles a separate **Project Steward** preset for repository setup and guidance audits. It retains Standard's tools, proposes changes before writing, and carries optional versioned templates. Each custom preset contributes an additive declaration with a stable ID. The personal-web profile selects Standard as its default; it does not replace a directory roster. Inspect [Project Steward's installation prerequisites](packages/dsh-project-steward/README.md#install-and-select) for duplicate IDs and saved-default handling. Selecting it performs no setup writes or installs.

[Product mode](packages/dsh-product-mode/README.md) adds a planning preset and bundled `product-planning` skill. It clarifies an initiative, inspects the codebase and existing GitHub work, refines project text and agent-ready issues conversationally, and publishes through the shared GitHub tools with individual write approvals. It keeps drafts in the conversation and adds no automatic dispatch, persistent project/session mapping, or custom UI. Select **Product mode** for a new session after an approved profile update and restart; DSH locks preset selection once a session starts. Product mode is separate from the built-in plan-mode switch and respects its restrictions. Standard remains the default. Before installation, check for a duplicate `product-mode` declaration ID. Duplicate IDs fail closed; convert any retained directory-based presets to explicit declarations.

[Dispatch](packages/dsh-dispatch/README.md) adds a `dispatch` coordinator preset and a `dispatch-worker` preset. Each coordinator conversation has three occupied worker slots and at most five queued assignments. Ordinary creation and new assignments need no individual Dispatch approval card; adoption of an existing session still requires your consent. Queued work retains its exact prompt and pinned base without creating native artifacts until admission. A persistent conversation-header pill shows occupancy, runtime activity, and queued work. Workers remain ordinary sessions on linked Git worktrees and report through attributed messages. Underlying sensitive-operation approvals stay unchanged. The coordinator has no shell or file tools, nothing is merged or cleaned up automatically, and Standard remains the default. Before installation, check for duplicate `dispatch` or `dispatch-worker` declaration IDs.

[Ship it](packages/dsh-ship-it/README.md) adds a session-header button that sends the approved commit/rebase/test/push instructions as an ordinary user message to the current agent, without submitting or changing your composer draft. Clicking it requests shipping all changes to `origin/main`; it does not execute Git itself or bypass approvals. The `personal-web` recipe includes it, but applying the profile and restarting DSH require separate approval.

Google auth provides the shared **Google accounts** Settings card, client configuration, explicit consent, and token refresh. Google Drive adds a default-off **Google Drive** toggle in each top-level session's toolbar. With any preset, enabling it exposes `request_drive_access` and `request_sheets_edit_access` without granting file access. Its custom picker grants session-scoped reading or separate individual-spreadsheet editing access. Read grants expose listing, text-reading, and bounded Sheets range tools. Sheets edits require a local before/after preview and exact **Apply changes** approval. Use **Manage access** to revise or revoke a selection, or turn the toolbar toggle off to revoke both selections and remove all Google tools. Disabling cannot undo writes already sent. Google Drive ships no agent preset and does not replace the preset roster; use the toolbar toggle with any remaining preset. After an approved profile update and restart, choose **Connect Google account** in **Plugins → Google auth → Configure**. One OAuth flow requests all currently enabled integration scopes, including Drive reading and account-wide Sheets editing. Existing connections missing scopes use the single **Grant additional permissions** action. Credentials stay in DSH's credential store. Grants expire on session unload, account changes, or Host restart, and do not transfer to subagents. The stock Standard preset stays unchanged. Enable the Sheets API for spreadsheet reads. Combined account consent does not grant session access or approve writes; DSH enforces the selected-file restriction and per-write approval. This version includes no Gmail/GCP tools, general Drive file mutations, or `gws` execution. See the [shared auth contract](packages/dsh-google-auth/README.md) and [Drive setup and security boundary](packages/dsh-google-drive/README.md).

### Global Guidance

[Global Guidance](packages/dsh-global-guidance/README.md) contributes independently toggleable instruction themes across presets. Its initial **Visual evidence** component keeps screenshot capture, provenance, delegated-agent handoff, presentation, and screenshot artifact hygiene together under one switch. Use **Plugins → Global Guidance** to disable an individual component or the whole bundle. Only running components contribute instructions to subsequent normal prompt assemblies; hosts without live profile reload require a restart. Explicit complete-prompt and scoped overrides remain authoritative. The bundle adds no tools, capture automation, cleanup daemon, or permission grants and does not rewrite instruction files. Repository-specific screenshot procedures remain in the [DSH client UI skill](.agents/skills/dsh-client-ui-development/SKILL.md#screenshot-evidence-and-handoff). The recipe selects the bundle, but applying it to your running profile requires separate approval.

### Suggested replies

[Suggested replies](packages/dsh-suggest-replies/README.md) adds a preset-neutral `suggest_replies` tool. Agents can offer up to three follow-up messages above the composer after a completed turn. Click to toggle several suggestions into your editable draft without replacing your text. Hold a suggestion for 700 ms, or activate its keyboard-accessible **Send now** arrow, to send only that suggestion while preserving the draft and attachments. Selecting does not send or grant approval. Suggestions use normal durable tool results, with no separate generation request or store. The tool call remains visible in work history. The `personal-web` recipe selects the bundle; applying it and restarting a running host require separate approval.

### GitHub

[GitHub](packages/dsh-github/README.md) adds eighteen preset-neutral read tools, twelve write tools, and an explicit session issue-management grant request to all sessions when its host bundle is loaded. Tools use the existing `gh` authentication in DSH’s managed subprocess backend; a sandbox CLI login does not establish that an unmanaged host process sees the same account. The plugin never installs `gh`, starts a login flow, or copies tokens into DSH settings.

Use `github_connection_status` to check the effective account, then `github_detect_repositories` to inspect the calling session’s Git remotes. Discovery returns candidates, not a saved selection or access restriction. Repository- and owner-scoped tools require explicit targets. The connected account’s permissions determine accessible resources. GitHub text is untrusted reference material. Write tools show exact per-call approval previews, create projects/issues, update project text, link repositories/items, set supported field values, and add native blocking dependencies. Denied or unavailable approval dispatches no mutation. If a dispatched write has an uncertain outcome, inspect GitHub before deciding whether to try again; there is no automatic mutation retry, rollback, or durable recovery ledger. The integration adds no preset or settings UI. `github_request_issue_management` requests native approval for a finite set of issues, projects, existing memberships, and supported operations. Matching board-field updates and dependency additions then avoid redundant prompts. A conversation card shows scope, revocation, expiry, and recent outcomes. Grants never transfer to subagents or restored sessions and expire on restart, service disposal, or observed account changes. Other writes retain exact-call approval; unavailable issue-editing capabilities remain unavailable. See the [grant boundaries and lifecycle](packages/dsh-github/README.md#session-issue-management-grants).

The GitHub conversation cards summarize six existing project/issue read tools and the project-field change tool. They retain visible completeness warnings, separate issue state from board fields, and keep raw details accessible. The field card uses the verified prepared before/after values without changing native approval controls or making another GitHub request.

PR tools create drafts, update title/body or readiness, submit commit-bound reviews, and link/append native PR stacks. Bounded PR reads cover diffs, discussions, checks, and stacks. All twelve PR tools have concise historical session cards with visible completeness and uncertain-outcome warnings. Draft PR creation, draft title/body edits, and native stack creation/appends need no approval from this plugin; other DSH policy guards still apply. Other PR writes require exact approval, and issue-management grants do not cover PR writes. Branch pushes, rebasing, stack rearrangement, and merging remain out of scope. See [PR scope and safety](packages/dsh-github/README.md#pull-requests-and-native-stacks).

The recipe selects the GitHub bundle, but source changes do not update a running profile. Applying the profile and restarting DSH require separate approval. No GitHub SDK or other dependency is added.

### Projects

[Projects](packages/dsh-projects/README.md) adds a left-navigation page and shared host service for explicitly linked GitHub repositories/Projects and Linear projects/teams. The UI and three read-only agent tools use the same service, backed by the existing integrations and credentials. Local configuration supports team conventions with project overrides; these are descriptive guidance, not permission grants. The first version preserves native statuses and paging warnings, lets you pick source links from the connected GitHub and Linear accounts or edit them as JSON, and performs no tracker writes or cross-tracker synchronization. Applying the recipe and restarting remain separate, approved operations.

### Shared OpenRouter credentials

[OpenRouter](packages/dsh-openrouter/README.md) adds one shared credential card under **Plugins → OpenRouter → Configure**. It reuses the built-in OpenRouter model route's existing credential reference or canonical provider record, rather than storing another copy. Replacing or removing the key affects all consumers of that source. The host service resolves credentials per request; the browser receives status only. Saving performs no network request. Install only trusted plugins: DSH host plugins share credential access.

### Jev decisions

[Jev](packages/dsh-jev/README.md) provides host-side typed evaluations through OpenRouter's Decisions API, using the shared OpenRouter credential. Its **Jev** plugin-settings card selects the model and reports credential status; it has no second key field. The default is `typesafe/jev-1.13`. Saving settings makes no paid call. The integration adds no agent tool or browser evaluation endpoint. Consumers opt into sending bounded context to OpenRouter/TypeSafe. Requests use native HTTP, strict validation, bounded responses, cancellation, and no automatic retries.

Session Recap can opt in through **Use Jev to choose recap cards** (off by default). Jev selects supported categories from the existing bounded history, then the configured recap model fills short visual cards. Label icons and colors are fixed by the UI. Missing or unsuccessful Jev selection falls back to standard bullets with a visible notice. The writer uses prompted JSON plus local validation because the pinned DSH LLM interface has no provider-enforced response-schema option.

### File Intuition

[File Intuition](packages/dsh-file-intuition/README.md) makes `ask_file`, `classify_file`, `score_file`, `scout_files`, and the `file-intuition` reference skill available across all presets while the plugin is installed and active. It adds no preset or per-session toggle; disable the plugin as a whole if needed. It uses the shared Jev service to classify bounded workspace files without returning their bodies to the main agent. Nonempty evaluations send prepared snapshots and questions to OpenRouter/TypeSafe without a File Intuition-specific human approval prompt; other DSH policies remain in force. It reports uncertainty and partial coverage; read shortlisted code before findings or edits. Standard remains the default, and applying this recipe remains a separate approved operation.

### Linear, YouTube, and Trivy

These bundles are maintained in this repository and selected by `personal-web`. Adding them to the recipe does not update a running profile; follow the approved apply and restart procedure above.

- **Linear:** Open **Plugins → Linear → Configure** and connect a workspace. Read tools use the bound workspace; project writes require one-shot approval. Credentials retain their identity; adopt old `linear` settings under the `local-linear` entry ID.
- **YouTube:** Configure the Gemini API key through **Plugins → YouTube → Configure**. Video analysis and transcript generation send public YouTube URLs and questions to Gemini and can incur provider charges. Transcript read/search tools reuse the host-wide SQLite archive. The archive provider ships inside the YouTube bundle as a separate host row; no companion workspace package is needed.
- **Trivy:** Open **Settings → Trivy** to check CLI availability. Scans require a separately installed Trivy executable on DSH's effective `PATH`; the plugin never installs it. A real scan can download vulnerability databases. Tests use subprocess fixtures rather than running Trivy.

The YouTube archive keeps the `local-youtube-transcript-store` row ID and `archives/youtube-transcripts.sqlite` path under `DSH_HOME`. If an existing profile installed the old standalone `@local/dsh-youtube-transcript-store` package, review its composition before migration and retain only one archive-provider row. Profile application does not remove old packages automatically. No archive, credential, session, or preset migration runs when you check out this repository.

Linear pins the official [Linear SDK](https://linear.app/developers/sdk) at `92.0.0` (MIT). YouTube pins Google's official [Gen AI SDK](https://ai.google.dev/gemini-api/docs/libraries) at `2.21.0` (Apache-2.0). Both versions match the imported source lockfile. Installs disable lifecycle scripts; no Trivy binary or additional database driver is bundled. The archive uses Node.js's built-in SQLite API. GitHub's advisory lookup returned no matching advisories for those two direct SDK versions during import; this is not a full dependency audit or a guarantee of safety.

### Image generation

[Image generation](packages/dsh-tool-imagegen/README.md) adds `generate_image` to `personal-web`, returning durable DSH attachments with an inline gallery/lightbox. It shares YouTube's `GEMINI_API_KEY`; no second credential or provider is registered. Prompts/options are sent to Gemini only when the tool is invoked and can incur charges. The tool instruction restricts use to user-requested images/visual assets; this import does not add a new per-call approval dialog. Default model: `gemini-3.1-flash-image`. The SDK is pinned to the existing YouTube version, `2.21.0`.

The package retains its original `@local/dsh-tool-imagegen` identity. Existing local installations must switch the source of that package rather than load duplicate bundles/tools. Source import does not remove the original local package, deploy to sandboxes, or restart the host; those are separate adoption steps.

## Repository structure

```text
packages/                    Installable plugin and composition bundles
profiles/<recipe>/           Ordered bundle selections and profile patches
schemas/                     Recipe schema for editor support
scripts/                     Management commands (dry-run/check need no dependencies)
patches/                     Exact-version required DSH compatibility patches
templates/plugin-bundle/     Starter package to copy
```

### Engineering guidance

Before implementing or refactoring code, read the [engineering guide](docs/engineering.md). It covers TypeScript contracts, module boundaries, React components, testing layers, and generated artifacts. Package READMEs contain package-specific commands and limitations.

### Packages

Each selectable package declares `dsh.bundle.patch` in `package.json`. A package can contain runtime plugin code, a composition-only patch, or both.

Start a package by copying the template:

```sh
cp -R templates/plugin-bundle packages/dsh-example
```

Rename the package and plugin row before use. Then add it to a recipe with a path relative to the recipe directory:

```json
{
  "name": "@your-scope/dsh-example",
  "source": "../../packages/dsh-example"
}
```

The apply script converts this path to an absolute `file:` snapshot source before it calls the checkout-local `dsh plugin`. Each computer can clone the repository at a different durable location; reapply after changing local bundle sources.

### Profile recipes

A profile recipe contains:

- `recipe.json`, which names the target profile and selects bundles in order.
- `cordis.patch.yml`, which contains machine-independent overrides applied after the bundles.

Later bundles override earlier bundle layers. A patch that targets an existing row replaces that row's complete `config`; it does not merge individual fields.

The apply script replaces a missing or empty profile patch automatically. If the target contains custom configuration, the script stops. Inspect the target before you run:

```sh
pnpm run apply -- personal-web --force-patch
```

This option saves the previous target as `cordis.patch.yml.bak`.

To use one recipe with a different local profile name, run:

```sh
pnpm run apply -- personal-web --profile laptop-web
```

## Optional Codex compatibility bundle

[Codex Compatibility](packages/dsh-codex-compat/README.md) packages the reviewed terminal OAuth helper and optional Fast mode as two independently controlled components. Native DSH/pi-ai still owns authentication, credentials, provider configuration, and inference. Fast integration Off preserves login and Standard inference. The bundle targets DSH `0.3.0-rc.4` with pi-ai `0.87.1` and is not included in `personal-web`. Migration from sandbox-only helpers or installation into a retained profile requires separate approval.

## Update another computer

After pulling changes, repeat the setup procedure's executable, ownership, cache, and approval checks before installing. The commands below do not authorize installs or profile changes:

```sh
git pull
pnpm install --offline --frozen-lockfile --ignore-scripts
pnpm run check
pnpm run build
pnpm run apply -- personal-web
```

If a package needs a build step, run its workspace build before applying the profile. Restart a running DSH process after a host or client plugin changes.

## Formatting

Use the exact-pinned root Prettier dependency after an approved dependency installation. From the repository root:

```sh
pnpm run format:check
pnpm run format
```

`format:check` reports differences without changing files. `format` rewrites maintained source, tests, configuration, and documentation. For a focused edit, use `node node_modules/prettier/bin/prettier.cjs --write <paths>` instead of reformatting unrelated files or invoking pnpm's implicit dependency synchronization. Configure your editor to use the repository's local Prettier and `.prettierrc.json`.

The configuration uses two spaces, single quotes, no semicolons, and a 100-column print width. It preserves prose wrapping and disables embedded-language formatting. `.prettierignore` excludes generated bundles, the pnpm lockfile, byte-controlled fixtures, patch payloads, legal text, and visual baselines. CI runs `pnpm run format:check` for pull requests and pushes to `main`, including workflow files. No Git hook is installed. Formatting source can change generated output, so rebuild affected packages and run their freshness checks afterward. See the [engineering guide](docs/engineering.md#formatting).

[Prettier](https://prettier.io/docs/install) is an MIT-licensed development tool from the [official Prettier repository](https://github.com/prettier/prettier). The pinned package has no runtime dependencies, install scripts, or native binary downloads. No third-party formatter plugins are added.

## Run tests

See the [migration validation results](MIGRATION-0.3.0-rc.4.md#validation-results) for actual target-version evidence and limitations. Prior test counts and screenshots remain historical evidence, not proof of current compatibility.

If dependencies are missing, follow the [repository setup skill](.agents/skills/repository-setup/SKILL.md) before an approved offline install. Run repository checks with `pnpm run check` and the Node.js unit and host-integration tests with `pnpm test`. The test command first runs `pnpm run build`, which type-checks and bundles Session Environment's TypeScript host and client. Its integration tests validate recipe wiring and generated entrypoints without starting DSH; the real-shell suite below also checks the Environment card's Remote reads, session identity and foreground Files visibility.

GitHub and Session Recap share client build/type-check helpers and exact-pinned root development tooling. Their Node suites enforce strict client/contract type checks and committed-bundle freshness. GitHub's browser suites import source components; real-shell tests load its generated bundle. See [GitHub client development](packages/dsh-github/README.md#client-development).

The Node suite also checks Session Recap's TypeScript backend, source-logic tests, emitted host freshness, and in-process backend integration. The root build does not regenerate Session Recap's committed client or host output; use its [development commands](packages/dsh-session-recap/README.md#development) after editing sources. Its browser coverage includes direct TSX component tests as well as generated-bundle slot tests.

### Browser interactions and real DSH screenshots

There are two browser suites:

- `pnpm run test:browser` runs fast Vitest Browser Mode interactions with real React and mocked RPC/slots. It checks generation, dismissal, errors, expansion, draft retention, and saving. Its simplified layout is **not** a visual baseline for DSH.
- `pnpm run test:visual` targets **one disposable DSH 0.3.0-rc.4 instance for the whole suite** with Playwright. See the [migration validation results](MIGRATION-0.3.0-rc.4.md#validation-results) for historical results before the local Worktree integration was removed. It loads the real plugin bundles, global styles, themes, settings panel, and RPC transport. Screenshots cover collapsed/expanded plugin-row configuration in light/dark mode, plus the recap dock and its unconfigured-provider error. Assertions also check that a new blank session hides the dock. The committed baselines use `toHaveScreenshot`, so changes produce expected/actual/diff images under `artifacts/real-ui/`, uploaded by the existing CI failure-artifact step.

The host uses unique temporary home, profile, and workspace directories. It receives an allowlisted environment without your provider credentials or DSH settings. A test-only host plugin seeds and flushes a completed user turn through DSH's session store; no prompt or provider request creates the fixture. The suite never configures a provider, submits a prompt, or calls a paid model. It authenticates through DSH's normal launch-token exchange outside Playwright, then uses only a cookie and tokenless URL. It does not read or modify a running DSH instance. Teardown terminates the host process group and removes its temporary state; lifecycle tests cover startup failures and descendant cleanup. Abrupt container or machine termination relies on the container/OS cleanup boundary.

The disposable fixture explicitly uses `DSH_PERMISSION_MODE=danger-full-access` because the pinned container lacks usable Landlock and `bwrap`. Session Environment verifies real Remote and Shell calls using read-only Git inspection of disposable directories. This is not OS sandbox-enforcement evidence and changes no live permission settings.

Every journey gets a fresh browser context. Related native interactions and theme/layout checkpoints reuse that journey's page through named Playwright steps. Each theme checkpoint selects its theme through the real General settings UI; session-scoped surfaces reenter native navigation when needed to adopt the new theme. Settings persist on the shared host, so tests that change other settings must restore them. Traces and video are disabled to avoid recording authentication state. Browser requests outside the disposable host are blocked.

Follow [test ownership and real-shell journeys](docs/testing.md) before adding or reorganizing tests. Prefer a small number of coherent integration journeys per plugin, not a strict one-test limit. Detailed component variations belong primarily in Vitest Browser Mode; pure logic and backend lifecycle tests remain in the existing Node suites. Keep separate journeys for incompatible response fixtures or controlled clocks.

The PNG baselines use **Linux ARM64**, the digest-pinned Playwright 1.62.0 Ubuntu Noble image below, and its Chromium/fonts. Viewport, scale, locale, time zone, and fixture content are fixed. Comparisons use a global per-pixel color threshold of `0.1` to ignore small rendering variations, with zero allowed mismatching pixels beyond that threshold. DSH uses system fonts, so these are Linux baselines, not pixel-identical copies of a Mac UI. Use the same container and architecture; Docker needs ARM64 emulation on another architecture.

From the repository root, after installing dependencies for Linux ARM64, run:

```sh
docker run --rm --platform linux/arm64 --ipc=host \
  -v "$PWD:/work" -w /work \
  mcr.microsoft.com/playwright:v1.62.0-noble@sha256:baed2032d533817f3dbe6425de795788430ba345e819a1201337009ba17c9d07 \
  node node_modules/@playwright/test/cli.js test
```

If your host dependencies target another OS or architecture, use a separate checkout for container testing. Follow the repository setup procedure there: verify a locally available pnpm 12.21.0 executable, checkout-owned dependencies, and a compatible offline cache before an approved install. Do not invoke a downloader to provision pnpm automatically. If the executable or Linux cache is unavailable, obtain separate provisioning approval. This changes that checkout's `node_modules`; do not run it over shared dependencies or dependencies you need for macOS. Then run the comparison command. To run the fast suite in the container, use `node node_modules/vitest/vitest.mjs run --config vitest.browser.config.mjs`. Outside the container, browser tests require `pnpm exec playwright install --with-deps chromium`; visual results may differ.

To update intentional visual changes, append `--update-snapshots` to the container command. The equivalent local script is `pnpm run test:visual:update`. Review every changed PNG in `packages/*/test/real-ui/*-snapshots/`, then run comparisons twice without updating. Normal runs fail on missing or changed baselines and never create reference images.

The single-job GitHub Actions `Tests` workflow runs repository checks, unit tests, browser interactions, and real-host comparisons for PRs and pushes to `main`. It uses the same pinned container on `ubuntu-24.04-arm`; adding a plugin does not add a CI job. On failure, download `browser-failure-evidence` for actual/expected/diff images and browser diagnostics. `.vitest/`, `artifacts/browser/`, and `artifacts/real-ui/` are ignored by Git. CI never updates baselines.

To add a UI plugin, add its bundle to the `plugins` list in `tests/real-ui/global-setup.mjs`, then add specs under that package's `test/real-ui/` directory using the shared fixtures. The current suite uses one worker and one host, sequentially. Add separate profiles only when plugins require conflicting configurations. These tests cover the selected DSH version and UI paths, not all plugin combinations, full provider generation, or cross-version compatibility.

### Test dependency provenance

The test dependencies are exact-pinned development dependencies. The DSH launcher is pinned to `0.3.0-rc.4`; its official [DeepSeek Harness repository](https://github.com/deepseek-ai/deepseek-harness) identifies the `@deepseek-ai/dsh` package (MIT). The lockfile pins the complete runtime graph. DSH is still pre-1.0; upgrades require reviewing the host fixture and existing baselines. Regenerate baselines only for intentional, reviewed visual changes, not to conceal regressions. `@playwright/test` matches the existing official Playwright `1.62.0` package and container. [Vitest's official Browser Mode guide](https://vitest.dev/guide/browser/) identifies `vitest` and `@vitest/browser-playwright`; [Microsoft's Playwright documentation](https://playwright.dev/docs/intro) and [Docker guide](https://playwright.dev/docs/docker) identify Playwright and its official container. [React's integration guide](https://react.dev/learn/add-react-to-an-existing-project) identifies `react` and `react-dom`. React stays at 18.3.1 to match the plugin's host peer dependency.

Vitest and React use MIT licenses; Playwright uses Apache-2.0. Their canonical repositories are `vitest-dev/vitest`, `facebook/react`, and `microsoft/playwright`. These are actively maintained, widely adopted projects. The initial registry advisory check reports no vulnerabilities; this is not a guarantee against future advisories. Run `pnpm audit` when updating them.

Installs disable lifecycle scripts. Vitest's Vite dependency includes platform-specific Rolldown and Lightning CSS binaries distributed through npm; Chromium binaries come from the official Playwright container. Treat updates to these binaries and the container as dependency changes. Keep Playwright and the container version aligned, review the new digest and screenshots together, and preserve pnpm's release-age policy. GitHub Actions dependencies are pinned to commits from the official `actions` and `pnpm` repositories.

## Repository rules

- Keep credentials, API keys, sessions, databases, `.env` files, and DSH runtime state out of Git.
- Give inserted Cordis rows stable, scope-prefixed IDs.
- Pin compatibility-sensitive DSH dependencies while DSH remains pre-1.0.
- Keep host-wide services in profile bundles. Keep per-session tools, persona, and prompt composition in agent presets.
- Review `pnpm exec dsh --profile <name> --dump-config` using this checkout's patched launcher after changing bundle order or profile patches.
