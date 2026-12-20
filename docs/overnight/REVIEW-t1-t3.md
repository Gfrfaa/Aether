# Review · T1 tool registry and T3 input lease

Reviewer: Claude/Fable, standing in for Codex, 2026-12-20. Commits `8d41e6c..e3e346a` on `claude/clever-bell-vd6zqr` (T1 is `51cdc58`..`b26fc5a`, T3 is `ded7106`..`e3e346a`), read against [08-plan-7-8-9-device.md](../prompts/08-plan-7-8-9-device.md), [07-phases-7-8-9-device.md](../prompts/07-phases-7-8-9-device.md) sections 01, 02 and 04, AGENTS.md (Desktop control), DECISIONS.md D5 and D11, SECURITY.md and PRODUCT.md (REG-1 to 3, LEASE-1 to 7). One round. No code was changed. T2 (`app/controls/windows.js` device queries) was not reviewed.

**Verdict.** Nothing critical or high. On Windows, no path was found by which a move, click, scroll, key, typed text, paste, focus change, window change or pointer pin reaches the driver without the live lease. `app/main.js` names the raw driver twice (load, hand to the lease); everything else in main.js holds `inputLease.view`, whose ten input methods throw. Quick commands, numbers and labels, saved workflows and a model's steps all go through `runBatch()`; the review window, push-to-talk, the hotkeys and the emergency stop send no input of their own; the one native UI Automation press (`app/controls/guard.js:499`) asserts the lease first. The command line holds its own lease per batch. Every end path releases, twice is harmless, and no throw leaves the lease held. The registry cannot have a tier or lane changed by input: both come from a frozen record chosen by name from a `Map`.

What is wrong is smaller: one lease rule that is documented but not true yet (the wait), two documented registry rules that only saved workflows meet today, a pointer-clip release that now runs far more often than before, and tests that pass without the thing they name.

Counts: 0 critical, 0 high, 4 medium, 9 low.

Checked by running: `npm run check` at `e3e346a` (1897 tests, 1891 pass, 6 skipped, 0 fail); the four new test files alone (59 pass); probes against `app/lease.js`, `app/tools/registry.js`, `app/workflows.js` and, for the takeover question, against `test/fixtures/main-harness.js` at this commit and at `8d41e6c`. Probe results are quoted. The smoke test was not run. Nothing was run on Windows.

## The two risks the builder flagged

**Takeover inside a borrowed click: acceptable, keep it.** Probe (Windows fake, one `click` step, the person starts typing while the pointer is pinned): the driver receives `move, pin, [takeover], unpin, move`, no click, then the release. The same sequence comes out of `8d41e6c`. The one move after the takeover is `Pointer.borrow()`'s `finally` (`app/pointer.js:44-58`) putting the person's own pointer back where their hand left it; the lease is still live because `runBatch()` releases in its own `finally`, after `execute()` has unwound. Not sending it would leave their pointer on the target SkyFall chose, which is worse for a person who has just taken over. It goes to no app, clicks nothing, and LEASE-4 already says so. It needs a test (finding 9), because nothing pins it today.

The other half did change: on **Stop or the emergency stop** mid-borrow the lease is revoked first, so that restoring move now throws and is not sent (`…pin, [stop], unpin` and nothing more; before T3 it was `unpin, move`). That is the stricter reading of "Stop prevents further input" and is fine, but the pointer now stays on the target, and neither PRODUCT.md nor a test says so (finding 9).

**`withKeyboard()` skipping while the lease is held: fails closed, but silently.** See finding 8. No sequence was found today in which a batch holds the lease while the bar still holds the keyboard for the person (a focused bar is itself a takeover for the running batch), and if it did happen the next batch stops on `ownFocused()` with "You took over". Nothing is typed into the wrong window. It becomes reachable when 7A adds holders that wait.

## Medium

### 1. A holder that asks to wait is granted at once if one look finds nothing (LEASE-3 is not true)

