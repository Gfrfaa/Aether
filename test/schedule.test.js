// Phase 7D, the pure part: when a schedule runs next, what a missed run does,
// what a run may do with nobody there (Q9), the battery and quiet-hours gates
// and the typed words that propose a schedule. Every time is a fixed, fake
// clock in a zone with daylight saving, so a change of the clocks is tested.
process.env.TZ = "America/New_York";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  nextRun,
  latestDue,
  classify,
  approvalOf,
  decide,
  powerOk,
  quietNow,
  parse,
  batteryLevel,
  needsReview,
  reviewAsk,
  GRACE,
} = require("../app/schedule");
const { createRegistry, registry } = require("../app/tools/registry");

const at = (...parts) => new Date(...parts).getTime();
const clock = (time) => {
  const d = new Date(time);
  return [d.getDay(), d.getHours(), d.getMinutes()];
};

test("once runs at its time and never again", () => {
  const s = { repeat: "once", at: at(2026, 11, 21, 9, 0) };
  assert.equal(nextRun(s, at(2026, 11, 21, 8, 0)), s.at);
  assert.equal(nextRun(s, s.at), null);
  assert.equal(nextRun(s, at(2026, 11, 22)), null);
});

test("daily keeps its wall-clock time across both daylight-saving changes", () => {
  const s = { repeat: "daily", at: at(2026, 2, 6, 9, 0) };
  let t = s.at - 1;
  const seen = [];
  for (let i = 0; i < 4; i++) seen.push((t = nextRun(s, t)));
  // 6, 7, 8 (clocks go forward that night), 9 March: always 09:00.
  for (const time of seen) assert.deepEqual(clock(time).slice(1), [9, 0]);
  assert.equal(seen[2] - seen[1], 23 * 3600e3);
  const fall = { repeat: "daily", at: at(2026, 9, 31, 9, 0) };
  const a = nextRun(fall, fall.at),
    b = nextRun(fall, a);
  assert.equal(b - a, 24 * 3600e3);
  assert.deepEqual(clock(a).slice(1), [9, 0]);
  assert.equal(a - fall.at, 25 * 3600e3);
});

test("a time that doesn't exist on the spring-forward day runs once that day, then as set", () => {
  const s = { repeat: "daily", at: at(2026, 2, 7, 2, 30) };
  const day = nextRun(s, s.at);
  assert.equal(new Date(day).getDate(), 8);
  const after = nextRun(s, day);
  assert.equal(new Date(after).getDate(), 9);
  assert.deepEqual(clock(after).slice(1), [2, 30]);
});

test("weekly keeps its weekday and time", () => {
  const s = { repeat: "weekly", at: at(2026, 11, 21, 18, 30) }; // a Monday
  const next = nextRun(s, s.at);
  assert.equal(next - s.at, 7 * 864e5);
  assert.deepEqual(clock(next), [1, 18, 30]);
  assert.equal(nextRun(s, at(2026, 11, 1)), s.at, "never before it starts");
});

test("event schedules have no time of their own", () => {
  for (const repeat of ["sign-in", "wake", "charger"])
    assert.equal(nextRun({ repeat, at: 1 }, 2), null);
});

test("after days off, only the latest missed time counts", () => {
  const s = { repeat: "daily", at: at(2026, 11, 1, 9, 0) };
  assert.equal(
    latestDue(s, s.at, at(2026, 11, 20, 12, 0)),
    at(2026, 11, 20, 9, 0),
  );
  assert.equal(latestDue(s, s.at, at(2026, 11, 1, 20, 0)), null);
  const once = { repeat: "once", at: at(2026, 0, 1) };
  assert.equal(latestDue(once, once.at - 1, at(2026, 11, 20)), once.at);
  assert.equal(latestDue(once, once.at, at(2026, 11, 20)), null);
});

