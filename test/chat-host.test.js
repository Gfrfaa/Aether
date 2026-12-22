// The chat window's main side (app/chat-host.js): a fake window, a fake Claude
// and real files in a folder of their own. No Electron.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { createChat, readsFrom } = require("../app/chat-host");
const { createChats } = require("../app/chats");
const { removed } = require("../app/chat-secrets");
const { errors, ProviderError } = require("../app/intelligence/provider");
const { tr } = require("../app/i18n");

const tick = () => new Promise((done) => setImmediate(done));
const key = "ghp_" + "aB3dE5fG7h".repeat(4);
function setup(t, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chat-host-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const log = {
    asked: [],
    reviews: [],
    wakes: 0,
    waits: [],
    copied: [],
    picked: [],
    sizes: [],
  };
  const world = {
    why: "",
    busy: false,
    allow: true,
    leftOut: true,
    leftOutAfterMinimize: true,
    protects: true,
  };
  const ipcMain = new EventEmitter();
  ipcMain.handle = (name, fn) => (ipcMain[name] = fn);
  const windows = [];
  const create = (options) => {
    const win = Object.assign(new EventEmitter(), {
      options,
      bounds: options,
      visible: false,
      minimized: false,
      focused: false,
      gone: false,
      protected: false,
      sent: [],
      isDestroyed: () => win.gone,
      isVisible: () => win.visible,
      isMinimized: () => win.minimized,
      isMaximized: () => false,
      isFocused: () => win.focused,
      getBounds: () => win.bounds,
      setBounds: (bounds) => (win.bounds = bounds),
      setContentProtection: (on) => (win.protected = on),
      minimize() {
        win.minimized = true;
        win.focused = false;
      },
      restore: () => (win.minimized = false),
      show: () => (win.visible = true),
      focus() {
        win.focused = true;
        win.emit("focus");
      },
      loadFile: (file) => (win.file = file),
      close() {
        win.destroy();
      },
      destroy() {
        if (win.gone) return;
        win.gone = true;
        win.focused = false;
        win.emit("closed");
      },
    });
    win.webContents = Object.assign(new EventEmitter(), {
      mainFrame: {},
      send: (channel, name, data) =>
        win.sent.push([channel, name, structuredClone(data)]),
      setWindowOpenHandler: (fn) => (win.opens = fn),
    });
    windows.push(win);
    return win;
  };
  const chats = createChats({
    dir: () => path.join(dir, "chats"),
    protect: {
      ready: () => world.protects,
      lock: (text) => Buffer.from(text),
      open: (bytes) => bytes.toString(),
    },
  });
  const claude = {
    request(input, options) {
      const one = { input, options };
      log.asked.push(one);
      return new Promise((resolve, reject) => {
        Object.assign(one, { resolve, reject });
        options.signal.addEventListener("abort", () =>
          reject(new ProviderError(errors.cancelled, "Cancelled")),
        );
      });
    },
  };
  const area = { x: 0, y: 0, width: 1536, height: 816 };
  const display = { bounds: area, workArea: area };
  const chat = createChat({
    create,
    ipcMain,
    screen: {
      getPrimaryDisplay: () => display,
      getAllDisplays: () => [display],
    },
    release: "10.0.26100",
    chats,
    claude,
    refuses: () => world.why,
    notesOn: () => true,
    notes: (text, before) =>
      (log.notes = [text, before]) && ["I play Fortnite"],
    about: () => "I make games",
    preferences: () => "Reply in English",
    tier: () => "standard",
    pick: (tier) => log.picked.push(tier),
    review: async (words) => (log.reviews.push(words), world.allow),
    busy: () => world.busy,
    settings: () => {},
    copy: (text) => log.copied.push(text),
    room: { get: () => world.size, set: (size) => log.sizes.push(size) },
    leftOut: (win) => win.protected && world.leftOut === true && !win.minimized,
    wake: () => log.wakes++,
    tr,
    delay: async (ms) => log.waits.push(ms),
    ...extra,
  });
  const from = (win) => ({
    sender: win.webContents,
    senderFrame: win.webContents.mainFrame,
  });
  return {
    chat,
    chats,
    log,
    world,
    windows,
    dir,
    ipcMain,
    from,
    open(options) {
      const win = chat.open(options);
      if (!win.visible) {
        win.webContents.emit("did-finish-load");
        win.emit("ready-to-show");
      }
      return win;
    },
    act: (...values) => ipcMain.chat(from(windows.at(-1)), ...values),
    state: () =>
      windows
        .at(-1)
        .sent.filter(([, name]) => name === "state")
        .at(-1)[2],
    texts: () => windows.at(-1).sent.filter(([, name]) => name !== "state"),
  };
}
const says = (text, pastes = [], pasted = false) => ({ text, pastes, pasted });
// One whole turn of the conversation.
async function turn(host, draft, answer = "Fine.") {
  assert.deepEqual(await host.act("send", draft), { ok: true });
  host.log.asked.at(-1).resolve({ answer, cut: false });
  await tick();
}

