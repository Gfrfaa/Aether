# Review · P4b checkpoints and 7A task queue

Reviewer: Claude/Fable, standing in for Codex, 2026-12-20. Commits `d128786..a7d85c0` (P4b: `app/checkpoint.js`, `resumedFrom` in `app/task.js`, Carry on in `app/main.js`) and `b31987e..d079044` (7A: `Tasks` in `app/task.js`, `drain()`, `runBackground()`, `taskAction()` in `app/main.js`, history in `checkpoint.moved`, the `task` channel in `app/bar.js` and `app/preload.js`, `app/store.js`), read against [08-plan-7-8-9-device.md](../prompts/08-plan-7-8-9-device.md) (P4b, 7A, rows S11 and S12), AGENTS.md (Desktop control, Consent, Isolation, Data), DECISIONS.md D5 and D20, SECURITY.md and PRODUCT.md (CHECKPOINT-1 to 7, QUEUE-1 to 8, LEASE-1 to 7). One round. No code was changed. Line numbers are those of `9a50f75` on `claude/clever-bell-vd6zqr`.

**Verdict.** Nothing critical. Two high, both in the 7A wiring in `app/main.js`; the pure modules hold up well.

What holds:

- **Input and the lease.** No new path sends input without the lease. A queued task runs through `run()` and `runBatch()` like any request, and its batches ask with `wait` (`main.js:2818`). `runBackground()` sends no input: it answers a device question, behind `tasks.useTool(registry.check())`. `execute()`'s last-moment checks are unchanged.
- **Carry on.** Nothing resumes a task at start-up: `recover()` only rewrites store records, and `Tasks.restore()` makes rows that hold no words and cannot run. The only callers of `carryOn()` are the bar's `next` message and the sheet's Resume, both behind `fromBar(event)`. No model reply, timer or store record reaches it.
- **No replay by itself.** A resumed task refuses every changing step until `look()`, keeps the coarse lock (`inherit()` defaults to locked when the lock is missing), asks before each reviewable step and refuses an open or an unreviewed key (`main.js:3043`).
- **Emergency stop.** `emergencyStop()` revokes the lease first, then `cancelAll()`, which halts `Tasks` until the next tick; `startable()`, `begin()`, `create()`, `enqueue()` and `claude()` all refuse while halted. A batch waiting for the lease is ended by `revoke()` (`lease.js` `waiter.stopped`).
- **Pause.** Pause on the working task goes through `stop("Paused · You paused this task.")`, the same path as a takeover: the task ends `PAUSED` with its checkpoint, not cancelled. It also ends a voice session and screen sharing, as a takeover does. A waiting task is only held back.
- **Stored fields.** The `tasks` schema in `app/store.js` takes enums, counts, times, a tool-name pattern and a bare program name; rows are checked one level deep with the forbidden-key test. No request words, typed text, positions, titles or paths can be written; queued records hold lane, priority and times only.
- **IPC.** The `task` channel carries one act from a closed list and an id of at most 64 characters, checked in the preload and again in main with `fromBar(event)`. It can't approve or start a step. The bar builds rows with `h()` and `row()`, no markup from data.

What is wrong: the task sheet's Resume for a restarted task promises a carry-on and delivers a plain new task without the lock; a queued task that begins pulls the keyboard out of the bar while the person is typing; the queue stalls after Stop or a failure and then fires later; and four ways a documented rule isn't true yet.

Counts: 0 critical, 2 high, 6 medium, 9 low.

Checked by running: `node --test test/checkpoint.test.js test/queue.test.js test/task-wiring.test.js test/store.test.js test/task.test.js` at `9a50f75` (251 pass, 0 fail); probes against `app/checkpoint.js` and `app/task.js` with a fake store, quoted below. Findings in `app/main.js` are from reading; no probe was run against the main harness. `npm run check`, the smoke test, Claude and Windows were not run.

## Status after the fix round (Claude/Opus, 2026-12-20)

Each fix has a regression test that failed first: `test/checkpoint-queue-fixes.test.js` (pure modules) and the "finding N" cases at the end of `test/task-wiring.test.js` (main harness, fake drivers, all three platforms).

