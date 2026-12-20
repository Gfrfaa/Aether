const { createHash } = require("node:crypto");
const { powerOk, batteryLevel } = require("./schedule");

// Proactive suggestions (Phase 9, PRODUCT.md PROACT-1 to PROACT-12).
//
// Off by default: each kind has its own switch (the `suggestKinds` setting),
// and only the person's click in SkyFall's own task list turns one on. The
// rules read only SkyFall's own local store (app/store.js): task history as
// tool codes and times, paused checkpoints, learned procedures' steps and
// names, and earlier suggestions. Never the screen, a file, the clipboard, a
// browser, a notification or a model: no text from outside can make a
// suggestion, and nothing here asks Claude whether to make one.
//
// A suggestion is only shown. Accepting it needs the person's click on one
// they have seen in the task list (`origin: "owner"`); what comes back is a
// hand-off naming what to start, which main.js starts as the person's own
// request, with every review it always has. No timer, tick, event, toast or
// model reply reaches answer().
//
// Quiet by default: at most three a day (the `suggestDaily` setting, 1 to
// 10), an hour apart; none in quiet hours, on battery below the schedules'
// level, with a full-screen app, in Gaming or Presentation mode or with
// lowResource on, while a microphone or camera is in use or that can't be
// ruled out (Q15), while the person types, with an excluded app in front or
// while SkyFall is busy. A held suggestion records nothing.

const KINDS = Object.freeze(["repeat", "resume", "usual", "simpler"]);
// Kinds whose "do it" runs a learned procedure: they stay off until SkyFall
// can run one (Phase 8D).
const NEEDS_RUNNER = new Set(["usual", "simpler"]);
const DEFAULT_DAILY = 3;
const GAP = 3600e3;
const TICK = 3600e3;
const EVENT_GAP = 5 * 60e3;
const SNOOZE = 24 * 3600e3;
const ACCEPTED_REST = 7 * 24 * 3600e3;
const IGNORED_LIMIT = 2;
const HISTORY_DAYS = 30;
const USUAL_DAYS = 21;
const USUAL_RUNS = 3;
const USUAL_WINDOW = 45 * 60e3;
const SIMPLER_RECENT = 10 * 60e3;
const RESUME_AFTER = 3600e3;
const MAX_PENDING = 3;
const HISTORY_SHOWN = 20;
const DAY = 24 * 3600e3;

// The kinds that are on: only known names, once each, in a fixed order.
function kindsOn(value, { canRun = false } = {}) {
  if (!Array.isArray(value)) return [];
  return KINDS.filter(
    (kind) => value.includes(kind) && (canRun || !NEEDS_RUNNER.has(kind)),
  );
}
// A setting's check (app/options.js): known kinds, each once.
function validKinds(value) {
  return (
    Array.isArray(value) &&
    value.length <= KINDS.length &&
    new Set(value).size === value.length &&
    value.every((kind) => KINDS.includes(kind))
  );
}
function dailyLimit(value) {
  return Number.isInteger(value) && value >= 1 && value <= 10
    ? value
    : DEFAULT_DAILY;
}

// A short code for what a suggestion is about; the store keeps this, never
// the steps or a name.
function digest(kind, key) {
  return createHash("sha256")
    .update(kind + "\u0000" + key)
    .digest("hex")
    .slice(0, 16);
}

// Step codes as history keeps them ("click") and as a learned procedure
// names them ("desktop.click"; a click by name, "workflow.click_named", runs
// as a click, Phase 8D).
const bare = (tool) =>
  typeof tool !== "string"
    ? ""
    : tool === "workflow.click_named"
      ? "click"
      : tool.replace(/^desktop\./, "");
