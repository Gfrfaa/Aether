const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../app/store");
const { createJournal, outcomes } = require("../app/device/journal");
const { createChanges } = require("../app/device/changes");

function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-journal-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const body = ({ id, createdAt, ...rest }) => rest;

test("a change is written ahead as intended, then its outcome, never its values (S5, DEVICE-11)", (t) => {
  const store = createStore({ dir: folder(t) });
  const journal = createJournal(store);
  const intent = journal.intend({ tool: "sound.set_volume", tier: 1 });
  assert.equal(typeof intent, "string");
  assert.deepEqual(store.list("journal").map(body), [
    { tool: "sound.set_volume", tier: 1, outcome: "intended" },
  ]);
  journal.finish(intent, { outcome: "done", undoable: true });
  const [first, second] = store.list("journal");
  assert.deepEqual(body(second), {
    tool: "sound.set_volume",
    tier: 1,
    outcome: "done",
    undoable: true,
    intent: first.id,
  });
  // Only these keys exist in any entry.
  for (const entry of store.list("journal"))
    for (const key of Object.keys(body(entry)))
      assert.ok(
        ["tool", "tier", "outcome", "undoable", "intent"].includes(key),
      );
});

test("a journal that can't be written ahead changes nothing", async (t) => {
  const helper = {
    log: [],
    async read() {
      return { volume: 70, muted: false, micMuted: false };
    },
    async change(kind, value) {
      this.log.push([kind, value]);
      return { state: "done", before: 70, after: value };
    },
    close() {},
  };
  const changes = createChanges({
    helper,
    openSettings: async () => {},
    journal: {
      intend() {
        throw Error("disk full");
      },
      finish() {},
    },
  });
  const result = await changes.run(
    { tool: "sound.set_volume", args: { level: 10 } },
    { source: "owner" },
  );
  assert.equal(result.outcome, "failed");
  assert.match(result.text, /couldn’t note this change/);
  assert.deepEqual(helper.log, [], "nothing sent to Windows");
  // A finish that fails after the change still reports what Windows did.
  const later = createChanges({
    helper,
    openSettings: async () => {},
    journal: {
      intend: () => "a",
      finish() {
        throw Error("disk full");
      },
    },
  });
  const done = await later.run(
    { tool: "sound.set_volume", args: { level: 10 } },
    { source: "owner" },
  );
  assert.equal(done.outcome, "done");
});

test("an intended entry with no outcome is marked unknown at start, once (S5)", (t) => {
  const dir = folder(t);
  const store = createStore({ dir });
  const journal = createJournal(store);
  journal.intend({ tool: "display.set_brightness", tier: 1 });
  const kept = journal.intend({ tool: "sound.set_mute", tier: 1 });
  journal.finish(kept, { outcome: "done", undoable: true });
  // SkyFall crashed between the change and its outcome. Next start:
  const again = createJournal(createStore({ dir }));
  assert.equal(again.recover(), 1);
  assert.equal(again.recover(), 0, "only once");
  const entries = again.list();
  const unknown = entries.filter((e) => e.outcome === "unknown");
  assert.equal(unknown.length, 1);
  assert.equal(unknown[0].tool, "display.set_brightness");
  assert.equal(unknown[0].undoable, false);
});

test("a journal entry can't be edited or forged through any channel (S5)", (t) => {
  const store = createStore({ dir: folder(t) });
  const journal = createJournal(store);
  const intent = journal.intend({ tool: "sound.set_volume", tier: 1 });
  assert.equal(
    store.update("journal", intent, { outcome: "done" }).ok,
    false,
    "the store refuses edits to the journal",
  );
  assert.equal(Object.hasOwn(journal, "update"), false);
  assert.deepEqual(Object.keys(journal).sort(), [
    "finish",
    "intend",
    "list",
    "recover",
  ]);
  // Values and names are refused, whatever they are called.
  for (const extra of [
    { before: 70 },
    { after: 40 },
    { value: 40 },
    { level: 40 },
    { name: "Home" },
    { network: "Home" },
    { path: "C:\\x" },
    { text: "x" },
  ])
    assert.equal(
      store.add("journal", {
        tool: "sound.set_volume",
        tier: 1,
        outcome: "done",
        ...extra,
      }).ok,
      false,
      JSON.stringify(extra),
    );
  // An outcome or tool outside the lists is refused.
  assert.throws(() => journal.intend({ tool: "Sound Set", tier: 1 }));
  assert.throws(() => journal.intend({ tool: "sound.set_volume", tier: 7 }));
  assert.throws(() => journal.finish(intent, { outcome: "intended" }));
  assert.throws(() => journal.finish("not-an-id", { outcome: "done" }));
  assert.deepEqual(
    [...outcomes].sort(),
    [
      "asked",
      "done",
      "failed",
      "intended",
      "refused",
      "skipped",
      "undone",
      "unknown",
    ].sort(),
  );
});

test("the journal file holds no value, name or path after a run of changes", async (t) => {
  const dir = folder(t);
  const store = createStore({ dir });
  const values = { volume: 70 };
  const changes = createChanges({
    helper: {
      async read() {
        return { volume: values.volume, muted: false, micMuted: false };
      },
      async change(kind, value) {
        const before = values.volume;
        values.volume = value;
        return { state: "done", before, after: value };
      },
      close() {},
    },
    openSettings: async () => {},
    journal: createJournal(store),
  });
  await changes.run(
    { tool: "sound.set_volume", args: { level: 37 } },
    { source: "owner" },
  );
  await changes.undo();
  const file = fs.readFileSync(path.join(dir, "store.json"), "utf8");
  assert.doesNotMatch(file, /\b37\b|\b70\b/);
  const outcomesSeen = store.list("journal").map((e) => e.outcome);
  assert.deepEqual(outcomesSeen, ["intended", "done", "intended", "undone"]);
});
