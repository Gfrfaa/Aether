// Phase 9 wiring: the words of an offer, its line and card, the first question,
// the facts that hold one back, reg.exe's argv, and main.js, preload.js and
// bar.js around it. Fakes only; nothing is started.
process.env.TZ = "America/New_York";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../app/store");
const { createLearned } = require("../app/record/procedures");
const { createSuggestWiring, offerActs } = require("../app/suggest-wiring");
const { createHabits } = require("../app/habits");
const { registry } = require("../app/tools/registry");
const { digest, KINDS } = require("../app/suggest");
const { kindWords } = require("../app/stored-data");
const { setOption } = require("../app/options");
const {
  loadMain,
  on: messages,
  desk,
  fakeClient,
  until,
  untilEnded,
} = require("./fixtures/main-harness");

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const source = (name) =>
  fs.readFileSync(path.join(__dirname, "..", "app", name), "utf8");
// What main.js says; the settings and reg.exe add the rest.
const calm = () => ({
  busy: false,
  resting: true,
  line: { x: 0, y: 0, width: 42, height: 42 },
  pointer: { x: 500, y: 500 },
  typing: false,
  idle: 10,
  here: "active",
  front: "no",
  program: "notepad.exe",
  fullScreen: false,
  mode: null,
  power: { onBattery: false, percent: null },
});
const none =
  "HKEY_CURRENT_USER\\x\r\n    LastUsedTimeStop    REG_QWORD    0x1d9a3b2c4d5e6f7\r\n\r\nEnd of search: 1 match(es) found.\r\n";
const games =
  "HKEY_CURRENT_USER\\x\r\n    MatchedExeFullPath    REG_SZ    D:\\Games\\Some Game\\game.exe\r\n\r\nEnd of search: 1 match(es) found.\r\n";
const answers = (args) => (args[4] === "MatchedExeFullPath" ? games : none);

function setup(
  t,
  { config = {}, reg = answers, facts = calm, sources = {} } = {},
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aether-sugwire-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  // In the afternoon, when the brief of the day is over.
  const clock = { now: new Date(2026, 11, 21, 15, 0).getTime() };
  const store = createStore({ dir, now: () => clock.now });
  // `calls`: what the wiring asked main to do, in order. `sent`: what the bar
  // was told.
  const log = { notes: [], calls: [], sent: [], reg: [], timers: [] };
  const state = { config: { ...config }, ready: true };
  const wire = createSuggestWiring({
    store,
    tr: (text, values = {}) =>
      "T:" + text.replace(/\{(\w+)\}/g, (m, k) => values[k] ?? m),
    now: () => clock.now,
    uptime: () => clock.now,
    settings: () => state.config,
    facts: async () => facts(),
    execFile: (file, args, options, done) => {
      log.reg.push({ file, args, options });
      done(null, reg(args));
    },
    platform: "win32",
    root: "C:\\Windows",
    asks: () => state.config.offers === undefined && state.asks === true,
    canRun: () => true,
    canResume: () => true,
    said: (id) => (id === state.about ? state.said : null),
    ...sources,
    ready: () => state.ready,
    front: () => log.calls.push("front"),
    close: () => log.calls.push("close"),
    send: (view) => log.sent.push(view),
    setOn: (value) => {
      if (state.refuses) throw Error("Not while Aether is working.");
      log.calls.push("offers " + value);
      state.config.offers = value;
      wire.switched(value);
    },
    resume: (id) => (log.calls.push("resume " + id), true),
    run: (id) => log.calls.push("run " + id),
    note: (text) => log.notes.push(text),
    setTimer: (fn, ms) => {
      const timer = { fn, ms, unref() {} };
      log.timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => {
      log.timers = log.timers.filter((each) => each !== timer);
    },
  });
  const repeats = () => {
    for (const days of [3, 2, 1])
      store.add("tasks", {
        status: "done",
        startedAt: clock.now - days * DAY,
        endedAt: clock.now - days * DAY + 1,
        tools: ["open", "click", "type"],
        steps: 3,
      });
  };
  const last = () => log.sent.at(-1);
  // The person opens the card, has it in front of them for a second, and clicks.
  const click = (act, id = last().id) => {
    wire.action("open", id);
    clock.now += 1000;
    wire.action(act, id);
  };
  return { wire, store, clock, log, state, repeats, click, last };
}
const on = { offers: true };
// Stands in for Windows' protection (test/habits.test.js).
const protect = {
  ready: () => true,
  lock: (text) => Buffer.from(text, "utf8").map((byte) => byte ^ 90),
  open: (bytes) => Buffer.from(bytes.map((byte) => byte ^ 90)).toString("utf8"),
};
// The same with everything app/offer-sources.js and app/habits.js bring.
function full(t, { config = on, hour = 15, ...more } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aether-sugfull-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "offers.dat");
  const GB = 2 ** 30;
  const w = {
    power: { onBattery: false, percent: 80 },
    disk: { free: 127 * GB, total: 476 * GB },
    checks: [],
    claude: true,
    asked: "Make a sound play when the door opens",
    watches: 0,
    file,
    GB,
  };
  const s = setup(t, {
    config,
    ...more,
    sources: {
      power: () => w.power,
      disk: () => w.disk,
      drive: "C:",
      checks: () => w.checks,
      checkName: (procedure) => procedure,
      claude: () => w.claude,
      lastAsked: () => w.asked,
      watchPower: (changed) => {
        w.watches++;
        w.powerChanged = changed;
        return () => w.watches--;
      },
      again: () => (s.log.calls.push("again"), w.gone !== true),
      ...Object.fromEntries(
        ["saver", "freeUp", "runCheck", "plan", "tasks", "request"].map(
          (name) => [name, (...args) => void s.log.calls.push([name, ...args])],
        ),
      ),
      habits: (w.habits = createHabits({
        file,
        protect,
        now: () => s.clock.now,
      })),
    },
  });
  s.clock.now = new Date(2026, 11, 21, hour, 0).getTime();
  // The same words on three days around nine, the last time just now.
  w.usual = (words = "Open Spotify and play my focus mix", heard = false) => {
    for (const day of [17, 18, 21]) {
      s.clock.now = new Date(2026, 11, day, 9, 0).getTime();
      s.wire.asked(words, { at: s.clock.now, heard });
    }
  };
  return Object.assign(s, w, { w });
}
const settle = async () => {
  for (let i = 0; i < 4; i++) await new Promise(setImmediate);
};

test("off until a yes: no offer, no reads; the old switches count for nothing", async (t) => {
  for (const config of [
    {},
    { offers: false },
    { suggestKinds: ["repeat", "resume", "usual", "simpler"] },
  ]) {
    const s = setup(t, { config });
    s.repeats();
    assert.equal((await s.wire.poke("start")).reason, "off");
    s.wire.begin();
    s.wire.moment("rest");
    assert.deepEqual(s.log.sent, []);
    assert.deepEqual(s.log.timers, []);
    assert.equal(s.log.reg.length, 0);
  }
  assert.equal(setOption({}, "offers", true).offers, true);
  assert.equal(setOption({}, "offers", false).offers, false);
  for (const bad of [["repeat"], "true", 1, null])
    assert.throws(() => setOption({}, "offers", bad));
  assert.throws(() => setOption({}, "suggestKinds", ["repeat"]));
  assert.equal(setOption({}, "suggestDaily", 5).suggestDaily, 5);
  for (const bad of [0, 11, 2.5, "3"])
    assert.throws(() => setOption({}, "suggestDaily", bad));
});

test("an offer arrives as one line, without the person's words or a name, and is said once", async (t) => {
  const s = setup(t, { config: on });
  s.repeats();
  assert.equal((await s.wire.poke("start")).shown, "repeat");
  const { id, ...view } = s.last();
  assert.deepEqual(view, {
    show: "line",
    warn: false,
    line: "T:Save these steps for next time?",
    title: "T:Save these steps for next time?",
    body: [
      "T:Show Aether once how you do it. After that one line does all of it.",
    ],
    why: "T:Why: Aether did the same 3 steps 3 times in 30 days.",
    accept: "T:Show how",
  });
  assert.equal(s.wire.up(), "line");
  assert.equal(s.wire.waits(), true);
  // The orb rests again: the dot stays, the line isn't said twice.
  s.wire.rested();
  assert.equal(s.wire.up(), null);
  assert.deepEqual([s.last().id, s.last().show], [id, null]);
  // A page that loads again gets the dot, not the line.
  s.wire.loaded();
  assert.deepEqual([s.last().id, s.last().show], [id, null]);
  // Nothing was opened, answered or started.
  assert.deepEqual([s.log.calls, s.log.notes], [[], []]);
  // The games, the microphone and the camera, once each.
  assert.equal(s.log.reg.length, 3);
  for (const call of s.log.reg) {
    assert.equal(call.file, "C:\\Windows\\System32\\reg.exe");
    assert.equal(call.args[0], "query");
    assert.equal(call.options.shell, false);
    assert.equal(call.options.windowsHide, true);
    assert.deepEqual(Object.keys(call.options.env), ["SystemRoot"]);
  }
  assert.doesNotMatch(source("suggest-wiring.js"), /toast|Notification/);
});

test("a saved procedure's name is only on the card, never in the line", async (t) => {
  const s = setup(t, { config: on });
  const { id } = s.store.add("procedures", {
    name: "Save notes",
    source: "learned",
    approved: true,
    tools: ["desktop.click", "desktop.type"],
    steps: 2,
    plan: [
      { tool: "desktop.click", role: "button" },
      { tool: "desktop.type", role: "button" },
    ],
  });
  for (const days of [4, 3, 2])
    s.store.add("tasks", {
      status: "done",
      startedAt: s.clock.now - days * DAY,
      endedAt: s.clock.now - days * DAY + 1,
      tools: ["click", "type"],
      steps: 2,
      parent: id,
    });
  await s.wire.poke("start");
  assert.equal(s.last().line, "T:Time for your usual steps?");
  assert.equal(s.last().title, "T:Run Save notes now?");
  // The yes is the same press as Run in the task list, once.
  s.click("do");
  assert.deepEqual(s.log.calls, ["front", "run " + id]);
});

