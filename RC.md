# Intent — Release Candidate Status

> **Current status: 2026-12-01 — v0.9.0-rc.6 (release candidate, source/tag release).** Eight MCP tools, a create-first `/prototype` path (`create_object` → `apply_patch` → `validate` → `intent export`), and a deterministic MCP-stdio E2E that runs in CI. A fresh `pnpm verify` on 2026-12-01 passed **13/13 steps** (unit+integration **746/746**, prototype E2E **14/14**, `context:check` green); evidence is `tests/smoke/2026-11-25/final-rc6-verify.log`. The cold-start root cause is in `tests/smoke/2026-11-25/studio-cold-import-diag.log` (cold `@intent/server` import 23,233 ms) and is fixed in code head `cb60f28`. CI was observed green at `cb60f28` on 2026-12-01 (run `46592997747`) and after the rc.6 flaky-test fixes (run `46623820644`: windows-latest, ubuntu-latest, macos-latest and e2e all `success`). The rebuilt rc.4 tarball (shasum `239a9f504b1d6b9b98094bd060d0e38548d1a01b`) remains the last installed-artifact evidence with **15/15** E2E including `open_studio` HTTP 200; no new rc.6 tarball was built. Everything from "Date: 2026-11-16" down to "Planned versus actual" is the **dated 2026-11-16 record**, kept for audit: it says six tools and "nothing pushed or tagged", which was true then and is not current state.

> **2026-12-29 update (strict automated judge, owner-directed):** human Gate 1 / 3-stranger human scoring was replaced by a strict automated judge (`scripts/strict-judge.mjs`, deterministic, self-test pass/fail fixtures). Real MCP stdio E2E flow (`tests/e2e/prototype-flow.mjs`) scored **11/12 (92%), matched, no zero** (automated-judge, scripted-agent intent) on 2026-12-29. This is below the 97-99% target and is NOT human validation. Kept pre-fix evidence `C:\Users\AFZAAL KHAN\AppData\Local\Temp\strict-judge-flow-8d1805c7\evidence` is missing `request.txt` and fails the judge. `npm publish` remains blocked (`npm whoami` => `ENEEDAUTH`). See README for current status.

Date: 2026-11-16
Scope: M1, in-tree state at the current working tree (M2.A engine growth and M2.B/M2.C slices landed on top of M1). Nothing has been pushed or tagged.

> **The M1 gate verdict was NOT READY for v0.1.0 until 2026-11-16. On 2026-11-16 the project owner ruled the remaining evidence classes out of scope (see "Owner rulings" below); the gate is now CLOSED BY OWNER WAIVERS — explicitly NOT the same as "proven on Linux/macOS, against live agents, or by human strangers". None of those three claims is made or implied. Everything else is evidence-backed.**

## Owner rulings (2026-11-16) — what the owner decided, dated, in writing

- **AC-M1-11 (Tier 1 smoke: live Claude Code + Cursor sessions) — WAIVED by owner ruling 2026-11-16.** The Intent project has no agent/runtime dependency and needs no API key. No live agent session was run; `tests/smoke/CHECKLIST.md` remains intentionally empty. This AC is **not satisfied** and is not claimed anywhere in this repo. The demo-D gate no longer depends on it.
- **AC-M1-13 (stranger test with 3 humans) — WAIVED by owner ruling 2026-11-16.** The Demo D infrastructure walkthrough **was executed automatically on this machine (Windows 11) on 2026-11-16** via `tests/tier1-smoke.spec.ts` **5/5 pass** (init → doctor → export → open in browser → zero network requests). That is automated evidence of the *infrastructure*, never a claim that humans tested the product. The 3-stranger test was **not run** and is not claimed.
- **AC-M1-01/04/07/08 (Linux/macOS) — WAIVED by owner ruling 2026-11-16.** No Linux/macOS machine exists in this environment. CI matrix is configured (ubuntu/windows/macos) but was never observed to run; every platform-sensitive result (build/test/fidelity/security) is Windows-11-only evidence. No macOS/Linux claim is made.
- **Gate authority.** By the owner ruling of 2026-11-16, with the three evidence classes above explicitly waived (not faked), the M1 gate is **CLOSED BY OWNER WAIVERS**: M1 is feature-complete and verified on this machine; the waived claims are permanently unmade. Tag/push/publish remain the owner's call alone and were not done — nothing was bypassed.

