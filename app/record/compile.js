const { registry, tiers } = require("../tools/registry");
const { named: costly } = require("../controls/cost");
const { roles, safeName } = require("./watch");

// From a recording to a procedure (Phase 8B, PRODUCT.md LEARN-10 to
// LEARN-14). Pure: no clock, no file, no network, no model. The input is the
// frozen draft app/record/session.js hands back on Stop (what kind of control
// was used, its short name, a developer's id, when, to a tenth of a second).
// The output is a version 2 step list, the one procedure format
// (docs/prompts/08-plan-7-8-9-device.md), every step a registry tool call
// that check() accepts:
//
// - Noise goes: focus moves, an event the helper sent twice, a dialog opened
//   and cancelled straight away, and typing split by a focus move.
// - Typing becomes a parameter the person fills in on each run. The draft
//   holds no characters, so nothing typed can be kept, and parameters come
//   only from what the person did (typing into a field), never from words on
//   the screen. The field's short label is a hint for the person only.
// - A window or dialog that opened or closed after a step is that step's
//   expected outcome, and a wait for it.
// - A control with no name and no id can only be found by where it was:
//   that step is marked `last` (last resort) and always asks first.
// - A step on a control whose name sounds consequential (Send, Delete, Pay;
//   app/controls/cost.js) always asks first.
//
// Nothing here saves anything (app/record/procedures.js does that, only after
// the person has seen the preview and typed a name).

const most = 40;
const kinds = new Set([
  "focus",
  "invoke",
  "select",
  "typed",
  "opened",
  "closed",
]);
const fields = new Set(["edit", "document", "combobox"]);
const cancels =
  /^(?:cancel|close|no|dismiss|취소|닫기|아니요|取消|关闭|關閉|否)$/iu;
const autoId = /^[A-Za-z0-9_.-]{1,64}$/;
const expects = Object.freeze(["dialog", "window", "closed"]);

const plain = (value) =>
  !!value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype ||
    Object.getPrototypeOf(value) === null);

// One draft event, checked again (the draft is frozen, but it is still data):
// a known kind, a known role, a safe short name, a plain id.
function eventOf(e) {
  if (!plain(e) || !kinds.has(e.kind)) return null;
  if (!Number.isSafeInteger(e.at) || e.at < 0) return null;
  if (e.kind === "opened" || e.kind === "closed")
    return ["window", "dialog"].includes(e.role)
      ? { kind: e.kind, at: e.at, role: e.role }
      : null;
  if (!roles.includes(e.role)) return null;
  const name = typeof e.name === "string" ? safeName(e.name) : "";
  const id = typeof e.id === "string" && autoId.test(e.id) ? e.id : "";
  return { kind: e.kind, at: e.at, role: e.role, name, id };
}

const sameTarget = (a, b) =>
  a.role === b.role && a.name === b.name && a.id === b.id;

// Noise removal over the checked events, in order.
function clean(events) {
  // Focus moves are how the person got somewhere, not what they did.
  let list = events.filter((e) => e.kind !== "focus");
  // The helper can report one press twice (invoke and select of the same
  // control within half a second): keep the first.
  list = list.filter((e, i) => {
    const last = list[i - 1];
    return !(
      last &&
      (e.kind === "invoke" || e.kind === "select") &&
      (last.kind === "invoke" || last.kind === "select") &&
      sameTarget(e, last) &&
      e.at - last.at <= 500
    );
  });
  // A dialog opened and cancelled straight away is a mis-click: the press
  // that opened it, the opening, the Cancel and the closing all go.
  for (let i = 0; i + 3 < list.length; i++) {
    const [press, opened, cancel, closed] = list.slice(i, i + 4);
    if (
      (press.kind === "invoke" || press.kind === "select") &&
      opened.kind === "opened" &&
      cancel.kind === "invoke" &&
      cancels.test(cancel.name) &&
      closed.kind === "closed"
    ) {
      list.splice(i, 4);
      i = Math.max(-1, i - 2);
    }
  }
  // A window that opened and closed with nothing done in it.
  for (let i = 0; i + 1 < list.length; i++)
    if (list[i].kind === "opened" && list[i + 1].kind === "closed") {
      list.splice(i, 2);
      i = Math.max(-1, i - 2);
    }
  // Typing into the same field, split by what was removed, is one entry.
  return list.filter((e, i) => {
    const last = list[i - 1];
    return !(
      e.kind === "typed" &&
      last?.kind === "typed" &&
      sameTarget(e, last)
    );
  });
}

