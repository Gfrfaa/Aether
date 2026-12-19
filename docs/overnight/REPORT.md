# Overnight report

Updated after every subphase. Times are UTC, 2026-12-19.

## 1. Finished

**Phase 1A review fixes** (your four items, plus the macOS CI failure).

| Item | Commits |
| --- | --- |
| 1. Emergency stop never fails silently: a bar notice when the keys moved or none could be registered; state in settings data | `6fc2f69`, `3a0bb2b`, `04b63e5` |
| 2. Stop and open-bar shortcuts can't clash at start-up, and the stop is registered before the bar's keys are known | `5471bf2`, `547a5a9` |
| 3. Upstream publisher removed. Updates need SkyFall's own repository **and** publisher. Signature checks were not turned off | `7d4838e`, `decc450` |
| 4. `claude auth status` parsing fails safe; `scripts/claude-detect.js` | `ddda613`, `36b1f26` |
| macOS CI: diagnostics on failure, and one real fix (the stop notice could close an open Settings page) | `3a0bb2b` |

**Item 3 finding.** electron-updater skips the Windows signature check entirely when no publisher name is packaged. Removing the name alone would have turned verification off. SkyFall now refuses to download unless its own publisher is configured (DECISIONS D10).

**Phase 1B, so far.**

| Work | Commits |
| --- | --- |
| Task record and state machine (`app/task.js`) | `bbf33b2`, `5177077` |
| Bounded recovery policy (`app/recovery.js`) | `301a4b7`, `71cd0fa` |
| Read-only verifier (`app/verify.js`) | `982e7b5`, `2b99f6c` |
| Claude requests through `claude -p`: no tools, JSON steps only, checked before anything runs | `e74829f`, `8037c10`, `7e8ea9b`, `d8c5dae`, `d122506`, `258edb0`, `7c76055` |
| Laptop scripts: `claude-detect.js`, `claude-probe.js` | `ddda613`, `6d248af`, `917761c` |
| Level 1 commands: volume, media, window keys, Hindi phrases, local "stop" | `f02e784`, `0882521` |
| Windows UI Automation: timing in CI, then one long-lived helper | `3d33dd4`, `26e6650` |

**In progress.** Wiring Claude into the app (provider choice, Connect and Disconnect, settings rows), then wiring task state, verification and recovery.

## 2. Test results as run

- `npm run check` on a clean copy of `0882521`: 1072 tests, 1068 pass, 0 fail, 4 skipped.
- `npm run check` on a clean copy of `3d33dd4`: 1097 tests, 1092 pass, 0 fail, 5 skipped.
- Linux smoke test (real Electron): passes. It was last run by the build agents on their working trees.
- CI at `6d248af`: Ubuntu, macOS and Windows all pass, including the Windows smoke test and packaging.
- Earlier macOS failures: two runs failed at two different points, and the same code later passed. They are treated as timing-dependent. Diagnostics will print if it happens again.
- Earlier Windows Whisper restart failure: it did not repeat in the two later Windows runs.

## 3. Skipped or reverted

Nothing reverted.

Two independent reviews ran. The first found 14 issues, including an uncertain click that could be repeated, a `cancel()` that could throw, and a verifier that claimed "verified" too easily. All were fixed. The second, of the Claude request code, found 13 more. All were fixed. A third review of the fixes is running.

## 4. Questions waiting for you

See [QUESTIONS.md](QUESTIONS.md).

## 5. To run on your laptop

See [LAPTOP.md](LAPTOP.md). The Claude probe matters most: it settles whether screenshots reach Claude and whether the flags work.

## 6. Next

Finish the wiring, review it, then Phase 1C: capture efficiency, multiple monitors, measured optimisations and the UI state model.
