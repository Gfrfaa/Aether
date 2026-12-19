# SKYFALL — PHASE 1A REVIEW FIXES

Fix the items below before Phase 1B. Make one commit per item, each with tests. Read `docs/prompts/README.md`, AGENTS.md and DECISIONS.md first.

## 01 — Emergency stop must never fail silently

`EmergencyStop` (app/emergency.js) sets `lost` when the saved shortcut could not be used, and returns `null` when no shortcut could be registered. Nothing reads either.

- When the shortcut that is active differs from the saved one, or none is active, tell the person clearly in the bar, once per start. Say which keys stop SkyFall now, or say that no stop shortcut is active and that Esc and the Stop button still work.
- Put the active stop shortcut and its state in the settings data (`settings()` in app/main.js), so a later settings page can show it.
- New words need Korean and Chinese entries in app/i18n.js.

## 02 — Check for a clash with the open-bar shortcut at startup

`emergency.start(config.stopShortcut)` runs before the open-bar shortcut is known. If the two are the same, the stop shortcut registers first and the bar's shortcut silently moves.

- Register the bar's shortcut first, then start the emergency stop with the bar's shortcut passed as `taken`.
- Do the same whenever the bar's shortcut changes later (`hotkey.change`).
- On GNOME and in Wayland-only mode the bar's shortcut is set by the desktop. Keep whatever behaviour is correct there and say what you chose.

## 03 — Remove the upstream publisher from the build

package.json `build` still names `publisherName: "Monstar Lab Pte Ltd"` beside the SkyFall release URL. `scripts/verify-windows.ps1` and `test/verify-windows.ps1` default to the same name.

- Remove or neutralise the upstream publisher everywhere it is a default.
- Do not disable signature verification. With updates off (D9) nothing is downloaded. When SkyFall has a certificate, its publisher name goes here.
- Make sure no code path can verify an update against the upstream publisher or skip verification. Add a test that pins this. Record the choice in DECISIONS.md.

## 04 — Make Claude Code detection verifiable and fail safe

The parsing of `claude auth status` (app/intelligence/claude-code.js) has only been tested against fakes.

- Add `scripts/claude-detect.js`. Run with `node scripts/claude-detect.js`, it prints what SkyFall detects: where it found `claude`, the version, the state, the message and the sign-in method. It must not print the raw output of `claude auth status`. It may print the *names* of the JSON fields it saw (never values), so the owner can report a format change.
- Make the parser fail safe. Unexpected output (not JSON, an array, missing or non-string `authMethod`, extra text around the JSON, exit code 0 with `authMethod` "none", a non-zero exit with a subscription method) never yields "ready". "Ready" requires exit code 0 and `authMethod === "claude.ai"` exactly. Everything else maps to a defined state with a plain message.
- Do not add an npm script (package.json belongs to item 03). List the script in TASKS.md under things to run on the laptop.

## 05 — macOS CI

The smoke test fails on macos-latest since the Phase 1A commits: `scripts/smoke.js:397`, "Timeout waiting for setup for another AI". After `row("API key").click()` in the settings "switch" page, the setup window never becomes visible. Linux passes the same step, and the import commit passed on macOS. Find the cause, fix it without weakening the check and explain the failure.

## Verification

- `npm run check` must pass.
- `npm run smoke` must pass on Linux. Run it as the unprivileged user: `/tmp/claude-0/s/614386744974/scratchpad/smoke.sh`.
- Report the actual output. Do not push; the lead pushes after review.
