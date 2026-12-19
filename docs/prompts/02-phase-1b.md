# SKYFALL — PHASE 1B
## Claude requests, local execution, task state, verification and recovery

Written by the lead session from `01-phase-1.md` (sections 02, 05, 06, 08, 09, 15 and 16) and the Phase 1A review. Read `README.md` in this folder first. Its rules do not change.

Build on what exists. Do not restructure working code without a reason you can state. Make one commit per logical change, each with tests. Never claim a result you did not run.

## 01 — WHAT THE DOCUMENTATION SAYS (read 2026-12-19)

These are facts from code.claude.com/docs (headless, cli-reference, mcp). Follow them over assumptions.

- **Output.** `claude -p --output-format stream-json --verbose` prints one JSON object per line. Types:
  - `system` with subtype `init`;
  - `system` with subtype `api_retry`, with fields `attempt`, `max_retries`, `retry_delay_ms`, `error_status`, `error`, and an optional `usage_limit` holding `resets_at` in Unix seconds;
  - `assistant`, `user` and `result`;
  - `stream_event`, with `--include-partial-messages`. Text arrives as `.event.delta.text` where `.event.delta.type == "text_delta"`.
- **The result message.** "Find each result message by type." Check `is_error` before using `result`: "If an API error such as a failed sign-in or a rate limit ends the run, `is_error` is `true`. The `subtype` field is still `"success"`."
- **`api_retry` errors.** `error` is one of `authentication_failed`, `oauth_org_not_allowed`, `account_on_hold`, `billing_error`, `rate_limit`, `overloaded`, `invalid_request`, `model_not_found`, `server_error`, `max_output_tokens`, `cloud_credential_error` or `unknown`.
- **Structured output.** `--json-schema '<schema>'` (print mode) puts validated JSON in the result's `structured_output` field. "If a run ends without valid structured output… the response has no `structured_output` field."
- **Tools.** `--tools ""` disables every built-in tool. `--disallowedTools "mcp__*"` removes every MCP tool. `--strict-mcp-config` skips MCP servers configured elsewhere. `--disable-slash-commands` disables skills and commands. `--no-session-persistence` keeps the session off disk.
- **`--safe-mode`.** "Start with your customizations disabled… Authentication, model selection, built-in tools, and permissions work normally, which differs from `--bare`."
- **`--bare`.** It "doesn't use your subscription login" and "will become the default for `-p` in a future release". No opt-out is documented.
- **Stopping.** SIGTERM exits with code 143 and "leaves the turn that was in progress unfinished". Piped stdin is capped at 10 MB.
- **Not documented.** The stdin line format for `--input-format stream-json`, whether a CLI user message may carry an image block, and the full field list of `result`. Treat these as unverified until the owner's laptop confirms them (section 07).

## 02 — CLAUDE REQUESTS (1B-1)

Implement `request()` in `app/intelligence/claude-code.js`, behind the contract in `provider.js`.

**How Claude is used.** Claude proposes. SkyFall acts. Claude gets no tools at all. It returns one JSON object that matches a schema, the same shape the local vision providers already use (`app/local-vision.js`): an `answer` for the person and up to 8 `steps` in the existing `desktop` tool vocabulary (`app/commands.js`). SkyFall checks the steps with `validate()` and runs them through the existing `act()` path, so every permission, approval and guard still applies. Nothing Claude writes reaches a shell.

**The process.** Start it on demand, one process per model round, with no shell. Use:

- a fixed argument list built in one function;
- the environment from `childEnvironment()`;
- a working directory that is a new empty temporary folder, so no project CLAUDE.md, settings or MCP file is picked up.

Use at least these flags: `-p`, `--output-format stream-json`, `--verbose`, `--include-partial-messages`, `--tools ""`, `--disallowedTools "mcp__*"`, `--strict-mcp-config`, `--disable-slash-commands`, `--no-session-persistence`, `--safe-mode`, `--json-schema`, `--system-prompt`, `--max-turns 2` (one turn may not be enough if structured output arrives as a tool call; the laptop probe confirms).

