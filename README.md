# Intent

Intent closes the "intent gap" — the problem where a user writes a short prompt,
the AI guesses, and the output only matches ~70% of what they actually wanted.

## Repository split (2026-12-27)

This repo is the **Intent side only**: schema, core, linter, adapters-node,
engine, mcp-server, skills, cli. The **Prototype Studio** (the visual editor:
`packages/studio`, `packages/server`, its 21 Playwright specs, the `--studio`
E2E variant, and the design docs) now lives in the separate
[`intent-design`](https://github.com/BilalAjmad/intent-design) repo — clone it side by side if you want the Studio.

What the split means in practice:

- **`open_studio` still exists** as one of the 8 MCP tools; it starts the
  Studio only if `intent-design` is installed in the project (or
  `INTENT_STUDIO_ENTRY` points at a studio entry script). Otherwise it fails
  with an explicit error naming both options.
- **`intent studio`** prints a pointer to `intent-design` instead of starting
  a server.
- **Interview → brief → scene → export** (everything except visual editing)
  is fully in this repo and unchanged.

## Status (2026-12-29)

**Progress: 100% complete** (13 of 13 listed tasks done; this is a release candidate, not a finished product). Automated strict-judge score on the real MCP flow: 11/12 (92%), matched, no-zero - below the 97-99% target; see `docs/intent-match-rubric.md` and `scripts/strict-judge.mjs`.

- [x] Split the Prototype Studio into `intent-design` (`packages/studio`, `packages/server`, 21 Playwright specs, design docs)
- [x] Two install modes: `intent setup --mode auto` (default) and `--mode gated`; `intent setup --uninstall`
- [x] `open_studio` resolves the `intent-design` entry (`INTENT_STUDIO_ENTRY` or installed package) with bounded, token-redacted diagnostics
- [x] `intent studio` exits with a pointer to `intent-design`
- [x] `pnpm context:check` and `pnpm docs:index` green for the 8-package workspace
- [x] Fresh post-split `pnpm verify` green on Windows (13/13 steps; see Verification below)
- [x] Source/tag release `v0.9.0-rc.6` (no new npm artifact; `npm whoami` returned `ENEEDAUTH`)
- [x] Honest status in `README.md`, `RC.md` (Known limits) and `CHANGELOG.md`
- [x] `intent-design` repo published at https://github.com/BilalAjmad/intent-design
- [x] Post-split CI green observed on GitHub Actions (intent repo run `52147928270`, 2026-12-27: windows-latest, ubuntu-latest, macos-latest and e2e all green after one flaked Windows job passed on rerun; run `52145907632` earlier that day could not acquire a macOS runner/capacity; design repo: run `52145430409` green including 81/81 Design E2E)
- [x] `intent-design` `pnpm design:e2e` (81/81 Playwright specs pass, 2026-12-27) and post-split `open_studio` HTTP 200 (live seam verified: the returned Studio URL answered HTTP 200)
- [x] 2026-12-28 dependency audit remediation: root pnpm overrides pin `cross-spawn@7.1.2`, `minimatch@^11.0.10` (lockfile 11.0.28) and `hono@4.13.28`; fresh `pnpm audit` reports "No known vulnerabilities found" (was 1 critical, 2 high, 2 low). Fresh `pnpm verify` passes 13/13 steps with unit+integration **673/673** on the new lockfile. `intent-design` re-verified against the updated packages: build/lint green, unit **73/73**, Design E2E **81/81**
- [x] Strict automated judge replaces human Gate 1 / 3-stranger human scoring per owner direction (2026-12-29): `scripts/strict-judge.mjs` (deterministic, self-test pass/fail fixtures, no LLM). Real MCP stdio E2E flow (`node tests/e2e/prototype-flow.mjs --root <dir> --keep`) scored **11/12 (92%), matched, no zero** (automated-judge, scripted-agent intent; 2026-12-29). This is below the 97-99% target and is NOT human validation. Kept pre-fix evidence `C:\Users\AFZAAL KHAN\AppData\Local\Temp\strict-judge-flow-8d1805c7\evidence` is missing `request.txt` and fails the judge (missing required evidence). `npm publish` remains blocked (`npm whoami` => `ENEEDAUTH`).

## Two install modes

Intent ships two **separate** installation paths. Pick one; they write different
files, so running both is only needed if you want both behaviours.

**Mode 1 — Auto (`intent setup`, default `--mode auto`).** Writes the `intent`
MCP entry plus a **standing rules block** in the agent's rules file
(`CLAUDE.md` / `AGENTS.md` / equivalent). Every configured agent then follows
Intent by itself for design/UI work — one-question interview, Studio editing —
with **no slash command typed**. No command files are written.

**Mode 2 — Gated (`intent setup --mode gated`, or `intent init`).** Writes the
MCP entry plus **slash-command files only** (`.claude/commands/intent.md`,
`.cursor/commands/*.mdc`), and no standing rules. Nothing runs until the user
types `/intent` (interview) or `/prototype` (Studio). `intent init` also
creates the `.intent/` project folder and an `AGENTS.md` block whose wording is
gated: the agent must wait for the command.

Flags for both: `--yes --all --agents a,b --scope user|project --dry-run
--uninstall`. `--uninstall` always removes every Intent target regardless of
mode. The two modes are independent: use only one, or both (same rules
underneath).

Intent raises intent match toward a **97–99% target** in two steps:

1. **Deep interview** — Before building anything, the agent interviews you in
   micro-detail (goal, users, screens, flow, style, content, behavior, edge
   cases) until it truly understands what you want.
2. **Prototype Studio** — You edit the result visually in a clickable HTML
   prototype instead of describing changes in words.

Intent works with your existing coding agent (Claude Code, Cursor, etc.) via
MCP tools — no API keys, no LLM calls inside the repo, no cloud. The
`.intent/` folder on your filesystem is the single source of truth.

### Universal setup (explicit command only)

`intent setup` detects installed agents and shows a preselected checklist. It
merges the `intent` MCP entry plus the mode's targets — `auto`: standing rules;
`gated`: slash-command files — for each selected agent, backs up before every
write, preserves other config keys, and prints a final table (the header names
the active mode). Flags: `--yes --all --agents a,b --scope user|project --mode
auto|gated --dry-run --uninstall`. Only this **explicit** command may edit
user-level agent config;
npm lifecycle scripts never do (rule R-B31). Agents whose config format could
not be verified on 2026-11-21 get a manual snippet instead of a guessed edit;
see `docs/versions.md`.

In a project, `/intent` runs the interview only (one question at a time, no
hard limit, server meter capped at 89 while a required topic is uncovered).
It ends by saving `.intent/briefs/<id>.json`. `/prototype` requires that
approved brief, writes art direction into scene metadata, opens the Studio and
exports HTML. Both come from one canonical source in `@intent/skills` and are
drift-tested; agents without slash commands get `intent:` / `prototype:` triggers.
The anti-AI-slop rules in `.intent/rules/design-principles.md` are enforced by
the linter where possible; they reduce generic output but cannot guarantee taste.

## Verification

2026-12-28 re-verification (Windows 11, Node v22.23.4, pnpm 9.7.1, after the audit overrides + lockfile update): `pnpm audit` -> **No known vulnerabilities found**; `pnpm verify` -> **13/13 steps PASS**, unit+integration **673/673**, prototype E2E **14/14**. The sibling `intent-design` repo was re-verified against these packages the same day: `pnpm build` and `pnpm lint` exit 0, `pnpm test` **73/73** (16 studio + 57 server), `pnpm exec playwright test --reporter=line` **81 passed**.

Post-split verification on 2026-12-27 (Windows 11, Node v22.23.4, pnpm 9.7.1): **13/13 steps PASS** on the 8-package workspace - install, build, typecheck, lint, unit+integration **673/673**, multi-process tests, sigkill test, mutation proof **5/5**, visual diff **6/6**, smoke **5/5**, prototype E2E **14/14**, `docs:index` and `context:check`. The single `pnpm verify` process was cancelled by a harness server restart after step 9, so steps 10-13 were re-run individually and all passed. The historical 2026-12-01 full `pnpm verify` passed **13/13 steps** (unit+integration **746/746**, prototype E2E (MCP stdio) **14/14**, `context:check` green); evidence: `VERIFY-REPORT.md` and `tests/smoke/2026-11-25/final-rc5-verify.log`. The `open_studio` cold-start root cause is recorded in `tests/smoke/2026-11-25/studio-cold-import-diag.log` (cold `@intent/server` import 23,233 ms); the fix keeps the deadline bounded. CI was observed green at code head **`cb60f28`** on 2026-12-01 (run `46592997747`): windows-latest, ubuntu-latest, macos-latest and the Playwright e2e job all `success`. Earlier rc.4 run `46295442549` was also green. Post-split, CI was observed green at head **`a4b2210`** on 2026-12-27 (run `52147928270`, after a rerun of one flaked Windows job — a `multi-process.test.ts` revision-sequence gap on first attempt that passed on rerun; all four jobs `success` including macos-latest). The earlier same-day run `52145907632` could not acquire a macOS runner at all (capacity).

| Step | Status | Evidence |
|------|--------|----------|
| install | PASS | lockfile up to date, 8 workspace projects |
| build | PASS | 8/8 packages build clean |
| typecheck | PASS | 0 errors |
| lint | PASS | 0 errors |
| unit+integration tests | PASS | **673/673 across 8 packages** (post-split, 2026-12-27); 746/746 across 11 packages on 2026-12-01 |
| multi-process tests | PASS | 2/2 different-objects, 2/2 same-object |
| sigkill test | PASS | SIGKILLed stale scene lock reclaimed |
| mutation proof | PASS | 5/5 mutations detected (lock, conflict, scope, descendant-lock, schema) |
| visual diff (Playwright) | PASS | visual pixel-comparison tests pass (threshold 0, no stored baselines); the 2026-11-29 verify runs the visual-diff and smoke specs — the full-suite count was 102/102 on 2026-11-18 and was not re-counted in this run |
| smoke test (Playwright) | PASS | tier-1 smoke pass, incl. init→doctor→export→open-with-no-network |
| prototype E2E (MCP stdio) | PASS | **14/14**: real CLI process, `create_object` → `apply_patch` → `validate` → `intent export`, plus `E_NOT_FOUND` on a missing object |
| docs:index | PASS | docs/INDEX.md regenerated |
| context:check | PASS | 500-line budget respected (run `pnpm context:check` for the live report) |

Interview-tab evidence (2026-11-15): TC-INT-17 (Studio answer wins, returned once) 3/3; TC-SRV-04 (SSE Last-Event-ID replay of 100, `resync` on larger gap) 2/2; TC-STU-08 (tab card content equals plain-text card) pass; TC-INT-E2E (agent asks via ask_user → answer clicked in Studio → get_feedback returns it once) pass; axe-core 0 critical/serious on the tab.

Stdio MCP evidence (2026-11-25): `intent mcp` (trd 14.3) starts the MCP server on stdio; a real `@modelcontextprotocol/sdk` client lists **exactly the eight tools** over stdio (`ask_user`, `get_scene`, `get_feedback`, `apply_patch`, `create_object`, `delete_object`, `validate`, `open_studio`), and stdout carries only MCP JSON-RPC (stderr empty). Schema/output-shape evidence is from the 2026-11-15 TC-MCP-15 baseline; rc.4 added `create_object`/`delete_object` and deterministic MCP-stdio E2E coverage.

Run `pnpm verify` to regenerate `VERIFY-REPORT.md` (gitignored).

AEGIS agent-driven GUI evidence (2026-11-29): `tests/smoke/2026-11-25/aegis/` contains 16 Studio-only screenshots, an 11.2 s compiled screenshot sequence, and `aegis-gui-agent-driven.md`. It verifies frame switching, layer selection, annotation drag, feedback queue, Send, tabs, and OS-level mouse input in the real Studio. This is **agent-driven, not human**; Human Gate 1 remains open in `tests/smoke/CHECKLIST.md`.

### What we claim

- The exporter never emits external network requests: all styles are inline CSS; fonts are the system stack; images are inlined data URIs or dropped.
- The exporter performs HTML escaping on all text content, attributes, and URLs; CSP meta is emitted; `<img src>` requires a data: URI of an allowed raster MIME type.
- `pnpm verify` can be relied on in CI; the full 13-step suite exits 0 on green runs.

### What we don't claim (honest limits)

- **The interview has no hard question limit (final master order 2026-11-21).** It keeps asking — past any soft cap — until every required topic is covered and the user picks "Exactly right". The meter is honest: the server caps it at **89** while any required topic is uncovered, and 100 is reachable only from real evidence (`reason` names a still-uncovered topic). The "97–99%" figure belongs to the acceptance-rate target, not to the interview meter, and is never claimed as a measured result.
- **Intent's "97-99% intent match" target is not met by measured evidence in this repo.** The meter computes a weighted understanding score from slot evidence only (it cannot be inflated by the agent), but no human-judged production session produced a 97-99% acceptance-rate number. A strict automated judge now exists (`scripts/strict-judge.mjs`, deterministic, self-test pass/fail fixtures, 2026-12-29) and a real MCP stdio E2E flow scored **11/12 (92%), matched, no zero** (automated-judge, scripted-agent intent). This is evidence of the pipeline + judge, not human validation, and it is below the 97-99% target.
- **CI is observed green, but only for the runs listed above (`46295442549` at rc.4, `46592997747` at `cb60f28`, and `52147928270` at `a4b2210` post-split).** GitHub forces Actions onto the Node 24 runtime (Node 20 deprecated) and prints annotations to that effect; these are warnings, not failures. The 2026-12-27 post-split green run needed one rerun of a flaked Windows `multi-process` job (revision-sequence gap; passed on rerun), and the earlier run `52145907632` that day could not acquire a macOS runner (capacity). No macOS/Ubuntu benchmark re-measurement has been done (the bench tripwires are CI-host-relative, see `bench.test.ts` and `docs/security.md`).
- **Interview completion has not been driven end-to-end by a human in a fresh session.** The `ask_user` tool persists the pending question and the Studio Interview tab renders it; the real-UI roundtrip (agent asks → user answers in Studio → `get_feedback` returns it once) is tested at the HTTP/Playwright layer, and a scripted-agent simulator runs full interviews through the real handler (`interview-simulator.test.ts`). An agent-driven Kilo Code 7.8.31 session did start an interview from a plain prompt; `tests/smoke/CHECKLIST.md` labels that row "agent-driven" and leaves the human-gate rows "Not run".
- **The Studio SPA shell was built and tested pre-split** (Inspector / Feedback / Interview tabs, Playwright suite 102/102); it now lives in `intent-design` with its own 21 Playwright specs, and that suite is not run in this repo. What does NOT exist yet is the measured acceptance-rate story — the 97–99% target is unproven by this repo.
- **No human live Claude Code or Cursor session has been driven end-to-end by this repo.** The connection steps are verified against the official docs (2026-11-21, see `docs/versions.md`), and `intent mcp` round-trips tools with a real MCP client over stdio. An agent-driven Kilo Code session and deterministic scripted E2E runs exist; neither is a human trial. `tests/smoke/CHECKLIST.md` records which rows were actually exercised and which remain "Not run".

## Install

```powershell
cd /path/to/intent
pnpm install
pnpm build
```

## Use

```powershell
# 1. Initialize an Intent project in your project folder
node packages/cli/dist/cli.js init

# 2. Run diagnostics
node packages/cli/dist/cli.js doctor

# 3. Export a scene to HTML prototype
node packages/cli/dist/cli.js export -s default -o my-app.html
```

Then open `my-app.html` in your browser.

### Full CLI reference

| Command | What it does |
|---------|-------------|
| `intent init` | Initialize a new Intent project (creates `.intent/`) |
| `intent doctor` | Check project health |
| `intent export -s <sceneId> -o <file>` | Export a scene to HTML |

## Connect an agent (Claude Code, Cursor)

Intent exposes 8 MCP tools over stdio (`intent mcp`): `ask_user`, `get_scene`, `get_feedback`, `apply_patch`, `create_object`, `delete_object`, `validate`, `open_studio`. `intent init` already merges the server into both agent configs for you (project scope); the steps below are what the docs say to do from there. Checked 2026-11-21; see `docs/versions.md`. **No human live agent session has been run by this repo; agent-driven and scripted sessions exist (see `tests/smoke/CHECKLIST.md`).**

### Claude Code (project scope)

1. `intent init` has written `.mcp.json` at the repo root — entry: `{"command": "<absolute node>", "args": ["<absolute cli.js>", "mcp"]}` (no `type` = stdio). Equivalent by hand: `claude mcp add --scope project intent -- <node> <cli.js> mcp`.
2. Run `claude` in the project. The server shows as **pending approval**; approve it in the interactive session (workspace trust). Nothing is connected before you do.
3. `claude mcp list` shows it connected with eight tools. `CLAUDE_PROJECT_DIR` is set for the spawned server.

### Cursor (project scope)

1. `intent init` has written `.cursor/mcp.json` — entry: `{"type": "stdio", "command": "<absolute node>", "args": ["<absolute cli.js>", "mcp"]}`.
2. `agent mcp list` shows the server and its status; if not enabled: `agent mcp enable intent`. Cursor asks before using MCP tools by default. Editor and CLI share the same files.

See `docs/USAGE.md` for the first-session script and the manual trigger line.

## Honest notes

- Intent makes no network requests. Your coding agent may send scene and
  interview content to its own model provider.
- No API key is needed for Intent.
- M2/M3 are **partially built**, not complete: engine growth, the M2 linter
  ruleset, annotations, Studio overlay, keyframes/animations, intent profile
  and interview metrics are present; the RenderModel refactor, the M2.C
  remainder and M3 are not done. See `RC.md` → "Known limits" for the dated,
  evidence-backed list. The rc.6 GitHub pre-release is published at
  https://github.com/BilalAjmad/intent-communication/releases/tag/v0.9.0-rc.6
  with release notes; npm publish is blocked (`npm whoami` → `ENEEDAUTH`). The rc.4
  tarball remains the last installed-artifact evidence; no new rc.6 tarball was built.
- CI (Ubuntu/macOS/Windows) was green at code head `cb60f28` on 2026-12-01 (run
  `46592997747`, 4/4 jobs success) and after the rc.6 flaky-test fixes (run
  `46623820644`, 4/4 jobs success); macOS/Linux pixel fidelity is still unmeasured.

## Uninstall

1. Remove the `intent` entry from `.mcp.json` and `.cursor/mcp.json` (keep your other servers).
2. Remove the generated rule-file blocks from `AGENTS.md` (and any pointer blocks this repo added).
3. Delete `.intent/`.
4. It is not published to npm, so there is no package to uninstall yet.