| #   | Status          | What changed                                                                                                                                                                                                                                                                                                           |
| --- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Fixed**       | The sheet's Resume on a restored row runs `carryOn("carry", id)`: `marks().pick(id)` restores that row's checkpoint and sets `resuming`; stale or invalid is refused, a row that never began says "Ask again". The row ends ("Carried on.") once a task adopts its record.                                             |
| 2   | **Fixed**       | `drain()` doesn't begin a foreground task while `ownFocused()`; it tries again 400 ms later. A queued run's `release({ fromBar: false })` never takes the keyboard from the bar.                                                                                                                                       |
| 3   | **Fixed**       | `stop()`: after a failure `drain()` runs at once; after a pause, takeover or Stop the waiting foreground tasks are `held` until Resume (QUEUE-8).                                                                                                                                                                      |
| 4   | **Fixed**       | `carryOn()` returns while `busy` or a batch is executing.                                                                                                                                                                                                                                                              |
| 5   | **Fixed**       | `appKey()` keeps a name outside the pattern as `x-` + SHA-256 prefix; a step started with no name known records `x-unknown`, so a resumed task sends no input. Scroll is documented as not held.                                                                                                                       |
| 6   | **Fixed**       | `moved()` answers false when a started step's write-ahead fails; `Task#start` then un-starts the step and throws `checkpoint`, which `execute()` turns into `notRun` under `strict`.                                                                                                                                   |
| 7   | **Fixed**       | `working` also counts `executing !== undefined` and `task.controlling`.                                                                                                                                                                                                                                                |
| 8   | **Documented**  | QUEUE-1 now says typing in the bar while input is being sent is a takeover and the next request replaces the task. Keeping the paused task needs the owner's yes (D20).                                                                                                                                                |
| 9   | **Fixed**       | `foregroundLive()` counts a paused `current`.                                                                                                                                                                                                                                                                          |
| 10  | **Fixed**       | A failed update removes the old record before adding; any that couldn't be removed are swept when the task pauses, stops or ends.                                                                                                                                                                                      |
| 11  | **Fixed**       | List Stop on a restored row, and the emergency stop, call `marks().stopped(id)`.                                                                                                                                                                                                                                       |
| 12  | **Fixed**       | No Pause for a running background task (`can.pause` false, `pause()` answers `running`).                                                                                                                                                                                                                               |
| 13  | **Fixed** (cap) | 20 waiting tasks at most; the pill says "Too many tasks are waiting…". `cancelAll()` still removes queued records one write each (at most 20 now).                                                                                                                                                                     |
| 14  | **Partly**      | (a) fixed: failed steps' prints are held like uncertain ones. (b) and (c) documented in CHECKPOINT-7 and CHECKPOINT-3; `replansUsed` is not enforced.                                                                                                                                                                  |
| 15  | **Fixed**       | The wait is held by the run (`queuedRun`/`runs`), not the epoch; a queued run never takes `resuming`; with no AI configured a queued task fails and setup doesn't open; a queued task that can't begin fails instead of making a second task. The last two have no harness test (no way to reach them with the fakes). |
| 16  | **Partly**      | An empty picture isn't a look. The task is still the one current when the picture arrives: the clients don't tell which request a picture was taken for.                                                                                                                                                               |
| 17  | **Fixed**       | Behaviour tests for 1, 2, 3; a task that never began leaves no "stopped" history. The S12 wiring test (queue of 5, 2 running, zero calls after the stop tick) is still the existing one.                                                                                                                               |

## High

### 1. Resume on a restarted task doesn't carry on: the typed request runs as a new task and the lock is gone

- **Where:** `app/main.js:4364-4370` (`taskAction`, the `task.restored` branch), `:4040` (the only place `resuming` is set), `:2529-2532` (`newTask` without a resume calls `checkpoints.forget(task)`).
- **What happens.** After a restart the list shows the task as "Paused · SkyFall restarted" (QUEUE-5). Resume on that row shows "Type what you were doing, and SkyFall will carry on from where it stopped. It looks first and asks before it changes anything." and does nothing else. `resuming` stays null. The person types, `run()` finds no checkpoint, `newTask(input, null)` makes a plain task and `forget()` turns the stored checkpoint into a "stopped" history entry. The new task has no lock, no look-first rule, no ask-before-each-step and a full budget of rounds. The bar's own Carry on (`carryOn()` with no `request`, `:4043-4051`) sets `resuming` for the same sentence; the sheet's doesn't.
- **Failing scenario.** Claude's `type` step was written ahead as interrupted, SkyFall crashed. Restart, "tasks", Resume, type the request again. Probe of the same sequence on the pure modules: stored lock `{ input: true }`; the new task is `locked: false, resumed: null`, the store holds `[ 'stopped' ]`, and the same `type` step is proposed and started again. CHECKPOINT-3, CHECKPOINT-4 ("holds across a restart") and QUEUE-4 are false on this path, after SkyFall said the opposite.
- **Fix.** In the `restored` branch, do what `carryOn("carry")` does with no words: `request = ""; carryOn("carry")`, or restore the record with that row's id (`checkpoint.restore`) and set `resuming`, and refuse with `refuseCarry()` when it is stale or invalid. A row whose record has `done: []` (a queued task that never began) should say "Ask again" instead. Test in the main harness: restart with an interrupted input step, sheet Resume, typed request, and the first input step is refused.