function sequence(tools) {
  return Array.isArray(tools) ? tools.map(bare).filter(Boolean) : [];
}
function procedureSteps(procedure) {
  if (Array.isArray(procedure?.plan))
    return sequence(procedure.plan.map((row) => row?.tool));
  return sequence(procedure?.tools);
}
const keyOf = (steps) => steps.join(">");
function startOfDay(time) {
  const d = new Date(time);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function minuteOfDay(time) {
  const d = new Date(time);
  return d.getHours() * 60 + d.getMinutes();
}

// Every suggestion the rules would make now, best first. Pure: the records
// come from the store and nothing else.
function candidates({
  tasks = [],
  procedures = [],
  now,
  kinds = [],
  hours = 24,
}) {
  const out = [];
  const on = new Set(kinds);
  const finished = tasks.filter(
    (task) =>
      task?.status === "done" &&
      Number.isSafeInteger(task.startedAt) &&
      task.startedAt <= now &&
      now - task.startedAt <= HISTORY_DAYS * DAY,
  );
  const learned = procedures
    .filter((p) => p?.approved === true && typeof p.id === "string")
    .map((p) => ({ id: p.id, name: p.name, steps: procedureSteps(p) }))
    .filter((p) => p.steps.length >= 2 && typeof p.name === "string");
  const covered = new Set(learned.map((p) => keyOf(p.steps)));

  if (on.has("resume")) {
    const paused = tasks
      .filter(
        (task) =>
          task?.status === "paused" &&
          typeof task.id === "string" &&
          Number.isSafeInteger(task.pausedAt) &&
          now - task.pausedAt >= RESUME_AFTER &&
          now - task.pausedAt <= hours * 3600e3,
      )
      .sort((a, b) => b.pausedAt - a.pausedAt);
    for (const task of paused)
      out.push({
        kind: "resume",
        about: digest("resume", task.id),
        ref: task.id,
        values: { hours: Math.floor((now - task.pausedAt) / 3600e3) },
      });
  }

  if (on.has("simpler")) {
    const last = finished
      .filter((task) => Number.isSafeInteger(task.endedAt))
      .sort((a, b) => b.endedAt - a.endedAt)[0];
    if (last && now - last.endedAt <= SIMPLER_RECENT) {
      const steps = sequence(last.tools);
      const match = learned.find(
        (p) => keyOf(p.steps) === keyOf(steps) && last.parent !== p.id,
      );
      if (match)
        out.push({
          kind: "simpler",
          about: digest("simpler", match.id),
          ref: match.id,
          values: { name: match.name, steps: steps.length },
        });
    }
  }

  if (on.has("usual")) {
    const today = startOfDay(now);
    const minute = minuteOfDay(now);
    for (const p of learned) {
      // A run of the procedure itself (8D names it as the task's parent),
      // or the same steps done by hand.
      const runs = finished.filter(
        (task) =>
          (task.parent === p.id ||
            keyOf(sequence(task.tools)) === keyOf(p.steps)) &&
          now - task.startedAt <= USUAL_DAYS * DAY,
      );
      if (runs.some((task) => task.startedAt >= today)) continue;
      const days = new Set(
        runs
          .filter((task) => {
            const gap = Math.abs(minuteOfDay(task.startedAt) - minute);
            return Math.min(gap, 1440 - gap) * 60e3 <= USUAL_WINDOW;
          })
          .map((task) => startOfDay(task.startedAt)),
      );
      if (days.size >= USUAL_RUNS)
        out.push({
          kind: "usual",
          about: digest("usual", p.id),
          ref: p.id,
          values: { name: p.name, days: days.size },
        });
    }
  }

  if (on.has("repeat")) {
    const groups = new Map();
    for (const task of finished) {
      const steps = sequence(task.tools);
      if (steps.length < 2) continue;
      const key = keyOf(steps);
      if (covered.has(key)) continue;
      const group = groups.get(key) ?? { steps: steps.length, count: 0 };
      group.count++;
      groups.set(key, group);
    }
    const repeated = [...groups.entries()]
      .filter(([, group]) => group.count >= 3)
      .sort((a, b) => b[1].count - a[1].count);
    for (const [key, group] of repeated)
      out.push({
        kind: "repeat",
        about: digest("repeat", key),
        values: { count: group.count, steps: group.steps },
      });
  }
  return out;
}

// What the person's earlier choices say about one suggestion now: null when
// it may be shown, or why not.
function stateOf(records, about, now) {
  const mine = records
    .filter((r) => r.about === about)
    .sort((a, b) => a.createdAt - b.createdAt);
  if (mine.some((r) => r.outcome === "never")) return "never";
  // Ignored: shown, and the next thing about it was another showing, or
  // nothing at all.
  let ignored = 0;
  for (let i = 0; i < mine.length; i++) {
    const next = mine[i + 1];
    if (mine[i].outcome === "shown" && (!next || next.outcome === "shown"))
      ignored++;
  }
  if (ignored >= IGNORED_LIMIT) return "ignored";
  const last = mine.at(-1);
  if (last?.outcome === "snoozed" && now - last.createdAt < SNOOZE)
    return "snoozed";
  if (last?.outcome === "accepted" && now - last.createdAt < ACCEPTED_REST)
    return "accepted";
  return null;
}

// Why now is not a good moment, or null. Every fact must say so plainly; a
// missing or unclear one holds.
function hold(facts) {
  if (!facts || typeof facts !== "object") return "unknown";
  if (facts.busy !== false) return "busy";
  if (facts.typing !== false) return "typing";
  if (facts.front !== "no") return "excluded";
  if (facts.quiet !== false) return "quiet";
  if (facts.fullScreen !== false) return "full-screen";
  if (facts.mode != null || facts.lowResource !== false) return "mode";
  if (!powerOk(facts.power, batteryLevel(facts.level))) return "battery";
  if (facts.call !== "no") return "call";
  return null;
}

// Whether `reg query … /s /v LastUsedTimeStop` says a microphone or camera
// is in use: Windows writes 0 there while an app holds it. "unknown" when
// the output isn't a finished search.
function inUse(output) {
  if (typeof output !== "string" || !/End of search:/i.test(output))
    return "unknown";
  return /LastUsedTimeStop\s+REG_QWORD\s+0x0+\s*$/im.test(output)
    ? "yes"
    : "no";
}
const consentStore =
  "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\";
// A call or a shared screen, as near as Windows tells (Q15): a microphone or
// camera in use. `run(file, args)` resolves to reg.exe's output; main.js
// starts it with an argv array, no shell. Anything else is "unknown".
async function callFact({
  run,
  platform = process.platform,
  root = "C:\\Windows",
}) {
  if (platform !== "win32" || typeof run !== "function") return "unknown";
  const reg = root.replace(/\\+$/, "") + "\\System32\\reg.exe";
  let answer = "no";
  for (const device of ["microphone", "webcam"]) {
    let output;
    try {
      output = await run(reg, [
        "query",
        consentStore + device,
        "/s",
        "/v",
        "LastUsedTimeStop",
      ]);
    } catch {
      return "unknown";
    }
    const said = inUse(output);
    if (said === "unknown") return "unknown";
    if (said === "yes") answer = "yes";
  }
  return answer;
}

const choices = { accept: "accepted", later: "snoozed", never: "never" };

function createSuggester({
  store,
  now = Date.now,
  kinds = () => [],
  daily = () => undefined,
  canRun = () => false,
  hours = () => 24,
  facts = async () => null,
  notify = () => {},
  changed = () => {},
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  // In memory only: what is offered now, by a fresh id. Each holds the
  // store record of its showing, so a wipe of the store drops it too.
  const pending = new Map();
  let serial = 0;
  let lastRun = null;
  let running = false;
  let timer = null;

  const ask = (fn, fallback) => {
    try {
      return fn();
    } catch {
      return fallback;
    }
  };
  const on = () =>
    kindsOn(ask(kinds, []), { canRun: ask(canRun, false) === true });
  const records = () => store.list("suggestions");

  // Pending suggestions whose showing is no longer stored (the person wiped
  // the store) are gone.
  function prune(list = records()) {
    const ids = new Set(list.map((r) => r.id));
    for (const [id, item] of pending)
      if (!ids.has(item.record)) pending.delete(id);
  }

  async function poke(event = "tick") {
    const active = on();
    if (!active.length) return { reason: "off" };
    const time = now();
    const gap = event === "tick" ? TICK : EVENT_GAP;
    if (running) return { reason: "running" };
    if (lastRun !== null && time - lastRun < gap) return { reason: "soon" };
    lastRun = time;
    running = true;
    try {
      const history = records();
      prune(history);
      if (pending.size >= MAX_PENDING) return { reason: "full" };
      const shown = history.filter((r) => r.outcome === "shown");
      const today = startOfDay(time);
      if (
        shown.filter((r) => r.createdAt >= today).length >=
        dailyLimit(ask(daily, undefined))
      )
        return { reason: "budget" };
      const latest = shown.reduce(
        (m, r) => Math.max(m, r.createdAt),
        -Infinity,
      );
      if (time - latest < GAP) return { reason: "budget" };
      const offered = new Set([...pending.values()].map((p) => p.about));
      const found = candidates({
        tasks: store.list("tasks"),
        procedures: store.list("procedures"),
        now: time,
        kinds: active,
        hours: ask(hours, 24),
      }).find(
        (c) =>
          !offered.has(c.about) && stateOf(history, c.about, time) === null,
      );
      if (!found) return { reason: "none" };
      let read = null;
      try {
        read = await facts();
      } catch {
        read = null;
      }
      const held = hold(read);
      if (held) return { reason: held };
      // Rechecked after the wait: switched off meanwhile shows nothing.
      if (!on().includes(found.kind)) return { reason: "off" };
      const added = store.add("suggestions", {
        kind: found.kind,
        about: found.about,
        outcome: "shown",
      });
      if (!added.ok) return { reason: "store" };
      const id = "sug-" + ++serial;
      pending.set(id, { ...found, id, record: added.id, seen: false });
      ask(notify);
      ask(changed);
      return { shown: found.kind };
    } finally {
      running = false;
    }
  }

  return {
    enabled: () => on().length > 0,
    poke,
    // One timer, once an hour. With every kind off it runs no rule.
    start() {
      if (timer) return;
      const again = () => {
        timer = setTimer(() => {
          void poke("tick").catch(() => {});
          again();
        }, TICK);
        timer?.unref?.();
      };
      again();
    },
    stop() {
      if (timer) clearTimer(timer);
      timer = null;
    },
    // main.js calls this once the list with these suggestions has reached
    // the bar while open. Only a seen suggestion can be accepted.
    seen(ids) {
      for (const id of Array.isArray(ids) ? ids : [])
        if (pending.has(id)) pending.get(id).seen = true;
    },
    // The person's choice. Only their click in the task list passes
    // `origin: "owner"`.
    answer(id, choice, { origin } = {}) {
      const item = typeof id === "string" ? pending.get(id) : undefined;
      if (!item) return { ok: false, reason: "not-found" };
      if (!Object.hasOwn(choices, choice))
        return { ok: false, reason: "choice" };
      if (origin !== "owner") return { ok: false, reason: "not-owner" };
      if (!item.seen) return { ok: false, reason: "unseen" };
      const added = store.add("suggestions", {
        kind: item.kind,
        about: item.about,
        outcome: choices[choice],
      });
      if (!added.ok) return { ok: false, reason: "store" };
      pending.delete(id);
      ask(changed);
      if (choice !== "accept") return { ok: true };
      const handoff = { kind: item.kind };
      if (item.ref) handoff.ref = item.ref;
      if (item.values?.name) handoff.name = item.values.name;
      return { ok: true, handoff };
    },
    // What the task list shows: what is offered, each kind's switch, and the
    // latest choices. Values are counts, hours and the owner's own
    // procedure names; main.js puts them into fixed sentences.
    view() {
      const list = records();
      prune(list);
      const enabled = new Set(on());
      const runner = ask(canRun, false) === true;
      return {
        pending: [...pending.values()].map((p) => ({
          id: p.id,
          kind: p.kind,
          values: { ...p.values },
        })),
        kinds: KINDS.map((kind) => ({
          kind,
          on: enabled.has(kind),
          available: runner || !NEEDS_RUNNER.has(kind),
        })),
        history: list
          .filter((r) => r.outcome !== "shown")
          .slice(-HISTORY_SHOWN)
          .reverse()
          .map((r) => ({ kind: r.kind, outcome: r.outcome, at: r.createdAt })),
      };
    },
    // Restart, quit or the emergency stop: nothing pending stays offered.
    forget() {
      pending.clear();
    },
  };
}

module.exports = {
  KINDS,
  NEEDS_RUNNER,
  DEFAULT_DAILY,
  GAP,
  TICK,
  EVENT_GAP,
  SNOOZE,
  createSuggester,
  candidates,
  stateOf,
  hold,
  inUse,
  callFact,
  kindsOn,
  validKinds,
  dailyLimit,
  digest,
};