test("the window is sandboxed, opens nothing and fits the screen", (t) => {
  const host = setup(t);
  const win = host.open();
  const { webPreferences, ...options } = win.options;
  assert.equal(webPreferences.sandbox, true);
  assert.equal(webPreferences.contextIsolation, true);
  assert.equal(webPreferences.nodeIntegration, false);
  assert.match(webPreferences.preload, /chat-preload\.js$/);
  assert.match(win.file, /chat\.html$/);
  assert.deepEqual(win.opens(), { action: "deny" });
  assert.deepEqual(
    [options.width, options.height, options.x, options.y],
    [900, 720, 318, 56],
  );
  assert.equal(host.chat.open(), win, "one window");
  // The size it was given is the size of next time.
  win.bounds = { x: 0, y: 0, width: 1100, height: 700 };
  win.emit("resized");
  assert.deepEqual(host.log.sizes, [{ width: 1100, height: 700 }]);
  host.world.size = { width: 5000, height: 10 };
  win.close();
  const next = host.open().options;
  assert.deepEqual([next.width, next.height], [1536, 560]);
});

test("a damaged size in the settings opens the window at its first size", (t) => {
  const host = setup(t);
  for (const size of [{ width: "wide", height: 700 }, { width: 1000 }, "x"]) {
    host.world.size = size;
    const { width, height, x, y } = host.open().options;
    assert.deepEqual([width, height, x, y], [900, 720, 318, 56]);
    host.windows.at(-1).close();
  }
});

test("only the chat's own page is answered, and only for its acts", async (t) => {
  const host = setup(t);
  const win = host.open();
  const other = { sender: win.webContents, senderFrame: {} };
  await assert.rejects(host.ipcMain.chat(other, "new"), /Unknown window/);
  for (const act of ["pc", "constructor", "open:pc", undefined])
    await assert.rejects(host.act(act), /Unknown act/);
});

test("a message shows at once, streams, and is kept with its answer", async (t) => {
  const host = setup(t);
  host.open();
  assert.deepEqual(await host.act("send", says("Why is it see-through?")), {
    ok: true,
  });
  let { chat, answering, list } = host.state();
  assert.equal(chat.messages[0].text, "Why is it see-through?");
  assert.deepEqual(answering, { here: true, text: "" });
  assert.equal(list.length, 1);
  const [asked] = host.log.asked;
  assert.equal(asked.options.role, "chat");
  assert.equal(asked.input.request, "Why is it see-through?");
  assert.equal(asked.input.about, "I make games");
  assert.deepEqual(asked.input.notes, ["I play Fortnite"]);
  asked.options.onText("Turn ");
  asked.options.onText("it off.");
  assert.deepEqual(
    host.texts().map(([, , text]) => text),
    ["Turn ", "it off."],
  );
  asked.resolve({ answer: "Turn it off.", cut: false });
  await tick();
  ({ chat, answering } = host.state());
  assert.equal(answering, null);
  assert.equal(chat.messages[1].text, "Turn it off.");
  assert.equal(host.chats.get(chat.id).messages.length, 2);
  // Its next message carries both, and the notes see what was typed before.
  await turn(host, says("And the sound?"));
  assert.deepEqual(
    host.log.asked[1].input.earlier.map(({ text }) => text),
    ["Why is it see-through?", "Turn it off."],
  );
  assert.deepEqual(host.log.notes, [
    "And the sound?",
    ["Why is it see-through?"],
  ]);
});

