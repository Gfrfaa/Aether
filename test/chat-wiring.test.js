// The chat in main.js (D61): the bar's button, every Claude in one list, Esc,
// pictures and the Stored data page. Fake Electron, fake Claude, no desktop.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const {
  loadMain,
  desk,
  fakeClient,
  on,
  lastEnd,
  until,
  untilEnded,
} = require("./fixtures/main-harness");

function windows() {
  const made = [];
  class BrowserWindow extends EventEmitter {
    constructor(options) {
      super();
      Object.assign(this, { options, visible: false, focused: false });
      Object.assign(this, { minimized: false, gone: false, kept: false });
      this.sent = [];
      this.webContents = Object.assign(new EventEmitter(), {
        mainFrame: {},
        send: (...args) => this.sent.push(args),
        setWindowOpenHandler() {},
      });
      made.push(this);
    }
    static getAllWindows() {
      return made.filter((win) => !win.gone);
    }
    isDestroyed() {
      return this.gone;
    }
    // Electron says no for a minimized window on Windows.
    isVisible() {
      return this.visible && !this.minimized;
    }
    isMinimized() {
      return this.minimized;
    }
    isMaximized() {
      return false;
    }
    isFocused() {
      return this.focused;
    }
    getBounds() {
      return { x: 100, y: 100, width: 900, height: 600 };
    }
    getNativeWindowHandle() {
      return this;
    }
    setBounds() {}
    setContentProtection(on) {
      this.leftOut = on;
    }
    loadFile() {}
    minimize() {
      this.minimized = true;
    }
    show() {
      this.visible = true;
    }
    focus() {
      this.focused = true;
      this.emit("focus");
    }
    destroy() {
      if (this.gone) return;
      this.gone = true;
      this.focused = false;
      this.emit("closed");
    }
    close() {
      this.destroy();
    }
  }
  return { made, BrowserWindow };
}
function start(t, { config = {}, driver = {}, ...options } = {}) {
  const { made, BrowserWindow } = windows();
  const main = loadMain(t, {
    platform: "win32",
    driver: desk({ leftOut: (win) => win.leftOut === true, ...driver }),
    electron: {
      BrowserWindow,
      clipboard: { writeText: async () => {} },
      safeStorage: {
        isEncryptionAvailable: () => true,
        encryptString: (text) => Buffer.from(text),
        decryptString: (bytes) => bytes.toString(),
      },
    },
    ...options,
  });
  main.inside.setConfig({ provider: "claude", ...config });
  const open = (text = "") => {
    main.send("chat:open", text);
    const win = made.at(-1);
    if (win && !win.visible) {
      win.webContents.emit("did-finish-load");
      win.emit("ready-to-show");
    }
    return win;
  };
  const act = (...args) => {
    const { webContents } = made.at(-1);
    return main.invokeAs(
      { sender: webContents, senderFrame: webContents.mainFrame },
      "chat",
      ...args,
    );
  };
  const told = () => main.claude.chat.told.map(([name]) => name);
  return { main, made, open, act, told, chat: main.claude.chat };
}
const says = (text) => ({ text, pastes: [], pasted: false });

test("the bar's button opens the chat and hands over its words, unsent", (t) => {
  const { main, made, open, chat } = start(t);
  const win = open("Plan level 8");
  assert.equal(made.length, 1);
  assert.deepEqual(win.sent.at(-1), ["chat", "words", "Plan level 8"]);
  assert.equal(chat.asked, undefined);
  assert.equal(main.claude.requests.length, 0);
  // Only the bar can, and only with words.
  main.ipcMain.emit("chat:open", { sender: {}, senderFrame: {} }, "x");
  main.send("chat:open", { text: "x" });
  assert.deepEqual(win.sent.at(-1), ["chat", "words", "Plan level 8"]);
  // Its Claude can never be given a picture and has five minutes.
  assert.deepEqual(chat.options, { spareRole: "chat", timeoutMs: 300000 });
});

