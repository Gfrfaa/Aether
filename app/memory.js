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
//   semantic    `notes`: short preferences and facts the person chose to keep,
//               and `about`: one paragraph the person wrote about themselves.
//
// Both are written only by the person's own action: add(), update() and
// setAbout() need `origin: "owner"`, passed only by app/notes.js for the bar's
// typed words, the Settings page's own invoke and the person's answer to the
// chat's card. Nothing read from the screen,
// a file, a web page, a tool or a model reply can reach them. The store refuses secret-shaped values, unknown fields and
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
  aboutChars: 600,
  refusals: 500,
  working: 16,
  workingChars: 200,
});

const OWNER = "owner";
const workingKey = /^[a-z][a-z0-9-]{0,31}$/;

const isOwner = (options) =>
  options !== null && typeof options === "object" && options.origin === OWNER;

// "games" and "game", or "scripts" and "scripting", are one word here. A short
// word keeps its last "e", and "coding" gets it back: "code" isn't "cod".
const stem = (word) =>
  word.length < 4
    ? word
    : word
        .replace(/(?<!s)s$/, "")
        .replace(/^([^aeiou]*[aeiou][^aeiouwxy])(?:ing|ed)$/, "$1e")
        .replace(/(?<=.{3})(?:ing|(?<!e)ed)$/, "")
        .replace(/(?<=.{4})e$/, "")
        .replace(/y$/, "i")
        .replace(/(\p{L})\1$/u, "$1");
// Words nearly every request and note has. Sharing one doesn't make a note fit,
// and a note that doesn't fit must not go to Claude (MEMORY-11). Compared as
// typed: "news" isn't "new", and "mining" isn't "mine".
const common = new Set(
  (
    "a an the my me mine you your he she it its we us our they them their " +
    "this that these those there here is am are was were be been have has " +
    "had do does did don doesn didn isn aren wasn won can could will would " +
    "should may might must what which who when where why how and or but if " +
    "so not no than then to of in on at by for from with as into about up " +
    "out any some please pls tell show give get gets getting set make makes " +
    "making made want wants need needs know let help use used using just really like good best new very now called ve " +
    "ll re"
  ).split(" "),
);
// Words of a program's file name that say nothing about what it is for.
const technical = new Set(
  (
    "shipping client launcher application frame search helper windows system " +
    "settings player experience shell input start editor microsoft"
  )
    .split(" ")
    .map(stem),
);
// Each meaningful word of a text once, by its stem.
function wordsOf(text) {
  const found =
    typeof text === "string"
      ? text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []
      : [];
  return new Map(found.filter((w) => !common.has(w)).map((w) => [stem(w), w]));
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

  // At most 5 notes that fit, best first and the same every time: by the
  // words of the request, the two messages `before` it in a chat (half) and
  // the program in front. A word few notes have counts more.
  function retrieve({ app, words, before, limit } = {}) {
    if (off()) return [];
    let count = LIMITS.retrieved;
    if (Number.isSafeInteger(limit)) count = Math.min(limit, LIMITS.retrieved);
    if (count <= 0) return [];
    const want = wordsOf(words);
    const earlier = wordsOf(
      Array.isArray(before) ? before.slice(-2).join("\n") : "",
    );
    const here = typeof app === "string" ? app.toLowerCase() : "";
    const notes = store
      .list("notes")
      .filter((n) => n.private !== true)
      .map((n) => ({ n, words: wordsOf(n.note), score: 0 }));
    const uses = new Map();
    for (const { words: own } of notes)
      for (const key of own.keys()) uses.set(key, (uses.get(key) ?? 0) + 1);
    for (const each of notes) {
      if (here && each.n.app === here) each.score += 3;
      for (const [key, word] of each.words) {
        // "Fortnite" is in FortniteClient-Win64-Shipping.exe.
        const fits =
          want.has(key) ||
          (word.length >= 5 && !technical.has(key) && here.includes(word))
            ? 1
            : earlier.has(key)
              ? 0.5
              : 0;
        each.score += fits * (0.5 + 1 / uses.get(key));
      }
    }
    const scored = notes.filter(({ score }) => score > 0);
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
      if (chars + n.note.length > LIMITS.retrievedChars) continue;
      chars += n.note.length;
      out.push(Object.freeze({ note: n.note, kind: n.kind, app: n.app || "" }));
    }
    return out;
  }

  // ---- About me: one paragraph in the store ----
  const aboutMe = () => store.list("about")[0]?.about ?? "";

  // The whole paragraph, or "" to clear it. The store checks it like a note.
  function setAbout(about, options) {
    if (!isOwner(options)) return refuse;
    if (off()) return gone;
    if (about === "") return store.clear("about");
    const [old] = store.list("about");
    return old
      ? store.update("about", old.id, { about })
      : store.add("about", { about });
  }

  // ---- what the person said no to remembering: codes, never words ----
  const refusals = () => store.list("refusals");
  function addRefusal(record, options) {
    if (!isOwner(options)) return refuse;
    if (off()) return gone;
    return store.add("refusals", record);
  }

  // Exactly the stored notes, nothing from another collection.
  const exportNotes = () => store.exportJson("notes");

  function forget() {
    held.clear();
    return store.clear("notes");
  }

  return {
    working,
    add,
    update,
    remove,
    list,
    retrieve,
    aboutMe,
    setAbout,
    refusals,
    addRefusal,
    exportNotes,
    forget,
  };
}

module.exports = { createMemory, LIMITS };
