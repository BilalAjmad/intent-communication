# Changelog

## Unreleased

### Added

- Two separate install modes for `intent setup`: `--mode auto` (default) writes the MCP entry + standing rules only, so every configured agent follows Intent with no command typed; `--mode gated` writes the MCP entry + slash-command files only, so nothing runs until the user types `/intent`. `--uninstall` still removes every Intent target regardless of mode.
- `intent init`'s `AGENTS.md` block now states the gated contract: the agent must wait for `/intent` / `/prototype` before touching Intent tools.
- `INTENT_STUDIO_ENTRY` env var: `open_studio` resolves the Studio server entry from it first, then from an installed `intent-design` package; if neither exists it fails with a structured `IntentError` telling the user to install `intent-design` or set the env var (instead of silently spawning nothing).

### Changed

- `intent setup` no longer writes rules and slash commands in one pass; its output header names the active mode, and agents with no target for the selected mode are reported as skipped with a note instead of silently configured.
- **Repository split (2026-12-27):** the Prototype Studio moved out to the separate `intent-design` repo (`packages/studio`, `packages/server`, the 21 Studio Playwright specs, the `--studio` E2E variant, and `docs/design.md` / `docs/ui-craft-brief.md` / `docs/superdesign-integration.md`). This repo now contains only the Intent side: schema, core, linter, adapters-node, engine, mcp-server, skills, cli. `intent studio` still exists as a command but exits with a pointer to `intent-design`; the `open_studio` MCP tool contract (8 tools) is unchanged and is exercised in tests via a bundled stub (`INTENT_STUDIO_ENTRY`).

### Security

- 2026-12-28 dependency audit remediation: root pnpm overrides now pin `cross-spawn@7.1.2`, `minimatch@^11.0.10` (lockfile 11.0.28) and `hono@4.13.28`, closing the audit's 1 critical, 2 high and 2 low findings. `pnpm audit` reports "No known vulnerabilities found"; `pnpm verify` remains 13/13 (unit+integration 673/673).

### Fixes

- Serialized `@intent/mcp-server` test files (`fileParallelism: false`, same pattern as `@intent/engine`): tests that spawn a real studio server or do timed file I/O were blowing the default 5s timeout under sibling-worker contention in CI. Assertions unchanged.

## 0.9.0-rc.6 - 2026-12-01

### Fixes

- Made performance-sensitive CI tests deterministic without weakening assertions: serialize workspace packages in CI, disable `@intent/engine` file parallelism, and isolate the MCP `get_feedback` test from the real `open_studio` server's interview lock.
- Added a bounded `30s` timeout to the MCP `get_feedback` missing-scene test; its `feedback: []` assertion is unchanged.

### Verification

- `pnpm verify` 13/13, unit+integration 746/746, prototype E2E 14/14 on `final-rc6-verify.log`.
- Three-OS CI plus E2E green after the flaky-test fixes: run `46623820644`; final rc.6 CI run recorded separately.

## 0.9.0-rc.5 - 2026-12-01

> `v0.9.0-rc.5` was tagged before its own CI completed; the tag is left immutable, no GitHub release was created for it, and `v0.9.0-rc.6` supersedes it.

### Fixes

### Fixes

- `open_studio` now survives cold `@intent/server` module resolution with a bounded startup deadline, redacted diagnostics, stdio cleanup, and child termination on failed starts.
- Removed local test flakiness from slow file-lock release and real MCP process startup by giving those tests bounded deadlines; assertions are unchanged.

### Documentation

- Recorded the cold-start root cause, fresh `pnpm verify` evidence, and the green multi-OS CI run for the final code fix.
