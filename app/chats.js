// The kept chats (CHAT-4): one file each in the chats folder, protected with
// Windows (safeStorage), so a copied file is useless elsewhere. Main process
// only. It opens no window and sends nothing.
//
// A file is three lines: what it is, then the title and time, then the
// messages. The list reads only the second line. A chat that can't be kept
// stays here in memory and says so. Nothing is ever dropped to make room, and a
// file that can't be read stays until the person deletes it.
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { writeAtomic } = require("./atomic-file");
const { withoutKeys } = require("./chat-secrets");

const most = Object.freeze({ chats: 300, bytes: 1024 * 1024, title: 60 });
const first = "aether-chat 1";
const uuid = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const chatId = new RegExp(`^${uuid}$`);
// The file, and what a broken write could leave beside it.
const ours = new RegExp(`^(${uuid})\\.chat(\\..*)?$`);

const text = (value) => typeof value === "string";
// One saved message. "pasted", "web" and "screen" say what an answer or a
// message rests on. `sources` (a site's address, or its name) and `searched` (the
// words, "" when no search came back) are an answer of a web search. "pc" is what came of
// a task ("unused" when none began), and "needs" an answer that said it needs
// the PC. "local" is what Claude never gets: it was done on this PC only.
// "meeting" is the notes of one: in its chat Claude can't ask for a search (MEET-8).
function message(value) {
  if (!value || !["person", "claude"].includes(value.from)) return null;
  const { from, text: words, pastes = [], at, searched, sources = [] } = value;
  const { broken } = value;
  if (!text(words) || !Number.isFinite(at)) return null;
  if (!Array.isArray(pastes) || !pastes.every(text)) return null;
  if (!Array.isArray(sources) || !sources.every(text)) return null;
  const marks = [
    "pasted",
    "web",
    "screen",
    "pc",
    "unused",
    "needs",
    "local",
    "stopped",
    "cut",
    "taken",
    "meeting",
  ];
  return {
    from,
    text: words,
    at,
    ...(pastes.length ? { pastes } : {}),
    ...Object.fromEntries(
      marks.filter((name) => value[name] === true).map((name) => [name, true]),
    ),
    ...(sources.length ? { sources } : {}),
    ...(text(searched) ? { searched } : {}),
    ...(text(broken) ? { broken } : {}),
  };
}
// The same message without anything that looks like a key. Each is looked
// through once, however often its chat is saved.
const cleaned = new WeakMap();
function clean(each) {
  if (!cleaned.has(each)) {
    const done = {
      ...each,
      text: withoutKeys(each.text),
      ...(each.pastes ? { pastes: each.pastes.map(withoutKeys) } : {}),
      ...(each.searched ? { searched: withoutKeys(each.searched) } : {}),
      ...(each.sources
        ? { sources: each.sources.filter((one) => withoutKeys(one) === one) }
        : {}),
    };
    cleaned.set(each, done).set(done, done);
  }
  return cleaned.get(each);
}
const size = (messages) => Buffer.byteLength(JSON.stringify(messages));
// The first words the person typed, in one line. The messages are clean.
function titleOf([said]) {
  const words = (said?.text || said?.pastes?.[0] || "")
    .replace(/\s+/g, " ")
    .trim();
  if (words.length <= most.title) return words;
  return words.slice(0, most.title).replace(/\s+\S*$/, "") + "…";
}

