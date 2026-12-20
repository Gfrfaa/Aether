// Phase 7D in main.js: the real command handler, task sheet message,
// scheduler and store, with fake Electron, a fake device helper and a fake
// Claude. Nothing real runs, and no timer of the real scheduler is waited on.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  loadMain,
  on,
  lastEnd,
  until,
  desk,
} = require("./fixtures/main-harness");

const sheets = (main) =>
  on(main.sent, "ui")
    .filter(([name]) => name === "tasks")
    .map(([, data]) => data);
const lastSheet = (main) => sheets(main).at(-1);
function device() {
  const log = { reads: [] };
  return {
    log,
    read: async (kind) => {
      log.reads.push(kind);
      return kind === "battery"
        ? { present: true, percent: 81, power: "plugged" }
        : null;
    },
    close() {},
  };
}

test("typed schedule words are shown back and stored only on the person's Schedule", async (t) => {
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    device: device(),
  });
  main.command("schedule battery check daily at 9:00");
  const sheet = lastSheet(main);
  assert.equal(sheet.open, true);
  assert.match(sheet.proposal.objective, /^Battery check · Every day at /);
  assert.match(sheet.proposal.reason, /only reads/);
  assert.equal(main.claude.requests.length, 0, "no model is asked");
  const store = main.inside.stored();
  assert.deepEqual(store.list("schedules"), []);
  // Another window, a wrong id or a made-up act stores nothing.
  const other = { sender: {}, senderFrame: {} };
  main.ipcMain.emit("task", other, "schedule", sheet.proposal.id);
  main.send("task", "schedule", "not-it");
  main.send("task", "approve", sheet.proposal.id);
  assert.deepEqual(store.list("schedules"), []);
  main.send("task", "schedule", sheet.proposal.id);
  const [record] = store.list("schedules");
  assert.equal(record.procedure, "device.battery");
  assert.equal(record.repeat, "daily");
  assert.match(record.approval, /^[0-9a-f]{64}$/);
  const row = lastSheet(main).schedules[0];
  assert.equal(row.id, record.id);
  assert.match(row.reason, /^Next: /);
  assert.equal(lastSheet(main).proposal, null);
});

test("Cancel forgets what was shown; nothing is stored", (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  main.command("schedule disk check every friday at 18:00");
  const { id } = lastSheet(main).proposal;
  main.send("task", "decline", id);
  assert.equal(lastSheet(main).proposal, null);
  main.send("task", "schedule", id);
  assert.deepEqual(main.inside.stored().list("schedules"), []);
  assert.match(JSON.stringify(lastEnd(main)), /wasn’t approved in time/);
});

test("words that aren't typed never make a schedule, and no model is asked", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  await main.inside.run("schedule battery check daily at 9:00");
  assert.match(JSON.stringify(lastEnd(main)), /type it in the bar/);
  assert.equal(main.claude.requests.length, 0);
  assert.equal(main.inside.schedules().proposal(), null);
});

test("a model's reply that reads like a schedule request makes none", async (t) => {
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    request: async () => ({
      answer: "schedule workflow wipe daily at 9:00",
      steps: [{ action: "schedule", text: "daily" }],
      sawScreen: false,
    }),
  });
  main.command("what should I do every morning?");
  await until(() => main.claude.requests.length > 0);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(main.inside.schedules().proposal(), null);
  assert.deepEqual(main.inside.stored().list("schedules"), []);
});

test("a schedule's words that can't be read get a local note, not a model", (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  main.command("schedule battery check daily at 25:00");
  assert.match(JSON.stringify(lastEnd(main)), /couldn’t read that schedule/);
  main.command("schedule workflow missing daily at 9:00");
  assert.match(JSON.stringify(lastEnd(main)), /no saved workflow/);
  assert.equal(main.claude.requests.length, 0);
});

test("Run now on a device check answers through the background queue; pause, resume and delete work", async (t) => {
  const helper = device();
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    device: helper,
  });
  main.command("schedule battery check daily at 9:00");
  main.send("task", "schedule", lastSheet(main).proposal.id);
  const store = main.inside.stored();
  const [{ id }] = store.list("schedules");
  main.send("task", "sched-run", id);
  await until(() => store.get("schedules", id).lastOutcome === "done");
  assert.deepEqual(helper.log.reads, ["battery"]);
  await until(() => /81%/.test(lastSheet(main).schedules[0].reason));
  assert.equal("answer" in store.get("schedules", id), false);
  assert.doesNotMatch(
    fs.readFileSync(path.join(main.hooks.configPath, "../store.json"), "utf8"),
    /81%|Battery is at/,
  );
  main.send("task", "sched-pause", id);
  assert.equal(store.get("schedules", id).enabled, false);
  assert.match(lastSheet(main).schedules[0].reason, /^Paused/);
  main.send("task", "sched-resume", id);
  assert.equal(store.get("schedules", id).enabled, true);
  main.send("task", "sched-delete", id);
  assert.deepEqual(store.list("schedules"), []);
});

test("the emergency stop ends a scheduled check under way, as failed, and it isn't retried", async (t) => {
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    // A read that ends only when its task's signal is aborted.
    device: {
      read: (kind, { signal } = {}) =>
        new Promise((_, reject) =>
          signal?.addEventListener("abort", () => reject(Error("stopped"))),
        ),
      close() {},
    },
  });
  main.command("schedule battery check daily at 9:00");
  main.send("task", "schedule", lastSheet(main).proposal.id);
  const store = main.inside.stored();
  const [{ id }] = store.list("schedules");
  main.send("task", "sched-run", id);
  await new Promise((resolve) => setTimeout(resolve, 20));
  main.hooks.emergencyStop();
  await until(() => store.get("schedules", id).lastOutcome === "failed");
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(store.get("schedules", id).lastOutcome, "failed");
});

test("one store object serves checkpoints and schedules", (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  assert.equal(main.inside.stored(), main.inside.stored());
  const source = fs.readFileSync(
    path.join(__dirname, "../app/main.js"),
    "utf8",
  );
  assert.equal((source.match(/createStore\(/g) || []).length, 1);
});