const tools = createRegistry([
  {
    name: "device.battery",
    tier: "read",
    lane: "background",
    verify: "none",
    undo: { reason: "Reads only." },
    schema: {},
  },
  {
    name: "device.volume",
    tier: "1",
    lane: "background",
    verify: "none",
    undo: { reason: "Set it back." },
    schema: {},
  },
  {
    name: "device.cleanup",
    tier: "2",
    lane: "background",
    verify: "none",
    undo: { reason: "Recycle bin." },
    schema: {},
  },
  {
    name: "device.uninstall",
    tier: "3",
    lane: "background",
    verify: "none",
    undo: { reason: "Reinstall." },
    schema: {},
  },
  {
    name: "device.restart",
    tier: "2",
    lane: "background",
    verify: "none",
    undo: { reason: "None." },
    noAllow: true,
    schema: {},
  },
  {
    name: "desktop.click",
    tier: "1",
    lane: "input",
    verify: "none",
    undo: { reason: "None." },
    schema: {},
  },
]);

test("with nobody there only read-only, Tier 1 and named Tier 2 background tools run (Q9)", () => {
  const plan = (...names) => ({ procedure: "p", version: "1", tools: names });
  const mode = (p, allow) => classify(p, { registry: tools, allow });
  assert.deepEqual(mode(plan("device.battery", "device.volume")), {
    mode: "auto",
    reason: null,
  });
  assert.deepEqual(mode(plan("device.cleanup")), {
    mode: "ask",
    reason: "tier",
  });
  assert.equal(mode(plan("device.cleanup"), ["device.cleanup"]).mode, "auto");
  // Uninstall, restart and anything with the mouse or keyboard wait for the
  // person whatever was named at creation.
  assert.deepEqual(mode(plan("device.uninstall"), ["device.uninstall"]), {
    mode: "ask",
    reason: "each",
  });
  assert.equal(mode(plan("device.restart"), ["device.restart"]).reason, "each");
  assert.deepEqual(mode(plan("device.battery", "desktop.click")), {
    mode: "ask",
    reason: "input",
  });
  assert.equal(mode(plan("schedule.create")).reason, "unknown");
  assert.equal(mode(plan()).reason, "unknown");
});

test("the approval is bound to the procedure's version, parameters and tool set", () => {
  const base = {
    procedure: "workflow:tidy",
    version: "a",
    params: {},
    tools: ["desktop.click"],
  };
  const hash = approvalOf(base, [], tools);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(approvalOf({ ...base }, [], tools), hash);
  assert.notEqual(approvalOf({ ...base, version: "b" }, [], tools), hash);
  assert.notEqual(
    approvalOf({ ...base, params: { name: "x" } }, [], tools),
    hash,
  );
  assert.notEqual(
    approvalOf(
      { ...base, tools: ["desktop.click", "device.battery"] },
      [],
      tools,
    ),
    hash,
  );
  assert.notEqual(approvalOf(base, ["device.cleanup"], tools), hash);
  // A tool whose tier changed in a later SkyFall is a different approval.
  const raised = createRegistry([
    { ...tools.get("desktop.click"), tier: "2", schema: {} },
  ]);
  assert.notEqual(approvalOf(base, [], raised), hash);
});

const device = {
  procedure: "device.battery",
  version: "1",
  params: {},
  tools: ["device.battery"],
};
const made = (over = {}) => ({
  procedure: "device.battery",
  repeat: "daily",
  at: at(2026, 11, 21, 9, 0),
  enabled: true,
  late: "skip",
  approval: approvalOf(device, [], tools),
  ...over,
});
const when = (schedule, due, now, plan = device) =>
  decide({ schedule, due, now, plan, registry: tools });

test("an approved read-only schedule runs on time", () => {
  const s = made();
  assert.deepEqual(when(s, s.at, s.at + 1000), { act: "run", reason: null });
});

test("a paused schedule does nothing", () => {
  const s = made({ enabled: false });
  assert.equal(when(s, s.at, s.at).act, "none");
});

test("an edited procedure makes its schedule wait for the person", () => {
  const s = made();
  assert.deepEqual(when(s, s.at, s.at, { ...device, version: "2" }), {
    act: "wait",
    reason: "changed",
  });
  assert.deepEqual(when(made({ approval: undefined }), s.at, s.at), {
    act: "wait",
    reason: "changed",
  });
  assert.deepEqual(when(s, s.at, s.at, null), { act: "wait", reason: "gone" });
});