test("nothing is sent with another AI, disconnected, or while one answers", async (t) => {
  const host = setup(t);
  host.open();
  for (const why of ["other", "disconnected"]) {
    host.world.why = why;
    assert.equal((await host.act("send", says("Hi"))).reason, "claude");
    assert.equal(host.state().claude, why);
  }
  host.world.why = "";
  await host.act("send", says("One"));
  assert.equal((await host.act("send", says("Two"))).reason, "busy");
  assert.equal(host.log.asked.length, 1);
});

test("too long is refused and nothing is cut", async (t) => {
  const host = setup(t);
  host.open();
  const half = "a".repeat(20000);
  assert.equal(
    (await host.act("send", says(half, [half + "b"]))).reason,
    "long",
  );
  assert.equal(host.log.asked.length, 0);
  await turn(host, says(half, [half]));
  assert.equal(host.log.asked.length, 1);
  for (const nothing of [says("  "), says("", ["\n"]), null, {}, { text: 1 }])
    assert.equal((await host.act("send", nothing)).reason, "empty");
});

test("Claude reads whole messages, newest first, up to 60,000 characters", async (t) => {
  const each = (length) => ({ text: "a".repeat(length) });
  assert.equal(readsFrom([]), 0);
  assert.equal(readsFrom([each(1), each(20000), each(40000)]), 1);
  assert.equal(readsFrom([each(1), each(20000), each(39999)]), 0);
  assert.equal(readsFrom([each(1), each(30001), each(30000)]), 2);
  const host = setup(t);
  host.open();
  await turn(host, says("a".repeat(39000)), "b".repeat(20000));
  assert.equal(host.state().chat.from, 0);
  await turn(host, says("c".repeat(20000)), "d");
  // The first message is out of reach now, and the line stands under it.
  assert.equal(host.state().chat.from, 1);
  await turn(host, says("e"));
  assert.deepEqual(
    host.log.asked[2].input.earlier.map(({ text }) => text[0]),
    ["b", "c", "d"],
  );
});

test("a key is asked about first, and never kept", async (t) => {
  const host = setup(t);
  host.open();
  const draft = says("Why does it fail?", [`token = "${key}"`], true);
  const done = await host.act("send", draft);
  assert.equal(done.reason, "key");
  assert.ok(key.startsWith(done.key) && done.key.length <= 20);
  assert.equal(host.log.asked.length, 0);
  assert.equal(host.chats.count(), 0);
  // Taken out: neither Claude nor the file has it.
  await host.act("send", draft, "out");
  assert.ok(!JSON.stringify(host.log.asked[0].input).includes(key));
  host.log.asked[0].resolve({ answer: "The key " + key, cut: false });
  await tick();
  const { chat } = host.state();
  assert.equal(chat.messages[1].text, "The key " + removed);
  // An answer that lost something says so.
  assert.equal(chat.messages[1].taken, true);
  // Sent anyway: Claude has it once, and nothing here keeps it.
  await host.act("send", draft, "anyway");
  assert.ok(JSON.stringify(host.log.asked[1].input).includes(key));
  assert.ok(!JSON.stringify(host.state()).includes(key));
  assert.ok(!JSON.stringify(host.chats.get(chat.id)).includes(key));
});

test("Stop keeps what was written, and a late answer changes nothing", async (t) => {
  const host = setup(t);
  host.open();
  await host.act("send", says("Write it"));
  const [asked] = host.log.asked;
  asked.options.onText("Yes. This one");
  assert.deepEqual(await host.act("stop"), { ok: true });
  assert.equal(asked.options.signal.aborted, true);
  asked.options.onText(" more");
  asked.resolve({ answer: "All of it", cut: false });
  await tick();
  const { chat, answering } = host.state();
  assert.equal(answering, null);
  assert.deepEqual(
    chat.messages.map(({ text, stopped }) => [text, stopped]),
    [
      ["Write it", undefined],
      ["Yes. This one", true],
    ],
  );
  assert.deepEqual(await host.act("stop"), { ok: false });
});