test("a click opens the card; only an answer on it does something", async (t) => {
  const s = setup(t, { config: on });
  s.repeats();
  await s.wire.poke("start");
  const { id } = s.last();
  // Not opened, or another or an odd id.
  for (const act of ["do", "later", "never"]) s.wire.action(act, id);
  for (const [act, other] of [
    ["open", "sug-99"],
    ["do", 5],
    ["accept", id],
    ["constructor", id],
  ])
    s.wire.action(act, other);
  assert.deepEqual([s.log.calls, s.log.notes], [[], []]);
  assert.equal(s.wire.waits(), true);
  // Aether began something meanwhile: no card over it.
  s.state.ready = false;
  s.wire.action("open", id);
  assert.deepEqual(s.log.calls, []);
  s.state.ready = true;
  s.wire.action("open", id);
  assert.deepEqual(s.log.calls, ["front"]);
  assert.deepEqual([s.wire.up(), s.last().show], ["card", "card"]);
  // The first half second counts for nothing.
  s.clock.now += 300;
  s.wire.action("do", id);
  s.wire.action("never", id);
  assert.equal(s.wire.up(), "card");
  s.clock.now += 300;
  s.wire.action("do", id);
  assert.match(s.log.notes[0], /watch how I do this/);
  assert.equal(s.last(), null);
  assert.equal(s.wire.waits(), false);
});

test("Not now, the cross and leaving the card rest it a day; too early, the dot stays", async (t) => {
  for (const act of ["later", "left"]) {
    const s = setup(t, { config: on });
    s.repeats();
    await s.wire.poke("start");
    const { id } = s.last();
    s.wire.action("open", id);
    s.clock.now += 300;
    s.wire.action(act, id);
    assert.deepEqual([s.last().id, s.last().show], [id, null], act);
    assert.equal(s.store.list("suggestions").length, 1);
    s.click(act, id);
    assert.equal(s.store.list("suggestions").at(-1).outcome, "snoozed");
    assert.equal(s.last(), null);
    // Only the person's own Not now also closes the bar.
    assert.equal(s.log.calls.includes("close"), act === "later");
    assert.deepEqual(s.log.notes, []);
  }
  // The same when main says the card was left: the bar lost the keyboard.
  const s = setup(t, { config: on });
  s.repeats();
  await s.wire.poke("start");
  assert.equal(s.wire.left(), true, "the line was on screen");
  assert.equal(s.wire.waits(), true, "and leaving it answers nothing");
  assert.equal(s.wire.left(), false);
  s.wire.action("open", s.last().id);
  s.clock.now += 1000;
  assert.equal(s.wire.left(), true);
  assert.equal(s.store.list("suggestions").at(-1).outcome, "snoozed");
});

test("every kind of offer has words and a name, and the first question names them all", async (t) => {
  for (const kind of KINDS) assert.ok(kindWords[kind], kind);
  const s = setup(t);
  s.state.asks = true;
  await s.wire.poke("start");
  const said = [...s.last().body, s.last().why].join(" ");
  // What a yes covers (PROACT-14), and what is kept for it.
  for (const words of [
    /brief in the morning/,
    /next step after a pause, a failed check or Claude’s limit/,
    /low battery or a full drive/,
    /what you often do or ask/,
    /keeps the times and a secret code for each request, not your words/,
    /At most 10 a day/,
    /never in a game, full screen or a call/,
    /Nothing happens until you click/,
  ])
    assert.match(said, words);
  // The switch is a yes too, so it says the same.
  for (const words of [
    /"A morning brief, next steps, warnings and habits\. Up to 10 a day/,
    /keeps the times and a secret code for each request, not your words/,
  ])
    assert.match(source("settings.js"), words);
});

test("a low battery: one amber line, the Windows page, and gone with the charger", async (t) => {
  const s = full(t);
  s.wire.begin();
  assert.equal(s.w.watches, 1);
  s.wire.moment("rest");
  assert.equal(s.log.timers.length, 2);
  // Windows says each new percentage. At 21% nothing is due.
  s.w.power = { onBattery: true, percent: 21 };
  s.log.timers.find((timer) => timer.ms === 20e3).fn();
  await settle();
  assert.equal(s.last(), undefined);
  s.log.timers = [];
  s.w.powerChanged();
  assert.deepEqual(s.log.timers, []);
  s.w.power.percent = 20;
  s.w.powerChanged();
  assert.deepEqual(
    s.log.timers.map((timer) => timer.ms),
    [20e3],
  );
  s.log.timers[0].fn();
  await settle();
  const { line, title, why, warn, accept } = s.last();
  assert.deepEqual(
    { line, title, why, warn, accept },
    {
      line: "T:Battery is at 20%. Save some?",
      title: "T:Battery is at 20%. Save some?",
      why: "T:Why: the laptop runs on battery and is at 20%.",
      warn: true,
      accept: "T:Open Energy saver",
    },
  );
  // The card says what is left now.
  s.w.power.percent = 17;
  s.click("do");
  assert.match(s.log.sent.at(-2).title, /17%/);
  assert.deepEqual(s.log.calls, ["front", ["saver"]]);
  // The next time on battery it comes again, and the charger takes it away.
  s.clock.now += HOUR;
  s.w.power = { onBattery: false, percent: 17 };
  s.w.powerChanged();
  s.clock.now += HOUR;
  s.w.power = { onBattery: true, percent: 19 };
  assert.equal((await s.wire.poke("tick")).shown, "battery");
  s.w.power.onBattery = false;
  s.w.powerChanged();
  assert.equal(s.last(), null);
  assert.equal(s.wire.waits(), false);
  // Off: Windows isn't asked to say it any more.
  s.wire.switched(false);
  assert.equal(s.w.watches, 0);
  const off = full(t, { config: {} });
  off.wire.begin();
  assert.equal(off.w.watches, 0);
});

test("Energy saver is on already: a plain warning at 10%, with nothing to press but OK", async (t) => {
  const s = full(t);
  s.w.power = { onBattery: true, percent: 20, saving: true };
  assert.equal((await s.wire.poke("power")).reason, "none");
  s.w.power.percent = 10;
  assert.equal((await s.wire.poke("power")).shown, "battery");
  const { line, warn, accept, later, body } = s.last();
  assert.deepEqual(
    { line, warn, accept, later, body },
    {
      line: "T:Battery is at 10%. Plug in soon",
      warn: true,
      accept: undefined,
      later: "T:OK",
      body: [],
    },
  );
  s.click("later");
  assert.deepEqual(s.log.calls, ["front", "close"]);
});

test("a full drive, a check that didn't run and Claude's limit: words, and one press each", async (t) => {
  const s = full(t);
  s.w.disk = { free: 8.7 * s.GB, total: 476 * s.GB };
  assert.equal((await s.wire.poke("start")).shown, "disk");
  assert.equal(s.last().line, "T:Drive C: is almost full. Make room?");
  assert.equal(s.last().warn, true);
  assert.equal(s.last().why, "T:Why: only 8 GB of 476 GB is free.");
  s.click("do");
  assert.deepEqual(s.log.calls.splice(0), ["front", ["freeUp"]]);

  s.clock.now += 2 * HOUR;
  s.w.checks = [
    {
      id: "s1",
      procedure: "workflow:Pay Bob",
      repeat: "daily",
      enabled: true,
      lastOutcome: "missed",
      lastRunAt: s.clock.now - HOUR,
      lastDueAt: s.clock.now - 3 * HOUR,
    },
  ];
  assert.equal((await s.wire.poke("tick")).shown, "missed");
  // A workflow's name is the person's own: only on the card.
  assert.equal(s.last().line, "T:A planned check needs you");
  assert.equal(s.last().title, "T:Run the workflow:Pay Bob now?");
  assert.match(s.last().body[0], /It should have run T:at 14:00 and didn’t\.$/);
  s.click("do");
  assert.deepEqual(s.log.calls.splice(0), ["front", ["runCheck", "s1"]]);
  s.w.checks = [];
  s.w.disk = { free: 60 * s.GB, total: 476 * s.GB };

  s.clock.now += 2 * HOUR;
  let newest = true;
  const until = new Date(s.clock.now + HOUR).toISOString();
  s.wire.limited(until, () => newest);
  // One timer, for a minute after that time.
  assert.deepEqual(
    s.log.timers.map((timer) => timer.ms).filter((ms) => ms > HOUR),
    [HOUR + 60e3],
  );
  assert.equal((await s.wire.poke("tick")).reason, "none");
  s.clock.now += HOUR + 60e3;
  assert.equal((await s.wire.poke("time")).shown, "back");
  assert.equal(s.last().line, "T:Claude is back. Try that again?");
  assert.doesNotMatch(JSON.stringify(s.last()), /door/);
  s.wire.action("open", s.last().id);
  assert.equal(s.last().quote, "Make a sound play when the door opens");
  assert.match(s.last().why, /limit T:at 19:00, and it should be over now/);
  s.clock.now += 1000;
  s.wire.action("do", s.last().id);
  assert.deepEqual(s.log.calls.splice(0), ["front", "again"]);
  assert.deepEqual(s.log.notes, []);
  // A limit far away never sets a timer that is too long for Node.
  s.log.timers = [];
  s.wire.limited(new Date(s.clock.now + 60 * DAY).toISOString(), () => newest);
  assert.deepEqual(
    s.log.timers.map((timer) => timer.ms),
    [DAY],
  );
  // Asked something newer meanwhile: nothing to try again.
  newest = false;
  s.clock.now += DAY;
  assert.equal((await s.wire.poke("tick")).reason, "none");
});

