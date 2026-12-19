// main.js with Claude as the chosen AI: the real command handler, the real
// ClaudeClient, and a fake Claude Code provider. No desktop, no process.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { setImmediate: tick } = require("node:timers/promises");
const { compileFunction } = require("node:vm");
const { createRequire } = require("node:module");
const { errors, ProviderError } = require("../app/intelligence/provider");

function loadMain(
  t,
  { status = { state: "ready" }, request, driver = {}, platform } = {},
) {
  // main.js reads process.platform when it loads and while it acts, so a
  // platform is injected for the whole test, then put back.
  if (platform && platform !== process.platform) {
    const real = Object.getOwnPropertyDescriptor(process, "platform");
    Object.defineProperty(process, "platform", { value: platform });
    t.after(() => Object.defineProperty(process, "platform", real));
  }
  const ipcMain = new EventEmitter();
  const handlers = new Map();
  ipcMain.handle = (name, fn) => handlers.set(name, fn);
  const claude = {
    requests: [],
    cancels: 0,
    logins: 0,
    disconnected: false,
  };
  class FakeClaudeCode {
    constructor() {
      Object.assign(this, { id: "claude-code", name: "Claude" });
      this.imageVerified = false;
      claude.instance = this;
    }
    async status() {
      return this.disconnected
        ? { state: "disconnected", message: "x" }
        : status;
    }
    async request(input, options) {
      claude.requests.push({ input, options });
      if (request) return request(input, options);
      return { answer: "Claude answered.", steps: [], sawScreen: false };
    }
    cancel() {
      claude.cancels++;
    }
    close() {}
    async login() {
      claude.logins++;
      return { ok: true, code: 0 };
    }
    cancelLogin() {}
    disconnect() {
      this.disconnected = claude.disconnected = true;
    }
    connect() {
      this.disconnected = claude.disconnected = false;
    }
  }
  const writes = [];
  function stub(name, exports) {
    const id = require.resolve(name);
    const original = require.cache[id];
    require.cache[id] = { loaded: true, exports };
    t.after(() => {
      if (original) require.cache[id] = original;
      else delete require.cache[id];
    });
  }
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "claude-wiring-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  stub("electron", {
    ipcMain,
    app: {
      commandLine: { appendSwitch() {} },
      relaunch() {},
      exit() {},
      requestSingleInstanceLock: () => false,
      quit() {},
      on() {},
      getPath: () => directory,
      getVersion: () => "0.0.0",
      isPackaged: false,
    },
    globalShortcut: { isRegistered: () => true, unregister() {} },
    // A Mac asks whether SkyFall may control apps before any pointer step.
    systemPreferences: { isTrustedAccessibilityClient: () => true },
    // Windows maps SkyFall's points to screen pixels before the pointer
    // moves (main.js toScreen); without these the step fails on win32.
    screen: {
      getCursorScreenPoint: () => ({ x: 0, y: 0 }),
      dipToScreenPoint: (point) => ({ ...point }),
      screenToDipPoint: (point) => ({ ...point }),
      getPrimaryDisplay: () => ({
        bounds: { x: 0, y: 0, width: 1000, height: 800 },
        workArea: { x: 0, y: 0, width: 1000, height: 800 },
        scaleFactor: 1,
      }),
    },
  });
  stub("../app/updates", {
    Updates: class {
      installs() {
        return false;
      }
    },
  });
  stub("../app/native", driver);
  stub("../app/linux", { linux: () => driver });
  stub("../app/controls/platform", { platformAccess: () => ({ close() {} }) });
  stub("../app/providers", {
    ...require("../app/providers"),
    takeProviderEnvironment: () => ({}),
    // Claude is the chosen AI, and it has no key.
    availableKey: () => "claude",
  });
  stub("../app/atomic-file", {
    ...require("../app/atomic-file"),
    writeAtomic: (file, data) => writes.push(JSON.parse(data)),
  });
  stub("../app/intelligence/claude-code", {
    ...require("../app/intelligence/claude-code"),
    ClaudeCode: FakeClaudeCode,
  });
  const filename = require.resolve("../app/main");
  const mainFrame = {};
  const sent = [];
  const testBar = {
    isDestroyed: () => false,
    isFocused: () => false,
    isVisible: () => true,
    getBounds: () => ({ x: 0, y: 0, width: 240, height: 42 }),
    hide() {},
    show() {},
    showInactive() {},
    webContents: { mainFrame, send: (...args) => sent.push(args) },
  };
  // The bar is never parked: nothing here takes a picture.
  const hooks = {
    visibility: { park: () => false, restore() {}, review() {} },
  };
  const boot = compileFunction(
    fs.readFileSync(filename, "utf8") +
      "\nbar = testBar; visibility = hooks.visibility;" +
      " hooks.emergencyStop = emergencyStop;",
    [
      "require",
      "module",
      "exports",
      "__filename",
      "__dirname",
      "testBar",
      "hooks",
    ],
    { filename },
  );
  const module = { exports: {} };
  boot(
    createRequire(filename),
    module,
    module.exports,
    filename,
    path.dirname(filename),
    testBar,
    hooks,
  );
  const [command] = ipcMain.listeners("command");
  const fromBar = { sender: testBar.webContents, senderFrame: mainFrame };
  const stranger = { sender: {}, senderFrame: {} };
  t.after(() => ipcMain.emit("stop", fromBar));
  return {
    claude,
    writes,
    sent,
    hooks,
    directory,
    command: (input) => command(fromBar, input),
    invoke: (name, event = fromBar, ...args) =>
      handlers.get(name)(event, ...args),
    handlers,
  };
}

