# Review · final pass 1 (everything since P4b)

Reviewer: Claude/Fable, 2026-12-20. Review only: no app code was changed. Head read: `a499324` on `claude/clever-bell-vd6zqr`, diffed against `da8461a` (P4b): about 15,800 added lines in `app/`. Windows 11 only. Read against AGENTS.md (Desktop control, Consent, Isolation, Data), SECURITY.md and PRODUCT.md (DEVICE-9, DEVICE-16 to 20, STORE-1 to 12, MEMORY-1 to 9). One round, time-boxed.

**Verdict.** Nothing critical. Two high: a device question can be on screen while a model's batch is still clicking, and "clean temporary files" trusts `%TEMP%` as SkyFall inherited it. Both are from reading; neither was probed on Windows. Fix both before the build is used with Tier 2 on.

Counts: 0 critical, 2 high, 4 medium, 6 low.

**Fixes (2026-12-20):** high 1 and 2, medium 3 to 5, low 7 and 10 fixed; medium 6 partly (see each finding). Low 8, 9, 11 and 12 are open.

## How far this review went

Read closely: `app/controls/device-tier2.js` (whole helper script), `app/device/tier2.js`, `app/device/changes.js` (`run`, `undo`, `keepOrRevert`), `app/record/replay.js`, `app/record/replay-wiring.js`, `app/scheduler.js`, `app/memory.js`, `app/stored-data.js`, `app/suggest-wiring.js`, the `app/store.js` diff, and in `app/main.js`: every `ipcMain` handler, `emergencyStop()`, `run()`, `runBatch()`, `execute()`, `deviceAnswer()`, `changeOutcome()`, `secondOutcome()`, `deviceReview()`, `runLearned()`, `tryLearned()`, `taskAction()`, `scheduleAction()`, the schedule and suggestion wiring.

Read in part (protocol and filters, not every line): `app/controls/device-change.js`, `app/record/watch.js`, `app/record/session.js`, `app/record/compile.js`, `app/locate.js`, `app/roles.js`, `app/intelligence/claude-client.js` (device and plan path), `app/whisper.js` (hints), `app/schedule.js` (parser), `app/device/playbooks.js` (`runPlaybook`), preloads.

Not reviewed: `app/i18n.js`, `app/bar.js`, `app/bar.css`, `app/settings*.js` rendering, `app/device/screen.js`, `app/device/words.js`, `app/suggest.js`, `app/record/procedures.js` beyond its origin checks, `app/intelligence/claude-code.js` and `claude-prompt.js` changes, `app/notify.js`, `app/checkpoint.js` and `app/task.js` changes. A second pass should start there.

Checked by running, at `a499324` on Linux: `node --test` on `device-tier2-helper`, `device-tier2-wiring`, `device-tier2`, `record-replay`, `replay-wiring`, `scheduler`, `schedule-wiring`, `stored-data`, `suggest-wiring`, `locate`, `device-playbooks`, `record` (153 pass, 0 fail). `npm run check`, the smoke test, Claude and Windows were not run. No probe was written; every finding is from reading.

## What holds

