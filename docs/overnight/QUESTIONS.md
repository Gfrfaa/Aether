# Questions waiting for the owner

Each entry gives the options, a recommendation and the safe, reversible choice taken meanwhile.

## Q1 · How Claude gets the screenshot and returns steps

**Background.** The docs don't describe the stdin format of `claude -p --input-format stream-json`, or whether it accepts an image.

**Options.**

- (a) No tools: Claude returns JSON steps via `--json-schema`, and the image goes over stdin stream-json.
- (b) An MCP server run by Aether that exposes a `desktop` tool and a `screenshot` tool.

**Recommendation.** (a). It has the smallest surface and gives Claude no tools at all.

**Taken meanwhile.** (a), with a text-only fallback that says Claude could not see the screen. `scripts/claude-probe.js` on your laptop will confirm the image path.

## Q2 · `--bare` may become the default for `claude -p`

**Background.** The docs say it will, and bare mode ignores the subscription sign-in. No opt-out is documented.

**Taken meanwhile.** Aether never passes `--bare`, strips `CLAUDE_CODE_SIMPLE`, and stops with a plain message if a run isn't on the subscription. If the default changes, Claude requests will stop working rather than bill an API key. Nothing needs deciding now.

## Q3 · Should Aether's duplicate-prevention also stop other providers' steps?

**Background.** D5's task rule refuses every input step after an input step ends `unverified`. The verifier can't read field values yet, so typing often ends `unverified`. Enforced for every AI, it would stop each existing provider's "type, then press Enter" (test/windows-handover.test.js shows it).

**Options.**

- (a) Claude only. Other providers keep their existing guard rules; the record is only bookkeeping for them.
- (b) All providers, once the Windows helper can read field values, so typing is verifiable.
- (c) All providers now.

**Recommendation.** (b): enforce for every provider once the Windows helper can read the focused field's value.

**Taken meanwhile.** (a). It is one switch in `app/main.js` (`enforce`), so widening it later is a one-line change with its tests.

## Q4 · Spoken "stop" on the OpenAI Realtime voice path

**Background.** With an OpenAI Realtime key, audio goes straight to OpenAI and Aether gets no transcript, so it can't recognise a spoken "stop" locally. A fix was built: ask OpenAI for input transcription and hold each voice action until the transcript arrives.

**Why it was reverted** (`1cb23ee`, reverted). The transcription is billed extra, and every voice action waited up to 2 seconds.

**Options.**

- (a) Leave as is. Spoken "stop" on this path still interrupts the task, because speech onset already cancels, but the word also goes to the model. Esc, the Stop button and Ctrl+Alt+Shift+S always work.
- (b) Turn the fix on, with the cost and delay.
- (c) Run local Whisper beside Realtime just for stop words.

**Recommendation.** (a) for now. You use Claude, which handles spoken stop locally.

**Taken meanwhile.** (a).

## Questions from the plan for Phases 7, 8, 9 and the Device Manager

From [08-plan-7-8-9-device.md](../prompts/08-plan-7-8-9-device.md), 2026-12-20. Each has a default the builders follow until you say otherwise. The three that matter most are Q5, Q7 and Q9.

## Q5 · The end of your prompt did not arrive

**Background.** [07-phases-7-8-9-device.md](../prompts/07-phases-7-8-9-device.md) stops in section 11 at "waiting for you, back". The rest of the new states and any later sections (order, testing, reporting) are missing.

**Recommendation.** Paste the text from section 11 onwards again.