const ended = (sent) =>
  sent.filter(([channel, kind]) => channel === "ui" && kind === "end");

test("a request that isn't a local command goes to Claude when Claude is chosen", async (t) => {
  const main = loadMain(t);
  await main.command("Describe what is on my screen");
  assert.equal(main.claude.requests.length, 1);
  assert.equal(
    main.claude.requests[0].input.objective,
    "Describe what is on my screen",
  );
  // Text only until the image path is verified: nothing captured or sent.
  assert.equal(main.claude.requests[0].input.screenshot, undefined);
  const [[, , last]] = ended(main.sent).slice(-1);
  assert.equal(last.text, "Claude answered.");
});

test("Claude being unavailable is said in plain words", async (t) => {
  const main = loadMain(t, {
    request: () => {
      throw new ProviderError(errors.notInstalled, "Not installed");
    },
  });
  await main.command("Write a poem about the sea");
  assert.equal(main.claude.requests.length, 1);
  const [[, , last]] = ended(main.sent).slice(-1);
  assert.equal(last.kind, "notice");
  assert.match(last.notice.text, /Claude Code isn’t installed/);
});

test("saved workflows never touch Claude, even when it isn't there (missing provider, offline)", async (t) => {
  for (const request of [
    () => {
      throw new ProviderError(errors.notInstalled, "x");
    },
    () => {
      throw new ProviderError(errors.offline, "x");
    },
  ]) {
    const main = loadMain(t, { request, status: { state: "notInstalled" } });
    await main.command('save workflow demo ["scroll down"]');
    await main.command("Please list workflows");
    assert.equal(main.claude.requests.length, 0);
    // Both ran here and finished as local results.
    assert.deepEqual(
      ended(main.sent).map(([, , end]) => end.kind),
      ["done", "done"],
    );
    assert.equal(ended(main.sent)[0][2].text, "Saved demo");
  }
});

test("“stop” typed in the bar stops locally without a model call", async (t) => {
  const pending = Promise.withResolvers();
  const main = loadMain(t, { request: () => pending.promise });
  const asked = main.command("Find the settings page");
  await tick();
  assert.equal(main.claude.requests.length, 1);
  const before = main.claude.cancels;
  main.command("stop");
  assert.ok(main.claude.cancels > before, "Claude's request was cancelled");
  assert.equal(main.claude.requests[0].options.signal.aborted, true);
  pending.resolve({
    answer: "",
    steps: [{ action: "press", text: "ctrl+s", effect: "none" }],
  });
  await asked;
  // Nothing else was asked, and the stale reply never acted.
  assert.equal(main.claude.requests.length, 1);
  main.command("Stop");
  main.command("cancel");
  assert.equal(main.claude.requests.length, 1);
});

test("the emergency stop cancels a Claude request in flight", async (t) => {
  const pending = Promise.withResolvers();
  const main = loadMain(t, { request: () => pending.promise });
  const asked = main.command("Open my downloads and sort them");
  await tick();
  const before = main.claude.cancels;
  main.hooks.emergencyStop();
  assert.ok(main.claude.cancels > before);
  assert.equal(main.claude.requests[0].options.signal.aborted, true);
  pending.resolve({ answer: "late", steps: [] });
  await asked;
  const [[, , last]] = ended(main.sent).slice(-1);
  assert.equal(last.text, "Stopped.");
});

