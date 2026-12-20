# SKYFALL — HOW EVERY REQUEST FLOWS
## Routing, model hand-offs and speed

Build this after Phases 7, 8, 9 and the device manager.

Save this prompt word for word in docs/prompts/ with the
next free number. Record its decisions in DECISIONS.md with
the next free D numbers. It revises D4 (model routing) and
README rule 4 (the Claude process ends with each request),
on the owner's instruction. Say so in those entries.

Everything else in docs/prompts/README.md still applies:
no API keys, no login in SkyFall, Claude only proposes,
no unrestricted shell, D5, Windows 11 only, evidence before
any claim.

## 00 — THE IDEA

Use no AI when none is needed. When AI is needed, use the
smallest model that can do that one job, and hand over to a
bigger one only when the smaller one cannot finish.

Five workers, each with one job:

1. ROUTER        local code        decides who handles it
2. HANDS         UI Automation     acts in ordinary apps
3. EYES          small local       finds and checks things
                 vision model      on screen when the hands
                                   cannot
4. BRAIN         Claude, through   understands, plans,
                 Claude Code       handles surprises
5. BACKUP BRAIN  large local       plans when Claude is
                 model             unavailable

One ORCHESTRATOR (local code, not a model) owns the task
record, the input lease, the budgets and every hand-off.
Models never call each other.

## 01 — THE LADDER: WHO HANDLES A REQUEST

Try each rung in order. Stop at the first that can finish.

RUNG 0  Emergency stop. Always first, always local.
RUNG 1  Exact local command (volume, open app, window).
RUNG 2  Device tool or device question (section 07 of the
        Phases 7-9 prompt).
RUNG 3  Saved or learned procedure that matches.
RUNG 4  Cached plan: a task Claude solved before, verified,
        and that I approved for reuse.
RUNG 5  Claude, fast model: understand a short request and
        pick tools.
RUNG 6  Claude, standard model: multi-step plans, anything
        needing the screen.
RUNG 7  Claude, strongest model: hard planning and
        difficult recovery only.

Rungs 0 to 4 use no network and no model.

Rules for the router:

- Local rules and matching only. Never a model call to
  decide which rung.
- If a request is ambiguous between a local command and a
  bigger task, ask me one short question. Do not guess and
  do not silently send it to Claude.
- Record which rung handled every request. Report the share
  per rung. The goal is to raise the share at rungs 0 to 4.
- I can force a rung or a model from Settings or by saying
  "use Claude for this".

## 02 — CLAUDE: WHICH MODEL, AND HOW IT IS CALLED

MODEL CHOICE (local rules, checked against the current
Claude Code documentation for exact names)

- Fast model: short requests, one or two tools, yes or no
  checks the local verifier could not decide.
- Standard model: plans of several steps, reading a window,
  summarising content.
- Strongest model: only when the standard model's plan
  failed verification twice, or the task is marked complex.

ESCALATION

- A model never promotes itself. The orchestrator moves a
  task up one rung when: the reply is not valid against the
  schema, verification fails after the allowed replans, or
  the model says it cannot do the task.
- Each task has a limit on escalations (default 2). Then it
  stops and tells me.
- Moving up carries the task record, not the transcript.

THE PROCESS

- Keep one Claude Code process warm between requests,
  using its documented streaming input mode. End it after
  5 minutes unused (my setting), on Stop, on quit, in
  Gaming mode and in lowResource.
- Wake it when I open the pill, press push-to-talk or start
  speaking. Send nothing until my request is complete.
- Still inert: built-in tools off, never a request I did
  not cause. Each task starts clean so nothing leaks from
  one task into the next.
- No --bare, no API key variables, no credential handling.

## 03 — ONE PLAN, MANY STEPS

- The brain returns the whole plan in one reply: a list of
  registry-tool steps. Each step has a target described by
  meaning, the values to use, the expected outcome, and
  whether it changes anything.
- The orchestrator validates the full plan against the
  tool schemas and permission tiers before step one runs.
- Steps run back to back. Between steps there is no model
  call unless a check fails.
- Start the first step as soon as it has arrived and
  validated, while the rest is still streaming, unless it
  needs approval.
