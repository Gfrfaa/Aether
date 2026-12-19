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
// same step" without keeping (or leaking) what was typed.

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
// Two steps are "the same" when they would send the same input: id,
// bookkeeping and descriptions don't count.
const ignored = new Set(["id", "replanOf", "expected", "reason", "why"]);
function fingerprint(step) {
  const body = {};
  for (const [key, value] of Object.entries(step || {}))
    if (!ignored.has(key)) body[key] = value;
  return createHmac("sha256", secret)
    .update(JSON.stringify(canonical(body)))
    .digest("hex");
}

// Plain words only, kept short, so a stray object (or a screenshot) can't end
// up in the record.
function words(value, max = 300) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string")
    throw new TaskError("type", "Outcomes are plain words.");
  return value.slice(0, max);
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
    if (next === S.EXECUTING && this.owner) this.owner.claim(this);
    // A step that was running when the task left it may have happened.
    if (this.step && this.step.started && !controlling.has(next))
      this.settle("interrupted", reason || "The step was interrupted.");
    this.status = next;
    this.reason = words(reason);
    this.updated = this.now();
    if (terminal.has(next) && !this.signal.aborted)
      this.controller.abort(new TaskError(next.toLowerCase(), next));
    return this;
  }
  // Stop, from any live state. Says whether anything was cancelled.
  cancel(reason = "Stopped.") {
    if (this.done) return false;
    this.to(S.CANCELLED, reason);
    return true;
  }
  // The step the task is about to run. Gets an id if it has none. A step id
  // runs once; a replan is a new step that names the one it replaces.
  propose(step, { consequence, expected } = {}) {
    if (this.done) throw new TaskError("terminal", "This task has ended.");
    if (!step || typeof step.action !== "string")
      throw new TaskError("type", "A step needs an action.");
    if (this.step && this.step.started)
      throw new TaskError("busy", "Another step is still running.");
    const id = step.id || `${this.id}:${++this.count}`;
    if (this.prints.has(id) || this.steps.some((done) => done.id === id))
      throw new TaskError("repeat", "This step has already run.");
    const root = step.replanOf ? this.root(step.replanOf) : id;
    this.step = {
      id,
      root,
      action: step.action,
      // undefined means nobody checked, which recovery treats as costly.
      consequence,
      expected: words(expected ?? step.expected),
      fingerprint: fingerprint(step),
      started: false,
    };
    this.expected = this.step.expected;
    this.observed = null;
    this.updated = this.now();
    return id;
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
    this.step.started = true;
    this.prints.set(id, this.step.fingerprint);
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
    for (const value of this.prints.values()) if (value === print) return true;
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
  // Spend one replan for the chain of `id`. False when none are left.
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
  states,
  terminal,
  transitions,
  verdicts,
};
