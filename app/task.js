const { createHmac, randomBytes, randomUUID } = require("node:crypto");
const { appName, folders, normalizeShortcut, programs } = require("./commands");
const { roleNames } = require("./roles");

// One task record per request: what the person asked for, where it is and
// what has already happened on their desktop. It is pure bookkeeping. It
// never sends input, and main.js stays in charge of doing things; the record
// only makes it impossible to lose track of a step (D5).
//
// Stored on purpose: the objective in the person's own words, short
// plain-words descriptions of the expected and observed outcome, and for each
// step its id, action name, consequence class and a keyed fingerprint. Never
// stored: screenshots, typed text, keys or coordinates. The fingerprint is an
// HMAC with a key that lives only in this process, so it can say "this is the
// same step" without keeping (or leaking) what was typed or where it clicked.
//
// Duplicate prevention (D5) lives here, not only in recovery. An outcome is
// uncertain when nothing shows whether the step took effect, yet it may have:
// `unverified` or `interrupted`. (`changed` means the screen changed, so the
// step did something; it isn't uncertain here, though recovery still treats
// it as not verified.) propose() and start() refuse:
// - once any input step (click, double click, right click, type, press) has
//   an uncertain outcome, every further input step of any kind, for the rest
//   of the task. One exception: a harmless click after which nothing changed
//   (`missed`, see finish()). Only that click stays refused, under any id, and
//   a wide area round it when nobody knows which control it was. Near misses
//   can't be told from repeats (a click 30 units away on the same button,
//   "press enter" then type "\n", "hello" then "hello "), so the only way on
//   is to end the task and ask the person;
// - after an uncertain `open`, another open of the same app or folder,
//   however it is spelt ("chrome", "Google Chrome");
// - any step that would send the same input as a finished step with an
//   uncertain outcome (fingerprints, below), whatever id it carries.
// Steps that send no input (wait, move, scroll, label, box, line,
// copy_region, record, an open of something else) stay allowed. A step that
// was verified or changed may be followed by similar steps in an ordinary
// round (Next twice at the same spot, Tab twice). recovery.allow() is the
// stricter gate for recovery proposals: it refuses a repeat of any step that
// already ran in the task. Budgets are enforced where steps are handed out:
// propose() refuses when no rounds are left, and a replan (`replanOf`) is
// charged to its chain when it is proposed. A malformed step (an unknown
// action, a position that isn't a number) is refused with code "type".

const states = Object.freeze({
  CREATED: "CREATED",
  PLANNING: "PLANNING",
  EXECUTING: "EXECUTING",
  WAITING_FOR_APPROVAL: "WAITING_FOR_APPROVAL",
  VERIFYING: "VERIFYING",
  RECOVERING: "RECOVERING",
  PAUSED: "PAUSED",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
});
const S = states;
const terminal = new Set([S.COMPLETED, S.FAILED, S.CANCELLED]);
// Evidence levels a task may complete on with its own reason (Phase 4A).
const settled = new Set(["none", "confirmed"]);
// The states in which a task may be moving the pointer or typing. While one
// task is in any of them, no other task may start.
const controlling = new Set([S.EXECUTING, S.VERIFYING, S.RECOVERING]);

// Every legal move. Anything else throws. Every live state can fail or be
// cancelled, so Stop always works. Recovery never goes straight back to
// EXECUTING: a different approach is planned and passes permissions again.
const transitions = Object.freeze({
  [S.CREATED]: [S.PLANNING, S.FAILED, S.CANCELLED],
  [S.PLANNING]: [
    S.EXECUTING,
    S.WAITING_FOR_APPROVAL,
    S.PAUSED,
    S.COMPLETED,
    S.FAILED,
    S.CANCELLED,
  ],
  [S.WAITING_FOR_APPROVAL]: [
    S.EXECUTING,
    S.PLANNING,
    S.PAUSED,
    S.FAILED,
    S.CANCELLED,
  ],
  // PLANNING: a step that went unrecorded (another AI's, D5 scope) still
  // moved the task here, and nothing would ever verify it. A step that was
  // running is recorded as interrupted on the way out, like any other exit.
  [S.EXECUTING]: [
    S.VERIFYING,
    S.WAITING_FOR_APPROVAL,
    S.PLANNING,
    S.PAUSED,
    S.FAILED,
    S.CANCELLED,
  ],
  [S.VERIFYING]: [
    S.EXECUTING,
    S.WAITING_FOR_APPROVAL,
    S.PLANNING,
    S.RECOVERING,
    S.PAUSED,
    S.COMPLETED,
    S.FAILED,
    S.CANCELLED,
  ],
  [S.RECOVERING]: [S.PLANNING, S.PAUSED, S.COMPLETED, S.FAILED, S.CANCELLED],
  [S.PAUSED]: [S.PLANNING, S.FAILED, S.CANCELLED],
  [S.COMPLETED]: [],
  [S.FAILED]: [],
  [S.CANCELLED]: [],
});

const limits = Object.freeze({ replans: 2, rounds: 20 });
const verdicts = Object.freeze(["verified", "failed", "unverified", "changed"]);
// A step that ran with no evidence either way. It may have happened, so it is
// never run again. "changed" is not here: the screen changed, so the step
// did something (D5, third review).
const uncertainOutcomes = new Set(["unverified", "interrupted"]);
// Steps that press, click or type. After one of them is uncertain, no input
// step runs again in the task.
const inputs = new Set([
  "click",
  "double_click",
  "right_click",
  "type",
  "press",
]);
// Steps that change something on the desktop. A resumed task (P4b) runs none
// of them before it has looked at the screen again.
const changes = new Set([...inputs, "scroll", "open"]);

class TaskError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "TaskError";
    this.code = code;
  }
}

// Keyed per process: fingerprints only need to match within one run.
const secret = randomBytes(32);

