const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  loadMain,
  untilEnded,
  lastEnd,
  desk,
} = require("./fixtures/main-harness");
const { setOption } = require("../app/options");

function fakeTier2() {
  const log = { reads: [], changes: [], closes: 0 };
  return {
    log,
    async read(kind) {
      log.reads.push(kind);
      if (kind === "self") return { elevated: false };
      if (kind === "apps") return { apps: [{ token: "a1", name: "Notepad" }] };
      if (kind === "bin") return { items: 3, bytes: 2000 };
      return null;
    },
    async change(kind, value) {
      log.changes.push([kind, value]);
      return { state: "done", done: 1, skipped: 0 };
    },
    close() {
      log.closes++;
    },
  };
}
const said = (main) => JSON.stringify(lastEnd(main));
const journal = (main) =>
  JSON.parse(fs.readFileSync(path.join(main.directory, "store.json"), "utf8"))
    .collections.journal.records;

test("closing an app from your own words asks first in the approval window, then closes it", async (t) => {
  const tier2 = fakeTier2();
  const driver = desk();
  const main = loadMain(t, { platform: "win32", driver, tier2 });
  main.command("close notepad");
  await untilEnded(main);
  assert.deepEqual(main.approvals, ["device"]);
  assert.equal(main.reviews[0].step.title, "Close Notepad?");
  assert.deepEqual(tier2.log.changes, [["closeapp", ["a1"]]]);
  assert.match(said(main), /Asked Notepad to close\./);
  assert.equal(main.claude.requests.length, 0);
  assert.deepEqual(driver.log.clicks, []);
  assert.deepEqual(
    journal(main).map(({ tool, tier, outcome }) => [tool, tier, outcome]),
    [
      ["apps.close", 2, "intended"],
      ["apps.close", 2, "done"],
    ],
  );
});

test("L15 closing Calculator with UAC restored only asks for a restart", async (t) => {
  const tier2 = fakeTier2();
  tier2.read = async () => ({
    elevated: true,
    uacOff: true,
    restartRequired: true,
  });
  const main = loadMain(t, { platform: "win32", driver: desk(), tier2 });
  main.command("close calculator");
  await untilEnded(main);
  assert.match(said(main), /restart the computer/i);
  assert.doesNotMatch(said(main), /slider|Search Start|is off/i);
  assert.deepEqual(main.approvals, []);
  assert.deepEqual(tier2.log.changes, []);
});

test("a no in the approval window changes nothing", async (t) => {
  const tier2 = fakeTier2();
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    tier2,
    approve: () => false,
  });
  main.command("empty the recycle bin");
  await untilEnded(main);
  assert.equal(main.reviews[0].step.title, "Empty the Recycle Bin?");
  assert.deepEqual(tier2.log.changes, []);
  assert.match(said(main), /Not changed\./);
});

test("the allow switch skips the question for your own words, never for a noAllow tool", async (t) => {
  const tier2 = fakeTier2();
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    tier2,
    approve: () => false,
  });
  main.hooks.inside.setConfig({ deviceAllow: ["apps.close"] });
  main.command("close notepad");
  await untilEnded(main);
  assert.deepEqual(main.approvals, []);
  assert.deepEqual(tier2.log.changes, [["closeapp", ["a1"]]]);
  // A hand-edited file can't allow emptying the bin.
  main.hooks.inside.setConfig({ deviceAllow: ["recyclebin.empty"] });
  main.command("empty the recycle bin");
  await untilEnded(main, 2);
  assert.deepEqual(main.approvals, ["device"]);
  assert.equal(tier2.log.changes.length, 1);
  // And the setting itself refuses it.
  assert.deepEqual(setOption({}, "deviceAllow", ["apps.close"]).deviceAllow, [
    "apps.close",
  ]);
  for (const odd of [
    ["recyclebin.empty"],
    ["power.restart"],
    ["sound.set_volume"],
    "apps.close",
    new Array(17).fill("apps.close"),
  ])
    assert.throws(() => setOption({}, "deviceAllow", odd), JSON.stringify(odd));
});

test("the stop and quit end the Tier 2 helper and forget its plans", async (t) => {
  const tier2 = fakeTier2();
  const main = loadMain(t, { platform: "win32", driver: desk(), tier2 });
  main.hooks.emergencyStop();
  assert.equal(tier2.log.closes, 1);
  main.appEvents.emit("will-quit");
  assert.equal(tier2.log.closes, 2);
});

test("off Windows a Tier 2 request changes nothing", async (t) => {
  const tier2 = fakeTier2();
  const main = loadMain(t, { platform: "linux", driver: desk(), tier2 });
  main.command("restart my computer");
  await untilEnded(main);
  assert.match(said(main), /on Windows only/);
  assert.deepEqual(tier2.log.reads, []);
});

// Final review 1, finding 4.
test("the emergency stop cancels a restart Aether started", async (t) => {
  const tier2 = fakeTier2();
  const main = loadMain(t, { platform: "win32", driver: desk(), tier2 });
  main.command("restart my computer");
  await untilEnded(main);
  assert.deepEqual(tier2.log.changes, [["power", "restart"]]);
  main.hooks.emergencyStop();
  for (let i = 0; i < 50 && tier2.log.changes.length < 2; i++)
    await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual(tier2.log.changes, [
    ["power", "restart"],
    ["power", "cancel"],
  ]);
});

// Final review 1, finding 1: no device question opens while a batch is
// sending input, so none of its clicks can land on Allow.
test("a device question never opens while a batch is executing", async (t) => {
  const tier2 = fakeTier2();
  const held = Promise.withResolvers();
  const started = Promise.withResolvers();
  let calls = 0;
  const driver = desk({
    scroll: async (dy) => {
      driver.log.scrolls.push(dy);
      if (calls++ === 0) {
        started.resolve();
        await held.promise;
      }
    },
  });
  const main = loadMain(t, { platform: "win32", driver, tier2 });
  const first = main.command("scroll down");
  await started.promise;
  assert.notEqual(main.hooks.inside.now().executing, undefined);
  main.command("empty the recycle bin");
  for (let i = 0; i < 40; i++)
    await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(main.approvals.includes("device"), false);
  assert.deepEqual(tier2.log.changes, []);
  held.resolve();
  await first;
});
