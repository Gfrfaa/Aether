# SkyFall Windows handoff

> Merged into `claude/clever-bell-vd6zqr` in `3d422fd` (Codex commits up to `a9a7456`). Foreground targeting is now the `multiDisplay` setting; see the merge commit for what changed.

Work from `skyfall-continuation`, based on Claude’s `76e24f3`. The local branch contains changes that are absent from the remote Claude branch. The requested platform is **Windows only**. Keep the existing cross-platform code intact.

## Changes to review

- `7364226` pins a typed request to one monitor on Windows when [foreground targeting](PRODUCT.md#seeing-the-screen) is enabled. After the merge this is the `multiDisplay` setting (`"multiDisplay": true` in `preferences.json`, off by default), not the `SKYFALL_FOLLOW_WINDOW` environment variable, and it applies to requests a model serves and to `show numbers` with its numbered choices; other built-in commands such as `screenshot` stay on the main screen. Capture, the control map, the overlay and pointer input use the same display. Live voice sharing stays on the primary screen. A single UI Automation reply supplies both a field’s text and its identity.
- `9358d78` reads the Windows Shell’s full-screen Direct3D notification state before showing the bar. It skips optional warm-ups and automatic microphone startup during gaming. Explicit requests still run. `e4f0b38` supplies this signal to the emergency-stop test fixture.
- `3f8674c` places the verifier’s field read after any required approval and before the final screen and focus check. Windows checks for takeover during the wait and checks the foreground again before scrolling.
- The seven registered helper kinds already match the list in [resources.js](app/resources.js). The regression test is in [resources.test.js](test/resources.test.js).

## Reproduce the checks

Use Node.js 24 in a disposable checkout without personal credentials. From the project root, run these PowerShell commands after reviewing the branch.

```powershell
node scripts/check-lockfile.js
npm ci --ignore-scripts
node --test test/windows-fullscreen.test.js test/resource-wiring.test.js test/display-wiring.test.js test/multi-display-wiring.test.js test/verify-facts-wiring.test.js test/emergency.test.js
npm run check
npm run smoke
```

Before the merge, all 68 focused tests passed. Formatting and the Electron smoke test passed. The full suite had 1,605 passes, no failures and four Windows-only skips covering package lookup, UI Automation script compilation, helper lifetime and snapshot timing.

The cloud run used Node.js 24 and a virtual Linux display. Windows driver calls, the model and user actions were simulated. The smoke test exercised the Electron windows, approval cancellation, offline workflows, synthetic audio and shutdown. No real account, microphone, screen sharing or desktop input was used.

## Windows 11 checks still needed

1. Turn on `multiDisplay` and check the [mixed-DPI scenario](docs/overnight/LAPTOP.md#two-monitors-with-different-scales-row-10) with a secondary display left of and then above the primary. Include a display removal during approval. Verify that a missing or ambiguous capture source shares nothing.
2. Check a Direct3D game in exclusive mode, then a maximized app. Windows may not report a borderless game as exclusive. Check that a manually requested action works and automatic microphone startup stays off during gaming.
3. Check Stop and a same-window focus change while verifying a sample edit field. The destination must receive no typed text if the target changed. Never use real private data.
4. Investigate the packaged Windows Whisper restart timeout in [the restart test](scripts/check-whisper.js). Reproduce it before changing timeouts. Record the program, startup duration, exit code and restart result. Keep recordings and secrets out of logs.
5. The Claude Code provider still defaults to text-only mode. Leave image transfer disabled pending the owner’s permitted probe. Follow [D3](DECISIONS.md) and the consent requirements in [AGENTS.md](AGENTS.md).

No merge, push, release or account changes were performed.
