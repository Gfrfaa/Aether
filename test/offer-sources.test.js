// What the battery, the drive, planned checks, Claude's limit and the day have
// to offer (Phase 9, PROACT-1, PROACT-2). A fake clock and fake readings.
process.env.TZ = "America/New_York";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createSources } = require("../app/offer-sources");

const at = (...parts) => new Date(2026, 11, ...parts).getTime();
const HOUR = 3600e3;
const GB = 2 ** 30;

function setup(more = {}) {
  const s = {
    now: at(23, 15, 0),
    power: { onBattery: false, percent: 80 },
    disk: { free: 127 * GB, total: 476 * GB },
    reads: 0,
    rows: [],
    paused: [],
    quiet: [1320, 420],
    limit: null,
    still: true,
    claude: true,
    ...more,
  };
  s.sources = createSources({
    now: () => s.now,
    power: () => s.power,
    disk: () => {
      s.reads++;
      if (s.disk instanceof Error) throw s.disk;
      return s.disk;
    },
    drive: "C:",
    checks: () => s.rows,
    name: (procedure) =>
      ({ "device.disks": "Disk check", "device.battery": "Battery check" })[
        procedure
      ] ?? "Workflow " + procedure.slice(9),
    paused: () => s.paused,
    quiet: () => s.quiet,
    claude: () => s.claude,
  });
  s.kinds = (fresh) => s.sources.list(fresh).map(({ kind }) => kind);
  s.find = (kind) => s.sources.list().find((each) => each.kind === kind);
  return s;
}
const check = (more = {}) => ({
  id: "one",
  procedure: "device.disks",
  repeat: "daily",
  enabled: true,
  next: at(24, 18, 0),
  lastOutcome: "missed",
  lastRunAt: at(23, 14, 0),
  lastDueAt: at(23, 12, 0),
  reason: "late",
  running: false,
  ...more,
});

test("a low battery: on battery, at 20% or less, and only what Windows says plainly", () => {
  const s = setup();
  for (const [power, due] of [
    [{ onBattery: true, percent: 20 }, true],
    [{ onBattery: true, percent: 3 }, true],
    [{ onBattery: true, percent: 21 }, false],
    [{ onBattery: false, percent: 5 }, false],
    [{ onBattery: true, percent: null }, false],
    [null, false],
  ]) {
    s.power = power;
    assert.equal(s.kinds().includes("battery"), due, JSON.stringify(power));
  }
  s.power = { onBattery: true, percent: 18 };
  assert.deepEqual(s.find("battery").values, { percent: 18 });
});

test("one battery warning for each discharge: the charger or 40% begins a new one", () => {
  const s = setup({ power: { onBattery: true, percent: 30 } });
  // On battery since before Aether: a warning from this morning still counts.
  s.power.percent = 20;
  const first = s.find("battery");
  assert.equal(first.since, s.now - 12 * HOUR);
  s.now += HOUR;
  assert.equal(s.find("battery").since, first.since);
  // 39% on the way up is no new one. The charger is.
  s.power = { onBattery: true, percent: 39 };
  s.sources.list();
  s.power.percent = 20;
  assert.equal(s.find("battery").since, first.since);
  s.power = { onBattery: false, percent: 20 };
  s.sources.list();
  const plugged = s.now;
  s.now += HOUR;
  s.power.onBattery = true;
  assert.equal(s.find("battery").since, plugged);
  s.now += HOUR;
  s.power.percent = 40;
  s.sources.list();
  const charged = s.now;
  s.now += HOUR;
  s.power.percent = 19;
  assert.equal(s.find("battery").since, charged);
  assert.equal(s.find("battery").about, first.about);
});

test("Energy saver already on: only a plain warning, at 10%", () => {
  const s = setup({ power: { onBattery: true, percent: 11, saving: true } });
  assert.deepEqual(s.kinds(), []);
  s.power.percent = 10;
  assert.deepEqual(s.find("battery").values, { percent: 10, saving: true });
});

test("the clock is put back: this time on battery never begins in the future", () => {
  const s = setup({ power: { onBattery: false, percent: 60 } });
  s.sources.list();
  s.now -= HOUR;
  s.power = { onBattery: true, percent: 19 };
  assert.equal(s.find("battery").since, s.now);
  const began = s.now;
  s.now += HOUR / 2;
  assert.equal(s.find("battery").since, began);
});