### 2. A queued task that begins takes the keyboard out of the bar while the person is typing

- **Where:** `app/main.js:4303-4313` (`drain()` → `run(task.objective, { queued })`), `run()`'s `await release()` before any batch, `:1895-1924` (`release()`: when the bar is focused, `withKeyboard(letGo(bar, previous, focus))` blurs the bar and gives the keyboard to the window behind, with `tryAcquire`, no wait).
- **What happens.** `release()` was written for a request the person has just sent from the bar ("The person just used the bar, so it doesn't wait for them"). A queued task begins on `setImmediate` after the task in front finishes, at a moment the person didn't choose. If they are typing the next request in the bar then, focus moves to the app behind and the rest of their sentence, and its Enter, go into that app. The lease's wait (QUEUE-2, LEASE-3) starts later, at the first batch; by then the focus has moved. `drain()` checks `busy`, `executing` and `reviewing()`, not whether the bar or Settings has the keyboard, nor `voice`.
- **Failing scenario.** A runs; the person queues B; A finishes while they type C in the bar. Their keys land in the document or chat window that was in front.
- **Fix.** Don't begin a queued foreground task while `ownFocused()` or `voice` is true or the person is typing (`personActivity()`); try again when the bar loses focus or after a short timer. For a queued run, skip the hand-back when the bar isn't focused and never force it. Test in the harness: bar focused when the task in front ends, zero `focus` calls and the queued task still `CREATED`.

## Medium

### 3. The queue stalls after Stop, a failure or a pause, then starts at an unrelated moment

- **Where:** `app/main.js:2016-2046` (`stop()` never calls `drain()`), `:2122` and `:4334` (only `finish()` and `runBackground()` do).
- **What happens.** A stopped by Esc, failed (`stop(e.message)`) or paused: B stays in "Waiting" with nothing in front. It begins only after the next `finish()` or the next background answer, which may be an hour and several apps later. The person asks "how much battery" and, when the answer shows, B ("send that email") takes the lease after 0.4 s of quiet and acts on a desktop it was never meant for. Pressing Stop on a task that went wrong and having the next one start by itself is the other half: after Stop the person expects quiet.
- **Fix.** Decide and write it as a QUEUE rule. Suggested: after a task in front ends by failure, drain at once; after the person's Stop, a takeover or Pause, mark the waiting foreground tasks `held` so each needs Resume. Test both.

### 4. Carry on or Try again pressed while a task is at work queues a second, unlocked copy

- **Where:** `app/main.js:4018` (`next` → `carryOn`, no `busy` check), `:4022-4059`, `run()` `:4137-4147`.
- **What happens.** `carryOn()` runs whenever the bar sends `carry` or `retry`. While the resumed task is at work its record is `running`, so `latest()` and `held()` find nothing, `resuming` is null, and `run("Carry on with this request…" + request)` meets `busy && foregroundAtWork()` and is queued. When the task in front ends, the copy runs the whole request again as a plain task. Before 7A a second press replaced the first run; now it adds one. The sheet's Resume has the guard (`!busy`, `:4371`); the bar's buttons rely on the renderer hiding them.
- **Fix.** In `carryOn()`, return when `busy || executing !== undefined`. A request made by `carryOn()` should never take the queue-behind branch. Test: two `next carry` messages in a row leave one task and an empty queue.

### 5. "Input goes only to the program it was paused in" is skipped when the program's name doesn't fit a pattern

- **Where:** `app/checkpoint.js:38` and `:83-87` (`appName`, `cleanApp`), `:131-132`; `app/task.js:553-561` (the check runs only when `this.resumed?.app` is set); `app/main.js:591`.
- **What happens.** A name with a space, `+`, brackets or a non-ASCII letter is dropped, the record has no `app`, and `propose()` then accepts input for any program in front. The same when `front()` answers null. Probe: `notepad.exe` and `WINWORD.EXE` refuse input with another program in front (`changed`); `Notepad++.exe`, `Adobe Premiere Pro.exe` and `Code - Insiders.exe` give `app: null` and the input step is allowed. CHECKPOINT-6 states the rule without the exception. The fresh look and the question before each step still apply.
- **Fix.** Fail closed: record that the program couldn't be named (`appKnown: false`, or a sentinel) and have a resumed task refuse input steps with the "ask again" words. Or keep an unkeyed SHA-256 of the lower-cased file name when the name doesn't fit, and compare hashes. Scroll is not held to the program either; add it or say so.

