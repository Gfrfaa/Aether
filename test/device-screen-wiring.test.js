// DM4 and DM6 in main.js: the Device sheet on the bar's existing "task"
// message, playbooks run through the approval window and each step's own
// tier, and playbooks made or changed only from the bar's typed words.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  loadMain,
  untilEnded,
  lastEnd,
  desk,
  on,
} = require("./fixtures/main-harness");
const { screenActs } = require("../app/device/screen");

function fakeChanger() {
  const values = { volume: 70, mute: false, micmute: false, brightness: 50 };
  const log = { changes: [], reads: [] };
  return {
    values,
    log,
    async read(kind) {
      log.reads.push(kind);
      if (kind === "sound")
        return {
          volume: values.volume,
          muted: values.mute,
          micMuted: values.micmute,
        };
      return { level: values.brightness };
    },
    async change(kind, value) {
      log.changes.push([kind, value]);
      const before = values[kind];
      values[kind] = value;
      return { state: "done", before, after: value };
    },
    close() {},
  };
}
function fakeDevice() {
  const log = { reads: [] };
  return {
    log,
    async read(kind) {
      log.reads.push(kind);
      return null;
    },
    close() {},
  };
}
const said = (main) => JSON.stringify(lastEnd(main));
const deviceViews = (main) =>
  on(main.sent, "ui")
    .filter(([name]) => name === "device")
    .map(([, view]) => view);
const stored = (main) => {
  const file = path.join(main.directory, "store.json");
  return fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8")).collections
    : { playbooks: { records: [] }, journal: { records: [] } };
};
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
};

test("the Device sheet's acts ride the bar's task message, checked in preload and main", () => {
  const read = (name) =>
    fs.readFileSync(path.join(__dirname, "..", "app", name), "utf8");
  const preload = read("preload.js");
  for (const act of screenActs)
    assert.ok(preload.includes(`"${act}"`), "preload lists " + act);
  const main = read("main.js");
  assert.match(main, /\.\.\.screenActs,/);
});

test("typing “device” opens the sheet; facts are read only while it says it is showing", async (t) => {
  const device = fakeDevice();
  const main = loadMain(t, { platform: "win32", driver: desk(), device });
  main.command("device");
  await settle();
  assert.equal(deviceViews(main).at(-1).open, true);
  assert.deepEqual(device.log.reads, []);
  assert.equal(main.claude.requests.length, 0);
  main.send("task", "dev-live", "on");
  await settle();
  assert.deepEqual(device.log.reads, [
    "cpu",
    "memory",
    "gpu",
    "disks",
    "battery",
    "uptime",
  ]);
  main.send("task", "dev-live", "off");
  // Hiding the bar and the emergency stop end it too.
  main.send("task", "dev-live", "on");
  await settle();
  main.hooks.emergencyStop();
  const count = device.log.reads.length;
  main.send("task", "dev-live", "on");
  await settle();
  assert.equal(device.log.reads.length, count);
});

test("a playbook runs only after the approval window's Allow, step by step through its tier", async (t) => {
  const changer = fakeChanger();
  const driver = desk();
  const main = loadMain(t, { platform: "win32", driver, changer });
  main.command("run playbook quiet mode");
  await untilEnded(main);
  assert.deepEqual(main.approvals, ["device"]);
  assert.equal(main.reviews[0].step.title, "Run “Quiet mode”?");
  assert.match(main.reviews[0].step.details, /^1\. Turn sound mute on\n2\. /);
  assert.deepEqual(changer.log.changes, [
    ["mute", true],
    ["micmute", true],
  ]);
  assert.match(said(main), /“Quiet mode”: 2 of 2 steps done\./);
  assert.equal(main.claude.requests.length, 0);
  assert.deepEqual(driver.log.clicks, []);
  assert.deepEqual(driver.log.pressed, []);
  // Each change is in the journal, without its value.
  const journal = stored(main).journal.records;
  assert.deepEqual(
    journal.map(({ tool, outcome }) => [tool, outcome]),
    [
      ["sound.set_mute", "intended"],
      ["sound.set_mute", "done"],
      ["sound.set_mic_mute", "intended"],
      ["sound.set_mic_mute", "done"],
    ],
  );
  assert.doesNotMatch(
    JSON.stringify(journal),
    /"value"|"before"|"after"|"on"|"level"/,
  );
});

test("no in the approval window runs nothing", async (t) => {
  const changer = fakeChanger();
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    changer,
    approve: () => false,
  });
  main.command("run playbook quiet mode");
  await untilEnded(main);
  assert.deepEqual(changer.log.changes, []);
  assert.match(said(main), /“Quiet mode” didn’t run\. Nothing changed\./);
});

test("the sheet's Run button asks the same way; an unknown id does nothing", async (t) => {
  const changer = fakeChanger();
  const main = loadMain(t, { platform: "win32", driver: desk(), changer });
  main.send("task", "play-run", "builtin-nothing");
  await settle();
  assert.deepEqual(main.approvals, []);
  main.send("task", "play-run", "builtin-quiet-mode");
  await untilEnded(main);
  assert.deepEqual(main.approvals, ["device"]);
  assert.equal(changer.log.changes.length, 2);
});

test("only typed words make a playbook; heard words are told to type it", async (t) => {
  const changer = fakeChanger();
  const main = loadMain(t, { platform: "win32", driver: desk(), changer });
  // The same words reaching run() from anywhere but the typed bar.
  await main.inside.run("new playbook Calm: mute, volume 20");
  assert.match(
    said(main),
    /To make or change a playbook, type it in the bar\./,
  );
  assert.equal(stored(main).playbooks.records.length, 0);
  main.command("new playbook Calm: mute, volume 20");
  await settle();
  assert.match(said(main), /Saved “Calm” with 2 steps\./);
  const [record] = stored(main).playbooks.records;
  assert.equal(record.name, "Calm");
  assert.deepEqual(record.steps, [
    { tool: "sound.set_mute", on: true },
    { tool: "sound.set_volume", level: 20 },
  ]);
  // Nothing ran: saving changes nothing on the computer.
  assert.deepEqual(changer.log.changes, []);
  main.command("new playbook Bad: mute, open cmd");
  await settle();
  assert.match(said(main), /SkyFall can’t use “open cmd” as a playbook step/);
  assert.equal(stored(main).playbooks.records.length, 1);
  assert.equal(main.claude.requests.length, 0);
});

test("Undo on the sheet runs the person's own undo of the last change", async (t) => {
  const changer = fakeChanger();
  const main = loadMain(t, { platform: "win32", driver: desk(), changer });
  main.command("device");
  // Nothing to undo yet: the button does nothing.
  main.send("task", "dev-undo", "last");
  await settle();
  assert.deepEqual(changer.log.changes, []);
  main.command("set volume to 40");
  await untilEnded(main);
  main.send("task", "dev-undo", "last");
  await untilEnded(main, 2);
  assert.deepEqual(changer.log.changes, [
    ["volume", 40],
    ["volume", 70],
  ]);
  assert.match(said(main), /Put back\./);
});
