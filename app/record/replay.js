const { registry, tiers } = require("../tools/registry");
const { checkSteps } = require("../tools/steps");
const { describe } = require("../locate");
const { roles } = require("./watch");
const { procedureName } = require("./procedures");

// Running a learned procedure (Phase 8D, PRODUCT.md LEARN-21 to LEARN-30).
// Pure: no clock of its own, no file, no network, no model, no input. It
// turns a stored procedure into desktop steps, checks every one of them
// before the first runs, and gives main.js a resolver that looks again just
// before each step. main.js runs the steps through runBatch(): the input
// lease, the approval window for every input step (Q12, option a), the
// locator and its recheck (LV1, LV2), verification and D5.
//
// - Only the person's own typed "run <name>" or their click on Run starts a
//   run (main.js passes `origin: "owner"`). Nothing here runs by itself, and
//   a schedule, a suggestion, a model reply or text on the screen can't call
//   it: none of them is a registry tool, and none reaches fill().
// - The whole procedure is checked first: every stored row again, then every
//   desktop step through the registry. One refusal refuses the run.
// - A click is found by the control's kind and name only, in the window in
//   front. A step saved as a last resort, or one with only a developer id,
//   has nothing the locator can find it by, and no position was ever kept:
//   the run is refused before any input, and says which step.
// - Blanks are filled only from what the person typed for this run. Values
//   are never stored and never become a name to look for.

const clicks = new Set(["workflow.click_named", "desktop.click"]);
const fieldRoles = new Set(["edit", "document", "combobox"]);
const expects = new Set(["dialog", "window", "closed"]);
const most = 40;
const blankMost = 9;
const valueMost = 5000;
const waitMost = 5000;

const plain = (value) =>
  !!value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));