test("a schedule that needs the mouse or keyboard waits for Run now", () => {
  const plan = {
    procedure: "workflow:a",
    version: "1",
    params: {},
    tools: ["desktop.click"],
  };
  const s = made({
    procedure: "workflow:a",
    approval: approvalOf(plan, [], tools),
  });
  assert.deepEqual(when(s, s.at, s.at, plan), { act: "wait", reason: "input" });
});

test("a run missed while the laptop slept: run once or skip, per schedule; consequential ones are only shown", () => {
  const late = made().at + GRACE + 1;
  assert.deepEqual(when(made({ late: "once" }), made().at, late), {
    act: "run",
    reason: "late",
  });
  assert.deepEqual(when(made({ late: "skip" }), made().at, late), {
    act: "missed",
    reason: "late",
  });
  const plan = {
    procedure: "workflow:a",
    version: "1",
    params: {},
    tools: ["desktop.click"],
  };
  const s = made({
    procedure: "workflow:a",
    late: "once",
    approval: approvalOf(plan, [], tools),
  });
  assert.deepEqual(when(s, s.at, late, plan), {
    act: "missed",
    reason: "late",
  });
  // Just inside the grace, it is on time.
  assert.equal(when(made(), made().at, made().at + GRACE).act, "run");
});

test("never on battery below the level; plugged in is fine", () => {
  assert.equal(powerOk({ onBattery: true, percent: 19 }, 20), false);
  assert.equal(powerOk({ onBattery: true, percent: 20 }, 20), true);
  assert.equal(powerOk({ onBattery: true, percent: null }, 20), false);
  assert.equal(powerOk({ onBattery: false, percent: 3 }, 20), true);
  assert.equal(powerOk(null, 20), false);
  assert.equal(batteryLevel(undefined), 20);
  assert.equal(batteryLevel(35), 35);
  for (const bad of [4, 101, 20.5, "30", null])
    assert.equal(batteryLevel(bad), 20);
});

test("quiet hours, including a span over midnight", () => {
  const t = (h, m = 0) => at(2026, 11, 21, h, m);
  assert.equal(quietNow(t(23), 22 * 60, 7 * 60), true);
  assert.equal(quietNow(t(6, 59), 22 * 60, 7 * 60), true);
  assert.equal(quietNow(t(7), 22 * 60, 7 * 60), false);
  assert.equal(quietNow(t(13), 12 * 60, 14 * 60), true);
  assert.equal(quietNow(t(14), 12 * 60, 14 * 60), false);
  assert.equal(quietNow(t(13), undefined, undefined), false);
  assert.equal(quietNow(t(13), 600, 600), false);
  assert.equal(quietNow(t(13), -1, 2000), false);
});

const now = at(2026, 11, 21, 10, 0); // Monday 21 December, 10:00

test("typed words propose a schedule; anything else is not one", () => {
  assert.deepEqual(parse("schedule battery check daily at 9:00", now), {
    procedure: "device.battery",
    repeat: "daily",
    at: at(2026, 11, 22, 9, 0),
    late: "skip",
    allow: [],
  });
  assert.equal(
    parse("Schedule a disk check every day at 11 pm", now).at,
    at(2026, 11, 21, 23, 0),
  );
  assert.equal(parse("schedule memory check at 10:30", now).repeat, "once");
  assert.equal(
    parse("schedule memory check at 10:30", now).at,
    at(2026, 11, 21, 10, 30),
  );
  assert.equal(
    parse("schedule memory check at 10:30 tomorrow", now).at,
    at(2026, 11, 22, 10, 30),
  );
  const weekly = parse(
    "schedule workflow Tidy Desk every friday at 18:00",
    now,
  );
  assert.equal(weekly.procedure, "workflow:tidy-desk");
  assert.equal(weekly.repeat, "weekly");
  assert.equal(weekly.at, at(2026, 11, 25, 18, 0));
  assert.equal(
    parse("schedule cpu check weekly on monday at 9am", now).at,
    at(2026, 11, 28, 9, 0),
  );
  assert.equal(
    parse("schedule battery check when I sign in", now).repeat,
    "sign-in",
  );
  assert.equal(
    parse("schedule battery check when the laptop wakes", now).repeat,
    "wake",
  );
  assert.equal(
    parse("schedule battery check when plugged in", now).repeat,
    "charger",
  );
  assert.equal(
    parse("schedule battery check daily at 9:00, if missed run once", now).late,
    "once",
  );
  assert.deepEqual(
    parse("schedule workflow clean daily at 8:00 allowing device.cleanup", now)
      .allow,
    ["device.cleanup"],
  );
  for (const other of [
    "schedule a meeting with Sam at 3",
    "what's my schedule today",
    "open the scheduler",
    "battery check daily at 9",
    "",
  ])
    assert.equal(parse(other, now), undefined, other);
  for (const bad of [
    "schedule battery check daily at 25:00",
    "schedule battery check daily",
    "schedule battery check every blursday at 9:00",
    "schedule workflow ! daily at 9:00",
  ])
    assert.ok(parse(bad, now)?.error, bad);
  assert.equal(parse("x".repeat(400), now), undefined);
});

