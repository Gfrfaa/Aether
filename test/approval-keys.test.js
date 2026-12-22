// The keys that allow a question (app/controls/review.js, ASK-9 and ASK-14):
// the real window code with a fake Electron. No window and no key.
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createRequire } = require("node:module");
const { compileFunction } = require("node:vm");
const { EventEmitter } = require("node:events");

function load() {
  const world = { now: 1000, keys: new Map(), panels: [] };
  const ipcMain = new EventEmitter();
  class BrowserWindow extends EventEmitter {
    constructor() {
      super();
      this.webContents = Object.assign(new EventEmitter(), {
        mainFrame: {},
        send() {},
        setWindowOpenHandler() {},
      });
      world.panels.push(this);
    }
    isDestroyed = () => this.gone === true;
    destroy = () => (this.gone = true);
    getBounds = () => ({ x: 0, y: 0, width: 352, height: 200 });
    setBounds() {}
    setContentProtection() {}
    showInactive() {}
    loadFile = async () => {};
  }
  const display = { workArea: { x: 0, y: 0, width: 1000, height: 800 } };
  const mocks = {
    electron: {
      BrowserWindow,
      ipcMain,
      globalShortcut: {
        register: (value, fn) => (world.keys.set(value, fn), true),
        unregister: (value) => world.keys.delete(value),
      },
      screen: { getPrimaryDisplay: () => display },
      nativeImage: {},
    },
    "../visibility": { everywhere() {}, onTop() {} },
  };
  const filename = require.resolve("../app/controls/review");
  const real = createRequire(filename);
  const module = { exports: {} };
  compileFunction(
    readFileSync(filename, "utf8"),
    ["require", "module", "__dirname", "performance"],
    { filename },
  )((name) => mocks[name] ?? real(name), module, "", { now: () => world.now });
  // A question that is on screen and has been read to its end.
  world.ask = (options) => {
    const answer = module.exports.approve(
      {
        step: { action: "device", title: "Turn it off?", yes: "Allow" },
        hand: true,
        signal: new AbortController().signal,
      },
      (text) => text,
      options,
    );
    const { webContents } = world.panels.at(-1);
    const event = { sender: webContents, senderFrame: webContents.mainFrame };
    ipcMain.emit("opensky:painted", event, 200);
    ipcMain.emit("opensky:read", event);
    return { answer, no: () => ipcMain.emit("opensky:review", event, false) };
  };
  world.press = () => world.keys.get("CommandOrControl+Shift+Enter")?.();
  return world;
}
const open = (answer) =>
  Promise.race([answer, new Promise((done) => setImmediate(done, "open"))]);

test("the approval keys wait 0.4 seconds, like a click", async () => {
  const world = load();
  const { answer } = world.ask({});
  world.now += 399;
  world.press();
  assert.equal(await open(answer), "open");
  world.now += 1;
  world.press();
  assert.equal(await answer, true);
});

test("they do nothing while the chat has the keyboard", async () => {
  const world = load();
  let chat = true;
  let told = 0;
  const { answer, no } = world.ask({
    deaf: () => chat,
    onShortcut: () => told++,
  });
  world.now += 1000;
  world.press();
  assert.equal(await open(answer), "open");
  assert.equal(told, 0);
  chat = false;
  world.press();
  assert.equal(await answer, true);
  assert.equal(told, 1);
  no();
});
