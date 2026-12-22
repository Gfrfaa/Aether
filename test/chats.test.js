// The files of the kept chats (CHAT-4), in a folder of their own. The Windows
// protection is a fake that turns the bytes round.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createChats, most } = require("../app/chats");
const { removed } = require("../app/chat-secrets");

const turn = (bytes) => Buffer.from(bytes).map((byte) => byte ^ 0x5a);
const working = () => ({
  ready: () => true,
  lock: (text) => turn(Buffer.from(text)),
  open: (bytes) => turn(bytes).toString(),
});
function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aether-chats-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, "chats");
}
let clock = 1000;
const said = (text, more) => ({ from: "person", text, at: ++clock, ...more });
const wrote = (text, more) => ({ from: "claude", text, at: ++clock, ...more });
function kept(chats, ...messages) {
  const chat = chats.create();
  chat.messages.push(...messages);
  return { chat, done: chats.save(chat) };
}
const key = "ghp_" + "aB3dE5fG7h".repeat(4);

test("a chat comes back whole after a restart, newest first", (t) => {
  const dir = folder(t);
  const chats = createChats({ dir: () => dir, protect: working() });
  const first = kept(
    chats,
    said("My door is see-through", { pastes: ["local a = 1"], pasted: true }),
    wrote("Turn collisions off.", {
      pasted: true,
      web: true,
      sources: ["example.com"],
      searched: "door",
      cut: true,
    }),
  ).chat;
  const second = kept(
    chats,
    said("Hello"),
    wrote("Hi", { stopped: true }),
    wrote("Half", { broken: "Claude can’t be reached.", taken: true }),
  ).chat;
  const again = createChats({ dir: () => dir, protect: working() });
  assert.deepEqual(
    again.list().map(({ id, title }) => [id, title]),
    [
      [second.id, "Hello"],
      [first.id, "My door is see-through"],
    ],
  );
  // The "pasted" and "web" marks come back too.
  assert.deepEqual(again.get(first.id).messages, first.messages);
  assert.deepEqual(again.get(second.id).messages, second.messages);
  // Nothing in the folder can be read as text.
  for (const name of fs.readdirSync(dir))
    assert.doesNotMatch(
      fs.readFileSync(path.join(dir, name), "utf8"),
      /door|Hello|local/,
    );
});

test("a key is in no saved message, answer or title", (t) => {
  const dir = folder(t);
  const chats = createChats({ dir: () => dir, protect: working() });
  const { chat } = kept(
    chats,
    said("Use " + key, { pastes: [`x = "${key}"`] }),
    wrote("Your key " + key + " works"),
  );
  const back = createChats({ dir: () => dir, protect: working() }).get(chat.id);
  assert.ok(!JSON.stringify(back).includes(key));
  assert.equal(back.title, "Use " + removed);
  assert.equal(back.messages[1].text, `Your key ${removed} works`);
});

test("without protection or room on the disk the chat goes on and says so", (t) => {
  const dir = folder(t);
  const protect = working();
  const chats = createChats({ dir: () => dir, protect });
  protect.ready = () => false;
  const { chat, done } = kept(chats, said("Hello"));
  assert.deepEqual(done, { ok: false, reason: "protect" });
  assert.equal(fs.existsSync(dir), false);
  assert.equal(chats.get(chat.id).messages[0].text, "Hello");
  assert.equal(chats.list()[0].unsaved, true);
  protect.ready = () => true;
  protect.lock = () => {
    throw Error("no");
  };
  assert.equal(chats.save(chat).reason, "protect");
  Object.assign(protect, working());
  const full = createChats({
    dir: () => dir,
    protect,
    io: {
      ...fs,
      writeFileSync() {
        throw Object.assign(Error("full"), { code: "ENOSPC" });
      },
    },
  });
  assert.equal(full.save(chat).reason, "write");
  assert.deepEqual(fs.readdirSync(dir), [], "nothing half written is left");
  // Trying again keeps it.
  assert.deepEqual(chats.save(chat), { ok: true });
  assert.equal(chats.list()[0].unsaved, undefined);
});

test("a failed write leaves the chat that was there", (t) => {
  const dir = folder(t);
  const io = { ...fs };
  const chats = createChats({ dir: () => dir, protect: working(), io });
  const { chat } = kept(chats, said("One"));
  io.renameSync = () => {
    throw Error("in use");
  };
  chat.messages.push(wrote("Two"));
  assert.equal(chats.save(chat).reason, "write");
  assert.equal(chats.get(chat.id).messages.length, 2);
  const again = createChats({ dir: () => dir, protect: working() });
  assert.equal(again.get(chat.id).messages.length, 1);
});