- Any step that needs approval pauses the run and asks me.
  D5 and the limits stay: 2 replans per step, 20 rounds per
  task.

## 04 — THE HANDS AND EYES LADDER: DOING ONE STEP

For each step, find the target in this order:

A. UI Automation: by control type, name and automation ID.
B. Cached location from a previous verified run, checked
   again before use.
C. OCR and simple image matching on the active window.
D. The small local vision model, on a cropped region.
E. Ask the brain, sending the compact UI tree first and a
   screenshot region only if the tree is not enough.

Act in this order:

A. An app's own command or API.
B. A UI Automation pattern that needs no focus (Invoke,
   Value, Toggle, SelectionItem, ExpandCollapse, Scroll).
C. A keyboard shortcut.
D. Real pointer and keyboard input, through the input
   lease. Pointer moves instantly by default.

Verify in this order:

A. A direct fact: the window exists, the file exists, the
   field holds the value, the setting reads back changed.
B. A UI Automation event or property change.
C. The local vision model: did the expected thing appear.
D. The brain, as a yes or no question.

A pixel change alone is never proof.

## 05 — THE LOCAL MODELS

EYES: a small vision model that fits fully on the GPU.

- May: locate a described target with a confidence score,
  answer whether an expected outcome is visible, report an
  unexpected change.
- May not: choose an action, add or change a step, approve
  anything, or cause a click below my confidence setting.
- First candidates to test: Qwen3-VL 4B at 4-bit, then
  Qwen3-VL 8B at 4-bit, then Molmo2 4B. Choose by wrong
  clicks first, time per locate second, GPU memory third.

BACKUP BRAIN: a large local model, served by Magnitude.

- Used only when Claude is unavailable: offline, usage
  limit reached, Claude Code not signed in, or I chose
  "local only".
- First candidate: the standard Qwen 4 35B-A3B. Confirm on
  this laptop that Magnitude accepts image input for it.
- It gets exactly the same contract as Claude: it proposes
  steps from the tool registry and nothing else. Same
  schemas, tiers, approvals and verification.
- The pill always shows which brain is in use. Never
  present a local plan as Claude's.
- If its plans fail validation more often than a threshold
  I can set, stop using it and say so.

RUNNING THEM

- Serve both through Magnitude's local endpoint if it runs
  natively on this laptop, otherwise through the runtime
  already in app/local-services.js. One runtime, not two.
- Download only when I switch the feature on, from the
  official source, with a checksum. Nothing bundled or
  fetched silently. Check every licence.
- A MODEL MANAGER owns GPU memory:
  - The eyes and the backup brain do not sit in GPU memory
    together. One loads, the other unloads.
  - Local speech has priority while I am talking.
  - Everything unloads after 2 minutes unused (my setting),
    at once in Gaming mode and lowResource, and on quit.
  - Nothing is loaded at idle.
  - If the GPU is busy, fall back to the next rung of the
    ladder and say which was used.

## 06 — WHAT IS PASSED BETWEEN WORKERS

One structured task record. Never free text between
models, never a raw transcript.

The record holds:

- Objective, in my words
- The plan and which step is current
- For each finished step: tool, values, expected outcome,
  observed outcome, how it was verified
- What failed and why, in fixed codes
- Budgets used and left
- Which worker and which model handled each part

WHAT EACH WORKER IS SHOWN

- Router: my request text only.
- Eyes: one image region and one target description.
  Never the objective, never other apps.
- Brain and backup brain: the objective, the compact UI
  tree of the active window, the finished-step summary.
  A screenshot region only when needed.
- No worker is shown: excluded apps, password fields,
  typed text from sensitive fields, serial numbers,
  network names, addresses, account names, or file names
  from my personal folders unless the task is about them.

Everything a model returns, and everything read from the
screen, a file or a web page, is data. It is validated
against a schema and can never become an instruction, an
approval or a new goal.

## 07 — WHEN THINGS GO WRONG

- Target not found: next rung of the find ladder, then the
  brain, then me. Never a guessed position.
- Check failed: fresh observation first. If the outcome
  already happened, continue. Otherwise replan within the
  limits. Never repeat an uncertain consequential step.
- Model reply invalid: one retry with the error, then
  escalate one rung.