test("a full drive counts anew when another 2 GB are gone", () => {
  const s = setup({ disk: { free: 9 * GB, total: 476 * GB } });
  const since = (free) => {
    s.now += HOUR;
    s.disk = { free: free * GB, total: 476 * GB };
    return s.sources.list(true).find(({ kind }) => kind === "disk")?.since;
  };
  assert.equal(s.find("disk").since, undefined);
  assert.equal(since(7.1), undefined);
  assert.equal(since(7), s.now);
  const then = s.now;
  assert.equal(since(12), then);
  assert.equal(since(5.5), then);
  assert.equal(since(5), s.now);
  // Room again: it begins from the start.
  assert.equal(since(60), undefined);
  assert.equal(since(9), undefined);
});

test("a full drive: under 10 GB, until 15 GB are free, and read every six hours at most", () => {
  const s = setup({ disk: { free: 10 * GB, total: 476 * GB } });
  const next = (free) => {
    s.now += 6 * HOUR;
    s.disk = { free: free * GB, total: 476 * GB };
    return s.kinds().includes("disk");
  };
  assert.equal(s.kinds().includes("disk"), false);
  assert.equal(next(9.9), true);
  assert.deepEqual(s.find("disk").values, { drive: "C:", free: 9, total: 476 });
  assert.equal(next(10), true);
  assert.equal(next(14.9), true);
  assert.equal(next(15), false);
  assert.equal(next(10), false);
  s.reads = 0;
  s.now += 6 * HOUR - 1;
  s.kinds();
  assert.equal(s.reads, 0);
  // The click asks the drive itself.
  s.disk.free = 5 * GB;
  assert.equal(s.kinds(true).includes("disk"), true);
  assert.equal(s.reads, 1);
  // One that can't be read offers nothing, and nothing else is lost.
  s.disk = Error("gone");
  s.rows = [check({ lastRunAt: s.now - HOUR })];
  assert.deepEqual(s.kinds(true), ["missed"]);
});

test("a planned check that was missed, failed or waits, for a day", () => {
  const s = setup();
  for (const [row, body, why] of [
    [
      {},
      "It should have run at 12:00 and didn’t.",
      "Why: the laptop or Aether was off then.",
    ],
    [
      { lastOutcome: "failed" },
      "It ran at 14:00 and failed.",
      "Why: you planned this check.",
    ],
    [
      { lastOutcome: "waiting", lastDueAt: at(22, 18, 0) },
      "It was due yesterday at 18:00 and waits for you.",
      "Why: you planned this check.",
    ],
    [
      { lastOutcome: "waiting", repeat: "wake", lastDueAt: null },
      "It waits for you.",
      "Why: you planned this check.",
    ],
  ]) {
    s.rows = [check(row)];
    const { ref, values } = s.find("missed");
    assert.equal(ref, "one");
    assert.deepEqual(values, { name: "disk check", body, why });
  }
  for (const row of [
    { lastOutcome: "done" },
    { lastOutcome: "skipped" },
    { lastOutcome: "ran" },
    { running: true },
    { enabled: false },
    { reason: "gone" },
    { lastRunAt: at(22, 14, 59) },
    { lastRunAt: at(24, 1, 0) },
    // Paused and resumed since: that time is no time it was planned for.
    { lastDueAt: at(23, 14, 30) },
  ]) {
    s.rows = [check(row)];
    assert.deepEqual(s.kinds(), [], JSON.stringify(row));
  }
  // One for once is off after its time, and still counts.
  s.rows = [check({ repeat: "once", enabled: false }), check({ id: "two" })];
  const found = s.sources.list();
  assert.equal(found.length, 2);
  assert.notEqual(found[0].about, found[1].about);
});