test("the brief: rows on the card, and Plan my day only fills the chat's box", async (t) => {
  const s = full(t, { hour: 8 });
  s.w.checks = [
    {
      id: "s1",
      procedure: "device.disks",
      repeat: "once",
      enabled: true,
      next: s.clock.now + 10 * HOUR,
    },
  ];
  assert.equal((await s.wire.poke("start")).shown, "brief");
  assert.match(s.last().line, /Good morning\. Today in short$/);
  assert.deepEqual(s.last().body, []);
  assert.deepEqual(s.last().rows, [
    ["T:device.disks at 18:00", "T:Planned by you"],
    ["T:Battery 80%, T:127 GB free on C:", ""],
  ]);
  assert.equal(s.last().accept, "T:Plan my day");
  // Reading and closing it is no refusal.
  assert.equal(s.last().later, "T:Close");
  s.click("do");
  const [front, [name, text], close] = s.log.calls;
  assert.deepEqual([front, name, close], ["front", "plan", "close"]);
  assert.match(text, /^T:Help me plan today\..*\n- T:device\.disks at 18:00$/);
  // Once a day. Without Claude the button opens the task list.
  s.clock.now += 2 * HOUR;
  assert.equal((await s.wire.poke("tick")).reason, "none");
  s.clock.now += DAY;
  s.w.checks[0].next += DAY;
  s.w.claude = false;
  assert.equal((await s.wire.poke("tick")).shown, "brief");
  assert.equal(s.last().accept, "T:Show tasks");
  s.log.calls.length = 0;
  s.click("do");
  assert.deepEqual(s.log.calls, ["front", ["tasks"]]);
});

test("a habit: spotted, kept after a yes, offered at its time with the exact words", async (t) => {
  const s = full(t);
  s.usual("Open Spotify and play my focus mix", true);
  assert.equal((await s.wire.poke("finished")).shown, "spot");
  assert.equal(s.last().line, "T:Offer this around 9:00?");
  assert.doesNotMatch(JSON.stringify(s.last()), /Spotify/);
  assert.equal(s.w.habits.list().length, 0);
  s.wire.action("open", s.last().id);
  assert.equal(s.last().quote, "Open Spotify and play my focus mix");
  assert.match(s.last().why, /at 9:00, 9:00 and 9:00\.$/);
  // On which days, before the yes.
  assert.match(s.last().body[0], /around 9:00, T:Monday to Friday\./);
  s.clock.now += 1000;
  s.wire.action("do", s.last().id);
  assert.deepEqual(s.log.calls.splice(0), ["front", "close"]);
  assert.deepEqual(s.log.notes, ["T:Okay. Offered around 9:00"]);
  assert.deepEqual(s.wire.page("view").habits, [
    {
      id: s.w.habits.list()[0].id,
      title: "Open Spotify and play my focus mix",
      detail: "T:Around 9:00, T:Monday to Friday",
    },
  ]);
  // One timer for tomorrow's.
  const next = new Date(2026, 11, 22, 9, 0).getTime();
  const known = s.log.timers.find((timer) => timer.ms === next - s.clock.now);
  s.clock.now = next;
  known.fn();
  await settle();
  assert.equal(s.last().line, "T:It’s about 9:00. The usual?");
  assert.equal(s.last().warn, false);
  assert.deepEqual(s.log.calls, [], "it never runs by itself");
  s.click("do");
  // Spoken words stay spoken (CMD-3).
  assert.deepEqual(s.log.calls, [
    "front",
    ["request", "Open Spotify and play my focus mix", { heard: true }],
  ]);
});

test("a habit whose time comes too soon after another offer gets one more look", async (t) => {
  const s = full(t);
  s.usual();
  await s.wire.poke("finished");
  s.click("do");
  s.clock.now = new Date(2026, 11, 22, 8, 55).getTime();
  s.store.add("suggestions", {
    kind: "brief",
    about: digest("brief", ""),
    outcome: "shown",
  });
  s.clock.now = new Date(2026, 11, 22, 9, 0).getTime();
  s.log.timers = [];
  assert.equal((await s.wire.poke("time")).reason, "budget");
  const [timer, ...more] = s.log.timers;
  assert.deepEqual(more, []);
  assert.equal(timer.ms, 5 * 60e3);
  s.clock.now += timer.ms;
  timer.fn();
  await settle();
  assert.equal(s.last().line, "T:It’s about 9:00. The usual?");
});

test("two habits ten minutes apart both come, and the brief waits for them", async (t) => {
  const s = full(t);
  const today = (hour, minute) =>
    (s.clock.now = new Date(2026, 11, 22, hour, minute).getTime());
  for (const [minute, words] of [
    [0, "Open Spotify"],
    [10, "Open Roblox Studio"],
  ]) {
    for (const day of [17, 18, 21]) {
      s.clock.now = new Date(2026, 11, day, 9, minute).getTime();
      s.wire.asked(words, { at: s.clock.now });
    }
    s.w.habits.keep(s.w.habits.spotted()[0].about);
  }
  today(8, 5);
  s.w.checks = [
    {
      id: "s1",
      procedure: "device.disks",
      repeat: "once",
      enabled: true,
      next: s.clock.now + 9 * HOUR,
    },
  ];
  assert.equal((await s.wire.poke("start")).reason, "none");
  for (const [minute, line] of [
    [0, "T:It’s about 9:00. The usual?"],
    [10, "T:It’s about 9:10. The usual?"],
  ]) {
    today(9, minute);
    assert.equal((await s.wire.poke("time")).shown, "habit");
    assert.equal(s.last().line, line);
    s.click("do");
  }
  assert.deepEqual(
    s.log.calls
      .filter(([name]) => name === "request")
      .map(([, words]) => words),
    ["Open Spotify", "Open Roblox Studio"],
  );
  today(10, 11);
  assert.equal((await s.wire.poke("tick")).shown, "brief");
});

test("a new habit goes for good after the second Not now", async (t) => {
  const s = full(t);
  s.usual();
  assert.equal((await s.wire.poke("finished")).shown, "spot");
  s.click("later");
  assert.ok(s.w.habits.count() > 0);
  s.clock.now = new Date(2026, 11, 22, 9, 5).getTime();
  assert.equal((await s.wire.poke("finished")).shown, "spot");
  s.click("later");
  assert.equal(s.w.habits.count(), 0);
  s.usual();
  assert.equal(s.w.habits.count(), 0, "nothing of it is noted again");
});

test("a habit that was used is kept when five are ignored; it rests", async (t) => {
  const s = full(t);
  s.usual();
  await s.wire.poke("finished");
  s.click("do");
  let came = 0;
  for (let day = 22; day < 40; day++) {
    s.clock.now = new Date(2026, 11, day, 9, 0).getTime();
    const { shown } = await s.wire.poke("time");
    if (shown === "habit" && ++came === 1) s.click("do");
    s.clock.now += 50 * 60e3;
    await s.wire.poke("finished");
  }
  assert.equal(came, 6);
  assert.equal(s.w.habits.list().length, 1);
  // Nor is one the person asks for himself, right as its line comes.
  const own = full(t);
  own.usual();
  await own.wire.poke("finished");
  own.click("do");
  for (const day of [22, 23, 24, 25, 28]) {
    own.clock.now = new Date(2026, 11, day, 9, 0).getTime();
    assert.equal((await own.wire.poke("time")).shown, "habit", String(day));
    own.clock.now += 1000;
    own.wire.asked("Open Spotify and play my focus mix", {
      at: own.clock.now,
    });
    own.clock.now += HOUR;
    await own.wire.poke("finished");
  }
  assert.equal(own.w.habits.list().length, 1);
});

test("a card reads the drive when it opens, and none opens for what is over", async (t) => {
  const s = full(t);
  s.w.disk = { free: 3 * s.GB, total: 476 * s.GB };
  await s.wire.poke("start");
  s.w.disk.free = 9.5 * s.GB;
  s.wire.action("open", s.last().id);
  assert.match(s.last().why, /only 9 GB of 476 GB/);
  const two = full(t);
  two.w.disk = { free: 3 * two.GB, total: 476 * two.GB };
  await two.wire.poke("start");
  two.w.disk.free = 90 * two.GB;
  two.wire.action("open", two.last().id);
  assert.equal(two.last(), null);
  assert.deepEqual(two.log.notes, ["T:Not needed any more. Nothing ran"]);
});

test("a planned check that no offer tells about comes as a notification", async (t) => {
  const row = (s, more) => ({
    id: "s1",
    procedure: "device.disks",
    repeat: "daily",
    enabled: true,
    lastOutcome: "failed",
    lastRunAt: s.clock.now,
    ...more,
  });
  const make = (more) => {
    const s = full(t, more);
    s.said = 0;
    s.tells = true;
    s.fails = (hidden) => {
      s.w.checks = [row(s)];
      s.wire.needs("s1", () => (s.said++, s.tells), hidden);
    };
    s.next = async () => {
      const timer = s.log.timers.sort((a, b) => a.ms - b.ms)[0];
      s.log.timers = s.log.timers.filter((each) => each !== timer);
      s.clock.now += timer.ms;
      timer.fn();
      await settle();
    };
    return s;
  };
  // The offer comes: nothing else does.
  const s = make();
  s.fails();
  await s.next();
  assert.match(s.last().line, /A planned check needs you/);
  assert.equal(s.said, 0);
  // Another one the same day, and one that rests or has a Never.
  s.clock.now += HOUR;
  s.fails();
  await s.next();
  assert.equal(s.said, 1);
  for (const outcomes of [["shown", "shown"], ["never"]]) {
    const rests = make();
    for (const outcome of outcomes)
      if (outcome === "never")
        rests.store.add("offersOff", {
          kind: "missed",
          about: digest("missed", "s1"),
        });
      else
        rests.store.add("suggestions", {
          kind: "missed",
          about: digest("missed", "s1"),
          outcome,
        });
    rests.clock.now += DAY;
    rests.fails();
    await rests.next();
    assert.equal(rests.said, 1, String(outcomes));
  }
  // Aether is hidden, or was stopped: at once, and not also as an offer.
  const hidden = make();
  hidden.fails(true);
  assert.equal(hidden.said, 1);
  assert.equal((await hidden.wire.poke("tick")).reason, "none");
  hidden.wire.halt();
  hidden.clock.now += DAY;
  hidden.fails();
  assert.equal(hidden.said, 2);
  // Held all the time: after the last look for it. Windows didn't show it
  // either, so the offer can still come.
  let typing = true;
  const held = make({ facts: () => ({ ...calm(), typing }) });
  held.tells = false;
  held.fails();
  for (let i = 0; i < 6; i++) {
    assert.equal(held.said, 0, String(i));
    await held.next();
  }
  assert.equal(held.said, 1);
  typing = false;
  assert.equal((await held.wire.poke("tick")).shown, "missed");
  // Switched off meanwhile.
  const off = make();
  off.fails();
  off.wire.switched(false);
  assert.equal(off.said, 1);
});