test("text that is too long for the bar offers the chat and stays", (t) => {
  const { main } = start(t);
  const long = "a".repeat(4001);
  main.command(long);
  assert.deepEqual(
    on(main.sent, "ui").find(([name]) => name === "draft"),
    ["draft", long],
  );
  const { kind, notice } = lastEnd(main);
  assert.equal(kind, "notice");
  assert.equal(notice.title, "Too long for the bar");
  assert.deepEqual(notice.right, { label: "Open chat", act: "chat" });
  assert.equal(main.claude.requests.length, 0);
});

test("a message is asked of the chat's own Claude and is no task", async (t) => {
  const { main, open, act, chat } = start(t, {
    config: { brainTier: "fast", preferences: "Keep it short" },
  });
  open();
  assert.deepEqual(await act("send", says("Hello")), { ok: true });
  assert.equal(chat.asked.input.request, "Hello");
  assert.match(chat.asked.input.preferences, /Keep it short$/);
  assert.equal(chat.asked.options.role, "chat");
  assert.equal(chat.asked.options.tier, "fast");
  assert.equal(main.claude.requests.length, 0);
  assert.equal(main.tasks.current ?? null, null);
  // It never counts as the person's words for a task (ASK-13).
  assert.equal(main.inside.words().request, "");
});

test("Disconnect, Connect, Stop, the emergency stop and quit reach every Claude", async (t) => {
  const { main, open, act, told, chat } = start(t);
  open();
  chat.told.length = 0;
  await main.invoke("disconnectClaude");
  assert.deepEqual(told(), ["disconnect", "cancel"]);
  assert.equal((await act("send", says("Hello"))).reason, "claude");
  assert.equal(chat.asked, undefined);
  chat.told.length = 0;
  await main.invoke("connectClaude");
  assert.deepEqual(told(), ["connect"]);
  chat.told.length = 0;
  main.send("stop");
  assert.deepEqual(told(), ["cancel"]);
  chat.told.length = 0;
  main.hooks.emergencyStop();
  assert.ok(told().includes("cancel"));
  chat.told.length = 0;
  main.appEvents.emit("before-quit");
  main.appEvents.emit("will-quit");
  assert.ok(told().includes("close"));
});

test("the switch in Settings and another AI end it too", async (t) => {
  const { main, open, act, told, chat } = start(t);
  open();
  chat.told.length = 0;
  main.inside.change("claudeDisconnected", true);
  assert.deepEqual(told(), ["disconnect", "cancel"]);
  main.inside.change("claudeDisconnected", false);
  assert.equal(told().at(-1), "connect");
  main.inside.setConfig({ provider: "chatgpt" });
  assert.equal((await act("send", says("Hello"))).reason, "claude");
  assert.equal(chat.asked, undefined);
});

test("a task that ends or fails leaves the chat's answer alone", async (t) => {
  const { main, open, act, told, chat } = start(t);
  open();
  await act("send", says("Hello"));
  chat.told.length = 0;
  main.inside.stop("Paused · Something.");
  assert.deepEqual(told(), []);
  assert.equal(chat.asked.options.signal.aborted, false);
});

test("the chat's spare follows the bar's rules", (t) => {
  const { main, open, told, chat } = start(t, { config: { warmMinutes: 0 } });
  open();
  assert.ok(!told().includes("warm"));
  main.inside.setConfig({ warmMinutes: 5 });
  chat.told.length = 0;
  open();
  assert.deepEqual(told(), ["warm"]);
  main.inside.setConfig({ claudeDisconnected: true });
  chat.told.length = 0;
  open();
  assert.deepEqual(told(), []);
});