- **Where:** `app/lease.js:142-143` (`let reason = look(); if (reason) {…}`, else straight to `grant`), `app/main.js:2695-2710` (`personActivity()`), `app/native.js` `typing: () => windowsTyping(held)` (true only while a key is physically down), `test/lease.test.js:240` ("a quiet desktop is granted at once, without a wait").
- **What happens.** LEASE-3 and ARCHITECTURE.md say the grant comes only after 0.4 s in a row without typing, a held button or pointer movement. The code asks once. Between two keystrokes no key is down, so a person in the middle of a sentence is "quiet" about half the time; and the first look can never report `moving`, because movement is judged against a look less than 250 ms old and there is none. Probe: `activity` answering `null, "typing", null, "typing", …` is granted after 0 ms and one look. A queued task (7A) would start typing into the person's sentence.
- **Why it has not bitten.** Nothing calls `acquire({ wait: true })` yet. It is the first thing 7A will do.
- **Fix.** With `wait`, always watch for a full `quiet` window before granting: enter the polling loop unconditionally, with `quietSince = now()` when the first look is quiet, and call `onWait` only once a reason is seen. Change the test at line 240 to expect at least `quiet` ms and no `onWait`; add one with the alternating pattern above that must not be granted between keystrokes, and one where the pointer is moving from the first look.

### 2. REG-1 and REG-2 are written as true for AI steps, but only saved workflows go through `check()`

- **Where:** PRODUCT.md:160-161, SECURITY.md:119 ("Claude and saved workflows can call only registered tools. `check()` refuses an unknown tool, an unknown or prototype key…"). The only caller of `registry.check()` is `app/workflows.js:38-47`. `act()` (`app/main.js:2631`) and every provider still call `validate()`.
- **What happens.** REG-1 holds for AI steps only by coincidence of two lists (`builtin.js` maps `commands.actions`). REG-2 does not hold: "an extra field … refuses the whole call" is false on every AI path. Probe: `validate([{ action: "wait", foo: 1, cmd: "rm -rf" }])` returns the step unchanged, while `registry.check("desktop.wait", { effect: "none", foo: 1 })` refuses. Claude's parser drops unknown keys instead of refusing (`app/intelligence/claude-code.js:463`). ARCHITECTURE.md:77 and ROADMAP.md are honest about it ("Claude's reply path still uses `validate()`; routing it through `check()` is LV2"); PRODUCT.md and SECURITY.md are not. Built-in commands (`local()`) are named in REG-1 and never reach the registry either.
- **Fix.** Either make it true now, which is small: in `act()`, after `validate(steps)`, run each step through `registry.check("desktop." + action, { effect: step.effect ?? "none", …keys })` with the step as context and refuse the batch on the first refusal, with a test that an AI step with an extra key runs nothing. Or reword REG-1, REG-2 and the SECURITY.md paragraph to say "saved workflows today; AI steps from LV2", as ARCHITECTURE.md does.

### 3. Every lease end now frees the Windows pointer clip, held or not, and an ended holder can still unpin

- **Where:** `app/lease.js:56-73` (`releaseHeld()` always calls `driver.unpin()`), reached from `end()` and `revoke()`; callers `app/main.js:1896` (`cancel()`, on every new request, Stop and speech onset), `:1816-1828` (`withKeyboard()`, every time the bar gives the keyboard back), `:2679` (every batch). `unpin` is `ClipCursor(NULL)` (`app/native.js:292`).
- **What happens.** Before T3 the clip was cleared only after SkyFall's own pin and in the emergency stop. `ClipCursor(NULL)` clears whichever clip is set, including one a game or a remote-desktop window set for itself. Now saying one word to SkyFall, or the bar handing the keyboard back, frees the cursor of a borderless game until the game clips it again. That is a change to another app made with no lease held and no pin of SkyFall's to remove. Second, `unpin` is not in `inputMethods`, so an ended holder's `Pointer.borrow()` `finally` still reaches the driver: probe, `old.unpin()` after a new holder was granted prints `unpin called`. A batch still unwinding after Stop can remove the pin of the next batch's click.
- **Fix.** Track the pin in the lease: set a flag in the bound `pin`, clear it on unpin, and call `driver.unpin()` in `releaseHeld()` only when it is set (keep the unconditional call for `revoke("emergency")`, as before T3). Bind `unpin` to the token as a no-op when the holder is not live. Tests: `revoke("epoch")` with nothing pinned sends no `unpin`; an ended holder's `unpin()` sends nothing.

