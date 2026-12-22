const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  createTier2,
  tier2Words,
  tools,
  allowable,
} = require("../app/device/tier2");
const { registry } = require("../app/tools/registry");

// DM3: Tier 2 device operations. Each is shown first as a frozen plan in the
// approval window, runs only with that window's approval id, once, within
// 60 seconds, and is checked again by the helper just before it acts.

function fakeHelper() {
  const log = { reads: [], changes: [] };
  const state = {
    elevated: false,
    apps: [
      { token: "a1", name: "Spotify" },
      { token: "a2", name: "Notepad" },
      { token: "a3", name: "Notepad" },
    ],
    bin: { items: 12, bytes: 3_500_000 },
    temp: { plan: "p1", items: 40, bytes: 120_000_000 },
    answers: {},
  };
  return {
    log,
    state,
    async read(kind) {
      log.reads.push(kind);
      if (kind === "self") return { elevated: state.elevated };
      if (kind === "apps") return { apps: state.apps };
      if (kind === "bin") return state.bin;
      if (kind === "temp") return state.temp;
      return null;
    },
    async change(kind, value) {
      log.changes.push([kind, value]);
      return (
        state.answers[kind] ?? {
          state: "done",
          done: Array.isArray(value) ? value.length : 1,
          skipped: 0,
        }
      );
    },
    close() {},
  };
}
function setup({ allow = [], now } = {}) {
  const helper = fakeHelper();
  const journal = [];
  let n = 0;
  let clock = 1_000_000;
  const t2 = createTier2({
    helper,
    journal: {
      intend: ({ tool, tier }) => {
        journal.push({ tool, tier, outcome: "intended" });
        return String(++n);
      },
      finish: (intent, { outcome, undoable }) =>
        journal.push({ outcome, undoable, intent }),
    },
    allowed: () => allow,
    now: now ?? (() => clock),
  });
  return {
    helper,
    journal,
    t2,
    tick: (ms) => (clock += ms),
  };
}
const owner = { source: "owner" };

test("the Tier 2 tools are registered at tier 2; the dangerous ones can never be allowed without asking", () => {
  const noAllow = [
    "power.restart",
    "power.shutdown",
    "power.signout",
    "recyclebin.empty",
    "temp.clean",
  ];
  for (const name of Object.keys(tools)) {
    const tool = registry.get(name);
    assert.ok(tool, name);
    assert.equal(tool.tier, "2", name);
    assert.equal(tool.lane, "background", name);
    assert.equal(tool.noAllow, noAllow.includes(name), name);
    assert.equal(allowable(name), !noAllow.includes(name), name);
  }
  for (const odd of ["sound.set_volume", "desktop.click", "nope", "__proto__"])
    assert.equal(allowable(odd), false, odd);
});

test("closing an app is a frozen plan: the approval window's id, once, within 60 seconds", async () => {
  const { helper, journal, t2, tick } = setup();
  const prepared = await t2.prepare(
    { tool: "apps.close", args: { app: "notepad" } },
    owner,
  );
  assert.deepEqual(prepared.ask, {
    title: "Close Notepad (2 windows)?",
    details:
      "Aether asks it to close, as its close button does. It may ask you to save first.",
    yes: "Allow",
    no: "Don’t change",
  });
  assert.equal(prepared.allowable, false);
  assert.deepEqual(helper.log.changes, [], "nothing before the answer");
  // Without the window's approval, nothing runs.
  assert.equal((await t2.perform(prepared.plan)).outcome, "refused");
  assert.equal(t2.approve("made-up"), false);
  assert.equal(t2.approve(prepared.plan), true);
  const done = await t2.perform(prepared.plan);
  assert.deepEqual(done, {
    text: "Asked Notepad to close.",
    outcome: "done",
  });
  assert.deepEqual(helper.log.changes, [["closeapp", ["a2", "a3"]]]);
  // Once only.
  assert.equal((await t2.perform(prepared.plan)).outcome, "refused");
  assert.equal(t2.approve(prepared.plan), false);
  assert.deepEqual(
    journal.map((e) => e.outcome),
    ["intended", "done"],
  );
  assert.equal(journal[0].tier, 2);
  assert.doesNotMatch(JSON.stringify(journal), /Notepad|a2|a3/);

  // A plan nobody answers expires after 60 seconds.
  const late = await t2.prepare(
    { tool: "apps.close", args: { app: "Spotify" } },
    owner,
  );
  tick(60_001);
  assert.equal(t2.approve(late.plan), false);
  const expired = await t2.perform(late.plan);
  assert.equal(expired.outcome, "refused");
  assert.match(expired.text, /expired/);
});