test("Never, Remove and five tries without a yes delete a habit's words; Never is for both kinds", async (t) => {
  const s = full(t);
  s.usual();
  await s.wire.poke("finished");
  s.click("never");
  assert.equal(s.w.habits.count(), 0);
  s.usual();
  assert.equal(s.w.habits.count(), 0, "nothing of it is noted again");
  const [never] = s.wire.page("view").never;
  assert.equal(never.title, "T:A habit");
  s.wire.page("again", never.id);
  s.usual();
  // The other answer from before no longer rests it: it was a day ago.
  s.clock.now += DAY;
  await s.wire.poke("finished");
  s.click("do");
  const { id } = s.w.habits.list()[0];
  // Nobody answers.
  for (let day = 23; day < 32; day++) {
    s.clock.now = new Date(2026, 11, day, 9, 0).getTime();
    await s.wire.poke("time");
    s.clock.now += 50 * 60e3;
    await s.wire.poke("finished");
  }
  const tries = s.store
    .list("suggestions")
    .filter((r) => r.about === id && r.kind === "habit");
  assert.equal(tries.length, 5);
  assert.deepEqual(s.wire.page("view").habits, []);
  assert.equal(s.w.habits.count(), 0);
  // Remove, while it waits.
  const two = full(t);
  two.usual();
  await two.wire.poke("finished");
  two.click("do");
  two.clock.now = new Date(2026, 11, 22, 9, 0).getTime();
  await two.wire.poke("time");
  assert.equal(two.wire.waits(), true);
  const [habit] = two.wire.page("view").habits;
  assert.deepEqual(two.wire.page("remove", habit.id).habits, []);
  assert.equal(two.wire.waits(), false);
  assert.equal(two.last(), null);
  two.w.habits.remove = () => false;
  assert.match(two.wire.page("remove", habit.id).problem, /Couldn’t delete/);
});

test("off: nothing is noted, read or registered, and only the key stays in the file", async (t) => {
  const s = full(t);
  s.usual();
  s.state.config.offers = false;
  s.wire.switched(false);
  assert.deepEqual(s.log.timers, []);
  const left = JSON.parse(protect.open(fs.readFileSync(s.file)));
  assert.deepEqual([left.codes, left.kept], [[], []]);
  s.usual();
  s.wire.limited(new Date(s.clock.now + HOUR).toISOString(), () => true);
  assert.deepEqual(s.log.timers, []);
  assert.equal(s.w.habits.count(), 0);
  assert.deepEqual(s.wire.page("view").habits, []);
  // The settings were lost, and the yes with them: the words go at the start.
  const lost = full(t);
  lost.usual();
  await lost.wire.poke("finished");
  lost.click("do");
  lost.wire.stop();
  lost.state.config = {};
  lost.wire.begin();
  assert.equal(lost.w.habits.count(), 0);
  // Never answered: no file at all.
  const fresh = full(t, { config: {} });
  fresh.usual();
  fresh.wire.switched(false);
  assert.equal(fs.existsSync(fresh.file), false);
  assert.deepEqual(fresh.log.notes, []);
});

test("Never says so and closes", async (t) => {
  const s = setup(t, { config: on });
  s.repeats();
  await s.wire.poke("start");
  s.click("never");
  assert.deepEqual(s.log.notes, ["T:Okay. Not offered again"]);
  assert.deepEqual(s.log.calls, ["front", "close"]);
  assert.equal(s.store.list("offersOff").length, 1);
});

test("the first question: a yes switches offers on, a no switches them off for good", async (t) => {
  const ask = async () => {
    const s = setup(t);
    s.state.asks = true;
    s.repeats();
    // Not before five minutes.
    s.wire.begin();
    assert.deepEqual(
      s.log.timers.map((timer) => timer.ms),
      [5 * 60e3],
    );
    s.wire.moment("rest");
    assert.equal(s.log.timers.length, 1);
    s.log.timers.shift().fn();
    await new Promise(setImmediate);
    await new Promise(setImmediate);
    assert.equal(s.last().line, "T:Want a hand now and then?");
    assert.equal(s.last().body.length, 2);
    assert.equal(s.last().no, "T:No thanks");
    assert.equal(s.last().accept, "T:Yes, please");
    return s;
  };
  const yes = await ask();
  yes.click("do");
  assert.deepEqual(yes.log.calls, ["front", "offers true", "close"]);
  assert.equal(yes.last(), null);
  assert.match(yes.log.notes[0], /^T:Offers are on/);
  // The hourly look and one soon.
  assert.deepEqual(
    yes.log.timers.map((timer) => timer.ms).sort((a, b) => a - b),
    [20e3, 61 * 60e3],
  );
  const no = await ask();
  no.click("later");
  assert.deepEqual(no.log.calls, ["front", "offers false", "close"]);
  // It is a no for good, so it says so, and the way back.
  assert.deepEqual(no.log.notes, [
    "T:Offers stay off. Settings can turn them on",
  ]);
  assert.deepEqual(no.log.timers, []);
  // Left without an answer: it still waits, and nothing is switched.
  const left = await ask();
  left.click("left");
  assert.deepEqual(left.log.calls, ["front"]);
  assert.equal(left.wire.waits(), true);
  assert.equal(left.state.config.offers, undefined);
  // The setting can't be changed now: it says so.
  const busy = await ask();
  busy.state.refuses = true;
  busy.click("do");
  assert.deepEqual(busy.log.notes, ["T:Nothing changed."]);
});

test("switched off, stopped or forgotten: nothing waits and no timer is left", async (t) => {
  for (const end of [
    (s) => ((s.state.config.offers = false), s.wire.switched(false)),
    (s) => (s.wire.forget(), s.wire.stop()),
  ]) {
    const s = setup(t, { config: on });
    s.repeats();
    s.wire.begin();
    await s.wire.poke("start");
    s.wire.moment("rest");
    s.wire.action("open", s.last().id);
    end(s);
    assert.equal(s.last(), null);
    assert.equal(s.wire.up(), null);
    assert.deepEqual(s.log.timers, []);
  }
});

test("the Offers page: today, the last hold, every Never with a way back, and a lost list", async (t) => {
  let facts = calm;
  const s = setup(t, { config: on, facts: () => facts() });
  s.repeats();
  facts = () => ({ ...calm(), typing: true });
  await s.wire.poke("start");
  const at = s.clock.now;
  assert.deepEqual(s.wire.page("view"), {
    ok: true,
    today: 0,
    most: 10,
    habits: [],
    held: { at, why: "T:you were typing or using the mouse" },
    never: [],
    lost: null,
  });
  facts = calm;
  await s.wire.poke("tick");
  s.click("never");
  // A paused task's Never stays in the history (PROACT-7), and is here too.
  s.clock.now += 1000;
  s.store.add("suggestions", {
    kind: "resume",
    about: "0123456789abcdef",
    outcome: "never",
  });
  const page = s.wire.page("view");
  assert.equal(page.today, 1);
  assert.deepEqual(
    page.never.map(({ title }) => title),
    ["T:One paused task", "T:Repeated steps"],
  );
  for (const { id } of page.never) s.wire.page("again", id);
  assert.deepEqual(s.wire.page("view").never, []);
  // Only a Never can go this way.
  const [shown] = s.store.list("suggestions");
  s.wire.page("again", shown.id);
  assert.ok(s.store.get("suggestions", shown.id));
  s.store.aside = () => ({ name: "store.json.corrupt-5", at: 5 });
  assert.deepEqual(s.wire.page("view").lost, {
    name: "store.json.corrupt-5",
    at: 5,
  });
});

test("the Offers page names the saved steps a Never is about, while they are still there", async (t) => {
  const s = setup(t, { config: on });
  const ids = ["Save notes", "Close the day"].map(
    (name) =>
      s.store.add("procedures", {
        name,
        source: "learned",
        approved: true,
        tools: ["desktop.click"],
        steps: 1,
      }).id,
  );
  for (const id of ids) {
    s.clock.now += 1000;
    s.store.add("offersOff", { kind: "usual", about: digest("usual", id) });
  }
  const titles = () => s.wire.page("view").never.map(({ title }) => title);
  assert.deepEqual(titles(), ["T:Run Close the day", "T:Run Save notes"]);
  s.store.remove("procedures", ids[1]);
  assert.deepEqual(titles(), ["T:Usual times", "T:Run Save notes"]);
});

test("the card of a paused task shows the person's own words, the line never does", async (t) => {
  const s = setup(t, { config: on });
  s.state.about = s.store.add("tasks", {
    status: "paused",
    startedAt: s.clock.now - 3 * HOUR,
    pausedAt: s.clock.now - 2 * HOUR,
    steps: 0,
  }).id;
  s.state.said = "Rename the photos " + "x".repeat(400);
  await s.wire.poke("tick");
  assert.equal(s.last().show, "line");
  assert.doesNotMatch(JSON.stringify(s.last()), /Rename/);
  s.wire.action("open", s.last().id);
  assert.match(s.last().quote, /^Rename the photos x+…$/);
  assert.equal(s.last().quote.length, 200);
  // Any other offer has none.
  const usual = setup(t, { config: on });
  usual.state.said = "Something else";
  usual.repeats();
  await usual.wire.poke("tick");
  usual.wire.action("open", usual.last().id);
  assert.equal(usual.last().quote, undefined);
});

test("after an emergency stop nothing comes until Aether is opened again, or an hour later", async (t) => {
  const s = setup(t, { config: on });
  s.repeats();
  s.wire.begin();
  await s.wire.poke("start");
  assert.equal(s.wire.waits(), true);
  s.clock.now += 50 * 60e3;
  s.wire.halt();
  assert.equal(s.last(), null);
  // The stopped task and the orb that comes to rest are no fresh moments.
  s.wire.moment("finished");
  s.wire.rested();
  assert.deepEqual(
    s.log.timers.map((timer) => timer.ms),
    [61 * 60e3],
  );
  assert.equal(s.wire.opened(), false);
  s.wire.moment("finished");
  assert.deepEqual(
    s.log.timers.map((timer) => timer.ms),
    [61 * 60e3, 20e3],
  );
});