## What works (verified with evidence, this tree)

- **All 13 verify steps pass** on this machine (Windows 11, Node v22.23.4, pnpm 9.7.1; rerun 2026-11-29): install, build, typecheck, lint, unit+integration **746/746**, multi-process 2/2, sigkill 1/1, mutation proof 5/5, visual diff 6/6, smoke 5/5, prototype E2E (MCP stdio) **14/14**, docs:index, context:check. Evidence: `VERIFY-REPORT.md` (regenerated; gitignored) and `tests/smoke/2026-11-25/verify-rc4-green-2.log`.
- **Full Playwright suite: 79/79** on Windows 11 (includes visual-diff pixel comparisons, smoke, fidelity-pixel 42/42, keyboard-only flow, interview-tab, axe, the summary-change path, and the annotations end-to-end + Inspector force-state specs).
- **Playback of earlier evidence remains valid on this machine** (interview tab, TC-INT-17, TC-SRV-04, TC-STU-08, TC-INT-E2E, axe, /api/patches pagination, envelope, .intent/.gitignore, intent mcp stdio — all previously recorded; code still green today).
- **Interview tab, real code, no fixtures** (this pass): question card with options / "0) Don't know, you choose" / "s) Skip" / why-asked; estimated-understanding meter with topic chips (icon + text); summary screen with `[you said]` / `[chosen by me]` tags and the three buttons; answers POST to `/api/interview/answer` into `.intent/interview/state.json`; Studio answer wins over chat; `get_feedback` returns unconsumed answers once.
- **TC-INT-17** — Studio answer returned by `get_feedback` exactly once; a later chat answer for the same questionId is ignored with a note. 3/3 unit tests pass.
- **TC-SRV-04** — SSE: Last-Event-ID replay of the last 100 events; a larger gap sends `resync`. 2/2 unit tests pass.
- **TC-STU-08** — the Interview tab card content equals the plain-text card. Pass (Playwright, real server).
- **TC-INT-E2E** — real-UI roundtrip: `ask_user` via `/api/mcp` → question visible in the Studio tab → answer clicked in the Studio → `get_feedback` returns it once. Pass.
- **axe-core on the Interview tab: 0 critical/serious.** Pass (Playwright).
- **`GET /api/patches` cursor pagination** — base64url cursor of the last item's `[createdAt, id]`, 200 max per page, stable newest-first ordering, `nextCursor` null at the end.
- **`pnpm verify` no longer exceeds any budget**: after the 2026-11-25 module splits, `schema/src/index.ts` 443 lines, `cli/src/index.ts` 133 lines, `mcp-server/src/index.ts` 112 lines (500-line per-file budget; `context:check` green). Extracted tool/command bodies were compared byte-for-byte against the originals; schema `4/4` + `63/63`, MCP `13/13` + `126/126`, CLI `11/11` + `70/70` pass.
- **MCP responses use the trd 10.1 envelope** (2026-11-15): `{ ok, data }` / `{ ok, error { code, message, details? } }`; `structuredContent` and the text block carry the same object; failures set `isError: true`; structured tool failures (E_LOCKED/E_CONFLICT) map to the error envelope; `validate`'s verdict stays data. 1 MiB/line cap on the stdio transport.
- **`intent init` writes `.intent/.gitignore` (trd 14.3)**: patches/, annotations/, interview/, runtime.json, state.json, tmp/, logs/, metrics.json ignored; scenes/locks/versions/config/profile/design-profile kept — 4/4 tests incl. real `git check-ignore`.
- **`intent mcp` stdio transport (trd 14.3, 2026-11-15):** a real `@modelcontextprotocol/sdk` client lists **exactly the eight tools** (`ask_user`, `get_scene`, `get_feedback`, `apply_patch`, `create_object`, `delete_object`, `validate`, `open_studio`) over stdio; stdout carries only protocol messages (stderr empty); `tools/list` inputSchema derives from Zod (`validate` = documented hand-written exception) and round-trips valid/invalid examples in ajv (36 test-only tests). `intent init` merges the `intent` server into `.mcp.json` + `.cursor/mcp.json` (merge-json; other servers preserved; idempotent; `--dry-run` writes nothing; absolute node/cli.js paths, spaces-safe) — 9/9 merge tests. Tool descriptions ≤120 words each, ≤700 total (trd 10.1).