// Two steps are "the same" when they would send the same input. Only the
// fields each action of the `desktop` vocabulary (app/commands.js `tool`)
// actually uses count: ids, bookkeeping, descriptions, model-chosen
// annotations such as `effect`, and any field the action ignores (x and y on
// `type`, for example) don't. Text is compared exactly, except that a key
// chord is put in one canonical form first: lower case, aliases resolved,
// modifiers sorted, and primary, ctrl, cmd and meta read as one modifier (on
// macOS primary and meta are Command), so a chord matches under any spelling
// of either. Click, double click and right click are one family: any of them
// near the same place counts as the same step. A click with no position acts
// wherever the pointer is, so it matches every step of the click family, and
// every step of the family matches it. Positions and sizes (the 0–1000 grid)
// are put in cells of 25, and a step matches the cells around it too, so two
// positions within 25 grid units on both axes always match (nearby positions
// up to 49 units apart may also match; refusing those is the safe side).
const fields = Object.freeze({
  open: ["text"],
  move: ["x", "y"],
  click: ["x", "y"],
  scroll: ["x", "y", "dy"],
  press: ["text"],
  type: ["text"],
  label: ["text", "x", "y"],
  box: ["x", "y", "w", "h"],
  line: ["x", "y", "w", "h"],
  copy_region: ["x", "y", "w", "h"],
  record: ["seconds"],
  wait: [],
});
// An action outside the vocabulary is compared on every field it could use.
const everything = ["text", "x", "y", "w", "h", "dy", "seconds"];
const clicks = new Set(["click", "double_click", "right_click"]);
// The desktop vocabulary (app/commands.js `actions`), spelt exactly.
const vocabulary = new Set([...Object.keys(fields), ...clicks]);
const numeric = ["x", "y", "w", "h", "dy", "seconds"];
// Why a step can't be a step, or null. Anything the drivers would read
// differently from how it is compared here is refused rather than skipped.
function malformed(step) {
  if (!step || typeof step !== "object" || typeof step.action !== "string")
    return "A step needs an action.";
  if (!vocabulary.has(step.action)) return "That isn't a desktop action.";
  for (const key of numeric) {
    const value = step[key];
    if (value !== undefined && value !== null && !Number.isFinite(value))
      return "A step's positions and amounts are numbers.";
  }
  if (
    step.text !== undefined &&
    step.text !== null &&
    typeof step.text !== "string"
  )
    return "A step's text is words.";
  return null;
}
// What an open names, in one spelling: aliases resolved through the same
// table that opens it (app/commands.js), so "chrome", "Google Chrome" and
// "google chrome.app" are one app. Programs that open the same thing on this
// platform ("notes", "notepad" and "textedit" are all notepad.exe on
// Windows) are one target too.
function target(text) {
  if (typeof text !== "string") return text;
  const name = appName(
    text
      .normalize("NFKC")
      .replace(/[\u00ad\u200b-\u200f\u2060-\u2064\ufeff]/g, ""),
  );
  if (folders.includes(name)) return `folder:${name}`;
  if (!Object.hasOwn(programs, name)) return `app:${name}`;
  const [mac, other] = programs[name];
  return `app:${(process.platform === "darwin" ? mac : other).toLowerCase()}`;
}
const positional = new Set(["x", "y", "w", "h"]);
const cell = 25;
// How many cells a click on a control without a name reaches (`far`): the same
// wide control can be a good way along. 150 units and more is somewhere else.
const farCells = 6;
const primaryKeys = new Set(["primary", "ctrl", "cmd", "meta"]);
function family(action) {
  return clicks.has(action) ? "click" : action;
}
// A pointer click with no place acts wherever the pointer is.
function bare(step) {
  return family(step?.action) === "click" && (step.x == null || step.y == null);
}
function chord(text) {
  if (typeof text !== "string") return text;
  const keys = normalizeShortcut(text).split("+");
  const key = keys.pop();
  const modifiers = [
    ...new Set(keys.map((each) => (primaryKeys.has(each) ? "primary" : each))),
  ].sort();
  return [...modifiers, key].join("+");
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value).sort())
      if (value[key] !== undefined) out[key] = canonical(value[key]);
    return out;
  }
  return value;
}
function parts(step) {
  const exact = {};
  const cells = {};
  if (!step || typeof step !== "object") return { exact, cells };
  const action = family(step.action);
  if (action !== undefined) exact.action = canonical(action);
  const used = Object.hasOwn(fields, action) ? fields[action] : everything;
  for (const key of used) {
    const value = step[key];
    if (value === undefined || value === null) continue;
    if (positional.has(key) && Number.isFinite(value))
      cells[key] = Math.floor(value / cell);
    else if (key === "text" && action === "press") exact[key] = chord(value);
    else if (key === "text" && action === "open") exact[key] = target(value);
    else exact[key] = canonical(value);
  }
  return { exact, cells };
}
function hash(exact, cells) {
  return createHmac("sha256", secret)
    .update(JSON.stringify([canonical(exact), canonical(cells)]))
    .digest("hex");
}
// The step's own fingerprint.
function fingerprint(step) {
  const { exact, cells } = parts(step);
  return hash(exact, cells);
}
// What a record keeps to recognise the same step later, frozen: its family,
// whether it was a click with no place, its own fingerprint and the
// fingerprints of every step that counts as the same (its own cells and each
// neighbouring cell, per positional field). Only hashes and names, never
// text or positions.
function matcher(step, reach = 1) {
  const { exact, cells } = parts(step);
  const offsets = Array.from({ length: 2 * reach + 1 }, (_, i) => i - reach);
  let all = [{}];
  for (const key of Object.keys(cells))
    all = all.flatMap((done) =>
      offsets.map((d) => ({ ...done, [key]: cells[key] + d })),
    );
  return Object.freeze({
    family: family(step?.action),
    bare: bare(step),
    fingerprint: hash(exact, cells),
    near: Object.freeze([...new Set(all.map((each) => hash(exact, each)))]),
  });
}
// Whether the step `other` was made from would send the same input as the
// step `print` was made from. Both are matcher() results.
function overlaps(print, other) {
  if (
    print.family === "click" &&
    other.family === "click" &&
    (print.bare || other.bare)
  )
    return true;
  return print.near.includes(other.fingerprint);
}
// Whether `step` would send the same input as the step `print` was made from.
function matches(print, step) {
  return overlaps(print, matcher(step));
}
// Whether two steps would send the same input.
function same(a, b) {
  return matches(matcher(a), b);
}

