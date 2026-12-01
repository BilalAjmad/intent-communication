# Changelog

## 0.9.0-rc.5 - 2026-12-01

### Fixes

- `open_studio` now survives cold `@intent/server` module resolution with a bounded startup deadline, redacted diagnostics, stdio cleanup, and child termination on failed starts.
- Removed local test flakiness from slow file-lock release and real MCP process startup by giving those tests bounded deadlines; assertions are unchanged.

### Documentation

- Recorded the cold-start root cause, fresh `pnpm verify` evidence, and the green multi-OS CI run for the final code fix.