## What does NOT work / is NOT done (stated plainly, 2026-11-16)

- **A live agent smoke was NOT run — by owner ruling 2026-11-16, the project has no agent/runtime dependency and none is needed.** Nothing agent-dependent was faked: tests/smoke/CHECKLIST.md stays intentionally empty and AC-M1-11 is waived (see Owner rulings).
- **A human stranger test (3 people) was NOT run — waived by owner ruling 2026-11-16.** Demo D's infrastructure walkthrough was executed automatically (tests/tier1-smoke.spec.ts 5/5, Windows 11) — automated evidence only, never a human claim.
- **97–99% intent match is an unmeasured target**, not a measured result. The meter is implemented (capped-89 rule) and golden-tested offline, but no production session has produced the acceptance number.
- **macOS/Linux have never been executed.** CI (ubuntu/windows/macos matrix) is configured but has not been observed to run here. Fidelity calibration is Windows-only. Waived by owner ruling.
- **Interview summary "Change something"** — automated-tested (2026-11-15); edits items in the DOM as contenteditable; no diff/confirmation path for edited items; `Exactly right` marks the interview `complete`. `Ask more questions` records `summaryChoice: "ask-more"` and keeps the interview in progress.
- **The Studio SPA deep-link fallback is deliberately absent** — unknown paths return 404; the SPA is served at `/` only.
- **An interrupted verify run can leave `packages/core/src/patch.ts` restored from git**; `scripts/mutation-check.mjs` is crash-safe (backup + self-heal) since 2026-11-14, but the class of failure exists.
- **The summary "Change something" path IS automated-tested** (2026-11-15): Playwright spec `tests/interview-summary.spec.ts` drives the real flow — summary renders, items become contenteditable via the button, an edit is typed, "Save changes" posts `summaryChoice: "change"` with the edited items, and the answer lands in `.intent/interview/state.json` (pendingQuestion cleared). Pass 1/1.

## Owner-ruled findings from 2026-11-16

- **All dependency vulnerabilities are closed**: `pnpm audit` → **"No known vulnerabilities found"** (was 19 findings incl. 3 critical in the dev/test toolchain). Closed by: zod 3.25.76 → ^4.6.7 (GHSA-mrhx-c7xc-m3w5); vitest 2.1.9 → 5.1.0; vite → 8.3.8 (root + studio); @types/node → ^22; @typescript-eslint → 8.72.2; pnpm override `minimatch@>=7 <11 → ^11.0.1`. Zero shipped-runtime-dep findings throughout; all closures are dev/test toolchain.
- **Linter now ships the full M2 ruleset** (L-TYPE, L-TOKEN, L-STATES, L-ALIGN, L-HIER, L-A11Y, L-CONTENT) with fixture tests (46/46); M1 rules unchanged.
- **React exporter golden files + AC-M1-06 byte-identical determinism test added**; export injection suite unchanged and green.
- **M2/M3 are partially built** (M2.A engine growth + linter M2 ruleset + annotations + Studio overlay + Preview state; RenderModel refactor NOT done; M2.C remainder and M3 not built). M3 remains out of scope for this RC.

## Risks