// Plain words only, kept short, so a stray object (or a screenshot) can't end
// up in the record.
function words(value, max = 300) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string")
    throw new TaskError("type", "Outcomes are plain words.");
  return value.slice(0, max);
}
// The reason for an ending. Never throws: anything that is neither words nor
// absent (an Error, a number) is replaced by a plain default and never shown,
// since an error message could carry anything.
const endings = {
  [S.COMPLETED]: "Done.",
  [S.FAILED]: "The task failed.",
  [S.CANCELLED]: "Stopped.",
};
// How a task ends when its steps acted but Aether's own checks didn't
// confirm every one of them (Phase 4A). It replaces any other reason for
// COMPLETED, so nothing can claim more than the evidence.
const unconfirmed = "Finished, but Aether couldn’t confirm the result.";
function ending(value, next) {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return value.slice(0, 300);
  return endings[next];
}

// What a resumed task (P4b, app/checkpoint.js) takes from its checkpoint:
// whether an uncertain input step or open locks input or opens (the coarse
// D5 rule, since fingerprints don't outlive the process), the rounds spent,
// the program it was working in, and, only within one run of Aether, the
// parent's step prints. Nothing else, so nothing can lift a lock.
function inherit(from) {
  if (!from || typeof from !== "object") return null;
  const used = Number.isSafeInteger(from.roundsUsed) ? from.roundsUsed : 0;
  const prints = Array.isArray(from.prints) ? from.prints : [];
  return Object.freeze({
    id: typeof from.id === "string" ? from.id : null,
    locked: from.lock?.input !== false,
    opens: from.lock?.open !== false,
    roundsUsed: Math.min(limits.rounds, Math.max(0, used)),
    app: typeof from.app === "string" ? from.app : null,
    prints: Object.freeze(
      prints.map((print) =>
        Object.freeze({
          family: print.family,
          bare: print.bare,
          fingerprint: print.fingerprint,
          near: Object.freeze([...(print.near || [])]),
          uncertain: print.uncertain === true,
        }),
      ),
    ),
  });
}

// The queue (Phase 7A). A task's lane says what it may use: "foreground"
// needs the mouse, the keyboard or the active window, so only one runs at a
// time and it takes the input lease (app/lease.js); "background" uses only
// registry tools whose lane is background and never takes the lease. `needs`
// names the input a foreground task uses. `priority` 0 to 9 puts a task
// ahead (higher first), `scheduled` holds it until a time, `parent` names the
// task it came from.
const lanes = Object.freeze(["foreground", "background"]);
const needsKinds = Object.freeze(["pointer", "keyboard", "window"]);
// The two settings the person can change, with their bounds.
const queueLimits = Object.freeze({
  background: Object.freeze({ fallback: 3, min: 1, max: 8 }),
  claude: Object.freeze({ fallback: 2, min: 1, max: 4 }),
});
// A setting's value, or its default when it is missing or out of range.
function queueSetting(name, value) {
  const limit = queueLimits[name];
  if (!limit) throw new TaskError("type", "Unknown queue setting.");
  return Number.isInteger(value) && value >= limit.min && value <= limit.max
    ? value
    : limit.fallback;
}
function placement({
  lane = "foreground",
  priority = 0,
  scheduled,
  parent,
  needs,
} = {}) {
  if (!lanes.includes(lane))
    throw new TaskError("type", "A task's lane is foreground or background.");
  if (!Number.isInteger(priority) || priority < 0 || priority > 9)
    throw new TaskError("type", "A task's priority is a whole number, 0 to 9.");
  if (scheduled != null && (!Number.isSafeInteger(scheduled) || scheduled < 0))
    throw new TaskError("type", "A task's scheduled time is a time.");
  if (parent != null && (typeof parent !== "string" || parent.length > 64))
    throw new TaskError("type", "A task's parent is a task id.");
  const wanted =
    needs === undefined ? (lane === "foreground" ? needsKinds : []) : needs;
  if (
    !Array.isArray(wanted) ||
    wanted.some((kind) => !needsKinds.includes(kind))
  )
    throw new TaskError(
      "type",
      "A task needs only the pointer, the keyboard or the window.",
    );
  if (lane === "background" && wanted.length)
    throw new TaskError(
      "type",
      "A background task never uses the mouse, the keyboard or the window.",
    );
  return {
    lane,
    priority,
    scheduled: scheduled ?? null,
    parent: parent ?? null,
    needs: Object.freeze([...new Set(wanted)]),
  };
}