test("Esc with the chat in front stops only its answer", async (t) => {
  const { main, open, act, chat } = start(t, { escape: true });
  const win = open();
  await act("send", says("Hello"));
  main.inside.watchEscape();
  const press = main.shortcuts.held.get("Escape");
  const cancels = main.claude.cancels;
  press();
  assert.equal(chat.asked.options.signal.aborted, true);
  assert.equal(main.claude.cancels, cancels, "the bar's request goes on");
  assert.equal(main.bar.visible, true, "nothing is hidden");
  // With another window in front it is the person's Stop, as before.
  win.focused = false;
  press();
  assert.ok(main.claude.cancels > cancels);
});

test("the chat counts as Aether's own window", (t) => {
  const { main, open } = start(t);
  assert.equal(main.inside.ownFocused(), false);
  const win = open();
  assert.equal(main.inside.ownFocused(), true);
  win.focused = false;
  assert.equal(main.inside.ownFocused(), false);
});

test("a task's picture has no chat in it, or isn't taken", async (t) => {
  const { main, open } = start(t);
  const win = open();
  assert.notEqual(win.leftOut, true);
  assert.ok(await main.inside.media("frame"));
  assert.equal(win.leftOut, true);
  // It ends with the work.
  main.inside.stateChanged();
  await until(() => win.leftOut === false);
  win.setContentProtection = () => {};
  win.minimize = () => {};
  await assert.rejects(main.inside.media("frame"), /took none/);
});

test("effort chosen in the chat is the bar's, and only one of the three", async (t) => {
  const { main, open, act } = start(t);
  open();
  await act("effort", "strongest");
  assert.equal(main.inside.settings().brainTier, "strongest");
  await assert.rejects(act("effort", "opus"));
});

test("Stored data counts the chats, deletes them with everything and exports none", async (t) => {
  const files = [];
  const { main, open, act, chat } = start(t, {
    save: async ({ defaultPath }) => (
      files.push(defaultPath),
      { canceled: true }
    ),
  });
  open();
  await act("send", says("Hello"));
  chat.asked.resolve({ answer: "Hi", cut: false });
  await until(() => main.inside.chat.count() === 1);
  const page = { sender: {}, senderFrame: {} };
  main.inside.settingsWindow.owns = () => true;
  const store = (...args) => main.invokeAs(page, "store", ...args);
  const summary = await store("summary");
  assert.equal(summary.chats, 1);
  assert.equal(summary.total, 1);
  assert.ok(!summary.collections.some(({ name }) => name === "chats"));
  const done = await store("clear", "all");
  assert.match(
    main.reviews[0].step.details,
    /notes, About me, skills and chats/,
  );
  assert.equal(done.text, "Deleted 1.");
  assert.equal(main.inside.chat.count(), 0);
});

test("a task's click reaches the app behind the open chat, which steps aside", async (t) => {
  const driver = desk();
  const { main, open } = start(t, {
    driver,
    // The fake that clicks stands where ChatGPT does.
    config: { provider: "chatgpt", reviewMode: "never" },
    client: fakeClient((client) =>
      client.act([{ action: "click", x: 500, y: 500 }]),
    ),
  });
  const win = open("Half a thought");
  win.focused = false;
  main.command("press the button");
  await untilEnded(main, 1);
  assert.equal(driver.log.clicks.length, 1);
  assert.equal(win.minimized, true);
  assert.equal(win.gone, false, "what is in its box stays");
});

test("a chats folder that can't be read leaves the settings working", async (t) => {
  const { main, open } = start(t);
  fs.writeFileSync(path.join(main.directory, "chats"), "a file");
  main.inside.change("warmMinutes", 3);
  await main.invoke("disconnectClaude");
  await main.invoke("connectClaude");
  main.inside.settingsWindow.owns = () => true;
  const page = { sender: {}, senderFrame: {} };
  const store = (...args) => main.invokeAs(page, "store", ...args);
  assert.equal((await store("summary")).chats, 0);
  const done = await store("clear", "all");
  assert.equal(done.ok, false);
  assert.match(done.text, /Couldn’t delete every chat/);
  open();
  main.inside.change("warmMinutes", 4);
  const file = path.join(main.directory, "preferences.json");
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).warmMinutes, 4);
});
