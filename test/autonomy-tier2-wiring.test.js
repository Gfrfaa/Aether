// Autonomous mode and the Tier 2 path in main.js (Q29 owner choice,
// PRODUCT.md AUTO-10): main.js as the app runs it, with a fake Tier 2
// helper. Closing Notepad goes without the question while the mode is on;
// restart and every other Tier 2 operation still ask.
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

function fakeTier2(apps = [{ token: "a1", name: "Notepad" }], answer) {
  const log = { reads: [], changes: [] };
  return {
    log,
    async read(kind) {
      log.reads.push(kind);
      if (kind === "self") return { elevated: false };
      if (kind === "apps") return { apps };
      if (kind === "bin") return { items: 3, bytes: 2000 };
      if (kind === "temp")
        return {
          plan: "p1",
          items: 2,
          bytes: 10,
          folder: "C:\\Users\\Sam\\AppData\\Local\\Temp",
        };
      return null;
    },
    async change(kind, value) {
      log.changes.push([kind, value]);
      return answer ?? { state: "done", done: 1, skipped: 0 };
    },
    close() {},
  };
}
const said = (main) => JSON.stringify(lastEnd(main));
const journal = (main) =>
  JSON.parse(fs.readFileSync(path.join(main.directory, "store.json"), "utf8"))
    .collections.journal.records;
async function autonomous(main) {
  main.command("autonomous 30m");
  await untilEnded(main);
  assert.equal(main.inside.autonomy.active(), true);
}
const ends = (main) =>
  main.sent.filter(([c, name]) => c === "ui" && name === "end").length;
async function typed(main, words) {
  const before = ends(main);
  main.command(words);
  await untilEnded(main, before + 1);
}

test("autonomous mode closes Notepad without the question, and records its name only", async (t) => {
  const tier2 = fakeTier2();
  const main = loadMain(t, { platform: "win32", driver: desk(), tier2 });
  await autonomous(main);
  await typed(main, "close notepad");
  assert.deepEqual(main.approvals, []);
  assert.deepEqual(tier2.log.changes, [["closeapp", ["a1"]]]);
  assert.match(said(main), /Asked Notepad to close\./);
  // The run's record holds the app's name; the device journal never does.
  const run = main.inside.autonomy.journal();
  assert.deepEqual(
    run.map(({ tool, tier, outcome, app }) => [tool, tier, outcome, app]),
    [
      ["apps.close", "2", "allowed", "Notepad"],
      ["apps.close", "2", "done", undefined],
    ],
  );
  assert.doesNotMatch(JSON.stringify(run), /\\\\|C:|\.exe/);
  assert.deepEqual(
    journal(main).map(({ tool, tier, outcome }) => [tool, tier, outcome]),
    [
      ["apps.close", 2, "intended"],
      ["apps.close", 2, "done"],
    ],
  );
  assert.doesNotMatch(JSON.stringify(journal(main)), /Notepad/);
  assert.equal(main.claude.requests.length, 0);
});

test("restart during autonomous mode still asks, and a no restarts nothing", async (t) => {
  const tier2 = fakeTier2();
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    tier2,
    approve: () => false,
  });
  await autonomous(main);
  await typed(main, "restart my computer");
  assert.deepEqual(main.approvals, ["device"]);
  assert.equal(
    main.reviews[0].step.title,
    "Restart your computer in 1 minute?",
  );
  assert.deepEqual(tier2.log.changes, []);
  assert.match(said(main), /Not changed\./);
  assert.equal(main.inside.autonomy.active(), true);
});

test("every other Tier 2 operation still asks in autonomous mode", async (t) => {
  const tier2 = fakeTier2();
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    tier2,
    approve: () => false,
  });
  await autonomous(main);
  const words = [
    ["shut down my computer", "Shut down your computer in 1 minute?"],
    ["sign out", "Sign out now?"],
    ["put my computer to sleep", "Put your computer to sleep?"],
    ["empty the recycle bin", "Empty the Recycle Bin?"],
    ["clean temp files", "Clean temporary files?"],
    ["forget wifi network Home", "Forget the saved Wi-Fi network “Home”?"],
    ["end notepad", "End Notepad?"],
  ];
  for (const [said, title] of words) {
    await typed(main, said);
    assert.equal(main.reviews.at(-1).step.title, title, said);
  }
  assert.equal(main.approvals.length, words.length);
  assert.deepEqual(tier2.log.changes, []);
});

test("with autonomous mode off, closing Notepad asks as before", async (t) => {
  const tier2 = fakeTier2();
  const main = loadMain(t, { platform: "win32", driver: desk(), tier2 });
  await autonomous(main);
  await typed(main, "autonomous off");
  await typed(main, "close notepad");
  assert.deepEqual(main.approvals, ["device"]);
  assert.equal(main.reviews[0].step.title, "Close Notepad?");
});

test("an excluded app, a security program or two windows still ask", async (t) => {
  for (const [apps, config] of [
    [[{ token: "a1", name: "Notepad" }], { excludedApps: ["notepad.exe"] }],
    [[{ token: "a1", name: "Malwarebytes" }], {}],
    [
      [
        { token: "a1", name: "Notepad" },
        { token: "a2", name: "Notepad" },
      ],
      {},
    ],
  ]) {
    const tier2 = fakeTier2(apps);
    const main = loadMain(t, {
      platform: "win32",
      driver: desk(),
      tier2,
      approve: () => false,
    });
    main.inside.setConfig(config);
    await autonomous(main);
    await typed(main, "close " + apps[0].name);
    assert.deepEqual(main.approvals, ["device"], apps[0].name);
    assert.deepEqual(tier2.log.changes, []);
  }
});

test("a close Windows didn't make ends autonomous mode and says so", async (t) => {
  const tier2 = fakeTier2(undefined, { state: "failed", done: 0, skipped: 0 });
  const main = loadMain(t, { platform: "win32", driver: desk(), tier2 });
  await autonomous(main);
  await typed(main, "close notepad");
  assert.deepEqual(main.approvals, []);
  assert.equal(main.inside.autonomy.active(), false);
  // The next close asks again.
  await typed(main, "close notepad");
  assert.deepEqual(main.approvals, ["device"]);
});
