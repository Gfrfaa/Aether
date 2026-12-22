const { createHash } = require("node:crypto");

// Schedules (Phase 7D), the pure part: when one runs next, what a missed run
// does, what a run may do with nobody there, the battery and quiet-hours
// gates, and the typed words that propose one. No timers, files, processes
// or network here; app/scheduler.js keeps the time and the store.
//
// The rule the owner chose (docs/overnight/QUESTIONS.md Q9, option b): with
// nobody there a schedule runs only read-only and Tier 1 tools in the
// background lane, plus Tier 2 tools the person named when they made it.
// Anything that needs the mouse or keyboard, Tier 3, a tool that may never
// be allowed for good (`noAllow`) and anything unknown waits for the person
// to press Run now. A timer never approves anything: it can only start what
// the person already approved, bound to a hash of the procedure's version,
// parameters and tools, and an edited procedure waits for them again.

const repeats = Object.freeze([
  "once",
  "daily",
  "weekly",
  "sign-in",
  "wake",
  "charger",
]);
const events = Object.freeze(["sign-in", "wake", "charger"]);
const lateChoices = Object.freeze(["once", "skip"]);
const DAY = 864e5;
// A run this much after its time was missed: the laptop slept or was off.
const GRACE = 10 * 60e3;
// An event schedule runs at most this often, however often Windows says the
// laptop woke or the charger was plugged in.
const EVENT_GAP = 30 * 60e3;
// A schedule shown back for approval is forgotten after this long.
const PROPOSAL_MS = 60e3;
const DEFAULT_BATTERY = 20;

// The next time strictly after `after`, never before the schedule's own
// start, or null. Daily and weekly keep their wall-clock time in the local
// zone, so a change of the clocks moves the run with them. A time that
// doesn't exist on the spring-forward day runs when the clock reaches the
// hour after it, that day only.
function nextRun({ repeat, at }, after) {
  if (!Number.isFinite(at) || !Number.isFinite(after)) return null;
  if (repeat === "once") return at > after ? at : null;
  if (repeat !== "daily" && repeat !== "weekly") return null;
  const start = new Date(at);
  const [hour, minute, weekday] = [
    start.getHours(),
    start.getMinutes(),
    start.getDay(),
  ];
  const from = new Date(Math.max(after, at - 1));
  for (let day = 0; day <= 8; day++) {
    const candidate = new Date(
      from.getFullYear(),
      from.getMonth(),
      from.getDate() + day,
      hour,
      minute,
    );
    const time = candidate.getTime();
    if (time <= after || time < at) continue;
    if (repeat === "weekly" && candidate.getDay() !== weekday) continue;
    return time;
  }
  return null;
}

// The latest time in (from, now], or null: after days off only the last
// missed run counts, once.
function latestDue(schedule, from, now) {
  if (schedule.repeat === "once") {
    const due = nextRun(schedule, from);
    return due != null && due <= now ? due : null;
  }
  let last = null;
  // Nothing older than eight days can be the latest daily or weekly run.
  let next = nextRun(schedule, Math.max(from, now - 8 * DAY));
  while (next != null && next <= now) {
    last = next;
    next = nextRun(schedule, next);
  }
  return last;
}

// Whether a plan can run with nobody there.
function classify(plan, { registry, allow = [] }) {
  const names = Array.isArray(plan?.tools) ? plan.tools : [];
  if (!names.length) return { mode: "ask", reason: "unknown" };
  let reason = null;
  const worse = (next) => {
    const order = [null, "tier", "input", "each", "unknown"];
    if (order.indexOf(next) > order.indexOf(reason)) reason = next;
  };
  for (const name of names) {
    const tool = registry.get(name);
    if (!tool || tool.tier === "never") worse("unknown");
    else if (tool.tier === "3" || tool.noAllow) worse("each");
    else if (tool.lane !== "background") worse("input");
    else if (tool.tier === "2" && !allow.includes(name)) worse("tier");
    else if (!["read", "1", "2"].includes(tool.tier)) worse("unknown");
  }
  return { mode: reason ? "ask" : "auto", reason };
}

// What the person approves: the procedure, its version, its parameters, and
// each tool with the tier and lane it has today, plus the Tier 2 tools they
// named. Any change gives another hash.
function approvalOf(plan, allow, registry) {
  const params =
    plan.params && typeof plan.params === "object" ? plan.params : {};
  const body = {
    procedure: String(plan.procedure),
    version: String(plan.version),
    params: Object.keys(params)
      .sort()
      .map((key) => [key, params[key]]),
    tools: (plan.tools || []).map((name) => {
      const tool = registry.get(name);
      return [name, tool?.tier ?? null, tool?.lane ?? null, !!tool?.noAllow];
    }),
    allow: [...(allow || [])].sort(),
  };
  return createHash("sha256").update(JSON.stringify(body)).digest("hex");
}

