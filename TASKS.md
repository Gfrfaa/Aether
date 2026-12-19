# Tasks

Status markers: `[x]` done, `[ ]` pending, `[~]` in progress. The IDs (I1, R1 and so on) refer to [AUDIT.md](AUDIT.md). The D numbers refer to [DECISIONS.md](DECISIONS.md).

## Phase 0 · Audit and baseline ✅

- [x] Import Opensky 0.9.2 with its license and attribution, audit, write the docs (PR #1)

## Phase 1A · Foundations ✅ (in review)

- [x] Windows CI status confirmed (see AUDIT.md §8). Check, native-desktop smoke, signature tests and packaging pass on windows-latest. The packaged-Whisper restart check fails (open item below)
- [x] Corrected the Phase 0 idle analysis (AUDIT.md §7)
- [x] Performance monitor `app/perf.js` and benchmark `npm run bench`, per state
- [x] Every IPC handler checks its sender frame. Payloads are validated (I8)
- [x] Atomic preferences and workflow writes. A damaged file is kept aside (I7)
- [x] SkyFall identity, data-folder migration, upstream update checks off (R1, R2, D9)
- [x] AGENTS.md and copilot instructions no longer gate every session on the upstream announcement (R3)
- [x] Global, configurable emergency stop, Ctrl+Alt+Shift+S by default (D8, I11)
- [x] Provider interface and Claude Code detection (not installed / not signed in / other sign-in / ready). No inference (D3)

## Open items found in Phase 1A

- [ ] **Windows: the packaged Whisper server doesn't restart within 30 s after being killed** (`scripts/check-whisper.js`, CI step "Transcribe a recording with the packaged speech server"). The first start takes 3.6 s. Reproduce on the laptop, then fix
- [ ] **On the laptop:** run `node scripts/claude-detect.js` once signed in to Claude Code and, if convenient, once signed out. Send back its output. It prints the path, version, state, message, sign-in method, end date and the *names* of the fields `claude auth status` answered with, never their values or the raw output. Checks that the parser matches a real install
- [ ] Run `npm run bench` and `npm run bench -- --setup` on the target laptop. Linux can't measure "executing" or "listening" (no input tool, no voice provider)
- [ ] Setup's animated sky costs about 7.5% CPU in its renderer and 3.5% in the GPU process under software rendering. Measure on Windows, then decide (Phase 1C)
- [ ] Rename of internal lowercase names (`OPENSKY_*` environment variables, `opensky:` IPC channels, `bin/opensky-cli.js`, the autostart `.desktop` file). Deferred: they're not visible, and renaming them breaks settings people already have
- [ ] Docs under `docs/` and PRODUCT.md, DESIGN.md and SECURITY.md still describe Opensky. Rewrite as features change
- [ ] Settings page rows for Claude status and the stop shortcut (needs a design per DESIGN.md first, Phase 1B/2)
- [ ] Code signing and a SkyFall release feed. Updates stay off until both exist. With the certificate: put its publisher name in `build.publish.publisherName`, pass the same list to `Updates`, and pass `-Publisher` to `scripts/verify-windows.ps1` in `verify-downloads.yml` (D10)

## Phase 1A review fixes

- [x] 03 · Upstream publisher removed from the build. Updates need a repository and SkyFall's own publisher, and on Windows the packaged list must match (D10)
- [x] 04 · `claude auth status` parsing fails safe. "Ready" needs exit code 0 and `authMethod` exactly `claude.ai`. Anything else is not signed in, signed in another way, or "an answer SkyFall doesn't recognise". `scripts/claude-detect.js` prints what SkyFall detects (run it on the laptop, above)

## Phase 1B · Next (not started)

- [ ] Claude requests through `claude -p --output-format stream-json`: built-in tools off, SkyFall's validated tool set only, cancel wired to stop. Check for `--bare` becoming the default
- [ ] "Connect Claude" (`claude auth login`) and "Disconnect" in settings
- [ ] Claude timings: process start, first streamed token, total
- [ ] Local execution, Windows UIA helper, task state, semantic verification, bounded recovery (D5)
