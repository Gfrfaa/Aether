# Review · final pass 2 (what final review 1 skipped)

Reviewer: Claude/Fable, 2026-12-20. Review only: no app code was changed. Head read: `ea3a59d` on `claude/clever-bell-vd6zqr`. Windows 11 only. Step 2 of `docs/prompts/15-prove-then-finish.md`: the parts `REVIEW-final-1.md` lists under "Not reviewed". Read against AGENTS.md (Desktop control, Consent, Isolation, Data), SECURITY.md and DECISIONS.md D3. One round, time-boxed.

**Verdict.** Nothing critical. One high: SkyFall's own clicks are kept off the bar but not off the Settings window, so one click from a model's batch can turn every review off. It is from reading; it was not probed on Windows. The Claude Code provider holds up: the argument list, the child environment and the init guard are as DECISIONS.md D3 says.

Counts: 0 critical, 1 high, 3 medium, 7 low.

**Fixes (2026-12-20, autonomous mode build):** high 1 fixed in parts (a) and (b): no click, scroll or move lands inside a visible Aether window other than the parked bar, and a consent-lowering setting is refused while a request or batch runs or autonomous mode is on. Part (c), content protection for Settings, and the confirmation before saving Never are not done. Mediums and lows stay open.

## How far this review went

Read closely: `app/intelligence/claude-code.js` (`childEnvironment`, `findClaude`, `claudeArgs`, `checkDevice`, role schemas, `guardInit`, `runRound`, `sweepStale`, `request`, `login`, `close`), `app/intelligence/claude-prompt.js`, `app/intelligence/claude-client.js`, `app/roles.js`, `app/notify.js`, `app/stored-data.js`, `app/suggest-wiring.js`, `app/setup-items.js`, `app/settings-host.js`, `app/settings-preload.js`, `app/settings-page.js`, `app/settings-page-end.js`, `app/device/screen.js`, `app/visibility.js`, `app/ui.js` (`h`, `icon`), `app/i18n.js` (`translate`, `translateDocument`, `tr` only), and in `app/main.js`: `handle()`, `ours`, `onlySettings`, `change()`, `openLink`, `getKey`, `setupItems`, `connect`, the Claude handlers, the `store` handler, `taskAction()`, `carryOn()`, `held()`, `deviceButton()`, the suggestion wiring.

Read in part: `app/bar.js` (the state channel, `inline()`, `reply()`, `showReply()`, the task sheet's and device sheet's buttons, `finish()`, the `ui` message switch; not the voice, capture, recording or layout code), `app/preload.js` (shapes and lists), `app/settings.js` (every `sky.invoke` and `sky.store` call, the Ask page, the Stored data calls; not each page's drawing), `app/suggest.js` (kinds, `candidates()`, `answer()`'s origin and seen checks; not the timers and rests), `app/checkpoint.js` (`capture`, `restore`, `prints`, `report`; not the second half of `createCheckpoints`), `app/task.js` (`Tasks.resume`, `restore`, `view`; not fingerprints or the step state machine), `app/device/words.js` (the first 120 lines; it is pure pattern matching), `app/controls/guard.js` (`recheck` only), `app/controls/windows.js` (the `self` checks only).

Checked by running, at `ea3a59d` on Linux with Node 22.23.5 (not the Node 24 the project asks for): `node --test` on `claude-request`, `claude-code`, `claude-roles`, `claude-client`, `claude-detect`, `stored-data`, `suggest`, `suggest-wiring`, `settings-host`, `setup-items`, `device-screen`, `checkpoint`, `preload`, `roles`, `notify`: 274 pass, 0 fail. `npm run check`, the smoke test, Claude Code and Windows were not run. No probe was written; every finding is from reading.

## What holds