### 6. The write-ahead fails open: when the checkpoint can't be written the step still runs, and a crash then lifts the lock

- **Where:** `app/checkpoint.js:294-307` (`write()` reports `checkpoint-write` and returns), `app/task.js:479-485` and `:720` (`notify()` swallows everything), `app/main.js:592` (`console.warn`).
- **What happens.** CHECKPOINT-5 says the interrupted row is written before the input goes out. If the store refuses or the disk write fails, the input goes out anyway. Probe (store failing from the second step on): the `type` step starts, problems `['checkpoint-write', 'checkpoint-write']`, the store still holds `running` with one `verified` row; after `recover()` the lock is `{ input: false, open: false }`. A crash in that window lets Carry on send input again.
- **Fix.** For a model's step, make a failed write-ahead refuse the step: have `moved()` report failure for a started step and `start()` throw when the owner says so, so `execute()` stops with `notRun` under `strict`. Failing that, mark the last good record `refused` so it can't be carried on. Test with a store whose `update` and `add` fail.

### 7. The list's Stop and Pause decide by `busy` alone

- **Where:** `app/main.js:4353` (`const working = task === tasks.current && busy`), `:4354-4360`; `app/task.js:1092-1099` ("The caller stops a batch that is sending input for it first").
- **What happens.** When a batch is running for the current task and `busy` is false, Stop only calls `tasks.stop(id)`: the record is cancelled, the epoch and the lease are untouched. Claude's batch then ends at the next `propose()` (refused under `enforce`); a batch of another AI or of the person's own command goes on unrecorded (`refuse(error, false)` returns). Pause returns `{ code: "running" }` and nothing happens. `main.js` itself treats `executing !== undefined` as a separate fact at `:2780`, `:3618`, `:4307` and `:4622`. No sequence with `busy` false and a batch running was confirmed, so this is a missing guard rather than a shown failure.
- **Fix.** `const working = task === tasks.current && (busy || executing !== undefined || task.controlling)`. If `tasks.pause()` answers `running`, stop the batch. Test: a task in `EXECUTING` with `busy` false, list Stop, no further driver call.

### 8. QUEUE-1 says a second request never cancels the first; typing it while the first sends input does

- **Where:** `app/main.js:2985` (`ownFocused()` in `check()` is a takeover), `run()` `:4137-4149`, `app/task.js:919-929` (`create()` cancels a paused task with "Replaced by a new request.").
- **What happens.** A request is queued only when the task in front is not paused. Focusing the bar while A's batch is running pauses A at its next check ("You took control"). Enter then finds nothing at work, `create()` cancels A, and `forget()` makes A's checkpoint history. The queue is reached only while A is between batches for the whole time the person types. PRODUCT.md QUEUE-1 and LEASE-2 read as if typing a second request were always safe for the first.
- **Fix.** Either say so in QUEUE-1 ("typing in the bar while SkyFall is sending input pauses that task, and the new request then replaces it"), or keep the paused task and queue the new request behind it with a note. The second needs the owner's yes (D20).

## Low

### 9. `Tasks` lets a foreground task begin while the one in front is paused

`app/task.js:972-975`, `:989-1021`. `foregroundLive()` leaves a paused `current` out, so `startable()` offers the next task and `begin()` replaces `current`. Probe: A paused, `startable()` → `['b']`, `begin(b)` succeeds and A is no longer current. Only `drain()` (`main.js:4309`) holds QUEUE-1, and the class comment says the opposite. Fix: count a paused foreground `current` as live in `startable()` and `begin()`, and test it there.

### 10. A failed update leaves `running` records behind, which come back as paused tasks

`app/checkpoint.js:303-305`. When `update` fails for any reason other than a missing record, `add` makes a second record and the first is never removed. Probe (one failed update): `r1:running:1, r2:running:1, r3:running:2`; after the task completes, `r1` and `r2` remain; after a restart `recover()` returns 2 and `latest().ok` is true for a task that finished. Fix: on a failed update remove the old id before adding, and have the ended branch remove every `running` record the task wrote.

### 11. Stop on a restarted row, and the emergency stop, leave its stored checkpoint