- **Status “applied” without agent verification**: `apply_patch` marks feedback `applied` on success — the agent could mark its own patch applied; the Studio has no independent verifier. (Mitigation today: human reads the diff; colors/tray are advisory only.)
- **Stale locks can expire while a holder is paused** (>10 s stale reclaim): a suspended OS or a long GC pause can have its lock reclaimed underneath it. Untested on real sleep/wake cycles.
- **SSE fan-out is in-memory, single process**: a server restart silently drops the ring and replayed history; clients must treat `resync` as a full reload. No persistence of `.intent/events` beyond the current process.
- **`.intent/interview/state.json` is rewritten wholesale** on every `ask_user`/answer; a concurrent external edit between read and write is lost. Atomic writes prevent torn files, not lost updates.
- **The SPA CSP pins the two constant preview inline scripts by sha256**: any change to those scripts breaks the preview silently unless the hashes in both policies are regenerated (no automation for this).
- **Pixel fidelity thresholds are zero**; a font or rasterizer difference on a different OS would fail CI without a recalibration. CI is unobserved.
- **All evidence is this one Windows machine** (plus whatever CI shows later). No clean-machine run has happened.
- **No push / no tag / no release has happened** (historical 2026-11-16 statement; superseded by the 2026-11-29 rc.4 release outcome in "Known limits" below). The user decides.

- **zod migrated to `^4.6.7` on 2026-11-16** (was 3.25.76): **GHSA-mrhx-c7xc-m3w5 / CVE-2023-54404 closed** (`$ZodArray` issue accumulation, patched in >= 4.6.6). The tool/list schemas now derive via `z.toJSONSchema(schema, { io: "input" })` (zod-to-json-schema dropped as a direct dep). **`pnpm audit` reports ZERO vulnerabilities found (2026-11-16**, after the vitest 5.1.0 / vite 8.3.8 / @types/node ^22 / minimatch override cleanup (commit 9ff7419)**)**. The 1 MiB stdio line cap and `objectIds.max(50)` mitigations remain in place as defense-in-depth.

## AC-M1 gate audit — evidence per criterion (2026-11-16, this machine; owner rulings dated 2026-11-16)

`pnpm verify` 12/12 PASS (unit 552/552) and full Playwright suite **79/79**, Windows 11, Node v22.23.4, pnpm 9.7.1. Everything below is what those runs prove, what the owner waived, and what remains unproven.

