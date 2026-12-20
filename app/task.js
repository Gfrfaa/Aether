const { createHmac, randomBytes, randomUUID } = require("node:crypto");
const { appName, folders, normalizeShortcut, programs } = require("./commands");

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
//   of the task. Near misses can't be told from repeats (a click 30 units
//   away on the same button, "press enter" then type "\n", "hello" then
//   "hello "), so the only way on is to end the task and ask the person;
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
  [S.EXECUTING]: [
    S.VERIFYING,
    S.WAITING_FOR_APPROVAL,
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
function matcher(step) {
  const { exact, cells } = parts(step);
  let all = [{}];
  for (const key of Object.keys(cells))
    all = all.flatMap((done) =>
      [-1, 0, 1].map((d) => ({ ...done, [key]: cells[key] + d })),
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
// How a task ends when its steps acted but SkyFall's own checks didn't
// confirm every one of them (Phase 4A). It replaces any other reason for
// COMPLETED, so nothing can claim more than the evidence.
const unconfirmed = "Finished, but SkyFall couldn’t confirm the result.";
function ending(value, next) {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return value.slice(0, 300);
  return endings[next];
}

class Task {
  constructor({ objective, permissions = [], id, owner = null, now } = {}) {
    if (typeof objective !== "string" || !objective.trim())
      throw new TaskError("type", "A task needs an objective.");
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
    this.updated = this.now();
    if (terminal.has(next) && !this.signal.aborted)
      this.controller.abort(new TaskError(next.toLowerCase(), next));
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
  propose(step, { consequence, expected, own = false } = {}) {
    if (this.done) throw new TaskError("terminal", "This task has ended.");
    const bad = malformed(step);
    if (bad) throw new TaskError("type", bad);
    if (this.step && this.step.started)
      throw new TaskError("busy", "Another step is still running.");
    if (step.id && (this.prints.has(step.id) || this.known(step.id)))
      throw new TaskError("repeat", "This step has already run.");
    const refused = this.blocked(step);
    if (refused) throw new TaskError("repeat", refused);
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
    return this.steps.some((done) => done.uncertain && matches(done, step));
  }
  // True once an input step's outcome is uncertain: from then on no input
  // step runs in this task. Read from the records, so it can't be reset.
  get locked() {
    return this.steps.some((done) => done.uncertain && inputs.has(done.action));
  }
  // Why `step` may not run because of an earlier uncertain step (D5), in
  // plain words, or null. Used by propose(), start() and recovery.allow().
  blocked(step) {
    if (inputs.has(step?.action) && this.locked)
      return "An earlier step may already have happened, so SkyFall won't send more input in this task. Check the screen and ask again.";
    if (
      step?.action === "open" &&
      this.steps.some(
        (done) =>
          done.uncertain &&
          done.action === "open" &&
          done.target === target(step.text),
      )
    )
      return "That may already have opened, so SkyFall won't open it again.";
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
    if (inputs.has(step.action) && this.locked)
      throw new TaskError(
        "repeat",
        "An earlier step may already have happened, so SkyFall won't send more input in this task.",
      );
    if (
      step.action === "open" &&
      this.steps.some(
        (done) =>
          done.uncertain &&
          done.action === "open" &&
          done.target === step.target,
      )
    )
      throw new TaskError(
        "repeat",
        "That may already have opened, so SkyFall won't open it again.",
      );
    if (this.steps.some((done) => done.uncertain && overlaps(done, step)))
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
  }
  // What the verifier found. `outcome` is a verdict.
  finish(id, outcome, observed = null) {
    if (!verdicts.includes(outcome))
      throw new TaskError("type", `Unknown verdict ${outcome}.`);
    if (!this.step || this.step.id !== id || !this.step.started)
      throw new TaskError("unknown", "That step isn't running.");
    return this.settle(outcome, observed);
  }
  settle(outcome, observed) {
    const { started, ...step } = this.step;
    const record = Object.freeze({
      ...step,
      outcome,
      uncertain: uncertainOutcomes.has(outcome),
      observed: words(observed),
    });
    this.steps.push(record);
    this.observed = record.observed;
    this.step = null;
    this.updated = this.now();
    return record;
  }
  // True when a step that would send the same input has already run here.
  ran(step) {
    for (const print of this.prints.values())
      if (matches(print, step)) return true;
    return false;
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
  // What SkyFall's own checks say about the result (Phase 4A), from the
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
class Tasks {
  constructor({ now } = {}) {
    this.now = now;
    this.current = null;
  }
  create({ objective, permissions, id } = {}) {
    if (this.current?.controlling)
      throw new TaskError("busy", "Another task is using the desktop.");
    const task = new Task({
      objective,
      permissions,
      id,
      owner: this,
      now: this.now,
    });
    if (this.current && !this.current.done)
      this.current.cancel("Replaced by a new request.");
    this.current = task;
    return task;
  }
  claim(task) {
    if (this.current !== task)
      throw new TaskError("busy", "Only the current task can use the desktop.");
  }
  cancel(reason) {
    return this.current ? this.current.cancel(reason) : false;
  }
  snapshot() {
    return this.current ? this.current.snapshot() : null;
  }
}

module.exports = {
  Task,
  TaskError,
  Tasks,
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