test("a stopped Tier 2 change leaves only its intention in the journal", async () => {
  const { helper, journal, t2 } = setup();
  const stop = new AbortController();
  const { plan } = await t2.prepare({ tool: "temp.clean", args: {} }, owner);
  t2.approve(plan);
  helper.change = async () => {
    stop.abort();
    return null;
  };
  await t2.perform(plan, { signal: stop.signal });
  assert.deepEqual(
    journal.map((entry) => entry.outcome),
    ["intended"],
  );
});

test("what the helper finds changed since the preview is skipped and said, never re-resolved (S2, S3)", async () => {
  const { helper, t2 } = setup();
  helper.state.answers.endprocess = { state: "changed", done: 0, skipped: 1 };
  const prepared = await t2.prepare(
    { tool: "process.end", args: { app: "spotify" } },
    owner,
  );
  assert.equal(prepared.ask.title, "End Spotify?");
  assert.match(prepared.ask.details, /can’t be undone/);
  t2.approve(prepared.plan);
  const result = await t2.perform(prepared.plan);
  assert.equal(result.outcome, "skipped");
  assert.equal(
    result.text,
    "Spotify changed since you saw it, so Aether left it.",
  );
  // One read for the plan, one call: no second lookup by name.
  assert.deepEqual(
    helper.log.reads.filter((kind) => kind === "apps"),
    ["apps"],
  );
  assert.equal(helper.log.changes.length, 1);
});

test("an app Aether can't see, an empty bin and nothing to clean change nothing", async () => {
  const { helper, t2 } = setup();
  const none = await t2.prepare(
    { tool: "apps.close", args: { app: "Photoshop" } },
    owner,
  );
  assert.equal(none.outcome, "refused");
  assert.equal(
    none.text,
    "Aether doesn’t see an app called that with a window open.",
  );
  helper.state.bin = { items: 0, bytes: 0 };
  assert.equal(
    (await t2.prepare({ tool: "recyclebin.empty", args: {} }, owner)).text,
    "The Recycle Bin is already empty.",
  );
  helper.state.temp = { plan: "p2", items: 0, bytes: 0 };
  assert.equal(
    (await t2.prepare({ tool: "temp.clean", args: {} }, owner)).text,
    "There are no temporary files older than a day to clean.",
  );
  assert.deepEqual(helper.log.changes, []);
});

test("emptying the bin and cleaning temp files say how much first, and act only on the frozen counts", async () => {
  const { helper, t2 } = setup();
  const bin = await t2.prepare({ tool: "recyclebin.empty", args: {} }, owner);
  assert.equal(bin.ask.title, "Empty the Recycle Bin?");
  assert.equal(
    bin.ask.details,
    "12 items, 3.5 MB. They’re deleted for good. This can’t be undone.",
  );
  t2.approve(bin.plan);
  await t2.perform(bin.plan);
  assert.deepEqual(helper.log.changes.at(-1), [
    "emptybin",
    { items: 12, bytes: 3_500_000 },
  ]);
  const temp = await t2.prepare({ tool: "temp.clean", args: {} }, owner);
  assert.equal(
    temp.ask.details,
    "40 files older than a day, 120 MB, go to the Recycle Bin. Files in use are left.",
  );
  t2.approve(temp.plan);
  helper.state.answers.cleantemp = { state: "partly", done: 38, skipped: 2 };
  const cleaned = await t2.perform(temp.plan);
  assert.deepEqual(helper.log.changes.at(-1), ["cleantemp", "p1"]);
  assert.equal(
    cleaned.text,
    "38 files went to the Recycle Bin. Aether left 2 that were in use or had changed.",
  );
});