- **IPC.** Every new channel checks its sender: `task`, `procedure`, `settings:open`, `next`, `spoke` use `fromBar(event)`; `store` uses `settingsWindow.owns(event)` (top frame only). `task` takes an act from a closed list and an id of at most 64 characters, checked in the preload and again in main; `procedure` takes an act and an index 0 to 39. The Stored data channel has five acts and none adds or changes a record.
- **Helper scripts are constant.** `device-tier2.js`, `device-change.js` and `watch.js` each send one JSON line from a closed list of kinds with typed values, checked in Node (`requestLine`) and again in PowerShell (`Test-Request`). No request text reaches `-Command`, a path, `Invoke-Expression` or `Start-Process`. A Wi-Fi name is passed only as a string argument to `WlanDeleteProfile`/`Connect`. `suggest-wiring.js` runs `reg.exe` with constant arguments, no shell, a 3 s timeout and only `SystemRoot` in its environment. Settings pages come from the fixed table in `app/device/pages.js`.
- **Tier 2.** A plan is frozen from a fresh read, stored under a random id, approved once and performed once within its life (`tier2.js` `approve`, `perform`). The model can't reach Tier 2: `changes.run()` refuses any tier but `1`, and `secondOutcome()` is only called for the person's typed words and playbook steps. `allowable()` is re-read from the registry, so a hand-edited `deviceAllow` can't hold a `noAllow` tool. The helper re-checks process id, start time and path, refuses other sessions, SkyFall's own program and a fixed list, and changes nothing when elevated.
- **Heard words.** What the microphone hears goes to the model through the client's `workflow` handler, not through `run()`'s device matching. Schedules, playbooks, recordings, "run <name>", blanks and renames are reached only from the bar's typed `command` handler.
- **Replay.** `runLearned()` goes through `runBatch()` with a resolver, so `requireReview` is on for every step, the lease is taken, the locator's `recheck()` runs through `guard.before({ confirm })` just before the press, and the resolver stops on a different program in front, a password or wrong-kind field, an edited procedure or a window that didn't appear. A dry run gets no lease and no input. Values typed for blanks are wiped after `fill()`.
- **Scheduler.** With nobody there it runs only the six read-only device checks (`scheduledCheck()` refuses anything not in `checkNames`). A workflow schedule only ever waits for Run now, which runs it as the person's own request. A proposal that isn't read-only is approved in the review window (`confirm`), not the bar.
- **Recording.** Starts only with `origin: "owner"` from the typed command; pauses for a password field, an excluded app and the secure set; ends on emergency stop, hide and quit and keeps nothing. Typed text is never read by the helper.
- **Store.** New collections take enums, counts, times, tool names, bare program names and short names. `playbooks` steps hold a tool and one typed value. `notes` are refused unless `origin: "owner"`, and nothing in the app constructs `createMemory()` yet; PRODUCT.md says so ("its screen is not yet (M2), so for now nothing in the app writes a note"), so that claim is honest.
- **Emergency stop** revokes the lease first, cancels the queue and scheduled checks waiting, cancels Claude, closes the three device helpers (which forgets every Tier 2 plan and the undo), cancels the recording, discards a learned preview and cancels a replay waiting for blanks. A display change waiting on "Keep?" is still put back (`keepOrRevert()` runs its revert after the stop; the helper restarts for it).

## High

### 1. A device question can be open while a model's batch is still sending clicks

**Fixed** (final review 1 fixes): `deviceReview()` answers no while `executing !== undefined`; `runBatch()` already refuses while a question is open, and `pending` is set synchronously in `approve()`, so they never overlap. Test: `test/device-tier2-wiring.test.js` "a device question never opens while a batch is executing". The panel-bounds click refusal was not added.

`app/main.js:1454-1457` (`deviceReview`), `app/main.js:3454` (`runBatch`), `app/main.js:5099-5102` (`alongside`), `app/controls/review.js:153, 209`.

`runBatch()` refuses to start while a question is open (`reviewing()`), but `deviceReview()` only checks `signal.aborted || reviewing()`; it doesn't look at `executing`. Since 7A a device request typed while a foreground task is at work runs beside it (`alongside()`), and since DM3 that request can open the approval window (`secondOutcome()` → `deviceReview()`), as can a Tier 1 display change ("Keep this display setting?") and a typed schedule that isn't read-only (`scheduleReview()`).

Scenario: Claude is thinking about a long task. The person types "empty the recycle bin", presses Enter and clicks back into their app. `prepare()` takes a second or two (the helper starts). Claude's plan of up to 20 steps arrives and `runBatch()` begins: no question is open yet, and the pointer baseline `last` is taken at the batch's start, so the person's earlier click isn't a takeover. Then `deviceReview()` opens "Empty the Recycle Bin?" for up to 24 seconds while the batch clicks. The panel is `focusable: false` and shown with `showInactive()`, so `ownFocused()` stays false and `check()` passes. Nothing stops one of the batch's clicks from landing on **Allow**; `respond()` accepts any click from the panel's own frame once `read` and the settle time have passed. A page that tells the model where to click makes this more than an accident. AGENTS.md: "No timer, model response or synthetic event can approve an action."