test("a damaged file stays, says so and can be deleted", (t) => {
  const dir = folder(t);
  const chats = createChats({ dir: () => dir, protect: working() });
  const { chat } = kept(chats, said("One"));
  const good = kept(chats, said("Two")).chat;
  const file = path.join(dir, chat.id + ".chat");
  fs.writeFileSync(file, "aether-chat 1\nnothing\n");
  const again = createChats({ dir: () => dir, protect: working() });
  assert.equal(again.list().find(({ id }) => id === chat.id).broken, true);
  assert.equal(again.get(chat.id), null);
  assert.equal(again.get(good.id).messages.length, 1);
  assert.equal(fs.existsSync(file), true);
  assert.equal(again.remove(chat.id), true);
  assert.equal(fs.existsSync(file), false);
});

test("the full list refuses a new chat and drops nothing", (t) => {
  const dir = folder(t);
  const chats = createChats({ dir: () => dir, protect: working() });
  const { chat } = kept(chats, said("First"));
  for (let i = 1; i < most.chats; i++) kept(chats, said("Chat " + i));
  assert.equal(chats.count(), 300);
  assert.equal(kept(chats, said("One more")).done.reason, "full");
  assert.equal(chats.count(), 300);
  // A chat that is there already still grows.
  chat.messages.push(wrote("More"));
  assert.deepEqual(chats.save(chat), { ok: true });
});

test("deleting takes the copies too, and only Aether's own files", (t) => {
  const dir = folder(t);
  const chats = createChats({ dir: () => dir, protect: working() });
  const one = kept(chats, said("One")).chat;
  const two = kept(chats, said("Two")).chat;
  for (const end of [".abc.tmp", ".corrupt-1"])
    fs.writeFileSync(path.join(dir, one.id + ".chat" + end), "x");
  fs.writeFileSync(path.join(dir, "notes.txt"), "mine");
  assert.equal(chats.remove(one.id), true);
  assert.deepEqual(
    fs.readdirSync(dir).sort(),
    [two.id + ".chat", "notes.txt"].sort(),
  );
  for (const id of ["../x", "", undefined, two.id + "/.."])
    assert.equal(chats.remove(id), false);
  assert.equal(chats.count(), 1);
  assert.equal(chats.clear(), true);
  assert.deepEqual(fs.readdirSync(dir), ["notes.txt"]);
  assert.equal(chats.count(), 0);
});

test("a file Windows won't let go of stays in the list", (t) => {
  const dir = folder(t);
  const io = { ...fs };
  const chats = createChats({ dir: () => dir, protect: working(), io });
  const { chat } = kept(chats, said("One"));
  io.rmSync = () => {
    throw Error("in use");
  };
  assert.equal(chats.remove(chat.id), false);
  assert.equal(chats.count(), 1);
});

test("a folder that can't be read stops nothing and is tried again", (t) => {
  const dir = folder(t);
  const before = kept(
    createChats({ dir: () => dir, protect: working() }),
    said("Before"),
  ).chat;
  const io = { ...fs };
  io.readdirSync = () => {
    throw Object.assign(Error("no"), { code: "EACCES" });
  };
  const chats = createChats({ dir: () => dir, protect: working(), io });
  assert.equal(chats.unread(), true);
  assert.deepEqual([chats.list(), chats.count()], [[], 0]);
  assert.equal(chats.clear(), false);
  assert.equal(chats.remove(before.id), false);
  const { chat } = kept(chats, said("Now"));
  assert.equal(chats.count(), 1);
  io.readdirSync = fs.readdirSync;
  assert.equal(chats.unread(), false);
  assert.deepEqual(
    chats.list().map(({ id }) => id),
    [chat.id, before.id],
  );
  assert.equal(chats.clear(), true);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("a message is looked through once, not at every save", (t) => {
  const dir = folder(t);
  const chats = createChats({ dir: () => dir, protect: working() });
  let reads = 0;
  const watched = {
    ...said(""),
    get text() {
      reads++;
      return "Hello";
    },
  };
  const { chat } = kept(chats, watched);
  const first = reads;
  // size() reads it too; the look for keys doesn't.
  chats.save(chat);
  const second = reads - first;
  assert.ok(second < first, `${second} of ${first}`);
});