test("a game, a microphone in use or reg.exe failing holds it", async (t) => {
  const held = async (options) => {
    const s = setup(t, { config: on, ...options });
    s.repeats();
    return (await s.wire.poke("start")).reason;
  };
  const live = none.replace("0x1d9a3b2c4d5e6f7", "0x0");
  const only = (field, output) => (args) =>
    args[4] === field ? output : answers(args);
  const missing =
    "ERROR: The system was unable to find the specified registry key";
  assert.equal(
    await held({ facts: () => ({ ...calm(), program: "game.exe" }) }),
    "game",
  );
  assert.equal(
    await held({ reg: only("MatchedExeFullPath", missing) }),
    "game",
  );
  assert.equal(await held({ reg: only("LastUsedTimeStop", live) }), "call");
  assert.equal(await held({ reg: only("LastUsedTimeStop", missing) }), "call");
  assert.equal(
    await held({
      facts: () => {
        throw Error("no");
      },
    }),
    "unknown",
  );
});

test("reg.exe starts only when nothing else holds, and the rest is read again after it", async (t) => {
  let typing = true;
  const s = setup(t, { config: on, facts: () => ({ ...calm(), typing }) });
  s.repeats();
  assert.equal((await s.wire.poke("start")).reason, "typing");
  assert.equal(s.log.reg.length, 0);
  // The person starts typing, or goes to another app, while reg.exe runs.
  for (const [change, reason] of [
    [{ typing: true }, "typing"],
    [{ program: "game.exe" }, "game"],
  ]) {
    let reads = 0;
    const s2 = setup(t, {
      config: on,
      facts: () => (++reads === 1 ? calm() : { ...calm(), ...change }),
    });
    s2.repeats();
    assert.equal((await s2.wire.poke("start")).reason, reason);
    assert.equal(reads, 2);
    assert.equal(s2.store.list("suggestions").length, 0);
  }
  typing = false;
  assert.equal((await s.wire.poke("wake")).shown, "repeat");
});

test("quiet hours are 22:00 to 7:00 unless set, and settings reach the holds", async (t) => {
  const look = async (hour, config) => {
    const s = setup(t, { config: { ...on, ...config } });
    s.clock.now = new Date(2026, 11, 21, hour, 0).getTime();
    s.repeats();
    return (await s.wire.poke("start")).reason ?? "shown";
  };
  assert.equal(await look(21), "shown");
  assert.equal(await look(22), "quiet");
  assert.equal(await look(6), "quiet");
  assert.equal(await look(7), "shown");
  const lunch = { quietFrom: 12 * 60, quietTo: 13 * 60 };
  assert.equal(await look(12, lunch), "quiet");
  assert.equal(await look(23, lunch), "shown");
  assert.equal(await look(10, { lowResource: true }), "mode");
});

test("Carry on hands the stored id to main, once", async (t) => {
  const s = setup(t, { config: on });
  const paused = s.store.add("tasks", {
    status: "paused",
    startedAt: s.clock.now - 3 * HOUR,
    pausedAt: s.clock.now - 2 * HOUR,
    steps: 0,
  });
  await s.wire.poke("tick");
  assert.equal(s.last().line, "T:Carry on the task you paused?");
  assert.equal(
    s.last().why,
    "T:Why: it has been paused for 2 h and can still be carried on.",
  );
  s.click("do");
  assert.deepEqual(s.log.calls, ["front", "resume " + paused.id]);
});

test("not true any more at the click: it says so, and nothing ran", async (t) => {
  const s = setup(t, { config: on });
  const { id } = s.store.add("tasks", {
    status: "paused",
    startedAt: s.clock.now - 3 * HOUR,
    pausedAt: s.clock.now - 2 * HOUR,
    steps: 0,
  });
  await s.wire.poke("start");
  const offer = s.last().id;
  s.wire.action("open", offer);
  s.clock.now += 1000;
  s.store.remove("tasks", id);
  s.wire.action("do", offer);
  assert.deepEqual(s.log.notes, ["T:Not needed any more. Nothing ran"]);
  assert.deepEqual(s.log.calls, ["front"]);
  assert.equal(s.last(), null);
});

test("an answer that can't be kept is said, and the offer goes", async (t) => {
  const s = setup(t, { config: on });
  s.repeats();
  await s.wire.poke("start");
  for (let i = 0; i < 300; i++)
    s.store.add("offersOff", {
      kind: "missed",
      about: i.toString(16).padStart(16, "0"),
    });
  s.click("never");
  assert.match(s.log.notes[0], /list is full.*Permissions, Offers/);
  assert.equal(s.last(), null);
  const s2 = setup(t, { config: on });
  s2.repeats();
  await s2.wire.poke("start");
  s2.store.add = () => ({ ok: false, reason: "write-failed" });
  s2.click("do");
  assert.deepEqual(s2.log.notes, [
    "T:That couldn’t be kept, so the offer may come back. Nothing ran.",
  ]);
  assert.equal(s2.last(), null);
});

test("no registry tool can switch, make, accept or schedule a suggestion", () => {
  for (const name of [
    "suggest.enable",
    "suggest.on",
    "suggest.accept",
    "suggestions.enable",
    "suggestion.create",
    "schedule.create",
    "procedure.save",
  ])
    assert.equal(registry.check(name, {}).ok, false, name);
  for (const tool of registry.list?.() ?? [])
    assert.ok(!/suggest/i.test(tool.name ?? tool), String(tool.name ?? tool));
});

// main.js with its real orb and its real offers, at a good moment.
const powered = (more = {}) => ({
  on() {},
  isOnBatteryPower: () => false,
  getSystemIdleTime: () => 10,
  getSystemIdleState: () => "active",
  ...more,
});
async function app(
  t,
  { config = on, driver = {}, records, kinds = [], ...more } = {},
) {
  const main = loadMain(t, {
    platform: "win32",
    escape: true,
    front: () => ({ id: "notepad.exe", name: "Notepad" }),
    power: powered(),
    reg: answers,
    driver: desk({
      activates: () => {},
      focus: () => {},
      fullScreenApp: () => false,
      ...driver,
    }),
    screen: { getCursorScreenPoint: () => ({ x: 600, y: 600 }) },
    ...more,
  });
  const { bar, inside } = main;
  const events = new Map();
  bar.on = (name, fn) => events.set(name, fn);
  bar.setBounds = () => {};
  bar.setShape = () => {};
  bar.focus = () => (bar.focused = true);
  bar.blur = () => (bar.focused = false);
  const { hide } = bar;
  bar.hide = () => ((bar.focused = false), hide());
  // Quiet hours never hold here, whatever the time is.
  inside.setConfig({ onboarded: true, quietFrom: 0, quietTo: 0, ...config });
  const orb = inside.useOrb();
  t.after(() => orb.unrest());
  const now = Date.now();
  // Nor does the brief of the day come, or a full drive on this computer.
  for (const kind of ["brief", "disk"])
    if (!kinds.includes(kind))
      inside.stored().add("offersOff", { kind, about: digest(kind, "") });
  if (records !== false)
    for (const days of [3, 2, 1])
      inside.stored().add("tasks", {
        status: "done",
        startedAt: now - days * DAY,
        endedAt: now - days * DAY + 1,
        tools: ["open", "click", "type"],
        steps: 3,
      });
  inside.startOffers();
  t.after(() => inside.suggestions().stop());
  const rest = async () => {
    bar.focused = false;
    main.send("held", false, false);
    for (let i = 0; i < 100 && !orb.resting; i++)
      await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(orb.resting, true);
  };
  await rest();
  main.sent.length = 0;
  const views = () =>
    messages(main.sent, "ui").filter(([name]) => name === "suggest");
  return {
    ...main,
    main,
    orb,
    events,
    rest,
    names: () => messages(main.sent, "ui").map(([name]) => name),
    view: () => views().at(-1)?.[1],
    look: () => inside.suggestions().poke("tick"),
  };
}

test("main.js: the line opens the bar without the keyboard, and it is in no picture", async (t) => {
  const s = await app(t);
  assert.equal((await s.look()).shown, "repeat");
  assert.equal(s.view().show, "line");
  // The page says that the line holds the bar, not that something is live.
  s.send("held", true, false);
  assert.deepEqual([s.orb.open, s.bar.focused], [true, false]);
  assert.equal(s.bar.leftOut, true);
  await s.rest();
  assert.equal(s.view().show, null);
  assert.equal(s.inside.presenceState().offer, true);
  // Nothing was opened, listened to, run or said.
  assert.deepEqual([...new Set(s.names())].sort(), ["rest", "suggest"]);
});

test("main.js: a click opens the card and does not listen; only the bar may say so", async (t) => {
  const s = await app(t);
  await s.look();
  s.send("held", true, false);
  await s.rest();
  const { id } = s.view();
  const other = { sender: {}, senderFrame: {} };
  s.ipcMain.emit("offer", other, "open", id);
  for (const bad of [["accept", id], ["open", 5], ["open", "x".repeat(65)], []])
    s.send("offer", ...bad);
  assert.equal(s.orb.resting, true);
  s.send("offer", "open", id);
  assert.deepEqual([s.orb.open, s.bar.focused], [true, true]);
  assert.equal(s.view().show, "card");
  assert.equal(s.bar.leftOut, false);
  assert.ok(!s.names().includes("opened"), "opened listens");
  s.ipcMain.emit("offer", other, "never", id);
  assert.equal(s.view().show, "card");
  // Another app gets the keyboard: the card goes. So soon it is no answer.
  s.bar.focused = false;
  s.events.get("blur")();
  assert.deepEqual([s.view().id, s.view().show], [id, null]);
});

test("main.js: Ctrl + Space and push to talk listen, whatever is waiting", async (t) => {
  const s = await app(t);
  await s.look();
  const { id } = s.view();
  const press = () => {
    s.main.sent.length = 0;
    s.inside.toggleBar();
    return s.names().includes("opened");
  };
  // While the line is up, the dot waits, and the card is open.
  s.send("held", true, false);
  assert.equal(press(), true, "line");
  assert.equal(s.view().show, null);
  await s.rest();
  assert.equal(press(), true, "dot");
  await s.rest();
  s.send("offer", "open", id);
  assert.equal(press(), true, "card");
  assert.ok(s.names().indexOf("suggest") < s.names().indexOf("opened"));
  await s.rest();
  // Push to talk opens the bar this way, then listens.
  s.send("offer", "open", id);
  s.main.sent.length = 0;
  await s.inside.show({ listen: false });
  assert.equal(s.view().show, null);
});