`app/task.js:1138-1168` (restored tasks aren't bound to their record), `app/checkpoint.js:308-314`. Probe: list Stop on a restored row gives `CANCELLED` in the list, `paused` in the store and `latest().ok` true; the same after `cancelAll()`. The row moves to Finished as stopped, Carry on is still offered, and the row returns as paused at the next start. For the task in front, keeping the checkpoint after Stop is P4b's choice; for a row the person stopped in the list it reads as not stopped. Fix: `taskAction` stop on a `restored` task calls `marks().invalidate(task.id)` and writes the "stopped" history entry.

### 12. Pause on a running background task doesn't pause it, and its answer is lost

`app/task.js:1067-1078`, `app/main.js:4326-4331`. The device query goes on; when it answers, `PAUSED → COMPLETED` is illegal, `book()` swallows it and the row stays paused. Resume says only the last paused task can be carried on. Probe: `pause` → `{ ok: true }`, then "A task can't go from PAUSED to COMPLETED". Fix: no Pause for a running background task (`can.pause` false), or abort the query and run it again on Resume.

### 13. The queue has no cap

`app/task.js:932-957`, `app/main.js:4293-4299`. Probe: 5,000 tasks of 4,000 characters queue without complaint. Each foreground one writes a `queued` record; the `tasks` collection drops its oldest at 500, which can push out the paused checkpoint and history. The emergency stop then removes records one synchronous file write at a time before `stop()` runs (the lease is already revoked, so no input is at stake, but the Claude request ends later). Fix: refuse past about 20 waiting tasks with a plain message; in `cancelAll()` remove queued records in one write.

### 14. Carrying on drops three rules the task had

`app/task.js:336-358`, `app/checkpoint.js:126`, `app/main.js:3043`, `:3059-3073`. (a) A step that failed before the pause can be proposed again unchanged: `execute()` compares with `task.steps` only, and `prints()` marks only uncertain steps. (b) `replansUsed` is stored and never read; the resumed task has two replans per chain again, so CHECKPOINT-7 holds for rounds only. (c) A scroll runs without a question, where CHECKPOINT-3 says each changing step asks. The question before every reviewable step bounds all three. Fix: mark failed prints and refuse them under `strict`; drop `replansUsed` or enforce it; word CHECKPOINT-3 as "each step SkyFall can ask about".

### 15. Smaller things in `run()` and `drain()`

- `main.js:2818`, `:4151`: `queuedEpoch` is the epoch at the start of `run()`. A client that starts its own epoch in `ask()` (Realtime; `:4257` says so) loses the wait for every batch. Claude's client doesn't. Keep the fact on the task (`task.queued`) instead.
- `main.js:4110`: `run()` takes `resuming` whoever called it, a queued run included; the queued row would then stay `CREATED` and run again. Take it only when `!queued`.
- `main.js:4310`, before `run()`'s "no AI configured" return: the queued task never begins, `request` is overwritten, and every later `drain()` opens setup again. End the task as failed there.
- `main.js:2520-2527`: when `tasks.begin(queued)` throws, `book()` hides it and `taskFor()` later makes a second task for the same words while the row stays queued. Stop the request instead.

### 16. `look()` marks whichever task is current

`app/main.js:3546-3550`. `observe()` has no epoch or task check, so a late round of an earlier request can mark a newly resumed task as having looked. Claude's client throws on a missing image before it calls `observe` (`claude-client.js:196`), so an empty frame doesn't count there; the other clients aren't held to that. Fix: capture the task when the frame is asked for and mark only that one, and only for a non-empty frame.

### 17. Tests name things they don't exercise

`test/task-wiring.test.js:566-590`. "A queued task's batches take the lease with wait" and "the emergency stop revokes the lease, then cancels the whole queue" are regular expressions over `main.js`. Row S12 of the plan asks for a queue of 5 with 2 running and zero tool calls after the stop tick; the pure half is in `test/queue.test.js:261`, the wiring half isn't run. Nothing covers the sheet's Resume on a restored row (finding 1), a queued start with the bar focused (2) or a drain after Stop (3). Also: a queued task that never began comes back as a paused row whose Resume talks of carrying on "from where it stopped", and `forget()` writes a 0-step "stopped" history entry for it, though QUEUE-7 says history is for tasks an AI worked on.

## Not checked

`npm run check` and `xvfb-run -a npm run smoke`; anything on Windows (real focus hand-back, real takeover of a queued task, the pill never taking focus); a real Claude round; the i18n strings; `app/options.js` bounds for `queueBackground`, `queueClaude` and `checkpointHours` beyond their use in `main.js`; the commits after `d079044` (Codex's Settings merge).
