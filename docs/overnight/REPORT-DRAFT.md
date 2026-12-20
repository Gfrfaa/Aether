# Report for the owner (draft)

Written 2026-12-20 for steps 4 and 5 of [prompt 15](../prompts/15-prove-then-finish.md). A skeleton to turn into the final report. Nothing here is marked passed unless it was run; each number names the commit it ran on. Repository: `Gfrfaa/aether` on GitHub (the old repository name redirects). Branch: `claude/clever-bell-vd6zqr`.

## 1. What Aether is

Aether (called SkyFall until [D23](../../DECISIONS.md)) is a Windows 11 desktop agent. It sees the screen, hears you or reads what you type, and sends real mouse and keyboard input. It is an Electron app, a fork of [Opensky](https://github.com/saadkamal/opensky) 0.9.2 (MIT).

- **Claude is the brain, through the Claude Code you are already signed in to** ([D3](../../DECISIONS.md)). Aether never handles a Claude password, token or key. No real Claude request has been run yet.
- **You stay in control.** Every input step is checked before it is sent and again just before; Stop and the emergency stop end everything; nothing approves itself; nothing is retried automatically; sensitive programs are never looked at.
- **Around that:** a floating glass pill, a Settings window, voice (Whisper on the device, Windows voices to speak), a task queue, schedules, learning by watching, suggestions (off by default) and a Device Manager (read device facts, make undoable changes, run playbooks and modes).

## 2. What is built, and how real it is

The full table is [FEATURE-TABLE.md](FEATURE-TABLE.md): one row per feature, six columns (built, wired, tested on Linux, tested on Windows CI, tested on your laptop, screen approved by you).

In short:

- **Laptop column: no for every row.** Nothing has been run on your laptop. Per prompt 15 step 8, no Windows feature counts as working until its laptop row passes.
- **Screen approved: no for every row.** You have not approved any screen. The glass look is marked not approved because you said it "isn't liquid glass".
- **Built and wired:** phases 1 to 3 and 7 to 9 in the form listed, the Device Manager's first four groups plus playbooks and modes, the Set up page and the Stored data page, the rename to Aether with the data carry-over.
- **Built, not wired:** the memory module (`app/memory.js`). Nothing in the app calls it.
- **Not built:** reading the screen by OCR (LV3), the request router and warm Claude (D17 to D20), Codex as a second brain (D21), the local backup brain, skills and MCP, Tier 3 (DM5), the health check (DM8), device words in Hindi and Hinglish (DM9), device alerts, quick actions and the rest of section 10, 4B, 4C and 4E, the memory screen and private sessions, an autonomous mode.
- **Windows CI is thinner than it sounds.** It runs the whole test suite on Windows, but most tests use fake drivers. What it really drove on Windows: the real device-facts script, the real UI Automation reader on a synthetic form, the real recording helper on a synthetic form (focus only), the read-only paths of the Tier 2 helper, the packaged Whisper and llama servers, and the native-desktop smoke of the bar, setup and settings. No real input was sent, no real change was made and no real Claude request was sent.

### Tests, and the commit each ran on

| What                                                                  | Commit                                     | Result                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows CI, job "Desktop · windows-latest", Node 24 (`npm run check`) | `e81a4d9`                                  | completed, success: 2,533 tests, 2,527 passed, 0 failed, 6 skipped. Native-desktop smoke, signature checks, packaging and Whisper and llama on the package also passed                                                                                                                                                                                                                                               |
| Windows CI, same job                                                  | `dc9bdc0`, `97f637e`, `ea3a59d`, `a499324` | each completed, success                                                                                                                                                                                                                                                                                                                                                                                              |
| `npm run check` on a clean copy, Linux, Node 22.23.5 (not 24)         | `948a158`                                  | Prettier clean; 2,549 tests, 2,539 passed, 0 failed, 10 skipped. The app code is the same at `d7c9932` (it adds the CI package step and INSTALL-WINDOWS.md only)                                                                                                                                                                                                                                                     |
| Windows CI, same job                                                  | `21cb507`                                  | completed, **failure**, in the last step only: 2,557 tests, 2,551 passed, 0 failed, 6 skipped; check, smoke, signature test, packaging and Whisper and llama passed; "Build the unsigned personal Windows installer and zip" failed (NSIS: `unterminated string parsing line at <command line>:42`, then "Expected one installer"). No installer exists yet. Not fixed here (CI and packaging are another builder's) |
| Windows CI, same job                                                  | `948a158`                                  | completed, success (finished 15:06 UTC; it carries the first-hour kit and its tests; the package step was not in this run)                                                                                                                                                                                                                                                                                           |
| Windows CI, same job                                                  | `d7c9932`                                  | completed, cancelled (replaced by a newer push). **Not counted**; the unsigned package step has not yet succeeded on any commit                                                                                                                                                                                                                                                                                      |
| Earlier heads in the log (`fe13204`, `531e7b6` and others)            |                                            | cancelled (by a newer push, before the "do not cancel" fix, or replaced in the queue). They tested nothing                                                                                                                                                                                                                                                                                                           |
| The Linux Electron smoke (`xvfb-run -a npm run smoke`)                |                                            | **not run** on this head by the writer; the log records passes at earlier heads only                                                                                                                                                                                                                                                                                                                                 |
| The first-hour kit's own driver                                       |                                            | run once under xvfb on Linux by its builder; the picture over a real background is unproven until Windows                                                                                                                                                                                                                                                                                                            |

The result for the commit that carries this document is in the handback that came with it. It is not claimed here.

## 3. Compared with Opensky 0.9.2

Baseline: commit `155bc83` (the import of Opensky 0.9.2, 2026-12-19). Compared with `git diff --stat 155bc83..HEAD`, and with the baseline unpacked read-only to count its tests.

| Measure                               | Opensky at `155bc83`                 | Aether now (`d7c9932`)                                           |
| ------------------------------------- | ------------------------------------ | ---------------------------------------------------------------- |
| Commits on top of the baseline        | 0                                    | 429 (147 on 19 December, 282 on 20 December)                     |
| Files changed                         |                                      | 557: 291 added, 265 changed, 1 deleted; +92,691 and -4,944 lines |
| Files under `app/`                    | 105                                  | 168 (27 of the 105 are byte-for-byte unchanged)                  |
| JavaScript lines under `app/`         | 23,230                               | 54,780                                                           |
| Test files (`test/`)                  | 80                                   | 179 (44 of the 80 are byte-for-byte unchanged)                   |
| Test lines                            | 21,802                               | 63,438                                                           |
| Tests (`node --test`, Linux, Node 22) | 850: 846 passed, 0 failed, 4 skipped | 2,549: 2,539 passed, 0 failed, 10 skipped (at `948a158`)         |
| `app/main.js`                         | 2,472 lines                          | 6,552 lines                                                      |
| Files under `design/`                 | 112                                  | 182 (175 screen photos, up from 106)                             |
| Files under `docs/`                   | 167                                  | 205                                                              |

The baseline count ran today on the unpacked baseline with this branch's `node_modules` linked in; it ran `node --test` only (the baseline's Prettier check was not run). More tests is not the same as more proof: see section 2.

### Added

- Claude through the signed-in Claude Code, with detection, Connect, validated steps, cancellation and roles (planner and checker).
- A global emergency stop; every IPC call checks its sender; atomic file writes; a performance monitor; sensitive-app exclusions; multi-monitor support; a resource policy for games.
- Task state, verification and bounded recovery; checkpoints and Carry on; a task queue with an input lease; schedules and notifications.
- The Windows pill, the glass look, the Settings window with a Set up page and a Stored data page, and a local store.
- A locator (UI Automation first) and batched plans.
- Recording, learned procedures (compile, review, save, edit, dry run, versions, run) and suggestions.
- The Device Manager: facts, Tier 1 changes with a journal and undo, Tier 2 operations as frozen plans, the Device sheet, playbooks and modes.
- Push-to-talk, spoken replies, barge-in, Whisper word hints and a pinned model table; Korean and Chinese strings.
- The rename to Aether with the data carry-over, an unsigned package built in CI, [the first-hour kit](../FIRST-HOUR.md) and [the install guide](../INSTALL-WINDOWS.md).
- The review trail: `docs/overnight/` holds six reviews, the decisions D1 to D23, the questions Q1 to Q29 and the plans.

### Changed

- The name: Opensky, then an earlier name (D23), now Aether. Settings and stored data carry over.
- The look: Opensky's sky, mountains and blue are gone; the glass look replaces them.
- The platform: Windows 11 only ([D11](../../DECISIONS.md)). The macOS and Linux code from Opensky is still in the tree but gets no new work and none of the new features were tried there.
- Updates are off until Aether has its own publisher and releases ([D9, D10](../../DECISIONS.md)).
- How Claude is reached: only through Claude Code. Collecting a Claude credential was removed ([D7](../../DECISIONS.md)).
- `README.md` is still mostly Opensky's text (59 mentions of Opensky). It was not rewritten.

### Removed

- `app/sky.js` and `test/sky.test.js` (Opensky's animated setup sky).
- Upstream's update feed and publisher.

## 4. What stayed from Opensky

- **The licence.** `LICENSE` is the MIT text, unchanged since the import, with the line "Copyright (c) 2026 Saad Kamal and Opensky contributors". `THIRD-PARTY-NOTICES.md` only gained lines.
- **Many original modules,** byte for byte: the Whisper client, the OpenAI, DeepSeek, Vercel and TrustedRouter clients, the conversation and paste code, the macOS control worker, the headless capture and open code, the numbered-control overlay and pointing, among 27 files under `app/`.
- **The structure:** the bar, the setup flow, workflows, the CLI, the providers, the local-model code and its tests.

## 5. What is waiting on you

1. **The laptop.** Run the [first-hour kit](../FIRST-HOUR.md) (ten checks, about 30 minutes, riskiest first), send back `results/first-hour-*.json`, `.txt` and `-pill.png`, then the second pass in [LAPTOP.md](LAPTOP.md). Each laptop row in the feature table stays "no" until its check passes. Install the package with [INSTALL-WINDOWS.md](../INSTALL-WINDOWS.md) or from a clone, as FIRST-HOUR.md says.
2. **Screens.** [SCREENS-FOR-APPROVAL.md](SCREENS-FOR-APPROVAL.md): 47 screens, each with an empty "Approve: yes / no / change". Start with the glass look.
3. **Q27, more roles.** Your answer was to keep what is built (planner and checker) and build nothing new until you answer. The options are in [QUESTIONS.md](QUESTIONS.md).
4. **Q29, autonomous mode.** A design is proposed (turned on only by you, for a named task or a time, with an indicator; it never skips Tier 2 and 3, send, delete, pay, sign-in, passwords, UAC or the NEVER list). Accept, change or refuse. Not built: prompt 15 allows no new features yet.
5. **Magnitude.** You chose it as the local model runtime. Nothing found confirms a Windows installer, GGUF support or image input, so it is unchecked. On the laptop, confirm it accepts an image before anything relies on it.
6. **Qwen 35B version.** You named the standard Qwen 35B-A3B, not abliterated. The search found "Qwen3.5-35B-A3B"; tell us whether that is the one. It shows as not available yet on the Set up page.
7. **Review fixes.** You told us to skip the second review's fixes, so one high, three medium and seven low findings are open ([FEATURE-TABLE.md](FEATURE-TABLE.md), "Known open findings"), as are lows 8, 9, 11 and 12 and part of medium 6 from the first review. Say if you want any done before the laptop run.
8. **The "isn't liquid glass" decision.** What would you accept: a stronger real blur, or a different look?

## 6. Install and the first hour

- Install and start: [docs/INSTALL-WINDOWS.md](../INSTALL-WINDOWS.md) (the package from CI, or a clone).
- The first hour on the laptop: [docs/FIRST-HOUR.md](../FIRST-HOUR.md).
- Everything else to check: [docs/overnight/LAPTOP.md](LAPTOP.md).

Both are written by other builders and linked here, not copied.