// dir(): the folder, asked when it is needed. protect: { ready(),
// lock(text) => Buffer, open(buffer) => text }.
function createChats({ dir, protect, io = fs } = {}) {
  // Every chat by id: { title, at, broken, chat }. `chat` holds one that
  // couldn't be saved.
  const rows = new Map();
  // Whether the folder has been read. One that can't be is tried again at the
  // next look, and until then only the chats of this run are here.
  let read = false;
  const file = (id) => path.join(dir(), id + ".chat");
  const lock = (value) =>
    protect.lock(JSON.stringify(value)).toString("base64");
  const open = (line) => JSON.parse(protect.open(Buffer.from(line, "base64")));
  const names = () => {
    try {
      return io.readdirSync(dir()).filter((name) => ours.test(name));
    } catch (error) {
      if (error.code === "ENOENT") return [];
      throw error;
    }
  };

  // The start of a file, up to the end of its second line.
  function head(id) {
    const handle = io.openSync(file(id), "r");
    try {
      const bytes = Buffer.alloc(4096);
      const size = io.readSync(handle, bytes, 0, bytes.length, 0);
      const [kind, line] = bytes.toString("latin1", 0, size).split("\n");
      const { title, at } = open(line);
      if (kind !== first || !text(title) || !Number.isFinite(at)) throw Error();
      return { title, at };
    } finally {
      io.closeSync(handle);
    }
  }
  function load() {
    if (read) return rows;
    let found;
    try {
      found = names();
    } catch {
      return rows;
    }
    read = true;
    for (const name of found) {
      const [, id, rest] = ours.exec(name);
      // Only a write that never finished: the chat itself is in its own file.
      if (rest) {
        try {
          io.rmSync(path.join(dir(), name), { force: true });
        } catch {}
        continue;
      }
      if (rows.has(id)) continue;
      try {
        rows.set(id, head(id));
      } catch {
        rows.set(id, { title: "", at: 0, broken: true });
      }
    }
    return rows;
  }

  const list = () =>
    [...load()]
      .map(([id, { title, at, broken, chat }]) => ({
        id,
        title,
        at,
        ...(broken ? { broken } : {}),
        ...(chat ? { unsaved: true } : {}),
      }))
      .sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1));

  // { id, title, messages, unsaved } or null for one that is gone or broken.
  function get(id) {
    const row = load().get(id);
    if (!row || row.broken) return null;
    if (row.chat) return structuredClone(row.chat);
    try {
      const [, , body] = io.readFileSync(file(id), "latin1").split("\n");
      const messages = open(body).messages.map(message);
      if (messages.includes(null)) throw Error();
      return { id, title: row.title, messages };
    } catch {
      row.broken = true;
      return null;
    }
  }

  // Keeps the chat. { ok } or why not: "full", "big", "protect" or "write".
  // Whatever the answer, the chat goes on in memory.
  function save({ id, messages }) {
    const known = load().get(id);
    if (!known && rows.size >= most.chats) return { ok: false, reason: "full" };
    const kept = messages.map(clean);
    const chat = { id, title: titleOf(kept), messages: kept };
    const row = { title: chat.title, at: messages.at(-1).at };
    const failed = (reason) => {
      rows.set(id, { ...row, chat: { ...chat, unsaved: reason } });
      return { ok: false, reason };
    };
    if (size(messages) > most.bytes) return failed("big");
    let lines;
    try {
      if (!protect.ready()) return failed("protect");
      lines = [first, lock(row), lock({ messages: chat.messages }), ""];
    } catch {
      return failed("protect");
    }
    try {
      io.mkdirSync(dir(), { recursive: true, mode: 0o700 });
      writeAtomic(file(id), lines.join("\n"), { io });
    } catch {
      return failed("write");
    }
    rows.set(id, row);
    return { ok: true };
  }

  // Deletes the files of one chat, or of all, with every copy beside them.
  function remove(id) {
    load();
    if (!read) return false;
    let ok = true;
    for (const name of names()) {
      if (id !== undefined && ours.exec(name)[1] !== id) continue;
      try {
        io.rmSync(path.join(dir(), name), { force: true });
      } catch {
        ok = false;
      }
    }
    const left = new Set(names().map((name) => ours.exec(name)[1]));
    for (const key of [...rows.keys()])
      if ((id === undefined || key === id) && !left.has(key)) rows.delete(key);
    return ok;
  }

  return {
    list,
    get,
    save,
    remove: (id) => chatId.test(id) && remove(id),
    clear: () => remove(),
    count: () => load().size,
    // Whether the chats of before can't be read now.
    unread: () => (load(), !read),
    create: () => ({ id: randomUUID(), title: "", messages: [] }),
  };
}

module.exports = { clean, createChats, most, size };