test("Stop in the bar, Disconnect and closing the window end it as well", async (t) => {
  const host = setup(t);
  const win = host.open();
  await host.act("send", says("One"));
  // What main.js does to every instance.
  host.log.asked[0].reject(new ProviderError(errors.cancelled, "x"));
  await tick();
  assert.equal(host.state().chat.messages[1].stopped, true);
  await host.act("send", says("Two"));
  host.log.asked[1].options.onText("Half");
  win.close();
  assert.equal(host.log.asked[1].options.signal.aborted, true);
  const [{ id }] = host.chats.list();
  assert.equal(host.chats.get(id).messages.at(-1).text, "Half");
});

test("quitting writes the chat down in the same tick", async (t) => {
  const host = setup(t);
  host.open();
  await host.act("send", says("One"));
  host.log.asked[0].options.onText("Half");
  host.chat.close({ quitting: true });
  const again = createChats({
    dir: () => path.join(host.dir, "chats"),
    protect: { open: (bytes) => bytes.toString() },
  });
  assert.equal(again.get(again.list()[0].id).messages[1].text, "Half");
});

test("a failure puts the message back in the box and says why", async (t) => {
  const host = setup(t);
  host.open();
  const draft = says("Write it", ["x".repeat(5000)], true);
  await host.act("send", draft);
  host.log.asked[0].reject(new ProviderError(errors.offline, "x"));
  await tick();
  assert.deepEqual(host.texts().at(-1), ["chat", "draft", draft]);
  assert.deepEqual(host.state().trouble, {
    title: "Claude can’t be reached",
    text: "Check your network connection. Your message is still in the box.",
  });
  // Nothing was answered, so there is no chat yet, and nothing goes by itself.
  assert.deepEqual(host.state().list, []);
  assert.equal(host.log.asked.length, 1);
  await turn(host, draft);
  assert.equal(host.state().trouble, null);
  assert.equal(host.state().list.length, 1);
});

test("a failure in another chat waits there for the person", async (t) => {
  const host = setup(t);
  host.open();
  await turn(host, says("B"));
  const b = host.state().chat.id;
  await host.act("new");
  const draft = says("Only for A", ["x"], true);
  await host.act("send", draft);
  const a = host.state().chat.id;
  await host.act("open", b);
  host.log.asked[1].reject(new ProviderError(errors.offline, "x"));
  await tick();
  // Nothing of it is in B, and A is still in the list.
  assert.deepEqual(host.texts(), []);
  assert.equal(host.state().trouble, null);
  assert.ok(host.state().list.some(({ id }) => id === a));
  await turn(host, says("More for B"));
  assert.deepEqual(
    host.log.asked[2].input.earlier.map(({ text }) => text),
    ["B", "Fine."],
  );
  // Opened again, it is as if it had failed here. Once.
  await host.act("open", a);
  assert.deepEqual(host.texts(), [["chat", "draft", draft]]);
  assert.equal(host.state().trouble.title, "Claude can’t be reached");
  assert.deepEqual(host.state().chat.messages, []);
  await host.act("open", b);
  assert.equal(host.state().trouble, null);
  assert.equal(host.texts().length, 1);
});

test("an answer that breaks off keeps what was written, with the reason", async (t) => {
  const host = setup(t);
  host.open();
  await host.act("send", says("Write a script"));
  host.log.asked[0].options.onText("local x = 1\n".repeat(1500));
  host.log.asked[0].reject(new ProviderError(errors.timeout, "x"));
  await tick();
  const { chat, trouble } = host.state();
  assert.equal(chat.messages[1].text.length, 18000);
  assert.equal(chat.messages[1].broken, "Claude didn’t answer in time.");
  assert.equal(trouble, null);
  assert.deepEqual(
    host.texts().filter(([, name]) => name === "draft"),
    [],
  );
  assert.equal(host.chats.get(chat.id).messages.length, 2);
  // A reply that is refused is refused whole (CHAT-1).
  await host.act("send", says("Again"));
  host.log.asked[1].options.onText("Some words");
  host.log.asked[1].reject(new ProviderError(errors.badReply, "x"));
  await tick();
  assert.equal(host.state().chat.messages.length, 2);
  assert.match(host.state().trouble.title, /couldn’t be used/);
});