Before 7A and DM3 this couldn't happen: every question was asked inside the batch, between its steps.

Fix: in `deviceReview()` (and any other caller of `approve()` outside a batch) answer no, or wait, while `executing !== undefined`; in `execute()`'s `check()` pause when a question the batch didn't open is showing; and as a second line, refuse a click whose point is inside the review panel's bounds. Add a main-harness test: a batch in progress, a Tier 2 request alongside, assert no panel opens until the batch has ended.

### 2. "Clean temporary files" trusts `%TEMP%` as SkyFall inherited it

**Fixed:** the helper's root is the known `LocalAppData\Temp` (`Get-TempRoot`), never `GetTempPath()`; refused when missing, a link (the root and each folder above it), a network path, or the profile or a parent of it; the folder is named in the question. Tests: `test/device-tier2.test.js`, `test/device-tier2-helper.test.js` (including a Windows CI run with `TEMP` and `TMP` planted elsewhere).

`app/controls/device-tier2.js:266-270` (`Get-TempPlan`), `app/controls/windows.js:765-780` (`openHelper` passes `TEMP`, `TMP`, `USERPROFILE` from `process.env`), `app/device/tier2.js:148-166` (the question).

The plan's root is `[IO.Path]::GetTempPath()`. That is `TMP`, else `TEMP`, else `USERPROFILE`, else the Windows folder. The only check on it is that it isn't a UNC path. If SkyFall was started with `TEMP`/`TMP` unset (Node then leaves them out of the helper's environment) the root is the person's profile; if a launcher, a dev shell or a portable setup points `TEMP` at a project or data folder, the root is that folder. The helper then walks it recursively and plans up to 2,000 files older than a day and under 64 MB: documents, not temporary files. The question says only "{items} files older than a day, {size}, go to the Recycle Bin", with no folder, so the person can't tell. The root itself is also never tested for a reparse point (`Test-Linked` stops below it).

DEVICE-18 says "only inside the person's own temp folder"; the code proves only "inside whatever `GetTempPath()` returned".

Fix: in the helper, take the root from `[Environment]::GetFolderPath('LocalApplicationData') + '\Temp'`, require `GetTempPath()` to equal it (ordinal, case-insensitive), require it to exist and not be a reparse point, and refuse otherwise. Say the folder's plain name in the question. Test the refusal with a fake helper reply and add the case to the Windows checklist.

## Medium

### 3. Files "go to the Recycle Bin" can be deleted for good

**Fixed, in part by reading only:** `FOF_WANTNUKEWARNING` (0x4000) is added so Windows warns instead of deleting silently; a drive with no readable bin (`SHQueryRecycleBin` on its root) is refused before asking; after recycling the drive's bin must have grown by as many items as left, or the answer is `removed` ("Some may be deleted for good"). The `NukeOnDelete` registry read was not added: the helper's rule is no registry access. Windows behaviour of the warning flag is untested (LAPTOP row 95).

`app/controls/device-tier2.js:67-73` (`Recycle`), `:310-314`, `app/device/tier2.js:240-249`.

`SHFileOperation` runs with `FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_SILENT | FOF_NOERRORUI` and without `FOF_WANTNUKEWARNING`. When the drive's Recycle Bin is switched off ("Don't move files to the Recycle Bin"), is full, or a file is larger than its limit, Windows deletes the file permanently and, with these flags, silently. `Invoke-CleanTemp` then counts every file that no longer exists as done, and the answer says "{done} files went to the Recycle Bin." With finding 2 this is permanent loss of personal files. DEVICE-18: "Files go to the Recycle Bin."

Fix: before recycling, read the bin's state for the root's drive (`SHQueryRecycleBin` on that root succeeds and the `NukeOnDelete` policy is off) and refuse the plan otherwise; or move to `IFileOperation` with `FOFX_RECYCLEONDELETE`, which fails instead of deleting. Don't claim more than "removed" unless it is checked.

### 4. Emergency stop leaves a restart or shut down counting down

**Fixed:** `tier2.stop()` sends `power` `cancel` when SkyFall's own restart or shut down is in its minute, then ends the helper; `emergencyStop()` calls it. Tests: `test/device-tier2.test.js`, `test/device-tier2-wiring.test.js`.

`app/main.js:6087-6118` (`emergencyStop`), `app/controls/device-tier2.js:121` (`Shutdown`, 60 seconds).

After an approved `power.restart` or `power.shutdown`, the emergency stop closes the Tier 2 helper and forgets its plans, but Windows' own countdown goes on. The only way back is to type "cancel the restart" and press Allow on another question, inside the minute. A person who hits the emergency keys because they approved the wrong thing loses their session.

Fix: remember in `app/device/tier2.js` that a restart or shut down of SkyFall's is pending (a time, in memory), and have `emergencyStop()` send `power` `cancel` straight to the helper when one is, before closing it. Cancelling its own restart needs no question. Test: perform restart, emergency stop, assert one `cancel` line was sent.

### 5. A learned run checks the field before the question, not after it

**Fixed:** the resolver has `beforeTyping()`, passed to `guard.before()` for a learned run's typing step, which re-reads program, window and field after the question and throws `ReplayStop`. Tests: `test/record-replay.test.js`, `test/replay-wiring.test.js`.

`app/record/replay.js:295-308` (`resolver`, type step), `app/main.js:3651-3656` and `:3882-3891` (`execute`).

For a typing step the resolver reads the focused field (not a password, enabled, the recorded kind) at the top of the loop. Then `guard.before()` asks in the approval window for up to 24 seconds. After Allow, `checkKeys()` confirms only that the same window has the keyboard. `beforeTyping` (the last-moment read) is set only for a model's steps (`windowsRead` needs `fromModel`), and a learned run is `own`. So if focus moves inside the window while the question is open (a page that advances focus, a dialog field, the person tabbing), the blank's text is typed into a field that was never checked, possibly a password field or a different form. AGENTS.md: "Recheck cancellation, focus and target after waits and just before input."

Fix: give `runLearned()` a `beforeTyping` (or have the resolver hand `execute()` a `confirm` for type steps) that reads `windows.field()` again after the question and throws `ReplayStop("field")` on any difference. Add a `record-replay` test where `field()` answers differently on its second call.

### 6. The helper scripts' own logic is not exercised by any test

**Partly fixed:** a Windows-only CI test compiles the Tier 2 helper and runs its read-only paths (`self`, `apps`, `bin`, `temp` with a planted `TEMP`). No `pwsh` on the Linux builder, so nothing is parsed here. The changing paths are listed as LAPTOP rows 93 to 97, and PRODUCT.md DEVICE-18 now says which parts are proven by tests and which by reading. The device-change and recorder helpers still have no execution test beyond what existed.

`test/device-tier2-helper.test.js`, `test/device-change.test.js`, `test/record-windows.test.js`; `test/verify-windows.ps1` (62 lines, no device, Tier 2 or recording helper in it).

The tests cover the Node side of each protocol (`requestLine`, `resultData`, a fake `spawn`). The PowerShell and embedded C# that actually do the work never run: `Test-Protected`, the start-time and path recheck, `Test-Linked`, the file-id comparison, `SHFileOperation`'s structure, the `wlanapi` offsets, `InitiateSystemShutdownEx`, the recorder's password and process-tree filters. PRODUCT.md states DEVICE-18, DEVICE-19 and LEARN-1 to 9 as rules that "must stay true"; on this branch they are true by reading only. I found the struct sizes and flags plausible (`WLAN_INTERFACE_INFO` 532, `WLAN_PROFILE_INFO` 516, `TOKEN_PRIVILEGES` packed to 16 bytes) but did not run them.

Fix: before relying on Tier 2, run a manual Windows 11 checklist (add it to `docs/overnight/LAPTOP.md`): close and end a throwaway app; a process that restarted between question and Allow is skipped; temp clean with a junction inside `%TEMP%`; empty bin after the count changed; restart then cancel; forget a throwaway Wi-Fi profile; record over a password field and a UAC prompt. Say in PRODUCT.md which rules are proven by a Windows run and which only by reading.

## Low

### 7. The never-touch list for closing and ending apps is short

**Fixed:** the thirteen names are added and tested. The "refuse anything under `%SystemRoot%`" idea was not done.

`app/controls/device-tier2.js:175`. Missing among programs with a window in the person's session: `ShellExperienceHost`, `StartMenuExperienceHost`, `SearchHost`, `TextInputHost`, `ApplicationFrameHost`, `SystemSettings`, `LockApp`, `RuntimeBroker`, `smartscreen`, `SecurityHealthHost`, `WindowsTerminal`, `cmd`, `pwsh`. Each still needs the person to name it and press Allow, and the name shown is the file's description, which any program can set. Fix: add them, and prefer refusing anything whose path is under `%SystemRoot%`.

### 8. Emergency stop doesn't stop the scheduler or suggestions

`app/main.js:6087-6118` against `:6428-6429` (quit stops both). Their timers stay armed and `tasks.reopen()` runs on the next tick, so a scheduled check can be queued and a toast shown moments after an emergency stop. Both are read-only (device facts, constant `reg.exe` reads), so no input or change follows. Fix: hold both until the person's next request, or say in PRODUCT.md that the emergency stop doesn't pause schedules.

### 9. While a run waits for blanks, whatever is typed next becomes a blank

`app/record/replay-wiring.js:137-160`, `app/main.js:4768-4774`. For five minutes after "run <name>" on a procedure with blanks, any typed line except "cancel" and "stop" is taken as the next value: a new request, or something private typed by habit. It is typed into the app only after Run and each step's question, and it is wiped after the run. Fix: show the pending blank in the bar's placeholder, shorten the wait, and treat a line that matches a built-in command as a cancel.

### 10. "Delete everything" doesn't say all it deletes

**Sentence fixed** (names versions, playbooks and notes; tested). The `busy()` and edit-copy notes are not done.

`app/stored-data.js:257-263`. The question lists "task history, schedules, saved procedures, device changes and suggestions". `clearAll()` also removes playbooks, procedure versions and notes. Fix the sentence. Related: `busy()` (`main.js:1865`) doesn't count an active recording, a learned preview or a run waiting for blanks, and deletion goes to the store directly, so `app/record/procedures.js`' edit copy and the scheduler learn of it only on their next read. I saw no input path from that; add a test that deleting a procedure during an edit makes Save answer `changed`.

### 11. Try again on a heard request runs device words as the person's typed ones

`app/main.js:4261` (`request = text` for heard words), `:4952-4957` (`carryOn` → `run(request)`), `:5063-5066`. Heard words normally never reach `deviceChange()` or `tier2Words()`. After the bar's Try again or Carry on they do, with `source: "owner"`: a Tier 1 change with no question, and a Tier 2 tool on the allow list with none either. It takes the person's own press on words they can see. Fix: keep `spokenRequest` through `carryOn()` and skip the device matching, or always ask, when it is set.

### 12. An AI's Tier 1 change counts a heard request and a carried-on task as untainted

`app/intelligence/claude-client.js:291-293`. `tainted` is false when Claude didn't see the screen, has no earlier round and got no hints. That treats the objective as the person's own words even when it was heard by the microphone (a video saying "mute the microphone") or is `carryWords()` for a task that read the screen before it was paused. Tier 1 only, undoable, journalled. Fix: pass `tainted: true` when the request was heard or the task is resumed.

## Docs against tests

- DEVICE-18 "only inside the person's own temp folder" and "Files go to the Recycle Bin": not true in the cases of findings 2 and 3.
- DEVICE-16 to 19 and LEARN-1 to 9: no test runs the helpers (finding 6).
- "No … synthetic event can approve an action" (AGENTS.md): not guaranteed while finding 1 is open.
- MEMORY-4 to 9: the module is tested and unwired, and PRODUCT.md says so. Nothing to change.
