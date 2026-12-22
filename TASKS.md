# Tasks

Development currently targets Windows 11. See the [Windows handoff](WINDOWS-HANDOFF.md) for the latest local changes, test evidence and outstanding hardware checks.

Status markers: `[x]` done, `[ ]` pending, `[~]` in progress. The IDs (I1, R1 and so on) refer to [AUDIT.md](AUDIT.md). The D numbers refer to [DECISIONS.md](DECISIONS.md).

## Phase 0 · Audit and baseline ✅

- [x] Import Opensky 0.9.2 with its license and attribution, audit, write the docs (PR #1)

## Phase 1A · Foundations ✅ (in review)

- [x] Windows CI status confirmed (see AUDIT.md §8). Check, native-desktop smoke, signature tests and packaging pass on windows-latest. The packaged-Whisper restart check fails (open item below)
- [x] Corrected the Phase 0 idle analysis (AUDIT.md §7)
- [x] Performance monitor `app/perf.js` and benchmark `npm run bench`, per state
- [x] Every IPC handler checks its sender frame. Payloads are validated (I8)
- [x] Atomic preferences and workflow writes. A damaged file is kept aside (I7)
- [x] Aether identity, data-folder migration, upstream update checks off (R1, R2, D9)
- [x] AGENTS.md and copilot instructions no longer gate every session on the upstream announcement (R3)
- [x] Global, configurable emergency stop, Ctrl+Alt+Shift+S by default (D8, I11)
- [x] Provider interface and Claude Code detection (not installed / not signed in / other sign-in / ready). No inference (D3)

## Open items found in Phase 1A

- [ ] **Windows: the packaged Whisper server doesn't restart within 30 s after being killed** (P1: not reproduced off Windows. `PackagedServer.start()` no longer hands out the address of a process it has already killed, with tests; `scripts/check-whisper.js` now prints the exit time, exit code and restart time. Still open until LAPTOP row 92 passes on Windows; V1 word hints, D22 step 3, are built: VOICE-16, no Settings row yet, LAPTOP row 27 compares them.) (`scripts/check-whisper.js`, CI step "Transcribe a recording with the packaged speech server"). The first start takes 3.6 s. Reproduce on the laptop, then fix
- [ ] **On the laptop:** run `node scripts/claude-detect.js` once signed in to Claude Code and, if convenient, once signed out. Send back its output. It prints the path, version, state, message, sign-in method, end date and the _names_ of the fields `claude auth status` answered with, never their values or the raw output. Checks that the parser matches a real install
- [ ] Run `npm run bench` and `npm run bench -- --setup` on the target laptop. Linux can't measure "executing" or "listening" (no input tool, no voice provider)
- [ ] Setup's animated sky costs about 7.5% CPU in its renderer and 3.5% in the GPU process under software rendering. Measure on Windows, then decide (Phase 1C)
- [ ] Rename of internal lowercase names (`OPENSKY_*` environment variables, `opensky:` IPC channels, `bin/opensky-cli.js`, the autostart `.desktop` file). Deferred: they're not visible, and renaming them breaks settings people already have
- [ ] Docs under `docs/` and PRODUCT.md, DESIGN.md and SECURITY.md still describe Opensky. Rewrite as features change
- [x] Settings rows for Claude status (Connect, Cancel, Install, Check again, Disconnect) on the AI and Switch pages, built from existing components
- [ ] Settings rows for the stop shortcut, sensitive apps, `lowResource` and `multiDisplay`, and a design screen for the Claude rows in design/SCREENS.md (Phase 2)
- [ ] Settings row for the stop shortcut's state. A person who only opens Settings never sees the bar's one-time notice. `settings()` already carries `stopShortcut`, `stopShortcutKeys`, `stopShortcutChosen` and `stopShortcutState` ("saved", "moved", "none", or "off" before start); the row should say which keys stop Aether now, or that none do and Esc and the Stop button still work (UI work, needs a design first)
- [ ] Wayland-only mode (`OPENSKY_WAYLAND_LOCAL=1`) has no global stop shortcut: Aether registers no global shortcut there. The bar shows the "No stop shortcut" notice once per start, and `stopShortcutState` is "none". Its text ("Every stop shortcut Aether tried is in use…") was written for the case where every key is taken; Wayland-only mode deserves its own wording
- [ ] Code signing and an Aether release feed. Updates stay off until both exist. With the certificate: put its publisher name in `build.publish.publisherName`, pass the same list to `Updates`, and pass `-Publisher` to `scripts/verify-windows.ps1` in `verify-downloads.yml` (D10)

## Phase 1A review fixes

- [x] 03 · Upstream publisher removed from the build. Updates need a repository and Aether's own publisher, and on Windows the packaged list must match (D10)
- [x] 04 · `claude auth status` parsing fails safe. "Ready" needs exit code 0 and `authMethod` exactly `claude.ai`. Anything else is not signed in, signed in another way, or "an answer Aether doesn't recognise". `scripts/claude-detect.js` prints what Aether detects (run it on the laptop, above)

## Phase 1B · Implemented, Windows validation pending

- [x] Claude requests through `claude -p --output-format stream-json` with built-in tools disabled, validated steps and cancellation. [Provider tests](test/claude-request.test.js)
- [x] Claude status, Connect, Cancel and Disconnect in [Settings](app/settings.js). [Integration tests](test/claude-wiring.test.js)
- [x] Claude timings for process start, first streamed token and total time. Measure real latency separately on the laptop.
- [x] Local execution, Windows UI Automation, task state, step verification and bounded recovery. Windows checks the target again after slow verifier reads. [Regression tests](test/verify-facts-wiring.test.js)
- [ ] Confirm the installed Claude Code version’s login and input behavior on Windows with the owner’s permission, including whether it now defaults to `--bare`. Image transfer remains disabled by default; the owner’s probe with `--turn-on-pictures` turns it on. See D3 and D24 in [Decisions](DECISIONS.md).

## Phase 1C · Wiring the capture, exclusion, resource and state modules

- [x] Sensitive app exclusions are applied before every capture (frame, crop, recording, numbered controls) and every input batch, and again after each wait and question. A request in front of one is stopped with "Aether doesn’t look at or control {name}." Volume and media keys still work. The list is in the settings data (`excludedApps`, `excludedAppsRemoved`, `excludedAppsInEffect`), validated like other settings
- [x] Screen stream lifecycle: opened by a task's or voice session's first capture, released on finish, Stop, the emergency stop, a provider error, a capture timeout and quit, with `capture.open` and `capture.release` spans. A model client can no longer ask for a frame at idle. The capture request carries the size and quality from `app/frames.js` (today's 1440 px and 0.78), and the compositor crop uses `frames.region()`
- [x] Quitting ends every helper Aether owns through one registry (`app/resources.js`): the Whisper server, the on-device model server, the Windows helpers (the keyboard helper that stays ready between requests too, which quit didn't end before), Claude, the OCR workers, the AI client and Codex app-server, and GNOME's sharing helper. A test lists every file that starts a process or worker
- [x] The interface state (`app/ui-state.js`) is sent to the bar on one `state` channel after every message that changes the bar's mode. The bar doesn't listen yet. A test replays the app's flows and checks the state agrees with the bar's mode each time
- [ ] Known gaps between the state and the bar: in a voice session the bar shows listening as soon as a question closes while the step is still being sent (state: executing), and it keeps "done" for two seconds when a new request starts at once (state: thinking). Decide in Phase 2 which one the new interface follows
- [x] The resource policy (`app/resources.js`) is worked out in one place. `resourceMode` is in the settings data and the resource samples (`hidden/idle`). A validated `lowResource` setting skips the optional warm-ups that exist: Claude's check at start, starting the AI while someone types (Codex), and warming the Windows keyboard helper when the bar opens. There is no OCR pool or on-device model preloaded today
- [x] Windows gaming mode uses the Shell’s full-screen Direct3D signal. Skip optional warm-ups and automatic listening, including when a game starts during setup of the voice client. The low-resource setting reaches the same gates, automatic listening included, on every system; the emergency stop, the apps left alone and takeover checks are never skipped. See [the bar](PRODUCT.md#the-bar) and [simulated checks](test/resource-wiring.test.js).
- [ ] **On Windows 11:** compare a full-screen Direct3D game, a maximized window and a borderless game. Confirm the resource mode, manual activation and return to normal after leaving the game. Detection depends on what the Shell reports.
- [ ] A Settings row for the low-resource setting (needs a design, Phase 2)
- [ ] Settings page rows for the excluded apps: add, remove, restore a default (needs a design per DESIGN.md first, Phase 2)
- [x] Multiple monitors (Phase 1C §02): `app/displays.js` maps the 0–1000 grid to DIP and physical pixels for any display. A validated `multiDisplay` setting, **off by default**, makes a typed request a model serves, and a control map from `show numbers` with its numbered choices, work on the display that holds the window in front, fixed for the task. On Windows with more than one display that is the display holding most of the foreground window's own rect, strictly: a tie, a missing or off-screen window, or a display without a unique id refuses the request (Codex's foreground targeting, merged from `aether-continuation`). Elsewhere it is the display nearest the pointer, else the primary. Capture, the screen source (named sources only, off the primary display), the guard bounds, the control map, the click maths, physical pointer input on a non-primary Windows target and the overlay use it. A change of arrangement, or on Windows the window in front moving to another display, stops the task. Off, or on with the primary display as the target, every number is the same as before (`test/multi-display-wiring.test.js`, `test/display-wiring.test.js`). Other Level 1 commands, voice sessions, GNOME and other compositors stay as they were
- [ ] A Settings row for `multiDisplay` (in the settings data already; needs a design, Phase 2)
- [x] First-hour laptop kit (prompt 15 step 7): `scripts/first-hour.js` (+ `first-hour.cmd`, `first-hour-app.js`, pure `first-hour-lib.js` with `test/first-hour.test.js`) and [docs/FIRST-HOUR.md](docs/FIRST-HOUR.md). Ten checks riskiest first, one scrubbed results file. Not yet run on the laptop
- [ ] **On the laptop:** run the first-hour kit and send back `results/first-hour-*.json`, `.txt` and `-pill.png` (docs/FIRST-HOUR.md), then the second pass in LAPTOP.md
- [ ] **On the laptop:** two monitors with different scales before `multiDisplay` is turned on by default (docs/overnight/LAPTOP.md row 10). On Windows 11: put a 150% monitor to the left of a 100% main screen, turn `multiDisplay` on, focus a sample window there and check numbered labels and an approved harmless click. Move the window to the other display during approval and confirm that the click is cancelled. Repeat with the second display above the main one
- [ ] `multiDisplay` in a voice session: the bar's stream stays open across the session's requests, so the display would have to be chosen when the session starts. Voice stays on the primary display for now
- [ ] `displays.gridToDip()` floors where main.js has always rounded, so main.js keeps its own sum and uses `gridToDip()` only to decide whether a point has a place. Decide whether `app/displays.js` should round, then use it directly
- [ ] **On the laptop:** check which program is in front for Windows Security (`SecurityHealthUI.exe` or `SecHealthUI.exe`) and the UAC and sign-in prompts, and that a frame is never captured while one of them is in front

## Phase 3 · Real-time voice (plan: docs/prompts/05-phase-3.md)

- [x] 3A · Spoken replies through Windows' own voices
- [x] 3B · Barge-in and Stop silence speech within 150 ms
- [x] 3C · Push-to-talk: a global key to start and send, and hold on the pill
- [x] 3D · Voice choice, a Settings voice row; laptop checks still open (docs/overnight/LAPTOP.md rows 11 to 16). The voices and speech in other languages were removed on 2026-12-22 (D27)
- [x] D22 speed, part 1: voice timings as durations only (`app/voice-timing.js`, `scripts/voice-timing.js`) and the local Whisper warmed when the microphone opens. Laptop numbers still open (LAPTOP row 98)
- [ ] D22 voice settings are built (Windows only, untested there): Settings → Voice has Word hints (up to 50, add and remove), Speech model (only `base`; `small` and `medium` say Not available yet) and Pause before sending (0.5 to 0.9 s, 0.9 usual), and a Read it back before sending option (off by default; heard words approve nothing, no timer sends). Screens drawn first: `settings-voice-words*`, `settings-voice-model`, `settings-voice-pause`, `pill-readback*`. Open: the owner hasn’t seen the drawings, LAPTOP rows 102 and 103, and the original D22 laptop numbers. The five-phrase voice check is in `scripts/first-hour.js` (check 10), not yet run on the laptop
- [ ] Extra, deferred: a wake word. No local, dependency-light way was found that keeps idle CPU below 1% and adds no account key
- [ ] Extra, deferred: a true global hold-to-talk key (needs key-release events from the Windows keyboard helper)
- [ ] Extra, deferred: speak Claude's reply as it streams, not after it ends
- [ ] Extra, deferred: CUDA Whisper build measured on the RTX 4060, and a larger Whisper model
- [ ] Extra, deferred: measure recognition with the owner's own recordings. No accuracy is claimed until then

## Phase 4 · Plan, verify, recover (plan: docs/prompts/06-phase-4.md)

- [x] Before Phase 4: the two high findings in docs/overnight/REVIEW-phase-3cd.md (no spoken reply after push-to-talk; the microphone stays open when a pause ends the utterance), then its medium ones (done; finding 5's start-up notice and lows 7 and part of 8 left open)
- [x] 4A · Say Done only when every input step was verified; otherwise "Finished, but Aether couldn't confirm the result." (most important) (TASK-1 to TASK-3; laptop check open)
- [ ] 4B · Phase, retry count and the step history in the `state` value; two new status lines on the pill
- [ ] 4C · Optional `plan` and `doneWhen` in Claude's reply, kept as untrusted display text (after the owner has turned pictures on with the laptop probe, D24)
- [x] 4D · Carry on resumes from a checkpoint: the uncertain step stays locked and budgets carry over
- [ ] 4E · Duplicate-input enforcement for every provider, once the owner answers Q3 and the laptop shows typing is verified
- [ ] Extra, deferred: draw the step list, plan and criteria (needs a prototype screen and the owner's yes)
- [ ] Extra, deferred: a wall-clock and input-step budget per task
- [ ] Extra, deferred: tasks that survive a restart (a stored value, Phase 5); "available tools" in the record (Phase 6)
- [ ] Extra, deferred: check `doneWhen` against the screen with a second model round; a verifier for clicks beyond "the screen changed"

## Phases 7, 8, 9, Device Manager and local limbs (plan: docs/prompts/08-plan-7-8-9-device.md; D13, D14, D16)

In build order. O = Opus, S = Sonnet. Owner questions Q5 to Q24 are in docs/overnight/QUESTIONS.md.

- [x] P4a · The two high findings of REVIEW-phase-3cd (`b5a2e0b`; laptop rows 14 and 18 open)
- [ ] T1 · P6 · Tool registry, with the `desktop` actions registered (S)
- [x] T2 · DM1 · Device helper and the first five read-only facts, answered with no Claude request (O helper, S rest). Six: cpu, memory, gpu, disks, battery, uptime. Laptop rows 21 to 23
- [x] T3 · 7B · Input lease: one holder, enforced at the driver (O). `app/lease.js`; laptop rows 19 and 20 open; the wait is wired but no caller asks for it until 7A
- [x] P5 · One local store over atomic JSON: tasks, schedules, procedures, journal, suggestions (S). `app/store.js`; no screen and no caller yet (P5-screen, 7A, DM3 use it)
- [x] P4b · Checkpoints: pause, resume and restart from the last verified step (4D, O)
- [x] 7A · Task queue, two lanes, background runner, task sheet (O and S). `app/task.js` `Tasks`; the queued task is the lease's first `wait` caller; the D20 CONTINUE/AMEND sorting, 7C roles and 7D schedules remain; laptop row 24 open
- [x] 9a · R2 router ladder (`app/router.js`, ROUTE-1 to ROUTE-8) and R3 local sorting (`app/sort.js`, `app/route-wiring.js`, SORT-1 to SORT-8): rungs 0 to 4 without models, per-rung counts, “use Claude for this”, CONTINUE/AMEND/NEXT/NEW/CONTROL, half instructions wait, “new task” undoes a join; laptop row 42 open. Not yet: a Settings row for the force and for `sameTaskMinutes`, the same-app cue (no front program per task yet), AMEND replanning a running task (R6), Claude's sorting field (R6), kept plans (R10), batched-plan polish (first step while the rest streams; the screenshot count on the task list)
- [x] LV1 · Locator: UI Automation, verified cache, confidence setting (O). `app/locate.js`, `expect.target` in `app/verify.js`, `targetConfidence` in `app/options.js`; no caller until LV2; laptop row 25 open; text fields can't pass a recheck until the helper's `matches` takes them
- [x] LV2 · Batched plans: target by meaning and expected outcome per step (O). `checkSteps(…, { plan: true })`, Claude's reply schema (20 described steps), `execute()` with the locator, `judge()` `verified`, `Task#screenshots`; laptop row 26 open; the task list doesn't show the screenshot count yet (Codex UI); text fields still can't be clicked by target
- [ ] DM1 · The rest of the read-only facts (O and S)
- [x] DM2a · Tier 1 changes with journal and undo (O): volume, sound mute, microphone mute, built-in brightness, lock, `changes.undo`, `settings.open` from a fixed `ms-settings:` table for night light, theme, Do not disturb, focus, scaling, airplane mode, default apps, energy saver and the default sound device (Q7 a). Own words only (Q8 b policy built, `needsQuestion()`). Laptop rows 28 and 29
- [x] DM2b · Wi-Fi and Bluetooth radios (WinRT `Windows.Devices.Radios`, else their Settings page), power plan (three shipped plans by GUID), saved-network connect by exact name (paired-device connect opens Bluetooth settings: no supported interface), hotspot, refresh rate and resolution (listed modes only) and projection with the 15 s keep-or-revert (screens `ask-keep-display*` drawn first), an AI's device steps through `changes.run()` with `source: "model"`, the task's taint and the approval window (`ask-device`), a write-ahead "intended" journal entry (S5) (O). Laptop rows 35 and 36. Mutation proof of DM2a in `docs/overnight/DM2-MUTATIONS.md`
- [ ] DM3 · Journal, previews and Tier 2 (O). Built: the append-only write-ahead journal (`app/device/journal.js`), frozen plans with one-shot 60 s approval ids (`app/device/tier2.js`), a fourth helper (`app/controls/device-tier2.js`) for close app and end process (helper-issued tokens, S3), empty the Recycle Bin, old temp files to the Recycle Bin (S2, S7), sleep, restart, shut down, sign out, cancel, forget a saved network; `deviceAllow` (never for noAllow tools); start-up apps, time zone, region and unpairing open Settings. Laptop row 37. Not built: winget (group c), move, archive and delete files, eject, update and scan starts (DEVICE-12 keeps the update and security pages off the list: owner question), the journal's History screen (DM4), Tier 2 from an AI
- [x] M1 · Memory module (S). `app/memory.js` (pure: working memory, owner-only notes, disable switch, bounded retrieval, export), store `notes` schema, `Notes` label on the Stored data page; PRODUCT MEMORY-4 to MEMORY-9; laptop row 58
- [x] M2 · My notes (O). `app/notes.js` (the one caller of memory: typed `remember`/`forget note`/`forget all my notes`/`show my notes`/`notes off`/`notes on`, heard words told to type it; Settings → **My notes** with list, add, edit, private and the switch on a six-act `notes` invoke; remove, delete all and export through Stored data; `notesOff` setting), the untrusted `notes` field in Claude's doer round (≤ 5 notes, 600 characters, never private, none while off, none to planner or reader), screens `settings-notes*`, `settings-note`, `bar-note-saved`; PRODUCT MEMORY-10 to MEMORY-14; laptop rows 58 and 108. Claude offering “remember this?” is not built
- [x] K1 to K4 · Skills (O). `app/skills/parse.js` (format: seven header keys, instructions, one procedure of workflow lines, registry tools as an upper bound, no code, size and secret checks), `app/skills/library.js` (add from a person-named folder only, shown whole in the approval window, update and changed-copy re-approval, enable, disable, remove, `forRequest` ≤ 3 skills and 6,000 characters, `procedure`), `app/skills/wiring.js`, store `skills`, untrusted `skills` field in Claude's round, typed `add skill`/`enable skill`/`disable skill`/`remove skill`/`show skill`/`skills`/`run skill`, the Settings window's Skills pages (`skills` invoke, six acts, folder picker in main). Screens `settings-skill*`, `ask-skill*` drawn first, not yet shown to the owner. PRODUCT SKILL-1 to SKILL-14; laptop row 81. Not built: a skill's procedure in the procedure list and editor, Claude's own plan limited to a skill's tools, relevance beyond app and name words
- [x] P5-screen · Stored data list: view, delete, export (S). `app/stored-data.js`, the Settings window's `data` and `datalist` pages, one `store` invoke (five acts, Settings window only), delete through the approval window, export through the save dialog; PRODUCT STORE-8 to STORE-12, MEMORY-1 to MEMORY-3; laptop row 38 open. The fuller Phase 5 memory (remember on request, edit, private sessions, off switch) remains
- [x] DM4 · The Device screen, drawn first (S). Built: the Device sheet in the bar (typed `device` or `playbooks`), six facts read through `deviceAnswer()` only while it shows, what Aether changed since start with Undo on the last change, journal history, playbooks (`app/device/screen.js`). Screens `pill-device*` drawn first, not yet shown to the owner. Laptop row 39. Not built: Apps and processes, Storage, Hardware, Network, Power and Modes sections (need DM1's later fact groups and DM7)
- [x] 7D · Schedules and notifications (O and S). `app/schedule.js`, `app/scheduler.js`, `app/notify.js`, task sheet rows; Q9 (b); app-open/close triggers, Settings rows for battery level and quiet hours, and Tier 2 procedures remain; laptop row 30 open
- [x] A1 · Schedule approval in the review window (Q28 b) (O). `app/schedule.js` `needsReview`, `reviewAsk`; `app/scheduler.js` `confirm`; `main.js` `scheduleReview`; screen `ask-schedule`; SCHEDASK-1 to 3; laptop row 40 open
- [x] DM6 · Playbooks as data (S). Built: five built-in playbooks and the person's own from typed `new playbook`/`edit playbook`/`delete playbook` (`app/device/playbooks.js`, store `playbooks`), a closed list of 17 step tools, whole list in the approval window, each step through the registry and its tier, stop on the first step that doesn't happen. Screens `pill-playbook*`, `ask-playbook*`. Not built: the plan's twelve observe/explain/fix playbooks with conditions (need fact comparisons and more fact groups), Claude proposing steps when no playbook fits
- [x] DM7 · Modes with leave (S and O). Built: Gaming, Presentation and Quiet (`app/device/modes.js`, store `modes` and `modeOn`), typed only, shown first, leave puts back what Windows still reports and skips the rest, crash offers leave at start, remembered close for apps named at set-up, holds feed suggestions, toasts and lowResource. Screens `ask-mode*`. Not built: Study/Focus, Battery saver, Night, Travel and the person’s own modes; Modes rows on the Device sheet
- [ ] DM8 · Health check and comparison (S)
- [ ] DM9 · Device answers in more words through the local router (S)
- [ ] DM5 · Tier 3: fixed operations behind Windows' own prompt (O)
- [x] 7C · Roles: planner and doer (the existing round) inside the queue's request (O). The checker was built and removed on 2026-12-22 (D26). `app/roles.js`; researcher, coding agent and memory manager left to the owner (QUESTIONS Q27); laptop row 32 (measurement) open
- [ ] LV3 · OCR and image matching, audit of the local-model code, the model behind three calls, opt-in download (O)
- [ ] LV4 · Laptop proof: candidates on real screenshots, five tasks three ways, wrong clicks counted (O)
- [x] 8A · Recording (O). `app/record/watch.js` (third helper, filtered in the helper), `app/record/session.js` (memory only, owner start, auto-pause, wipe on every ending), `recording`/`recordingPaused` in ui-state, pill `watch` message, `pill-watching` screens; laptop row 31 open; not yet: a Pause button on the pill, the one-recording pictures switch, files opened or saved and shortcuts used
- [x] 8B · Events to procedure (S and O). `app/record/compile.js` (pure; noise removal, blanks from typing only, expected outcomes and waits, last-resort marking, registry `check()` on every step); not built: the Claude name-and-tidy role (deferred per the plan)
- [x] 8C · Review and save, first part (S). `app/record/procedures.js` (preview in memory, typed `save this as <name>` only, store `procedures` allow-list, list and Delete in the task list), `pill-learned` screens; laptop row 33 open
- [x] 8C · Second part: step editor (rename by typed words, reorder, delete, always ask), dry run on the overlay with no input or lease, versions with restore (store `versions`) (S); laptop rows 70 and 71 open
- [x] 8D · Running a learned procedure (O): typed `run <name>` or Run only, whole procedure checked first, blanks typed for each run, every input step asks (Q12 a), locator and recheck, program, field and awaited-window checks before each step, task `parent`; laptop row 72 open. Not built: running by voice, a position fallback for last-resort steps (no position is kept), finding a control by its developer id (the helper's map has none)
- [x] 9 · Proactive suggestions, first part (O and S). `app/suggest.js` (pure rules over the store: repeated steps, paused tasks, usual times, a simpler way; holds; ignored twice; Not now and Never), `app/suggest-wiring.js` (task-list words and buttons, reg.exe microphone and camera sign, generic toast), store `suggestions` schema (`kind` enum, `about` hash, `never`), `suggestKinds` and `suggestDaily` settings, `pill-suggestion` screens; laptop row 34 open
- [ ] 9 · Second part: device alerts (disk nearly full, battery health, new start-up app, driver error, restart waiting, high CPU, running hot) through the device helper on events and at most hourly; Settings rows for `suggestDaily` and quiet hours
- [ ] Section 10: quick actions; reminders, timers and alarms; find anything; window layouts; what changed; file organiser; morning summary
- [x] S-SETUP · Set up page (S). `app/setup-items.js`, the Settings window's `setup` page, one `setupItems` call; screens `settings-setup`, `-getting`, `-cancelled`, `-failed`; PRODUCT SETUPUI-1 to 5; laptop row 74. Only the pinned 4B eyes model downloads; 35B-A3B and Whisper small or medium show as not available yet
- [x] AUTO · Autonomous mode (Q29) (O). `app/autonomy.js` (pure policy), thin wiring in `app/main.js` (typed command, approval skip only by the policy's own decision, ends on limit, Stop, emergency stop, takeover, sleep, error), pill indicator `#auto`; screens `pill-autonomous-on`, `pill-autonomous`, `pill-autonomous-asks`, `pill-autonomous-limit`, `pill-autonomous-stopped`; also fixes final review 2 high 1 (no input inside Aether's own windows, no consent-lowering settings while working). PRODUCT AUTO-1 to 9; laptop rows 98 to 101. Left: a lasting journal entry and recipient names.
- [x] AUTO-T2 · Tier 2 in autonomous mode (Q29 owner choice, 2026-12-21) (O). `autonomy.decideTier2()` (only `apps.close`, one window, ordinary app; the tier from the registry by name), `tier2.planned()`, the skip in `secondOutcome()`; MCP read-only calls recorded in the run (`createMcp({ noted })`). Restart, shut down, sign out, sleep, bin, temp, end process, Wi-Fi, other MCP tools and Tier 3 still ask. Also fixes the helper reporting a working close as failed. PRODUCT AUTO-10; laptop row 107.
- [x] WORK · Working indicator: the bar no longer seems to vanish while Aether works (owner request, 2026-12-20). `app/working.js` (one click-through, always-on-top, content-protected, focus-less window at the bar's place, shown only while the bar is parked for a task), page `app/working.html`, `working-page.js`, `working-preload.js`, `working.css`; thin wiring in `app/main.js`; screens `pill-working`, `pill-working-waiting`, `pill-working-paused`, `pill-working-still`; strings in ko, zh-Hans, zh-Hant. PRODUCT WORK-1 to 8; laptop rows 104 to 106. Left: measure on Windows 11 hardware.
- [ ] Design: draw the task sheet, Device page, recording indicator, suggestion chip and Stored data list in design/prototype.html and show the owner before any of them is built
- [ ] Deferred if the budget runs out, first to go first: section 10 items 7 to 3; LV3's model route and LV4's model runs; DM5; 7C researcher and verifier; 8B's Claude tidy; DM3 winget

## Phase 6 · MCP client (K5, K6, S-MCP; PRODUCT.md MCP-1 to MCP-14)

- [x] K5 · MCP client over stdio, no new dependency (`app/mcp/`): owner-added servers only, from the bar's typed words with two approval questions; exact executable, argument list, fixed folder, allow-list environment; tools capped and schema-checked at registration and at every call; `mcp.<server>.<tool>` in the one registry at Tier 2; results are capped text shown to the person only; one call at a time; ended on every path (Claude, 2026-12-20; untested on Windows)
- [x] K6 · Tool servers on Settings › Set up: list, Turn off or on, Remove (asks first); read-only mark typed in the bar (Claude, 2026-12-20; untested on Windows)
- [ ] Laptop row 82: one harmless local server added, a call allowed and one refused, Stop during a call
- [ ] Extra, deferred: tools with list or nested inputs, server resources and prompts, the HTTP transport, a per-tool read-only switch on the Set up page

## Group 9b · Warm Claude process, model choice, look-ahead (D17 step 5, D18, D19; PRODUCT.md WARM, TIER, AHEAD)

- [x] R8 · Warm spare (`ClaudeCode.warm`, `openRound`/`send`, `dropSpare`; `wakeClaude` in main.js; resource kind `claude-spare`; `warmMinutes`). Documented streaming input mode read 2026-12-20 (DECISIONS D18). Fakes only; untested on Windows and with a real Claude Code
- [x] R7, part · Model tiers by local rules (`app/model-choice.js`, `brainTier`), aliases from the docs; Setup row "Claude models · To be checked on the laptop". Escalation on an invalid reply is not built (only "strongest after two failed plans")
- [x] R9 · Look-ahead drafts (`app/lookahead.js`, `ClaudeClient.startDraft`, `judge().checked`, `lookAhead`); off while screenshots are on
- [x] Probe: `scripts/claude-probe.js --tier <tier>` and `--warm`
- [ ] Laptop rows 47 and 48: each alias answers (then fill `confirmedModels`); first action with and without the spare; no `claude` in Task Manager 5 minutes after the pill closed and after Aether is ended from Task Manager
- [ ] Laptop row 49: gap between batches with and without look-ahead on three tasks, and the discard rate
- [x] Effort modes (D29): Quick, Normal, Smart in Settings › Your AI and as typed or spoken words; `brainTier` with `--effort`. Fakes only
- [ ] Laptop row 113: real answers in each mode
- [x] Web search (D30; PRODUCT.md SEARCH-1 to SEARCH-12): the researcher role with WebSearch only, `look up …`, the **Let Claude search the web** switch, on by default. Fakes only
- [ ] Laptop row 114: a real search with real Claude
- [x] Keep going (D32; PRODUCT.md LEASE-8): on Windows a held key, typing or the bar makes Aether wait instead of ending the task, and a stuck key is ignored. Fakes only
- [ ] Laptop row 118: waiting for your hands, with a real keyboard
- [ ] Laptop row 119: Stop, a pause and the queue, with an empty desktop and two requests
- [x] First playtest (D5, D30, D32): finishing what was asked, noise is no request, the bar, Settings and follow-ups. Fakes, except typing in Notepad and Whisper with made-up clips
- [ ] Laptop row 120: finishing what was asked, with real Claude, Discord and Notepad
- [ ] Laptop row 121: listening in a real room
- [x] Live round 2 (D50 to D53; PRODUCT.md WORK-9, LEASE-9, ORB-5, BAR-9): Stop on the strip, a wait that names its app and ends, full screen checked, closing words after the steps. Fakes only
- [ ] Laptop rows 150 to 154: the same with a real mouse, Claude, a crosshair and a game
- [ ] Laptop row 122: the bar, Settings, notes and how long a search takes
- [x] Better note choice and About me (D60; PRODUCT.md MEMORY-8, MEMORY-11): `app/memory.js` `retrieve()`, the store’s `about` record, the My notes page. Fakes only
- [x] About me is checked with the chat's look at keys, `takeOut()` in `app/chat-secrets.js` (D60, D62, MEMORY-5)
- [ ] Laptop rows 160 and 161: About me on the real page and with real Claude
- [x] Real glass for the open bar (D40; PRODUCT.md GLASS-1 to GLASS-9): what is behind it, clear and bent, light or dark, in memory only. Tried with made-up windows and pictures, not in the real app
- [ ] Laptop row 140: the real bar over pages, video, games and an app Aether leaves alone
- [x] Use my PC in the chat (D70; PRODUCT.md CHAT-2, CHAT-10 to CHAT-13, ASK-14). Fakes only
- [x] Security review of D70 and D71 before they were merged: 21 findings, all fixed
- [ ] Laptop rows 170 to 175: Use my PC with real Claude and a real window
- [x] Web search in Ask and “Remember this?” (D71; PRODUCT.md CHAT-14, MEMORY-15, MEMORY-16): `lookup` in the chat’s reply, `app/remember.js`, the store’s `refusals`, two rows on My notes. Fakes only
- [x] What three reviews of the chat found (D70, D71): each with a test in `test/chat-*.test.js`, `test/lookup.test.js` or `test/remember.test.js`. Fakes only
- [ ] Laptop rows 176 to 181: a real search in the chat, and the card in daily use
- [ ] Laptop rows 182 to 186: the window behind the chat, what stays on this PC, a pasted instruction, Stop while a message waits
- [ ] Settings rows for `warmMinutes` and `lookAhead` (U1; drawn first)

## Watching for Claude (D25; PRODUCT.md WATCH-1 to WATCH-12, ROLE-9)

- [x] The reader role: one picture in, one answer out (`app/roles.js`, `app/intelligence/claude-code.js`, `claude-prompt.js`)
- [x] Typed `watch 5s …`, nine moments in one picture (`app/watch.js`, `watchScreen()` in `app/main.js`), the bar's messages and the **Let Claude watch video** switch, off by default. Fakes only
- [ ] Laptop row 110: a real watch on the owner's screen with real Claude
- Dropped (D25): words read from the screen, the fast tier for pictures. Not now: video files, sound
