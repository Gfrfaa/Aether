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

// A fake change helper that keeps the values Windows would have.
function fakeChanger() {
  const values = { volume: 70, mute: false, micmute: false, brightness: 50 };
  const log = { changes: [], reads: [], closes: 0 };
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
    async change(kind, value, { signal } = {}) {
      log.changes.push({ kind, value, signal: !!signal });
      if (kind === "lock") return { state: "done", before: null, after: null };
      const before = values[kind];
      values[kind] = value;
      return { state: "done", before, after: value };
    },
    close() {
      log.closes++;
    },
  };
}
const quiet = (driver) => {
  assert.deepEqual(driver.log.clicks, []);
  assert.deepEqual(driver.log.typed, []);
  assert.deepEqual(driver.log.pressed, []);
};

test("set volume to 40 changes it here, with no AI request and no input", async (t) => {
  const changer = fakeChanger();
  const driver = desk();
  const main = loadMain(t, { platform: "win32", driver, changer });
  main.command("set volume to 40");
  await untilEnded(main);
  assert.match(
    JSON.stringify(lastEnd(main)),
    /The volume is now 40%\. It was 70%\./,
  );
  assert.deepEqual(changer.log.changes, [
    { kind: "volume", value: 40, signal: true },
  ]);
  assert.equal(main.claude.requests.length, 0, "no Claude request");
  quiet(driver);
  // Journalled without its values.
  const file = path.join(main.directory, "store.json");
  const journal = JSON.parse(fs.readFileSync(file, "utf8")).collections.journal
    .records;
  // Written ahead as intended, then its outcome naming it (DM2b, S5).
  assert.equal(journal.length, 2);
  const [intended, outcome] = journal.map(({ id, createdAt, ...entry }) => {
    assert.ok(id && createdAt);
    return entry;
  });
  assert.deepEqual(intended, {
    tool: "sound.set_volume",
    tier: 1,
    outcome: "intended",
  });
  assert.deepEqual(outcome, {
    tool: "sound.set_volume",
    tier: 1,
    outcome: "done",
    undoable: true,
    intent: journal[0].id,
  });
  // Put back while nobody changed it since.
  main.command("undo that change");
  await untilEnded(main, 2);
  assert.match(JSON.stringify(lastEnd(main)), /Put back\./);
  assert.equal(changer.values.volume, 70);
});

test("night light opens its Settings page and changes nothing itself (Q7)", async (t) => {
  const changer = fakeChanger();
  const driver = desk();
  const main = loadMain(t, { platform: "win32", driver, changer });
  main.command("turn on night light");
  await untilEnded(main);
  assert.deepEqual(main.opened, ["ms-settings:nightlight"]);
  assert.match(JSON.stringify(lastEnd(main)), /Change it there\./);
  assert.deepEqual(changer.log.changes, []);
  assert.equal(main.claude.requests.length, 0);
  quiet(driver);
});

test("off Windows nothing changes, and the stop and quit end the change helper", async (t) => {
  const changer = fakeChanger();
  const linux = loadMain(t, { platform: "linux", driver: desk(), changer });
  linux.command("brightness 20");
  await untilEnded(linux);
  assert.match(
    JSON.stringify(lastEnd(linux)),
    /SkyFall changes device settings on Windows only\./,
  );
  assert.deepEqual(changer.log.changes, []);
  assert.deepEqual(linux.opened, []);

  const other = fakeChanger();
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    changer: other,
  });
  main.hooks.emergencyStop();
  assert.equal(other.log.closes, 1);
  main.appEvents.emit("will-quit");
  assert.equal(other.log.closes, 2);
});

test("deviceAnswer runs changes as the person's own, and nothing else in main changes a device", () => {
  const main = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  const start = main.indexOf("async function deviceAnswer(");
  const body = main.slice(start, main.indexOf("\n}\n", start));
  assert.match(body, /source: "owner"/);
  assert.equal([...main.matchAll(/deviceChanges\.run\(/g)].length, 1);
  assert.equal([...main.matchAll(/createChanger\(/g)].length, 1);
  assert.doesNotMatch(main, /approved:\s*true/, "nothing in main approves");
});