class Task {
  constructor({
    objective,
    permissions = [],
    id,
    owner = null,
    now,
    resumedFrom = null,
    lane,
    priority,
    scheduled,
    parent,
    needs,
  } = {}) {
    if (typeof objective !== "string" || !objective.trim())
      throw new TaskError("type", "A task needs an objective.");
    Object.assign(
      this,
      placement({ lane, priority, scheduled, parent, needs }),
    );
    // A queued task the person paused before it began.
    this.held = false;
    // A background task that found it needs input: it waits for the person.
    this.waiting = false;
    // A task brought back from the store after a restart: no words are kept.
    this.restored = false;
    this.id = id || randomUUID();
    this.objective = objective;
    this.permissions = Object.freeze([...permissions].map(String));
    this.status = S.CREATED;
    this.reason = null;
    this.expected = null;
    this.observed = null;
    this.step = null;
    this.steps = [];
    this.rounds = limits.rounds;
    this.now = now || Date.now;
    this.created = this.updated = this.now();
    this.owner = owner;
    this.controller = new AbortController();
    this.count = 0;
    // Replans are counted against the step a chain of replans started from,
    // so replanning a replan doesn't reset the budget.
    this.replans = new Map();
    this.prints = new Map();
    // A task resumed from a checkpoint (P4b). Budgets carry over, so a
    // resume is no way around 20 rounds, and it must look first.
    this.resumed = inherit(resumedFrom);
    if (this.resumed) this.rounds = limits.rounds - this.resumed.roundsUsed;
    this.seen = !this.resumed;
    // Screenshots sent to Claude for this task (LV2): counted, never kept.
    this.screenshots = 0;
    // The role whose Claude request is in flight (7C, app/roles.js), for
    // the task sheet only. It decides nothing.
    this.role = null;
  }
  working(role) {
    if (role != null && !roleNames.includes(role))
      throw new TaskError("type", "Unknown role.");
    this.role = this.done ? null : (role ?? null);
  }
  // One screenshot went to Claude for this task.
  screenshot() {
    this.screenshots++;
    this.updated = this.now();
  }
  // A fresh observation was made for this task: a screenshot taken for its
  // next round. Only then may a resumed task change anything.
  look() {
    this.seen = true;
  }
  // Tells the owner (app/checkpoint.js through Tasks) that the record moved.
  // Whatever the listener does, the record isn't affected. Says whether the
  // listener kept up: false only when it answered false (main.js answers
  // false for its own errors too). Only start() acts on that (the
  // write-ahead, CHECKPOINT-5).
  notify() {
    try {
      return this.owner?.moved?.(this) !== false;
    } catch {
      return true;
    }
  }
  get signal() {
    return this.controller.signal;
  }
  get done() {
    return terminal.has(this.status);
  }
  get controlling() {
    return controlling.has(this.status);
  }
  can(next) {
    return transitions[this.status].includes(next);
  }
  to(next, reason = null) {
    if (!transitions[next])
      throw new TaskError("illegal", `Unknown task state ${next}.`);
    if (!this.can(next))
      throw new TaskError(
        "illegal",
        `A task can't go from ${this.status} to ${next}.`,
      );
    // Worked out before anything changes, so a bad reason can't leave the
    // move half done. Endings never throw because of one.
    let text = terminal.has(next) ? ending(reason, next) : words(reason);
    if (next === S.EXECUTING && this.owner) this.owner.claim(this);
    // A step that was running when the task left it may have happened.
    if (this.step && this.step.started && !controlling.has(next))
      this.settle("interrupted", text || "The step was interrupted.");
    if (next === S.COMPLETED && !settled.has(this.evidence().level))
      text = unconfirmed;
    this.status = next;
    this.reason = text;
    if (terminal.has(next)) this.role = null;
    this.updated = this.now();
    if (terminal.has(next) && !this.signal.aborted)
      this.controller.abort(new TaskError(next.toLowerCase(), next));
    this.notify();
    return this;
  }
  // Stop, from any live state. Says whether anything was cancelled. The
  // signal is aborted first, so waits end even if something below fails.
  cancel(reason = "Stopped.") {
    if (this.done) return false;
    if (!this.signal.aborted)
      this.controller.abort(new TaskError("cancelled", S.CANCELLED));
    this.to(S.CANCELLED, ending(reason, S.CANCELLED));
    return true;
  }
  // The step the task is about to run. Gets an id if it has none. A step id
  // runs once, and a step that would send the same input as one whose
  // outcome is uncertain never runs, under any id. A replan is a new step
  // that names the one it replaces; proposing it spends one replan of that
  // chain. Nothing is handed out once the rounds are spent.
  // `own` marks a step the person chose (a quick command, a number, a saved
  // workflow) rather than one a model proposed; evidence() leaves it out.
  // `app` is the program in front (a bare file name) for a resumed task: input
  // goes only to the one it was paused in.
  propose(step, { consequence, expected, own = false, app } = {}) {
    if (this.done) throw new TaskError("terminal", "This task has ended.");
    const bad = malformed(step);
    if (bad) throw new TaskError("type", bad);
    const unseen = this.unseen(step);
    if (unseen) throw new TaskError("observe", unseen);
    if (this.step && this.step.started)
      throw new TaskError("busy", "Another step is still running.");
    if (step.id && (this.prints.has(step.id) || this.known(step.id)))
      throw new TaskError("repeat", "This step has already run.");
    const refused = this.blocked(step);
    if (refused) throw new TaskError("repeat", refused);
    if (
      this.resumed?.app &&
      inputs.has(step.action) &&
      (typeof app !== "string" || app.toLowerCase() !== this.resumed.app)
    )
      throw new TaskError(
        "changed",
        "The app in front isn’t the one this task was paused in, so Aether won’t carry on. Ask again.",
      );
    if (this.rounds <= 0)
      throw new TaskError("budget", "No reasoning rounds are left.");
    let root = null;
    if (step.replanOf != null) {
      const refused = this.replanRefusal(step.replanOf);
      if (refused) throw new TaskError(refused.code, refused.reason);
      root = this.root(step.replanOf);
      // A replan is a different approach, never the same input again.
      if (this.steps.some((done) => done.root === root && matches(done, step)))
        throw new TaskError(
          "repeat",
          "A different approach can't send the same input as the step it replaces.",
        );
    }
    if (root && (this.replans.get(root) || 0) >= limits.replans)
      throw new TaskError("budget", "No replans are left for this step.");
    const wanted = words(expected ?? step.expected);
    const id = step.id || `${this.id}:${++this.count}`;
    if (root) this.replans.set(root, (this.replans.get(root) || 0) + 1);
    this.step = {
      id,
      root: root || id,
      action: step.action,
      // undefined means nobody checked, which recovery treats as costly.
      consequence,
      // What an open names, in one spelling (a name, never typed text).
      ...(step.action === "open" ? { target: target(step.text) } : {}),
      expected: wanted,
      own: own === true,
      // Frozen hashes and names only (see matcher()).
      ...matcher(step),
      ...(step.action === "click" && consequence === null
        ? { far: matcher(step, farCells).near }
        : {}),
      started: false,
    };
    this.expected = this.step.expected;
    this.observed = null;
    this.updated = this.now();
    return id;
  }
  known(id) {
    return this.steps.some((done) => done.id === id);
  }
  // True when a finished step with an uncertain outcome would send the same
  // input as `step`.
  matchesUncertain(step) {
    return (
      this.steps.some((done) => done.uncertain && matches(done, step)) ||
      !!this.resumed?.prints.some(
        (print) => print.uncertain && matches(print, step),
      )
    );
  }
  // True once an input step's outcome is uncertain: from then on no input
  // step runs in this task. Read from the records, so it can't be reset. A
  // resumed task keeps its checkpoint's lock.
  get locked() {
    return (
      this.resumed?.locked === true ||
      this.steps.some(
        (done) => done.uncertain && !done.missed && inputs.has(done.action),
      )
    );
  }
  // Whether a click, a key or typing went out in this task, whatever came of it.
  get sentInput() {
    return this.steps.some((done) => inputs.has(done.action));
  }
  // Why a resumed task may not run `step` yet, or null: it changes something
  // and Aether hasn't looked at the screen since the task was resumed.
  unseen(step) {
    if (this.seen || !changes.has(step?.action)) return null;
    return "Aether looks at the screen again before it carries on.";
  }
  // After an uncertain open, another open (by name in this task; any open
  // after a resume, since names aren't kept).
  openLocked(target) {
    return (
      (this.resumed?.opens ?? false) ||
      this.steps.some(
        (done) =>
          done.uncertain && done.action === "open" && done.target === target,
      )
    );
  }
  // Why `step` may not run because of an earlier uncertain step (D5), in
  // plain words, or null. Used by propose(), start() and recovery.allow().
  blocked(step) {
    if (inputs.has(step?.action) && this.locked)
      return "An earlier step may already have happened, so Aether won't send more input in this task. Check the screen and ask again.";
    if (step?.action === "open" && this.openLocked(target(step.text)))
      return "That may already have opened, so Aether won't open it again.";
    if (this.matchesUncertain(step))
      return "This step may already have happened, so it won't run again.";
    return null;
  }
  // Why `id` can't be the step a replan replaces ({ code, reason }), or null
  // when it can. A
  // replan replaces the last finished step that wasn't verified, named by
  // its own id or any step of its chain. Anything else (an earlier verified
  // step, an older chain, a step that never finished) would let a proposal
  // pick a chain with replans left, so it is refused.
  replanRefusal(id) {
    const named = this.steps.find((done) => done.id === id);
    if (!named)
      return this.step?.id === id
        ? { code: "replan", reason: "That step hasn't finished." }
        : { code: "unknown", reason: "No step has that id." };
    const last = this.steps.findLast((done) => done.outcome !== "verified");
    if (!last || named.root !== last.root)
      return {
        code: "replan",
        reason:
          "A different approach can only replace the last step that wasn't confirmed.",
      };
    return null;
  }
  root(id) {
    const known = this.steps.find((done) => done.id === id);
    if (known) return known.root;
    if (this.step?.id === id) return this.step.root;
    throw new TaskError("unknown", "No step has that id.");
  }
  // Call right before input is sent. From here on the step counts as
  // executed, even if nobody ever learns what it did.
  start(id) {
    if (this.status !== S.EXECUTING)
      throw new TaskError("illegal", "Steps only run while EXECUTING.");
    if (!this.step || this.step.id !== id)
      throw new TaskError("unknown", "That isn't the proposed step.");
    if (this.step.started)
      throw new TaskError("repeat", "This step has already run.");
    const { step } = this;
    if (this.unseen(step)) throw new TaskError("observe", this.unseen(step));
    if (inputs.has(step.action) && this.locked)
      throw new TaskError(
        "repeat",
        "An earlier step may already have happened, so Aether won't send more input in this task.",
      );
    if (step.action === "open" && this.openLocked(step.target))
      throw new TaskError(
        "repeat",
        "That may already have opened, so Aether won't open it again.",
      );
    if (
      this.steps.some((done) => done.uncertain && overlaps(done, step)) ||
      this.resumed?.prints.some(
        (print) => print.uncertain && overlaps(print, step),
      )
    )
      throw new TaskError(
        "repeat",
        "This step may already have happened, so it won't run again.",
      );
    this.step.started = true;
    this.prints.set(
      id,
      Object.freeze({
        family: step.family,
        bare: step.bare,
        fingerprint: step.fingerprint,
        near: step.near,
      }),
    );
    this.updated = this.now();
    // Written ahead (app/checkpoint.js): from here it may have happened. A
    // model's step whose write-ahead couldn't be stored doesn't start, so a
    // crash can't lift the lock (CHECKPOINT-5). The step never went out.
    if (!this.notify() && !this.step.own) {
      this.step.started = false;
      this.prints.delete(id);
      throw new TaskError(
        "checkpoint",
        "Aether couldn’t save where this task is, so it didn’t run that step.",
      );
    }
  }
  // What the verifier found. `outcome` is a verdict. `missed` says that Aether
  // looked and nothing changed after a click whose control costs nothing. It
  // counts only for a plain click that was checked as harmless. `named` says
  // that the computer has a name for the control. Without one, a slow app may
  // still react, and every click near it stays refused.
  finish(id, outcome, observed = null, { missed = false, named = false } = {}) {
    if (!verdicts.includes(outcome))
      throw new TaskError("type", `Unknown verdict ${outcome}.`);
    if (!this.step || this.step.id !== id || !this.step.started)
      throw new TaskError("unknown", "That step isn't running.");
    return this.settle(outcome, observed, missed, named);
  }
  settle(outcome, observed, missed = false, named = false) {
    const { started, far, ...step } = this.step;
    const lost = missed && outcome === "unverified" && !!far;
    const record = Object.freeze({
      ...step,
      outcome,
      ...(lost ? { missed: true, near: named ? step.near : far } : {}),
      uncertain: uncertainOutcomes.has(outcome),
      observed: words(observed),
    });
    this.steps.push(record);
    this.observed = record.observed;
    this.step = null;
    this.updated = this.now();
    this.notify();
    return record;
  }
  // True when a step that would send the same input has already run here.
  ran(step) {
    for (const print of this.prints.values())
      if (matches(print, step)) return true;
    return !!this.resumed?.prints.some((print) => matches(print, step));
  }
  // A step whose outcome is uncertain can never run again (D5).
  uncertain(id) {
    return this.steps.some((done) => done.id === id && done.uncertain);
  }
  // How many replans are left for the chain that `id` belongs to.
  replansLeft(id = this.step?.id ?? this.steps.at(-1)?.id) {
    if (!id) return limits.replans;
    const root = this.root(id);
    return limits.replans - (this.replans.get(root) || 0);
  }
  // Spend one replan for the chain of `id` without proposing a step (for a
  // caller that replans and gets nothing back). False when none are left.
  // propose() with `replanOf` already spends one; don't call both.
  replan(id) {
    const root = this.root(id);
    const used = this.replans.get(root) || 0;
    if (used >= limits.replans) return false;
    this.replans.set(root, used + 1);
    this.updated = this.now();
    return true;
  }
  // Spend one reasoning round. False when none are left.
  round() {
    if (this.rounds <= 0) return false;
    this.rounds--;
    this.updated = this.now();
    return true;
  }
  // What Aether's own checks say about the result (Phase 4A), from the
  // verdicts of app/verify.js only; a model's words never count. Only the
  // steps a model proposed that sent input or opened something are counted.
  // `level`: "none" when there are none, "confirmed" when each was verified,
  // "partial" when some only changed the screen and none failed or is
  // uncertain, else "unconfirmed". A failed step that a later step of its
  // own chain (a replan) put right, verified, no longer lowers the level.
  evidence() {
    const acted = this.steps.filter(
      (done) =>
        !done.own && (inputs.has(done.action) || done.action === "open"),
    );
    const count = (outcome) =>
      acted.filter((done) => done.outcome === outcome).length;
    const mended = (done, index) =>
      done.outcome === "failed" &&
      acted.some(
        (later, after) =>
          after > index &&
          later.root === done.root &&
          later.outcome === "verified",
      );
    const open = acted.filter((done, index) => !mended(done, index));
    let level = "unconfirmed";
    if (!acted.length) level = "none";
    else if (open.every((done) => done.outcome === "verified"))
      level = "confirmed";
    else if (
      open.every((done) => ["verified", "changed"].includes(done.outcome))
    )
      level = "partial";
    return {
      acted: acted.length,
      verified: count("verified"),
      changed: count("changed"),
      unverified: count("unverified"),
      failed: count("failed"),
      interrupted: count("interrupted"),
      level,
    };
  }
  get budget() {
    return { replans: this.replansLeft(), rounds: this.rounds };
  }
  // Plain JSON for the UI. Only names, ids, outcomes and plain words.
  snapshot() {
    const brief = (step) => ({
      id: step.id,
      action: step.action,
      // Unchecked reads as "unknown", so JSON can't turn it into harmless.
      consequence:
        step.consequence === undefined ? "unknown" : step.consequence,
      expected: step.expected,
      ...(step.outcome ? { outcome: step.outcome } : {}),
      ...(step.outcome ? { uncertain: step.uncertain } : {}),
      ...(step.outcome ? { observed: step.observed } : {}),
    });
    return {
      id: this.id,
      objective: this.objective,
      status: this.status,
      reason: this.reason,
      step: this.step
        ? { ...brief(this.step), running: this.step.started }
        : null,
      steps: this.steps.map(brief),
      expected: this.expected,
      observed: this.observed,
      budget: this.budget,
      screenshots: this.screenshots,
      evidence: this.evidence(),
      permissions: [...this.permissions],
      cancelled: this.signal.aborted && this.status === S.CANCELLED,
      created: this.created,
      updated: this.updated,
    };
  }
}