test("a chats folder that can't be read breaks nothing outside the window", async (t) => {
  let looks = 0;
  const chats = createChats({
    dir: () => path.join(os.tmpdir(), "no-such-folder", "chats"),
    protect: { ready: () => false },
    io: {
      ...fs,
      readdirSync() {
        looks++;
        throw Object.assign(Error("no"), { code: "ENOTDIR" });
      },
    },
  });
  const host = setup(t, { chats });
  host.chat.refresh();
  assert.equal(looks, 0, "a setting that changes reads no chat");
  assert.equal(host.chat.count(), 0);
  assert.equal(host.chat.clear(), false);
  host.open();
  assert.equal(host.state().unread, true);
  await turn(host, says("Hello"));
  assert.equal(host.state().chat.messages.length, 2);
  assert.equal(host.state().chat.unsaved, "protect");
});

test("a paste marks its answer and every later one that had it in view", async (t) => {
  const host = setup(t);
  host.open();
  await turn(host, says("One"));
  await turn(host, says("Two", [], true));
  await turn(host, says("Three"));
  await turn(host, says("Four"), "a".repeat(24000));
  const marks = () =>
    host.state().chat.messages.map((each) => (each.pasted ? 1 : 0));
  assert.deepEqual(marks(), [0, 0, 1, 1, 0, 1, 0, 1]);
  // Also after a restart.
  const { id } = host.state().chat;
  await host.act("new");
  await host.act("open", id);
  assert.deepEqual(marks(), [0, 0, 1, 1, 0, 1, 0, 1]);
});

test("an answer goes on in its own chat while another is open", async (t) => {
  const host = setup(t);
  host.open();
  await turn(host, says("One"));
  const first = host.state().chat.id;
  await host.act("new");
  await host.act("send", says("Two"));
  await host.act("open", first);
  assert.equal(host.state().answering.here, false);
  host.log.asked[1].options.onText("Not here");
  assert.equal(host.texts().length, 0);
  host.log.asked[1].resolve({ answer: "Done", cut: false });
  await tick();
  assert.equal(host.state().chat.id, first);
  assert.equal(host.state().chat.messages.length, 2);
  const second = host.chats.list().find(({ id }) => id !== first).id;
  assert.equal(host.chats.get(second).messages.length, 2);
});

test("deleting asks first, and not while Aether works", async (t) => {
  const host = setup(t);
  host.open();
  await turn(host, says("My door"));
  const { id } = host.state().chat;
  host.world.busy = true;
  assert.match((await host.act("delete", id)).text, /Aether is working/);
  assert.match((await host.act("effort", "fast")).text, /Aether is working/);
  assert.equal(host.log.reviews.length, 0);
  host.world.busy = false;
  host.world.allow = false;
  await host.act("delete", id);
  assert.equal(host.chats.count(), 1);
  assert.equal(host.log.reviews[0].title, "Delete this chat?");
  assert.match(host.log.reviews[0].details, /^“My door” It is removed/);
  assert.deepEqual(
    [host.log.reviews[0].yes, host.log.reviews[0].no],
    ["Delete", "Keep"],
  );
  host.world.allow = true;
  assert.deepEqual(await host.act("delete", id), { ok: true });
  assert.equal(host.chats.count(), 0);
  assert.equal(host.state().chat.messages.length, 0);
  assert.equal(await host.act("delete", "nothing"), undefined);
  await host.act("effort", "fast");
  assert.deepEqual(host.log.picked, ["fast"]);
});

test("deleting the chat that is being answered ends it, and it stays gone", async (t) => {
  const host = setup(t);
  host.open();
  await host.act("send", says("One"));
  const { id } = host.state().chat;
  await host.act("delete", id);
  assert.equal(host.log.asked[0].options.signal.aborted, true);
  host.log.asked[0].resolve({ answer: "Late", cut: false });
  await tick();
  assert.equal(host.chats.count(), 0);
  assert.deepEqual(fs.readdirSync(path.join(host.dir, "chats")), []);
});

