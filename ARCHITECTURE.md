# SkyFall architecture

SkyFall is a personal AI desktop assistant for Windows 11. It is a fork of [Opensky 0.9.2](https://github.com/saadkamal/opensky) (MIT, commit `4c1b65e`). This file describes the system **as it exists today**, the code we inherited, and then the target architecture we propose. Proposed parts are marked **Proposed**. Everything else was read in the code during the Phase 0 audit (see [AUDIT.md](AUDIT.md)).

## 1. What exists today

### Process layout

| Process                                                       | Code                                                                                                 | Role                                                                         |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Electron main (Node 24, CommonJS)                             | `app/main.js` and about 48 internal modules                                                          | State, IPC, model clients, desktop input, safety checks, updates             |
| Bar renderer (sandboxed)                                      | `app/bar.html`, `bar.js`, `settings.js`, `wave.js`                                                   | The floating bar, in-bar settings, microphone capture, screen-capture stream |
| Setup renderer                                                | `app/setup.html`, `setup.js`                                                                         | First-run walkthrough                                                        |
| Approval window (sandboxed, non-focusable, content-protected) | `app/controls/review.js`, `review-preload.js`                                                        | Shows each risky action and collects Allow or Deny                           |
| Overlay window (click-through, excluded from capture)         | `app/overlay.js`, `pointer.js`                                                                       | SkyFall's own pointer and labels                                             |
| Worker threads                                                | `label-worker.js` (tesseract-wasm OCR), `controls/worker.js` (macOS AX)                              | Off-main-thread work                                                         |
| PowerShell helpers (Windows)                                  | `controls/windows.js` (C# compiled with `Add-Type`)                                                  | UI Automation snapshot, invoke and focus queries                             |
| PowerShell device helper (Windows)                            | `controls/device.js` (a constant script, no `Add-Type`), started through `windows.js` `openHelper()` | Read-only device facts on demand                                             |
| PowerShell device change helper (Windows)                     | `controls/device-change.js` (a constant script with one constant `Add-Type` block), the same way     | Tier 1 changes on demand: volume, mutes, brightness, lock                    |
| Local servers (optional, loopback)                            | whisper.cpp, llama.cpp (Qwen3-VL-2B)                                                                 | On-device speech and vision                                                  |
| Codex CLI `app-server` (optional)                             | `app/codex.js`                                                                                       | ChatGPT sign-in path                                                         |

All windows use `sandbox: true` and `contextIsolation: true`, deny `window.open` and block navigation. Each preload exposes only an allow-list of channel names.

### Voice or text to action

```mermaid
flowchart LR
  A[Mic: getUserMedia<br/>AudioWorklet 20 ms PCM16] -->|IPC audio| B[main: voice/Speech VAD]
  T[Typed text] -->|IPC command| R[main: run]
  B -->|local Whisper or provider STT| R
  R -->|1. local fast paths| L[numbers / built-in commands /<br/>saved workflows / point at]
  R -->|2. otherwise| C[connect: provider client.ask]
  C -->|frame callback| F[renderer grabs primary display<br/>JPEG ≤1440px q0.78]
  F --> C
  C -->|desktop tool call: 1-8 steps| V[validate in commands.js]
  V --> X[execute: takeover check → bind target →<br/>guard.before review/approval → input → guard.after]
  X -->|tool result text| C
  C -->|text deltas / done| U[bar UI]
```

- **One tool.** The model gets one function tool, `desktop` (`app/commands.js:263`). It takes 1 to 8 steps from 14 actions (click, type, key, scroll, open, wait and others). Coordinates are on a 0–1000 grid, and each step has an `effect` label (`none|pay|delete|send|move|run|agree`). There is no shell tool.
- **Loop.** A request can take at most 20 model rounds. A new screenshot is taken each round.
- **Reply.** The reply is text only. The app does not speak.
- **Cancellation.** A global `epoch` counter is checked after every await, together with AbortControllers. Escape, the Stop button, the tray, the jump list and taking over the mouse or keyboard all cancel.

### Model clients

Every client follows the same unwritten contract, which `main.js:1765-1870` puts together: `new Client(key, callbacks)` with `ask`, `audio`, `interrupt`, `close` and `fail`. The callbacks are `frame`, `observe`, `act`, `done`, `status`, `error` and a few others.

| Provider id                                                             | Module                               | Protocol                                  |
| ----------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------- |
| `chatgpt`                                                               | `codex.js`                           | Codex CLI app-server, JSON-RPC over stdio |
| `api`                                                                   | `realtime.js`                        | OpenAI Realtime WebSocket                 |
| `openai`                                                                | `openai.js`                          | OpenAI Responses SSE                      |
| `google`, `vercel`, `openrouter`, `deepseek`, `trustedrouter`, `custom` | `chat-completions.js` and subclasses | Chat Completions SSE                      |
| `gemini`, `routerlive`                                                  | `gemini.js`, `gemini-wire.js`        | Gemini Live WebSocket                     |
| `here`, `ollama`, `studio`                                              | `local-vision.js`, `on-device.js`    | llama.cpp / Ollama with a JSON schema     |

In Opensky 0.9.2, Claude was reachable only through gateways, as `anthropic/claude-haiku-5.5` via OpenRouter, Vercel or TrustedRouter. Phase 1 adds the `claude` provider id: `app/intelligence/claude-client.js` over the signed-in Claude Code CLI (section 1b, [DECISIONS.md](DECISIONS.md) D3). There is still no client that calls the Anthropic API itself.

### Perception

- **Capture.** `getDisplayMedia` captures the **primary display only**. Frames are sampled on demand and dedupe happens only in the Codex and Gemini clients.
- **Structure.** On Windows, UI Automation lists up to 48 clickable controls in the foreground window (`controls/map.js`). These are sent only when "share button names" is on, and they are labelled as untrusted. Text fields are excluded from that map. Phase 1 adds one read of a field's value, for the verifier only (section 1b).
- **OCR.** OCR is used only to place a "point at X" label. It never drives input.
- **Verification.** A change on screen is detected by pixel diffs of JPEG patches (`controls/review.js:50-79`, `guard.after`).

### Safety model

1. **Cost.** `controls/cost.js` decides locally how much a step could cost, from button names, the app in front and the key. The model's `effect` field can add a question but never remove one.
2. **Review mode.** `all`, `matters` (the default) or `never`. Numbered picks and workflow steps always ask.
3. **Approval window.** Allow works only after the text has scrolled to the end and at least 400 ms have passed. The window times out to "no" after 24 s. Voice approval is recognised locally and is refused for pay, delete and run.
4. **Revalidation after approval.** The same app, window, field and target patch must still be there. The UIA control is re-matched. A repeat of an action that had no visible effect is blocked. Clicks and typing are never retried.
5. **Secrets.** Keys are stored with Electron `safeStorage` (DPAPI on Windows) and stripped from the environments of child processes.

### Tool registry

`app/tools/registry.js` (pure) is the one list of what SkyFall can perform. A tool is `{ name, schema, tier, lane, verify, undo, noAllow }`: typed inputs only (string with a length or enum, number or integer with a range, boolean), a tier (`read`, `1`, `2`, `3`, `never`), a lane (`background` or `input`), a named verifier, and an undo or the reason there is none. Tools are listed once in `app/tools/builtin.js`, sorted by name; the registry is built once and frozen. `check(name, args)` is the only way a call becomes runnable: an unknown tool, an unknown key (including `__proto__`), a wrong type, a value out of range or a missing key is refused before any action, and the result carries the tool's own tier and lane, never one from the input. Registered today: the 14 `desktop` actions (their existing `validate()`, guard, cost and review rules unchanged) the three label steps saved workflows use, and the six read-only `device.*` facts. `app/workflows.js` `compile()` refuses any step that is not a registered tool. Every other batch, from a model, a quick command, a numbered control or a workflow's resolved step, goes through `app/tools/steps.js` `checkSteps()` in `act()` and `execute()`, and the command line's runner uses the same: `validate()`'s rules first, then `check("desktop.<action>")`, and the first refusal refuses the batch before any input. Claude's reply parser also refuses a key that is no step key; a step key the action doesn't use (a position on a typing step) is dropped there after its type and range are checked.

### Device facts

`app/controls/device.js` (DM1, Q6) is a second long-lived instance of the Windows helper style: a constant PowerShell script that reads CIM/WMI classes and .NET's process list, one JSON line per request, an allow-list of six kinds (`cpu`, `memory`, `gpu`, `disks`, `battery`, `uptime`) checked by `requestLine()` and by the script's `Test-Request`. `createDevice()` returns `read(kind, { signal })` and `close()`: one question at a time in a short queue, the answer shape-checked by `factsData()` (null for anything odd), a 10 s timeout that ends a stuck helper, an exit after 60 s idle, nothing started before the first question. `app/device/facts.js` (pure) turns facts into plain words (`say()`) and keeps the safe few for an AI (`forClaude()`, unused yet). The six `device.*` tools in `app/tools/builtin.js` are tier `read`, lane `background`, with an empty schema. `app/commands.js` `deviceQuestion()` recognises whole English, Hindi and Hinglish phrases; `run()` in `app/main.js` checks it before the AI-setup check, calls `deviceAnswer()` (registry `check()`, `deviceHelper.read()`, `say()`) and finishes with the reply: no AI request, capture, input or lease. The helper is owned as `device-helper` and closed by the emergency stop. Merging it into the UI Automation process is a matter of adding the six kinds to that script's allow-list.

### Device changes (Tier 1)

`app/controls/device-change.js` (DM2) is a third helper of the same kind, sharing `createClient()` from `controls/device.js` (protocol: constant script, reply field, `line()`, `data()`), so the read-only helper keeps its own constant script and stays read-only. Kinds: `sound` and `screen` read; `volume`, `brightness` (0 to 100), `mute`, `micmute` (boolean) and `lock` change, each read before and read back inside the helper, and refused when SkyFall's token is elevated. `app/device/changes.js` holds the person's phrases (`deviceChange()`), the Q8 policy (`needsQuestion()`), the approval preview words and `createChanges({ helper, openSettings, journal, tr })`, whose `run(call, { source, tainted, approved, signal })` takes only registry calls of tier `1` it knows and whose `undo()` puts back the last change only while Windows still reports the value set. `app/device/pages.js` is the fixed `ms-settings:` table. The tools (`sound.set_volume`, `sound.set_mute`, `sound.set_mic_mute`, `display.set_brightness`, `session.lock`, `settings.open`, `changes.undo`) are in `app/tools/builtin.js`; `session.lock` is lane `input` so it never runs beside another task. In `app/main.js`, `run()` asks `deviceQuestion() || deviceChange()`, and `deviceAnswer()` hands a change to `deviceChanges.run()` as the person's own; the journal goes to the same store instance as checkpoints (`stored()`). Owned as `device-changer`, closed by the emergency stop. An AI's device steps are not yet routed to `run()`: when they are, they pass `source: "model"` and the task's taint, and a returned `ask` opens the approval window.

### Locator

`app/locate.js` (LV1, D16) finds a target a plan describes by meaning (`{ name, role?, near? }`, checked by `describe()`) and checks it again just before input. It never decides, never adds, changes or orders a step, never presses and never types. `createLocator({ routes, look, frontApp, keepOut, confidence })` returns `locate(target, { signal, report })`, `recheck(result, { signal })` and `remember(result)`. Routes run in order, each optional: `uia` (route 1, `uiaRoute`) matches role and name in the helper's wide map (`windowsLook()`, which uses `controls/map.js` `controlMap(..., { wide: true })`); `cache` (route 2, `cacheRoute` over `createTargetCache()`) uses a control found before only when the same UI Automation id is in the same window now with the same role, nearly the same box and a label that still holds the plan's words, and `matches` confirms it. `ocr` and `model` are reserved for LV3. `keepOut("capture")` runs before every route and `keepOut("input")` in `recheck()`. A result is frozen `{ point, confidence, route }` (a point in the 0 to 1000 grid) and nothing else; the locator keeps what it stands for in a `WeakMap`, so only a result it issued can be rechecked, once. A route's answer with any other field is refused whole; two controls that fit stop the ladder; an answer below `targetConfidence` (0.5 to 1, default 0.9, in `app/options.js`) is not a result. Misses are fixed codes (`missCodes`). The cache is memory only: HMAC keys (per-process key) over app, window token and the plan's words, values the helper's opaque control id, role, box and time; 64 entries, 10 minutes. `app/verify.js` answers `expect.target` from a `controls()` fact with the same `match()`: one control that fits is `verified`, otherwise the fallback, never `failed`. LV2 wires it into `main.js` `execute()` for Claude's plans: `makeLocator()` (Windows only, `windowsLocator()` over the helper with `guard.bounds()` as the grid, one in-memory `createTargetCache()` per run) is made per batch that has a target; a click with `target` gets `{ x, y }` from `locate()`, `recheck()` runs before the step counts as sent (through the guard's `confirm` option for its own native press), `remember()` only after the step verified, and `controls()` answers `expect.target` through `checkStep()` after `keepOut("capture")`. A miss ends the batch (`batch.surprise`), reported to Claude in fixed words by `batchReport()` once per task, or stops with a `Paused ·` message. 8D will use it for saved procedures. Route 1 can't yet confirm text fields, lists or scrolling areas (the helper's `matches` takes buttons and their like only), so those are found but never pass a recheck.

### Input lease

`app/lease.js` (pure, Phase 7B) owns the mouse and keyboard. `createLease({ driver, activity })` returns `view` (the driver with every input method replaced by one that throws), `tryAcquire()` and `acquire({ lane, wait, signal, onWait })`, which grant a driver bound to a fresh token, and `revoke()`. One holder at a time; a second requester, or one while another waits, is refused (`held`); a lane other than `input` is refused (`waiting`). With `wait`, the grant comes only after `activity()` (typing, a held button, a moving pointer, a full-screen app) has been quiet for 400 ms, and gives up after 30 s (`busy`). Ending a holder or revoking releases every key it pressed, then the driver's `releaseHeld()` and `unpin()`. In `app/main.js`, `runBatch()` takes the lease for its batch and releases it in its `finally`; `execute()` sends with the batch's own driver (`input`), and `Pointer` is built per batch from it; `cancel()` (every epoch change), `emergencyStop()` (first statement), `cleanup()`, `will-quit`, `uncaughtExceptionMonitor` and `exit` revoke it. Giving the keyboard back from the bar (`letGo`) takes a brief lease. The person's own request keeps today's takeover rule; a task that began from the queue (7A) asks with `wait` (`queuedEpoch` in `runBatch()`).

### Schedules

`app/schedule.js` (pure, Phase 7D) answers when a schedule runs next (`nextRun`, local wall-clock time across daylight saving; `latestDue` for the one run that counts after days off), what may run with nobody there (`classify`, Q9 b), the approval hash (`approvalOf`: procedure, version, parameters, tools with tier, lane and `noAllow`, named Tier 2 tools), what to do when a time or event comes (`decide`: `none`, `run`, `wait`, `missed`), the battery and quiet-hours gates and the typed words (`parse`). `app/scheduler.js` `createScheduler({ store, registry, resolve, power, run, notify })` keeps the one pending proposal (60 s), stores approved schedules in the store's `schedules` collection, holds one timer to the next due time (at most 6 h), handles the `wake`, `charger` and `sign-in` events (at most every 30 min each) and Run now. `main.js` gives it the shared store (`stored()`), `schedulePlan()` (a device check, or `workflows.js` `savedPlan()`), `schedulePower()` (Electron `powerMonitor`, then the device helper's battery level only on battery), `scheduledCheck()` (a background task in the `Tasks` queue answered by `deviceAnswer()`) and `toast()` (`app/notify.js` over Electron `Notification`). The bar's task sheet shows the proposal and the schedules on the existing `ui` `tasks` message; its buttons use the existing `task` channel.

`app/roles.js` (pure, Phase 7C) asks Claude's roles inside the request already running for a task; there is no second engine. `Roles({ provider, charge, onRole, cache })` sends one request at a time (a second while one runs is `nested`, so no role starts a role and roles never take a second `queueClaude` slot), counts a request budget (24) and a budget of time spent waiting for Claude (15 min), spends one task round (`charge`) per planner or checker request, answers the same planner or checker content from a hash-keyed cache in memory, and checks their replies with `checkRoleReply()` (planner: `{ outline }`, up to 6 strings; checker: `{ verdict: yes|no|unclear, why }`; any other key refuses the reply). The doer is `ClaudeCode.request()` as before and is never cached. `ClaudeCode.request(input, { role })` uses `claudeArgs({ role })`, which swaps only the `--json-schema` (`roleSchemas`) and `--system-prompt` (`rolePrompt()` in `claude-prompt.js`) and keeps every other pinned flag; the planner is always text-only and gets the request and preferences only. `ClaudeClient.ask()` asks the planner when `needsPlanner()` (three or more parts, or 200 characters) and passes its outline to every doer round under the untrusted `outline` key; when the doer answers with no steps after batches SkyFall couldn't confirm, and the screen can be shown, `checkerNote()` takes a fresh frame and appends the checker's opinion to the answer; `finish()` in `main.js` still decides Done from `Task#evidence()` only. `main.js` `roleWorking()` sets `Task#working(role)`, which `Tasks.view()` sends to the task sheet as `role`.

### Storage

| File                                            | Contents                                                                               |
| ----------------------------------------------- | -------------------------------------------------------------------------------------- |
| `userData/preferences.json` (mode 0600)         | Settings, encrypted keys, free-text instructions (≤3000 characters)                    |
| `userData/workflows.json` (atomic write)        | Saved macros of up to 8 steps                                                          |
| `userData/store.json` (mode 0600, atomic write) | The local store (P5): tasks, schedules, procedures, device journal, suggestion history |

`app/store.js` is the local store (P5, D14). `createStore({ dir })` returns one object over one file, `store.json`, with five named collections (`tasks`, `schedules`, `procedures`, `journal`, `suggestions`). Each has a schema of allowed fields; `add` and `update` refuse a record with any other key, a forbidden name, or an unsafe value, and the store alone sets `id` and `createdAt`. Caps: tasks 500, schedules 100, procedures 200, journal 5,000, suggestions 1,000. History collections drop their oldest records at the cap and keep a count of how many; schedules and procedures refuse a new record when full. Writes use `app/atomic-file.js` on a copy, so a failed write changes nothing. The file is read on first use. Since P4b that use is at start-up, when `app/checkpoint.js` `recover()` turns checkpoints left `running` into `paused`; it starts no task. A file that is not JSON, is over 8 MiB, is from a newer version, fails a migration or holds any record that breaks its schema is renamed `store.json.corrupt-<time>` (the newest three are kept) and the store starts empty. A file from an older version is migrated one step at a time (`migrations[n]` turns version n into n+1) and saved. `remove`, `clear`, `clearAll` and `exportJson` are the functions the Stored data list (P5-screen) will call. Only main-process code may require the module; it has no IPC channel, network call or child process, and a test checks that no preload or page requires it.

`app/checkpoint.js` (P4b) keeps checkpoints in the store's `tasks` collection. `Tasks({ moved })` hears every move, step start and verdict; `createCheckpoints().moved()` writes the task's record (status `running`, the running step written ahead as `interrupted`), `paused` on a pause or Stop, and turns it into a history entry (`done`, `failed` or `stopped`, codes only) when the task completes, fails, is replaced by a new request or can no longer be carried on (`forget()`). Only tasks with a model's steps are kept. A record holds tool names, outcome codes (`verified`, `failed`, `unverified`, `changed`, `interrupted`, with fixed expected and observed codes), why it paused, the next step's index, rounds and replans used, the app in front as a bare file name, and times. `restore()` refuses one older than `checkpointHours` (default 24) or whose parts don't agree; `latest()` removes a stale one and marks an inconsistent one `refused`. Carry on (main.js `next` handler) creates a task with `resumedFrom`: the coarse D5 lock (any uncertain input step locks all input, any uncertain open locks opens, since fingerprints use a per-process key), the rounds used, the app and, within one run, the parent's step prints. The resumed task refuses any change before `look()` (called when a screenshot is taken for its round), refuses input to another app (the checkpoint is dropped), is held to the record for every provider (`strict` in `execute()`), passes `requireReview` for every reviewable step, and refuses opens and unreviewable keys. Its first request carries `report()`, SkyFall's own fixed words about each earlier step.

`app/task.js` `Tasks` is also the task queue (Phase 7A); there is no second engine. Each `Task` gains `lane` (`foreground` or `background`), `priority` (0 to 9), `scheduled`, `parent` and `needs` (pointer, keyboard, window; none for background). `create()` is still the person's own request, the fast path: it becomes `current` at once and replaces a waiting task. `enqueue()` adds a task in priority order; `startable()` offers the first due foreground task when no foreground task is live (paused doesn't count) and due background tasks up to `queueBackground`; `begin()` starts one. `useTool(task, registry.check(...))` refuses a background task an input-lane tool and moves it to PAUSED, "Waiting for you", without touching the lease. `claude(task)` takes one of `queueClaude` slots and returns its release; an ended task gives its slots back. `pause`, `resume` (a paused task returns `carry`: main runs Carry on), `stop`, `move`, `cancelAll` (the emergency stop; `halted` until `reopen()`), `restore` (paused store records after a restart, as PAUSED placeholders that can't run) and `view` (the task sheet's groups) complete it. In `app/main.js`, `run()` sends a request that arrives while a foreground task works (typed, not a live voice conversation or a numbered choice) to `alongside()` (a device question, run by `runBackground()` with the task's own signal) or `queueBehind()`; `finish()` calls `drain()` in a later tick, which begins the next foreground task through `run(objective, { queued })` (`newTask()` adopts it with `begin()`, and `queuedEpoch` makes its batches take the lease with `wait`). `checkpoint.queued()` stores a waiting task without words; `recover()` turns it into a paused record with nothing done. The bar's task sheet (`taskSheet()` in `app/bar.js`) is built from `openSheet`, `row` and `btn`, opens on the local word `tasks`, and sends `task` acts (`taskAction()` in main).

Conversation history lives in memory only: the last 8 messages. There is no long-term memory and no activity log.

## 1b. Added in Phase 1

Phase 1A laid the foundations, 1B added Claude and the task loop, and 1C wired capture, exclusions, resources and state. Paths are under `app/`, except `scripts/bench.js` at the repository root.

| Module                          | Role                                                                                                                                                                                                                                                                                                                 |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `intelligence/provider.js`      | The provider contract (`status`, `request`, `cancel`, `close`), its states and its structured errors. A provider only proposes. It never acts                                                                                                                                                                        |
| `intelligence/claude-code.js`   | The `ClaudeCode` provider. Finds the native `claude` without a shell, checks `--version` and `auth status`, runs `auth login` on Connect, and runs one locked-down `claude -p --output-format stream-json` process per round. Builds the child environment, the round's stdin, and checks every step Claude proposes |
| `intelligence/claude-client.js` | The bar's client for the `claude` provider id, with the same contract as the other clients. Local Whisper for speech, local commands first, then up to 20 rounds: request, `act()`, `judge()`, history                                                                                                               |
| `intelligence/claude-prompt.js` | Claude's two system prompts, with and without the screen, and `blindActions` (`open`, `wait`)                                                                                                                                                                                                                        |
| `task.js`                       | One in-memory task record per request: state machine, steps with keyed fingerprints, outcomes, the replan and round budget, and D5's refusals (`repeat`, `type`, `budget`, `replan`; for a resumed task `observe` and `changed`)                                                                                     |
| `verify.js`                     | Gives each step a verdict (`verified`, `failed`, `unverified`, `changed`) from injected facts. Keeps only a count, a length and a keyed hash of a field's value                                                                                                                                                      |
| `recovery.js`                   | Pure: turns a verdict into `done`, `continue`, `replan`, `ask`, `stop` or `fail` (D5), and `allow()` refuses a repeat during recovery                                                                                                                                                                                |
| `displays.js`                   | Pure: which display a task works on, and the 0–1000 grid in DIP and physical pixels for any display                                                                                                                                                                                                                  |
| `frames.js`                     | Pure: frame size and JPEG quality (1440 px, 0.78 today), crop regions on the grid, and unchanged-frame hashes                                                                                                                                                                                                        |
| `exclusions.js`                 | The sensitive-app list, its validation and the match against the app in front. `excludedNow()` and `keepOut()` in `main.js` apply it before every capture and input                                                                                                                                                  |
| `resources.js`                  | The resource policy (`idle`, `active`, `background`, `gaming`) and one registry that ends every helper on quit (the device helper too, as `device-helper`)                                                                                                                                                           |
| `ui-state.js`                   | Pure: one presentation state for the bar, sent on the `state` channel. The bar doesn't use it yet                                                                                                                                                                                                                    |
| `migrate.js`                    | Copies `preferences.json` and `workflows.json` from the old Opensky data folder once, never overwriting                                                                                                                                                                                                              |
| `atomic-file.js`                | Write to a temp file, fsync and rename. A damaged JSON file is kept aside                                                                                                                                                                                                                                            |
| `ipc-guard.js`                  | `fromWindow()` sender-frame check and payload validators. Every `ipcMain` handler uses it, and a test enforces that                                                                                                                                                                                                  |
| `perf.js`                       | Bounded timing series (median, p95, max) always on. CPU, memory and event-loop sampling only with `SKYFALL_PERF=1`, written to `userData/diagnostics` on quit                                                                                                                                                        |
| `emergency.js`                  | The global stop shortcut, registered for the whole session, with fallbacks. Calls `emergencyStop()`: unpin, cancel Claude and its sign-in, `stop()`                                                                                                                                                                  |
| `headless/exclude.js`           | The same sensitive-app rule for the CLI, with `--exclude`                                                                                                                                                                                                                                                            |
| `controls/windows.js` (changed) | The UI Automation helper now also answers `field`: the focused field's identity, kind, scroll and, for the verifier only, its value. Never a password field's                                                                                                                                                        |
| `scripts/bench.js`              | `npm run bench`: the real app, one state at a time, with per-process snapshots and GPU counters on Windows                                                                                                                                                                                                           |

### How a typed request flows now

1. The bar sends `command`. `ipc-guard.js` checks the sender. "Stop" or "cancel" ends here with `personStop()`.
2. `run()` tries **Level 1** (built-in commands, numbers, pointing) and **Level 2** (saved workflows). They need no network or account. A step that sends input is refused while a sensitive app is in front.
3. Otherwise `newTask()` opens a task record and `connect()` builds the client for the chosen provider (**Level 3**).
4. With Claude, each round `ClaudeCode.request()` checks the sign-in (at most 60 s old), starts `claude -p` in a new temp folder and writes one message to stdin. With other providers, the client asks for a frame through `media()`. Each capture first calls `keepOut("capture")`. Claude asks for no frame until `imageVerified` is set, and that is off.
5. The reply's steps are checked (`checkReply()`, then `validate()` again in the client) and go to `act()`. For Claude, `act()` runs with `enforce`: `task.propose()`, `task.start()` and `recovery.allow()` may refuse a step, and the batch stops there. For every other provider the record is bookkeeping only.
6. `act()` calls `keepOut("input")` for the whole batch, then for each step the guard's checks, the approval window where needed, and `keepOut("input")` again after every wait and question. Then the input, once.
7. `guard.after()` checks the screen, and `verify.js` gives the step a verdict from the facts it can read: on Windows, for an AI's steps, the UI Automation helper's facts too.
8. For Claude, `judge()` asks `recovery.decide()` what comes next, and the client adds the steps and SkyFall's own words about them to the next round's history. At most 20 rounds and 2 replans per step.

Stop, Esc, the emergency stop and a takeover raise the `epoch`, as before. Stop and the emergency stop also cancel Claude's round, and the emergency stop also ends a sign-in that is still waiting.

Not yet confirmed on a real laptop: Claude Code's real output with SkyFall's flags, image input, `claude auth login` without a terminal, two displays with different scaling, and which program fronts Windows Security ([docs/overnight/LAPTOP.md](docs/overnight/LAPTOP.md)).

## 2. Proposed target architecture

**Proposed.** We grow the existing modules in place. Nothing is rewritten unless a measured problem calls for it (see [DECISIONS.md](DECISIONS.md)).

```mermaid
flowchart TB
  UI[Pill UI renderer] <--> IPC[narrow IPC]
  IPC <--> CORE
  subgraph CORE[main process]
    TS[Task state store<br/>objective, steps, expected/actual, budget]
    RT[Model router<br/>light / standard / advanced / manual]
    CL[Claude client<br/>Messages API, streaming, caching]
    PERC[Perception<br/>UIA tree + regions + OCR + vision]
    EXEC[Executor<br/>existing guard + input-guard]
    PERM[Permission service<br/>levels, app lists, confirmations]
    MEM[Memory<br/>working / episodic / semantic / procedural]
    MET[Metrics<br/>latency, tokens, cost, CPU/RAM]
  end
  TS --> RT --> CL
  CL -->|tool calls| PERM --> EXEC
  EXEC --> PERC --> TS
  MEM <--> TS
  MET -.-> RT & CL & EXEC & PERC
```

Principles:

- **Claude goes in through the existing client contract.** Superseded by [DECISIONS.md](DECISIONS.md) D3: Phase 1 reaches Claude through the signed-in Claude Code CLI (`app/intelligence/`), not through `@anthropic-ai/sdk`, and the provider contract is written down in `app/intelligence/provider.js`.
- **The executor and guard stay.** The safety layer has good tests and is the strongest part of the codebase. The task state, verification and recovery loops (Phase 4) wrap it instead of replacing it. "No automatic retry of input" stays the rule. Recovery means a new plan that goes through review again, never replaying a click.
- **Perception gets richer, one layer at a time.** First the UIA tree (Value, Text and Scroll patterns), window and process metadata, and region crops. Full-screen vision comes last.
- **main.js is split along the seams it already has,** one seam per change: config, voice, capture, execution, model connection. Each split is covered by the tests that already exist.
- **Measure before optimising.** A metrics module comes first, so that the idle CPU and RAM targets can be checked on the target laptop.