// "run <name>" in the person's own words, typed. `run workflow …` stays the
// saved workflows' command (app/workflows.js).
const english = /^(?:please\s+)?run\s+(?!workflow\b)(.+?)(?:\s+now)?$/iu;
const korean = /^(.+?)\s*(?:을|를)?\s*실행(?:해|해줘|하기|해 줘)?$/u;
const chinese = /^(?:运行|運行|执行|執行)\s*(.+)$/u;
function runWords(input) {
  if (typeof input !== "string" || input.length > 200) return null;
  const text = input
    .normalize("NFKC")
    .trim()
    .replace(/[.!?。！？]+$/u, "")
    .replace(/\s+/g, " ");
  const match = english.exec(text) || chinese.exec(text) || korean.exec(text);
  if (!match) return null;
  const name = procedureName(match[1].replace(/^["“'‘]|["”'’]$/gu, ""));
  return name ? { name } : null;
}

// The locator's kinds are fewer than the recorder's: a kind it doesn't know
// is left out and the name alone is matched.
const locatorRoles = new Set([
  "button",
  "link",
  "tab",
  "radio",
  "checkbox",
  "menuitem",
  "edit",
  "combobox",
  "list",
  "listitem",
]);
function targetOf(row) {
  const target = { name: row.name };
  if (locatorRoles.has(row.role)) target.role = row.role;
  return describe(target) ? target : null;
}

const refuse = (reason, step) => ({
  ok: false,
  reason,
  ...(step !== undefined && { step }),
});

// A stored procedure as a plan to run, or why not. `step` is the 1-based
// step a refusal is about. Reasons: "invalid" (the record isn't one SkyFall
// wrote), "long", "last" (a last-resort step), "unnamed" (only a developer
// id), "refused" (the registry said no). `tools` is the registry; a test
// passes another.
function planOf(record, { tools = registry } = {}) {
  if (!plain(record) || record.source !== "learned" || record.v !== 2)
    return refuse("invalid");
  if (
    typeof record.id !== "string" ||
    !/^[A-Za-z0-9_.:-]{1,64}$/.test(record.id)
  )
    return refuse("invalid");
  if (!procedureName(record.name)) return refuse("invalid");
  if (
    typeof record.app !== "string" ||
    !/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(record.app)
  )
    return refuse("invalid");
  const rows = record.plan;
  if (!Array.isArray(rows) || !rows.length) return refuse("invalid");
  if (rows.length > most) return refuse("long");
  const inputs = Array.isArray(record.inputs) ? record.inputs : [];
  if (inputs.length > blankMost) return refuse("long");
  const blanks = [];
  for (const input of inputs) {
    if (
      !plain(input) ||
      typeof input.key !== "string" ||
      !/^input[1-9]$/.test(input.key) ||
      !fieldRoles.has(input.role) ||
      blanks.some((b) => b.key === input.key)
    )
      return refuse("invalid");
    blanks.push({
      key: input.key,
      role: input.role,
      ...(typeof input.name === "string" && input.name && { name: input.name }),
    });
  }
  const steps = [];
  const used = new Set();
  let tier = "read";
  for (const [index, row] of rows.entries()) {
    const n = index + 1;
    if (!plain(row) || !roles.includes(row.role)) return refuse("invalid", n);
    if (row.expect !== undefined && !expects.has(row.expect))
      return refuse("invalid", n);
    // Nothing to find it by but where it was, and where it was isn't kept.
    if (row.last === true || row.tool === "desktop.click")
      return refuse("last", n);
    let step;
    if (row.tool === "workflow.click_named") {
      if (typeof row.name !== "string" || !row.name)
        return refuse(row.auto ? "unnamed" : "invalid", n);
      const target = targetOf(row);
      if (!target) return refuse("invalid", n);
      const checked = tools.check("workflow.click_named", { text: row.name });
      if (!checked.ok) return refuse("refused", n);
      step = { kind: "click", target, tier: checked.tier };
    } else if (row.tool === "desktop.type") {
      const blank = blanks.find((b) => b.key === row.field);
      if (!blank || !fieldRoles.has(row.role) || used.has(row.field))
        return refuse("invalid", n);
      used.add(row.field);
      const checked = tools.check(
        "desktop.type",
        { effect: "none", text: "{{" + row.field + "}}" },
        { action: "type", text: "{{" + row.field + "}}" },
      );
      if (!checked.ok) return refuse("refused", n);
      step = {
        kind: "type",
        field: row.field,
        role: row.role,
        tier: checked.tier,
      };
    } else return refuse("refused", n);
    if (row.expect) step.expect = row.expect;
    if (row.ask === true) step.ask = true;
    if (tiers.indexOf(step.tier) > tiers.indexOf(tier)) tier = step.tier;
    steps.push(Object.freeze(step));
  }
  // A blank no step types into is a record SkyFall didn't write.
  if (blanks.some((b) => !used.has(b.key))) return refuse("invalid");
  // The desktop steps themselves, with a stand-in for each blank, through the
  // same checks every batch passes (validate() and the registry).
  try {
    for (const step of desktopSteps(
      steps,
      blanks.map(() => "x"),
    ))
      checkSteps([step], tools);
  } catch {
    return refuse("refused");
  }
  return {
    ok: true,
    plan: Object.freeze({
      id: record.id,
      name: record.name,
      app: record.app,
      rev: Number.isSafeInteger(record.rev) ? record.rev : 1,
      tier,
      steps: Object.freeze(steps),
      blanks: Object.freeze(blanks.map((b) => Object.freeze(b))),
    }),
  };
}

function desktopSteps(steps, values) {
  let filled = 0;
  return steps.map((step) =>
    step.kind === "click"
      ? { action: "click", target: { ...step.target } }
      : { action: "type", text: values[filled++] },
  );
}

// What the person typed for this run, blank by blank. Each value only ever
// becomes the text of its own typing step: never a name to look for, never
// a key, never stored.
function validValue(value) {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= valueMost &&
    !/[\u0000-\u0008\u000b-\u001f\u007f\u2028\u2029]/u.test(value)
  );
}
// The steps to run, or a refusal. Only `origin: "owner"`.
function fill(plan, values, { origin, tools = registry } = {}) {
  if (origin !== "owner") return { ok: false, reason: "not-owner" };
  if (!plan || !Array.isArray(plan.steps)) return { ok: false, reason: "none" };
  if (
    !Array.isArray(values) ||
    values.length !== plan.blanks.length ||
    !values.every(validValue)
  )
    return { ok: false, reason: "blanks" };
  const steps = desktopSteps(plan.steps, values);
  try {
    // Every step, before the first one runs.
    for (const step of steps) checkSteps([step], tools);
  } catch {
    return { ok: false, reason: "refused" };
  }
  return { ok: true, steps };
}

// Thrown just before a step, so nothing of it is sent. main.js shows the
// message in the person's language; it starts "Paused · " like every pause.
class ReplayStop extends Error {
  constructor(code, step) {
    super(stopWords[code] ?? stopWords.changed);
    this.code = code;
    this.step = step;
  }
}
const stopWords = {
  app: "Paused · The program in front isn’t the one this procedure runs in. Nothing more was done.",
  field:
    "Paused · The field that has the keyboard isn’t the kind this procedure types into. Nothing more was done.",
  unseen:
    "Paused · The window this procedure waits for didn’t appear. Nothing more was done.",
  changed: "Paused · The procedure changed. Nothing more was done.",
};

// Called by execute() just before each step, in order, after its own
// takeover check. It never adds, changes or orders a step: it returns the
// step it was given, or throws so nothing of the step is sent.
//
// - front(): the program in front, as the store keeps it ("notepad.exe").
// - window(): an opaque token for the window in front.
// - field(): the field that has the keyboard, { kind, password, enabled },
//   or null.
// - pause(ms): waits, then main.js's check() runs again (takeover, Stop).
// - same(): false once the procedure was edited, restored or deleted.
function resolver(plan, { front, window, field, pause, same = () => true }) {
  let index = 0;
  const seen = [];
  const at = (fn) => {
    try {
      return fn();
    } catch {
      return null;
    }
  };
  // The typing step resolved last, for beforeTyping() below.
  let typing = null;
  const fits = (focused, planned) =>
    !!focused &&
    focused.password === false &&
    focused.enabled === true &&
    focused.kind === planned.role;
  const resolve = async (step, check) => {
    const i = index++;
    typing = null;
    const planned = plan.steps[i];
    if (!planned) throw new ReplayStop("changed", i + 1);
    if (!same()) throw new ReplayStop("changed", i + 1);
    const kind = step?.action === "type" ? "type" : "click";
    if (kind !== planned.kind) throw new ReplayStop("changed", i + 1);
    // The step before said a window opens or closes: wait for the window in
    // front to change, checking for a takeover all the while.
    const before = plan.steps[i - 1];
    if (before?.expect) {
      const was = seen[i - 1];
      let waited = 0;
      while (at(window) === was) {
        if (waited >= waitMost) throw new ReplayStop("unseen", i + 1);
        await pause(100);
        await check();
        waited += 100;
      }
    }
    if (at(front) !== plan.app) throw new ReplayStop("app", i + 1);
    if (kind === "type") {
      let focused = null;
      try {
        focused = await field();
      } catch {}
      await check();
      if (!fits(focused, planned)) throw new ReplayStop("field", i + 1);
    }
    seen[i] = at(window);
    if (kind === "type") typing = { i, planned, window: seen[i] };
    if (!same()) throw new ReplayStop("changed", i + 1);
    return step;
  };
  // Final review 1, finding 5: execute() calls this after the approval
  // question and just before the keys are sent (guard.before's
  // beforeTyping). The field is read again; a different program, window or
  // field, or a password field, stops the step before anything is typed.
  resolve.beforeTyping = async () => {
    if (!typing) throw new ReplayStop("field", index);
    const { i, planned } = typing;
    if (!same()) throw new ReplayStop("changed", i + 1);
    if (at(front) !== plan.app) throw new ReplayStop("app", i + 1);
    if (at(window) !== typing.window) throw new ReplayStop("field", i + 1);
    let focused = null;
    try {
      focused = await field();
    } catch {}
    if (!fits(focused, planned)) throw new ReplayStop("field", i + 1);
  };
  return resolve;
}

// A dry run: each click's target looked for in the window in front, found
// ones outlined, nothing sent. It is given no input, no lease and no
// approval, only the locator's locate() and the overlay's outline(); a
// target that is found is never rechecked, so it can't be used for input.
// Rows: { step, state } with state "found", "missing", "ambiguous",
// "disabled", "unsure" or "blank" (typed into the field with the keyboard).
async function dryRun(plan, { locate, outline, signal }) {
  const rows = [];
  for (const [index, step] of plan.steps.entries()) {
    if (signal?.aborted) break;
    if (step.kind === "type") {
      rows.push({ step: index + 1, state: "blank" });
      continue;
    }
    let code = "missing";
    let found = null;
    try {
      found = await locate(step.target, {
        signal,
        report: (why) => (code = why),
      });
    } catch {
      found = null;
    }
    if (signal?.aborted) break;
    if (found?.point) {
      try {
        outline({ step: index + 1, x: found.point.x, y: found.point.y });
      } catch {}
      rows.push({ step: index + 1, state: "found" });
    } else
      rows.push({
        step: index + 1,
        state: ["ambiguous", "disabled", "unsure"].includes(code)
          ? code
          : "missing",
      });
  }
  return rows;
}

module.exports = {
  runWords,
  planOf,
  fill,
  resolver,
  dryRun,
  ReplayStop,
  stopWords,
  waitMost,
};