- **Claude Code arguments** (`claude-code.js:433-469`). One builder: `-p`, stream-json output, `--safe-mode`, `--strict-mcp-config`, `--disable-slash-commands`, `--no-session-persistence`, `--max-turns` 1 to 5 (default 2), `--json-schema`, `--system-prompt`, `--disallowedTools mcp__*`, `--tools ""`. No `--bare`, no permission-skipping flag, no `--mcp-config`, `--add-dir`, `--resume` or `--settings`. The request and the screenshot go on stdin, never in the arguments. `shell: false`, a fresh temp folder as the working folder, removed afterwards.
- **Child environment** (`claude-code.js:30-115`). Every `ANTHROPIC_*`, `CLAUDE_CODE_USE_*`, `CLAUDE_CODE_OAUTH_*`, `*_API_KEY`, `NODE_OPTIONS`, `BUN_OPTIONS` and credential-shaped name is dropped for requests, `auth status` and `auth login` alike. `test/claude-code.test.js` and `test/claude-request.test.js` pin it.
- **Init guard and result** (`claude-code.js:825-850, 1150-1205`). A result is used only after an init event; a named key source other than the subscription, any tool but `StructuredOutput`, or an unknown permission mode stops the run; only `structured_output` is read, never the plain `result` text. stderr is kept in memory to classify a failure and is never shown or logged. `claude auth login` runs with `stdio: "ignore"`.
- **Roles** (`roles.js:84-110`, `claude-code.js:380-410`). The planner's reply must have exactly `outline`, the checker's exactly `verdict` and `why`; a step list, tier, lane or approval is refused whole, in the schema, in `checkRole` and again in `Roles.ask`. No role starts a role. The checker's sentence is appended to the reply as words and changes no verdict.
- **Checkpoint resume** (`main.js:5010-5052`, `task.js:1125-1134`). Only the bar's Carry on, the task list's Resume or a suggestion's Carry on reaches `carryOn()`; nothing runs at start-up. After a restart the row holds no words, so the person must type them, and the checkpoint's locks apply.
- **Suggestions.** Rules read the local store only. "Do it" carries on a paused task through the same path as Resume, or only says what to type. No suggestion opens an address or sends input.
- **Set up page.** `setupItems` takes an id into a frozen list; nothing builds an address. Download is only the pinned model.
- **Rendering.** `bar.js`, `settings*.js`, `device/screen.js` and the sheets build every node with `h()` and text nodes. The one `innerHTML` (`ui.js:8`) takes only the constant icon table. `translate()` fills gaps once, as text. No `href` is ever set; both pages have a `default-src 'self'` policy.
- **Settings window.** Sandboxed, isolated, top frame only, navigation and new windows denied, its own list of calls checked in the preload and in main. `store` answers only that window.
- **Logs.** None of the files read writes to the console or a file.

## High

### 1. A model's click can land on the Settings window and turn every review off

`app/visibility.js:12-27` (`park`), `app/main.js:4127, 4158` (only the bar is parked), `app/main.js:1904, 2788, 3718` (`ownFocused()`), `app/controls/guard.js:536-553` (`recheck`), `app/main.js:1743-1762` and `1905` (`set` → `change()`), `app/settings.js:871-896` (the Ask page), `app/options.js:72, 87-90`.

Before a click, `visibility.park(point)` hides the bar when the point is inside it. Nothing does the same for the Settings window, which since 2D is a separate, ordinary window. Input waits only while that window _has the keyboard_ (`ownFocused()`). When it is open but the person has clicked back into their app, it is on screen, it is in every screenshot the model gets (no content protection) and a click at a point inside it is sent. `recheck()` doesn't refuse it: the Windows helper leaves SkyFall's own process out of what it names (`windows.js:139, 393`), so the step has no `target` and only the picture is compared.

Scenario: the person opens Settings, Ask before, looks, then clicks into the browser and asks for something. Settings stays visible beside the browser. A page tells the model to click a point, or the model simply mis-clicks. The click lands on "Never". `set("reviewMode", "never")` is accepted from the Settings window with no confirmation and no check that a task is running, and is saved. The window now has the keyboard, so the batch pauses ("You took over"), but from the next request on nothing is asked. The same one click can tick a Tier 2 "don't ask" box (`deviceAllow`), take an app off the excluded list or disconnect Claude, whichever page is showing. Only one click lands per batch, because the window takes the keyboard. AGENTS.md: "No timer, model response or synthetic event can approve an action"; "Preserve approval defaults".