### 4. The view blocks a fixed list of method names, and the static test has holes

- **Where:** `app/lease.js:11-22` and `:74-81`; `test/lease-wiring.test.js:32-66`.
- **What happens.** Any driver function not on the ten-name list passes straight through the view. Today that is intended for reads, `unpin` and `releaseHeld`, but it also covers `launch`, the Hyprland `release()` (a focus change, `app/linux.js:192`, called at `app/main.js:1789-1800` with no lease, against LEASE-1's wording) and `portal.call("click", …)` on GNOME (`app/gnome.js`). Those three are Linux and D11 makes this Windows-only, so nothing is exploitable; the point is that the next method added to `app/native.js` (a drag, a `ValuePattern` set, a second click helper) is unleased by default and no test notices. The static test also misses: `require("./native.js")` with the extension (it compares resolved paths without one); and a new file that loads `koffi` and `user32.dll` itself, as `app/controls/front.js:36`, `app/headless/capture.js:324` and `app/windows-apps.js:45` already do for reading.
- **Fix.** Add a test that loads the Windows driver with the fake `koffi` from `test/windows-release-held.test.js`, lists its function-valued keys and requires each to be in `inputMethods` or in an explicit read-only list in the test, so a new method fails until it is classified. In the static test, strip a trailing `.js` before comparing, and pin the set of files that `require("koffi")`, with the functions each binds, the way `createKeys` is pinned.

## Low

### 5. `check()` reads each value twice, so an accessor can pass the type check and return something else

- **Where:** `app/tools/registry.js:159-164` (`checkValue(view.schema[key], args[key])` then `out[key] = args[key]`).
- **Probe.** An object whose `text` getter answers `"hi"` then `42` gives `registry.check("workflow.expect", obj)` → `{ ok: true, args: { text: 42 } }`. JSON from a model cannot carry a getter, so this is not reachable from Claude; it is reachable from in-process callers, and `check()` is documented as the only gate. For the `desktop` tools `validate()` in `rules` reads a third time and happens to catch it.
- **Fix.** `const value = args[key]` once; or refuse any own property that is not a plain data property (`Object.getOwnPropertyDescriptor(args, key).get`). Also run the schema over what `rules` returns, since `final` is trusted as is (`:172`). Test with the probe above.

### 6. `trusted()` is now exported from `app/commands.js`

- **Where:** `app/commands.js:452`, used by `app/tools/builtin.js` `rules()`.
- **What happens.** Until `b26fc5a`, only `local()` could mark a step as allowed to press a system key. Now any module can write `require("./commands").trusted({ action: "press", text: "volumemute" })`. The transfer in `builtin.js` itself is correct: trust moves to a private copy only when the caller's own object is still trusted and names the same key, the result of `check()` is a new untrusted frozen object (probe: `stillTrusted(result.args)` is false), and a copy or a changed key is refused. The export is the weakness, not the logic.
- **Fix.** Keep `trusted` private. Export one narrow function, for example `validateFor(copy, context)`, that does the transfer inside commands.js, and add a static test that `trusted(` appears in no other file.

### 7. Tests that pass without what they name

- `test/tools-registry.test.js:274-318` "workflows resolve every step through the registry": both refused lines (`run powershell Get-Process`, `shell.run calc`) were already refused, with the same message, by `local()` returning nothing before T1. Apart from a regex on the `require`, the test passes with `registered()` deleted. **Fix:** let `compile(lines, tools = registry)` take the registry and compile `open notepad` against one built without `desktop.open`; it must throw.
- `test/tools-registry.test.js:333-348`: `local("press volumeup")` returns `undefined` (probe), so the `if (step)` branch, the only place a copy of a trusted step is tried, never runs, and the positive case (the trusted object itself passes) is not asserted here at all. **Fix:** use `local("volume up", "auto", "win32")`, assert it exists, then assert: the object passes, a spread copy fails, the object with its text changed to another system key fails.
- `test/lease-wiring.test.js:79` checks the guard's native press by a regex on `const onInput = () => { input.assert();`. Nothing runs a press with an ended lease. The crash and exit handlers (`:106-113`) are regex only as well. **Fix:** a harness test where `access.run("press")` is counted and the lease is revoked just before `onInput`; emit `uncaughtExceptionMonitor` on the fake `process` mid-batch and assert the release.
- No test for the takeover-inside-a-borrow sequence, the Stop-inside-a-borrow sequence, or `withKeyboard()` refusing (findings 8 and 9).
- `test/lease.test.js:1` names LEASE-8; there are seven rules.

None of the existing tests was weakened: the diff adds four test files and two names to the harness, and `design/legacy.json` and `test/design.test.js` are untouched.

### 8. `withKeyboard()` gives no sign when it did nothing

- **Where:** `app/main.js:1816-1828`, callers `handBack()` (`:1768-1774`) and `release()` (`:1803-1810`).
- **What happens.** When the lease is held, or another request waits for it, the whole of `letGo()` is skipped, including `bar.blur()`, which is SkyFall's own window and needs no lease. `handBack()` has already set `holding = false`, so it is never tried again; `release()` returns `{ forced: false, window: undefined }`, the same as "the bar did not have the keyboard". The batch that follows stops on `ownFocused()`, so it fails closed, with a "You took over" the person did not cause.
- **Fix.** Return a distinct value when refused. In `handBack()` keep `holding` set so the next call tries again; in `release()` treat a refusal as `stop("Paused · Another action is pending.")`. Test both with the harness holding the lease.

### 9. After Stop inside a borrowed click the pointer stays on the target, undocumented

- **Where:** `app/pointer.js:44-58` with `app/main.js:1896` and `:4152`.
- **What happens.** Described under "The two risks" above. The throw from `this.driver.move` in the `finally` also replaces whatever error was unwinding; today both say "Cancelled", so nothing visible changes.
- **Fix.** Say in LEASE-4 or LEASE-5 that after Stop the pointer is left where it is. Add harness tests for both sequences quoted above (takeover: exactly one `move` after `unpin`, no click; Stop: none). If the owner would rather have the pointer back after Stop, give the holder an `onEnd` that the lease runs inside `end()` and `revoke()` with the raw driver; do not keep the lease alive for it.

### 10. In the command line, a batch's driver is one shared variable

- **Where:** `app/headless/cli.js:222-231` (`let input`, read by `guarded[method]` at call time) and `:334-344`.
- **What happens.** A batch that is still unwinding after its request was cancelled sends through whatever `input` is now, which can be the next batch's live lease, so the token does not bind the sender here. It is covered today: `settle()` aborts the old request's signal, `runner.js` calls `cancelled()` synchronously before every `driver[method]`, and the next batch waits for `acting`.
- **Fix.** Build the guarded driver per batch from `held` and pass it to `runner.act()`, or have `guarded` capture the holder at batch start.

### 11. Opening an app, copying a region and recording do not assert the lease

- **Where:** `app/main.js:3116-3118` (`begin(); await openProgram(s.text)`), `:3085-3098`, `:3100-3112`.
- **What happens.** An `open` brings a window to the front (LEASE-1) through `spawn` or the shell, not the driver. It runs inside the batch and right after an epoch check, and every revoke except the uncaught-exception one comes with an epoch change, so no gap was found. The same narrow window exists for the native press: the lease is asserted before the request to the helper, not at the later `invoke` line (`app/controls/windows.js:1081`).
- **Fix.** Put `input.assert()` inside `check()` in `execute()` next to the epoch test, so every last-moment check, including the one the helper runs before `invoke`, needs the live lease; call `input.assert()` before `openProgram()`.

### 12. `releaseHeld()` in the Windows driver forgets a key whose release is refused again

- **Where:** `app/native.js:307-316` (`pressed.delete(id)` before `key(code, false, unicode)`).
- **What happens.** If Windows refuses the key-up during the release as well (the same elevated window that refused the first one is still in front), the key is dropped from the record and no later lease end, Stop or quit tries again. The comment says so; the cost of keeping it is nothing.
- **Fix.** Delete only after `key()` returns. The next end, the emergency stop and quit then retry. Add it to `test/windows-release-held.test.js` (`accept = [0]` during the first `releaseHeld()`, sent on the second).

### 13. Two wordings and one decision for the owner

- LEASE-5 and SECURITY.md say held input is let go on "a crash or the process ending". The code covers an uncaught exception and a clean exit. A killed process or a native crash releases nothing, and nothing can. Say "an uncaught error or a normal exit".
- Section 04 of the owner's prompt says a foreground task must ask for the lease and wait while they type, move the mouse or have a full-screen app in front. The builder kept today's rule for the person's own request (no wait; typing is a takeover; a full-screen app never holds back a command they asked for) and wired the wait for 7A only. That is defensible and LEASE-3 states it, but it is a departure from the prompt's words and is not in [QUESTIONS.md](QUESTIONS.md). Add it there with this default.
- The batch holds the lease while an approval question is open (`guard.before()` → `approve`, and `approve()` in the command line). With one holder at a time that is harmless now. In 7A it means a queued task and the bar's hand-back are refused for as long as a question waits, and the plan's S6 wants the lease released while a Tier 3 prompt may be up. Decide then whether a question releases and re-acquires.

## What was checked and found sound

- **Routes to the driver.** `grep` for the raw driver, `koffi`, `SendInput`, `SetForegroundWindow`, `InvokePattern`, `xdotool`, `sendInputEvent` and clipboard writes across `app/`. main.js: every `driver.move/click/scroll/press/type/paste` in `execute()` is `input.…`; `typeWindowsText` and `Pointer` get the batch's driver; `press` and `showWindow` inside `app/native.js` call the raw driver only after the bound `press` asserted, and synchronously. Workflows replay and numbered controls call `runBatch()` (`app/main.js:3674`); quick commands and model steps call `act()`. The helper in `app/controls/windows.js` has one acting kind, `press`, reached only from `guard.before()`.
- **Release paths.** Finish, throw, takeover (`runBatch()` `finally`), Stop and a new request (`cancel()`), the emergency stop (first statement), `cleanup()`, `will-quit`, `uncaughtExceptionMonitor`, `exit`. `end()` ignores an old token, so a cancelled batch's late `release()` cannot end the next holder; `revoke()` and `releaseHeld()` swallow driver errors one by one; `tryAcquire` is inside the `try`, so a refusal leaves `executing` cleared and nothing held. Key-ups are sent once: the lease's own list first, then the driver's, which by then has forgotten the same keys.
- **Partial click.** `app/native.js:297-304`: with events `move, down, up[, down, up]`, an even count taken of two or more ends on a press; the release event's flag offset (20) and value (`flag * 2`) match `MOUSEINPUT`.
- **Registry.** Names resolve through a `Map` after a `typeof` test; `__proto__`, symbol and non-enumerable keys, arrays, class instances and objects with an inherited `effect` are refused (probes); tier and lane in the result are the tool's own; views, schemas, specs, enums and the list are frozen; there is no `register` after load; `compile()` calls `registered()` on all three of its return paths, and `labelTools["constructor"]` falls to "unknown tool". `bind()` fills only a text field whose placeholder was checked and bounds the value itself.

## Not checked

Real Windows input (laptop rows 19 and 20 are still open and are the only proof of held-Shift release and real takeover); macOS and Linux drivers beyond reading them; the smoke test; T2.
