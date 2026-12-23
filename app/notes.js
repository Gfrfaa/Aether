"use strict";

const { randomBytes } = require("node:crypto");
const { takeOut } = require("./chat-secrets");
const { createMemory, LIMITS } = require("./memory");
const { bare, codeOf, pick } = require("./remember");

// My notes (M2, PRODUCT.md MEMORY-1 to MEMORY-14): a plain list of short
// preferences and facts the person writes, and one paragraph about themselves,
// About me. Claude refers to both. This is the one place in Aether that adds,
// changes or lists them, over app/memory.js.
//
// Ways in, all the person's own:
//   words()  the person's typed words (noteCommand() below), called only from
//            main.js: its `command` handler for the bar, and a message typed in
//            Ask in the chat, with nothing pasted in it;
//   call()   the Settings window's My notes page, called only from main.js's
//            `notes` invoke after settingsWindow.owns(event);
//   keep() and decline()  the person's press on the chat's card “Remember
//            this?”, called only from app/chat-host.js. suggest() picks its
//            words by a fixed rule (app/remember.js) and saves nothing.
// Heard words never get here: run() tells the person to type them. No model
// reply, tool result, screen text, file, web page, schedule or skill reaches
// words() or call(), and no registry tool names a note.
//
// Deleting one note or all of them, and exporting, go through the Stored data
// path (app/stored-data.js): delete asks in the approval window first.
//
// forRequest() and aboutMe() are the only readers a model-bound caller has: at
// most 5 notes and 600 characters, never a private one, and About me. Neither
// gives anything while notes are off.

const OWNER = Object.freeze({ origin: "owner" });
const noteActs = Object.freeze([
  "list",
  "add",
  "edit",
  "private",
  "about",
  "suggest",
  "on",
  "off",
]);
const recordId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const same = (text, values = {}) =>
  String(text).replace(/\{(\w+)\}/g, (gap, key) =>
    Object.hasOwn(values, key) ? String(values[key]) : gap,
  );

// The person's typed words. Only these whole forms; anything else is not a
// notes command and goes on as before.
function noteCommand(text) {
  if (typeof text !== "string") return null;
  const said = text.trim().replace(/\s+/g, " ");
  if (!said || said.length > 400) return null;
  let m;
  if ((m = /^remember(?:\s*[:,-])?(?:\s+(.*))?$/i.exec(said)))
    return { act: "add", note: (m[1] ?? "").trim() };
  if (/^(?:show |list )?(?:my |all my )?notes$/i.test(said)) {
    // A lone "notes" is too likely an app's name.
    if (/^notes$/i.test(said)) return null;
    return { act: "list" };
  }
  if (/^(?:turn )?(?:my )?notes off$|^turn off (?:my )?notes$/i.test(said))
    return { act: "off" };
  if (/^(?:turn )?(?:my )?notes on$|^turn on (?:my )?notes$/i.test(said))
    return { act: "on" };
  if (/^forget (?:all (?:of )?my notes|all notes|my notes)$/i.test(said))
    return { act: "clear" };
  // Always with "note": "forget it" is Stop, and "forget wifi network …"
  // is a device change.
  if ((m = /^forget (?:my )?note(?:\s+(.*))?$/i.exec(said)))
    return { act: "forget", which: (m[1] ?? "").trim() };
  return null;
}

// The words shown for a refusal from the store or memory, never the value.
const refusals = {
  disabled: "Your notes are off. Type “notes on” or turn them on in Settings.",
  "not-owner": "Nothing was saved.",
  "secret-shaped":
    "That looks like a password, key or token, so it wasn’t saved. Notes are kept in plain text on this PC.",
  "too-long": "A note is up to 200 characters. Nothing was saved.",
  format: "A note is one line. Nothing was saved.",
  control: "A note is one line of plain text. Nothing was saved.",
  full: "You have 200 notes. Remove one first. Nothing was saved.",
  "not-found": "That note is already gone.",
  "write-failed": "Couldn’t save to this PC. Nothing changed.",
  empty: "Type what to remember after “remember”.",
  same: "That’s already in your notes.",
};
function clean(text) {
  return typeof text === "string" ? text.trim().replace(/[ \t]+/g, " ") : "";
}

