"use strict";
// DM7 modes (app/device/modes.js, PRODUCT DEVICE-32 to DEVICE-38).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { createStore } = require("../app/store");
const {
  builtIn,
  createModes,
  kinds,
  modeCommand,
  names,
  valid,
} = require("../app/device/modes");
const { tools: tier1 } = require("../app/device/changes");
const { registry } = require("../app/tools/registry");

function setup({ confirm = async () => true, values } = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "modes-"));
  const store = createStore({ dir: directory });
  const windows = {
    "power.set_plan": "balanced",
    "display.set_brightness": 40,
    "sound.set_mute": false,
    ...values,
  };
  const calls = [];
  const closed = [];
  const asked = [];
  const make = () =>
    createModes({
      store,
      read: async (tool) => windows[tool] ?? null,
      change: async (call) => {
        calls.push(call);
        windows[call.tool] = call.args[kinds[call.tool].input];
        return { text: "Changed.", outcome: "done" };
      },
      confirm: async (words) => {
        asked.push(words);
        return confirm(words);
      },
      close: async (app) => {
        closed.push(app);
        return { text: "Asked " + app + " to close.", outcome: "done" };
      },
    });
  return {
    store,
    windows,
    calls,
    closed,
    asked,
    make,
    modes: make(),
    done: () => fs.rmSync(directory, { recursive: true, force: true }),
  };
}

test("every built-in mode holds only Tier 1 tools a mode may hold", () => {
  assert.deepEqual(names, ["gaming", "presentation", "quiet"]);
  for (const name of names) {
    assert.ok(valid(builtIn[name]), name);
    for (const call of builtIn[name].changes) {
      assert.equal(registry.get(call.tool).tier, "1");
      assert.ok(tier1[call.tool].now, call.tool);
      assert.ok(!tier1[call.tool].keep, call.tool);
    }
  }
});

test("a mode cannot hold a Tier 2 tool, a lock, an undo or a display keep", () => {
  for (const tool of [
    "apps.close",
    "process.end",
    "power.shutdown",
    "session.lock",
    "changes.undo",
    "display.set_resolution",
    "network.connect_wifi",
  ])
    assert.equal(
      valid({ changes: [{ tool, args: { app: "x" } }], pages: [] }),
      false,
      tool,
    );
});

test("enter shows first, changes, and leave restores what Windows had", async () => {
  const t = setup();
  const on = await t.modes.enter("gaming", { origin: "owner" });
  assert.equal(on.outcome, "done");
  assert.equal(t.asked.length, 1);
  assert.match(t.asked[0].details, /Focus/);
  assert.equal(t.windows["power.set_plan"], "performance");
  assert.equal(t.modes.active(), "gaming");
  assert.deepEqual(t.modes.holds(), {
    mode: "gaming",
    lowResource: true,
    quiet: true,
  });
  const off = await t.modes.leave({ origin: "owner" });
  assert.equal(off.outcome, "done");
  assert.equal(t.windows["power.set_plan"], "balanced");
  assert.equal(t.modes.active(), null);
  assert.equal(t.modes.holds().lowResource, false);
  t.done();
});

test("declining the preview changes nothing and starts no mode", async () => {
  const t = setup({ confirm: async () => false });
  const result = await t.modes.enter("presentation", { origin: "owner" });
  assert.equal(result.outcome, "declined");
  assert.deepEqual(t.calls, []);
  assert.equal(t.modes.active(), null);
  t.done();
});

test("leave skips a setting the person changed since", async () => {
  const t = setup();
  await t.modes.enter("presentation", { origin: "owner" });
  t.windows["display.set_brightness"] = 70;
  t.calls.length = 0;
  const off = await t.modes.leave({ origin: "owner" });
  assert.deepEqual(t.calls, []);
  assert.equal(t.windows["display.set_brightness"], 70);
  assert.match(off.text, /stayed as you left it/);
  t.done();
});

test("leaving twice changes nothing the second time", async () => {
  const t = setup();
  await t.modes.enter("quiet", { origin: "owner" });
  await t.modes.leave({ origin: "owner" });
  t.calls.length = 0;
  const again = await t.modes.leave({ origin: "owner" });
  assert.equal(again.outcome, "same");
  assert.deepEqual(t.calls, []);
  t.done();
});

