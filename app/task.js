const { createHmac, randomBytes, randomUUID } = require("node:crypto");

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
// Duplicate prevention (D5) lives here, not only in recovery: propose() and
// start() refuse any step that would send the same input as a finished step
// whose outcome is uncertain (unverified, changed, interrupted), whatever id
// it carries. A step that was verified may be repeated in an ordinary round
// (Tab twice, scroll again). recovery.allow() is the stricter gate for
// recovery proposals. Budgets are enforced where steps are handed out:
// propose() refuses when no rounds are left, and a replan (`replanOf`) is
// charged to its chain when it is proposed.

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
// A step that ran and was not confirmed either way. It may have happened, so
// it is never run again.
const uncertainOutcomes = new Set(["unverified", "changed", "interrupted"]);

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
// fields that say what goes out count: ids, bookkeeping, descriptions and
// model-chosen annotations such as `effect` don't, and nor does any field not
// listed here. Text and keys are compared exactly. Positions and sizes (the
// 0–1000 grid) are put in cells of 25, and a step matches the cells around
// it too, so two positions within 25 grid units on both axes always match
// (nearby positions up to 49 units apart may also match; refusing those is
// the safe side).
const inputKeys = [
  "action",
  "text",
  "keys",
  "x",
  "y",
  "w",
  "h",
  "dx",
  "dy",
  "seconds",
  "button",
];
const positional = new Set(["x", "y", "w", "h"]);
const cell = 25;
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
  for (const key of inputKeys) {
    const value = step && typeof step === "object" ? step[key] : undefined;
    if (value === undefined) continue;
    if (positional.has(key) && Number.isFinite(value))
      cells[key] = Math.floor(value / cell);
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
// The fingerprints of every step that counts as the same as this one: its own
// cells and each neighbouring cell, per positional field.
function neighbours(step) {
  const { exact, cells } = parts(step);
  let all = [{}];
  for (const key of Object.keys(cells))
    all = all.flatMap((done) =>
      [-1, 0, 1].map((d) => ({ ...done, [key]: cells[key] + d })),
    );
  return new Set(all.map((each) => hash(exact, each)));
}
// Whether two steps would send the same input.
function same(a, b) {
  return neighbours(a).has(fingerprint(b));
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
    const text = terminal.has(next) ? ending(reason, next) : words(reason);
    if (next === S.EXECUTING && this.owner) this.owner.claim(this);
    // A step that was running when the task left it may have happened.
    if (this.step && this.step.started && !controlling.has(next))
      this.settle("interrupted", text || "The step was interrupted.");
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
  propose(step, { consequence, expected } = {}) {
    if (this.done) throw new TaskError("terminal", "This task has ended.");
    if (!step || typeof step.action !== "string")
      throw new TaskError("type", "A step needs an action.");
    if (this.step && this.step.started)
      throw new TaskError("busy", "Another step is still running.");
    if (step.id && (this.prints.has(step.id) || this.known(step.id)))
      throw new TaskError("repeat", "This step has already run.");
    if (this.matchesUncertain(step))
      throw new TaskError(
        "repeat",
        "This step may already have happened, so it won't run again.",
      );
    if (this.rounds <= 0)
      throw new TaskError("budget", "No reasoning rounds are left.");
    const root = step.replanOf ? this.root(step.replanOf) : null;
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
      expected: wanted,
      fingerprint: fingerprint(step),
      near: neighbours(step),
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
    const print = fingerprint(step);
    return this.steps.some((done) => done.uncertain && done.near.has(print));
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
    const print = this.step.fingerprint;
    if (this.steps.some((done) => done.uncertain && done.near.has(print)))
      throw new TaskError(
        "repeat",
        "This step may already have happened, so it won't run again.",
      );
    this.step.started = true;
    this.prints.set(id, this.step.near);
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
    const print = fingerprint(step);
    for (const near of this.prints.values()) if (near.has(print)) return true;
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
  same,
  states,
  terminal,
  transitions,
  verdicts,
};