SECURITY.md says of this window only "While it has the keyboard, SkyFall sends no input", which is true and is the gap.

Fix: (a) refuse, before input, any click, move or scroll whose point is inside a visible SkyFall window that isn't parked (Settings, the review panel, setup); this is also the second line final review 1 asked for under its finding 1 and that was not added; (b) in `change()`, refuse `reviewMode: "never"`, an addition to `deviceAllow` and a removal from the exclusions while `busy || executing !== undefined`, and ask in the approval window before saving "Never"; (c) turn content protection on for the Settings window so it isn't in the model's picture. Tests: a main-harness test with a fake Settings window's bounds and a click step inside them, asserting zero input calls; a `change()` test for the refusal while executing. Add a LAPTOP.md row.

## Medium

### 2. `openLink` opens any https address, and the bar makes every address in a reply a link

`app/bar.js:334-352` (`inline`), `app/main.js:2012-2017` (`openLink`), `app/preload.js:256`, `app/settings-preload.js:19`, `app/settings.js:168, 433`.

`inline()` turns every `https://…` run in a reply into a link whose click calls `openLink` with that text. A reply is the model's words, written after it read the screen, a page or the checker's look at a screenshot (`claude-client.js` `checkerNote`), so a page can get an address of its choosing shown as a link inside SkyFall's own bar. `openLink` checks only `https:` and no user name. The text shown is the raw string, so a look-alike host in another script is shown as written and opened as its `xn--` form, and a long `https://accounts.google.com.example.net/…` reads as trusted. Nothing shows the host apart or asks. The Settings window has the same open-any-address call, though it only ever needs one fixed page (Claude Code's install page).

No test covers `openLink` itself (`grep openLink test/` finds only a static check in `setup-items.test.js`), so the https and user-name refusals are unproven.

Fix: take `openLink` out of the Settings preload and `settings-host.js` `calls` and open the install page by id (`getKey`-style, or a `setupItems` link). For replies, either stop linking, or show the host in plain ASCII beside the link and open only after the person confirms it in the bar; refuse a host that isn't ASCII after `URL.parse`. Add tests for `http:`, `file:`, `ms-settings:`, user-name and non-ASCII hosts.

### 3. SECURITY.md credits `isTrusted` with more than it does

`app/bar.js:451-456, 530-533, 811-815`; SECURITY.md lines 135, 147, 155 ("the bar sends them only on a real click or key (`isTrusted`)", "the bar ignores a click whose `isTrusted` is not true").

`event.isTrusted` is true for input SkyFall itself injects through Windows, and for any other program's. It only stops a script inside the bar's page, which the content policy already rules out. What actually keeps a batch's click off Run, Carry on, Schedule and "Do it" is `visibility.park()`. That is tested only as a unit (`test/onboarding.test.js:203-226`); no test shows `execute()` parking the bar before a click inside it while the task list is open, and the task list's ordinary buttons (Resume, Schedule, Save in the editor, Delete) don't check `isTrusted` at all. So the document's stated reason is the weak one and the strong one is unproven end to end.

