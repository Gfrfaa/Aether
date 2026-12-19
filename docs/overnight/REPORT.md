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

| Claude wired into the app: provider choice, Connect and Disconnect, settings rows, typed and spoken "stop" handled locally | `2611364`, `bb56619`, `2d28e15`, `31e349d`, `9b82910`, `0a7ee4d`, `08f1fcb` |
| Task record, verifier and recovery wired into the app | `a7bd8c6`, `ccba6a1`, `eb28e79`, `3fa256b`, `064b83d` |

**Important limits of what was wired (see QUESTIONS.md).**

- **Claude is text-only until the laptop probe confirms screenshots.** Until then Claude can answer and open apps or folders, and nothing else.
- **Duplicate-prevention and recovery rules are enforced for Claude's steps only.** For other providers they are recorded and never block, so nothing that worked before changed.

**Phase 1C, so far.**

| Work | Commits |
| --- | --- |
| Pure modules: display mapping, interface state, resource policy and quit registry, frame sizing and dedupe, sensitive-app list | `3207b9b`, `eb87a91`, `5135f51`, `7bd70e8`, `f6d5d50` and review fixes `a26729e`..`56f92fa` |
| Codex and Gemini use the shared frame dedupe | `bf4ca0f`, `116c2b3` |
| Setup's sky animation rests when unfocused or idle (measured, AUDIT.md §10) | `8b8c61d` |
| macOS smoke: a newly created window gets 30 s to load, from CI evidence | `f49a274` |

**In progress.** Wiring the Phase 1C modules into the app (exclusions, capture lifecycle, quit registry, interface state), spoken stop for the two live-audio clients, and a fourth review.

## 2. Test results as run

- `npm run check` on a clean copy of `064b83d`: 1441 tests, 1436 pass, 0 fail, 5 skipped (4 need real Windows, 1 needs GNOME).
- Linux smoke test (real Electron): passes. It was last run by the build agents on their working trees.
- CI at `9b82910`:
  - Ubuntu and Windows pass. That includes the real-Windows helper tests, the Windows smoke test and packaging.
  - macOS failed in the smoke test. A new setup window was still loading after 5 s. `f49a274` gives new windows 30 s. CI on the later commits was still running when this was written.
- Windows UI Automation helper, measured in CI: snapshots 541 → 46 ms, matches 665 → 10 ms (AUDIT.md §9).
- Earlier Windows Whisper restart failure: it has not repeated in four later Windows runs.

## 3. Skipped or reverted

- **Reverted** (`a664ea6`): frame dedupe for chat-completions providers. It was measured and made requests 141 bytes larger, not smaller.
- **Not done, by decision.** Enforcing the duplicate-prevention rules on other providers. Today typing can't be verified on Windows, so enforcing would have stopped "type, then press Enter" (QUESTIONS.md Q3).
- **Three independent reviews** found 14, 13 and 17 issues. All are fixed or listed in TASKS.md. A fourth review is running.

## 4. Questions waiting for you

See [QUESTIONS.md](QUESTIONS.md).

## 5. To run on your laptop

See [LAPTOP.md](LAPTOP.md). The Claude probe matters most: it settles whether screenshots reach Claude and whether the flags work.

## 6. Next

Finish the wiring, review it, then Phase 1C: capture efficiency, multiple monitors, measured optimisations and the UI state model.