// Only one task controls the desktop. A new request replaces a task that is
// waiting (for planning, approval or the person), but never one that is
// moving the pointer or typing.
//
// The queue (Phase 7A) is this same class: `create()` is the person's own
// request, as before (the fast path: no wait, no extra step). `enqueue()`
// adds a task that waits its turn: at most one foreground task is live at a
// time (`current`), background tasks run together up to the background
// setting, and Claude requests in flight are held to the claude setting.
// Nothing here starts work: `startable()` says which tasks may begin and the
// caller begins them (`begin()`). Resuming a paused task is never done here:
// `resume()` says the person's Carry on must do it (P4b, a fresh look first).
const finishedKept = 20;
const restoredKept = 20;
// At most this many tasks wait their turn; the next request is refused with
// plain words, so the store and the task sheet stay small (finding 13).
const waitingKept = 20;
const waitingWords = "Waiting for you · This needs the mouse and keyboard.";
class Tasks {
  // `moved(task)`, if given, hears every move, step start and verdict of
  // every task (app/checkpoint.js writes checkpoints from it). `limits` holds
  // functions that read the two settings; `clock` is the time for schedules.
  constructor({ now, moved, limits: settings = {}, clock } = {}) {
    this.now = now;
    this.clock = clock || now || Date.now;
    this.current = null;
    this.listener = typeof moved === "function" ? moved : null;
    this.settings = settings;
    // Every task that hasn't ended, in queue order, and the last few that did.
    this.queue = [];
    this.finished = [];
    this.slots = new Map();
    this.halted = false;
  }
  // Every move of every task passes here first: an ended task leaves the
  // queue and gives back its Claude slots.
  moved(task) {
    if (task.done) {
      const at = this.queue.indexOf(task);
      if (at >= 0) this.queue.splice(at, 1);
      this.slots.delete(task);
      if (!this.finished.includes(task)) {
        this.finished.unshift(task);
        this.finished.length = Math.min(this.finished.length, finishedKept);
      }
    }
    return this.listener ? this.listener(task) : true;
  }
  limit(name) {
    const read = this.settings[name];
    let value;
    try {
      value = typeof read === "function" ? read() : read;
    } catch {
      value = undefined;
    }
    return queueSetting(name, value);
  }
  refuseHalted() {
    if (this.halted)
      throw new TaskError("stopped", "Everything was stopped. Ask again.");
  }
  make(fields) {
    return new Task({ ...fields, owner: this, now: this.now });
  }
  // `parent` names what it came from: a learned procedure's run (Phase 8D)
  // names the procedure.
  create({ objective, permissions, id, resumedFrom, parent } = {}) {
    this.refuseHalted();
    if (this.current?.controlling)
      throw new TaskError("busy", "Another task is using the desktop.");
    const task = this.make({ objective, permissions, id, resumedFrom, parent });
    if (this.current && !this.current.done)
      this.current.cancel("Replaced by a new request.");
    this.current = task;
    this.queue.push(task);
    return task;
  }
  // A task that waits its turn. Higher priority goes first; equal priority
  // keeps the order tasks came in.
  enqueue({
    objective,
    permissions,
    lane,
    priority,
    scheduled,
    parent,
    needs,
  } = {}) {
    this.refuseHalted();
    if (this.waiting().length >= waitingKept)
      throw new TaskError(
        "full",
        "Too many tasks are waiting. Ask again when one has finished.",
      );
    const task = this.make({
      objective,
      permissions,
      lane,
      priority,
      scheduled,
      parent,
      needs,
    });
    const at = this.queue.findIndex(
      (other) => other.status === S.CREATED && other.priority < task.priority,
    );
    if (at < 0) this.queue.push(task);
    else this.queue.splice(at, 0, task);
    return task;
  }
  find(id) {
    return (
      this.queue.find((task) => task.id === id) ??
      this.finished.find((task) => task.id === id) ??
      null
    );
  }
  // Tasks that haven't begun, in the order they would.
  waiting() {
    return this.queue.filter(
      (task) => task.status === S.CREATED && task !== this.current,
    );
  }
  // Whether the foreground task in front hasn't ended. A paused one counts:
  // it waits for the person, and nothing begins in its place (QUEUE-1).
  foregroundLive() {
    const current = this.current;
    return !!current && !current.done;
  }
  runningBackground() {
    return this.queue.filter(
      (task) =>
        task.lane === "background" &&
        task.status !== S.CREATED &&
        task.status !== S.PAUSED,
    ).length;
  }
  due(task, time) {
    return !task.held && (task.scheduled == null || task.scheduled <= time);
  }
  // Which waiting tasks may begin now: the first due foreground task when no
  // foreground task is live, and due background tasks up to the limit.
  startable(time = this.clock()) {
    if (this.halted) return [];
    const out = [];
    let foreground = this.foregroundLive();
    let room = this.limit("background") - this.runningBackground();
    for (const task of this.waiting()) {
      if (!this.due(task, time)) continue;
      if (task.lane === "foreground") {
        if (foreground) continue;
        foreground = true;
        out.push(task);
      } else if (room > 0) {
        room--;
        out.push(task);
      }
    }
    return out;
  }
  // The caller begins a task startable() offered.
  begin(task) {
    this.refuseHalted();
    if (!this.queue.includes(task) || task.status !== S.CREATED)
      throw new TaskError("illegal", "That task can't begin.");
    if (task.lane === "foreground") {
      if (this.foregroundLive())
        throw new TaskError("busy", "Another task is using the desktop.");
      this.current = task;
    } else if (this.runningBackground() >= this.limit("background"))
      throw new TaskError("busy", "Enough background tasks are running.");
    task.held = false;
    task.to(S.PLANNING);
    return task;
  }
  // Whether a live task may use a tool the registry checked
  // (app/tools/registry.js `check()`). A background task whose tool needs
  // input never asks for the lease: it waits for the person instead.
  useTool(task, checked) {
    if (!checked || checked.ok !== true)
      return { ok: false, code: checked?.code ?? "unknown-tool" };
    if (task.lane === "background" && checked.lane !== "background") {
      this.needsYou(task);
      return { ok: false, code: "waiting", message: waitingWords };
    }
    return { ok: true };
  }
  // A background task found it needs the mouse or keyboard.
  needsYou(task) {
    if (task.done) return;
    task.waiting = true;
    if (task.status === S.CREATED) task.to(S.PLANNING);
    if (task.status !== S.PAUSED) task.to(S.PAUSED, waitingWords);
  }
  // One Claude request in flight for `task`. Returns the function that gives
  // the slot back (once; a task that ends gives back its own).
  claude(task) {
    this.refuseHalted();
    if (task.done) throw new TaskError("terminal", "This task has ended.");
    if (this.inFlight() >= this.limit("claude"))
      throw new TaskError(
        "claude-limit",
        "Enough requests to Claude are already in flight.",
      );
    const token = Symbol("claude");
    const held = this.slots.get(task) ?? new Set();
    held.add(token);
    this.slots.set(task, held);
    return () => {
      this.slots.get(task)?.delete(token);
    };
  }
  inFlight() {
    let count = 0;
    for (const held of this.slots.values()) count += held.size;
    return count;
  }
  // The person's Pause. A queued task is held back; a live task that isn't
  // sending input is paused. One that is sending input is the caller's to
  // stop first ("running"), the way Stop and a takeover do.
  pause(id) {
    const task = this.find(id);
    if (!task || task.done) return { ok: false, code: "unknown" };
    if (task.status === S.CREATED) {
      task.held = true;
      return { ok: true };
    }
    if (task.status === S.PAUSED) return { ok: true };
    if (task.controlling) return { ok: false, code: "running" };
    // A device question already asked can't be held halfway; Stop ends it.
    if (task.lane === "background") return { ok: false, code: "running" };
    task.to(S.PAUSED, "Paused · You paused this task.");
    return { ok: true };
  }
  // The person's Resume. A held queued task may begin again. A paused task
  // is never continued here: `carry` tells the caller to run the person's
  // Carry on, which restores the checkpoint and looks first (P4b).
  resume(id) {
    const task = this.find(id);
    if (!task || task.done) return { ok: false, code: "unknown" };
    if (task.status === S.CREATED) {
      task.held = false;
      return { ok: true };
    }
    if (task.status === S.PAUSED) return { ok: true, carry: true, task };
    return { ok: false, code: "running" };
  }
  // The person's Stop for one task. The caller stops a batch that is
  // sending input for it first.
  stop(id) {
    const task = this.find(id);
    if (!task || task.done) return { ok: false, code: "unknown" };
    task.cancel("Stopped.");
    return { ok: true };
  }
  // The current task, as before 7A (Stop in the bar).
  cancel(reason) {
    return this.current ? this.current.cancel(reason) : false;
  }
  // Reorder a waiting task by `delta` places among the waiting tasks.
  move(id, delta) {
    const task = this.find(id);
    if (!task || task.status !== S.CREATED || !Number.isInteger(delta))
      return { ok: false, code: "unknown" };
    const list = this.waiting();
    const from = list.indexOf(task);
    const to = Math.max(0, Math.min(list.length - 1, from + delta));
    if (from === to) return { ok: true };
    const anchor = list[to];
    this.queue.splice(this.queue.indexOf(task), 1);
    const at = this.queue.indexOf(anchor);
    this.queue.splice(to > from ? at + 1 : at, 0, task);
    return { ok: true };
  }
  // The emergency stop: every task, running or queued, foreground or
  // background, is cancelled, Claude slots are dropped, and nothing begins
  // until reopen() (the caller does that in a later tick).
  cancelAll(reason = "Stopped.") {
    this.halted = true;
    let count = 0;
    for (const task of [...this.queue, this.current])
      if (task && !task.done && task.cancel(reason)) count++;
    this.queue = [];
    this.slots.clear();
    return count;
  }
  reopen() {
    this.halted = false;
  }
  // Paused tasks brought back from the store after a restart (records of
  // app/store.js "tasks" with status "paused"). They hold no words, so they
  // can't run: the person's Carry on asks what they were doing, and the
  // checkpoint makes it look first and ask before anything changes.
  restore(records = []) {
    const out = [];
    for (const record of records) {
      if (out.length >= restoredKept) break;
      if (
        !record ||
        record.status !== "paused" ||
        typeof record.id !== "string"
      )
        continue;
      if (this.find(record.id)) continue;
      let task;
      try {
        task = this.make({
          objective: "Aether restarted",
          id: record.id,
          lane: record.lane === "background" ? "background" : "foreground",
          priority: Number.isInteger(record.priority) ? record.priority : 0,
          needs: record.lane === "background" ? [] : undefined,
        });
      } catch {
        continue;
      }
      task.restored = true;
      task.to(S.PLANNING);
      task.to(S.PAUSED, "Paused · Aether restarted.");
      this.queue.push(task);
      out.push(task);
    }
    return out;
  }
  // Which group of the task sheet a task is in.
  group(task, time = this.clock()) {
    if (task.done) return "finished";
    if (task.status === S.PAUSED || task.held) return "waiting";
    if (task.status === S.CREATED)
      return task.scheduled != null && task.scheduled > time
        ? "scheduled"
        : "waiting";
    return "running";
  }
  // Plain JSON for the task sheet: names, states and the person's words for
  // the request, held in memory only (never stored).
  view(time = this.clock()) {
    const out = { running: [], waiting: [], scheduled: [], finished: [] };
    const waiting = this.waiting();
    for (const task of [...this.queue, ...this.finished]) {
      const group = this.group(task, time);
      const place = waiting.indexOf(task);
      out[group].push({
        id: task.id,
        objective: task.restored ? null : task.objective.slice(0, 200),
        lane: task.lane,
        status: task.status,
        reason: task.reason,
        role: task.role,
        can: {
          stop: !task.done,
          pause:
            !task.done &&
            task.status !== S.PAUSED &&
            !task.held &&
            (task.lane !== "background" || task.status === S.CREATED),
          resume: task.status === S.PAUSED || task.held,
          up: place > 0,
          down: place >= 0 && place < waiting.length - 1,
        },
      });
    }
    return out;
  }
  claim(task) {
    if (this.current !== task)
      throw new TaskError("busy", "Only the current task can use the desktop.");
  }
  snapshot() {
    return this.current ? this.current.snapshot() : null;
  }
}

module.exports = {
  Task,
  TaskError,
  Tasks,
  lanes,
  needsKinds,
  queueLimits,
  queueSetting,
  fingerprint,
  limits,
  matches,
  same,
  states,
  terminal,
  transitions,
  unconfirmed,
  verdicts,
};