test("a crash mid-mode offers leave at the next start", async () => {
  const t = setup();
  await t.modes.enter("quiet", { origin: "owner" });
  assert.equal(t.windows["sound.set_mute"], true);
  const restarted = t.make();
  assert.equal(restarted.active(), "quiet");
  const left = await restarted.offerLeave();
  assert.equal(left.outcome, "done");
  assert.match(t.asked.at(-1).title, /was on when SkyFall stopped/);
  assert.equal(t.windows["sound.set_mute"], false);
  assert.equal(restarted.active(), null);
  assert.equal(await restarted.offerLeave(), null);
  t.done();
});

test("a model reply cannot start, leave or set up a mode", async () => {
  const t = setup();
  for (const origin of ["model", "page", undefined, "schedule"])
    assert.equal(
      (await t.modes.enter("gaming", { origin })).outcome,
      "refused",
    );
  assert.equal(t.asked.length, 0);
  await t.modes.enter("gaming", { origin: "owner" });
  assert.equal((await t.modes.leave({ origin: "model" })).outcome, "refused");
  assert.equal(t.modes.active(), "gaming");
  assert.equal(
    t.modes.setCloses("gaming", ["Steam"], { origin: "model" }).outcome,
    "refused",
  );
  assert.deepEqual(t.modes.closes("gaming"), []);
  t.done();
});

test("the remembered close refuses a program not named at set-up", async () => {
  const t = setup();
  assert.equal(
    t.modes.setCloses("gaming", ["Discord", "Spotify"], { origin: "typed" })
      .outcome,
    "done",
  );
  assert.ok(t.modes.mayClose("gaming", "discord"));
  assert.ok(!t.modes.mayClose("gaming", "Chrome"));
  assert.ok(!t.modes.mayClose("presentation", "Discord"));
  assert.ok(!t.modes.mayClose("gaming", "Disc"));
  assert.equal(
    t.modes.setCloses("gaming", ["C:\\Windows\\x.exe"], { origin: "typed" })
      .outcome,
    "refused",
  );
  await t.modes.enter("gaming", { origin: "owner" });
  assert.deepEqual(t.closed, ["Discord", "Spotify"]);
  assert.match(t.asked[0].details, /Ask Discord to close/);
  t.done();
});

test("a second mode can't start while one is on", async () => {
  const t = setup();
  await t.modes.enter("gaming", { origin: "owner" });
  const second = await t.modes.enter("quiet", { origin: "owner" });
  assert.equal(second.outcome, "refused");
  assert.equal(t.modes.active(), "gaming");
  t.done();
});

test("the person's words for modes", () => {
  assert.deepEqual(modeCommand("gaming mode"), {
    mode: { act: "enter", name: "gaming" },
  });
  assert.deepEqual(modeCommand("Start presentation mode."), {
    mode: { act: "enter", name: "presentation" },
  });
  assert.deepEqual(modeCommand("leave mode"), { mode: { act: "leave" } });
  assert.deepEqual(modeCommand("quiet mode off"), { mode: { act: "leave" } });
  assert.deepEqual(modeCommand("gaming mode closes Steam, Discord"), {
    mode: { act: "closes", name: "gaming", apps: ["Steam", "Discord"] },
  });
  assert.deepEqual(modeCommand("gaming mode closes nothing"), {
    mode: { act: "closes", name: "gaming", apps: [] },
  });
  assert.equal(modeCommand("what mode is the display in"), undefined);
  assert.equal(modeCommand("travel mode"), undefined);
});

test("the store keeps no path or model words for a mode", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "modes-store-"));
  const store = createStore({ dir: directory });
  assert.equal(
    store.add("modes", { mode: "gaming", apps: ["C:\\x"] }).ok,
    false,
  );
  assert.equal(store.add("modes", { mode: "travel", apps: [] }).ok, false);
  assert.equal(
    store.add("modeOn", {
      mode: "quiet",
      changes: [{ tool: "sound.set_mute", before: "rm -rf", after: "true" }],
    }).ok,
    false,
  );
  assert.equal(store.add("modeOn", { mode: "quiet", changes: [] }).ok, true);
  assert.equal(store.add("modeOn", { mode: "gaming", changes: [] }).ok, false);
  fs.rmSync(directory, { recursive: true, force: true });
});

test("main.js feeds mode holds to suggestions, toasts and lowResource", () => {
  const main = fs.readFileSync(path.join(__dirname, "../app/main.js"), "utf8");
  assert.match(main, /mode: modeHolds\(\)\.mode/);
  assert.match(
    main,
    /config\.lowResource === true \|\| modeHolds\(\)\.lowResource/,
  );
  assert.match(main, /modeHolds\(\)\.quiet/);
  assert.doesNotMatch(main, /modes\(\)\.enter\([^)]*origin: "model"/);
});