Never use `--bare`, `--dangerously-skip-permissions`, `--permission-mode bypassPermissions`, `--allowedTools` or `--mcp-config` with a server. A test pins the argument list.

**The prompt and the screenshot.** Text goes in over stdin. The screenshot is sent only for the active task, as an image block in a `--input-format stream-json` user message. Because that format is unverified (section 01), isolate it in one function, and make the provider work in text-only mode when the image can't be sent. In text-only mode, say plainly in the answer path that Claude could not see the screen. Send UI Automation control hints only under the existing `shareControls` setting, with the existing "untrusted screen data" wording.

**Rounds.** The existing loop cap of 20 rounds per task stays. Each round sends the objective, a compact history of the steps taken and their observed results, and a fresh screenshot. It never sends earlier screenshots.

**Streaming.** `answer` text is shown as it arrives through the existing `status`/`answering` path.

**Cancel.** `cancel()` kills the process. It is wired to `stop()`, so the emergency stop, Esc and the Stop button all end a Claude request. After cancel, a late line from the dead process is ignored (stale responses never act).

**Errors.** Map to the structured errors in `provider.js`:

- not installed;
- not signed in (`authentication_failed`, or `is_error` with a sign-in message);
- usage limit reached (`usage_limit` or `rate_limit`, with the reset time when given);
- offline;
- timeout;
- crashed (non-zero exit without a result).

On `overloaded` or `server_error`, report plainly. SkyFall adds no retry loop of its own.

**Guard against bare mode.** If the `init` event or the result shows the run did not use the subscription sign-in, stop and report. Never continue on API billing.

**Wiring.** Add `claude` as a provider choice in `connect()` in `app/main.js`, so a request that isn't a local command goes to Claude when Claude is the chosen provider. Existing providers keep working. When Claude is unavailable, the bar says why in plain words, and Level 1 and Level 2 commands still work.

**Connect and Disconnect.** Add IPC for:

- `connectClaude`, which starts `claude auth login` as a child process and only waits for its exit. It never reads its output for secrets.
- `disconnectClaude`, which only makes SkyFall stop using Claude.
- a status refresh.

Add rows to the existing settings AI page with the existing builders in `app/ui.js`: the state (connected, not signed in, not installed, limit reached), a "Connect Claude" button, the install link when not installed, and "Disconnect". This is not a visual redesign: use only existing components and tokens. New words need Korean and Chinese entries.

**Measurement.** Record in `app/perf.js`: `claude.start` (spawn to first output line), `claude.firstToken` (spawn to first text delta) and `claude.total`.

**Tests.** Use a fake `claude` program (a small script on a temporary PATH, or an injected spawn). Cover every item in section 15 of the Phase 1 prompt that names Claude:

- not installed;
- not signed in;
- usage limit reached;
- cancelled by the emergency stop;
- no API key in the child environment;
- offline, timeout and crash;
- malformed lines;
- a result without `structured_output`;
- steps that fail `validate()`;
- a late line after cancel;
- the pinned argument list;
- text-only fallback.

## 03 — TASK STATE (1B-2)

Add `app/task.js`: a small, pure task record and state machine, with no Electron imports.

- **Fields:** unique id, objective, status, current step, completed steps, expected outcome, observed outcome, cancellation signal, recovery budget (replans left for the step, rounds left for the task) and permission requirements.
- **States:** CREATED, PLANNING, EXECUTING, WAITING_FOR_APPROVAL, VERIFYING, RECOVERING, PAUSED, COMPLETED, FAILED, CANCELLED. Only legal transitions are allowed. An illegal one throws.
- **Steps.** Each step has an id. A step whose outcome is uncertain is recorded as such and can never be executed again (D5).
- **One at a time.** Only one task controls the desktop. Starting a second while one is EXECUTING is refused.
- **Stored fields.** The task keeps only what it needs. It never stores screenshots or typed secrets. The objective is the person's own words.

Wire it into `run()` and `execute()` in `app/main.js` with the smallest change that makes the record true: create on a request, move through the states at the points that already exist (approval, input, `guard.after`, finish, stop), cancel on `stop()`. Do not change what the app does. Expose the current task's state for the UI state model (Phase 1C).

