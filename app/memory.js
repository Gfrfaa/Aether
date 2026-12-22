"use strict";

const { secretValue } = require("./store");

// Memory (Phase 5, PRODUCT.md MEMORY-4 to MEMORY-9). Pure over the store: it
// opens no file, window, process or connection of its own.
//
// Four kinds sit over the one store:
//   working     the current task's context: bounded, in memory only, never
//               written, forgotten on stop and whenever memory is off;
//   episodic    task history (the store's `tasks`, written by app/checkpoint.js);
//   procedural  saved procedures and kept plans (the store's `procedures`);
//   semantic    `notes`: short preferences and facts the person chose to keep.
//
// A note is written only by the person's own action: add() and update() need
// `origin: "owner"`, passed in one place by the Settings page's own invoke.
// Nothing read from the screen, a file, a web page, a tool or a model reply
// can reach them. The store refuses secret-shaped values, unknown fields and
// names like a password, token, path or window title (STORE-1, STORE-2).
//
// `disabled()` is the person's switch. While it is true nothing is retrieved,
// nothing is written and working memory is emptied; the person can still list,
// export and delete what was kept (MEMORY-2). `private` notes are shown only
// to the person: retrieve(), the only way a model-bound caller reads notes,
// never returns one.

const LIMITS = Object.freeze({
  notes: 200,
  noteChars: 200,
  retrieved: 5,
  retrievedChars: 600,
  queryWords: 40,
  working: 16,
  workingChars: 200,
});

const OWNER = "owner";
const workingKey = /^[a-z][a-z0-9-]{0,31}$/;

const isOwner = (options) =>
  options !== null && typeof options === "object" && options.origin === OWNER;

// Words nearly every request and note has. Sharing one doesn't make a note fit,
// and a note that doesn't fit must not go to Claude (MEMORY-11).
const common = new Set(
  (
    "a an the my me mine you your he she it its we us our they them their " +
    "this that these those there here is am are was were be been have has " +
    "had do does did don can could will would should may might must what " +
    "which who when where why how and or but if so not no to of in on at by " +
    "for from with as into about up out please pls tell give get make want " +
    "need know let just really very now called ve ll re"
  ).split(" "),
);
function wordsOf(text, max = Infinity) {
  if (typeof text !== "string") return [];
  const found = text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || [];
  return [...new Set(found)].filter((w) => !common.has(w)).slice(0, max);
}

function createMemory({ store, disabled = () => false } = {}) {
  if (!store) throw new Error("memory needs the store");
  const off = () => disabled() === true;

  // ---- working: memory only ----
  const held = new Map();
  const working = {
    set(key, value) {
      if (off()) {
        held.clear();
        return { ok: false, reason: "disabled" };
      }
      if (typeof key !== "string" || !workingKey.test(key))
        return { ok: false, reason: "key" };
      if (typeof value !== "string" || !value.length)
        return { ok: false, reason: "type" };
      if (value.length > LIMITS.workingChars)
        return { ok: false, reason: "too-long" };
      if (secretValue.test(value) || /[\u0000-\u001f\u007f-\u009f]/.test(value))
        return { ok: false, reason: "secret-shaped" };
      if (!held.has(key) && held.size >= LIMITS.working)
        return { ok: false, reason: "full" };
      held.set(key, value);
      return { ok: true };
    },
    get(key) {
      if (off()) {
        held.clear();
        return undefined;
      }
      return held.get(key);
    },
    snapshot() {
      if (off()) held.clear();
      return Object.fromEntries(held);
    },
    clear() {
      held.clear();
    },
  };

  // ---- semantic: notes in the store ----
  const gone = { ok: false, reason: "disabled" };
  const refuse = { ok: false, reason: "not-owner" };

  function add(record, options) {
    if (!isOwner(options)) return refuse;
    if (off()) return gone;
    return store.add("notes", record);
  }

  function update(id, changes, options) {
    if (!isOwner(options)) return refuse;
    if (off()) return gone;
    return store.update("notes", id, changes);
  }

  // Deleting always works, so the person can clear what memory kept even with
  // memory off.
  const remove = (id) => store.remove("notes", id);

  // What the person sees and exports: every note, private ones too.
  const list = () => store.list("notes");

  function retrieve({ app, words, limit } = {}) {
    if (off()) return [];
    let count = LIMITS.retrieved;
    if (Number.isSafeInteger(limit)) count = Math.min(limit, LIMITS.retrieved);
    if (count <= 0) return [];
    const want = new Set(wordsOf(words, LIMITS.queryWords));
    const here = typeof app === "string" ? app.toLowerCase() : "";
    const scored = [];
    for (const n of store.list("notes")) {
      if (n.private === true) continue;
      let score = 0;
      if (here && n.app === here) score += 3;
      for (const w of wordsOf(n.note)) if (want.has(w)) score += 1;
      if (score > 0) scored.push({ n, score });
    }
    scored.sort(
      (a, b) =>
        b.score - a.score ||
        b.n.createdAt - a.n.createdAt ||
        (a.n.id < b.n.id ? -1 : a.n.id > b.n.id ? 1 : 0),
    );
    const out = [];
    let chars = 0;
    for (const { n } of scored) {
      if (out.length >= count) break;
      if (chars + n.note.length > LIMITS.retrievedChars) break;
      chars += n.note.length;
      out.push(Object.freeze({ note: n.note, kind: n.kind, app: n.app || "" }));
    }
    return out;
  }

  // Exactly the stored notes, nothing from another collection.
  const exportNotes = () => store.exportJson("notes");

  function forget() {
    held.clear();
    return store.clear("notes");
  }

  return { working, add, update, remove, list, retrieve, exportNotes, forget };
}

module.exports = { createMemory, LIMITS, wordsOf };