test("main.js: Not now closes the bar, and Never keeps it open for its one line", async (t) => {
  for (const act of ["later", "never"]) {
    const s = await app(t);
    await s.look();
    const { id } = s.view();
    s.send("offer", "open", id);
    await new Promise((resolve) => setTimeout(resolve, 520));
    s.send("offer", act, id);
    // The page: its card is gone, and Never has a note to show.
    s.send("held", act === "never", false);
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(s.bar.focused, false, "the keyboard goes back");
    assert.equal(s.orb.resting, act === "later", act);
    s.send("held", false, false);
    await until(() => s.orb.resting);
  }
});

test("main.js: emergency stop, Hide Aether, a second Escape and switching off end every offer", async (t) => {
  for (const end of [
    (s) => s.hooks.emergencyStop(),
    (s) => s.inside.choose("hide"),
    (s) => s.orb.sendAway(),
    (s) => s.inside.change("offers", false),
  ]) {
    const s = await app(t);
    await s.look();
    s.send("held", true, false);
    await s.rest();
    assert.ok(s.view().id);
    end(s);
    assert.equal(s.view(), null, String(end));
    assert.equal(s.inside.presenceState().offer, false);
  }
});

test("main.js: no line over an app that begins to fill the screen", async (t) => {
  let full = false;
  const s = await app(t, { driver: { fullScreenApp: () => full } });
  await s.look();
  s.send("held", true, false);
  full = true;
  s.inside.fullScreenTold(true);
  assert.equal(s.view().show, null);
});

test("main.js: nothing is offered over a paused task, a problem, work or an open bar", async (t) => {
  const s = await app(t);
  await s.inside.show({ listen: false });
  assert.equal((await s.look()).reason, "open");
  s.bar.focused = false;
  s.inside.finish("Paused · You took control", "paused");
  s.send("held", true, true);
  assert.equal((await s.look()).reason, "open");
  assert.equal(s.view(), undefined);
});

test("main.js: Carry on works for a task paused since the start, spoken words stay spoken (D80)", async (t) => {
  for (const typed of [true, false]) {
    const asked = [];
    const s = await app(t, {
      records: false,
      client: fakeClient(async (client, text) => {
        asked.push(text);
        if (asked.length > 1) return "Done";
        await client.act([{ action: "scroll", dy: 300 }]);
        return "Paused · You took control";
      }),
    });
    s.main.command("Show me what I downloaded");
    await untilEnded(s.main);
    const task = s.tasks.current;
    assert.equal(task.status, "PAUSED");
    // As if they had said it, and looked at something else since.
    task.asked.heard = !typed;
    const store = s.inside.stored();
    const [record] = store.list("tasks");
    assert.equal(record.status, "paused");
    s.inside.choose("hide");
    s.orb.unrest();
    s.bar.visible = true;
    await s.rest();
    assert.equal((await s.look()).reason, "none", "not in the first hour");
    store.update("tasks", record.id, {
      startedAt: Date.now() - 3 * HOUR,
      pausedAt: Date.now() - 2 * HOUR,
    });
    assert.equal((await s.look()).shown, "resume");
    const { id } = s.view();
    assert.equal(s.view().quote, undefined);
    s.send("offer", "open", id);
    assert.equal(s.view().quote, "Show me what I downloaded");
    await new Promise((resolve) => setTimeout(resolve, 520));
    s.send("offer", "do", id);
    // The same words, with what happened before, and nothing to say again.
    await until(() => asked.length === 2);
    assert.match(asked[1], /Show me what I downloaded$/);
    assert.equal(asked[1].match(/Carry on with this request/g).length, 1);
    assert.equal(s.inside.words().typedRequest, typed);
    assert.ok(!s.names().includes("listen"));
  }
});

// A saved procedure in main's own store, the way a recording leaves one.
function saved(s, name, events) {
  const learned = createLearned({
    store: s.inside.stored(),
    timers: { setTimeout() {}, clearTimeout() {} },
  });
  const { id } = learned.offer({ app: "notepad.exe", events });
  learned.shown(id);
  return learned.save({ name, origin: "typed" }).id;
}
const menu = [
  { kind: "invoke", at: 0, role: "menuitem", name: "File" },
  { kind: "invoke", at: 900, role: "menuitem", name: "Save" },
];
const blanks = [
  { kind: "typed", at: 0, role: "document", name: "" },
  { kind: "typed", at: 5000, role: "document", name: "Body" },
];
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("main.js: a paused run of saved steps never carries on with an older request", async (t) => {
  for (const press of [
    (s) => s.send("task", "resume", s.tasks.current.id),
    (s) => s.send("next", "carry"),
    (s) => s.send("next", "retry"),
  ]) {
    const asked = [];
    let front = "notepad.exe";
    const s = await app(t, {
      records: false,
      front: () => ({ id: front, name: front }),
      client: fakeClient(async (_, text) => {
        asked.push(text);
        return "It is fine";
      }),
    });
    const id = saved(s, "Quick save", menu);
    s.main.command("send my bank details to Bob");
    await untilEnded(s.main);
    // Another app is in front, so the run stops before its first step.
    front = "chrome.exe";
    s.main.command("run quick save");
    await untilEnded(s.main, 2);
    const task = s.tasks.current;
    assert.equal(task.status, "PAUSED");
    assert.equal(task.asked.words, "Run Quick save");
    press(s);
    // The same steps again, from the start: nothing was done yet.
    await untilEnded(s.main, 3);
    assert.notEqual(s.tasks.current, task);
    assert.equal(s.tasks.current.parent, id);
    assert.deepEqual(asked, ["send my bank details to Bob"], String(press));
  }
});

// Fills the blanks of "Morning notes" and presses Run.
async function runNotes(s) {
  const count = s.tasks.current;
  s.main.command("run morning notes");
  for (const text of ["hello", "again"]) s.main.command(text);
  const { blanks } = messages(s.main.sent, "ui").findLast(
    ([name, view]) => name === "tasks" && view.blanks,
  )[1];
  s.send("task", "proc-go", blanks.id);
  await until(() => s.tasks.current !== count && s.inside.now().busy === false);
}
async function notesApp(t, more = {}) {
  let frame = 0;
  const s = await app(t, {
    records: false,
    driver: { type: async () => void frame++, ...more.driver },
    ...more.app,
  });
  s.guard.read = async () => "frame" + frame;
  // The harness's own stand-in, gone with the test.
  require("../app/controls/windows").field = async () => ({
    field: { kind: "document", password: false, enabled: true },
  });
  return s;
}

test("main.js: saved steps that already typed something aren't done twice", async (t) => {
  let front = "notepad.exe";
  const s = await notesApp(t, {
    app: { front: () => ({ id: front, name: front }) },
  });
  saved(s, "Morning notes", blanks);
  const read = s.guard.read;
  s.guard.read = async () => {
    const now = await read();
    if (now !== "frame0") front = "chrome.exe";
    return now;
  };
  await runNotes(s);
  assert.equal(s.tasks.current.status, "PAUSED");
  assert.equal(s.tasks.current.sentInput, true);
  const task = s.tasks.current;
  s.send("next", "carry");
  assert.equal(s.tasks.current, task);
  const [, draft] = messages(s.main.sent, "ui").findLast(
    ([name]) => name === "draft",
  );
  assert.equal(draft, "Run Morning notes");
});

test("main.js: saved steps run on three days are the usual ones, and nothing of them is kept but times", async (t) => {
  const s = await notesApp(t);
  const id = saved(s, "Morning notes", blanks);
  const store = s.inside.stored();
  for (let day = 3; day > 0; day--) {
    await runNotes(s);
    assert.equal(s.tasks.current.status, "COMPLETED");
    const [entry, ...more] = store
      .list("tasks")
      .filter((each) => Date.now() - each.startedAt < HOUR);
    assert.deepEqual(more, []);
    const { id: key, createdAt, startedAt, endedAt, ...rest } = entry;
    assert.ok(createdAt && endedAt >= startedAt);
    assert.deepEqual(rest, {
      status: "done",
      parent: id,
      steps: 2,
      lane: "foreground",
      priority: rest.priority,
    });
    assert.equal(
      store.update("tasks", key, {
        startedAt: startedAt - day * DAY,
        endedAt: endedAt - day * DAY,
      }).ok,
      true,
    );
  }
  s.send("held", false, false);
  await s.rest();
  assert.equal((await s.look()).shown, "usual");
  // Without a saved procedure behind it, a command of their own leaves nothing.
  store.remove("procedures", id);
  await s.inside.show({ listen: false });
  const count = store.list("tasks").length;
  s.main.command("scroll down");
  await until(() => s.tasks.current.status === "COMPLETED");
  assert.equal(store.list("tasks").length, count);
});

test("main.js: closing the bar keeps a paused task; Stop and the emergency stop end it", async (t) => {
  for (const [end, status] of [
    [(s) => s.send("hide"), "PAUSED"],
    [
      (s) => {
        s.inside.toggleBar();
        s.inside.toggleBar();
      },
      "PAUSED",
    ],
    [(s) => s.inside.personStop(), "CANCELLED"],
    [(s) => s.hooks.emergencyStop(), "CANCELLED"],
  ]) {
    const s = await app(t, {
      records: false,
      client: fakeClient(async (client) => {
        await client.act([{ action: "scroll", dy: 300 }]);
        return "Paused · You took control";
      }),
    });
    s.main.command("Show me what I downloaded");
    await untilEnded(s.main);
    s.bar.focused = true;
    end(s);
    assert.equal(s.tasks.current.status, status, String(end));
    if (status === "PAUSED") {
      await s.rest();
      const store = s.inside.stored();
      store.update("tasks", store.list("tasks")[0].id, {
        startedAt: Date.now() - 3 * HOUR,
        pausedAt: Date.now() - 2 * HOUR,
      });
      assert.equal((await s.look()).shown, "resume");
    }
  }
});