test("Claude's IPC handlers answer only SkyFall's own windows", async (t) => {
  const main = loadMain(t, { status: { state: "notSignedIn" } });
  for (const name of ["intelligence", "connectClaude", "disconnectClaude"])
    assert.throws(
      () => main.invoke(name, { sender: {}, senderFrame: {} }),
      /Unknown window/,
      name,
    );
  assert.equal(main.claude.logins, 0);
  assert.equal(main.claude.disconnected, false);
});

test("Connect signs in only when needed; Disconnect is remembered", async (t) => {
  const main = loadMain(t, { status: { state: "notSignedIn" } });
  assert.deepEqual(await main.invoke("intelligence"), { state: "notSignedIn" });
  await main.invoke("connectClaude");
  assert.equal(main.claude.logins, 1);

  assert.deepEqual(await main.invoke("disconnectClaude"), {
    state: "disconnected",
  });
  assert.equal(main.claude.disconnected, true);
  assert.equal(main.writes.at(-1).claudeDisconnected, true);
  // A disconnected Claude is never asked anything.
  await main.command("What time is it?");
  assert.equal(main.claude.requests.length, 1);

  await main.invoke("connectClaude");
  assert.equal(main.claude.disconnected, false);
  assert.equal(main.writes.at(-1).claudeDisconnected, false);
});

test("a signed-in Claude is connected without starting a sign-in", async (t) => {
  const main = loadMain(t, { status: { state: "ready" } });
  assert.deepEqual(await main.invoke("connectClaude"), { state: "ready" });
  assert.equal(main.claude.logins, 0);
});

test("a quick command runs here and never touches Claude, even when it isn't there", async (t) => {
  for (const platform of ["linux", "win32", "darwin"]) {
    const scrolled = [];
    const main = loadMain(t, {
      platform,
      status: { state: "notInstalled" },
      request: () => {
        throw new ProviderError(errors.notInstalled, "x");
      },
      driver: {
        active: () => "window",
        scroll: async (...args) => scrolled.push(args),
        typing: () => false,
        pressing: () => false,
      },
    });
    await main.command("scroll down");
    assert.deepEqual(scrolled, [[600]], platform);
    assert.equal(main.claude.requests.length, 0, platform);
    const [[, , last]] = ended(main.sent).slice(-1);
    assert.deepEqual(last, { kind: "done", text: "Done" }, platform);
  }
});

test("Claude can be saved as the AI without a key or a model", () => {
  const { saveConfig, slots, defaults } = require("../app/providers");
  const { serviceName, isLive } = require("../app/ai");
  const storage = {
    isEncryptionAvailable: () => false,
    encryptString: () => assert.fail("no key is stored"),
  };
  const next = saveConfig(
    { provider: "chatgpt", reviewMode: "never" },
    { provider: "claude", model: "", preferences: "" },
    storage,
    {},
  );
  assert.equal(next.provider, "claude");
  assert.equal(next.models.claude, "");
  // A new AI never inherits “never ask”.
  assert.equal(next.reviewMode, "matters");
  assert.equal(Object.hasOwn(slots, "claude"), false);
  assert.equal(defaults.claude, "");
  assert.throws(
    () =>
      saveConfig(
        {},
        { provider: "claude", model: "claude-opus", preferences: "" },
        storage,
        {},
      ),
    /Choose a model first/,
  );
  assert.equal(serviceName("claude"), "Claude");
  assert.equal(isLive("claude"), false);
});

test("Settings learns Claude's state and the install page, never its messages", async (t) => {
  const main = loadMain(t, {
    status: {
      state: "notInstalled",
      message: "Words from Claude Code",
      detail: { installUrl: "https://code.claude.com/docs/en/setup" },
    },
  });
  await main.invoke("intelligence");
  const prefs = await main.invoke("settings");
  assert.equal(prefs.provider, "claude");
  assert.equal(prefs.configured, true);
  assert.equal(prefs.claude, "notInstalled");
  assert.equal(prefs.claudeInstall, "https://code.claude.com/docs/en/setup");
  assert.doesNotMatch(JSON.stringify(prefs), /Words from Claude Code/);
});

test("the Disconnect choice is a validated setting", () => {
  const { setOption } = require("../app/options");
  assert.equal(
    setOption({}, "claudeDisconnected", true).claudeDisconnected,
    true,
  );
  assert.throws(() => setOption({}, "claudeDisconnected", "yes"));
});
