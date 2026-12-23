// What the interface should show, as one plain value. It is pure: it reads
// facts the main process already has and returns a presentation state with the
// small payload a view needs. It never sends anything, never touches a window
// and is never imported by the execution engine. Phase 2 draws from it; until
// then the bar keeps working from its own messages, and `bar` below says which
// of the bar's modes each state corresponds to, so the two can be checked
// against each other for every transition the app makes today.
//
// Facts (all optional):
//   task      the snapshot from app/task.js (`Task#snapshot()`), or null
//   voice     a voice session is on
//   heard     words have been heard in the current voice session
//   approval  a review is waiting for the person (the bar's "review" true)
//   busy      a request is in progress (the bar's "busy" true)
//   executing the engine is sending input or recording (main.js `executing`)
//   recording a screen recording is in progress (the bar's "record")
//   result    how the last request ended: { kind, text?, notice? }, kind one
//             of done, reply, paused, missed, notice, note
//   error     the result on screen is a problem, not information
//   text      the status text the bar shows (passed through, never built)
//   total     how many steps the whole plan has, when it was known before the
//             first one ran
//   counted   the steps are counted, but how many there will be isn't known
//   step      which step is being worked on, when the caller knows it before
//             the task has recorded it
//   speaking  Aether is speaking (Phase 3; never true before then)
//   watch     the person is showing Aether how they do something (Phase
//             8A, app/record/session.js): "choosing" (waiting for the
//             window to watch), "recording" or "paused"
//
// Precedence, first match wins:
//   1. approval pending, or task WAITING_FOR_APPROVAL  -> awaitingApproval
//   1a. watch "choosing" or "recording"                -> recording
//       watch "paused"                                 -> recordingPaused
//   2. speaking: true                                  -> speaking
//   3. executing or recording, or task EXECUTING,
//      VERIFYING or RECOVERING                         -> executing
//   4. task PAUSED, or result kind "paused"            -> paused
//   5. busy, or task CREATED or PLANNING               -> thinking
//   6. error showing (result kind "notice")            -> error
//      or task FAILED with no result yet             -> error
//   7. result kind "done" or "reply"                   -> completed
//   8. result kind "missed" or "note" (a hint)         -> idle
//   9. voice on                                        -> listening
//  10. otherwise                                       -> idle
// A recording of the person (LEARN-3) beats everything but a review: its
// indicator stays on screen for as long as it lasts, paused or not.
// So approval beats executing (input waits for the person), executing beats
// paused (a takeover is only a pause once input has stopped), a pause after a
// takeover beats a stale error, and an error beats idle and listening. A
// notice that is not an error (an update offer, a setting explained) leaves
// the state idle or listening. "missed" and "note" are hints, not endings:
// idle with the hint as text, even with voice on, as the bar shows them for
// five seconds before it listens again. The caller drops
// `result` when the bar does (two seconds after "done", five after a hint).

const presentation = Object.freeze([
  "idle",
  "listening",
  "thinking",
  "executing",
  "speaking",
  "awaitingApproval",
  "completed",
  "error",
  "paused",
  "recording",
  "recordingPaused",
]);
const results = Object.freeze([
  "done",
  "reply",
  "paused",
  "missed",
  "notice",
  "note",
]);
const executingTask = new Set(["EXECUTING", "VERIFYING", "RECOVERING"]);
const thinkingTask = new Set(["CREATED", "PLANNING"]);
// States in which the bar offers Stop whatever else is on. With voice or a
// request in progress, Stop is offered in every state, as the bar does.
const stoppable = new Set([
  "listening",
  "thinking",
  "executing",
  "speaking",
  "awaitingApproval",
  "recording",
  "recordingPaused",
]);