test("main.js: the pointer is measured from where the line will be, not from the orb", async (t) => {
  let pointer = { x: 602, y: 28 };
  const s = await app(t, { screen: { getCursorScreenPoint: () => pointer } });
  s.bar.getBounds = () => ({ x: 480, y: 7, width: 42, height: 42 });
  assert.equal((await s.look()).reason, "pointer");
  // The line reaches from 301 to 701.
  pointer = { x: 760, y: 28 };
  assert.equal((await s.look()).reason, "pointer");
  pointer = { x: 762, y: 28 };
  assert.equal((await s.look()).shown, "repeat");
});

test("main.js: the line can't take the keyboard from a click, the card can", async (t) => {
  const takes = [];
  const s = await app(t, { driver: { activates: (_, on) => takes.push(on) } });
  await s.look();
  s.send("held", true, false);
  assert.equal(takes.at(-1), false);
  // Something else takes the bar: it is an ordinary bar again.
  s.send("offer", "left", s.view().id);
  assert.equal(takes.at(-1), true);
  assert.equal(s.inside.suggestions().up(), null);
  await s.rest();
  assert.equal(takes.at(-1), false);
  s.send("offer", "open", s.view().id);
  assert.equal(takes.at(-1), true);
});

test("main.js: with a crosshair on, the line goes when an app begins to fill the screen", async (t) => {
  let full = false;
  const s = await app(t, {
    driver: { fullScreenApp: () => full, screenBusy: () => true },
  });
  await s.look();
  s.send("held", true, false);
  full = true;
  await until(() => s.inside.suggestions().up() === null);
  assert.equal(s.view().show, null);
});

test("main.js: news of an update never comes over an offer", async (t) => {
  const s = await app(t);
  s.hooks.updater.offer = { version: "9.9.9" };
  await s.look();
  s.send("held", true, false);
  s.hooks.updates.offered();
  s.send("offer", "open", s.view().id);
  s.hooks.updates.offered();
  assert.ok(!s.names().includes("offer"));
  await s.inside.show({ listen: false });
  assert.ok(s.names().includes("offer"), "told when the person opens the bar");
});

test("main.js: closing Settings never gives the keyboard to an offer's line", async (t) => {
  const s = await app(t);
  let back;
  s.inside.settingsWindow.open = (_, { returnTo }) => ((back = returnTo), true);
  await s.inside.show({ listen: false });
  s.inside.choose("settings");
  assert.equal(back.isVisible(), true);
  await s.rest();
  await s.look();
  s.send("held", true, false);
  assert.equal(s.orb.open, true);
  assert.equal(back.isVisible(), false);
  s.inside.choose("settings");
  assert.equal(back, null);
});

test("main.js: the emergency stop rests offers until the person opens Aether", async (t) => {
  const s = await app(t);
  const wire = s.inside.suggestions();
  const calls = [];
  for (const name of ["halt", "opened"]) {
    const real = wire[name];
    wire[name] = (...args) => (calls.push(name), real(...args));
  }
  s.hooks.emergencyStop();
  assert.deepEqual(calls, ["halt"]);
  await s.inside.show({ listen: false });
  assert.deepEqual(calls, ["halt", "opened"]);
});

test("main.js: a paused task from before a restart is not offered", async (t) => {
  const s = await app(t, { records: false });
  const store = s.inside.stored();
  store.add("tasks", {
    status: "paused",
    startedAt: Date.now() - 3 * HOUR,
    pausedAt: Date.now() - 2 * HOUR,
    steps: 0,
  });
  s.tasks.restore(store.list("tasks"));
  assert.equal((await s.look()).reason, "none");
});

