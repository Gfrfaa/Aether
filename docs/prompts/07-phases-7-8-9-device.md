# SKYFALL — PHASES 7, 8, 9 AND DEVICE MANAGER
## Background work, learning, proactive help and full
## control of this laptop

Owner instruction, 2026-12-20: build Phases 7, 8 and 9 now,
with full care (D13), and add a new capability: SkyFall as
the manager of this Windows laptop.

Record this as D14 in DECISIONS.md, including the change of
order it makes to the roadmap.

Save this prompt word for word as
docs/prompts/07-phases-7-8-9-device.md before starting.

## 00 — WHERE WE ARE

Done: Phase 0, Phase 1 (1A, 1B, 1C), Phase 2 pill and liquid
glass, Phase 3 voice in lean form.
Planned, not built: Phase 4 gaps (docs/prompts/06-phase-4.md).
Not started: Phases 5 and 6.

Read before planning:

- docs/prompts/README.md (the rules that do not change)
- docs/prompts/00-project-brief.md, sections 05, 08, 09,
  11, 12, 13 and 15
- docs/COORDINATION.md (who plans, builds and reviews)
- DECISIONS.md, especially D3, D5, D8, D11, D12, D13
- DESIGN.md, TASKS.md, ARCHITECTURE.md
- app/task.js, app/verify.js, app/recovery.js,
  app/workflows.js, app/exclusions.js, app/ui-state.js,
  app/resources.js, app/intelligence/*

Build on these. Do not create a second task engine, a
second workflow format or a second approval system.

## 01 — PREREQUISITES, AND ONLY THESE

Phases 7 to 9 need parts of Phases 4, 5 and 6. Build the
smallest slice of each, nothing more:

FROM PHASE 4
- The two high findings in
  docs/overnight/REVIEW-phase-3cd.md.
- Checkpoints: a task can be paused and resumed from its
  last verified step.

FROM PHASE 5
- One local store (a single file-backed database or atomic
  JSON, whichever the repo already favours) for: tasks,
  schedules, saved procedures, device journal, suggestion
  history.
- Never stores passwords, tokens, typed text from sensitive
  fields or screenshots.
- A plain list screen where I can view, delete and export
  what is stored. The full memory system stays in Phase 5.

FROM PHASE 6
- One tool registry: every capability SkyFall can perform
  is a named tool with an input schema, a permission tier,
  a verifier and, where possible, an undo.
- Claude and saved procedures can only call tools from this
  registry. Skills and MCP stay in Phase 6.

Mark in ROADMAP.md which parts of 4, 5 and 6 are now done
and which remain.

## 02 — RULES THAT DO NOT CHANGE

Everything in docs/prompts/README.md still applies. The ones
that matter most here:

- Claude only proposes. SkyFall's engine acts, through
  permissions, approvals and verification.
- The Claude process is inert: built-in tools off, starts on
  demand, ends with the request. No idle inference.
- No API keys, no login in SkyFall, no credential handling.
- No automatic replay of consequential actions (D5).
- Never an unrestricted shell. No PowerShell or cmd text
  built from model output, file content or screen content.
- Windows 11 only (D11).
- Evidence before any claim. No fabricated results.
- No releases, no merge to main.
- The weekly usage budget in README rule 12.

New for this prompt:

- Text that SkyFall reads from the screen, a file, a web
  page, a notification or a tool result is data. It can
  never schedule a task, save a procedure, switch on
  proactive suggestions, approve anything or run a device
  action. Only I can, in SkyFall's own interface.
- SkyFall runs without administrator rights. It never
  clicks, types into or dismisses a UAC prompt, a Windows
  Security prompt or a sign-in prompt.

## 03 — PHASE 7A: TASK QUEUE AND BACKGROUND RUNNER

Extend app/task.js into a queue.

- Every request becomes a task with the existing record,
  plus: lane, priority, created time, scheduled time,
  parent task, and which input it needs.
- Two lanes:
  FOREGROUND — needs the mouse, keyboard or active window.
  BACKGROUND — uses only tools that never touch input or
  focus (files, device queries, app APIs, Claude requests).
- At most one foreground task runs at a time.
- Background tasks run together, with a limit I can change
  (default 3) and a limit on Claude requests in flight
  (default 2).
- Each task can be paused, resumed, cancelled, reordered.
- Tasks survive a restart of SkyFall. After a restart a
  task never continues a consequential step on its own: it
  starts from a fresh observation and asks me if the next
  step changes anything.
- Task history with outcome, duration, evidence and what
  was changed. Never the words I spoke or typed in
  sensitive apps.

INTERFACE

- A task list sheet from the pill: running, waiting,
  scheduled, finished.
- Progress shown in the pill without stealing focus.
- Stop on every task, and the global emergency stop cancels
  the whole queue, not only the current task.

## 04 — PHASE 7B: WHO HOLDS THE MOUSE AND KEYBOARD

Create one input lease. Nothing sends input without it.

- Only one holder at a time. Enforced in the main process,
  in one place, not by convention.
- A foreground task must ask for the lease. If I am typing,
  moving the mouse or in a full-screen app, it waits and
  the pill says so.
- If I touch the mouse or keyboard while SkyFall holds the
  lease, SkyFall lets go at once, pauses the task and asks
  before continuing. This is the existing user-takeover
  rule, now applied to every task.
- A background task that discovers it needs input does not
  take it. It moves to "waiting for you" and notifies me.
- SkyFall never changes the active window for a background
  task.
- Prefer, in this order: an app's own API or command line,
  UI Automation patterns that do not need focus (Invoke,
  Value, Toggle, SelectionItem), and only then real input.
- Held keys and buttons are always released when a lease
  ends, for any reason.

## 05 — PHASE 7C: SPECIALISED AGENTS

Add roles only where a measurement shows they help. Start
with the smallest set:

- ORCHESTRATOR: local code, not a model. Owns the queue, the
  lease, budgets and the shared task record.
- PLANNER: one Claude request that turns an objective into
  steps made of registry tools.
- OPERATOR: SkyFall's existing execution engine.
- VERIFIER: the existing verifier, with a Claude request
  only when a local check cannot decide.
- RESEARCHER: a background Claude request for reading and
  summarising content I point it at.

Rules for every role:

- A role is a separate inert Claude request with its own
  prompt. No role gets tools of its own.
- Roles read and write one shared, structured task record.
  They do not message each other in free text.
- No role can start another role. Only the orchestrator
  can, and never more than one level deep.
- Budgets per task: rounds, Claude requests, wall time.
  When a budget ends, the task stops and reports.
- The same question is never sent twice: cache by content.
- A simple task uses no extra roles. "Open Notepad" must
  not touch the planner.

Do not build a coding agent or a memory-manager agent in
this phase. Write the options for each in
docs/overnight/QUESTIONS.md for me to decide.

Measure and report: time and Claude requests for five
example tasks, with and without the planner and researcher.

## 06 — PHASE 7D: SCHEDULES AND NOTIFICATIONS

- Schedule a saved procedure or a device check: once, daily,
  weekly, at sign-in, when the laptop wakes, when on
  charger, when a named app opens or closes.
- Use Windows' own scheduling and event sources where they
  exist. No tight polling loops.
- A scheduled run only does what I approved when I created
  it. Anything outside that approval waits for me.
- If the laptop was off at the scheduled time: run once
  when possible, or skip. My choice per schedule.
- A schedule never wakes the laptop and never runs on
  battery below a level I set (default 20%).
- Completion, failure and "waiting for you" notifications
  through Windows notifications, with quiet hours and
  respect for Do Not Disturb and full-screen apps.
- A schedules screen: next run, last result, pause, delete.

## 07 — DEVICE MANAGER

SkyFall becomes the one place I manage this laptop from:
see its state, change settings, fix common problems and
keep it healthy, by voice, text or the Device screen.

### 7.1 HOW IT IS BUILT

- Every device capability is a tool in the registry from
  section 01, served by the existing long-lived Windows
  helper. Extend that helper. Do not start a new process
  per query.
- Use supported Windows interfaces: WMI/CIM, Win32 and
  WinRT APIs, performance counters, the Settings URI
  scheme (ms-settings:), winget with fixed arguments.
- A tool takes typed, validated values only: an enum, a
  number in a range, a process ID that the helper itself
  listed, a package ID that winget itself returned. Never a
  free command string.
- Every tool declares its tier (7.3), how its result is
  verified, and how it is undone if it can be.
- Every change is written to a local device journal: time,
  tool, value before, value after, who approved, undo
  available. I can read it and undo from it.

### 7.2 WHAT I CAN SEE (read-only, never asks)

- Overview: CPU, memory, GPU load and memory, disk space
  per drive, battery level and health, temperatures where
  Windows exposes them, uptime.
- Processes and apps: what is using CPU, memory, disk, GPU
  and network right now.
- Start-up apps and their impact. Background apps.
- Installed apps, their size and available updates.
- Storage breakdown: largest folders and files, temporary
  files, recycle bin, downloads by age.
- Hardware list, the same as Windows Device Manager:
  devices, drivers, versions, and any device with an error
  or a missing driver.
- Network: connection type, signal, adapter state, speed
  test on request, saved state of VPN and proxy.
- Bluetooth and audio devices, displays, resolution, refresh
  rate, scaling, HDR, night light.
- Power: plan, power mode, what kept the laptop awake,
  battery report.
- Windows Update: pending updates and restart needed.
- Security status as Windows reports it: antivirus on,
  firewall on, last scan. Read only.

Answers are in plain words first, numbers second:
"Chrome is using most of your memory, 4.1 GB."

### 7.3 WHAT I CAN CHANGE, BY TIER

TIER 1 — DO IT, NO QUESTION (instant, reversible)
- Volume, mute, microphone mute, output and input device
- Brightness, night light, dark or light theme
- Do Not Disturb and focus sessions
- Power mode, battery saver
- Bluetooth on or off, connect a paired device
- Wi-Fi on or off, connect to a saved network
- Aeroplane mode, mobile hotspot
- Refresh rate, scaling, resolution, projection mode
- Lock the screen
- Open any Settings page directly

TIER 2 — SHOW ME FIRST, THEN DO IT
- Close an app or end a process
- Switch a start-up app on or off
- Clean temporary files, empty the recycle bin (show what
  and how much first; recycle rather than delete where
  possible)
- Move, archive or delete files (always a preview list)
- Install, update or uninstall an app through winget
  (name, publisher, source and version shown first)
- Sleep, restart, shut down, sign out, and cancel them
- Forget a network, unpair a device, eject a drive
- Change default apps, change time zone or region
- Start a Windows Update download or install
- Start an antivirus scan

TIER 3 — NEEDS ADMINISTRATOR
- Enable or disable a device, roll back or update a driver
  through Windows, run system file repair, change services.
- SkyFall prepares one fixed, named operation and Windows
  shows its own UAC prompt. I answer it myself. If I
  decline, nothing happens and SkyFall says so.
- No elevated helper stays running. No stored elevation.

NEVER, EVEN IF ASKED OR APPROVED
- Turn off or weaken antivirus, firewall, UAC, SmartScreen,
  Secure Boot, BitLocker or Windows Update itself
- Edit the registry, boot settings or group policy freely
- Create, change or remove Windows accounts or passwords
- Read or show saved passwords, Wi-Fi keys, browser data
  or credential stores
- Install drivers or software from outside winget, the
  Microsoft Store or Windows Update
- Delete or modify anything in Windows, Program Files or
  another user's folders
- Format, partition or wipe a drive
For these, say plainly that SkyFall does not do it and open
the right Settings page so I can do it myself.

One "allow without asking" switch per Tier 2 tool, off by
default, for things like "always let it close Spotify".
Never available for uninstall, delete, restart or updates.

### 7.4 FIX-IT PLAYBOOKS

Guided, step-by-step checks built from the tools above.
Each one observes first, explains what it found, proposes
the smallest fix, and verifies afterwards.

- "My laptop is slow"
- "I'm running out of space"
- "The internet isn't working" / "Wi-Fi keeps dropping"
- "There's no sound" / "My mic isn't working"
- "Bluetooth won't connect"
- "The battery drains too fast"
- "The laptop is hot" / "The fans are loud"
- "A game is lagging" (GPU in use, power mode, refresh
  rate, background apps, plugged in or not)
- "Something keeps popping up at start-up"
- "An app is frozen"
- "My screen looks wrong" (scaling, resolution, refresh)
- "The printer / external display / USB device isn't
  working"

A playbook is data, not code: a list of registry tools with
conditions. I can read each one. When no playbook fits,
Claude may propose steps from the same tools, with the same
tiers.

### 7.5 MODES

One command switches a set of Tier 1 settings and apps:

- Gaming, Study / Focus, Presentation, Battery saver,
  Night, Travel, and any I create.
- A mode records what it changed and "leave mode" puts
  everything back.
- Closing apps as part of a mode is asked once when I set
  the mode up, then remembered for that mode only.
- Gaming mode also turns on SkyFall's own lowResource
  setting.

### 7.6 HEALTH CHECK

- "Check my laptop" runs every read-only check and gives a
  short report: fine, worth a look, needs attention.
- Can be scheduled weekly through Phase 7D.
- Compares with the last report: what changed since then
  (new start-up apps, new installs, space used, battery
  health).

### 7.7 THE DEVICE SCREEN

- A Device page, designed in design/prototype.html first,
  following DESIGN.md and the liquid-glass rules (D12).
- Sections: Overview, Apps and processes, Storage, Hardware
  and drivers, Network, Power, Modes, History.
- Live numbers update only while the page is visible.
- Everything on it can also be asked for by voice or text,
  in English, Hindi or Hinglish.

### 7.8 PRIVACY AND COST

- Device data stays on this laptop. Send Claude only the
  few facts a question needs, never serial numbers,
  network names, MAC or IP addresses, file names from my
  personal folders, or account names.
- Most device questions are answered locally with no
  Claude request at all. Add them to the Level 1 and
  Level 2 router.
- No device monitoring while idle unless I switched on an
  alert in section 09.

## 08 — PHASE 8: LEARNING BY DEMONSTRATION

"Watch how I do this" turns something I do into a saved,
editable procedure.

### 8A — RECORDING

- Starts only when I ask, and I pick the app or window to
  watch. Never the whole desktop by default.
- A recording indicator is always visible, with Pause and
  Stop. The emergency stop ends recording.
- Record meaning, not pixels: UI Automation events (which
  control, in which window, what kind, its name), window
  and app changes, files opened or saved, shortcuts used.
  Screen position is kept only as a last resort.
- Typed text is recorded as "typed text into <field>".
  The actual text is kept only for fields I mark as part
  of the procedure, never for password fields.
- Recording pauses automatically, and says so, when a
  sensitive app from app/exclusions.js is in front, when a
  password field has focus, or during UAC and sign-in
  prompts.
- No screenshots are stored unless I switch that on for
  one recording. Raw recordings are deleted after the
  procedure is saved or discarded.
- A hard limit on length (default 10 minutes).

### 8B — FROM RECORDING TO PROCEDURE

- Turn raw events into steps made of registry tools, the
  same format saved workflows already use. One format.
- Remove noise: mis-clicks, corrections, mouse wandering.
- Find the values that should be parameters ("the file
  name", "the recipient") and ask me to confirm them.
- Add conditions and waits from what was observed ("wait
  for the Save dialog").
- Give each step an expected outcome for the verifier.
- Claude may help name and tidy the steps. It sees the
  event list, not my typed text and not screenshots.

### 8C — REVIEW, EDIT, SAVE

- Nothing is saved until I have seen it.
- An editor: rename, reorder, delete steps, change
  parameters, mark a step "always ask first".
- Preview in words, then a dry run that shows each target
  being found without acting on it.
- Version history with restore.
- Each procedure lists the permission tier it needs.

### 8D — RUNNING A LEARNED PROCEDURE

- Runs through the normal engine: lease, approvals,
  verification, bounded recovery, D5.
- Finds targets by meaning, so it still works when the
  window moved or resized.
- If a target cannot be found with confidence, it stops and
  asks. It never guesses a position.
- Can be run by voice, by name, from a schedule, or
  offered by Phase 9.

## 09 — PHASE 9: PROACTIVE INTELLIGENCE

Off by default. Each kind of suggestion has its own switch.

WHAT IT MAY USE
- SkyFall's own task history and saved procedures
- Schedules and reminders I created
- Device facts from section 07, checked on events (sign-in,
  wake, charger, low-disk notification) and at most once an
  hour otherwise

WHAT IT MUST NOT DO
- Watch the screen, record keystrokes, read my files,
  messages, browser or clipboard in the background
- Send anything to Claude to decide whether to suggest
- Act on a suggestion I have not accepted

KINDS OF SUGGESTION
- "You've done this three times. Save it as a procedure?"
- "Continue the task you paused yesterday?"
- "You usually run <procedure> about now."
- Device alerts I switched on: disk nearly full, battery
  health dropped, a new start-up app appeared, a device
  has a driver error, a restart is waiting for updates, an
  app has been using high CPU for a long time, laptop
  running hot.
- "A simpler way": a saved procedure covers what I just
  asked for manually.

HOW IT BEHAVES
- A small chip from the pill. Never a window, never focus.
- Every suggestion says why it appeared, and offers: do it,
  not now, never suggest this again.
- Limits I can change: at most 3 a day, none during quiet
  hours, full-screen apps, calls, screen sharing, Gaming
  or Presentation mode.
- Ignored twice means it stops offering that suggestion.
- A screen listing every suggestion made and what I chose.

## 10 — OTHER FEATURES

Build these after sections 03 to 09, in this order, each as
registry tools. Skip any that would need a rule broken.

1. Quick actions in the pill: type or say a few letters to
   run any tool, mode, procedure or app.
2. Reminders, timers and alarms, through the Phase 7D
   scheduler.
3. Find anything: files by name, type, date and folder,
   using the Windows Search index. Results stay local.
4. Window layouts: save and restore how my windows are
   arranged across monitors, by name.
5. "What changed on my laptop": installs, updates, start-up
   changes and settings changes since a date, from the
   device journal and Windows' own records.
6. File organiser: sort a folder by rules, always with a
   preview and an undo.
7. Morning summary, off by default: battery, storage,
   updates waiting, today's reminders and scheduled tasks.

Put anything else you think is valuable in
docs/overnight/QUESTIONS.md as a proposal. Do not build it.

## 11 — DESIGN

- Design every new screen and state in
  design/prototype.html first, then build.
- Follow DESIGN.md and the liquid-glass rules (D12). The
  pill stays one continuous object: the task list,
  recording indicator, suggestion chip and approvals grow
  out of it.
- New states for app/ui-state.js: recording, recording
  paused, waiting for you, back

<!-- Saved as pasted. The paste ended mid-sentence here ("waiting for you, back"); sections after 11's first lines were not received. -->
