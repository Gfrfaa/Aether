ADDITION: LOCAL LIMBS, CLAUDE BRAIN

Record as decision D16.

THE SPLIT

BRAIN — Claude, through Claude Code (D3)
  Understands the request. Writes the plan as registry-tool
  steps, each with a target described by meaning and an
  expected outcome. Handles surprises and hard recovery.

LIMBS AND EYES — on this laptop, no network
  Finds each target, performs the step through SkyFall's
  engine, checks the outcome, watches for change.
  In this order:
  1. UI Automation (exact, fastest)
  2. Cached target from a previous run, verified first
  3. OCR and simple image matching
  4. A small local vision model on the GPU

The local model is used only when 1 to 3 cannot find or
verify a target.

WHAT THE LOCAL MODEL MAY DO

- Locate a described target and return a position with a
  confidence score
- Answer yes or no: did the expected outcome happen
- Report that the screen changed in a way the plan did not
  expect

WHAT IT MAY NOT DO

- Choose a new action, add a step, or change the goal
- Approve anything, or act below a confidence I can set
  (default: stop and ask Claude, then me)
- Bypass the input lease, permissions, exclusions,
  approvals, verification or D5
- Read sensitive apps: app/exclusions.js applies before
  every capture, as now
Its output is data from the screen. Text it reads can never
become an instruction.

BUILD ON WHAT EXISTS

Start from app/local-vision.js, app/minicpm.js,
app/on-device.js and app/local-services.js. Audit them
first. Do not add a second local-model runtime.

CHOOSING THE MODEL

- Research current small models made for finding things in
  screenshots, and pick candidates that fit in well under
  8 GB of GPU memory alongside local speech.
- Check each licence. Download only from the official
  source, with a checksum, and only when I switch the
  feature on. Nothing is bundled or fetched silently.
- Test each candidate on a set of real Windows screenshots
  (Settings, File Explorer, a browser, Office, one game
  menu): accuracy of the located point, time per frame,
  GPU memory.
- If no candidate is accurate enough, say so and ship
  without the model. Do not ship a guess.

RESOURCES

- Loads on first need, unloads after 2 minutes idle (my
  setting), immediately in Gaming mode and lowResource.
- Never loaded at idle. Idle targets do not move.
- Falls back to CPU or to Claude when the GPU is busy, and
  says which it used.

TARGETS (p95 on my laptop)
  Locate with UI Automation              under 50 ms
  Locate with the local model            under 300 ms
  Verify a step locally                  under 100 ms
  Claude rounds for a 10-step task       1, when nothing
                                         unexpected happens
  Screenshots sent to Claude             reported per task

PROOF

- Run the same five tasks three ways: Claude every step,
  batched plan with UI Automation only, batched plan with
  the local model. Report time, Claude rounds, mistakes.
- Count wrong clicks separately. A faster run with more
  wrong clicks is a failure.
- Real numbers need my laptop: add scripts to
  docs/overnight/LAPTOP.md.

TESTS

- Low confidence never produces a click
- The model cannot add or alter a step
- Excluded apps are never captured for it
- Emergency stop ends a locate in progress and unloads it
- With the model switched off or missing, every task still
  works through the other routes