test("restart and shut down wait a minute and can be cancelled; sign out is said plainly", async () => {
  const { helper, t2 } = setup();
  const restart = await t2.prepare({ tool: "power.restart", args: {} }, owner);
  assert.equal(restart.ask.title, "Restart your computer in 1 minute?");
  t2.approve(restart.plan);
  assert.equal(
    (await t2.perform(restart.plan)).text,
    "Your computer restarts in 1 minute. Say “cancel the restart” to stop it.",
  );
  assert.deepEqual(helper.log.changes.at(-1), ["power", "restart"]);
  const signout = await t2.prepare({ tool: "power.signout", args: {} }, owner);
  assert.equal(signout.ask.title, "Sign out now?");
  assert.match(signout.ask.details, /unsaved work may be lost/);
});

test("the allow switch skips the question only for the person's own words and never for a noAllow tool", async () => {
  const { t2 } = setup({ allow: ["apps.close", "power.restart"] });
  const own = await t2.prepare(
    { tool: "apps.close", args: { app: "Spotify" } },
    owner,
  );
  assert.equal(own.allowable, true);
  const model = await t2.prepare(
    { tool: "apps.close", args: { app: "Spotify" } },
    { source: "model" },
  );
  assert.equal(model.allowable, false);
  // A hand-edited setting can't allow a noAllow tool.
  const restart = await t2.prepare({ tool: "power.restart", args: {} }, owner);
  assert.equal(restart.allowable, false);
});

test("an elevated Aether, a non-Tier-2 call and an odd value change nothing", async () => {
  const { helper, t2 } = setup();
  helper.state.elevated = true;
  const refused = await t2.prepare({ tool: "power.sleep", args: {} }, owner);
  assert.equal(refused.outcome, "refused");
  assert.match(refused.text, /running as administrator/);
  helper.state.elevated = false;
  for (const call of [
    null,
    { tool: "sound.set_volume", args: { level: 1 } },
    { tool: "apps.close", args: { app: "x".repeat(80) } },
    { tool: "apps.close", args: { app: "Spotify", pid: 4 } },
    { tool: "network.forget_wifi", args: { name: "a\u2028b" } },
    { tool: "power.restart", args: { delay: 0 } },
  ])
    assert.equal(
      (await t2.prepare(call, owner)).outcome,
      "refused",
      JSON.stringify(call),
    );
  assert.deepEqual(helper.log.changes, []);
});

test("Tier 2 words: whole sentences in the person's own words", () => {
  const cases = {
    "close spotify": { tool: "apps.close", args: { app: "spotify" } },
    "quit Microsoft Word": {
      tool: "apps.close",
      args: { app: "Microsoft Word" },
    },
    "force quit chrome": { tool: "process.end", args: { app: "chrome" } },
    "end the process notepad": {
      tool: "process.end",
      args: { app: "notepad" },
    },
    "empty the recycle bin": { tool: "recyclebin.empty", args: {} },
    "clean temporary files": { tool: "temp.clean", args: {} },
    "clear my temp files": { tool: "temp.clean", args: {} },
    "restart my computer": { tool: "power.restart", args: {} },
    "shut down the pc": { tool: "power.shutdown", args: {} },
    "put the computer to sleep": { tool: "power.sleep", args: {} },
    "sign out": { tool: "power.signout", args: {} },
    "cancel the restart": { tool: "power.cancel", args: {} },
    "cancel the shutdown": { tool: "power.cancel", args: {} },
    "forget wifi Home Net": {
      tool: "network.forget_wifi",
      args: { name: "Home Net" },
    },
  };
  for (const [input, call] of Object.entries(cases)) {
    assert.deepEqual(tier2Words(input), call, input);
    assert.equal(registry.check(call.tool, call.args).ok, true, input);
  }
  for (const input of [
    "close spotify and restart",
    "close",
    "restart",
    "sleep",
    "close the window",
    "close this tab",
  ])
    assert.equal(tier2Words(input), undefined, input);
});