// The acts behind the bar's notice buttons (main.js `ipcMain.on("next")`,
// app/trouble.js, app/bar.js `notice`) as recovery ids. Acts that are not a
// way back from a problem (update and daily-check answers) are left out.
function recoveryId(act) {
  if (typeof act !== "string") return null;
  if (act === "retry") return "retry";
  if (act === "carry") return "carryOn";
  if (act === "listen") return "listen";
  if (act === "mic") return "microphone";
  if (act === "dismiss" || act === "stop") return "dismiss";
  if (act === "settings" || act.startsWith("setup:")) return "openSettings";
  return null;
}
// In the order the buttons appear: left, then right.
function recovery(notice) {
  if (!notice || typeof notice !== "object") return [];
  const ids = [notice.left, notice.right]
    .map((button) => recoveryId(button?.act))
    .filter(Boolean);
  return [...new Set(ids)];
}

// The ways back offered for a failure that has no notice of its own (a task
// that ended FAILED before any result was shown).
const generic = Object.freeze(["retry", "dismiss"]);
const failedText = "The task failed.";

function words(value) {
  return typeof value === "string" ? value : "";
}

// Step n of m when the plan's length is known, never 1 of 1. Step n with no
// total (`of` null) when the steps are only counted.
function progress(task, { total, counted, step }) {
  if (!task) return null;
  const known = Number.isInteger(total) && total > 1;
  if (!known && counted !== true) return null;
  const done = Array.isArray(task.steps) ? task.steps.length : 0;
  const now = Number.isInteger(step) ? step : done + (task.step ? 1 : 0);
  if (now < 1) return null;
  return known
    ? { step: Math.min(total, now), of: total }
    : { step: now, of: null };
}

function state(facts = {}) {
  const task = facts.task && typeof facts.task === "object" ? facts.task : null;
  const status = task?.status;
  const kind = results.includes(facts.result?.kind) ? facts.result.kind : null;
  if (facts.approval === true || status === "WAITING_FOR_APPROVAL")
    return "awaitingApproval";
  if (facts.watch === "recording" || facts.watch === "choosing")
    return "recording";
  if (facts.watch === "paused") return "recordingPaused";
  if (facts.speaking === true) return "speaking";
  if (
    facts.executing === true ||
    facts.recording === true ||
    executingTask.has(status)
  )
    return "executing";
  if (status === "PAUSED" || kind === "paused") return "paused";
  if (facts.busy === true || thinkingTask.has(status)) return "thinking";
  if (kind === "notice" && facts.error === true) return "error";
  // A task that failed is a problem even before its result is on screen.
  if (status === "FAILED" && !kind) return "error";
  if (kind === "done" || kind === "reply") return "completed";
  if (kind === "missed" || kind === "note") return "idle";
  if (facts.voice === true) return "listening";
  return "idle";
}

// The presentation state with its payload.
function present(facts = {}) {
  const name = state(facts);
  const result =
    facts.result && typeof facts.result === "object" ? facts.result : {};
  const notice = name === "error" ? result.notice : null;
  // An error with no notice: the task failed and nothing else is known.
  const bare = name === "error" && result.kind !== "notice";
  const text =
    name === "error"
      ? bare
        ? words(facts.task?.reason) || failedText
        : words(notice?.text)
      : words(facts.text) ||
        (["completed", "paused", "idle"].includes(name)
          ? words(result.text)
          : "");
  return Object.freeze({
    state: name,
    text,
    ...(name === "error" ? { title: words(notice?.title) } : {}),
    progress:
      name === "executing" || name === "awaitingApproval"
        ? progress(facts.task, facts)
        : null,
    canStop: stoppable.has(name) || facts.voice === true || facts.busy === true,
    recovery:
      name === "error"
        ? bare
          ? generic
          : Object.freeze(recovery(notice))
        : [],
    heard: name === "listening" && facts.heard === true,
  });
}

// The bar's current modes (app/bar.js `mode`) and the presentation states
// each one may stand for. "working" covers both thinking and executing: the
// bar draws them alike. A notice sheet leaves the bar in "idle", so idle
// covers an error on screen, and a reply leaves it idle or listening.
const bar = Object.freeze({
  idle: Object.freeze(["idle", "error", "completed"]),
  listening: Object.freeze(["listening", "completed"]),
  working: Object.freeze(["thinking", "executing"]),
  waiting: Object.freeze(["awaitingApproval"]),
  recording: Object.freeze(["executing", "recording", "recordingPaused"]),
  paused: Object.freeze(["paused"]),
  done: Object.freeze(["completed"]),
});

