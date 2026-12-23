# Decisions

Each decision has a status: **Accepted** (in effect) or **Proposed** (waiting for architectural review). Newest last.

## D1 · Fork Opensky 0.9.2 as the base · Accepted · 2026-12-19

**Context.** The brief names saadkamal/opensky as the starting repository. It is MIT licensed and has a working Electron desktop agent with strong safety and test infrastructure.

**Decision.** The full tree was imported at `4c1b65e`. `LICENSE` and its copyright notice are kept. README.md names the source.

**Trade-off.** We inherit a codebase and its design choices. Some of them conflict with the brief:

- primary display only;
- no background work;
- no retrying of input.

These are recorded as gaps, not changed silently.

## D2 · Upstream roadmap moved, not deleted · Accepted · 2026-12-19

`ROADMAP.md` now belongs to Aether. Opensky's roadmap lives at `docs/upstream/opensky-ROADMAP.md`.

## D3 · Claude through the signed-in Claude Code CLI · Accepted (revised) · 2026-12-19

**Decision.** The first intelligence provider is Claude, reached through the **official Claude Code installation already signed in on the user's own laptop**. The architectural review chose the `claude` CLI in non-interactive mode (`claude -p --output-format stream-json`) over the Agent SDK. The CLI:

- is a separate process we can start on demand and kill on Stop;
- needs no new npm dependency;
- keeps Aether out of Claude Code's credential handling entirely.

The integration sits behind a provider-independent interface (`app/intelligence/provider.js`), so other providers can be added later.

Rules:

1. **Aether never sees, stores or sends a Claude credential.** It runs `claude auth status` (JSON, exit 0 when signed in) and `claude auth login` only. It never reads `~/.claude`, `.credentials.json` or the keychain.
2. **No `--bare`.** The docs say bare mode "doesn't use your claude.ai login".
3. **No API-key fallback.** Claude Code ranks keys and provider switches above the subscription sign-in, and "in non-interactive mode (`-p`), the key is always used when present". The child environment (`childEnvironment()`) drops, case-insensitively:
   - every `ANTHROPIC_*` name (keys, tokens, base URLs, headers, model overrides);
   - every `CLAUDE_CODE_USE_*` switch (Bedrock, Vertex, Foundry and any later one);
   - every `CLAUDE_CODE_*_FILE_DESCRIPTOR` (a key or token passed through a file descriptor);
   - every `CLAUDE_CODE_OAUTH_*` name (`CLAUDE_CODE_OAUTH_TOKEN` and any other OAuth token or setting), `CLAUDE_CODE_SIMPLE` (bare mode) and `AWS_BEARER_TOKEN_BEDROCK`;
   - any `*_API_KEY`, and a bare `API_KEY`;
   - `NODE_OPTIONS` and `BUN_OPTIONS`, which could load code into Claude Code's own runtime.

   It **keeps** `CLAUDE_CONFIG_DIR` and the proxy variables (`HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY`), because they are the person's own setup: where their own Claude Code keeps its sign-in, and how their computer reaches the internet. Neither changes who pays.

   It also drops **other services' credentials**, which Claude Code never needs: any name ending in `_TOKEN`, `_SECRET`, `_SECRET_KEY`, `_PASSWORD`, `_KEY` or `_CREDENTIALS`, and those words alone, case-insensitively (`GITHUB_TOKEN`, `API_TOKEN`, `OPENAI_KEY`, `AWS_SECRET_ACCESS_KEY`, `GOOGLE_APPLICATION_CREDENTIALS`); any name ending in `_PAT` (a personal access token); `PGPASSWORD`; `DATABASE_URL`, which usually carries a password; and `AWS_ACCESS_KEY_ID`, which pairs with the secret key. That rule never drops a name Claude Code needs to run: `PATH`, `PATHEXT`, `HOME`, `USERPROFILE`, `APPDATA`, `LOCALAPPDATA`, `TEMP`, `TMP`, `TMPDIR`, `SystemRoot`, `windir`, `ComSpec`, `LANG`, `LC_*`, `TERM`, `XDG_*`, the proxy variables (`HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY`, `ALL_PROXY`), `SSL_CERT_FILE`, `NODE_EXTRA_CA_CERTS` and `CLAUDE_CONFIG_DIR`, compared case-insensitively. The list above, of names that could change who pays, still applies to those. Names that only mention a key or a socket, such as `SSH_AUTH_SOCK` or `KEYBOARD_LAYOUT`, are kept.

4. **Only the subscription counts.** `authMethod` must be `claude.ai` for the state "ready". Any other method is reported as "signed in another way" and is not used. `request()` itself enforces this: it runs only if `claude auth status` said `ready` within the last 60 seconds, and otherwise checks again and refuses with the matching error (not installed, not signed in, signed in another way, unavailable). That remembered answer is forgotten when a sign-in (`claude auth login`) ends in any way, on Connect and on Disconnect, and after a request fails with a sign-in error. The `init` event is a second guard: a run's answer is used only after its `init` event arrived, and a run without one is refused as unsafe. An `apiKeySource` that is present but not one Aether recognises as the subscription stops the run. **An absent `apiKeySource` cannot be judged**: the run then rests on the `claude auth status` check alone, until the owner's laptop probe confirms that `init` carries the field and it can be made required.

   **What Aether cannot detect** from Claude Code's documented output:
   - **the billing source.** `ready` says how Claude Code is signed in, not which account or plan pays for a given run;
   - **a provider, key or token set in the `env` block of Claude Code's own settings files.** Aether never reads those files (rule 1), and the child environment can only remove what Aether itself passes on. Whether `--safe-mode` ignores that block is not documented. If such a setting makes a run report a non-subscription `apiKeySource`, the init guard stops it; that field is itself unverified until the owner's probe prints it.