test("Tier 2 settings with no supported way here open their page (Q13 a, plan DM3 e)", () => {
  const { deviceChange, settingsUri } = require("../app/device/changes");
  const expected = {
    "change my time zone": "dateandtime",
    "change the region": "regionformatting",
    "turn off startup apps": "startupapps",
    "stop spotify from starting with windows": "startupapps",
    "unpair my headphones": "bluetooth",
    "remove a bluetooth device": "bluetooth",
  };
  for (const [input, page] of Object.entries(expected)) {
    const call = deviceChange(input);
    assert.equal(call?.tool, "settings.open", input);
    assert.deepEqual(call.args, { page }, input);
    assert.equal(typeof call.unsupported, "string", input);
    assert.equal(settingsUri(page), "ms-settings:" + page);
    assert.equal(registry.check(call.tool, call.args).ok, true, input);
  }
});

// Final review 1, finding 2: the temp plan names its folder, and a folder
// that isn't Windows' own temp folder, or a drive whose Recycle Bin is off,
// is refused before anything is asked.
test("the temp question names the folder; an unsafe folder or a bin that is off is refused before asking", async () => {
  const { helper, t2 } = setup();
  helper.state.temp = {
    plan: "p1",
    items: 40,
    bytes: 120_000_000,
    folder: "C:\\Users\\Sam\\AppData\\Local\\Temp",
  };
  const temp = await t2.prepare({ tool: "temp.clean", args: {} }, owner);
  assert.equal(
    temp.ask.details,
    "40 files older than a day, 120 MB, in C:\\Users\\Sam\\AppData\\Local\\Temp, go to the Recycle Bin. Files in use are left.",
  );
  helper.state.temp = { refused: "folder" };
  const folder = await t2.prepare({ tool: "temp.clean", args: {} }, owner);
  assert.equal(folder.plan, undefined);
  assert.equal(
    folder.text,
    "Aether cleans only your own Windows temp folder, and it couldn’t confirm that folder safely, so it changed nothing.",
  );
  helper.state.temp = { refused: "bin" };
  const bin = await t2.prepare({ tool: "temp.clean", args: {} }, owner);
  assert.equal(bin.plan, undefined);
  assert.equal(
    bin.text,
    "The Recycle Bin is off for that drive, so the files would be deleted for good. Aether changed nothing.",
  );
  assert.deepEqual(helper.log.changes, []);
});

// Finding 3: files that left the folder but not into the Recycle Bin are
// never reported as recycled.
test("files that were removed but may not be in the Recycle Bin are said honestly", async () => {
  const { helper, t2 } = setup();
  const temp = await t2.prepare({ tool: "temp.clean", args: {} }, owner);
  t2.approve(temp.plan);
  helper.state.answers.cleantemp = { state: "removed", done: 5, skipped: 0 };
  const cleaned = await t2.perform(temp.plan);
  assert.equal(
    cleaned.text,
    "Aether removed 5 files, but Windows didn’t put all of them in the Recycle Bin. Some may be deleted for good.",
  );
  assert.equal(cleaned.outcome, "done");
});

// Finding 4: the emergency stop cancels Aether's own restart or shut down.
test("stop() cancels a restart or shut down Aether started, once, and nothing else", async () => {
  const { helper, t2, tick } = setup();
  await t2.stop();
  assert.deepEqual(helper.log.changes, []);
  const restart = await t2.prepare({ tool: "power.restart", args: {} }, owner);
  t2.approve(restart.plan);
  await t2.perform(restart.plan);
  await t2.stop();
  assert.deepEqual(helper.log.changes, [
    ["power", "restart"],
    ["power", "cancel"],
  ]);
  await t2.stop();
  assert.equal(helper.log.changes.length, 2);
  // After Windows' own minute it is gone, so nothing is sent.
  const shutdown = await t2.prepare(
    { tool: "power.shutdown", args: {} },
    owner,
  );
  t2.approve(shutdown.plan);
  await t2.perform(shutdown.plan);
  tick(61_000);
  await t2.stop();
  assert.equal(helper.log.changes.length, 3);
});