// Where the person approves a schedule (QUESTIONS.md Q28, option b). Only
// one whose every tool only reads keeps the task sheet's Schedule button.
// Anything else (Tier 1, Tier 2 named or not, input, Tier 3, noAllow,
// unknown) is approved in the review window, apart from the bar, with the
// same approvalOf hash. Unknown or malformed counts as needing the window.
function needsReview(plan, registry) {
  const names = Array.isArray(plan?.tools) ? plan.tools : [];
  if (!names.length) return true;
  return !names.every((name) => {
    const tool = typeof name === "string" ? registry.get(name) : undefined;
    return tool?.tier === "read" && !tool.noAllow;
  });
}

// The review window's words for a schedule: Aether's own, from the
// proposal's codes and the names main.js gives (never a model's or the
// screen's words). `tr` fills the gaps.
function reviewAsk(proposal, { name, when, tr }) {
  const allow = Array.isArray(proposal?.allow) ? proposal.allow : [];
  const what =
    proposal?.mode === "auto"
      ? allow.length
        ? tr("It can run with nobody there and use {tools}.", {
            tools: allow.join(", "),
          })
        : tr("It can run with nobody there.")
      : tr("It will wait for you to press Run now.");
  return {
    title: tr("Schedule {name} · {when}?", { name, when }),
    // One line: the window shows a line break as a visible mark.
    details: what + " " + tr("Nothing is scheduled unless you allow it."),
    yes: tr("Allow"),
    no: tr("Don’t schedule"),
  };
}

// What to do with a schedule whose time (or event) has come. `due` is that
// time; `plan` is the procedure as it is now (null when it is gone).
// Acts: "none", "run", "wait" (for the person's Run now), "missed" (shown,
// never run late).
function decide({ schedule, due, now, plan, registry }) {
  if (!schedule?.enabled) return { act: "none", reason: null };
  if (!plan) return { act: "wait", reason: "gone" };
  const allow = schedule.allow || [];
  if (
    typeof schedule.approval !== "string" ||
    schedule.approval !== approvalOf(plan, allow, registry)
  )
    return { act: "wait", reason: "changed" };
  const { mode, reason } = classify(plan, { registry, allow });
  const late = Number.isFinite(due) && now - due > GRACE;
  if (late) {
    if (mode === "auto" && schedule.late === "once")
      return { act: "run", reason: "late" };
    return { act: "missed", reason: "late" };
  }
  if (mode !== "auto") return { act: "wait", reason };
  return { act: "run", reason: null };
}

// Never on battery below the level. An unknown level on battery counts as
// below it.
function powerOk(power, level) {
  if (!power || typeof power !== "object") return false;
  if (power.onBattery !== true) return true;
  return Number.isFinite(power.percent) && power.percent >= level;
}
function batteryLevel(value) {
  return Number.isInteger(value) && value >= 5 && value <= 100
    ? value
    : DEFAULT_BATTERY;
}

// Quiet hours, in minutes after midnight, local time. Off unless both ends
// are set and differ.
const minuteOfDay = (value) =>
  Number.isInteger(value) && value >= 0 && value < 1440;
function quietNow(now, from, to) {
  if (!minuteOfDay(from) || !minuteOfDay(to) || from === to) return false;
  const d = new Date(now);
  const m = d.getHours() * 60 + d.getMinutes();
  return from < to ? m >= from && m < to : m >= from || m < to;
}