function createNotes({
  store,
  // The person's switch, read each time: true while notes are off.
  isOff = () => false,
  // Saves the switch (main.js change("notesOff", …)).
  setOff = () => {},
  // And the one for the chat's card, on when unset.
  mayAsk = () => true,
  setAsk = () => {},
  // The Stored data path (app/stored-data.js call()): delete asks first.
  storedData = null,
  note: show = () => {},
  tr = same,
} = {}) {
  if (!store) throw new Error("notes need the store");
  const off = () => isOff() === true;
  const memory = createMemory({ store, disabled: off });
  // The store says "invalid:note:secret-shaped"; the last part is the why.
  const why = (reason) =>
    String(reason ?? "")
      .split(":")
      .pop();
  const say = (reason) => tr(refusals[why(reason)] ?? refusals["not-owner"]);
  const rows = () =>
    memory
      .list()
      .slice()
      .sort(
        (a, b) =>
          a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      );
  const view = (n) => ({
    id: n.id,
    note: n.note,
    private: n.private === true,
    // Kept by a yes in the chat, not written on the page or in the bar.
    yes: n.kind === "fact",
    at: n.createdAt,
  });

  function add(text, kind = "preference") {
    const words = clean(text);
    // “Remember this” points at something Aether can't save.
    if (!words || /^(?:this|that|it)[.!]*$/i.test(words))
      return { ok: false, reason: "empty", text: say("empty") };
    if (off()) return { ok: false, reason: "disabled", text: say("disabled") };
    if (takeOut(words).found)
      return { ok: false, reason: "secret-shaped", text: say("secret-shaped") };
    if (rows().some((n) => n.note.toLowerCase() === words.toLowerCase()))
      return { ok: false, reason: "same", text: say("same") };
    const done = memory.add({ note: words, kind }, OWNER);
    if (!done.ok)
      return { ok: false, reason: why(done.reason), text: say(done.reason) };
    // Exactly what was saved, back to the person.
    return {
      ok: true,
      id: done.id,
      text: tr("Saved to your notes: “{note}”", { note: words }),
    };
  }

  // ---- “Remember this?” in the chat (MEMORY-15, MEMORY-16) ----
  const full = () => memory.refusals().length >= LIMITS.refusals;
  const suggests = () => !off() && mayAsk() === true && !full();
  const refused = (words) =>
    memory.refusals().some(({ salt, code }) => codeOf(words, salt) === code);
  // The person's own words of one typed message that may be offered, or "".
  function suggest(message) {
    if (!suggests()) return "";
    const words = pick(message);
    if (!words || refused(words)) return "";
    const known = [...rows().map((n) => n.note), memory.aboutMe()];
    return known.some((text) => bare(text).includes(bare(words))) ? "" : words;
  }
  // Yes or Save: exactly these words. A fact, so the page can say so.
  const keep = (text) =>
    typeof text !== "string"
      ? { ok: false, text: say("secret-shaped") }
      : add(text, "fact");
  // No: only a code of the words is kept, so they aren't offered again.
  function decline(words) {
    if (refused(words)) return { ok: true };
    const salt = randomBytes(16).toString("hex");
    const done = memory.addRefusal({ salt, code: codeOf(words, salt) }, OWNER);
    return done.ok ? done : { ok: false, text: say(done.reason) };
  }

  function edit(id, text) {
    const words = clean(text);
    if (!words) return { ok: false, reason: "empty", text: say("format") };
    if (off()) return { ok: false, reason: "disabled", text: say("disabled") };
    const done = takeOut(words).found
      ? { ok: false, reason: "secret-shaped" }
      : memory.update(id, { note: words }, OWNER);
    if (!done.ok)
      return { ok: false, reason: why(done.reason), text: say(done.reason) };
    return { ok: true, text: tr("Changed to: “{note}”", { note: words }) };
  }

  function mark(id, value) {
    if (typeof value !== "boolean") return { ok: false, reason: "type" };
    if (off()) return { ok: false, reason: "disabled", text: say("disabled") };
    const done = memory.update(id, { private: value }, OWNER);
    if (!done.ok)
      return { ok: false, reason: why(done.reason), text: say(done.reason) };
    return {
      ok: true,
      text: tr(
        value
          ? "Private: Claude never sees this note."
          : "Claude can see this note.",
      ),
    };
  }

  // About me, whole: a line break becomes a space, and empty clears it.
  function setAbout(text) {
    const about = text.trim().replace(/\s+/g, " ");
    // It goes along with every request, so the chat's stricter look at keys
    // comes first (D62).
    const done = takeOut(about).found
      ? { ok: false, reason: "secret-shaped" }
      : memory.setAbout(about, OWNER);
    if (done.ok) return { ok: true, text: tr("Saved.") };
    const reason = why(done.reason);
    return {
      ok: false,
      reason,
      text:
        reason === "too-long"
          ? tr("About me is up to 600 characters. Nothing was saved.")
          : say(reason),
    };
  }

  function turn(on) {
    setOff(!on);
    // Working memory goes when notes go off (MEMORY-6, MEMORY-9).
    if (!on) memory.working.clear();
    return {
      ok: true,
      text: tr(
        on
          ? "Notes are on. Claude gets About me and up to 5 notes that fit."
          : "Notes are off. Claude gets no notes and no About me, and nothing is saved.",
      ),
    };
  }

  function listText() {
    const all = rows();
    const lines = [];
    if (off()) lines.push(tr("Your notes are off: Claude sees none of them."));
    if (!all.length)
      lines.push(
        tr(
          "No notes yet. Type “remember” and a preference, like “remember I use metric units”.",
        ),
      );
    all.forEach((n, i) =>
      lines.push(
        `${i + 1}. ${n.note}${n.private === true ? " " + tr("(private)") : ""}`,
      ),
    );
    if (all.length && !off())
      lines.push(
        tr(
          "Claude sees up to 5 of your notes with each request. Private ones never.",
        ),
      );
    return lines.join("\n");
  }

  // "forget 2" or "forget metric units": one note, by its number in the
  // list or by its words. Anything unclear deletes nothing.
  function find(which) {
    const all = rows();
    if (!which) return { reason: "which" };
    if (/^\d{1,3}$/.test(which)) {
      const n = all[Number(which) - 1];
      return n ? { n } : { reason: "none" };
    }
    const want = which.toLowerCase();
    const exact = all.filter((n) => n.note.toLowerCase() === want);
    if (exact.length === 1) return { n: exact[0] };
    const part = all.filter((n) => n.note.toLowerCase().includes(want));
    if (part.length === 1) return { n: part[0] };
    return { reason: part.length ? "many" : "none" };
  }
  const findWords = {
    which:
      "Which note? Type “forget note” and its number from “show my notes”.",
    none: "No note matches that. Type “show my notes” to see them.",
    many: "More than one note matches. Type “forget note” and its number from “show my notes”.",
  };

  async function remove(id) {
    if (!storedData) return { ok: false, text: say("write-failed") };
    return storedData.call("delete", "notes", id);
  }
  async function clearAll() {
    if (!storedData) return { ok: false, text: say("write-failed") };
    return storedData.call("clear", "notes");
  }

  // The person's typed words, from the bar (main.js's `command` handler) or from
  // Ask in the chat, which shows the answer itself (`note`).
  async function words(said, note = show) {
    switch (said?.act) {
      case "add":
        return note(add(said.note).text);
      case "list":
        return note(listText());
      case "on":
        return note(turn(true).text);
      case "off":
        return note(turn(false).text);
      case "clear":
        return note((await clearAll())?.text ?? say("write-failed"));
      case "forget": {
        const found = find(said.which);
        if (!found.n) return note(tr(findWords[found.reason]));
        // The approval question names the note. The chat keeps only the answer.
        const done = await remove(found.n.id);
        return note(
          done?.ok === true
            ? tr("Forgot that note.")
            : (done?.text ?? say("write-failed")),
        );
      }
    }
  }

  // The Settings window's My notes page. Its answers carry the person's own
  // notes and Aether's words, never anything else from the store.
  async function call(act, id, value) {
    if (!noteActs.includes(act)) return { ok: false, reason: "act" };
    if (act === "list")
      return {
        ok: true,
        on: !off(),
        rows: rows().map(view),
        about: memory.aboutMe(),
        suggest: mayAsk() === true,
        refused: memory.refusals().length,
        max: LIMITS.notes,
        chars: LIMITS.noteChars,
      };
    if (act === "on" || act === "off") return turn(act === "on");
    if (act === "suggest") {
      if (id !== undefined) return { ok: false, reason: "id" };
      if (typeof value !== "boolean") return { ok: false, reason: "type" };
      setAsk(value);
      return { ok: true };
    }
    if (act === "add" || act === "about") {
      if (id !== undefined) return { ok: false, reason: "id" };
      if (typeof value !== "string") return { ok: false, reason: "type" };
      return strip(act === "add" ? add(value) : setAbout(value));
    }
    if (typeof id !== "string" || !recordId.test(id))
      return { ok: false, reason: "id" };
    if (act === "edit") {
      if (typeof value !== "string") return { ok: false, reason: "type" };
      return strip(edit(id, value));
    }
    return strip(mark(id, value));
  }
  const strip = (result) => ({
    ok: result?.ok === true,
    ...(result?.reason ? { reason: result.reason } : {}),
    ...(typeof result?.text === "string" ? { text: result.text } : {}),
  });

  // What goes with a Claude request: plain strings, bounded and in the same
  // order every time (MEMORY-8). Never a private note, none while off. `before`
  // is what the person typed earlier in the same chat.
  function forRequest(text, app, before) {
    return memory
      .retrieve({ words: text, app: app || undefined, before })
      .map((n) => n.note);
  }
  // And what goes with every one of them (MEMORY-11): "" while off.
  const aboutMe = () => (off() ? "" : memory.aboutMe());

  return {
    words,
    call,
    forRequest,
    aboutMe,
    suggest,
    suggests,
    keep,
    decline,
    memory,
  };
}

module.exports = { createNotes, noteCommand, noteActs, refusals };