test("Delete all names how many, and Delete everything takes them without asking again", async (t) => {
  const host = setup(t);
  host.open();
  for (const text of ["One", "Two", "Three"]) {
    await host.act("new");
    await turn(host, says(text));
  }
  await host.act("clear");
  assert.equal(host.log.reviews[0].title, "Delete all 3 chats?");
  assert.equal(host.chats.count(), 0);
  await turn(host, says("Four"));
  assert.equal(host.chat.count(), 1);
  assert.equal(host.chat.clear(), true);
  assert.equal(host.chat.count(), 0);
  assert.equal(host.log.reviews.length, 1);
});

test("a chat that can't be protected goes on, says so and can be tried again", async (t) => {
  const host = setup(t);
  host.open();
  host.world.protects = false;
  await turn(host, says("One"));
  assert.equal(host.state().chat.unsaved, "protect");
  assert.equal(host.state().list[0].unsaved, true);
  assert.equal(fs.existsSync(path.join(host.dir, "chats")), false);
  host.world.protects = true;
  await host.act("save");
  assert.equal(host.state().chat.unsaved, undefined);
  assert.equal(host.chats.list()[0].unsaved, undefined);
});

test("words from the bar and a draft from before wait for the page", (t) => {
  const host = setup(t);
  const win = host.chat.open({ text: "Plan level 8" });
  assert.deepEqual(win.sent, []);
  win.webContents.emit("did-finish-load");
  win.emit("ready-to-show");
  assert.deepEqual(host.texts(), [["chat", "words", "Plan level 8"]]);
  host.chat.open({ text: "More" });
  assert.deepEqual(host.texts().at(-1), ["chat", "words", "More"]);
  assert.equal(host.log.asked.length, 0, "nothing is sent");
  host.ipcMain.emit("chat:draft", host.from(win), says("Half a thought"));
  win.close();
  host.open();
  assert.deepEqual(host.texts(), [["chat", "draft", says("Half a thought")]]);
});

test("a warm Claude is asked for when the window comes to the front", (t) => {
  const host = setup(t);
  const win = host.open();
  assert.equal(host.log.wakes, 1);
  win.focus();
  assert.equal(host.log.wakes, 2);
});

test("the chat is in no picture: Windows is asked before and after each one", async (t) => {
  const host = setup(t);
  // No window: the picture is taken as before.
  assert.equal(await host.chat.look(async () => "picture"), "picture");
  host.chat.guard(false);
  const win = host.open();
  assert.equal(win.protected, false);
  assert.equal(await host.chat.look(async () => "picture"), "picture");
  assert.equal(win.protected, true);
  // A frame from just before could still be handed out.
  assert.ok(host.log.waits[0] > 0 && host.log.waits[0] <= 120);
  assert.equal(win.minimized, false);
  // Opened from the taskbar or by the person while a task runs.
  win.close();
  assert.equal(host.open().protected, true);
  host.chat.guard(false);
  assert.equal(host.windows.at(-1).protected, false);
});

test("without a clear yes the chat steps aside, or no picture is taken", async (t) => {
  const host = setup(t);
  const win = host.open();
  host.world.leftOut = false;
  let taken = 0;
  const picture = async () => ++taken;
  assert.equal(await host.chat.look(picture), 1);
  assert.equal(win.minimized, true);
  // It came back while the picture was taken: the picture is dropped.
  await assert.rejects(
    host.chat.look(async () => {
      win.minimized = false;
      return ++taken;
    }),
    /took none/,
  );
  // And one that can't step aside.
  win.minimize = () => {};
  await assert.rejects(host.chat.look(picture), /took none/);
  assert.equal(taken, 2);
});

test("the chat steps aside for a task's input, but not under the person's hands", (t) => {
  const host = setup(t);
  assert.equal(host.chat.aside(), false);
  const win = host.open();
  assert.equal(host.chat.aside(), false, "it has the keyboard");
  assert.equal(win.minimized, false);
  win.focused = false;
  assert.equal(host.chat.aside(), true);
  assert.equal(win.minimized, true);
  assert.equal(win.gone, false);
  assert.equal(host.chat.aside(), false);
  // One that can't be minimized is no reason to wait: the click is refused.
  win.restore();
  win.minimize = () => {};
  assert.equal(host.chat.aside(), false);
});
