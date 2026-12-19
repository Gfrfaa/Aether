# SKYFALL — PHASE 1C
## Screen capture, multiple monitors, measured optimisation, interface state

Written by the lead session from `01-phase-1.md` (sections 07, 12, 13, 14 and 16). Read `README.md` in this folder first. Its rules do not change.

Measure before optimising (D6). Make one commit per logical change, each with tests. There is no visual redesign in this phase.

## 01 — SCREEN OBSERVATION

Today the bar renderer opens one `getDisplayMedia` stream of the primary display at 24 fps, and frames are drawn and JPEG-encoded on demand (`app/bar.js`, `app/main.js` `media()`, `app/share.js`).

Implement:

- **Lifecycle.**
  - The stream is opened for a task or voice session and released when it ends. Add a test that proves release on every exit path: finish, stop, emergency stop, error, timeout and quit.
  - Nothing captures at idle.
  - Record `capture.open` and `capture.release` spans.
- **Frame deduplication for every provider.** One shared helper hashes each frame once and marks an unchanged frame, so no client re-sends or re-processes it. Today only the Codex and Gemini clients do this, each in its own way. Keep their behaviour and move the logic into the shared helper.
- **Region capture.** A request can name a region on the 0–1000 grid and gets only that crop, at full resolution up to a size limit. The existing `crop` kind is reused.
- **Adaptive quality.** The size and JPEG quality sent to a model are chosen from the model's image limit and the display's size, in one function with tests. Never upscale. Stay within the limits in `01-phase-1.md` section 02 and the vision limits recorded in AUDIT.md §6.
- **Active window.** The foreground window's bounds are available to the capture code (Windows: the existing focus helper), so a task can capture just that window.
- **Sensitive application exclusions.**
  - A list of apps in settings data (not yet a settings page) during whose foreground SkyFall captures nothing and sends no input.
  - A request made while such an app is in front is refused with a plain message.
  - The check runs before every capture and before every input batch.
  - Defaults: common password managers and Windows Security. The match is by executable name on Windows and bundle id on macOS.
  - The list is validated like other settings.

## 02 — MULTIPLE MONITORS AND DPI

Today capture, the overlay and input bounds are primary-display only.

- Add `app/displays.js`: pure functions that map between the model's 0–1000 grid for a *chosen* display, DIP coordinates and physical pixels, for any arrangement of displays. That includes negative origins, mixed scale factors (100%, 125%, 150%, 175%, 200%) and portrait displays. Round-trip tests cover every case.
- **Target display.** The display that holds the foreground window when the request starts. It is fixed for the task. A change of display arrangement still stops the task, as today.
- Capture, the overlay and the input guard bounds use the target display. Level 1 commands are unaffected.
- Keep the primary-only behaviour as the fallback whenever the target display can't be determined.
- Tests use fake `screen` objects. Real mixed-DPI behaviour goes on the laptop list.

## 03 — OPTIMISE WHAT WAS MEASURED

Candidates, each needing a before number from `npm run bench` or CI:

- **Setup's sky animation** (13.7% CPU at setup on Linux software rendering). Pause it when the window is not focused, and after 30 seconds without input. Under reduced motion it already stops.
- **Windows UI Automation helper.** Already measured in CI (AUDIT.md §9). Keep it warm across tasks only if the laptop benchmark shows cold starts matter.
- **`watchActiveWindow`** (200 ms, Windows, whole lifetime). Measure on Windows before touching it.
- **The 35 ms wait before a local command.** Do not remove it without a Windows test that keys are still released.

Optimise one thing per commit. Record before and after numbers in AUDIT.md. If the number does not improve, revert.

## 04 — RESOURCE POLICY

Add `app/resources.js`, a small policy object with modes:

- **idle:** no timers beyond what the OS requires, and no animation.
- **active:** what the current task needs.
- **background:** never takes focus, moves the pointer or shows a window over a full-screen app.
- **gaming:** an optional low-resource setting. When on, or when a full-screen exclusive app is in front on Windows:
  - no proactive checks;
  - no warm helpers;
  - no animation;
  - the bar stays hidden until called;
  - voice stays off unless push-to-talk is used.

Closing SkyFall ends every helper it owns: speech servers, the Windows helpers, the Claude process and the OCR workers. Add one test that lists every child process type and proves each is ended on quit.

## 05 — INTERFACE STATE MODEL

Phase 2 redesigns the interface. Prepare for it without changing how it looks.

- Add `app/ui-state.js`: one pure function from app facts to a presentation state: `idle`, `listening`, `thinking`, `executing`, `speaking`, `awaitingApproval`, `completed`, `error` or `paused`. The app facts are the task state from `app/task.js`, voice, approval pending and the last result.
- Each state carries the small payload a view needs: status text, progress (step n of m), whether stop is available, and the error's recovery options.
- `speaking` exists in the model and is never entered until Phase 3.
- The main process sends this state to the bar on one channel. The existing bar keeps working from its current messages. The new state is sent alongside, and a test proves the two agree for every transition the app makes today.
- Nothing in the execution engine imports UI code.

## 06 — MODULES

Extract from `app/main.js` only where a seam already exists and tests already cover it. Candidates: the capture functions (with the lifecycle work above) and the settings/config functions. Add the regression test first. Do not move the execution core (`execute()`) in this phase.

## 07 — REGRESSION AND REPORT

- `npm run check`, the smoke test and CI on all three systems must be green at the end.
- Update AUDIT.md (measurements), ARCHITECTURE.md (modules), TASKS.md, ROADMAP.md and `docs/overnight/REPORT.md`.
- Stop at the end of Phase 1. Do not start Phase 2.
