# Report for the owner

Written 2026-12-20 against head `3ccd804` of branch `claude/clever-bell-vd6zqr` (repository `Gfrfaa/Aether`). This is the one written report. It replaces the draft in [REPORT-DRAFT.md](REPORT-DRAFT.md), which keeps the earlier CI history. Nothing here is marked passed unless it was run, and every number names the commit it ran on. This pass changed documents only: no app code.

## 1. What Aether is

Aether (renamed from an earlier name, [D23](../../DECISIONS.md)) is a personal desktop agent for **Windows 11 only**. It sees the screen, hears you or reads what you type, and sends real mouse and keyboard input. It is an Electron app, a fork of [Opensky](https://github.com/saadkamal/opensky) 0.9.2 (MIT), built for one person.

- **Claude is the brain, through the Claude Code you are already signed in to** ([D3](../../DECISIONS.md)). Aether never handles a Claude password, token or key. **No real Claude request has been run yet.**
- **You stay in control.** Every input step is checked before it is sent and again just before it. Stop and the emergency stop end everything. Nothing approves itself and nothing is retried automatically. Sensitive programs are never looked at.
- **Around that:** a floating glass pill, a Settings window, voice (Whisper on the device, Windows voices to speak), a task queue, schedules, learning by watching, suggestions (off by default), a Device Manager, tools from MCP servers you add, skills you add, an autonomous mode you turn on, and a strip that stays on screen while the pill steps aside.

## 2. What is built, and how real it is

The full table is [FEATURE-TABLE.md](FEATURE-TABLE.md): 75 rows, six columns (built, wired into the app, tested on Linux, tested on Windows CI, tested on your laptop, screen approved by you).

| Column                     | Result                                                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Built                      | 58 yes, 1 yes but off (Claude's image input), 2 partial, 14 not built                                                                                                           |
| Wired into the app         | 56 yes. Built but **not** wired: the memory module (`app/memory.js`), which nothing in the app calls. The rest of the "no" rows are not built                                   |
| Tested on Linux            | 59 rows have a passing test file (fake drivers only)                                                                                                                            |
| Tested on Windows CI       | 6 rows yes (real helpers or packaged servers were driven), 51 partial (the shared tests ran there, with fakes), 17 no                                                           |
| **Tested on your laptop**  | **No on 73 rows; the other two are not applicable.** Nothing has run on your hardware                                                                                           |
| **Screen approved by you** | **No on every row.** 37 rows have no screen of their own; 37 have screens you have not approved; the glass look is marked not approved because you said it "isn't liquid glass" |

### Rows added or changed since the last table

All of these are **built, wired, tested on Linux with fakes, "partial" on Windows CI, not tested on your laptop, screen not approved.**

| Feature                                                                                                                        | Where it is in the app                                                  | Checked how                                                         | Laptop row                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Autonomous mode (AUTO-1 to 9): typed `autonomous 5m`, indicator on the pill, ends on its limit, Stop, takeover, sleep or error | `app/autonomy.js` (policy), thin wiring in `app/main.js`                | `autonomy.test.js`, `autonomy-wiring.test.js`                       | 98 to 101 (the number 98 is used twice in LAPTOP.md)                               |
| Voice speed: Whisper warmed when the microphone opens, `speechPause`, timing marks as durations only                           | `warmWhisper`, `useSpeechPause` in `app/main.js`; `app/voice-timing.js` | `voice-timing.test.js`                                              | 98 (voice), first-hour check 10                                                    |
| Voice Settings rows (Word hints, Speech model, Pause) and "read it back" before sending                                        | Settings → Voice; `app/readback.js`                                     | `readback.test.js` and settings tests                               | 102, 103                                                                           |
| First-hour kit with the voice check (11 checks)                                                                                | `scripts/first-hour.js`                                                 | `first-hour.test.js`                                                | is the kit itself                                                                  |
| Working indicator (WORK-1 to 8)                                                                                                | `app/working.js` and its page; parked-bar logic in `app/main.js`        | `working.test.js`, `working-wiring.test.js`                         | 104 to 106                                                                         |
| Router ladder (ROUTE-1 to 8) and sorting what is said (SORT-1 to 8)                                                            | `app/router.js`, `app/sort.js`, `app/route-wiring.js`                   | `router.test.js`, `sort.test.js`, `route-wiring.test.js`            | 42, 43                                                                             |
| MCP client (MCP-1 to 14)                                                                                                       | `app/mcp/`; Settings → Set up → Tool servers                            | `mcp.test.js`, `mcp-wiring.test.js`                                 | 82                                                                                 |
| Skills (SKILL-1 to 14)                                                                                                         | `app/skills/`; Settings → Skills                                        | `skills-*.test.js` (four files)                                     | 81                                                                                 |
| Warm Claude process, model tiers, look-ahead (WARM, TIER, AHEAD)                                                               | `ClaudeCode.warm`, `app/model-choice.js`, `app/lookahead.js`            | `claude-warm*.test.js`, `model-choice.test.js`, `lookahead.test.js` | 47 to 49                                                                           |
| Stored data page                                                                                                               | Settings → Stored data (`app/stored-data.js`)                           | `stored-data.test.js`                                               | none of its own                                                                    |
| Installer artifact built in CI                                                                                                 | CI step "Build the unsigned personal Windows installer and zip"         | Built on windows-latest at `3ccd804`                                | never installed or started on a PC                                                 |
| Rename to Aether and data migration                                                                                            | `app/migrate.js`, called from `app/main.js`                             | `migrate.test.js` (pure)                                            | an old folder carried over is untested                                             |
| README rewritten                                                                                                               | `README.md`                                                             | link and old-name tests                                             | n/a. Its Status lines still list skills and MCP as not done; left for a later pass |

**Windows CI is thinner than it sounds.** It runs the whole test suite on Windows, but most tests use fake drivers. What it really drove on Windows: the real device-facts script, the real UI Automation reader on a synthetic form, the real recording helper on a synthetic form (focus only), the read-only paths of the Tier 2 helper, the packaged Whisper server, and the native-desktop smoke of the bar, setup and settings. No real input was sent, no real change was made, no real Claude request was sent, and no real MCP server was started.

### Still not built

- Locating by OCR and image matching (LV3) and its laptop proof (LV4).
- The health check (DM8), Hindi and Hinglish device words (DM9), Tier 3 fixed operations (DM5), and the rest of the read-only facts.
- Codex as a second brain (D21).
- A local vision and backup brain through Magnitude (and the Qwen 35B model it would run).
- **Memory wiring:** `app/memory.js` is built and tested but nothing in the app calls it; the memory screen and private sessions are not built.
- The researcher role (and the other roles of Q27).
- Follow-up offers after a finished task (Q30), a Duet-style morning brief, and connected apps (mail, calendar, chat).
- Phases 4B, 4C and 4E (step history on the pill, plan and doneWhen, duplicate-input enforcement), and Phase 10 (quick actions, reminders, find anything, window layouts, file organiser).
- Device alerts (second part of suggestions); a wake word, true hold-to-talk and streaming spoken replies.
- Escalation to a stronger model after an invalid reply (only "strongest after two failed plans" exists), Settings rows for `warmMinutes`, `brainTier` and `lookAhead`, MCP over HTTP, MCP resources and prompts.
- The glass look is **unproven**: it has not been seen on a real Windows screen, and you said it "isn't liquid glass".

## 3. Tests, and the commit each ran on

| What                                                                                                     | Commit    | Result                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows CI, job "Desktop · windows-latest", Node 24, run 50661612505 (a pull-request merge of this head) | `3ccd804` | **completed, success.** `npm run check`: 2,791 tests, 2,785 passed, 0 failed, 6 skipped. The native-desktop smoke, the signature checks, packaging, the packaged Whisper transcription, the installer build and the artifact upload also succeeded |
| `npm run check` on a clean `git clone`, Linux, Node 22.23.5 (not the 24 the project asks for)            | `3ccd804` | Prettier clean; **2,791 tests, 2,781 passed, 0 failed, 10 skipped**, exit 0. The 10 skips are Windows-only tests that skip on Linux. The app code at the commit that carries this report is the same as at `3ccd804`                               |
| The Linux Electron smoke (`xvfb-run -a npm run smoke`)                                                   |           | **not run** by the writer on this head                                                                                                                                                                                                             |
| Package-level llama server test                                                                          |           | Not a step in the `3ccd804` run, so not claimed here                                                                                                                                                                                               |
| First-hour kit driver                                                                                    |           | run once under xvfb on Linux by its builder; never on Windows                                                                                                                                                                                      |

Heads since `beb1a4c` (all on windows-latest): **success** at `034a4dd`, `441f4d9`, `a6bb31e`, `105c8ca`, `6e9a1d8` and `3ccd804`. **Failed** in `npm run check` at `822a9d0`, `5ad0603` and `e6b6f2c`. **Failed** in the installer step at `a0c88c0` and `6ff89be` (NSIS), fixed at `441f4d9`. **Cancelled** (replaced by a newer push, so they tested nothing) at `beb1a4c`, `2d99c75`, `9468956`, `de71550`, `3675a47` and `1aa7bc1`. Earlier history is in [REPORT-DRAFT.md](REPORT-DRAFT.md).

Only `3ccd804` is claimed as the last known green head. The result for the documents-only commit that carries this report (clean-clone `npm run check` on Linux, and its windows-latest run) is in the handback that came with it, not claimed here. More tests are not more proof: see section 7.

## 4. Compared with Opensky 0.9.2

Baseline: commit `155bc83` (the import of Opensky 0.9.2, 2026-12-19). Counted with `git diff` and `git ls-tree` between `155bc83` and `3ccd804`. The baseline's 850 tests were counted earlier today by running `node --test` on the unpacked baseline (Linux, Node 22); that count was not repeated.

| Measure                        | Opensky at `155bc83`                                  | Aether at `3ccd804`                                                                             |
| ------------------------------ | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Commits on top of the baseline | 0                                                     | 483 (147 on 19 December, 336 on 20 December)                                                    |
| Files changed                  |                                                       | 654: 388 added, 265 changed, 1 deleted; +108,692 and -5,419 lines                               |
| Files under `app/`             | 105                                                   | 190 (27 of the 105 are byte-for-byte unchanged)                                                 |
| JavaScript lines under `app/`  | 23,230                                                | 61,815                                                                                          |
| Files under `test/`            | 80                                                    | 202 (44 of the 80 are byte-for-byte unchanged)                                                  |
| Lines under `test/`            | 21,802                                                | 69,577                                                                                          |
| Tests (`node --test`)          | 850: 846 passed, 0 failed, 4 skipped (Linux, Node 22) | 2,791: 2,785 passed, 0 failed, 6 skipped (Windows CI, Node 24, `3ccd804`). Linux: see section 3 |
| `app/main.js`                  | 2,472 lines                                           | 6,972 lines                                                                                     |
| Files under `design/`          | 112                                                   | 230 (223 screen photos, up from 106)                                                            |
| Files under `docs/`            | 167                                                   | 208                                                                                             |

The Windows and Linux test counts differ in how they were run, so the "850 then, now" comparison is only roughly like for like.

**Added:** Claude through the signed-in Claude Code (detection, Connect, validated steps, cancellation, roles); the emergency stop, sender checks on every IPC call, atomic writes, a performance monitor, sensitive-app exclusions, multiple monitors and a resource policy; task state, verification, recovery, checkpoints and Carry on; a task queue with an input lease and schedules with notifications; the Windows pill, the glass look, a Settings window with Set up and Stored data pages, a local store; a locator and batched plans; recording, learned procedures and suggestions; the Device Manager; push-to-talk, spoken replies, barge-in, word hints, read it back and a pinned Whisper model table; Korean and Chinese strings; the router ladder and sorting; a warm Claude process, model tiers and look-ahead; MCP and skills; autonomous mode; the working indicator; the first-hour kit and the installer build; the rename to Aether with data migration; the review trail in `docs/overnight/`.

**Changed:** the name (Opensky, an earlier name, now Aether); the look (Opensky's sky, mountains and blue are replaced by the glass look); the platform (Windows 11 only, [D11](../../DECISIONS.md); the macOS and Linux code stays in the tree but gets no new work); updates are off until Aether has its own publisher ([D9, D10](../../DECISIONS.md)); Claude is reached only through Claude Code, and collecting a Claude credential was removed ([D7](../../DECISIONS.md)); the README was rewritten.

**Removed:** `app/sky.js` (Opensky's animated setup sky) is the only file deleted. Upstream's update feed and publisher were taken out of the build.

**Stayed:** the MIT `LICENSE` and the Opensky copyright line; 27 `app/` files and 44 test files byte for byte (the Whisper client, the OpenAI, DeepSeek, Vercel and TrustedRouter clients, the conversation and paste code, the macOS control worker, the headless capture and open code, the numbered-control overlay and pointing); and the structure around them: the bar, the setup flow, workflows, the CLI, providers and the local-model code.

## 5. What is waiting on you

1. **The laptop.** Run the [first-hour kit](../FIRST-HOUR.md) (11 checks, riskiest first, about 30 minutes) and send back `results/first-hour-*.json`, `.txt` and `-pill.png`. Then the second pass in [LAPTOP.md](LAPTOP.md). Every laptop cell in the table stays "no" until its check passes. This includes the new rows 42, 43, 47 to 49, 81, 82, 98 to 106.
2. **Screens.** [SCREENS-FOR-APPROVAL.md](SCREENS-FOR-APPROVAL.md): 98 screens (47 earlier, 51 added since: autonomous mode, working indicator, voice and read it back, router and sorting, MCP, skills), each with an empty "Approve: yes / no / change". Start with the glass look.
3. **Q27, more roles.** You told us to keep what is built (planner and checker) and build nothing new until you answer. The researcher is not built.
4. **Q30 and connected apps.** Follow-up offers after a task (what you described), a morning brief, and whether mail, calendar and chat may be connected. Connected apps need a per-app review and a rule that text from mail or chat can never schedule, enable or approve anything. Nothing is built.
5. **Magnitude image check.** You chose it as the local model runtime. Nothing found confirms a Windows installer, GGUF support or image input. On the laptop, confirm it accepts an image before anything relies on it.
6. **Qwen 35B version.** You named the standard Qwen 35B-A3B, not abliterated. The search found "Qwen3.5-35B-A3B"; say whether that is the one.
7. **The "isn't liquid glass" decision.** A stronger real blur, or a different look?
8. **Review fixes.** You told us to skip them. They stay open (section 6). Say so if you want any done before the laptop run.
9. **Model names.** The aliases `haiku`, `sonnet` and `opus` come from the docs and are unchecked until laptop rows 47 and 48.

## 6. Open review findings

Nothing critical in either review. None of the later builds (MCP, skills, router, warm Claude, working indicator) has a second-reader review.

- **[Review 1](REVIEW-final-1.md):** both highs and mediums 3 to 5 fixed. Open: medium 6 in part (helper scripts' own logic is run on Windows only for read-only paths), lows 8, 9, 11 and 12, and the rest of low 10.
- **[Review 2](REVIEW-final-2.md): 1 high, 3 medium, 7 low.**
  - **High 1, partly fixed by autonomous mode.** Fixed: input inside Aether's own visible windows is refused, and consent-lowering settings are refused while a request runs or autonomous mode is on. **Not fixed:** content protection for the Settings window (it can be in the picture a model gets), and a confirmation before saving **Never**. Not tried on Windows.
  - **Medium 2:** `openLink` opens any https address. **Medium 3:** SECURITY.md credits `isTrusted` with more than it does. **Medium 4:** a device change from heard words counts as the person's own.
  - **Lows 5 to 11:** the init guard passes when a field is missing; the child environment is a block list; `findClaude` accepts a network folder on PATH; the export folder check is case-sensitive; `handle()` does not tell the bar from setup; `set` and `connect` are accepted while a task runs; the role cache is not cleared on Stop.

Until the rest of high 1 is fixed, keep Ask before on and do not leave Settings open beside an app a model is driving.

## 7. What is not proven

- **Nothing has run on real Windows hardware.** Windows CI is GitHub's virtual machine, mostly with fake drivers. No real click, keystroke, microphone, screen capture, Claude request or MCP server has been run.
- **The glass look is unproven.** Real blur and the look on a real screen are unseen, and you said it "isn't liquid glass". The working strip over a full-screen game or video, click pass-through and absence from screenshots are unproven.
- **No accuracy or speed claims.** Voice accuracy (English, Hindi, Hinglish), voice speed (warm Whisper, the pause, the time to the first spoken word), the warm Claude process, look-ahead and locator click accuracy are all unmeasured. The measuring scripts exist; their numbers come from your laptop.
- **The installer has never been installed or started.** It is built and uploaded; that is all.
- **Autonomous mode, skills and MCP have never run against anything real.** Their safety is tested with fakes and by reading.
- **Korean and Chinese strings** are machine-written; no native speaker has read them.
- Whether a Tier 1 or Tier 2 device change really happens, and undoes, on a real PC is untested.

## 8. The installer, and the first hour

Last known green head: **`3ccd804`**, run [50661612505](https://github.com/Gfrfaa/Aether/actions/runs/50661612505), job "Desktop · windows-latest" completed with success.

- **Artifact:** `aether-windows-x64-unsigned`, 411,785,188 bytes, kept 14 days from 2026-12-20 (it expires on or about 2027-01-03, so download it before then). It holds the installer, a portable zip and `SHA256SUMS.txt`.
- **SHA-256 (printed in that run's log):** `Aether-0.9.2-win-x64-Setup.exe` `44abbfd47e6a9e13f841ad5d98841dc08279cca7954808b0ca6ba2af997f5405`; `Aether-0.9.2-win-x64.zip` `673da48800e55254aa2f0abf318472f3c30eca7c1db5a24c8064dd1974f8c6fb`. Compare them with the `SHA256SUMS.txt` in the download. The build is unsigned: Windows will warn.
- **Install and start:** [docs/INSTALL-WINDOWS.md](../INSTALL-WINDOWS.md) (the package from CI, or a clone).
- **The first hour on the laptop:** [docs/FIRST-HOUR.md](../FIRST-HOUR.md).
- **Everything else to check:** [LAPTOP.md](LAPTOP.md).

These two guides are written by other builders and linked here, not copied.