function rank(tier) {
  return tiers.indexOf(tier);
}

// The draft as a procedure: `{ ok: true, procedure }` or `{ ok: false,
// reason }` ("empty", "long", "app", "refused"). `tools` is the registry; a
// test passes another.
function compile(draft, { tools = registry } = {}) {
  if (!plain(draft) || !Array.isArray(draft.events))
    return { ok: false, reason: "empty" };
  const app =
    typeof draft.app === "string" &&
    /^[a-z0-9][a-z0-9_.-]{0,63}$/.test(draft.app)
      ? draft.app
      : null;
  if (!app) return { ok: false, reason: "app" };
  const events = [];
  for (const e of draft.events) {
    const checked = eventOf(e);
    if (checked) events.push(checked);
  }
  const steps = [];
  const params = [];
  for (const e of clean(events)) {
    if (e.kind === "opened" || e.kind === "closed") {
      const last = steps.at(-1);
      // An outcome belongs to the step before it, once.
      if (last && !last.expect)
        last.expect = e.kind === "closed" ? "closed" : e.role;
      continue;
    }
    const target = { role: e.role };
    if (e.name) target.name = e.name;
    if (e.id) target.auto = e.id;
    let step;
    if (e.kind === "typed") {
      if (!fields.has(e.role)) continue;
      const field = "input" + (params.length + 1);
      params.push({
        key: field,
        role: e.role,
        ...(e.name && { name: e.name }),
      });
      step = { tool: "desktop.type", ...target, field };
    } else if (e.name || e.id) {
      step = { tool: "workflow.click_named", ...target };
      if (costly(e.name)) step.ask = true;
    } else {
      // Nothing to find it by but where it was: a last resort, always asked.
      step = { tool: "desktop.click", ...target, last: true, ask: true };
    }
    steps.push(step);
  }
  if (!steps.length) return { ok: false, reason: "empty" };
  if (steps.length > most || params.length > 9)
    return { ok: false, reason: "long" };
  let tier = "read";
  for (const step of steps) {
    const result = tools.check(step.tool, argsOf(step), contextOf(step));
    if (!result.ok) return { ok: false, reason: "refused" };
    if (rank(result.tier) > rank(tier)) tier = result.tier;
  }
  return {
    ok: true,
    procedure: Object.freeze({
      v: 2,
      app,
      tier,
      steps: Object.freeze(steps.map((s) => Object.freeze(s))),
      fields: Object.freeze(params.map((p) => Object.freeze(p))),
    }),
  };
}

// What a step asks the registry for. The click by name is checked with the
// control's name, or its id when it has no name; typing with the parameter's
// placeholder, never a value.
function argsOf(step) {
  if (step.tool === "workflow.click_named")
    return { text: step.name || step.auto };
  if (step.tool === "desktop.type")
    return { effect: "none", text: "{{" + step.field + "}}" };
  return { effect: "none" };
}
function contextOf(step) {
  if (step.tool === "desktop.type")
    return { action: "type", text: "{{" + step.field + "}}" };
  if (step.tool === "desktop.click") return { action: "click" };
  return undefined;
}

// The preview in words, one line per step: an i18n key and its values. The
// names are the controls' own short names, shown as names, never followed.
function words(procedure) {
  return procedure.steps.map((step) => {
    const name = step.name || step.auto || "";
    let key;
    if (step.tool === "desktop.type")
      key = name
        ? "Type into “{name}”: you fill this in each time."
        : "Type into a field: you fill this in each time.";
    else if (step.last)
      key =
        "Click a control with no name: found only by where it was, so it always asks.";
    else key = "Click “{name}”.";
    const then = {
      dialog: "Then wait for a dialog.",
      window: "Then wait for a window.",
      closed: "Then wait for it to close.",
    }[step.expect];
    return {
      key,
      vars: { name },
      ...(then && { then }),
      ask: !!step.ask,
      last: !!step.last,
    };
  });
}

module.exports = { compile, words, clean, expects, most };