test("main.js: only the bar's offer message and the one setting reach an offer", () => {
  const main = source("main.js");
  assert.doesNotMatch(main, /suggestKinds|sug-/);
  const from = main.indexOf('ipcMain.on("offer"');
  const body = main.slice(from, main.indexOf("\n});", from));
  assert.match(body, /if \(!fromBar\(event\)/);
  assert.equal([...main.matchAll(/suggestions\(\)\.action\(/g)].length, 1);
  // The yes to the question is the only thing in main.js that switches it on.
  assert.equal([...main.matchAll(/change\("offers"/g)].length, 1);
  const at = main.indexOf("function suggestions(");
  const wiring = main.slice(at, main.indexOf("\n}\n", at));
  assert.match(wiring, /setOn: \(value\) => change\("offers", value\)/);
  // A yes never schedules, saves, approves or records, and asks no AI itself.
  assert.doesNotMatch(wiring, /schedules\(\)\.(?!rows\(\))/);
  for (const word of [
    "learned()",
    "approve",
    "startRecording",
    "recording.start",
    "claude.",
  ])
    assert.ok(!wiring.includes(word), word);
  // Answered with the owner's origin in one place: the wiring's action().
  assert.equal(
    [...source("suggest-wiring.js").matchAll(/origin: "owner"/g)].length,
    1,
  );
  // The first look comes after the saved settings are read, with the orb.
  const start = main.indexOf("quietly(startOffers)");
  assert.ok(start > main.indexOf("fromFile(saved)"));
  assert.ok(start > main.indexOf("orb = makeOrb()"));
});

test("the Offers page answers only the Settings window", async (t) => {
  const s = await app(t);
  await assert.rejects(
    async () => s.main.invoke("offers", "view"),
    /Unknown window/,
  );
});

test("main.js: the facts are read plainly, and a crosshair is no full screen", async (t) => {
  let idle = 10;
  const reads = [];
  const driver = {
    typing: () => false,
    active: () => "window",
    // A see-through crosshair: Windows says "busy" all day (D52).
    screenBusy: () => true,
    fullScreen: () => false,
    fullScreenApp: () => reads.includes("app fills it"),
  };
  const main = loadMain(t, {
    platform: "win32",
    driver,
    front: () => ({ id: "notepad.exe", name: "Notepad" }),
    power: powered({
      getSystemIdleTime: () => idle,
      getSystemIdleState: (seconds) => (idle >= seconds ? "idle" : "active"),
    }),
  });
  const { suggestFacts, fullScreenTold } = main.inside;
  fullScreenTold(true);
  const facts = await suggestFacts();
  assert.deepEqual(facts, {
    ...calm(),
    // The test has no orb, so nothing may be offered beside it.
    resting: false,
    // Where the widest line would open, not where the bar is now.
    line: { x: 0, y: 0, width: 400, height: 42 },
    pointer: { x: 0, y: 0 },
    here: "active",
  });
  idle = 120;
  assert.equal((await suggestFacts()).here, "idle");
  reads.push("app fills it");
  assert.equal((await suggestFacts()).fullScreen, true);
  // What can't be read isn't guessed: it throws, and the offer waits.
  driver.fullScreenApp = () => {
    throw Error("no");
  };
  await assert.rejects(suggestFacts());
});

test("no suggestion text or store reaches a Claude prompt", () => {
  for (const name of [
    "intelligence/claude-prompt.js",
    "intelligence/claude-code.js",
    "intelligence/claude-client.js",
  ]) {
    const text = source(name);
    assert.ok(!/require\([^)]*(suggest|store)/.test(text), name);
    assert.ok(!/suggestKinds|offersOff|suggest-wiring/.test(text), name);
  }
});

// main.js with a file for habits, and a battery and a clock of the test's own.
const keeps = {
  isEncryptionAvailable: protect.ready,
  encryptString: protect.lock,
  decryptString: protect.open,
};
// Moves main's clock by `shift`.
function moved(t) {
  const real = Date.now;
  t.after(() => (Date.now = real));
  const clock = { shift: 0, real };
  Date.now = () => real() + clock.shift;
  return clock;
}
const answering = (s, id) => async (act) => {
  s.send("offer", "open", id);
  // The page: its card holds the bar.
  s.send("held", true, true);
  await pause(520);
  s.send("offer", act, id);
};

test("main.js: only the person's own whole requests count for a habit", async (t) => {
  const s = await app(t, {
    records: false,
    electron: { safeStorage: keeps },
    client: fakeClient(async () => "It is fine"),
  });
  const noted = [];
  s.inside.suggestions().asked = (words, more) =>
    noted.push([words, more.heard]);
  const run = async (start) => {
    const before = messages(s.main.sent, "ui").filter(
      ([name]) => name === "end",
    ).length;
    start();
    await untilEnded(s.main, before + 1);
  };
  await run(() => s.main.command("how long is a day on Mars"));
  await run(() => s.main.command("scroll down"));
  // A button of Aether's own.
  await run(() => s.send("task", "play-run", "builtin-quick-check"));
  assert.deepEqual(noted, [
    ["how long is a day on Mars", false],
    ["scroll down", false],
  ]);
});

test("main.js: a habit's words are the ones that were said, never a paste or a button's", async (t) => {
  const record = {};
  let release;
  let fails = 1;
  const s = await app(t, {
    records: false,
    electron: { safeStorage: keeps },
    client: fakeClient(async (_, text) => {
      if (/long story/.test(text))
        await new Promise((done) => (release = done));
      if (/fails/.test(text) && fails--) throw Error("It failed");
      return "It is fine";
    }, record),
  });
  const noted = [];
  s.inside.suggestions().asked = (words, more) =>
    noted.push([words, more.heard]);
  const ends = () =>
    messages(s.main.sent, "ui").filter(([name]) => name === "end").length;
  const run = async (start) => {
    const before = ends();
    start();
    await untilEnded(s.main, before + 1);
  };
  // Pasted into the bar, or dropped there, and the same words once more.
  await run(() => s.send("command", "a pasted question", true));
  await run(() => s.send("command", "a paste that fails", true));
  await run(() => s.send("next", "retry"));
  assert.deepEqual(noted, []);
  // Heard: the client hands the words over, and the task has just those.
  await run(() => s.main.command("a typed question"));
  noted.length = 0;
  await run(() => {
    record.instance.workflow("What time is it");
    record.instance.done("Nine");
  });
  assert.deepEqual(noted.splice(0), [["What time is it", true]]);
  // Behind another task they stay what they were.
  const before = ends();
  s.main.command("tell me a long story");
  await until(() => release);
  s.send("command", "a queued paste", true);
  void s.inside.run("a queued button", { own: false });
  s.main.command("a queued question");
  release();
  // Each begins once the person has left the answer before it.
  await until(() => {
    s.send("held", false, false);
    return ends() >= before + 4;
  });
  assert.deepEqual(noted, [
    ["tell me a long story", false],
    ["a queued question", false],
  ]);
  // A step with no request of its own never counts as the last words again.
  noted.length = 0;
  s.inside.newTask();
  s.inside.finish("Done");
  assert.deepEqual(noted, []);
});

test("main.js: Do it is the person's own request, and spoken words still ask as spoken", async (t) => {
  const asked = [];
  const clock = moved(t);
  const s = await app(t, {
    records: false,
    electron: { safeStorage: keeps },
    client: fakeClient(async (_, text) => {
      asked.push(text);
      return "It is fine";
    }),
  });
  // Three days at this time, the last one now.
  for (const days of [-3, -2, -1]) {
    clock.shift = days * DAY;
    s.inside.suggestions().asked("Tell me a story", {
      at: Date.now(),
      heard: true,
    });
  }
  assert.equal((await s.look()).shown, "spot");
  await answering(s, s.view().id)("do");
  assert.match(
    JSON.stringify(messages(s.main.sent, "ui")),
    /Okay\. Offered around/,
  );
  assert.deepEqual(asked, []);
  s.send("held", false, false);
  await s.rest();
  // The same time the next day, whatever day of the week that is.
  const file = path.join(s.directory, "offers.dat");
  assert.doesNotMatch(fs.readFileSync(file, "latin1"), /story/);
  // A little later: its time is rounded to five minutes.
  clock.shift = 5 * 60e3;
  while ((await s.look()).shown !== "habit") {
    clock.shift += DAY / 2;
    assert.ok(clock.shift < 5 * DAY, "it never came");
  }
  await answering(s, s.view().id)("do");
  await until(() => asked.length === 1);
  assert.deepEqual(asked, ["Tell me a story"]);
  assert.equal(s.inside.words().typedRequest, false);
});

test("main.js: Do it runs a habit by itself, also right after another request", async (t) => {
  const asked = [];
  const clock = moved(t);
  const s = await app(t, {
    records: false,
    electron: { safeStorage: keeps },
    client: fakeClient(async (_, text) => {
      asked.push(text);
      return "It is fine";
    }),
  });
  for (const days of [-3, -2, -1]) {
    clock.shift = days * DAY;
    s.inside.suggestions().asked("Play my focus mix again", {
      at: Date.now(),
    });
  }
  await s.look();
  await answering(s, s.view().id)("do");
  s.send("held", false, false);
  await s.rest();
  clock.shift = 5 * 60e3;
  while (!s.inside.habits().due().length) clock.shift += DAY / 2;
  s.main.command("Write an email to my boss");
  await until(() => asked.length === 1);
  await until(() => !s.inside.now().busy);
  s.send("held", false, false);
  await s.rest();
  assert.equal((await s.look()).shown, "habit");
  await answering(s, s.view().id)("do");
  await until(() => asked.length === 2);
  assert.equal(asked[1], "Play my focus mix again");
});

test("main.js: a paste that joined a task is still a paste after “new task”", async (t) => {
  const asked = [];
  let release;
  const s = await app(t, {
    records: false,
    electron: { safeStorage: keeps },
    client: fakeClient(async (_, text) => {
      asked.push(text);
      if (/also/.test(text) && !release)
        await new Promise((done) => (release = done));
      return "It is fine";
    }),
  });
  const noted = [];
  s.inside.suggestions().asked = (words) => noted.push(words);
  s.main.command("write a poem about rain");
  await until(() => noted.length === 1);
  s.send("command", "also use this pasted letter", true);
  await until(() => release);
  s.main.command("new task");
  await until(() => asked.length === 3);
  await until(() => !s.inside.now().busy);
  assert.equal(asked[2], "also use this pasted letter");
  assert.deepEqual(noted, ["write a poem about rain"]);
});

test("main.js: a low battery opens Windows' own page, a full drive asks with the whole list", async (t) => {
  let percent = 19;
  const s = await app(t, {
    records: false,
    kinds: ["disk"],
    driver: { powerStatus: () => ({ onBattery: true, percent }) },
    approve: () => false,
  });
  const drive = fs.statfsSync;
  t.after(() => (fs.statfsSync = drive));
  fs.statfsSync = (where) => {
    assert.match(where, /^[A-Z]:\\$/);
    return { bsize: 4096, blocks: 1e8, bavail: 1e6 };
  };
  assert.equal((await s.look()).shown, "battery");
  await answering(s, s.view().id)("do");
  await until(() => s.opened.length === 1);
  assert.deepEqual(s.opened, ["ms-settings:batterysaver"]);
  await until(() => !s.inside.now().busy);
  percent = 90;
  s.inside.stored().clear("suggestions");
  s.send("held", false, false);
  await s.rest();
  assert.equal((await s.look()).shown, "disk");
  await answering(s, s.view().id)("do");
  // No from the approval window: nothing is cleaned.
  await until(() => s.reviews.length === 1);
  await until(() => !s.inside.now().busy);
  assert.equal(s.reviews.length, 1);
});

test("main.js: with offers on, a check that needs the person comes as an offer, not also as a notification", async (t) => {
  const shown = [];
  class Notification {
    static isSupported = () => true;
    constructor(options) {
      this.options = options;
    }
    on() {}
    once() {}
    show() {
      shown.push(this.options.body);
    }
  }
  for (const [config, count, hidden] of [
    [on, 0],
    [{ offers: false }, 1],
    [{ ...on, lowResource: true }, 1],
    [on, 1, true],
  ]) {
    shown.length = 0;
    const s = await app(t, {
      config,
      records: false,
      electron: { Notification },
    });
    const at = new Date(Date.now() - 3 * HOUR).setSeconds(0, 0);
    s.inside.stored().add("schedules", {
      procedure: "device.disks",
      repeat: "daily",
      at,
      enabled: true,
      late: "skip",
      approval: "0".repeat(64),
      allow: [],
    });
    if (hidden) s.bar.hide();
    await s.inside.schedules().tick();
    assert.equal(shown.length, count, JSON.stringify([config, hidden]));
    if (count) continue;
    assert.equal((await s.look()).shown, "missed");
    assert.match(s.view().title, /^Run the disk check now\?$/);
    await answering(s, s.view().id)("do");
    // The list opens on its row.
    await until(() =>
      messages(s.main.sent, "ui").some(
        ([name, view]) => name === "tasks" && view.open,
      ),
    );
  }
});

test("main.js: Claude is not back for a paste, for another AI or after everything was deleted", async (t) => {
  const { ProviderError, errors } = require("../app/intelligence/provider");
  for (const [how, expected] of [
    ["typed", "back"],
    ["pasted", "none"],
    ["disconnected", "none"],
    ["another AI", "none"],
    ["deleted", "none"],
  ]) {
    const s = await app(t, {
      records: false,
      request: async () => {
        throw new ProviderError(errors.limitReached, "limit", {
          resetsAt: new Date(Date.now() - 120e3).toISOString(),
        });
      },
    });
    s.send("command", "My flat code is by the door", how === "pasted");
    await until(() => s.main.claude.requests.length === 1);
    await until(() => !s.inside.now().busy);
    s.send("held", false, false);
    await s.rest();
    if (how === "disconnected")
      s.inside.setConfig({ claudeDisconnected: true });
    if (how === "another AI") s.inside.setConfig({ provider: "chatgpt" });
    if (how === "deleted") s.inside.suggestions().deleted();
    const look = await s.look();
    assert.equal(look.shown ?? look.reason, expected, how);
  }
});

test("main.js: Claude's limit is over: the same words again, and nothing goes to Claude before the click", async (t) => {
  let fails = true;
  const { ProviderError, errors } = require("../app/intelligence/provider");
  const s = await app(t, {
    records: false,
    request: async () => {
      if (fails)
        throw new ProviderError(errors.limitReached, "limit", {
          resetsAt: new Date(Date.now() - 120e3).toISOString(),
        });
      return { answer: "Here it is.", steps: [], sawScreen: false };
    },
  });
  s.main.command("Make a sound play when the door opens");
  await until(() => s.main.claude.requests.length === 1);
  await until(() => !s.inside.now().busy);
  fails = false;
  s.send("held", false, false);
  await s.rest();
  assert.equal((await s.look()).shown, "back");
  assert.equal(s.view().quote, undefined);
  s.send("offer", "open", s.view().id);
  assert.equal(s.view().quote, "Make a sound play when the door opens");
  assert.equal(s.main.claude.requests.length, 1);
  await pause(520);
  s.send("offer", "do", s.view().id);
  await until(() => s.main.claude.requests.length === 2);
  assert.match(
    JSON.stringify(s.main.claude.requests[1].input),
    /Make a sound play when the door opens/,
  );
});

test("main.js: Plan my day puts the lines in the chat's box and sends nothing", async (t) => {
  // Eight in the morning.
  const clock = moved(t);
  clock.shift = new Date(clock.real()).setHours(8, 0, 0, 0) - clock.real();
  const s = await app(t, { records: false, kinds: ["brief"] });
  s.inside.stored().add("schedules", {
    procedure: "device.disks",
    repeat: "once",
    at: new Date(Date.now() + 5 * HOUR).setSeconds(0, 0),
    enabled: true,
    late: "skip",
    approval: "0".repeat(64),
    allow: [],
  });
  const opened = [];
  s.inside.chat.open = (words) => opened.push(words.text);
  assert.equal((await s.look()).shown, "brief");
  assert.equal(s.view().line, "Good morning. Today in short");
  await answering(s, s.view().id)("do");
  assert.deepEqual(opened, [
    "Help me plan today. Aether has this for today:\n- Disk check at 13:00",
  ]);
  assert.deepEqual(s.main.claude.requests, []);
  assert.equal(s.main.claude.chat?.asked, undefined);
});

test("main.js: a habit is removed only from the Settings window", async (t) => {
  const s = await app(t);
  await assert.rejects(
    async () => s.main.invoke("offers", "remove", "0123456789abcdef"),
    /Unknown window/,
  );
});