// The typed words that propose a schedule (English). They only propose: the
// person approves what is shown back. Returns undefined for anything that
// isn't a schedule request, or { error } for one that is but can't be read.
const deviceWords = new Map([
  ["battery", "device.battery"],
  ["cpu", "device.cpu"],
  ["processor", "device.cpu"],
  ["memory", "device.memory"],
  ["ram", "device.memory"],
  ["gpu", "device.gpu"],
  ["graphics", "device.gpu"],
  ["disk", "device.disks"],
  ["disks", "device.disks"],
  ["storage", "device.disks"],
  ["uptime", "device.uptime"],
]);
const weekdays = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
const eventWords = [
  [/^(?:at sign-?in|when i sign in|when i log in|at log-?in)$/, "sign-in"],
  [
    /^(?:on wake|when (?:the |my )?(?:laptop|computer|pc) wakes(?: up)?)$/,
    "wake",
  ],
  [
    /^(?:on charger|when (?:i )?plug(?:ged)? in|when (?:it'?s )?plugged in|when charging)$/,
    "charger",
  ],
];
function clockTime(words) {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/.exec(words);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = m[2] === undefined ? 0 : Number(m[2]);
  if (minute > 59) return null;
  if (m[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (m[3] === "pm" ? 12 : 0);
  } else if (hour > 23) return null;
  return [hour, minute];
}
function weekday(words) {
  const i = weekdays.findIndex(
    (day) => day === words || (words.length === 3 && day.startsWith(words)),
  );
  return i < 0 ? null : i;
}
// The first time at hour:minute after now (on `day` of the week, if given).
function firstAt(now, [hour, minute], day = null, tomorrow = false) {
  const d = new Date(now);
  for (let add = tomorrow ? 1 : 0; add <= 8; add++) {
    const c = new Date(
      d.getFullYear(),
      d.getMonth(),
      d.getDate() + add,
      hour,
      minute,
    );
    if (c.getTime() <= now) continue;
    if (day != null && c.getDay() !== day) continue;
    return c.getTime();
  }
  return null;
}
function parse(input, now) {
  if (typeof input !== "string" || input.length > 300) return;
  let text = input
    .toLowerCase()
    .replaceAll("’", "'")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!]+$/, "");
  const head = /^schedule (?:a |the |my )?/.exec(text);
  if (!head) return;
  text = text.slice(head[0].length);
  // What: a device check, or a saved workflow by name.
  let procedure;
  const what =
    /^(?:workflow ([^,]*?)|([a-z]+)(?: check)?)(?= (?:once|at|daily|every|weekly|when|on)\b|,|$)/.exec(
      text,
    );
  if (!what) return;
  if (what[1] !== undefined) {
    const name = what[1].trim().replace(/\s+/g, "-");
    if (!/^[a-z][a-z0-9-]{0,47}$/.test(name)) return { error: "workflow" };
    procedure = "workflow:" + name;
  } else if (deviceWords.has(what[2])) {
    procedure = deviceWords.get(what[2]);
  } else return;
  let rest = text.slice(what[0].length).trim();
  // Endings: the Tier 2 tools named, then what a missed run does.
  let allow = [];
  const allowing = /,? allowing ([a-z0-9_., ]+)$/.exec(rest);
  if (allowing) {
    allow = allowing[1]
      .split(/,|\band\b/)
      .map((name) => name.trim())
      .filter(Boolean);
    if (
      allow.some(
        (name) => !/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(name),
      )
    )
      return { error: "allow" };
    rest = rest.slice(0, allowing.index).trim();
  }
  let late = "skip";
  const missed = /,? if missed,? (run (?:it )?once|skip(?: it)?)$/.exec(rest);
  if (missed) {
    late = missed[1].startsWith("run") ? "once" : "skip";
    rest = rest.slice(0, missed.index).trim();
  }
  rest = rest.replace(/^,\s*/, "");
  for (const [pattern, repeat] of eventWords)
    if (pattern.test(rest)) return { procedure, repeat, at: now, late, allow };
  let m;
  let repeat, at;
  if ((m = /^(?:once )?at (.+?)( today| tomorrow)?$/.exec(rest))) {
    const time = clockTime(m[1]);
    if (!time) return { error: "time" };
    repeat = "once";
    at = firstAt(now, time, null, m[2] === " tomorrow");
  } else if ((m = /^(?:daily|every day) at (.+)$/.exec(rest))) {
    const time = clockTime(m[1]);
    if (!time) return { error: "time" };
    repeat = "daily";
    at = firstAt(now, time);
  } else if ((m = /^(?:weekly on|every) ([a-z]+) at (.+)$/.exec(rest))) {
    const day = weekday(m[1]);
    if (day == null) return { error: "day" };
    const time = clockTime(m[2]);
    if (!time) return { error: "time" };
    repeat = "weekly";
    at = firstAt(now, time, day);
  } else return { error: "when" };
  if (at == null) return { error: "time" };
  return { procedure, repeat, at, late, allow };
}

module.exports = {
  repeats,
  events,
  lateChoices,
  nextRun,
  latestDue,
  classify,
  approvalOf,
  needsReview,
  reviewAsk,
  decide,
  powerOk,
  batteryLevel,
  quietNow,
  parse,
  GRACE,
  EVENT_GAP,
  PROPOSAL_MS,
  DEFAULT_BATTERY,
};