**Taken meanwhile.** The new states are `recording`, `recording paused` and `waiting for you`; a fourth, for work in the background, is assumed. Order, tests and reports follow the plan and the standing rules. Phase 9 (2026-12-20): the "suggestion chip grown from the pill" in section 11 is, for now, rows at the top of the task list plus a generic Windows notification with no buttons whose click opens the list (coordinator's slice); the pill gains no new state. A chip can replace the notification later without changing the rules (PRODUCT PROACT-1 to PROACT-12).

## Q6 · One Windows helper or two

**Background.** You asked to extend the existing long-lived helper and not start a process per query. That helper answers UI Automation requests in order, and input deadlines depend on its speed. A WMI or driver query can take seconds.

**Options.**

- (a) One process for both.
- (b) The same helper code and protocol, with a second long-lived instance for device queries. Never a process per query.

**Recommendation.** (b). It keeps a slow device query from delaying a takeover or target check.

**Taken meanwhile.** (b), built so that merging into one process is a small change.

## Q7 · Settings Windows gives no supported way to change

**Background.** Night light, dark or light theme, Do Not Disturb, focus sessions, display scaling, aeroplane mode and default apps have no supported interface, as far as the planner knows; the builder confirms each on the laptop. The ways around it are undocumented registry values (your never list forbids free registry edits) or clicking through the Settings app.

**Options.**

- (a) Open the exact Settings page and say what to switch.
- (b) Drive the Settings app with UI Automation, through the lease, so it takes the foreground.
- (c) Write the undocumented registry values.

**Recommendation.** (a) now, (b) later per setting after a laptop check. Never (c).

**Taken meanwhile.** (a).

## Q8 · "Tier 1, no question" when Claude chose the action

**Background.** Tier 1 includes Wi-Fi off, hotspot on, connecting to a network and projection mode. If Claude proposes one after reading a web page or a file, hidden text there could be the real author.

**Options.**

- (a) Never ask for Tier 1.
- (b) No question when your own words map to the tool locally, or Claude proposes it in a task that has read no outside text; one question otherwise.

**Recommendation.** (b).

**Taken meanwhile.** (b).

## Q9 · What a schedule may do with nobody there

**Background.** "A scheduled run only does what I approved when I created it" meets the existing rule that no timer can approve an action.

**Options.**

- (a) Anything approved at creation runs.
- (b) Read-only and Tier 1 tools, plus Tier 2 tools you named at creation with fixed values, run. Uninstall, delete, restart, updates and any step that pays, sends, deletes, runs or agrees always wait for you. A procedure that needs the mouse or keyboard waits for you to press "Run now".
- (c) As (b), but mouse and keyboard procedures may start when you are idle.

**Recommendation.** (b).

**Taken meanwhile.** (b).

## Q10 · "Change services" under Tier 3

**Background.** A free choice of service could stop Defender, the firewall or Windows Update, which the never list forbids.

**Options.**

- (a) No service tool.
- (b) Restart only, for a short fixed list (print spooler, audio, Bluetooth support, WLAN AutoConfig). No stop, disable or start-type change.

**Recommendation.** (b).

**Taken meanwhile.** (b), built last with the rest of Tier 3.

## Q11 · May Claude's opinion count as verification

**Background.** The verifier role would ask Claude when a local check cannot decide. Phase 4 decided that a model's words never raise a verdict.

**Options.**

- (a) Claude's yes makes a step verified.
- (b) Claude's answer can only lower confidence or add a note ("Claude thinks this worked"); the verdict and the D5 lock stay Aether's.

**Recommendation.** (b).

**Taken meanwhile.** (b).

## Q12 · How often a learned procedure asks

**Background.** Today every step of a saved workflow asks first. A ten-step learned procedure would ask ten times; your prompt lets you mark single steps "always ask first", which implies the rest do not.

**Options.**

- (a) Keep asking at every input step.
- (b) One review of the whole procedure with its values at the start of each run; costly steps and marked steps still ask one by one.

**Recommendation.** (b), since you saw and saved every step yourself. It changes a mandatory review, so it needs your yes.

**Taken meanwhile.** (a).

## Q13 · Switching a start-up app on or off

**Background.** Task Manager does this by writing an undocumented value under your own user's registry key. Machine-wide entries need administrator.

**Options.**

- (a) Open Settings → Apps → Startup.
- (b) Write that one fixed value for your user's entries only, journaled and undoable, after a laptop check.

**Recommendation.** (a) first; (b) if you want it.

**Taken meanwhile.** (a).

## Q14 · Typed text in a recording

**Background.** You mark which fields belong to the procedure at review, after recording. Keeping "the actual text" for those would mean holding everything typed until then.

**Options.**

- (a) Hold typed text in memory until review.
- (b) Never capture characters. At review a field you mark becomes a parameter, and you type its default value then.

**Recommendation.** (b).

**Taken meanwhile.** (b).

## Q15 · Knowing you are in a call or sharing your screen

**Background.** Windows reports presentation mode and full-screen apps. It does not reliably report a call or a shared screen; "the microphone or camera is in use by another app" is the nearest sign.

**Recommendation.** Treat microphone or camera in use as a call, and hold suggestions whenever the answer is unknown.

**Taken meanwhile.** That.

## Q16 · What the researcher may read

**Background.** Reading "content I point it at" sends that content to Claude. Fetching a web page would also be a new network destination for Aether.

**Options.**

- (a) Text you paste or a file you pick in a file dialog, with a size cap.
- (b) Also web pages Aether fetches itself.

**Recommendation.** (a). Its reply is text only and can never become steps.

**Taken meanwhile.** (a).

## Q17 · Speed test

**Background.** A speed test sends traffic to a server. Aether has no such destination today.

**Options.**

- (a) Leave it out and show link speed and signal.
- (b) Open a speed-test site in your browser.
- (c) Build one against a named server.

**Recommendation.** (b).

**Taken meanwhile.** (a).

## Q18 · winget agreements and installers that ask for administrator

**Background.** winget needs source and licence agreements accepted, and many installers raise Windows' own prompt.

**Recommendation.** Show the agreement link in the preview and pass the accept flags only after you approve that install. If an installer raises the administrator prompt, you answer it; Aether does not touch it and reports the result afterwards.

**Taken meanwhile.** That.

## Q19 · Windows Task Scheduler

**Background.** "Use Windows' own scheduling" could mean entries in Task Scheduler that start Aether. That is a new thing left on your system.

**Options.**

- (a) Schedules run only while Aether is running (it starts at sign-in), using Windows' wake, charger and unlock events.
- (b) Also register Task Scheduler entries.

**Recommendation.** (a).

**Taken meanwhile.** (a).

## Q20 · Longer procedures

**Background.** Saved workflows stop at 8 steps. Learned procedures and playbooks need more.

**Recommendation.** 40 steps for version 2 procedures; the old format keeps 8.

**Taken meanwhile.** 40.

## Q21 · The words of your requests in task history

**Background.** History is easier to read with the request's own words ("clean my downloads"), but those are words you typed or said.

**Options.**

- (a) Store the request's words, as given to Aether.
- (b) Store only tool names and outcomes.

**Recommendation.** (a), with private sessions left to Phase 5, and never text typed into other apps.

**Taken meanwhile.** (b).

## Q22 · Codex's files while Codex is out of usage

**Background.** `app/controls/windows.js`, `app/native.js` and the Windows UI belong to Codex. This work must change them.

**Recommendation.** Claude edits them with Opus, says so in the coordination log, and the Windows checks stay open in LAPTOP.md.

**Taken meanwhile.** That.

## Q23 · One Claude round for a ten-step task (D16)

**Background.** A batch holds at most 8 steps today, and each round begins with a fresh look. D16 asks for one round for ten steps. It also says low confidence should "stop and ask Claude", but screenshots to Claude stay off until your laptop probe says "Image seen: yes".

**Recommendation.** Raise the cap to 20 steps for plans whose every step has a target by meaning and an expected outcome; every step is still located and checked on the laptop, and an unverified input step still stops the batch (D5). Until the probe passes, low confidence asks you directly and Claude gets words only.

**Taken meanwhile.** That.

## Q24 · Choosing the local model

**Background.** The candidates must be measured on your own screenshots and your GPU. That cannot be done from the cloud machine, and nothing is downloaded until you switch the feature on.

**Recommendation.** The builder writes a comparison (licence, official source, size, checksum) and the laptop scripts; you run them; the model ships only if it is accurate enough. Until then routes 1 to 3 work and route 4 says "no model chosen yet".

**Taken meanwhile.** That.

## Q25 · Does your own request wait for you to stop typing?

**Background.** Section 04 of the Phases 7 to 9 prompt says a foreground task asks for the lease and waits while you type, move the mouse or have a full-screen app in front. The builder kept today's rule for your own request: it doesn't wait, typing while it works is a takeover, and a full-screen app never holds back a command you asked for. The wait (0.4 seconds of quiet in a row, LEASE-3) is wired for queued tasks (7A) only. Found in the T1 and T3 review.

**Recommendation.** Keep it. You just asked, so waiting for you to stop typing would mostly wait for the words you typed to Aether; a takeover already stops it the moment you type into another app.

**Overtaken.** On 2026-12-22 you asked that only Stop ends a task. On Windows Aether now waits for your hands before each input ([D31](../../DECISIONS.md)).

**Taken meanwhile.** That.

## Q26 · An open approval question and the lease

**Background.** A batch keeps the lease while an approval question waits for you. With one holder at a time that is harmless now. In 7A a queued task, and the bar giving the keyboard back, would be refused for as long as the question waits, and the plan's S6 wants the lease released while a Tier 3 question may be up.

**Recommendation.** When 7A adds holders that wait, release the lease while a question is open and acquire it again, with the same checks, after you answer.

**Taken meanwhile.** Nothing changes until 7A.

## Q27 · More roles: researcher, coding agent, memory manager

**Background.** 7C built three roles inside one task's request (PRODUCT.md ROLE-1 to ROLE-8): a planner that writes an outline in words, the existing Claude round (the doer, the only one that proposes steps) and a checker that gives an opinion as a note (removed on 2026-12-22, D26). Your prompt asks for the coding-agent and memory-manager options to be written here, not built; the plan also names a researcher. Nothing is measured yet (LAPTOP row 32).

**Options.**

- Researcher: (a) none; (b) a background request that reads and summarises only a file or page you point it at, in words with no step field, shown to you and never passed to the doer; (c) as (b), and the summary is passed to the doer as untrusted data.
- Coding agent: (a) none; (b) Claude Code in a separate, disposable folder with its own file tools, started only by you for one task, never with the desktop lease, and its changes shown as a diff you accept; (c) Claude Code on your real folders.
- Memory manager: (a) none (today: saved preferences you write yourself); (b) a request that proposes a short note to keep after a task, kept only when you press Save in Settings; (c) notes kept automatically.

**Recommendation.** Researcher (b) once row 31 shows the planner is worth its request; coding agent (a) for now, (b) at most, since it gives a model tools of its own, which every rule so far refuses; memory manager (b), never (c).

**Taken meanwhile.** (a) for all three.

## Q28 · Schedule approval in the task sheet

**Background.** 7D's **Schedule** button is in the bar's task sheet. AGENTS.md says to keep approval separate from the bar, and the review window is where every other approval happens. Today that is acceptable only because a schedule can run unattended no more than read-only checks and the Tier 2 tools you name, and no Tier 2 tool exists yet.

**Options.**

- (a) Keep the task-sheet button for everything.
- (b) Keep it for read-only checks; move the approval of any schedule that names a Tier 2 tool, or runs a saved procedure with Tier 2 background steps, to the review window, with the same hash, before such a procedure can be scheduled.
- (c) Move every schedule approval to the review window.

**Recommendation.** (b). It must be built before the first Tier 2 background tool is registered, since the parser already accepts `allowing <tool>`.

**Taken meanwhile.** (a), with SECURITY.md noting that (b) is a precondition for Tier 2 schedules.

**Built (A1, 2026-12-20).** (b), slightly stricter: only a schedule whose every tool only reads keeps the task-sheet button; anything else (Tier 1 included) is approved in the review window with the same hash (PRODUCT SCHEDASK-1 to 3).

## Q29 · An autonomous mode that works without asking (owner, 2026-12-20)

The owner asked: "add an autonomous mode where it works without asking me." Not built: prompt 15 allows no new features until steps 1 to 7 are done, and it collides with the standing rules (mandatory reviews stay; no timer, model reply or synthetic event can approve; no automatic replay of clicks or typing; D5).

Proposed design for the owner to accept, change or refuse:

- **Only the person turns it on**, by typing it, for one named task or for a time they choose (for example 30 minutes), with a visible always-on indicator and Stop that ends it at once. It ends on its own at the limit, on sleep, on restart and on any takeover.
- **What it may do without a question:** reads, Tier 1 changes, and steps in the person's own saved procedures and playbooks that they listed when turning it on.
- **What it never skips, in any mode:** Tier 2 and Tier 3 operations, send, delete, pay and sign-in type steps, passwords, UAC and Windows Security, anything marked last-resort, an ambiguous target, an unexpected window, the emergency stop, and the NEVER-list.
- **Safety:** each step is still checked, located and rechecked just before input; the first failure stops it; nothing is retried; every step goes in the journal; text from the screen, files or the web can never turn it on or widen it.
- Slot: after the build is proven on the laptop, with its own prompt, review and laptop row.

### Q29 owner answer, 2026-12-20

"I want autonomous mode to not ask me for permission unless absolutely absolutely necessary, not some small thing like accessing an app or writing an email or downloading something."

Accepted as the direction. Updated design, for the owner to confirm once:
- **No question in autonomous mode:** opening and using apps, reading, drafting and saving (including writing an email as a draft), downloading a file to the Downloads folder without running it, Tier 1 changes, steps from the person's own procedures and playbooks, and anything reversible that stays on this computer.
- **Still asks, always ("absolutely necessary"):** sending anything to another person or service (send the email, post, submit a form), spending money, deleting or overwriting files that cannot be recovered, running a downloaded installer or any software install outside winget, the Store or Windows Update, passwords, sign-in, UAC and Windows Security, Tier 2 power operations (restart, shut down, sign out), Tier 3 admin operations, last-resort or ambiguous targets, an unexpected window, and the NEVER-list. These cannot be turned off, because they are the hard rules (consent, no automatic approval, D5).
- Stays: only the person turns it on, with a visible indicator, a time limit, Stop, and a journal of everything it did; text from the screen, files or the web can never turn it on or widen it.
- Build slot: first new feature after the laptop results (prompt 15, step 8), with its own prompt, review and laptop row.

## Voice, owner feedback 2026-12-20

"It mishears me and the voice is slow." Plan: add a voice check to the laptop kit that records a few of the owner's phrases and times the whole path (end of speech to text on screen, and to first spoken word), run `scripts/voice-measure.js` on the owner's recordings for `base`, `small` and `medium`, then pick the model and fix the slow step from the numbers (D22). No accuracy or speed claim before it is measured.

### Q29 owner update, 2026-12-20 (second message)

"Let it send stuff to other people. It can't spend money, it can't delete stuff, it can download, it can sign in, it can't shut down and etc., yes, retry and let it."

Applied to the autonomous-mode design:
- **Allowed without a question:** sending to other people (email, messages, posts, forms), downloading (not running installers), plus everything in the earlier allowed list. Each send goes in the journal with the recipient name and a time, never the body, and the person can set a cap per run.
- **Never, in any mode:** spending money; deleting or overwriting what cannot be recovered; shutting down, restarting, signing out; installs outside winget, the Store or Windows Update; Tier 3 admin operations; the NEVER-list.
- **Sign-in (needs the owner's confirmation):** the app can use apps and sites the person is already signed in to and can open a sign-in page. It cannot type or store passwords, read saved passwords, or click UAC, Windows Security or sign-in prompts: that is the owner's own rule from the Phases 7 to 9 prompt. Say so if this is to change, knowing that any password the app typed would pass through its helpers and logs.
- **Retry (needs the owner's confirmation):** AGENTS.md says no automatic retries of clicks or typing. Proposed: it may re-read the screen, re-locate a target and re-plan with Claude after a failure, and retry read-only steps, but never repeats a click, a keystroke or a send by itself, because a repeat could double-send or double-click something real.

### Q29 decided, 2026-12-20

The owner confirmed both open points ("Yes"): (1) sign-in stays as proposed: the app uses what the person is already signed in to and may open a sign-in page, but never types or stores passwords and never clicks UAC, Windows Security or sign-in prompts; (2) retry stays as proposed: it may re-read the screen, locate again, re-plan with Claude and retry read-only steps, but never repeats a click, keystroke or send by itself. Q29 is decided. Build slot: first new feature after the laptop results, with its own prompt, review and laptop row.

**Built 2026-12-20:** `app/autonomy.js` and its wiring, PRODUCT.md AUTO-1 to AUTO-9, LAPTOP.md rows 98 to 101. Untested on Windows.

### Q29 owner choice, 2026-12-21: Tier 2 in autonomous mode

The owner, after the laptop results: "auto mode and the app permission isn't there, like give it tier 3 access", then "then tier 2", then "make it built in". Tier 3 stays asking (the hard rules). Decided for Tier 2, while autonomous mode is on:
- **Without the question:** closing one ordinary app through the existing Tier 2 close plan (still planned, rechecked by process id, start time and program, and journalled; the run's record names the app, never a window title or path), and server tools the person already marked read-only (already so in every mode, MCP-8).
- **Still always asks:** restart, shut down, sign out, sleep, emptying the Recycle Bin, cleaning temp files, ending a process, forgetting a network, every other server tool, every Tier 3 operation, Aether itself, Windows and security programs, excluded apps, an app with more than one window, and everything on the existing always-ask list.
- **Built 2026-12-21:** PRODUCT.md AUTO-10, `autonomy.decideTier2()`, `tier2.planned()`, LAPTOP.md row 107. Untested on Windows.

## Q30 · Make the proactive part like Claude Duet (owner, 2026-12-20)

Source: third-party coverage of Anthropic's Claude Duet research preview (Oct 2026), not a primary page: it checks connected apps every few hours, sends a morning brief, does background work in the cloud, and asks before it sends, pays, signs or deletes.

Proposed Aether version, local on the owner's PC (nothing built yet; slot after the laptop results):
1. **Morning brief:** one local summary at a time the owner picks (7D scheduler, read-only): what ran overnight, failed or waiting tasks, device health (disk, battery, updates pending), what changed in the journal, suggestions waiting. Claude may word it from Aether's own codes and counts only, never screen text.
2. **Check-ins every few hours:** the 7D scheduler runs read-only checks and raises at most the existing 3 suggestions a day, same quiet rules and holds.
3. **Background work:** the existing queue and autonomous mode (Q29), started by the owner.
4. **Connected apps (mail, calendar, chat):** NOT included yet. They need the MCP client (Phase 6, not built), a per-app review, a new destination in SECURITY, and a rule that text from mail or chat is data and can never schedule, enable or approve anything. Decision needed from the owner.
5. **Asks before sending, paying, signing, deleting** applies except as the owner relaxed it in Q29.

### Q30 clarified by the owner, 2026-12-20

"Like it asks me stuff to do basically for tasks I gave, like if it wants to improve something."

So the wanted behaviour is a follow-up offer after a task the person gave: when a task finishes, Aether may offer one improvement or next step ("I could also tidy these notes. Want that?").
Design, for the owner to accept:
- Claude's final reply for a task may carry one optional short offer (a sentence of plain text in a fixed field). It is shown as a suggestion with Do it / Not now / Never. Limit: one offer per finished task, shown only right after the task, never while the person is typing, same rate limits and quiet rules as other suggestions.
- It never runs by itself. "Do it" is the person's click and starts a NEW request in the normal path: plan validated, registry check, locator, approvals (or autonomous mode only if the person already turned it on).
- The offer text is model output, so it can't approve anything, can't pick a tier, and is shown as plain text only (no links or markup). "Never" for a kind of offer is remembered.
- Build slot: after the laptop results, with its own prompt, review and laptop row. Uses the Phase 9 suggestion code.
