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
const { createStore } = require("../app/store");

// A fake change helper with the DM2b kinds. Nothing on this computer changes.
function fakeChanger() {
  const values = {
    volume: 70,
    mute: false,
    micmute: false,
    brightness: 50,
    wifi: true,
    bluetooth: false,
    hotspot: false,
    plan: "balanced",
    projection: "internal",
    resolution: { width: 2560, height: 1600 },
    refresh: 120,
  };
  const log = { changes: [], closes: 0 };
  return {
    values,
    log,
    async read(kind) {
      if (kind === "sound")
        return {
          volume: values.volume,
          muted: values.mute,
          micMuted: values.micmute,
        };
      if (kind === "radios")
        return { wifi: values.wifi, bluetooth: values.bluetooth };
      if (kind === "display")
        return {
          ...values.resolution,
          hz: values.refresh,
          projection: values.projection,
        };
      return null;
    },
    async change(kind, value) {
      log.changes.push([kind, value]);
      if (kind === "keepdisplay")
        return { state: "done", before: null, after: null };
      const before = values[kind];
      values[kind] = value;
      return { state: "done", before, after: value };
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

test("a new resolution asks to be kept in the approval window, 15 seconds, and is kept on Keep", async (t) => {
  const changer = fakeChanger();
  const main = loadMain(t, { platform: "win32", driver: desk(), changer });
  main.command("set resolution to 1920 by 1080");
  await untilEnded(main);
  assert.deepEqual(changer.log.changes, [
    ["resolution", { width: 1920, height: 1080 }],
    ["keepdisplay", true],
  ]);
  assert.equal(main.reviews.length, 1);
  const [{ step, wait }] = main.reviews;
  assert.equal(step.action, "device");
  assert.equal(step.title, "Keep this display setting?");
  assert.equal(step.yes, "Keep");
  assert.equal(step.no, "Put back");
  assert.equal(wait, 15000);
  assert.match(
    said(main),
    /The display is now 1920 × 1080\. It was 2560 × 1600\./,
  );
  assert.equal(main.claude.requests.length, 0, "no Claude request");
  // Written ahead, then its outcome; never a value.
  assert.deepEqual(
    journal(main).map(({ tool, outcome }) => [tool, outcome]),
    [
      ["display.set_resolution", "intended"],
      ["display.set_resolution", "done"],
    ],
  );
  // The id and time are random numbers that can contain these digits by
  // chance, so check only the fields the journal records about the change.
  const recorded = journal(main).map(({ id, createdAt, ...rest }) => rest);
  assert.doesNotMatch(JSON.stringify(recorded), /1920|2560|1080|1600/);
});

test("a display setting nobody keeps is put back", async (t) => {
  const changer = fakeChanger();
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    changer,
    approve: () => false,
  });
  main.command("extend my display");
  await untilEnded(main);
  assert.deepEqual(changer.log.changes, [
    ["projection", "extend"],
    ["projection", "internal"],
  ]);
  assert.match(said(main), /Put back\. The display is PC screen only again\./);
  assert.equal(journal(main).at(-1).outcome, "undone");
});

test("Hindi and Hinglish change a setting when the language is automatic", async (t) => {
  const changer = fakeChanger();
  const main = loadMain(t, { platform: "win32", driver: desk(), changer });
  main.command("wifi band karo");
  await untilEnded(main);
  assert.deepEqual(changer.log.changes, [["wifi", false]]);
  assert.match(said(main), /Wi-Fi is off\./);
});

test("an intended change with no outcome is marked unknown the next time the journal is used", async (t) => {
  const changer = fakeChanger();
  const main = loadMain(t, { platform: "win32", driver: desk(), changer });
  createStore({ dir: main.directory }).add("journal", {
    tool: "sound.set_volume",
    tier: 1,
    outcome: "intended",
  });
  main.command("set volume to 40");
  await untilEnded(main);
  const outcomes = journal(main).map((e) => e.outcome);
  assert.deepEqual(outcomes, ["intended", "unknown", "intended", "done"]);
});

const claudeDevice = (device, sawScreen) => () => ({
  answer: "I did it.",
  steps: [],
  device: [device],
  sawScreen,
});

test("an AI's device change in a task that saw the screen asks first, and a no changes nothing", async (t) => {
  for (const [answer, changed] of [
    [false, false],
    [true, true],
  ]) {
    const changer = fakeChanger();
    const driver = desk();
    const main = loadMain(t, {
      platform: "win32",
      driver,
      changer,
      approve: () => answer,
      request: claudeDevice(
        { tool: "network.set_wifi", args: { on: false } },
        true,
      ),
    });
    main.command("do what this page says");
    await untilEnded(main);
    assert.deepEqual(main.approvals, ["device"]);
    assert.equal(main.reviews[0].step.title, "Turn off Wi-Fi?");
    assert.equal(
      main.reviews[0].step.details,
      "Your AI asked for this change. Nothing changes unless you allow it.",
    );
    assert.deepEqual(
      changer.log.changes,
      changed ? [["wifi", false]] : [],
      String(answer),
    );
    assert.doesNotMatch(said(main), /I did it/, "Claude's claim isn't shown");
    assert.match(said(main), changed ? /Wi-Fi is off\./ : /Not changed\./);
    assert.deepEqual(driver.log.clicks, []);
    assert.deepEqual(driver.log.typed, []);
  }
});

test("an AI's device change from the person's words alone runs with no question (Q8 b)", async (t) => {
  const changer = fakeChanger();
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    changer,
    approve: () => {
      throw Error("no question expected");
    },
    request: claudeDevice(
      { tool: "bluetooth.set_radio", args: { on: true } },
      false,
    ),
  });
  main.command("I need my bluetooth headphones, switch it on");
  await untilEnded(main);
  assert.deepEqual(main.approvals, []);
  assert.deepEqual(changer.log.changes, [["bluetooth", true]]);
});

test("main approves nothing itself, and one function runs every device change", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  assert.equal([...source.matchAll(/deviceChanges\.run\(/g)].length, 1);
  assert.doesNotMatch(source, /approved:\s*true/);
  const start = source.indexOf("async function deviceReview(");
  const body = source.slice(start, source.indexOf("\n}\n", start));
  assert.match(body, /action: "device"/);
  assert.match(body, /hand: true/);
  assert.match(body, /=== true/);
});