// Every message main.js sends the bar on its "ui" channel (the cases of
// app/bar.js `sky.on("ui")`), with the presentation states it can lead to.
// null: the message does not change what the bar is doing.
const messages = Object.freeze({
  prefs: null,
  open: null,
  focus: null,
  // The orb or the open bar (app/orb.js): the shape of the window, not what
  // Aether is doing.
  rest: null,
  // Opening the bar again ends a pause.
  opened: Object.freeze(["idle", "listening"]),
  // So does closing it, or Stop. The task can still be carried on.
  unpause: Object.freeze(["idle", "listening"]),
  draft: null,
  listen: Object.freeze(["listening"]),
  "review:true": Object.freeze(["awaitingApproval"]),
  "review:false": Object.freeze(["listening", "thinking", "executing"]),
  status: Object.freeze(["thinking", "executing"]),
  // Carry on next to Stop, while Aether waits for a window (LEASE-9).
  goOn: null,
  listening: Object.freeze(["listening"]),
  answering: Object.freeze(["thinking"]),
  partial: Object.freeze(["listening"]),
  record: Object.freeze(["executing"]),
  // A recording of the person (Phase 8A): on, paused, or over (null data).
  watch: Object.freeze(["recording", "recordingPaused", "idle", "listening"]),
  // Autonomous mode's indicator on the pill (AUTO-4): shown or gone.
  auto: null,
  "end:done": Object.freeze(["completed"]),
  "end:reply": Object.freeze(["completed"]),
  "end:paused": Object.freeze(["paused"]),
  "end:missed": Object.freeze(["idle"]),
  "end:note": Object.freeze(["idle"]),
  "end:notice": Object.freeze(["error", "idle", "listening"]),
  "busy:true": Object.freeze(["thinking", "executing", "awaitingApproval"]),
  "busy:false": Object.freeze([
    "idle",
    "listening",
    "completed",
    "paused",
    "error",
  ]),
  offer: null,
  // What Aether offers by itself (Phase 9, PROACT-8): its line, its card or the
  // dot on the orb, or null for nothing.
  suggest: null,
  update: null,
  reset: Object.freeze(["idle", "completed", "paused", "error"]),
  release: null,
  // Push-to-talk sent the request: the microphone closes and the work goes
  // on. The state is whatever main presents next (thinking, as it is busy).
  talk: null,
  cancel: null,
  media: null,
  // The task list (Phase 7A): rows for the task sheet. It opens only when
  // the person asked for it, and never changes what the bar is doing.
  tasks: null,
  // The Device sheet (DM4, DM6): facts, changes, history and playbooks. It
  // opens only when the person typed “device”, and never changes what the
  // bar is doing.
  device: null,
  // "Read it back" (app/readback.js): what was heard, to fix before it is
  // used. It is a question about words, not a state: it never changes what
  // the bar is doing and nothing in it approves anything.
  readback: null,
});

// The key in `messages` for one message, as main.js's `ui(name, data)`.
function message(name, data) {
  if (name === "review") return data ? "review:true" : "review:false";
  if (name === "busy") return data ? "busy:true" : "busy:false";
  if (name === "end") return "end:" + data?.kind;
  return name;
}

// Whether a presentation state agrees with a bar mode. `busy` is the bar's own
// busy flag: between "busy" true and the first "status" the bar keeps its mode
// and shows Stop, which is thinking.
function agrees(name, mode, { busy = false } = {}) {
  if (!Object.hasOwn(bar, mode)) return false;
  if (busy && name === "thinking" && ["idle", "listening"].includes(mode))
    return true;
  return bar[mode].includes(name);
}

module.exports = {
  agrees,
  bar,
  message,
  messages,
  present,
  presentation,
  recovery,
  recoveryId,
  results,
  state,
};