test("Claude is back: a minute after its own time, and only while nothing newer was asked", () => {
  const s = setup();
  const until = (time) => new Date(time).toISOString();
  s.sources.limited({ until: until(at(23, 18, 0)), still: () => s.still });
  assert.equal(s.sources.next(), at(23, 18, 1));
  assert.deepEqual(s.kinds(), []);
  // Also when the laptop slept through that minute.
  s.now = at(23, 20, 0);
  assert.deepEqual(s.find("back").values, { when: "at 15:00" });
  assert.equal(s.sources.next(), null);
  s.still = false;
  assert.deepEqual(s.kinds(), []);
  s.still = true;
  s.sources.forget();
  assert.deepEqual(s.kinds(), []);
  // Only words for the time, nothing, or a time that is no time.
  for (const bad of [undefined, null, "3:45pm", 5, ""]) {
    s.sources.limited({ until: bad, still: () => true });
    assert.equal(s.sources.next(), null, String(bad));
    assert.deepEqual(s.kinds(), []);
  }
});

test("the brief: after quiet hours, before 14:00, and only with something to tell", () => {
  const s = setup({ now: at(23, 7, 42) });
  // Only the battery and the drive: nothing to tell.
  assert.deepEqual(s.kinds(), []);
  // Nor a check that runs every day and went well, or a pause that is too old.
  s.rows = [check({ next: at(23, 18, 0), lastOutcome: "done" })];
  s.paused = [at(23, 7, 30)];
  assert.deepEqual(s.kinds(), []);
  // Something planned for today only is one, and the other comes along.
  s.rows.push(
    check({ id: "2", repeat: "once", next: at(23, 9, 0), lastOutcome: null }),
  );
  assert.equal(s.find("brief").values.rows.length, 3);
  s.paused = [at(23, 15, 20)];
  s.rows = [
    check({ next: at(23, 18, 0), lastOutcome: "done" }),
    check({ next: at(23, 9, 30), procedure: "workflow:tidy", id: "2" }),
    check({ next: at(23, 20, 0), id: "3" }),
    check({ next: at(24, 6, 0), id: "4" }),
    check({
      id: "5",
      next: null,
      procedure: "device.battery",
      lastOutcome: "failed",
      lastRunAt: at(22, 21, 0),
      lastDueAt: at(22, 21, 0),
    }),
  ];
  s.power = { onBattery: false, percent: 64 };
  const brief = s.find("brief");
  assert.equal(brief.values.title, "Good morning. Today in short");
  assert.deepEqual(brief.values.rows, [
    ["1 paused task", "Can be carried on until 15:20"],
    ["Workflow tidy at 9:30", "Planned by you"],
    ["Disk check at 18:00", "Planned by you"],
    ["The battery check failed", "Yesterday at 21:00"],
    ["Battery 64%, 127 GB free on C:", ""],
  ]);
  assert.equal(
    brief.values.plan,
    "Help me plan today. Aether has this for today:\n" +
      "- 1 paused task. Can be carried on until 15:20\n" +
      "- Workflow tidy at 9:30\n" +
      "- Disk check at 18:00\n" +
      "- The battery check failed. Yesterday at 21:00",
  );
  assert.equal(brief.values.claude, true);
  s.paused = [at(24, 5, 5)];
  assert.equal(
    s.find("brief").values.rows[0][1],
    "Can be carried on until 24 December at 5:05",
  );
  for (const [hour, minute, due] of [
    [6, 59, false],
    [7, 0, true],
    [13, 59, true],
    [14, 0, false],
  ]) {
    s.now = at(23, hour, minute);
    assert.equal(!!s.find("brief"), due, hour + ":" + minute);
  }
  s.now = at(23, 12, 0);
  assert.equal(s.find("brief").values.title, "Today in short");
  // Without quiet hours, or with an early end, not before 5:00.
  for (const quiet of [
    [0, 0],
    [1320, 120],
  ]) {
    s.quiet = quiet;
    s.now = at(23, 4, 59);
    assert.equal(!!s.find("brief"), false);
    s.now = at(23, 5, 0);
    assert.equal(!!s.find("brief"), true);
  }
  // What can't be read is left out.
  s.power = null;
  s.disk = Error("gone");
  s.sources.list(true);
  assert.equal(
    s.find("brief").values.rows.at(-1)[0],
    "The battery check failed",
  );
  s.power = { onBattery: true, percent: 50 };
  assert.equal(s.find("brief").values.rows.at(-1)[0], "Battery 50%");
});