test("the real registry has no tool that makes, edits or switches on a schedule", () => {
  for (const name of registry.names()) assert.doesNotMatch(name, /^schedul/);
  for (const name of ["schedule.create", "schedule.enable", "schedule.edit"])
    assert.equal(registry.check(name, {}).ok, false);
});

// Q28 (b), slice A1: only a read-only schedule keeps the task sheet's
// Schedule button. Anything else is approved in the review window.
test("only a schedule of read-only tools keeps the button; anything else needs the review window", () => {
  const reg = createRegistry([
    {
      name: "device.battery",
      tier: "read",
      lane: "background",
      verify: "none",
      undo: { reason: "x" },
      schema: {},
    },
    {
      name: "device.volume",
      tier: "1",
      lane: "background",
      verify: "none",
      undo: { reason: "x" },
      schema: {},
    },
    {
      name: "device.cleanup",
      tier: "2",
      lane: "background",
      verify: "none",
      undo: { reason: "x" },
      schema: {},
    },
    {
      name: "device.restart",
      tier: "2",
      lane: "background",
      verify: "none",
      undo: { reason: "x" },
      schema: {},
      noAllow: true,
    },
    {
      name: "desktop.click",
      tier: "1",
      lane: "input",
      verify: "none",
      undo: { reason: "x" },
      schema: {},
    },
  ]);
  const plan = (...tools) => ({
    procedure: "p",
    version: "1",
    params: {},
    tools,
  });
  assert.equal(needsReview(plan("device.battery"), reg), false);
  assert.equal(
    needsReview(plan("device.battery", "device.cleanup"), reg),
    true,
  );
  assert.equal(needsReview(plan("device.restart"), reg), true);
  assert.equal(needsReview(plan("device.volume"), reg), true);
  assert.equal(needsReview(plan("desktop.click"), reg), true);
  // Unknown, empty or malformed counts as needing the window.
  assert.equal(needsReview(plan("nothing.here"), reg), true);
  assert.equal(needsReview(plan(), reg), true);
  assert.equal(needsReview(null, reg), true);
  assert.equal(needsReview({ tools: "device.battery" }, reg), true);
});

test("the review window's words are SkyFall's own: the name, when, and what may run unattended", () => {
  const tr = (text, values = {}) =>
    text.replace(/\{(\w+)\}/g, (_, key) => values[key]);
  const auto = reviewAsk(
    { mode: "auto", allow: ["device.cleanup"] },
    { name: "Workflow tidy", when: "Every day at 09:00", tr },
  );
  assert.equal(auto.title, "Schedule Workflow tidy · Every day at 09:00?");
  assert.doesNotMatch(auto.details, /\n/);
  assert.match(auto.details, /nobody there.*device\.cleanup/);
  assert.match(auto.details, /Nothing is scheduled unless you allow it/);
  assert.equal(auto.yes, "Allow");
  assert.equal(auto.no, "Don’t schedule");
  const ask = reviewAsk(
    { mode: "ask", allow: [] },
    { name: "Workflow tidy", when: "Every day at 09:00", tr },
  );
  assert.match(ask.details, /wait for you to press Run now/);
  assert.doesNotMatch(ask.details, /nobody there/);
  const tier1 = reviewAsk(
    { mode: "auto", allow: [] },
    { name: "Volume", when: "When you sign in", tr },
  );
  assert.match(tier1.details, /It can run with nobody there\./);
});
