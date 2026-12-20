// The device journal (DM3, PRODUCT.md DEVICE-11, 08-plan S5): one entry per
// device change in the local store's append-only "journal" collection. An
// entry says which registry tool ran, at which tier, what came of it and
// whether it can be undone. It never holds a value, a network or device
// name, a path or anything a person, a screen, a file or an AI wrote; the
// store refuses any other key.
//
// Write-ahead: intend() is written before the change leaves SkyFall, and
// finish() adds a second entry naming it. A crash in between leaves an
// "intended" entry with no outcome, which recover() marks "unknown" at the
// next start. Nothing here edits or removes an entry: the person can clear
// the journal from SkyFall's own windows, and nothing else can change it.

const toolName = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/;
const outcomes = Object.freeze([
  "intended",
  "done",
  "failed",
  "refused",
  "undone",
  "asked",
  "skipped",
  "unknown",
]);
const tiers = Object.freeze([0, 1, 2, 3]);

function createJournal(store) {
  const check = (tool, tier) => {
    if (typeof tool !== "string" || tool.length > 64 || !toolName.test(tool))
      throw TypeError("A journal entry names a registry tool");
    if (!tiers.includes(tier)) throw TypeError("A journal entry has a tier");
  };
  const add = (entry) => {
    const result = store.add("journal", entry);
    if (!result.ok) throw Error("The journal refused an entry");
    return result.id;
  };
  // Pending intents, so finish() only ever names one that was written here.
  const open = new Map();
  return Object.freeze({
    // Before a change. Throws when the entry can't be written, and then the
    // change must not be made.
    intend({ tool, tier }) {
      check(tool, tier);
      const id = add({ tool, tier, outcome: "intended" });
      open.set(id, { tool, tier });
      return id;
    },
    // After it: what came of it, as a second entry.
    finish(intent, { outcome, undoable = false }) {
      const known = open.get(intent);
      if (!known) throw Error("No such intended change");
      if (outcome === "intended" || !outcomes.includes(outcome))
        throw TypeError("Unknown outcome");
      if (typeof undoable !== "boolean")
        throw TypeError("undoable is true or false");
      open.delete(intent);
      return add({ ...known, outcome, undoable, intent });
    },
    // At start: every intended change with no outcome is marked "unknown"
    // (SkyFall stopped between the change and its outcome). Returns how many.
    recover() {
      const entries = store.list("journal");
      const ended = new Set(entries.map((e) => e.intent).filter(Boolean));
      let count = 0;
      for (const entry of entries)
        if (
          entry.outcome === "intended" &&
          !ended.has(entry.id) &&
          !open.has(entry.id)
        ) {
          add({
            tool: entry.tool,
            tier: entry.tier,
            outcome: "unknown",
            undoable: false,
            intent: entry.id,
          });
          count++;
        }
      return count;
    },
    // A copy of every entry, oldest first, for the person's own windows.
    list: () => store.list("journal"),
  });
}

module.exports = { createJournal, outcomes };