5. **Turn limit.** Requests pass `--max-turns 4` (2 until 2026-12-22), not 1, set by the provider's `maxTurns` option (1 to 5). If Claude Code delivers `--json-schema` output through a tool call, that call may take a turn of its own, so one turn could end every run with `error_max_turns`. That result is reported as a bad reply with `detail.reason: "maxTurns"`, and the owner's probe prints it, so the limit can be settled on the laptop. With 2, a first reply that didn't fit the schema left no room to correct it. Claude has no tools, so a turn can do nothing but answer.
6. **Locked-down sessions.** Inference runs with built-in tools off (`--tools ""`; one role may search the web since [D30](#d30--claude-may-search-the-web-once-to-answer--accepted--2026-12-22)), MCP tools denied except Aether's own validated tool set, no session persistence, and never a permission-bypass mode. Claude proposes actions. Aether's own engine approves, executes and verifies them.
7. **No idle inference.** The process starts on demand and ends with the request, or on Stop or quit.

**Policy note (read 2026-12-19, code.claude.com/docs/en/agent-sdk/overview).** "Unless previously approved, Anthropic does not allow third party developers to offer claude.ai login or rate limits for their products, including agents built on the Claude Agent SDK."

Aether is a **single-user, personal build** that drives the owner's own Claude Code installation, and it is not offered to anyone else. **If Aether is ever distributed to other people, this provider must be replaced by one where each user brings their own API key.** This is a release blocker, not a follow-up.

**Risk.** The headless docs say bare mode "will become the default for `-p` in a future release". Phase 1B must pin the behaviour it relies on, check it at startup and fail with a plain message instead of falling back to API billing.

**Ruled out:** our own OAuth against claude.ai; webviews of claude.ai; automating the Claude desktop app; proxying the subscription to any other user, device or service.

## D4 · Model routing · Deferred · 2026-12-19

No model-specific routing in Phase 1. Claude Code's own model choice is used.

## D5 · No automatic replay of consequential actions · Accepted with modifications · 2026-12-19

Clicks, typing and other actions with possible consequences are never replayed automatically. Recovery always starts from a **fresh observation**. First it checks whether the expected outcome has already happened. Only then may it choose a different, safe approach, which goes through permissions again. Duplicate effects are prevented even across replans: each step carries an ID, and a step whose outcome is uncertain is never executed again.

Limits: at most **2 replans per step** and **20 reasoning rounds per task**. Recovery stops at once if the user takes control.

**Duplicate prevention (third review, lead's decision).** Matching a new step against an uncertain one by position cells and normalised text could not close every near miss: a click 26–49 grid units away on the same button, `press enter` then `type "\n"`, `type "hello"` then `"hello "`, `"Hello"` or another Unicode form, `open chrome` then `open "Google Chrome"`. So the main defence is now a rule about the whole task (`app/task.js`):

1. A step's outcome is **uncertain** when there is no evidence it took effect, yet it may have: `unverified` or `interrupted`. A `changed` step (the screen changed, so it did something) or a `verified` one may be followed by similar steps; pressing Next twice at the same spot is legitimate. `changed` still counts as not verified for recovery's `decide()`.
2. After any **input** step (click, double click, right click, type, press) ends uncertain, the task refuses every further input step of any kind (`propose()` and `start()` throw `repeat`) for the rest of the task. The only way forward is to end the task and ask the person, which matches `decide()` returning `ask` for unverified input. (Since 2026-12-22 a harmless click after which nothing changed locks only itself: see D32, “Finishing what was asked”.) Steps that send no input (wait, move, scroll, label, box, line, copy_region, record) stay allowed.
3. After an uncertain `open`, an open of the same app or folder is refused. Names are put in one spelling through app/commands.js's tables (aliases, and programs that open the same thing on this platform); an open of something else stays allowed.
4. The normalised fingerprints stay for recovery: `recovery.allow()` refuses a repeat of any step already started in the task, and a replan must differ from every step of its chain.
5. A malformed step (an unknown action or wrong case, a position or amount that isn't a finite number, text that isn't a string) is refused with code `type`, not matched loosely.
6. The verifier (`app/verify.js`) uses the same meanings. When the focused field can be read, its value decides a typing step (`verified`, `failed` or `unverified`) and pixels never change that. It can be `failed` only when the field's identity (`facts.fieldId()`) is known and the same before and after: if focus moved to another field after the text was submitted, an unchanged value there proves nothing, and replanning would send the text twice. On Windows the UI Automation helper supplies it (`app/controls/windows.js` `facts()`), so for a model's steps typing can be `failed` there. macOS and Linux supply no identity, so typing is never `failed` on them. An `open` is never `failed` within `settleMs` (1.5 s) of its start, since a just-launched app's window may not be in front yet. When it can't be read, a `type` or `press` step falls back like any other action: `changed` if the pixel check saw a change, `unverified` if it saw none. A pixel change alone never gives `verified`.

**Only "failed" means replan (fourth review, lead's decision).** A step that Aether simply could not check is not a step that failed. In text-only mode there is no screenshot, so an `open` the verifier can't confirm used to end `unverified`, be replanned and, after three successful opens, end FAILED with "That didn't work". Now `recovery.decide()`:

- replans only on `failed` (the step was checked and the expected result isn't there) and, since 2026-12-22, on a harmless click after which nothing changed (D32);
- for a **harmless step that sends no input** (open, move, scroll, label, box, line, copy_region, wait) whose verdict is `unverified` or `changed`, returns `continue`: no replan, no round or replan spent, and a reason saying Aether couldn't check it. task.js still treats an `unverified` open as uncertain, so the same app is not opened again;
- still asks for a harmless **input** step that is `unverified`, and for any costly step that is not verified;
- takes an optional `checkable: false` from the caller when no observation was possible after the step. Then a harmless non-input step never yields `replan`, even if the verifier returned `failed` from stale facts. It changes nothing for input or costly steps.

**Enforcement scope (lead's decision).** The task record is kept for every request, but only a request served by Claude is held to it. When Claude proposed a batch (`enforce` in `app/main.js`), a step that `propose()` or `start()` refuses (`repeat`, `type`, `budget`, `replan`) or that `recovery.allow()` refuses is not sent: the batch stops and the person is told. Recovery (`decide()`) runs only in Claude's loop. For every other provider, and for the person's own quick commands, numbers and workflows, the record is bookkeeping only: a refusal is counted (`task.bookkeeping` in perf), that step goes unrecorded, and nothing is blocked, delayed or reordered; their guard rules (no repeat after no visible effect, approvals, takeover) decide as before. Until field values can be read on Windows, a typing step often ends `unverified`, and rule 2 would stop every other provider's "type, then press Enter". See QUESTIONS.md Q3.

## D6 · Measure before optimising · Accepted · 2026-12-19

`app/perf.js` records spans and resource samples locally, as medians, p95 and maximums. `scripts/bench.js` measures each app state separately. Every optimisation lands as its own commit, with before and after numbers from the same benchmark.

## D7 · API key / credential collection · Removed · 2026-12-19

There is no API key requirement, no new credential collection and no mandatory account setup. Sign-in belongs entirely to Claude Code (D3).

## D8 · Emergency stop shortcut · Accepted · 2026-12-19

The global emergency stop is always registered, not only while busy. It is configurable, and the default is **Ctrl+Alt+Shift+S**.

Windows reserves Ctrl+Shift+Esc (Task Manager), Ctrl+Alt+Del, and Win-key shortcuts. Ctrl+Alt+Shift+letter combinations are not system shortcuts. Office's "Office key" combinations add Win, so they don't match.

Some apps may still claim the default, so registration is checked at runtime. If it fails, Aether tries Ctrl+Alt+Shift+X, then Ctrl+Alt+F12, and reports which one is active.

The stop is registered synchronously as soon as the app is ready, before the open-bar shortcut is known (on macOS finding that can take seconds). Until then it avoids the bar's saved keys and the bar's standard fallbacks (`standards` in app/hotkey.js). Once the bar has its keys, the stop is started again beside them and may take back its own chosen keys. A restart registers the new keys before releasing the old ones and keeps keys it already holds, so after app ready there is always a stop shortcut unless none can be registered. Shortcuts are compared whatever the order of their modifiers. Wayland-only mode registers no global shortcut, so it has no stop shortcut; the bar says so once per start.

## D9 · Updates off until Aether has its own releases · Accepted · 2026-12-19

The upstream update feed (`saadkamal/opensky`) is no longer consulted: `Updates` gets `repository: null`, and every check reports "updates are off". Signature verification code is untouched, and no releases are published.

## D10 · No upstream publisher, and no update without Aether's own · Accepted · 2026-12-19

**Context.** package.json `build.publish` still named Opensky's publisher, "Monstar Lab Pte Ltd", beside Aether's release URL, and `scripts/verify-windows.ps1` used it as its default.

**What electron-updater does (6.8.11).** On Windows it checks a downloaded installer's Authenticode signer against `publisherName` from the packaged `app-update.yml`. In `node_modules/electron-updater/out/NsisUpdater.js`:

- `verifySignature` (line 84) returns `null`, which means "valid", when `publisherName` is missing (line 88) or when there is no `app-update.yml` at all (ENOENT, line 94).
- The caller (line 52) rejects the download only when that result is not `null` (line 56).

So simply removing the name would make a future Windows update install **without any signature check**. `configOnDisk`, which holds that file, is kept for reading (`AppUpdater.js` line 190) and is not replaced by `setFeedURL`.

**Decision.**

1. The upstream name is gone from `build.publish`. When Aether has a certificate, its publisher name goes there. `verifyUpdateCodeSignature` is never set, so electron-updater's own check stays in place.
2. `Updates` (app/updates.js) takes a `publisher` list as well as a `repository`. Without both, updates are off: nothing is checked, scheduled, announced or downloaded, and `download()` refuses on its own. A blank list, or one that names the upstream publisher, counts as none. app/main.js passes neither, so D9 still holds.
3. On Windows, before `downloadUpdate()`, Aether reads the packaged `publisherName` and requires it to be exactly its own list: both lists are deduplicated and compared as sets of exact, case-sensitive names in both directions, so `["A","A"]` does not match `["A","B"]`. A missing, unreadable or different list stops the download, so electron-updater can't fall back to "no check".

**What is enforced where.**

- **Windows (win32):** the Authenticode publisher match above, by Aether before the download and by electron-updater after it. This is the only platform where a publisher name is checked.
- **macOS:** no publisher list. Squirrel.Mac's own code-signature check of the downloaded app applies, as upstream designed it.
- **Linux (AppImage):** no signature check. The update relies on the SHA-512 in the release manifest, fetched over HTTPS and checked against the file (`verifyManifest`), as upstream designed it.
- **Every platform:** updates are off until both a repository and a publisher list are configured (item 2). app/main.js configures neither today.

4. `scripts/verify-windows.ps1` now requires `-Publisher`, with no default. The release workflow `verify-downloads.yml` doesn't pass one yet. It only runs on a published release, and there are none (D9). It needs `-Publisher` when Aether has a certificate.

`test/updates.test.js` pins all of this, including a check that the build, the app code and both PowerShell scripts never name the upstream publisher.

## D11 · Windows 11 only · Accepted · 2026-12-20

The owner said "ONLY WINDOWS" and then "NOTHING BUT WINDOWS". Every new feature, design and test targets Windows 11. CI now runs on `windows-latest` only: the Ubuntu and macOS jobs are removed from `ci.yml` at the owner's instruction. Agents still run the tests on Linux in their own containers, because that is the only place they can. Existing macOS and Linux code stays until a later task removes it; it is not extended and is not a reason to hold back a Windows change. The upstream release workflows for Mac and Linux downloads are untouched, since Aether publishes no releases.

## D12 · Liquid glass ported from glisse (MIT) · Accepted · 2026-12-20

**Context.** The owner wants Aether to look like proper liquid glass that reacts, and nothing that looks like Opensky. [glisse](https://github.com/0kzh/glisse) (MIT, Kelvin Zhang) is a web implementation of Apple’s liquid glass: Snell’s-law bezel refraction, per-shape displacement maps, springs, press and stretch behaviour.

**Decision.** We vendor a small port, [design/glass.js](design/glass.js), in plain JavaScript with the MIT notice kept in the file and in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). We do not add the npm package: it is React and built with a bundler, and Aether is plain CommonJS Electron. The look is specified in [DESIGN.md](DESIGN.md) (Liquid glass), and the tokens are in `design/tokens.json`.

**Limits.** A filter bends only what its own window draws. A transparent Electron window cannot refract the desktop, and Aether does not capture the desktop to imitate it. The pill and sheets therefore get frost, tint, rim light and shadows. Real refraction applies to our own content: the level wave, switch thumbs, slider knobs and the selected segment.

**What changes in what is stored or installed.** Nothing. No new dependency, no stored value, no permission and no network destination. The glass reads only the pointer position inside our own windows and the audio level Aether already has.

## D13 · Phases 7, 8 and 9 get full care · Accepted · 2026-12-20

The owner said phases 7 (background and multi-agent), 8 (learning by demonstration) and 9 (proactive suggestions) matter most to them and must be done well when we reach them. The order stays 4, 5, 6, 7, 8, 9, 10. Nothing is reordered and no earlier phase is cut on their account. When 7, 8 and 9 start, they get a full plan, Opus builders for anything that sends input or touches consent, and a review of each subphase, even if that costs more than the lean treatment of earlier phases. The brief's safety rules do not relax: background work needs a visible task list and Stop, recording is opt-in and pauses around sensitive apps, and proactive suggestions are off by default with no continuous monitoring.

## D14 · Phases 7, 8, 9 and the Device Manager now, with minimal slices of 4, 5 and 6 · Accepted · 2026-12-20

The owner's instruction (docs/prompts/07-phases-7-8-9-device.md, saved as pasted; the paste ends mid-sentence in section 11) changes the roadmap order. Phases 7 (task queue, input lease, roles, schedules), 8 (learning by demonstration), 9 (proactive suggestions) and a new Device Manager (read-only device facts, tiered changes, playbooks, modes, health check, Device screen) are built next, with full care (D13). Only the smallest slices they need come first from Phases 4 to 6: the two high findings of the 3C/3D review and checkpoints (4), one local store with a list screen (5), and one tool registry (6). The rest of 4 (4B to 4E), 5 and 6 stay open and are done later. Phase 10 follows. Everything in the standing rules still applies: Claude only proposes, no shell built from model output, no UAC handling, evidence before claims, Windows 11 only.

## D16 · Local limbs, Claude brain · Accepted · 2026-12-20

The owner's addition (docs/prompts/09-addition-local-limbs.md, saved as pasted). Claude, through Claude Code (D3), is the brain: it understands the request and writes a plan of registry-tool steps, each with a target described by meaning and an expected outcome, and handles surprises. Everything else runs locally with no network: finding targets (UI Automation, then a cached target verified first, then OCR and image matching, then a small local vision model on the GPU), performing the step through Aether's engine, checking the outcome and watching for change. The local model may only locate a described target with a confidence, answer whether the expected outcome happened, and report an unexpected screen change. It may never choose, add or alter a step, approve anything, act below the owner's confidence setting (default: stop and ask Claude, then the owner), or bypass the input lease, permissions, exclusions, approvals, verification or D5. Its output is data. It builds on the existing local-vision, minicpm, on-device and local-services code, with no second runtime, and is downloaded only from the official source with a checksum when the owner switches it on. If no candidate model is accurate enough, Aether ships without it. The owner numbered this D16; D15 is not used.

## D17 · Request routing ladder and model hand-offs · Accepted (build after phases 7 to 9) · 2026-12-20

The owner's instruction (docs/prompts/10-request-flow-routing.md, saved as pasted). **This revises D4 (model routing, which was Deferred).** Every request goes through a ladder of rungs 0 to 7 chosen by local code only, never by a model: emergency stop, exact local command, device tool, saved or learned procedure, kept plan, then Claude fast, standard and strongest models. Rungs 0 to 4 use no network and no model. An ambiguous request gets one short question, never a silent send to Claude. A model never promotes itself: the orchestrator escalates one rung when a reply is invalid, verification fails after the allowed replans, or the model says it cannot, at most twice per task. The brain returns one whole plan of registry-tool steps that is validated before step one; between verified steps there is no model call. Targets are found and steps verified by a local ladder (UI Automation, verified cache, OCR and image matching, a small local vision model, then the brain); a pixel change alone is never proof. The local "eyes" model may only locate, confirm an outcome and report an unexpected change (D16); a large local "backup brain" (candidate named in the prompt, to be confirmed on the laptop) plans only when Claude is unavailable, under the same schemas, tiers and approvals, never presented as Claude's and never switched in silently on a consequential task. One model manager owns GPU memory (eyes and backup brain never together, nothing loaded at idle, unload after 2 minutes, at once in Gaming mode and lowResource). Workers pass one structured task record, never free text or transcripts, and each is shown only what it needs. Kept plans are re-verified each run and retired after two failures. Build order is section 13 of the prompt; steps 1 to 6 need no local model. Model names and the Magnitude runtime in the prompt are the owner's candidates and are unverified until researched and tested.

## D18 · A warm Claude process, ended after 5 minutes unused · Accepted (build with D17 step 5) · 2026-12-20

**This revises README rule 4 ("the Claude process ... starts on demand and ends with the request").** On the owner's instruction, one Claude Code process may stay warm between requests, using its documented streaming input mode. It ends after 5 minutes unused (a setting), on Stop, on quit, in Gaming mode and in lowResource. It wakes only when the pill opens, push-to-talk is pressed or the person starts speaking, and nothing is sent until the request is complete. It stays inert: built-in tools off, never a request the person did not cause, each task starts clean so nothing leaks between tasks, no `--bare`, no API key variables, no credential handling (D3 unchanged). The rest of rule 4 stands: no idle inference. README rule 4 is annotated with this revision.

**What the documentation says (read 2026-12-20, group 9b).** The CLI reference lists `--input-format` for print mode with `text` or `stream-json`; the Agent SDK's streaming input page says streaming input "keeps an Agent SDK session open" so an application can send more than one message, with a queue that waits until the next message arrives, and that the client "keeps the conversation's context from one message to the next". The headless page says the `system/init` event is the first in the stream (not whether it comes before the first message) and that a run stays open after its turn only while stdin is open or background work runs. **Design built:** a spare started with the pinned flags plus `--input-format stream-json` is sent nothing until a request is complete, then exactly one user message, then its stdin is closed, so it serves one request and ends; because context persists between messages in one process, a spare is never given a second message, and no undocumented reset is relied on. Model names: the model configuration page lists the aliases `haiku` ("simple tasks"), `sonnet` ("lighter, well-scoped tasks") and `opus` ("most coding and other complex, multi-step work"); the tiers fast, standard and strongest use those aliases, unconfirmed until the laptop probe (LAPTOP row 47). Not documented, so checked on the laptop (row 48): when the init event arrives in this mode, and that a spare with no message ends when its stdin closes.

## D19 · Think ahead while acting · Accepted (build with D17 step 3 or 5) · 2026-12-20

The owner's addition (docs/prompts/11-addition-look-ahead.md, saved as pasted), extending D17. While the hands run a batch, the orchestrator may ask the brain to draft the next batch from the state the current steps should produce. A draft is only data: it is used only if every step of the current batch verified and the real screen matches the state the draft assumed; otherwise it is thrown away and the brain plans from a fresh observation. A draft never runs early, never skips approval and never counts as a replan under D5. At most one look-ahead request per task at a time, cancelled the moment the task is paused, stopped or redirected; the emergency stop cancels it too. At the start of a request, sending it to the brain and capturing the window happen in parallel (the capture still obeys exclusions, D8 and the input lease rules). The gap between batches and the discard rate are measured per kind of task, and look-ahead is switched off for a kind when more than half its drafts are discarded. It costs extra Claude requests against the per-task budgets and the owner's usage budget, so those budgets apply to look-ahead requests too.

## D20 · One task or a new one: sorting what the person says · Accepted (build with the 7A queue and D17 steps 2 to 3) · 2026-12-20

The owner's addition (docs/prompts/12-addition-one-task-or-new.md, saved as pasted). Claude does all interpreting (understanding, planning, reading, summarising); local models never interpret what the person means, they only find targets and check results (D16), and the backup brain stays off unless Claude is unavailable or the person chooses it (D17). Aether keeps a current task context (objective, plan, what is done, the app, things referred to) and sorts each new utterance into CONTINUE, AMEND, NEXT, NEW or CONTROL. Local cues decide first and without a model: control words are always handled locally and at once (so they work with Claude unavailable), back-pointing words suggest the same task, a clear local command is NEW and never disturbs the current task. When cues are unclear Claude decides as one field in the same reply that carries the plan, never as a separate classification request; when Claude is not confident, Aether asks one short question. AMEND replans from a fresh observation, keeps finished steps unless the change undoes them (shown first) and never repeats a finished consequential step. CONTINUE or AMEND that adds something consequential asks for approval like any step. NEW queues behind the foreground task or runs alongside if it needs no input, and the current task is not cancelled unless the person says so. Aether does not act on half an instruction (trailing "and then", still speaking); for multi-part jobs a plan preview updates until the person says go or a set pause passes; only safe, reversible first steps may start early. Context lasts 10 minutes after a task ends (setting), is not written to long-term memory unless saved, is cleared in a private session, and text from the screen, a file or a web page never becomes part of what the person "said". This interacts with the 7A queue (lanes, lease) and D5 (never repeat an uncertain consequential step).

## D21 · Codex as a second brain, through the ChatGPT plan · Accepted (build with D17 step 5; after phases 7 to 9) · 2026-12-20

The owner's addition (docs/prompts/13-addition-codex-second-brain.md, saved as pasted). Codex becomes a second cloud provider beside Claude, with no API key, behind the same provider interface (`app/intelligence/provider.js`); the existing `app/codex.js`, `app/login.js`, `app/connector.js` and `app/providers.js` are audited and reused, not duplicated. Sign-in is the official route only: the Codex CLI or app on this laptop signed in with ChatGPT, started by "Connect ChatGPT" in Settings, with the browser page belonging to OpenAI. An existing Codex sign-in is detected and used. The preferred design is that the Codex CLI keeps the sign-in and Aether never holds a token; if the official flow requires Aether to hold one, work stops and the owner is asked first, and the token would live only in the existing protected credential storage. Aether never collects a Google or ChatGPT password, never embeds a sign-in page, never reads Codex's or a browser's credential files and never falls back to an API key. This follows the same reasoning as D3 for Claude: single-user personal build, the plan is never shared, and distribution would require a bring-your-own-key provider. Codex only proposes registry-tool steps under the same schemas, tiers, approvals, verification and D5; its own shell, file-edit and computer-use tools are off; what it returns is data. One default brain (Claude unless changed), a per-task override ("use Codex for this"), and a fallback order of default brain, other cloud brain, then the local backup brain (D17); for a task that changes anything a brain switch always asks, a task keeps one brain unless the owner approves a switch, a switch passes the task record only, the pill shows the brain, and usage and limits are tracked per brain. Both brains are measured on the ten test tasks so the default is chosen from evidence. The audit must first check that the existing Codex code never reads credential files; the owner's rule is binding.

## D22 · Voice that understands the owner · Accepted (a focused task after the current 7A follow-ups; ahead of 7D) · 2026-12-20

The owner: "I also want the voice good so it understands me well." Today speech to text is the bundled local Whisper with the small `ggml-base-q5_1` model, which is the weakest point for accents, Hindi and Hinglish; accuracy is unmeasured (PRODUCT.md, Voice). Plan, in order: (1) a measurement harness the owner runs on the laptop with their own short recordings (kept local, never committed) that reports word error rate per language for each model; (2) a larger pinned model (small or medium, quantised, SHA-256 pinned like the current one), chosen by the owner's numbers and by speed on the laptop, with the model choice in Settings; (3) a spoken-words hint made only from app names and words the person added themselves, never from screen text; (4) speech-end and noise tuning; (5) Claude may tidy a transcript only as text, with the raw words kept visible, and never approves anything. No claim of accuracy until measured. Stays local; no new destination.

## D23 · Rename the app to Aether · Accepted (done after the running builders land, before packaging) · 2026-12-20

The owner: "change name to halo or aether". Chosen: **Aether**. Halo is a well-known trademark of Microsoft's games, so it is a worse choice for something distributed even to one person; the owner can still choose Halo and the same steps apply. The rename covers the app name, window titles, installer and package name, app user model id, strings (Korean and Chinese too), docs, design screens and the repository's own text. It keeps `LICENSE`, the Opensky copyright notice and attribution, and THIRD-PARTY-NOTICES. It changes no stored-data location without a migration that moves the old SkyFall folder's data, and no signature or update setting. The repository was renamed to `Gfrfaa/Aether` on GitHub afterwards (the owner's instruction "remove skyfall everywhere"); the only places that still say SkyFall are the migration code and its tests, the spoken-prefix and temp-folder compatibility, the saved prompts, and the two sentences that explain the old name.

## D24 · The owner's own check turns on pictures for Claude · Accepted · 2026-12-22

Aether never sent Claude a screenshot, because `imageVerified` was off and nothing could turn it on. Now one thing can: the owner's own run of `scripts/claude-probe.js` in picture mode with two flags, `--yes-use-my-subscription` (one real request) and `--turn-on-pictures` (a consent of its own, asked separately by `scripts/first-hour.js`, default no). When Claude names four random colours right, the script leaves `claude-image.json` in Aether's data folder and the app reads it at each sign-in check. **The default stays off.**

**Why the owner's check.** What had to be known is whether this Claude Code, on this computer and sign-in, passes a picture on to the model. Only a real request shows that, and only the owner may spend one. It also puts the consent where the notice is read: the script says what will be sent, to whom and how to undo it before it sends anything. So the app only reads the record. No model reply, screen text, environment variable, setting, IPC message, app command line, skill, note, tool server or import can set it.

**A second script, 2026-12-22.** `scripts/sight-check.js` runs the same probe as its first step, with the same two flags and the same consent text, and keeps the record in the same way. It then sends up to 34 more requests with made-up pictures and a made-up page to compare speeds. It is the owner's own check too; nothing in the app can start it.

**What changes the record.** A right answer with the sign-in ready, a known version, no rejected flag and no unlisted tool writes it. A finished wrong answer removes it. An error, a limit, `--text` or a missing flag leaves it as it was, and the script says so. A run the owner cancels leaves it too. It is written on Windows only, into a folder Aether has already made.

**Why major.minor.** Claude Code gets patch updates often, and a check after each would soon be run without reading it. A new minor version may change how pictures are passed on, so it needs a new check; until then Claude gets words only.

**Turning it off.** Delete `%APPDATA%\Aether\claude-image.json`. The app notices at its next sign-in check, which is at most about a minute old when a request goes out. In a running task the next request is then words only.

**What it doesn't prove.** The check uses a picture of 64 by 64 pixels. It shows that a picture reaches Claude, not that Claude reads a full screenshot well or finds the right button. Locating stays with Aether and an uncertain target is still a question (D16).

**What else changes with pictures on.** Requests with a picture use the standard tier, which is slower than fast (D17). Look-ahead drafts (D19) don't start. Recovery (D5) can compare what Claude expected with the screen: a harmless step such as opening an app that is judged failed goes back to Claude for a different approach when the screen changed, and to the person when it didn't; with pictures off the task just went on. A click or typing is still never retried by itself: an unsure one is put to the person, and when Claude proposes a failed one again Aether refuses it.

**Known limit.** The picture is the whole display. The list of apps Aether leaves alone is checked for the app in front only, so a listed app's window that can be seen behind it is in the picture ([SECURITY](SECURITY.md#apps-aether-leaves-alone)).

**Why not the local 4B model.** Under Claude it isn't used to look at the screen instead. On this laptop it runs on the processor only: 33 to 57 seconds per picture, 1 of 3 sample answers wrong, and free memory nearly gone.

## D25 · Claude can watch the screen for a few seconds · Accepted · 2026-12-22

A typed `watch 5s what happened?` lets Claude see nine moments of the screen, spread over 1 to 15 seconds and joined in one picture, and answer a question about them (PRODUCT.md WATCH-1 to WATCH-12).

**Off until the owner turns it on.** **Let Claude watch video** (`shareVideo`) is off by default, as drawn in `settings-more-video`. Only the owner turns it on, in Settings, More, and a change of AI turns it off again, like **Share button names**. **It is only the permission.** Aether never watches by itself, and each watch needs the owner's own typed command. Pictures for Claude (D24) must be on too. The owner approved the eight drawn screens the same day.

**Nine moments, 3 by 3.** In the owner's own check (`scripts/sight-check.js`, made-up clips) the 3 by 3 sheet got 5 of 5 right in 3.8 seconds and 2 by 2 got 5 of 5 in 5.3 seconds. One run each, so it shows that nine small moments can be read, not that they always are.

**Answer only.** What is on the screen is untrusted, and a video can show any words. The request goes to the reader role, whose reply has no field for a step.

**Dropped.** Sending words read from the screen instead of a picture, and the fast tier for pictures: the same check showed no gain. They are not to be built. **Not now:** video files and sound.

**Known limits.** The whole display is in the picture, and an app that is in front for a moment between two checks can be missed ([SECURITY](SECURITY.md#letting-claude-watch-windows-d25)). Tried with fakes only; the first real try is LAPTOP row 110.

## D26 · The strip and the pointer stay on screen for a picture · Accepted · 2026-12-22

The owner saw Aether stop and blink between clicks. Two changes, shipped together (PRODUCT.md WORK-5, SEE-6 and ACT-9).

**Measured cause.** Windows can leave a window out of pictures, and Aether read that back once: for the pointer when the app started, for the strip when its window was made. Neither had been shown yet, and Windows says no for a window it has never shown. So Aether hid both for every picture, waited 120 ms twice, and one picture took 266 ms. Asked while they show, Windows says yes for both, and a picture takes 11 ms. Now Aether asks at every picture. Without a clear yes it hides and waits as before.

**Why the page wait stayed.** The guard counted pictures, so the slow pictures were also what gave a page time to load. With only the hiding removed, 28 of 41 made-up late pages were missed after a last click. The wait now goes by the clock (ACT-9), and it is as long as the old one really was, checks included. A first version waited 0.6 seconds after a last click and 0.35 before a next step. The review found that it sent clicks and keys to a page that was still loading, so it was not kept.

**What it gives.** No hiding at all: before, 15 to 26 times in three tries. On the owner's laptop, off-screen, with made-up pages and three tries of each, middle values: from a click to the next look 1120 ms before and 994 ms now when the page changes at once, 1551 and 1361 ms when it changes after 400 ms. The check beside the pointer's glide (220 ms) took 275 ms and now takes 19, and the last check before the click 278 and now 17. That is about 0.4 to 0.5 seconds less for each click that Claude looks at. Between the steps of one plan nothing is gained: a next click goes out after 1327 ms instead of 1359, and typing after 1139 instead of 1044.

**What it costs.** Compared on a fake clock with ten kinds of made-up pages, each arriving at 200 moments in the first two seconds. After a last step the wrong picture was kept 3144 times in 8000, against 3812 before. Between steps the input went to the old page 1300 times in 14000, against 1723 before (the first version: 5950). Some cases got worse:

- An outline that stays a whole second after a last click, key or opening an app is now always taken for the page. Before, that was 75 to 90 in 100.
- A page behind a pressed button or a spinner, after a last key or opening an app, is missed 2 or 3 times in 100 more.
- When nothing changes after a last key, the wait is about 0.3 seconds longer. A last key that changes only something small, such as a checkbox, takes about as long as before.
- On a screen that keeps moving, the wait after a last click is up to 0.4 seconds longer. When the first change comes late, or the page then draws in parts, any wait can be up to about 1.2 seconds longer, or 1.6 after a last key.
- Where a picture still needs hiding (Windows 10, a Mac), a next step in a plan goes out 0.3 to 0.7 seconds later than before.

The check before a next step still stops it if the target has changed, but only for a change it can see: a page that comes after the input went out is never caught, as before.

**Second open question to the owner.** Shorter waits would make each step in a plan about 0.5 seconds faster, and each last click 0.1 to 0.25. In the same comparison they sent more than three times as many clicks and keys to the wrong page. Recommended: no.

**Answered by the owner, 2026-12-22: yes, drop Claude's second look at the end of a task.** The checker role is removed. When Claude says it has finished, its answer is shown at once, with no further picture or request (ROLE-3). That should show it about 2 seconds sooner and saves one request and one of the 20 rounds; the time is an estimate, not measured. What is lost is the line "Claude's checker looked at the screen and thinks it's done". It was only an opinion: it never confirmed, approved or stopped anything. Unchanged: Aether's own checks and its "couldn't confirm" sentence, recovery, approvals, and a step that may pay, send or delete and isn't confirmed still goes to the person.

**On hold.** Waiting for a named control and longer plans by control name. The first read of a page can miss all its controls, later reads stop at 96 controls, and a matching button in another window counts. The owner's link checks on real pages come first.

**Not proved.** Everything was tried with fakes and off-screen windows. Whether the strip and the pointer are really missing from a picture of the screen during a task is LAPTOP row 111.

## D27 · Aether is English only · Accepted · 2026-12-22

The owner asked to "remove all language except english". Until now Aether had Korean and two Chinese translations of its own text, a language setting with 185 languages, built-in phrases in 67, Hindi and Hinglish commands, and a voice per script.

**Removed.** The translations, the Language row and page, the language list and phrasebook, every command in another language, the speech hints and voices for other languages, the 74 translated READMEs and their tests. `tr()` stays as a small formatter that fills the gaps in English sentences.

**Speech and answers.** The local Whisper is always told to expect English. An AI that hears the owner directly (a live conversation, or ChatGPT with local speech off) is not told which language to expect. Every request to an AI starts with a rule to answer in English, then the owner's own saved instructions (LANG-3).

**An older preferences file.** A saved `language` is dropped when the file is read, with no error. Everything else in the file is kept (LANG-1).

**Kept on purpose.** What is on the screen can still be in any language, so the lists that make Aether ask first, or that keep it out of a password field, still know other languages (LANG-4): the button words for buying, deleting, sending, moving and agreeing in `app/controls/cost.js`, the password words in `app/autonomy.js` and the names of a cancel button in `app/record/compile.js`. Typing, names, search, file names and `dir="auto"` still work in any script.

**What it costs.** These no longer stop, pause or cancel anything, typed or said. They go to the AI like any other request. English "stop" and "cancel", the Stop button, Esc and the emergency shortcut work as before.

- Hindi and Hinglish: रुको, रुकिए, रुक जाओ, रोको, रोक दो, रोकिए, बस करो, कैंसल करो, कैंसल करें, रद्द करो, रद्द करें, ruko, ruk jao, roko, rok do, bas karo, cancel karo, cancel kar do.
- Korean: 그만, 그만해, 취소, 됐어; to pause 일시 정지, 잠깐; to end autonomous mode 끄기, 중지.
- Chinese: 停止, 停, 取消, 算了; to pause 暂停, 暫停, 等一下; to end autonomous mode 关闭, 停止.

Whisper is now told that everything said is English, so words in another language will probably come out wrong.

A saved workflow with a step in another language no longer runs, and a schedule for it finds no workflow. None of its steps run and the saved file is not changed: delete it and save it again in English. A skill with such a step is refused in the same way.

## D28 · An AI needs a yes for a site the owner didn’t name · Accepted · 2026-12-22

A review found that text on a page could make Claude type an address and press Enter with no question, once pictures were on. The address could carry words from the screen to the page’s owner. The owner was told and wanted it closed (PRODUCT.md ASK-13).

**Measured with fakes.** Ctrl + L is always free. Typing has no cost in `cost.js` unless it holds a line break, and Enter has none in a browser when the AI says “none”. So **Only when it matters**, **Never** and autonomous mode (at both levels tried) sent everything with no question. **Every click and keystroke** asked twice, without saying that an address would open.

**The rule.** An address an AI types into a browser needs a yes unless the owner’s own words name that very site. It runs on this computer, before the text is typed. The words of the last few requests count as well, so “now go to the pricing page” doesn’t ask again; **Stop** forgets them. Search words pass. SECURITY.md has the details and what it can’t see.

**Two reviews the same day found ways around it, and false questions.** With fakes, an address got through in the box of a new tab, with a key’s modifiers in another order, as single letters, as a program with an address in File Explorer, through the developer tools, in an Open window, and through a redirect on a named site. The address question also took the place of “Pay for this?” and “Send this?”. Ordinary searches such as “A.R. Rahman songs” asked. All of these are fixed, each with a test. The price is that a link typed first in a field of a web page now asks, unless the owner named the site.

**Why the very same site, and not every part of it.** `docs.google.com` and `script.google.com` hold pages anybody can make, and Aether has no list of which sites do that. Asking once more is the safe side.

**Why it also asks with Never and in autonomous mode.** Those two are where nothing else would stop it. A numbered choice already asks with **Never** (ASK-11).

**Why not by voice.** A page can play a sound that says “Allow”.

**What it costs.** These ask: a site whose name isn't on the short list below, any site in a live conversation where Aether has no words of the owner’s, and Enter after a click into the address bar. A site off the list can ask twice in one request. A yes covers one address only, because the next one can carry new words from the screen.

**Well-known names.** Saying one of 16 names, such as YouTube, Roblox, Gmail, Wikipedia or Spotify, names its site (`wellKnown` in `app/controls/address.js`). Each stands for a few exact hosts, only the person's own words count, and every other rule still applies. Added in the same change, because a question for “open YouTube” each time teaches people to click Allow without reading. The owner was told and can have a name added or removed.

**Left open.** One matching button name still counts as proof that a pay, send or delete step worked. It isn’t small: SECURITY.md says what it needs.

**Not proved.** Everything was tried with fakes. The places in a real browser window are from memory, not measured: LAPTOP row 112.

## D29 · Effort modes for Claude: Quick, Normal and Smart · Accepted · 2026-12-22

The owner was in a game, told Aether its name and asked which character to play. Claude didn’t know the characters. The owner then said: “Aether isn’t really smart give it effort modes so it’s smarter … set the normal model to opus or sonnet”. **This revises the model tiers of D17**: Aether no longer picks a model by the length of a request.

**The modes.** Quick is Sonnet with low effort, Normal is Opus with medium effort and is the default, Smart is Opus with high effort. Haiku is no longer used. The setting is still `brainTier` with its old values, so there is one setting and no file to convert: `fast` is Quick, `standard` is Normal, `strongest` is Smart, and `auto` or nothing is Normal. Only the owner changes it, in Settings or with typed or spoken `effort` words (PRODUCT.md TIER-1 to TIER-4). Two failed plans still raise the rest of that task to the strongest, now whatever the mode.

**What the documentation says (read 2026-12-22).** Model configuration page: Sonnet “suits lighter, well-scoped tasks” and Opus is the recommended start for most complex work; the levels are low, medium, high, xhigh and max, and medium is the default of Opus 5.5 and later. CLI reference: `--effort` holds for the one session and isn’t saved. Environment variables page: `CLAUDE_CODE_EFFORT_LEVEL` outranks the flag, so Aether removes it from the child environment.

**Found on the way.** The words for a Claude Code that refuses an option (“Update Claude Code”) never reached the owner, who read “stopped unexpectedly” instead. They do now.

**Answers.** The prompt asked for “brief words”. It now asks for a full, useful answer with named options and a pick, and for a plain “I don’t know”.

**What it costs.** Normal uses more of the Claude plan than before, because short requests went to Haiku and the rest to Sonnet, and first words may come later. Neither was measured.

**What it doesn’t fix.** A stronger model still doesn’t know a game that is newer than it. The owner also said “Yes let it use web search obv”; that is [D30](#d30--claude-may-search-the-web-once-to-answer--accepted--2026-12-22).

**Not proved.** Everything was tried with fakes. Whether both names and all three efforts answer on the owner’s plan is LAPTOP row 47, and whether the answers are better is row 113.

## D30 · Claude may search the web once to answer · Accepted · 2026-12-22

The owner named a game and asked which character to play. Claude didn’t know the characters. Asked about web search, the owner said: “Yes let it use web search obv” (PRODUCT.md SEARCH-1 to SEARCH-12). **This changes rule 6 of D3 for one role.** Every other request to Claude still gets no tools at all.

**The shape.** Claude’s usual reply may hold one short question, `lookup`, and nothing else beside it. Aether then starts one more process, the **researcher**, with Claude Code’s own WebSearch and no other tool. It gets the request, the question and the saved preferences: no picture, no button names, no history, no notes. It can only give back an answer and up to three names of sites. That answer is shown and ends the request. “Search the web for …” and “look up …” go straight to it.

**On from the start.** **Let Claude search the web** (`searchWeb`) is on when unset, because the owner chose it with the words above. That is unlike **Let Claude watch video** (D25), which is off. It exists only for Claude; another AI never gets it.

**Why a role of its own.** What a search returns is written by strangers. A request that can propose steps must never read it. The researcher’s reply has no field for a step, and nothing it says reaches another request.

**Why a skill or a tool server switches it off for that request.** Only the person may start a search. A request that also carries a skill’s words, or the list of a tool server, holds text somebody else wrote that could ask for one, and Aether can’t tell who did. So Claude can’t ask for a search then, nor in autonomous mode. The person’s own “look up …” still works. The price: a skill goes along when the request has one word of its name, so with “Roblox ideas” on, a question that says “Roblox” isn’t looked up by itself, and Claude is told to suggest “look up”. With “Slow to faster PC speed boost” on, “speed” or “boost” does the same, and “code” with “Code debugger”: “which character has the best speed?” is an ordinary game question. **Open, for the owner:** keep it, leave out a skill that matches on one word when the request is only a question, or offer a **Search the web** button that searches the person’s own words.

**What the documentation says (code.claude.com/docs/en, read 2026-12-22).**

- _CLI reference:_ `--tools "WebSearch"` restricts the built-in tools to that one. It doesn’t affect MCP tools, which `--disallowedTools "mcp__*"` removes. `--allowedTools` lets a tool run without a question and restricts nothing. `--strict-mcp-config` skips configured servers. With `--safe-mode`, built-in tools and permissions work normally. `--max-turns` works in `-p` only.
- _Permissions and permission modes:_ WebSearch needs permission, and its rule takes no specifier. With nobody to answer, a `-p` run denies what isn’t allowed. So both `--tools` and `--allowedTools` are needed.
- _Tools reference:_ WebSearch asks Anthropic’s own search service and returns titles and addresses; it opens no page. One call may make up to eight searches. In `-p` its limit counts per turn, and `CLAUDE_CODE_MAX_WEB_SEARCHES_PER_SESSION` sets it (Aether sets 3). EndConversation, which `--tools` can’t remove, isn’t in `-p` runs.
- _Structured outputs:_ `--json-schema` adds a tool named `StructuredOutput`, and the start message lists it in `tools`.
- _Agent loop:_ each round with tool calls is a turn, plus one for a final text reply. Three searches, one that the cap refuses, the reply, two corrections and the end make eight. Each tool’s result comes back as a `user` message; a denied call gets a rejection there, and the final result lists it in `permission_denials` (_TypeScript reference_). “From a web search.” rests on these.

**What only the first real search can show** (LAPTOP row 114): that these work together on the owner’s plan, that the start message lists exactly those two tools, that eight turns and 90 seconds are enough, and how long it takes.

**Known limits.** The question comes from a Claude that saw the screen, the saved instructions, up to 5 notes and the steps so far, so words from any of these can end up in a search. Aether refuses when the question or the request looks like it holds a password, a key, an email address, a card or phone number or a code, but it can’t know a private name or sentence. It checks these, not the words Claude then types into the search. An answer can be wrong, or shaped by a page made to mislead.

**After the first real searches.** They worked and took 27 to 42 seconds. With a fake Claude Code, everything Aether itself does around a search takes about 0.1 seconds, plus the sign-in check when the last one is over a minute old. The rest is inside Claude Code: its start, a round of thinking before each search, the searches one after the other, and writing the answer. So the researcher now thinks one step less than the mode (Normal and Quick low, Smart medium), and its prompt asks for one search, with more only when that one doesn’t answer. The model, the tool, the limit of three searches, eight turns and 90 seconds are the same. Two other ways were left out: showing the answer while it is written, because it is shown only after it is checked, and a process that waits ready with WebSearch. How much faster it is wasn’t measured. Each search now has its own time in the performance numbers (`claude.search`).

## D31 · A tiny orb at rest, clearer glass and six Settings groups · Accepted · 2026-12-22

The owner asked for a smaller, more glass-like Aether that shows each step. New drawings were made, and the owner approved them on 2026-12-22: “Yes, build it”. The pictures start with `orb-` and `set-` in [design/SCREENS.md](design/SCREENS.md). The rules are in DESIGN.md and in PRODUCT.md ORB-1 to ORB-8, WORK-2, WORK-8 and SET-6 to SET-10.

**What changes.**

- _At rest_ only a glass bead shows, 36 across in a window of 42. A click, Ctrl + Space, the tray or push-to-talk opens the bar, 320 by 42.
- _Glass:_ a nearly solid middle for words, solid for a question, and round it a clear 4 px band with a white rim and a dark hairline, so the shape shows on black and on white. No outer shadow.
- _Steps:_ “2 of 4” and one arc per step only when the whole plan is known before it starts. Claude plans as it goes, so its tasks say “Step 3” and no total. The strip names the step in Aether’s own words and the key that stops it, and only a key that is really registered.
- _Settings_ has six groups, each with its state in one line, and a search field. **More** is gone. The old page names still open the right place.

**Decided for the owner, and told to them.**

- Only the Settings window has real blur. Windows blurs behind a whole rectangle, never behind a capsule, and Aether doesn’t look at the desktop to fake it. It needs Windows 11 22H2, and Windows turns it off when the window isn’t in front. Elsewhere the window keeps today’s solid look.
- The orb shows after Aether starts at login, without taking the keyboard. Before, Aether waited in the tray only.
- The orb hides in gaming mode, with a full-screen app, on a second Escape within a second, and from the tray menu.

**What doesn’t change.** Approvals keep their words, buttons, safe focus, keys and timing. Stop stays within reach at every moment of a task. The bar, the strip and the orb stay out of pictures (D26). No setting changes its value, and the colours of the palette stay: the new ones are tints of glass.

**Added after the owner saw the drawings.** Effort, web search and the questions about addresses (D28 to D30) came later. They got the new look with the same words: `settings-ai-claude`, `set-privacy`, `settings-more-search-off`, `pill-search` and `ask-address` with its three others. **Let Claude search the web** stands beside **Let Claude watch video**, and the line under **Privacy and data** names web search. The eye is gone from “Searching the web…”, because nothing looks at the screen then. The owner hasn’t seen these yet.

**A chat button can come later.** The open bar has room for one 30 px button left of Settings. Nothing is drawn or built for it.

**Built in three parts.** This entry, the drawings and the rules were the first. The bar, the orb, the strip and the question were the second. Settings was the third: the six groups, the search field, the title bar and the blur.

**How Settings says only what is true.** The line under **Privacy and data** is a list from `aiGets()` in `app/main.js`, which asks the same switches and checks that decide each thing. It also names your instructions, skills that are on and your voice when they go, which the drawings didn’t show, because the line must not leave out something that leaves the PC. “Up to date” needs a check that found nothing newer. Until Aether has releases of its own it says “Doesn’t check for updates yet”. Search reads what each row was built from, so no second list can go stale.

**The blur, as built.** Windows acrylic on Windows 11 22H2 and later, while Windows uses dark colours. In light colours the blur would be too bright for white words, so the window is solid there. The page always lays the same tint over what is behind it.

**One text differs from the drawing.** Push to talk says “Press, speak, press again to send”, because that is what the keys do (VOICE-12). The drawing said to hold them; it is corrected.

**How the bar rests.** One window has two shapes, so opening never swaps windows. `app/orb.js` holds which one it is; `win.isVisible()` no longer means “open”. The orb is on Windows only. Elsewhere closing the bar still hides it. Two choices the drawings left open:

- _Typed words._ Escape with words in the field gives the keyboard back and leaves the bar with the words. A second Escape within a second hides it, and the words are there the next time.
- _Settings._ A bar with nothing in it becomes the orb while the Settings window is in front. Closing Settings then leaves the orb and doesn’t give it the keyboard.

**After the review.** A pause ends when you close the bar, press Stop or open Aether again. Aether’s own messages show whole: in the bar up to 400 wide, longer ones in the card. A problem has a close button. Code in an answer has its own box. A question fits a small display. Notes meant for the builders left the Set up page, and their pictures were retaken.

**Not proved.** The clicks beside the orb and a full-screen game, on the real desktop ([LAPTOP](docs/overnight/LAPTOP.md) rows 115 and 116). How bright the real Windows blur is: the drawings assume a value, so check it over a white window ([LAPTOP](docs/overnight/LAPTOP.md) row 117). Whether a borderless game reports itself as full screen. Aether listens to the Shell’s own message about any app that fills the screen, not only exclusive games, but if none comes the orb stays until the owner hides it.

## D32 · Aether waits for the owner’s hands instead of stopping · Accepted · 2026-12-22

Every command on the owner’s laptop ended with “Paused. You took over.” Windows reported the right arrow key as down for minutes, and any key that was down counted as a takeover. The owner said: “everytime i give a command it says paused and that i took ove” and “dont let it stop unitl i click the butto on top”. **This replaces the takeover rule for keys and for Aether’s own windows, on Windows only.** It also settles Q25 the other way.

**The rule (PRODUCT.md LEASE-8).** While an AI thinks, no input is sent, so nothing the owner types or opens ends the task. Just before and during its input, Aether waits while a key is down, while the bar or Settings has the keyboard and, before it uses the pointer, while a mouse button is down. The bar says what it waits for. After 0.4 seconds of quiet it looks at everything again and goes on. There is no time limit, because a limit would be one more way to stop by itself. The task queue’s 30 second limit is gone on Windows for the same reason.

**Another window.** Aether remembers which window was in front in the AI’s last picture, or which one its own last step opened. If the owner is in another one when Aether wants to act, nothing goes there: the bar says “Waiting until you go back to your app…” and Aether goes on once that window is back. If an app opened the other window by itself, Claude looks again instead. The first plan was to end the task here. The owner asked for the Stop button only, and waiting is as safe.

**What still ends a task.** The owner asked for the Stop button only. The rest of this list stays because the alternative is typing into the wrong place.

- Stop, Escape (also in the bar), the emergency stop, Disconnect and quit; a request that replaces the task, typed or spoken.
- “The target changed”: the screen, box or button isn’t the one Aether looked at, so typing in the very box or window that Aether is about to use can still end a task. So does another window in the middle of a text, right after a yes, or right after a typed command such as “press enter”, and a window that was closed.
- In the middle of a text, a key that can move the text cursor or change what is in the box: Enter, Tab, an arrow, a tap of Alt or the Windows key, or any key with Ctrl or Alt, such as Ctrl + A. The app can name the same box although it now shows another chat. Letters, Shift and Ctrl alone don’t count. In a box the app doesn’t name, any key does.
- For the owner’s own “press enter” and the like, any key pressed while Aether waited, because Enter would send what they were writing.
- “You took over”: a click while Aether types, because it may have moved the text cursor. A click on Aether’s own bar doesn’t count, and neither do keys pressed there.
- An app Aether leaves alone in front.

**The bar.** The shortcut that opens the bar gives the keyboard back when it is pressed again while a task works. It used to close the bar, which is a Stop. Aether takes no picture for an AI while the bar or Settings has the keyboard, because the bar would be in it.

**Sounds.** With the microphone on, the first sound used to end a task of Claude’s, even a cough. Now Aether first turns it into text on this computer. No words end nothing. Words are “stop” or a new request, and that replaces the task as a typed one does, so talk or a video in the room that Whisper understands still can. This now holds for every AI whose speech is turned into text on this computer (VOICE-18); one that hears the owner directly keeps the old behaviour.

**A stuck key.** After 3 seconds without a break a key is left out until it is let go. `GetAsyncKeyState` says whether a key is down, and auto-repeat doesn’t change that: a repeating key is one long press, not a new one, so it doesn’t restart the three seconds. Its other answer, “pressed since the last call”, isn’t used, because any other program that asks takes it away. This is how the call is documented; it wasn’t measured on the laptop. The price: a key the owner really holds that long counts as stuck too. Ctrl, Shift, Alt and the Windows key are never left out, because Aether’s Enter would become Ctrl + Enter. A modifier that is stuck therefore holds Aether until it is let go or Stop is pressed, and the bar names it.

**Claude after a key press.** When a click of Claude’s worked and the owner pressed a key right after it, the rest of that plan isn’t sent, as before. Claude now looks again and plans the rest, where the task used to pause.

**Not changed.** Approvals, the 24 second limit on a question, Linux, macOS and the command line. A click that could cost something and changes nothing Aether can see still ends in “Did that work?” (D5), with or without a key press.

**After the first playtest.** A question or change for the device leaves the keyboard in the bar, and the wait after Enter then waited for the bar itself: “close calculator” or “battery” sent with Enter never ended. Such a request now waits only until Enter is up. Where Windows leaves the bar the keyboard after any other request, such as with no other window open, the bar steps aside until the task ends. A typed request while Claude works waits in the queue as QUEUE-1 always said; before, it ended the first one. A paused bar keeps its field on Windows, so a new request can always be typed.

**Noise is no request.** On the owner’s laptop room noise became a request three times out of three, with a picture of the screen. The bundled Whisper was run on 782 made-up clips: 500 short commands and requests in five synthetic voices, two of them Indian English, up to a loud room, and 282 noises. Its own confidence numbers don’t separate them: a real “pause” scored lower than invented sentences. Two things do. Whisper names most noises in brackets, and the old check missed several in one text. And an invented sentence changes when the same clip is read with another window, which Aether already did. With both rules 1 of 244 noises still became words, before 34. Of 38 mixes of voices without words 7 did, before 22. Of the 500 real clips 6 were dropped, all of them misheard anyway. So Aether starts a request at its first words, not at the first sound, and starting Aether no longer listens. A real microphone wasn’t part of this: LAPTOP row 121.

**Finishing what was asked (first playtest).** “Write a poem in it” stopped after a click in an empty Notepad page, because nothing on the screen changed. This narrows D5 in one place:

- A plain click that costs nothing is confirmed when UI Automation says that the box with the keyboard takes text and holds the clicked point. A web page or a read-only document doesn't count.
- When nothing changed after such a click and nobody can confirm it, the record marks it `missed`. Claude looks again and plans something else, within the two new plans per step and the 20 rounds. The same click, or one near it, stays refused: within 150 thousandths of the screen when the computer has no name for the control, because a slow app may still answer and the control can be wide. “Costs nothing” is decided with the control's own name as the question uses it, not only with what Claude says. A click that could cost something, a double or right click, a key and typing still ask and still lock the task.
- An app that is slow to open puts nothing in doubt either: nothing was sent to it. Claude looks again, other AIs say “That app may still be opening”.

_The helper that answers this_ was stopped again and again on a busy PC. Its first answer took 1.3 to 2.0 seconds on the owner's laptop and the limit is 1.85, so it was ended just as it got ready, twice, and then nothing could be checked for the rest of the request. One that only just got ready now stays.

_Lost letters in Notepad._ Aether sent characters without a key (`VK_PACKET`). Windows keeps one place for such a character, and the new Notepad looks there late when the processor is busy, so it found the next one or none. Real keys were tried and were no better: it reads Shift late too. It also dropped every line break. Windows' own text boxes now get `WM_CHAR` messages. Tried on the owner's laptop with 40 busy threads: about 200 characters in seven lines, with emoji and accents, arrived whole. Other apps keep the old way.

**What the review of these fixes changed.** Three of them had opened a gap. A key that waits in the queue now remembers the window it was sent from, because the person may have moved on. When the bar has to step aside to let the keyboard go, only the window it was opened in counts. And Stop also ends a device command that runs beside a task. Heard device changes, new in this round, ask first unless one more word puts them back.

**Not proved.** Everything else was tried with fake drivers. Why the key was down is unknown; the owner’s keyboard, a game and a controller are LAPTOP row 118.

## D40 · Real glass for the open bar · Accepted · 2026-12-22

The owner said the new look is “still not liquid glasss”. Asked whether the open bar may look at the patch of screen behind it, with the limits below, the owner answered “Yes, real glass”. **This replaces one sentence of DESIGN.md, “Aether never captures the desktop to fake it”, and the same words in D31, for the open bar on Windows only.**

**What the owner was promised.** These are rules, not settings (PRODUCT.md GLASS-1 to GLASS-9):

- The picture behind the bar stays in memory on this laptop. It is never saved, logged or sent, to Claude or anywhere.
- Only while the bar is open. Nothing at rest.
- Off in games, in full screen, on the lock screen and with an app to leave alone in front.
- Questions stay solid.
- The bar is never in its own picture.
- Every failure ends in a solid look, at once.

**What it costs the owner.** To keep the bar out of its own picture, Windows leaves it out of every picture. So the open bar is missing from the owner’s own screenshots, recordings and shared screens in calls. Turning off Windows’ Transparency effects ends the real glass and brings the bar back into them. There is no switch in Aether, because Windows has that one and nobody asked for another.

**How it looks (changed on 2026-12-23).** The first version was dark and frosted: a blur of 7 to 12 px under a dark tint. The owner looked at it and said “It’s still frosted near the logo and text”. New drawings followed, and the owner approved the clear one with “Great now do the rest”. **It replaces the smoked glass for the open bar and its card on Windows.** The strip, the question and Settings stay smoked.

- What is behind the bar is clear. It bends only at the edge, and is softened only behind words: a slight fade in the bar, 2.4 px in the card.
- Light glass with dark words over something bright, dark glass with light words over something dark. The mean brightness decides. Another app or page turns the glass at once, a video doesn’t make it blink.
- Contrast doesn’t depend on that choice. The shader holds the brightness of the glass behind the words, so they keep 4.5 to 1 over anything. The promise of 7 to 1 for the main words is given up for that: clear glass can’t keep it over middle greys.
- Without a picture the same bar is solid, light or dark as it was.
- Over one flat colour it shows light of its own (D93).
- The bend, the split of colours and the press come from [glisse](THIRD-PARTY-NOTICES.md) (MIT).

`app/strip.js` still copies the bar’s rectangle with Windows’ own BitBlt. A WebGL2 shader in the bar’s page draws it. Palettes: dark glass [realtimecolors](https://www.realtimecolors.com/?colors=ffffff-1c1d28-ffffff-2a2c3a-cbc1ff&fonts=Inter-Inter) (`#ffffff` and `#efedf8` words, `#2a2c3a` to `#1c1d28` when solid, `#cbc1ff` iris), light glass [realtimecolors](https://www.realtimecolors.com/?colors=07070c-ebe9f3-12111b-fcfbff-4c38b4&fonts=Inter-Inter) (`#07070c` and `#23222f` words, `#fcfbff` to `#ebe9f3` when solid, `#12111b` buttons, `#4c38b4` iris).

**The press.** Like Apple’s, the bar should grow by 6 px while it is pressed. The window ends exactly where the bar does, so a larger outline would be cut off, and a larger window would take clicks beside the bar. So the outline holds still, and what is in it grows: the words, the buttons and the picture in the glass.

**The narrow exception to “never animate blur or filters”.** The glass is drawn again for each new picture, at most 30 times a second and only while something behind it changes, and for the moments in which it turns, its own light comes or goes (D93) or the bar moves. The rule stands everywhere else. It proved its worth in the first version, which used CSS filters: the ring and the light that show Aether is thinking made Chromium work out the blur and the bend at every frame of the display, although nothing behind the bar moved, 118% of a thread while an answer was written. So the picture is drawn into a canvas, once.

**Other ways that were measured.** A continuous stream of the whole screen, which Aether already has for tasks, cost 33% of one processor thread and 12% of the graphics at 30 pictures a second, took a second to open and read far more than the bar’s patch. A still picture took half a second. Windows’ acrylic can’t be cut to a capsule.

**Measured on the laptop, 2026-12-22.** With small made-up windows of our own, never with Aether itself: Windows left a protected window out of 60 reads of 60, also straight after it was hidden, shown, moved or protected. A read took 6 to 8 ms, 19 at the longest. While something moved behind it, the glass added about 18% of one of the 16 threads for the bar and 11 to 15% with an answer open, on mains power with other programs busy. With nothing moving behind it, it added nothing that could be told from the rest while Aether thought, and up to 11% while an answer was written. The picture lands on the right pixel at 125%.

These are numbers of the first drawing. The clear one was measured on 2026-12-23 in the real page of the bar, in a hidden browser over 13 made-up desktops, never over the real screen: every word and icon keeps 4.5 to 1 or more, in 17 states of the bar, light, dark and at nine moments of turning. The lowest values are 4.59 for main words (a button under the pointer), 4.6 for smaller ones and for icons. Solid it is 9.5 or more. The level wave and the edge of the microphone button are no words and can fall to about 2 and 1.5 to 1 against the glass; the sign in the button has 18 to 1. In a hidden Electron window, 30 made-up pictures a second cost about 13% of one thread for the bar and 23% with an answer open, the same as the first drawing in the same test (12% and 24%).

**Limits the owner should know.**

- An app to leave alone, such as a password manager, that shows behind the bar but is _not_ in front is still read, and shows in the glass, clear enough to read. It stays in this laptop’s memory.
- Windows can move any program’s memory to its page file, and JavaScript can’t promise that every internal copy is blanked.
- Protected video is black in the picture, so the glass is dark over it.
- With a taskbar that hides itself, a maximised window covers the whole display and counts as full screen, so the bar is solid there.

**Not proved.** That a borderless game really covers the display as Windows reports it; until [LAPTOP](docs/overnight/LAPTOP.md) row 140 is run, “off in games” is a design for those games, not a fact. How it feels in the real app, over video and while dragging. Battery, a second display, HDR and 4K. Whether tasks and speech stay as fast.

## D50 · The strip has a real Stop on Windows · Accepted · 2026-12-22

The owner asked for this on the first day: “dont let it stop unitl i click the butto on top”. While a task ran, the bar was out of the way and the strip in its place only named a key. He clicked it, and the click went through to the desktop, which started the endless wait of D51.

**The rule (PRODUCT.md WORK-4, WORK-8, WORK-9).** The strip ends with the same Stop as the bar. It never takes the keyboard and stays out of pictures. This replaces “nothing in it can be clicked”.

**Aether can't press it.** The strip leaves the screen before Aether clicks, scrolls or points where it hangs, and comes back when that step is over. A press counts only while it is on screen, or in the 35 milliseconds after it left, before Aether's own click: the press was then on its way already. If it were still there, the click is refused and the task ends.

**A press acts as the button goes down**, not when it comes up, because the strip may have to step aside in between. A press that arrives in that very moment reaches the app under it and counts as the owner's own click there. He then has to press again.

**The whole strip takes clicks**, not only the button. A near miss would otherwise land on the desktop or in an app, as it did.

**Not changed.** Mac and Linux keep the click-through strip.

## D51 · The window an input is for, and a wait that ends · Accepted · 2026-12-22

“Waiting until you go back to your app…” never ended on the owner's laptop, in Notepad and in Calculator. Replayed with the real main process and made-up windows, it was waiting for **the desktop**.

**Why.** Aether adopts the window that was in front before the bar opened as the one its own last step brought up. That is right when the bar opens after the step. Here the bar was already open (Ctrl + Space) when Claude's plan arrived. Its first step opened Notepad while the bar had the keyboard, and the window from before the bar was the desktop, from the click through the strip. So the desktop became “their app”. Nobody goes back to that, and the bar didn't say it.

**The rule (PRODUCT.md LEASE-9).**

- A window from before a step is never that step's doing.
- When the request opened an app, its new window is the one the next steps are for. A window the app had before may hold the owner's own text, so Claude looks at it first.
- The bar names the app it waits for.
- An app that the request opened, or that the owner named, comes to the front by itself after 1.5 seconds of still hands. Longer than the 0.4 seconds before input: he may be between two words in another app.
- For any other app there is Carry on next to Stop. The press is his choice of window.
- If nobody can say which window it is, Claude looks again. Nothing of that step was sent.
- Other AIs and saved workflows can't look again. Their steps wait for the opened app by name and take the window of it that he puts in front. The window from before the open is never used. Without a name, or for the desktop, the task ends.
- Nothing comes forward by itself over a password manager or a Windows sign-in (the rest of a password would land in the other window), over anything that fills the screen, or in gaming mode. The first version looked only for an exclusive game.
- With several displays, another window in front makes the steps wait too. The display is checked once the right window is back.

**What was asked and isn't done.** The finding asked that the wait ends in *any* ordinary window of his. That collides with “nothing typed into a window that is neither the task's nor chosen by the person”: he may be reading a chat while Aether fills in a form. So another window ends the wait only when the task has none of its own. Otherwise he goes back, or presses Carry on.

**A click while an app opens** used to end the task with “The target changed”. Nothing was typed yet, so Claude now looks again.

**Still ends a task,** as in D32: another window in the middle of a text or right after a yes, a click while Aether types, and a window that was closed.

**Not proved.** Whether Windows lets Aether change the window in front this way was only tried with a fake driver. If it refuses, Aether keeps waiting and both buttons stay (LAPTOP row 152).

## D52 · Full screen means the window in front fills its display · Accepted · 2026-12-22

The orb was gone although nothing filled the screen. Windows answers “busy” whenever any window covers the screen, also a see-through one that lets every click through. The owner starts two crosshair apps at login, and Claude's own overlay does the same.

**The rule (PRODUCT.md ORB-5, ORB-6).** An exclusive game and a presentation still count as Windows says. “Busy” counts only if the window in front covers its whole display, isn't the desktop, doesn't let clicks through and isn't Aether's own. The Shell's message gets the same check.

**The price.** With such an overlay on, Windows says nothing new when a real full-screen app comes or goes. So while it calls the screen busy, the resting orb looks every 2 seconds which window is in front. Without an overlay or a full-screen app there is still no timer.

**Known limit.** With an overlay on and the taskbar set to hide itself, a maximized window counts as full screen too.

## D53 · Claude's closing words wait for its steps · Accepted · 2026-12-22

“I wrote 10 long sentences about space in a new Notepad tab.” stood in the Reply card while nothing had been written. Claude sends its closing words and its steps in one reply, and the words came first.

**The rule (PRODUCT.md BAR-9).** Words are shown as they arrive only once the reply has an empty entry for steps, device change and tool, and for the search while that is on. All of them are now required and come before the words, so a plain answer still appears word by word. It costs a few more tokens in each reply. If it writes the words first anyway, a plain answer comes in one piece. Not tried with the real Claude (LAPTOP row 153). Other AIs send their words before anybody can know what follows, so they are as before.

## D60 · Better note choice and About me · Accepted · 2026-12-22

The owner approved a plan for a chat window and a better memory (“Yes, build it”). This is its first part. It helps the bar at once. The chat and the suggestions to remember something come later.

**Which notes go along (PRODUCT.md MEMORY-8).** Still at most 5 notes and 600 characters, chosen on this computer without a model. Now all meaningful words of the request count, not only the first 40. “Games” finds “game”, a word that few notes have counts more, “Fortnite” in a note matches the game’s own .exe in front (technical words such as “shipping” and “client” in it don’t count), and one long note no longer ends the list. On 24 made-up notes and 20 made-up requests it finds 22 of the 25 notes a person would expect and adds 7 that they wouldn’t. Before, it found 19 and added 9. The rule was tuned on this same data, so real notes will do worse. A meaning without a shared word, such as “graphics card” for “RTX 4060”, isn’t found.

**About me (MEMORY-11).** One paragraph of up to 600 characters, written on the My notes page only. It goes with every round Claude acts on or answers, as its own untrusted field, never to the planner, reader or researcher. The notes switch turns it off too. It is a separate record in the store, not a long note, because it always goes along and must not push notes out. Like a note it is checked for a few known key shapes and doesn’t mark a task as tainted, because only the owner can write it.

**A better key check.** The check for notes misses GitHub, Google, GitLab, Hugging Face, Stripe, npm and Discord keys, private keys and `password: …`, and About me goes along every time. So `setAbout()` in `app/notes.js` also refuses what the chat’s `takeOut()` finds (D62). A card number and a password without a name still get through.

**Where the page differs from the approved drawing.** The two rows about suggestions aren’t there yet, because nothing suggests anything. **Add** and the line about plain text stayed, so nothing that was on the page got lost; “Don’t write passwords or keys on this page” moved from the end to right under About me. The drawing had no way to save About me: **Discard** and **Save** now appear while it is changed. “Delete all…” deletes the notes and leaves About me.

**Not proved.** Everything was tried with fakes. Real Claude and the real page are LAPTOP rows 160 and 161.

## D61 · A chat window where Claude only answers · Accepted · 2026-12-22

The owner wanted room for long prompts and to go back to old chats. He approved the plan and its drawings (“Yes, build it”). It is built in steps; this is the second. The first is About me and a better choice of notes, the next ones let one message use the PC, search the web, and offer to remember something.

**Two places, two jobs.** The bar does things. The chat answers. It has no switch for the PC yet and no button that does nothing: Claude is told to send the person to the bar for that. The later screens are drawn and approved, and stand under “The chat later” in the prototype.

**Its own Claude.** The role `chat` in a second `ClaudeCode` instance: no picture, no tool, a reply that is one field of words, five minutes. A second instance keeps a chat answer and a task from cancelling each other. The review of the plan found the price: Disconnect on one instance left the other connected. So all instances stand in one list, and connect, disconnect, Stop, the emergency stop, quit and another AI go through it. When a task ends by itself, the chat’s answer goes on.

**Not in the list of tasks.** A chat message has no lease, no steps and no place in the queue. It may run beside a task, so there can be one request more than `queueClaude` says.

**Never in a picture.** The plan’s first version stepped aside once. Aether now asks Windows before and after every picture, because the window can come back from the taskbar at any time. A task still minimizes it, before its input and not before its pictures: Claude can’t see the chat, so it aims at what is behind it. It never does that while the person writes there.

**Kept until deleted.** One file for each chat, protected with Windows. The owner chose that over plain files: any program can read a plain file. No automatic deletion, and at 300 chats a new one is refused instead of dropping the oldest. A file that can’t be opened isn’t renamed or deleted, because a passing problem with the Windows protection would then cost every chat.

**Closing the window stops the answer.** The plan didn’t say. Nothing should go on where nobody can see or stop it. What was written is kept. Another chat can be opened meanwhile; the answer goes on in its own, and a message that fails there waits there.

**Not in this step.** The card before a built-in command such as “open Chrome”: Claude says to use the bar instead, and the card comes with “Use my PC”, because it needs the PC. The approval keys still work while the chat has the keyboard; that rule is part of the same step.

**Not proved.** Everything was tried with fakes, and the page was drawn once without Aether. Real Claude, the time to the first word with 60,000 characters, the real blur, the protection and the pictures are LAPTOP rows 162 to 166.

## D62 · Aether looks for keys before a chat message goes · Accepted · 2026-12-22

People paste whole scripts, and scripts hold keys. `app/chat-secrets.js` looks for shapes on this PC and asks: **Take it out** or **Send anyway**. It uses no model. The pattern for notes (`secretValue` in `app/store.js`) refuses a note and may be strict; this one runs over game scripts, so it wants a digit and a letter in a named value and leaves `password = "opensesame"` alone.

What is kept never holds a match, whatever the person chose, also not in an answer or a title. So a chat can show “[key taken out]” where Claude did get the key. That is on purpose: the file lives longer than the question. It can also hit a harmless value in a script Claude wrote, so a line under the answer says that something was taken out.

## D70 · “Use my PC” in the chat, for one message · Accepted · 2026-12-23

The third step of the approved chat plan. The owner slept while it was built and had said to choose what I would recommend and write it down. He should read this before it is merged, and the plan asks for a security review first.

**Who can start it.** Only the person: the half **Use my PC** of a switch beside **Ask**, for one message, or a click on the card “This needs your PC”. Claude’s reply in Ask got one more field, `pc`, that is true or false. It only shows the card, and the card shows the person’s own sentence, never Claude’s. A start needs a real press in the page (`navigator.userActivation`, checked in the preload) and the keyboard in the chat window (checked by the main process), and the card ignores its first 0.4 seconds in both places. A card lives in memory only and dies when its chat is left.

**The same road as the bar.** The message goes through `ask()` and `run()`, so the queue, the lease, the questions, Stop, Carry on and the task list are the bar’s own. The chat adds one object to the task, `task.chat`, with the pasted text, the answer that goes along and how to report back. It is in memory only.

**What text from outside can’t do.** Claude gets pasted text and its last answer as two untrusted fields. With either, a device change asks even in the first round, **Never** counts as **Only when it matters**, autonomous mode doesn’t apply and Claude can’t ask for a web search. A site counts as named only from a typed message.

**Choices of mine that the plan left open.**

- *A pasted message is never a built-in command.* “close chrome” in a pasted text would run here without a question. So a message with a paste goes to Claude, which must ask as usual. “stop” still stops.
- *The last answer always gets “Leave it out”, not only a pasted one,* and the line names it. The drawing said only “pictures of your screen”, although the answer goes along.
- *A third mark, “screen”.* What came of a task can hold words from a page that was on the screen. An answer written with that in view is named “made from what it saw there”. The plan had only “pasted” and “web”.
- *What came of a task never goes along to the next one.* The script from Ask two messages earlier is what “do the same in door 2” needs, not “Done”.
- *An answer over 8,000 characters stays out* instead of being cut.
- *One at a time.* While the chat’s task works or waits, the chat takes no other message, but it can be read. Closing the window doesn’t end the task, because the bar shows it.
- *The card before a built-in command in Ask* (“open Chrome”) has **Ask Claude** on the left. It wasn’t drawn before.
- *The chat comes back by itself only if the task did nothing at all.* The plan said “no input was sent”, but then it would cover an app that was just opened.
- *The bar’s card is called “From your chat”* and has the bar’s usual words. The drawing had words that Aether can’t write by itself.

**Not in this step.** Web search in Ask and the offers to remember something: D71.

**Changed after three reviews (2026-12-23).** They ran the real code with fakes and found that some of the above didn’t hold.

- *Pasted text belongs to its task.* It stood in one variable for the whole app, and a learned procedure started later took it for typed words. A learned run now clears it. Its Carry on, which repeated the last request, only says where Run is.
- *The window behind the chat* is followed while the chat is open, not only while the bar is. A key or text goes nowhere when that window is gone or was never known. This also holds for the bar.
- *What Claude had no part in stays here.* A chat sends its earlier messages with each question, and so it sent device facts, `type …` texts and a tool server’s answer. Such messages now carry the mark `local` and are left out. The price: “why?” after “battery” means nothing to Claude, and the chat says **Claude doesn’t get this**.
- *A short paste in the box* looked like typed words to Claude. It now goes with `requestPasted`, gets no card and no outline, and stays out of a search. Whether Claude heeds the field was not tried.
- *Stop in the bar ends a chat’s task that waits*, as the plan says. The bar’s own waiting tasks are still held (QUEUE-8). After a pause or a takeover a chat’s task is held too, and the chat is free again.
- *`type that`* goes to Claude, who has the answer it means. A short list of such words decides.
- *Every message needs a real press or key in the page*, not only one for the PC, because `remember …` saves a note.

**Not proved.** Everything was tried with fakes. Only the page was opened for real, in a hidden window without Aether: it draws, a script’s click on the card starts nothing and a mouse press sent to that window does. A real window that steps aside, the keyboard after it, real Claude with the two new fields and whether it sets `pc` at the right moments are LAPTOP rows 170 to 175.

## D71 · Web search in Ask, and “Remember this?” · Accepted · 2026-12-23

The last two steps of the approved chat plan, built while the owner slept, under the same words as D70. He should read this before it is merged.

**Web search.** The chat’s reply got one more field, `lookup`, only while **Let Claude search the web** is on. It holds one short question and comes alone. The chat then asks the role researcher of D30, in the chat’s own Claude instance, so Stop, Disconnect, another AI and the emergency stop end it like any answer. Once for a message, and the answer is what it found. It carries the mark `web`, so it and every later answer that had it in view stay out of tasks (the owner’s choice).

**Links.** The researcher still gives names of sites, never addresses (SEARCH-8). A name becomes a link only when its site was among the addresses Aether saw come back from the search, read from the link field of each result and never from a page’s text. The name must be the site’s registered name (`wikipedia` in en.wikipedia.org), not another part of an address. So Claude can’t write a link. A page can still be one of the results, and someone can register a name that looks like a known one: the link shows the real site. The page of the chat names a link by its place; the main process looks the address up and opens it in the browser, on a real press.

**“Remember this?”** `app/remember.js` is the plan’s fixed rule. Yes keeps a note of the kind `fact`. No keeps a hash with a random value for each refusal, in the new store collection `refusals`.

**Choices of mine that the plan left open.**

- *`look up …` in the chat goes to Claude first*, not straight to the search as in the bar. It costs one more request, but “look up his abilities” then works, because Claude knows who “he” is. If Claude doesn’t ask for a search, there is none.
- *A search is allowed with pasted text in the chat.* The plan says a paste may hold your own instructions, and prompts written elsewhere are pasted. The price: a paste by someone else can talk Claude into a search with words from that chat. The words are shown, and the look for private things (SEARCH-7) applies.
- *The words shown are first Claude’s question, then what was really searched*, as soon as Claude Code reports it.
- *Of a typed message over 4,000 characters only the question goes to the search.* Cutting it would be silent.
- *A search that is refused or fails puts the message back in the box* with the reason, like every failure in the chat.
- *The card isn’t shown after a stopped or broken answer*, or beside “This needs your PC”.
- *The card stays under the newest answer until you answer it*, in its own chat. In other chats it shows only once the window was closed in between, as drawn.
- *The random value stands beside each refusal*, not in one place for all. It is as strong, and nothing can lose it. Neither helps against someone who has the file and guesses the words.
- *Which chats got a card today is kept in the settings file* (chat ids, no words), or a restart would allow three more.
- *One new picture*, `chat-search-none`, for an answer without a search.
- *`remember …` works in Ask*, as the plan says. The first version left it to Claude, who can’t save. It must be one line without a question mark, because “remember what I said about door 2?” is a question for Claude. Sent as Use my PC it still says to type it in the bar.

**What the rule can’t do.** It got the plan’s 24 made-up sentences right, which it was tuned on, and of 20 new ones two showed mistakes that are fixed now (a semicolon before a question, and a link cut at its colon). It knows no names: “I play with Ana” would be offered. After the reviews it also leaves out words for accounts, locks and health, four-digit numbers, someone’s things (“Rahul’s controller”) and sentences given to translate, fix or act out. That costs harmless offers too, such as “I’m making a door system”.

**Not proved.** Fakes only. Whether real Claude asks for a search at the right moments, whether Claude Code’s results hold addresses in a form Aether can read (without them the names show as plain words), and the browser opening are LAPTOP rows 176 to 181.

## D80 · Offers: one yes, one at a time, at a good moment · Accepted · 2026-12-23

The owner wants Aether to offer help by itself. Phase 9 had the start of that, but it would hardly ever have worked on this laptop. This is the first of seven steps: only the rules, tried with a fake clock. Nothing can switch offers on until the question and the switch are built.

**One yes, and an old switch isn't it.** The four switches in the task list are gone and `suggestKinds` is dropped. A single old switch read as a yes to everything would break PROACT-1. Setting `offers` is refused while Aether works, so a click of its own can't be the yes.

**What was wrong.** A look that one pressed key held still used up its turn, for 5 minutes to an hour. A Never was one record in a list that drops its oldest at 1000. The look at the start ran before the saved settings were read, so it never did anything. Only a key held down at that instant counted as typing.

**Ten a day, two of them for warnings.** The numbers in PROACT-4 and PROACT-7 are a guess at what is calm, not measured. If `suggestDaily` is below 10, ordinary offers may use all of it.

**Games by Windows' own list.** It names games that run in a window, which no full-screen check sees. Roblox Studio is on that list and is left out, because the owner works there. A game Windows doesn't know isn't recognized. Where the list can't be read, or Windows isn't in English, nothing is offered.

**Away comes from Electron.** The plan wanted the shell's state 1. `powerMonitor.getSystemIdleState(120)` says idle or locked in one word and needs nothing new in `app/native.js`.

**A full drive warns once a day.** The plan said every 6 hours. Two or three of those would use up both places kept for warnings, and the battery warning would then be refused.

**A damaged store file forgets every Never.** That is STORE-5 for everything Aether keeps. PROACT-4 and PROACT-7 say so. The Offers page (step 3) is the place to tell the person and name the kept copy; nothing tells them yet.

**“A simpler way” is gone.** Its button did nothing. Its old records stay readable, or the whole store file would count as damaged.

**What stays for the next step.** Carry on works only for a task from before a restart, and then asks for its words again. That is how it was; it changes before anybody can switch offers on. (Done in D81.)

## D81 · Offers on screen: a line, a dot and a card · Accepted · 2026-12-23

The second step of D80: offers can be seen, answered and switched on. The owner slept, so these are the choices I would recommend. Everything ran with fakes; nothing was tried in the running app yet.

**The question names only what is built.** The drawing promised a morning brief, warnings and habits. Those follow later, so the question and the switch name a paused task and the usual steps. A yes covers what its words name: whoever adds a kind of offer adds it to these words first (`sentences.hello` in `app/suggest-wiring.js`, the switch in `app/settings.js`, and `offer-hello` in the prototype).

**Carry on is the bar's Carry on.** The fault in D80 had two halves. The offer looked for a row from before a restart, and the task list's Resume sent a task's working text, not the words the person gave. Now each task keeps its own words and whether they were typed (`task.asked`, in memory only). Only the task in front whose words are still there is offered. Spoken words stay spoken, whatever was typed or said to the microphone since (CMD-3). The same goes for Resume in the task list.

**Run it runs.** It said what to type. A click on a card that shows the procedure's name is as much the person's own press as Run beside that name in the task list, so it does the same (LEARN-25). If the owner doesn't want that, `run` in `suggestions()` goes back to a note.

**Leaving a card is Not now.** Another window, Escape, a request or the microphone closes it, and the offer rests a day. Left in the first half second it isn't an answer, so a card nobody could have read isn't lost. The first question is the exception: only No thanks and the cross answer it, because that answer is for good, and a note then says so. One Escape closes the card and the bar, since nobody asked for either. Enter in the empty field does nothing: a yes by Enter would be too easy, and starting the microphone instead was wrong.

**A dot, not a badge that moves.** The dot is 10 DIP, 4 inside the glass, because Windows cuts the window to a circle. Its colours don't follow the light or dark of the glass: at rest nobody knows what is behind the orb. The warning's mark makes it readable without colour. Measured in the real page over made-up light, dark and coloured pictures, the words keep at least 4.9 to 1 at their worst pixel, except the bold title of a card over dark lines of bright text: 4.1 there. That is the glass's own strength (D40), not something this step changed.

**20 seconds after a moment, not at once.** When a task ends or the laptop wakes, the person is about to do something. A look at once would nearly always be held.

**A damaged store file rests offers for a day.** It takes every Never and the day's count with it (D80). The Offers page says so and names the kept copy, for as long as that copy exists.

**Quiet hours are the same two settings as before.** The page has four choices. “No quiet hours” is stored as the same start and end, which every reader already takes as none. Hours chosen there also rest Aether's other notifications, and the page says so.

**The line stays drawn until the orb is back.** When its 8 seconds are over it only stops holding the bar. Drawing the full bar for that moment put the microphone where the arrow had just been. The line also takes the keyboard no more than the orb does, and a click in its first half second counts for nothing.

**The pointer is measured from where the line will be.** It reaches much farther than the orb. A pointer that lies still where the line opens doesn't keep it up either; only one that moved does.

**Usual steps are now recorded.** Checkpoints keep only an AI's steps, so a finished run of a saved procedure left nothing, and that offer could never have come. It now leaves its times and the procedure's id, but no step codes. So an edited or deleted procedure isn't offered again as “the same steps”.

**Carry on takes the task's own words.** A run of a saved procedure had none of its own and stored the request before it, which Resume then sent to the AI. It now has its name, and Carry on, Look again and Try again start it again as Run does, unless it already typed or clicked something (CMD-9).

**Closing the bar keeps a paused task.** Escape and Ctrl + Space cancelled it without a word, although ORB-3 said that it can still be carried on. Now only Stop, the emergency stop, a new request and the age limit end it. That is a change for every pause, not only for offers.

**Quiet after an emergency stop.** The stopped task and the resting orb would have counted as fresh moments, and an offer could have come 25 seconds later.

## D82 · Warnings, next steps and the day in short · Accepted · 2026-12-23

Steps 4 and 5 of D80. The owner slept, so these are the choices I would recommend. Main.js and the pages ran with fakes. Only the Windows calls for the battery, the drive and the protected file ran for real, in a hidden window.

**The question names all of it now.** Nobody had said yes yet, so the words of the question, the switch and the drawings could change without asking anyone twice. They also say what is kept to spot a habit, because that is new and nobody would expect it.

**Windows says it, Aether doesn't look.** The bar's window hears each new percentage and the charger. That needs no timer and no program. The free space has no such message, so it is read at the moments Aether looks anyway, every six hours at most, and again at the click.

**The battery warns once for each time on battery.** The charger or 40% begins a new time. Aether can't know when a time began before it started, so a warning from the last 12 hours counts for it.

**The button opens Windows' page.** No app may turn on Energy saver. The built-in “Save battery” would set a power plan this laptop doesn't have. This laptop turns it on by itself at 30%, so at 20% the button would have been useless. Windows says so in the same call: then there is one plain warning at 10%, with nothing to press.

**A full drive isn't said every day.** After Free up space it rests a week, otherwise three days. It counts anew when another 2 GB are gone, measured in memory, so after a restart only the days count.

**A planned check comes once, not twice.** With offers on, “failed”, “missed” and “waiting” are no longer Windows notifications (SCHED-8). They would have said the same thing at a worse moment. But an offer can stay away: Aether is hidden, it was ignored twice, it has a Never, the day is full, an emergency stop, or a game all evening. A check could then fail for weeks without a word, and nobody was told that a yes costs that. So when no offer comes, the notification does (`needs()`), and only then. An answer counts for the run it was about: Not now used to rest 24 hours, which hid the next failure and brought yesterday's the next morning. An offer names a check for a day only; after that “it should have run at 18:00” no longer helps.

**Run it now opens the list.** Run now has always answered in its row. From a card the person would have seen nothing.

**“Should be over now”.** Claude Code gives one time. A weekly limit can still be on after it. Only that time counts, not words such as “3:45pm”. A request from the chat is left out: the chat says it in its own window, and its words can be pasted. So is a request with a paste from the bar, one while another AI is chosen, and all of it after he deleted his lists.

**The brief is ahead of a paused task.** Its first row says that there is one, and **Carry on** comes as its own offer an hour later at the earliest. It never comes with only the battery and the drive in it, or with only a check that runs every day: that would be the same card each morning, telling him what he planned himself. Closing it is no refusal, so it doesn't use up one of the three in a row. Plan my day writes a list and not a sentence as in the first drawing, because a list stays right with any number of rows.

## D83 · Habits: a code until you say yes · Accepted · 2026-12-23

Step 6 of D80: what the owner asks at about the same time on several days.

**A code first, the words only after a yes.** For three days Aether has to know that two requests were the same, not what they said. The code is made with a random key: a plain hash of a short sentence could be found by guessing. The words are in memory, so after a restart the question waits until he asks the same again.

**In a file of its own.** The store is a readable file and refuses the words of a request (STORE-1). `offers.dat` is protected with Windows, as the chats are. That helps against a copied file, not against a program that runs as the owner.

**What counts.** Only a whole request of his own that ended well. A button's label, a saved procedure, the chat, and a request that was carried on or joined another are left out. So is a request with anything pasted or dropped into the bar: the page says so with the words, because offers never come from pasted text (PROACT-2). Something he pastes every morning is therefore never spotted. Words that Aether puts back in the field count as pasted, because nobody knows any more. He sees the exact words before they are kept. Single words and words such as “scroll down” or “close this window” are left out by a fixed list: as a habit they only nag. The list also costs harmless ones, such as “Spotify” alone.

**The same time is 45 minutes.** Measured from the last time he asked; the offered time is the middle one, rounded to five minutes. Monday to Friday if all three were, Saturday and Sunday if all three were, and the card says which, because he says yes to that too. 23:58 and 0:02 are the same evening.

**Asked at its own time, at most twice.** The question comes only within 45 minutes of the habit's time and once a day. A question about 20:00 at eight in the morning means nothing. After the second Not now it is gone.

**Not now is until the next day.** The plan said 24 hours. A Not now at 9:10 would then have held the habit back at 9:00 the next day, so it would have come every other day.

**A habit keeps its time.** He said yes to 8:10, so the hour between two offers doesn't count for it, only the ten minutes of a warning. With the hour, a brief at 8:00 had taken away every habit until 8:15, and one of two habits ten minutes apart, without a word. The brief waits in the hour before a habit, so that both can be read. A habit within ten minutes of another offer gets one more look.

**Do it is a request by itself.** Words such as “again” would have added it to the request before it (D20).

**Five tries, then it is forgotten.** Without a word: a message about something he ignored five times would be one more thing to ignore. One he used, by Do it or by asking himself, only rests 14 days.

**Spoken stays spoken.** The words keep whether they were said, and Do it asks what heard words ask (CMD-3). A reply to it isn't read aloud, because he clicked.

**Switching off keeps the key.** Without it a Never for a habit would fit nothing any more. Everything else in the file goes. If the settings are lost and the yes with them, the file is emptied at the start as well.


## D90 · The bar stays out of pictures while a task works · Accepted · 2026-12-23

LEASE-8 says that opening the bar never ends a task. Where Windows shows no glass (transparency effects off, or high contrast), it could: the check picture right after a step had the open bar in it, and once the person went back to their app that looked like a changed screen. So on Windows the bar is left out of every picture for as long as a task works, as the chat already is. A watch keeps its own rule (WATCH-7).

**What it costs.** Without the glass, the bar is now also missing from the owner’s own screenshots and recordings during a task. With the glass it already was (D40).

**Not proved.** Fakes only; not tried with transparency effects off on the real screen.

## D91 · Room for what Aether waits for, and a chat that stays warm · Accepted · 2026-12-23

Two rules change after the final review. The owner slept, so these are the choices I would recommend.

**The autonomous label steps aside while Aether waits for you.** AUTO-4 kept it on the pill except during a watch. Beside **Carry on** and Stop it left 42 px for the words, so the person read “Wai…” and not which app Aether waits for (LEASE-9). Without **Carry on** it read “Waiting until you st…”. A shorter label would still have been too long. Stop stays and ends autonomous mode too. With a card open the bar is narrower, so Settings and the chat’s button leave their room to the field, which had none. The generic wait now says “Waiting until you’re in your app…”, which fits. A long app name can still lose its last letters.

**Writing in the chat is a wake.** D18 and WARM-1 named the pill, push-to-talk and speech. A chat stays in front for a long time, so its sign-in check was often over a minute old and its waiting process gone when a message was sent. The page now says at most every 30 seconds that somebody writes, never what. A wake also asks for the sign-in again when the last answer is half a minute old. The check before every request is as strict as before. How many seconds this saves was not measured.

## D92 · A screen that changes by itself makes Claude look again · Accepted · 2026-12-23

Found on the owner's laptop: “write a short shopping list in notepad” planned Ctrl + N and then the text. Notepad was still drawing the new tab when Aether checked the picture once more before typing, so the task ended with “Paused. The target changed.” and an empty page. **Carry on** then asked before every click, as a resumed task does.

Nothing of that step had been sent, so Claude can look again and plan the rest, as it does when nobody can tell which window a step is for (D51). The check itself is as strict as before: no input goes to a picture that changed. It stays the owner's when they clicked or typed meanwhile, when they had said yes to that step, for another AI and for their own workflows, and after three looks in one task, because a page can move for ever.

## D93 · Over one flat colour the glass shows light of its own · Accepted · 2026-12-23

The owner opened the bar over a maximised dark app and said “also u got rid of the liquid glass”. The glass was on. Behind it was one grey (RGB 26, 26, 26), and clear glass over one colour has nothing to bend, so it looked like a plain dark pill. Real glass shows there what light does to it, so this glass now does too.

**Two drawings, one look.** One had all the light in the edge, the other a reflection across the body. From the first come the bevel, the light along the lower inner edge with its split of colours, and the violet beside the bead. From the second come a light on the body and the way to know that something is flat. Its sharp line across the body is left out: it ran behind the words and looked like an old glossy button. So is its grey shade over white pages. A shadow under the bar isn’t possible, because the window ends where the glass does.

**How it decides.** The page already looks at every 16th pixel of the picture to choose light or dark glass. The same pixels say how much of the picture is one colour. From 95% on the light is full, at 75% and below there is none. One number counts for the bar and its card, and it follows slowly. Nothing new is read, kept or sent, and there is no setting and no timer.

**Measured on 2026-12-23** in the real page of the bar, in a hidden browser at 125%, over made-up desktops:

- Over RGB 26 the inner edge at the top goes from about 40 to 150, the lower inner edge from 35 to 190 and the body from 26 to about 50 above the words and 31 in the middle.
- Over a red wallpaper no value of the bar changes by more than 1 of 255, over a busy page by 2.
- The lowest contrast of words and icons is 4.59 to 1, as before, also with the light forced on over everything.
- The graphics card needs the same time as before (0.17 ms for the bar, 1.05 ms with an answer open). The page needs about 0.1 ms more for each picture, and about 0.5 ms with an answer open.

**What the owner may notice.** A page with little text, such as a chat, a code editor or a white document, is mostly one colour and gets part of the light. While such a page scrolls the light slowly rises and falls.

**Not proved.** The owner hasn’t judged this light yet. Not seen on the real screen, on the built-in graphics chip or at other display scales. The solid look, for when there is no picture, keeps its plain rim.

## D100 · In a meeting, the click on Start is the yes to asking Claude · Accepted · 2026-12-23

The owner approved meeting help from its pictures with the words “Yes, build it”. It breaks a rule on purpose: until now every request to Claude followed something the person typed, said or clicked for that request (D3 rule 7, D18). In a meeting, a question that somebody else asks causes one.

**Decision.** The click on **I told them. Start** is the person's yes to these requests, from then until the end of that meeting and never outside it. In return:

- they have their own role with no tool, no picture and no search, and any other field in the reply refuses it, so what others say can only ever become a few lines in a card;
- one at a time, 5 seconds apart, 40 an hour, never twice for the same question;
- always Quick, whatever effort is chosen (an exception to TIER-1 and TIER-3), because a late answer is no use;
- the sign with Stop is on screen all the time, and the start card says each time what is heard and what Claude gets.

**The button says “I told them. Start”** because the window is hidden from the others, so they can't notice it.

**Built a little differently from the plan.** The gap between strip and card is 8 instead of 6, the same as under the bar. When Windows can't hide the window, nothing is asked either, because nobody could read the answer. Five failures of the speech part in a row end the meeting.

## D101 · The notes of a meeting: a chat that can't search and doesn't open by itself · Accepted · 2026-12-23

**Decision.** “Make notes” sends the words once and saves the reply as a new chat. Its first message has the mark `meeting`, in the chat's file. As long as a chat has such a message, Claude isn't offered a web search there and a reply that asks for one is refused, because what other people said would choose what is searched. The person can still search from the bar or another chat with their own words.

**It doesn't open by itself.** The plan said that the notes open as a new chat. They take up to some minutes, and by then the person may type in another window, share the screen or have a task at work. So the card says that they are ready and **Open the notes** opens them. The chat isn't hidden from a shared screen; the meeting's card is.

**Words that wait go early** when the emergency stop is used, another AI is chosen, Claude is disconnected or Aether quits: Claude may not have them any more, or everything has to stop. Gaming mode and the lock screen leave them their 10 minutes.

**40 an hour counts across meetings.** Stop and Start again would otherwise begin a new hour. Only the times are kept, not the questions.

## D102 · What the review of meeting help changed in the approved pictures · Accepted · 2026-12-23

Three reviews tried meeting help with made-up sound, words and windows. Most of what they found was a fault in the code. These points change something the owner had approved, so they are written down and drawn again (`meet-mic`, `meet-nocall`, `meet-notes`, `meet-back`, `meet-failed`).

- **The strip hangs 40 further from the bar.** The bar and the working strip can be 400 wide, not 320, and then lay over Stop.
- **“Microphone only” and “Microphone gone”** in place of longer sentences, so that **Answer this** and Thinking stay in a meeting in one room or after a device was lost.
- **An answer can come back.** The word in the strip is underlined then. Nothing else in the strip had room for a button.
- **A question that failed may be asked again when somebody repeats it.** The plan said never twice in 10 minutes. Without an answer that only left the person alone with it.
- **After 10 minutes the card about notes becomes the card about the end.** It used to go, and the answers with it.

**Left as it is.** Two questions that differ in the one word that matters still count as the same for 10 minutes, as the plan accepted; the card shows which question it answers, and **Answer this** asks anyway. With only the letters twice as large the strip stays one line and **Answer this** is cut short: Windows makes everything larger, not only the letters, and then it fits.