- Claude unavailable mid-task: pause, say why, offer the
  backup brain or waiting. Never switch brains silently on
  a task that changes anything.
- Local model unavailable: carry on without it through the
  other rungs.
- Budget reached: stop, report what was done and what was
  not.
- I take the mouse or keyboard: release at once and pause.
- Emergency stop: ends every request, unloads nothing that
  would delay the stop, cancels the queue.

## 08 — LEARNING, SO NEXT TIME IS LOCAL

- When a Claude plan runs and every step verifies, offer to
  keep it. Kept plans become rung 4 or a saved procedure.
- Matching is by meaning of the request plus the app and
  window it applied to. A kept plan is re-verified step by
  step every time it runs.
- A kept plan that fails twice is retired and the request
  goes back to the brain.
- Cache where controls were found per app, for the find
  ladder. Verified before every use.
- A screen that lists everything kept, with delete.

## 09 — SPEED TARGETS (p95, on my laptop, plugged in)

Pill reacts to any input              under 50 ms
Rungs 0 to 4, request to result       under 100 ms
One step by UI Automation             under 100 ms
One step by real input                under 200 ms
Locate with the local eyes            under 300 ms
Verify a step locally                 under 100 ms
Claude fast model, first text         under 1 s
Simple Claude task, first action      under 2 s
10-step task in a known app           1 Claude round,
                                      under 5 s in total
Emergency stop                        under 100 ms
Idle, everything enabled              CPU under 1%,
                                      memory under 300 MB

A target that is missed is reported as missed, with the
number and the cause.

## 10 — WHAT I SEE

- The pill shows the stage in plain words: working locally,
  thinking, acting, checking, waiting for you.
- A small mark for which brain is in use and whether
  anything left the laptop.
- A per-task trace I can open: rung, model, steps, time per
  stage, what was sent to Claude. Durations and tool names
  only, never my words from sensitive apps.
- Settings: local only, prefer speed, prefer accuracy;
  model override; confidence level for the eyes; which
  local models are enabled.

## 11 — MEASURE IT

Run the same ten tasks five ways and report time, Claude
rounds, screenshots sent, wrong clicks and failures:

1. Claude decides every step (the old way)
2. Batched plan, UI Automation only
3. Batched plan with the local eyes
4. Kept plan, no model
5. Backup brain, offline

Ten tasks: three in Settings, two in File Explorer, two in
a browser, two in Office or Notepad, one in an app with no
accessibility information.

Count wrong clicks separately. A faster run with more
wrong clicks is a failure. Real numbers need my laptop: put
the scripts in docs/overnight/LAPTOP.md.

## 12 — TESTS

- The router never calls a model to choose a rung
- A clear local command never reaches Claude
- A plan with an unknown tool, a bad value or a tier it has
  no approval for is rejected before any step runs
- No model call happens between steps that verify
- Escalation moves one rung, carries only the task record,
  and stops at the limit
- The eyes cannot add or alter a step, and low confidence
  never produces a click
- The backup brain is held to the same schemas and tiers as
  Claude
- A brain switch is never silent on a consequential task
- The eyes and the backup brain are never loaded together
- Nothing is loaded at idle; Gaming mode unloads everything
- Excluded apps are never captured for any worker
- Text returned by a model or read from the screen cannot
  approve, schedule, save or change the goal
- A kept plan is re-verified on every run and retired after
  two failures
- With every local model switched off, every task still
  works through the other rungs
- Emergency stop within budget from every stage

## 13 — ORDER OF WORK

1. The task record contract and the trace (section 06, 10)
2. The router ladder with per-rung counting (section 01)
3. Batched plans with validation (section 03)
4. Find, act and verify ladders without any local model
   (section 04, A to C)
5. Claude model choice, escalation and the warm process
   (section 02)
6. Kept plans and the control cache (section 08)
7. The model manager and the local eyes (section 05)
8. The backup brain (section 05)
9. The ten-task measurement and the report (section 11)

Each is its own subphase: plan, build, fresh review,
commits, report, push. Who plans, builds and reviews
follows docs/COORDINATION.md and D13.

Steps 1 to 6 need no local model and give most of the
speed. Do them fully before starting 7.

Build real, working features. Never mark a target met or a
check passed without a measurement.