| AC | Verdict | Evidence / why |
|----|---------|-----------------|
| AC-M1-01 | **Pass (Windows) — Linux/macOS waived** | Windows evidence: `init`/`doctor`/`export` in unit + smoke tests (CLI 46/46); real init in temp dir produced correct `.mcp.json` + `.cursor/mcp.json`; smoke 5/5; owner ruling 2026-11-16 waives Linux/macOS observation (CI configured, never observed) |
| AC-M1-02 | Pass | Interview meter + golden-file suites (small/medium/large) pass (packages/core/src/interview/*.test.ts) |
| AC-M1-03 | Pass | contract.test.ts, tool-errors.test.ts, tool-schemas.test.ts: eight tools, every error-code path, E_SCHEMA with issue path, descriptions ≤120/700 words (trd 10.1) |
| AC-M1-04 | **Pass (Windows) — Linux/macOS waived** | multi-process 2/2, sigkill 1/1, lock-stale 4/4, atomic-write tests; Linux/macOS waived by owner ruling 2026-11-16 |
| AC-M1-05 | Pass | Linter 46/46 (M1: L-SCHEMA, L-GRID, L-CONTRAST, L-TOUCH, L-LOCK; M2 ruleset L-TYPE/L-TOKEN/L-STATES/L-ALIGN/L-HIER/L-A11Y/L-CONTENT), each with passing+failing fixture |
| AC-M1-06 | Pass | Engine 104/104 + security 24/24 + **new byte-identical exportToHtml determinism test**; injection neutralized, no external URLs (CSP meta + allowlist) |
| AC-M1-07 | **Pass (Windows) — Linux/macOS waived** | fidelity-pixel 42/42 (test updated: robust anchor; mutation detected deterministically); visual-diff 6/6; Linux/macOS waived by owner ruling 2026-11-16 |
| AC-M1-08 | **Pass (Windows) — CI waived** | 22 server SEC tests + export XSS fixes + 1/1 mutation proof; CI observation waived by owner ruling (matrix configured, never observed) |
| AC-M1-09 | Pass | keyboard-only 2/2, interview-tab spec, 79/79 suite |
| AC-M1-10 | Pass | CLI 46/46 (init incl. --dry-run writes nothing, drift + budget tests) + .intent/.gitignore 4/4 (git check-ignore) |
| AC-M1-11 | **WAIVED — owner ruling 2026-11-16** | Project has no agent/runtime dependency; no live agent session run; CHECKLIST.md empty by design; never claimed |
| AC-M1-12 | **Pass** | typecheck 0, lint 0, docs:index fresh, no `any` in shipped src; **pnpm audit: 0 vulnerabilities found** (zod ^4.6.7, vitest 5.1.0, vite 8.3.8, minimatch override; commit 9ff7419) |
| AC-M1-13 | **Partial — walkthrough PASS, stranger test WAIVED** | Demo D infrastructure walkthrough EXECUTED automatically 2026-11-16 (tests/tier1-smoke.spec.ts 5/5, Windows 11); the 3-stranger human test was NOT run and is waived by owner ruling 2026-11-16; never claimed |

**Gate verdict: M1 is CLOSED BY OWNER WAIVERS (2026-11-16).** With the owner's written rulings above, every M1 acceptance criterion is either evidence-backed on this machine (Windows 11) or explicitly waived — never faked. What is permanently NOT claimed: Linux/macOS verification, live-agent sessions, human stranger testing, 97–99% production acceptance rate. Tag/push/publish remain the owner's call alone and were not done.

## Planned versus actual (PL-11, honest record)

- Planned: 15 M1 steps with demos per slice. Actual: S-1-01..13 Done-local; S-1-14 partial (demo transcribed; Tier 1 checklist unrun); S-1-15 partial (this audit; review.md holds the design-level AC audit).
- Cut per P1: Refine mode and `metrics.json` moved to M2. Parking lot unchanged.
- Scope added beyond the original M1 plan (by explicit rulings): Interview tab (S-1-12-adjacent), `intent mcp` stdio transport (trd 14.3), init MCP merge (.mcp.json + .cursor/mcp.json), trd 10.1 response envelope, `.intent/.gitignore`, docs/versions.md, smoke checklist reset.
- Defects found late and fixed: SSE replay/resync (TC-SRV-04), /api/patches cursor pagination, mutation-check crash-safety, schema/src/index.ts UTF-16 corruption incident (restored from git, re-applied via node scripts), two 500-line budget overruns (mcp-server, server, schema — split into helpers/event-bus/interview.ts), load-flake in TC-INT-17 (explicit 15s timeouts, assertions unchanged), two lint unused-var failures, one zod unconstrained-array gap (objectIds, fixed), one stale test assumption (ask_user shape ×3), one full verify interruption (server restart during lint — fixed and re-run).
- Deliberate scope discipline: M2/M3 untouched; no push, no tag, no publish, nothing bypassed to look green.

## Handoff (2026-11-16)

0. **The M1 gate is CLOSED BY OWNER WAIVERS (2026-11-16).** The demo-D path no longer depends on an agent runtime: the project has no agent dependency and never did.
1. **Do not tag, push, or publish without the owner's explicit instruction.** The waivers are dated and written; the owner remains the sole authority for release.
2. Everything that could be executed and verified on this machine has been (see AC table). Remaining future work belongs to M2 remainder and M3 — not to M1.
3. Keep the 12 verify steps green; if anything regresses, the gate evidence goes stale.

## What the user must decide (cannot be decided by the agent)

- Tag v0.1.0? Publish? Push? (all three are the user's call)
- LICENSE: MIT (completely free for everyone) chosen 2026-11-18 (owner directive)


## Historical snapshot

See `git log --oneline` and the change log in docs/plan.md §19. Earlier RC numbers (379/379 unit, pre-Interview-tab) are superseded by the 2026-11-15 state above.

## Known limits - 2026-12-28 (dependency audit remediation)

- **Dependency audit is clean on the current lockfile.** `pnpm audit` had reported 1 critical, 2 high and 2 low findings (`cross-spawn 7.0.6`, `minimatch 11.0.8`, `hono 4.13.18`); root pnpm overrides now resolve `cross-spawn@7.1.2`, `minimatch@11.0.28` and `hono@4.13.28`. Fresh `pnpm audit` -> "No known vulnerabilities found". Fresh `pnpm verify` -> 13/13 steps PASS, unit+integration 673/673. Sibling `intent-design` re-verified: build/lint exit 0, unit 73/73, Playwright 81/81.
- **Unchanged blockers:** `npm publish` still fails (`npm whoami` -> `ENEEDAUTH`); no new tarball/artifact was built and `v0.9.0-rc.6` remains an immutable source/tag release. Human Gate 1, the 3-stranger human test, and the 97-99% intent match remain unmeasured; the rubric is defined but NOT RUN.

## Known limits - 2026-12-27 (repository split)

- **`open_studio`'s real-server path is not exercised in this repo anymore.** The `--studio` E2E variant, the 21 Studio Playwright specs, and `packages/server`/`packages/studio` moved to the `intent-design` repo. Here `open_studio` is covered by the 8-tool contract tests plus a bundled stub entry (`INTENT_STUDIO_ENTRY`), which prove arg passing, spawn, runtime.json polling, and the not-installed error - not a real Studio HTTP 200. Last real-server evidence: rc.4 tarball E2E **15/15 including `open_studio` HTTP 200** (2026-11-29, pre-split).
- **The `intent-design` repo is brand new (2026-12-27).** Its install/build/test status is reported in that repo's own README; it was not part of this repo's verify run.
- **CI here no longer builds `@intent/studio`/`@intent/server` or runs the `--studio` step**, so a regression in the split seam (entry resolution, error path) is caught by unit/contract tests only, not by an HTTP check.

## Known limits - 2026-11-25 (v0.9.0-rc.4)

- **Human Gate 1 is still open.** The 2026-11-25 Kilo Code 7.8.31 session is agent-driven (a driver script replies with the operator's own stated answers); result cells in `tests/smoke/CHECKLIST.md` are filled only for rows that session actually exercised, and the rest stay "Not run". No human has run `/intent` → `/prototype` end to end.
- **97% intent match is an unmeasured target**, never a result. The agent-driven trial (`tests/trial/`) reports measured numbers with denominators and is labelled as simulated personas.
- **The 3-stranger test was not run.** No human intent-match evidence exists.
- **rc.4 release outcome (2026-11-29):** `work/m1-rc` was fast-forward merged into `main` at `238208d` after two green 3-OS CI runs (`46295442549`, `46296209666`), then pushed. Annotated tag `v0.9.0-rc.4` (object `421ed1e7`, peeled commit `238208d`) is pushed. GitHub pre-release: https://github.com/BilalAjmad/intent-communication/releases/tag/v0.9.0-rc.4 with asset `intent-studio-0.9.0-rc.4.tgz`. `npm whoami` still fails with `ENEEDAUTH`, so npm publish is not done. Tags `v0.9.0-rc.1`..`rc.3` exist; rc.2/rc.3 were released earlier.
- **rc.5 tag outcome (2026-12-01):** immutable annotated tag `v0.9.0-rc.5` was pushed before its own CI completed; macOS CI `46596348835` then failed a flaky 250 ms benchmark at 256.3 ms. No GitHub pre-release was created for rc.5. No new tarball or npm artifact was built; rc.4 remains the last installed-artifact evidence. **rc.6 supersedes it.**
- **rc.6 source/tag release outcome (2026-12-01):** annotated tag `v0.9.0-rc.6` points at the release commit on `main`, with GitHub pre-release https://github.com/BilalAjmad/intent-communication/releases/tag/v0.9.0-rc.6 and notes from `CHANGELOG.md`. CI-only flaky tests were fixed without weakening assertions; 3-OS + e2e CI run `46623820644` was green. No new tarball or npm artifact was built; rc.4 remains the last installed-artifact evidence.
- **CI observed green for rc.4 on 2026-11-29, for the final code fix on 2026-12-01, and after rc.6 flaky-test fixes.** Run `46295442549` at head `6d016d7`, run `46592997747` at head `cb60f28`, and run `46623820644` at head `f60fc99`: `test (windows-latest, 22.x)`, `test (ubuntu-latest, 22.x)`, `test (macos-latest, 22.x)` and `e2e` all `success` (build, typecheck, tests, prototype MCP flow, Playwright). This is build/test/E2E evidence; see the separate fidelity limit below.
- **macOS/Linux fidelity is unmeasured**; CI covers build/test/E2E only, not pixel fidelity.
- **Adapters other than Claude Code, Cursor, Gemini CLI, GitHub Copilot and VS Code MCP are UNVERIFIED** against live docs; they ship manual snippets. Kilo Code in particular: `intent setup` writes rules and slash commands but NOT the MCP entry. Kilo's config is `~/.config/kilo/kilo.jsonc` (`mcp.<name>.{type:"local",command:[...]}`), observed with `kilo mcp list` on 2026-11-25.
- **Kilo Code MCP config was stale on this machine**: it pointed at `intent-communication` (the pre-rename package directory) and the server failed with "Connection closed". Corrected by hand to `intent-studio`. Any machine registered before the rename needs the same fix.
- **Single-file bundle is 11.92 MB** (2.0 MB tarball, shasum `239a9f504b1d6b9b98094bd060d0e38548d1a01b`). Acceptable for a local tarball; the size grew with the added packages. Installed-artifact evidence: `tests/smoke/2026-11-25/installed-rc4-smoke.log` — clean temp prefix, `init`/`doctor`/`export` exit 0, E2E **15/15 PASS** with the Studio variant (HTTP 200), Windows 11 only.
- **`open_studio` is opt-in in the E2E** (`--studio`) because it spawns a real server; the CI e2e job runs that variant so the HTTP path is still exercised.
- **No live Claude Code session was possible**: OpenRouter returns 402 insufficient credits for `z-ai/glm-5.3-flash`.
- **AgentSeeAI OCR is unavailable** (`tesseract` not installed, no `winget`/`choco`), so that OCR path is not claimed. GUI is now covered by AEGIS agent-driven evidence below; it is still not human evidence.
- **AEGIS GUI evidence is agent-driven, not human (2026-11-29).** `tests/smoke/2026-11-25/aegis/` contains 16 Studio-only screenshots, `aegis-gui-agent-driven.md`, and a compiled 11.2 s screenshot sequence (`aegis-gui-agent-driven.mp4`). Verified with real AEGIS CDP/UIA/OS-level input: frame switching (375/816/850 px previews), layer selection + Inspector, annotate/pin, an OS-level drag that changed canvas pixels 0 → 987, feedback draft → sent, all right-panel tabs, and an OS-level click on the Phone button. No human clicked or judged; Human Gate 1 stays open. A fresh post-merge `pnpm verify` is in `tests/smoke/2026-11-25/aegis-main-final-verify.log` (13/13 PASS).
- **Earlier local flakiness was root-caused and re-verified.** `studio-cold-import-diag.log` proved a 23,233 ms cold import; `cb60f28` gives cold starts and real MCP spawns bounded deadlines, redacted diagnostics, and child cleanup. Final `pnpm verify` is 13/13. The remaining limit is that a much slower machine could approach the 60 s cold-start deadline; failures are diagnosed with bounded redacted output rather than hidden. `packages/core/src/bench.test.ts` remains a labelled host-relative tripwire.
- **Studio SPA deep links return 404 by design** (served at `/` only).
- **`apply_patch` marks feedback applied without an independent verifier** (unchanged from 2026-11-16).