## 04 — SEMANTIC VERIFICATION (1B-3)

Add `app/verify.js`. After an action, decide whether the *intended* outcome happened, using structured facts first:

- **Open an app:** the expected app's window exists and is in front (the existing `controls/front.js` and app table).
- **Switch window:** the expected window is foreground.
- **Type text:** where UI Automation can read the focused field's value, it contains the text. Where it can't, the result is "unverified", never "verified".
- **Save a file:** the file exists at the expected path, with a modification time after the action started.
- **Scroll:** the scroll position changed where UI Automation exposes it. Otherwise fall back to the existing pixel check and label the result "changed", not "verified".

A verdict is one of `verified`, `failed`, `unverified` or `changed`, with a reason in plain words. A pixel change alone never yields `verified`. The verifier only reads. It never sends input. Tests use fake drivers.

## 05 — BOUNDED RECOVERY (1B-3)

Add `app/recovery.js`: a pure policy that, given the task record and a verdict, returns what to do next.

1. Take a fresh observation.
2. If the expected outcome already holds, mark the step done. Do not act.
3. Otherwise name the likely cause.
4. Choose a different safe approach, which goes through permissions again.
5. Refuse any step equal to one already executed with an uncertain or successful outcome (duplicate prevention).

Limits: 2 replans per step and 20 rounds per task. On takeover or stop, it returns "stop" at once. A consequential step (the existing `cost()` classes: pay, delete, send, move, run, agree) whose outcome is uncertain is never retried. The task pauses and asks the person.

## 06 — LOCAL EXECUTION AND WINDOWS AUTOMATION (1B-4, 1B-5)

**Level 1 commands** (no model, no network, no account). Add to the existing local command system (`app/commands.js`, `app/shortcuts.js`, `app/phrases.json`):

- volume up, down and mute;
- media play/pause, next and previous;
- minimise, maximise and restore the window in front;
- switch to the next and previous window;
- open the known folders (Documents, Downloads, Desktop, Pictures);
- "cancel" or "stop" for the current task.

Use the platform's own keys through the existing driver, never a shell. Add English and Hindi phrases. Other languages keep working as before. Each has tests.

**Windows UI Automation helper.** Today every snapshot, match and press starts PowerShell and compiles C# again (`app/controls/windows.js`).

- Measure the cost first and record it: time per call, from the Windows CI job.
- Then make one long-lived helper process serve all three request kinds over the existing stdin/stdout line protocol. It compiles once.
- Requirements:
  - every request is validated on both sides;
  - each request has a timeout and can be cancelled;
  - a crashed helper is restarted once on the next request, then reported;
  - the helper is started on first use, stopped when idle for a while, and always killed on quit;
  - it accepts only the fixed request kinds, never a script or a command line.
- Extend the control map to text fields (Edit), combo boxes, lists and scrollable containers, with enabled/disabled state and window title. Password fields stay excluded. Values of fields are read only by the verifier, only for the focused field SkyFall just typed into, and are never sent to a model.
- The real-Windows tests in `test/windows-controls.test.js` run in CI on windows-latest. Keep them passing, and add real-Windows cases for the new patterns where practical.

## 07 — WHAT NEEDS THE OWNER'S LAPTOP

Do not run `claude auth status`, `claude auth login` or any real Claude request in the build container: its sign-in is not the owner's to spend. Prepare, and list in `docs/overnight/LAPTOP.md`:

- `node scripts/claude-detect.js`: what SkyFall detects.
- `node scripts/claude-probe.js`: one real, harmless request ("Reply with the single word ready") with the exact flags SkyFall uses. It prints which flags were accepted, the event types seen, the field *names* of the `init` and `result` messages, whether an image block over stdin was accepted, and the three timings. It never prints the sign-in details.

## 08 — VERIFICATION AND REPORT

- `npm run check` and the smoke test must pass before each push.
- Windows-only behaviour is checked by the windows-latest CI job. Report what CI actually said.
- Update TASKS.md, ARCHITECTURE.md and DECISIONS.md.
- Update `docs/overnight/REPORT.md`.