Fix: say in SECURITY.md that `isTrusted` is defence against page script only and that parking (and finding 1's refusal) is the control; add a main-harness test: task list open with Run showing, a click step at that point, assert the bar is hidden before input or the step is refused.

### 4. A device change from heard words counts as the person's own

`app/intelligence/claude-client.js:292` (`tainted: !blind || history.length > 0 || !!hints`), `app/main.js:4404-4409`, `app/device/changes.js:149-153`.

On the first round without a screenshot, a `device` change Claude proposes is passed as not tainted whether the request was typed or came from the microphone. Final review 1 noted that heard words never reach `run()`'s device matching; through Claude they do reach a Tier 1 change. A video or a voice in the room saying "SkyFall, turn the volume to 100" or "turn off Wi-Fi" is then treated as the person's own typed words. It is Tier 1 only (`changes.run()` refuses the rest) and can be undone, which is why this is medium. The wiring in `main.js:4404-4409` passes the client's flag straight to `changeDevice()` and doesn't look at `spokenRequest`, and `needsQuestion()` (`app/device/changes.js:149-153`) asks only when `tainted !== false`, so no question is asked.

Fix: pass `tainted: true` (or a separate `heard: true`) when the round began from audio, and let Q8's "ask first" apply. Test in `claude-client.test.js`.

## Low

5. **The init guard passes when a field is missing** (`claude-code.js:825-850`). An init event with no `apiKeySource`, `tools` or `permissionMode` is accepted. The comment says so and waits for the laptop probe. Once LAPTOP.md confirms the fields exist, require them; until then the report's table should mark "subscription only" as resting on `auth status` alone.
6. **The child environment is a block list** (`claude-code.js:30-115`). A new Claude Code variable that isn't named `ANTHROPIC_*`, `CLAUDE_CODE_USE_*` or key-shaped passes through. `keepNames` is already most of an allow list; passing only those, `LC_*`, `XDG_*` and the Windows basics would close the class. `CLAUDE_CONFIG_DIR`, the proxies and `NODE_EXTRA_CA_CERTS` are kept on purpose (D3).
7. **`findClaude` accepts a network folder on PATH** (`claude-code.js:139-141`, pinned by `test/claude-code.test.js:667`). `\\server\share\claude.exe` would be run with the person's sign-in. Refuse UNC folders; prefer `%USERPROFILE%\.local\bin` before PATH.
8. **Export's "not in SkyFall's own folder" check is case-sensitive** (`stored-data.js`, `exportTo`). On Windows `c:\users\…` and `C:\Users\…` are the same folder. Compare lower-cased on win32. The person picks the file, so the risk is small.
9. **`handle()` doesn't tell the bar from setup** (`main.js:1871, 1896-1901`). The bar's page may call setup's `connector`, `onDevice`, `account`, `getKey` and `setup` in main; only its preload stops it. AGENTS.md asks for narrow, direction-specific channels. Give setup-only calls their own sender check.
10. **`set` and `connect` are accepted while a task runs.** `change()` doesn't look at `busy` or `executing`. Beyond finding 1, changing saved instructions or the provider mid-task calls `stop()`, which is safe, but `reviewMode`, `shareControls` and `deviceAllow` change under a running batch.
11. **A checker or planner reply is cached by content for the life of the client** (`roles.js`, `claude-client.js` `roleCache`). The checker's key includes the screenshot, so a stale "yes" needs an identical picture; fine, but nothing clears the cache on Stop or disconnect. Clear it in `close()`.

## Not covered

- `app/bar.js`: voice and microphone handover, `media()` and capture, recording, layout and resize, the procedure editor's rows, the notice and offer sheets.
- `app/settings.js`: the drawing of each page beyond the calls it makes; the shortcut recorder; the models page; the hints and instructions editors.
- `app/suggest.js` timers, rests and daily limits; `app/device/words.js` beyond its first 120 lines (no pattern was tested for over-matching); `app/task.js` fingerprints and the step state machine; the second half of `app/checkpoint.js` (`createCheckpoints` write, pick, latest).
- `app/intelligence/claude-code.js`: `parseAuth`/`readAuth`, `roundText`/`stdinMessage`, `checkStep`/`checkReply` field by field, `retryError`/`finalError`, `status()` and `requireReady()`.
- `app/i18n.js` translation tables (only the functions were read), `app/bar.css`, `app/settings.html` beyond its policy, `app/setup.js` and the setup window.
- `judge` as wired in `main.js`, and `changeDevice()` beyond the three lines finding 4 cites.
- PRODUCT.md rule by rule; DESIGN.md conformance of any screen.
- Anything on Windows: every finding is from reading on Linux. `npm run check`, the smoke test and a real Claude Code run were not done, and no CI result is claimed for `ea3a59d`.
