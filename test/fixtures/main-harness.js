// main.js loaded as the app runs it, with fake Electron, fake drivers and a
// fake AI, for the capture, exclusion, quit and interface-state tests. It is
// the loader of test/task-wiring.test.js with a few more ways in: the app in
// front, the bar's answers to capture requests, the app's quit handler and
// the main process's own state. Nothing real is captured, opened, clicked or
// typed, and no program is started (see `processes` below).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { compileFunction } = require("node:vm");
const { createRequire } = require("node:module");

// openProgram() and app/windows-apps.js would start real programs on the
// computer that runs the tests. Replaced before the app's files are loaded, so
// they all get these. Only Node itself still runs (the tests' own MCP server).
// A program that would have been opened goes on `opened`, like a folder.
const processes = require("node:child_process");
let programs = [];
// Answers reg.exe for one test: (args) => what it prints.
let registry = null;
for (const name of ["spawn", "exec", "execFile", "fork"]) {
  const real = processes[name];
  processes[name] = (file, ...rest) => {
    if (name !== "exec" && file === process.execPath)
      return real(file, ...rest);
    if (name === "execFile" && registry && /reg\.exe$/i.test(file)) {
      process.nextTick(() => rest.at(-1)(null, registry(rest[0])));
      return { kill: () => false };
    }
    const opens = rest.some((value) => value?.detached === true);
    if (opens) programs.push(file);
    const error = opens ? null : Error("The tests start no program: " + file);
    const child = Object.assign(new EventEmitter(), {
      stdin: null,
      stdout: null,
      stderr: null,
      kill: () => false,
      unref() {},
    });
    const done = rest.at(-1);
    process.nextTick(() => {
      if (typeof done === "function") done(error ?? Error("Not started"));
      else child.emit(error ? "error" : "spawn", error ?? undefined);
    });
    return child;
  };
}
for (const name of ["spawnSync", "execSync", "execFileSync"]) {
  const real = processes[name];
  processes[name] = (file, ...rest) => {
    if (file === process.execPath) return real(file, ...rest);
    throw Error("The tests start no program: " + file);
  };
}

// Options:
//   platform  the system to pretend to be
//   driver    the fake desktop driver
//   client    a fake AI class for the "chatgpt" slot (otherwise Claude)
//   request   answers for the fake Claude Code
//   approve   answers each review (default: allowed)
//   front     returns what frontApp() would, each time it is asked
//   media     answers the bar's capture requests: (data) => value, or
//             undefined to never answer (a capture that times out)
//   access    the fake platform access (Windows helpers)
//   sources   answers desktopCapturer.getSources() for the share request
//   images    a log of what main.js did to images it captured itself
//   uiState   functions of app/ui-state.js to replace
//   windows   what app/controls/windows.js facts() returns (the Windows UI
//             Automation facts for the verifier); by default none answer, so
//             no helper is ever started
//   screen    members of Electron's fake `screen` to replace (displays)
//   dataImage what nativeImage.createFromDataURL() returns for a picture the
//             bar sent (by default a 1×1 image that isn't empty)
//   device    the fake device helper (app/controls/device.js createDevice()):
//             read(kind, options) and close(); by default every read is null
//   tier2     the fake Tier 2 helper (app/controls/device-tier2.js
//             createTier2Helper()): read, change and close; by default every
//             answer is null
//   changer   the fake change helper (app/controls/device-change.js
//             createChanger()): read, change and close; by default every
//             answer is null, so nothing on the computer changes
//   electron  more members of the fake Electron, such as BrowserWindow
//   theme     Electron's nativeTheme, for the glass of the open bar
//   power     Electron's powerMonitor
//   reg       what reg.exe prints: (args) => text; by default it fails
//   save      answers Electron's save dialog: (options) => { canceled,
//             filePath }; by default the person cancels it
function loadMain(
  t,
  {
    platform,
    driver = {},
    client,
    request,
    approve,
    reviewing = () => false,
    front = () => null,
    media = () => "data:image/jpeg;base64,AAAA",
    access,
    sources = async () => [{ id: "screen:0:0", display_id: "" }],
    images = [],
    uiState,
    windows = () => ({}),
    screen = {},
    dataImage,
    device = { read: async () => null, close() {} },
    changer = {
      read: async () => null,
      change: async () => null,
      close() {},
    },
    tier2 = {
      read: async () => null,
      change: async () => null,
      close() {},
    },
    save = async () => ({ canceled: true }),
    electron = {},
    theme,
    power,
    reg = null,
    // Escape counts as already registered, unless a test wants to press it.
    escape = false,
    // D19 look-ahead drafts are an extra Claude request per batch. Tests
    // that count requests were written without them, so they are off here
    // unless a test turns them on.
    lookAhead = false,
  } = {},
) {
  if (platform && platform !== process.platform) {
    const real = Object.getOwnPropertyDescriptor(process, "platform");
    Object.defineProperty(process, "platform", { value: platform });
    t.after(() => Object.defineProperty(process, "platform", real));
  }
  registry = reg;
  t.after(() => (registry = null));
  const ipcMain = new EventEmitter();
  const handlers = new Map();
  ipcMain.handle = (name, fn) => handlers.set(name, fn);
  const appEvents = new EventEmitter();
  const claude = {
    requests: [],
    cancels: 0,
    closes: 0,
    warms: [],
    drops: [],
  };
  const { ClaudeCode } = require("../../app/intelligence/claude-code");
  class FakeClaudeCode {
    constructor(options) {
      Object.assign(this, { id: "claude-code", name: "Claude" });
      this.imageVerified = false;
      // The chat window's own instance is told apart: `claude.chat`.
      if (options.spareRole === "chat")
        return chatInstance((claude.chat = { options, told: [] }));
      // So is meeting help's: `claude.meeting`.
      if (options.spareRole === "meeting")
        return chatInstance((claude.meeting = { options, told: [] }));
      claude.instance = this;
      claude.options = options;
    }
    async status() {
      return { state: "ready" };
    }
    picturesOn() {
      return ClaudeCode.prototype.picturesOn.call(this);
    }
    async request(input, options) {
      claude.requests.push({ input: structuredClone(input), options });
      if (request) return request(input, options, claude.requests.length);
      return { answer: "Claude answered.", steps: [], sawScreen: false };
    }
    cancel() {
      claude.cancels++;
    }
    close() {
      claude.closes++;
    }
    // D18: the warm spare. Records each wake and each end.
    async warm(options) {
      claude.warms.push({ ...options, warmMs: this.warmMs });
      return true;
    }
    dropSpare() {
      claude.drops.push(new Error().stack.split("\n")[2]?.trim() ?? "");
    }
    async login() {
      return { ok: true, code: 0 };
    }
    cancelLogin() {}
    disconnect() {}
    connect() {}
  }
  // Answers nothing by itself; a test resolves `claude.chat.asked`. Everything
  // main.js tells it is on `told`.
  function chatInstance(chat) {
    const tell =
      (name) =>
      (...args) =>
        void chat.told.push([name, ...args]);
    const names = ["connect", "disconnect", "cancel", "close", "dropSpare"];
    return (chat.instance = Object.assign(
      { warm: async (...args) => tell("warm")(...args) },
      Object.fromEntries(names.map((name) => [name, tell(name)])),
      {
        request: (input, options) =>
          new Promise((resolve, reject) => {
            chat.asked = { input, options, resolve, reject };
          }),
      },
    ));
  }
  function stub(name, exports) {
    const id = require.resolve(name);
    const original = require.cache[id];
    require.cache[id] = { loaded: true, exports };
    t.after(() => {
      if (original) require.cache[id] = original;
      else delete require.cache[id];
    });
  }
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "main-harness-"));
  // Windows keeps the folder until a stopped MCP server has really ended.
  t.after(() =>
    fs.rmSync(directory, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 50,
    }),
  );
  const opened = (programs = []);
  const approvals = [];
  // Each review's step and its wait, when one was given (a device question).
  const reviews = [];
  const labelWorkers = { closes: 0 };
  // How often every global shortcut was let go of.
  const shortcuts = { unregisteredAll: 0, held: new Map(), taken: [] };
  // An image as nativeImage has it, recording each change.
  const image = ({ width, height }) => ({
    getSize: () => ({ width, height }),
    isEmpty: () => false,
    crop: (rect) => (images.push(["crop", rect]), image(rect)),
    resize: (size) => {
      images.push(["resize", size]);
      const wide = size.width != null;
      return image({
        width: wide ? size.width : Math.round((size.height * width) / height),
        height: wide ? Math.round((size.width * height) / width) : size.height,
      });
    },
    toJPEG: (quality) => (
      images.push(["jpeg", quality, { width, height }]),
      Buffer.from("jpeg")
    ),
    toDataURL: () => (
      images.push(["png", { width, height }]),
      "data:image/png;base64,AAAA"
    ),
    toBitmap: () => Buffer.alloc(width * height * 4, 9),
  });
  stub("electron", {
    // Windows' protection isn't here, unless a test brings its own.
    safeStorage: { isEncryptionAvailable: () => false },
    ...electron,
    ipcMain,
    nativeTheme: theme,
    powerMonitor: power,
    dialog: { showSaveDialog: async (_window, options) => save(options) },
    desktopCapturer: { getSources: () => sources() },
    nativeImage: {
      createFromBuffer: (shot) => image(shot),
      createFromBitmap: (pixels, size) => (
        images.push(["bitmap", pixels, size]),
        image(size)
      ),
      createFromDataURL: (url) =>
        dataImage ? dataImage(url) : image({ width: 1, height: 1 }),
    },
    app: {
      commandLine: { appendSwitch() {} },
      relaunch() {},
      exit() {},
      requestSingleInstanceLock: () => false,
      quit() {},
      on: (name, fn) => appEvents.on(name, fn),
      // Recordings and everything else are saved in the test's own folder.
      getPath: () => directory,
      getVersion: () => "0.0.0",
      isPackaged: false,
    },
    globalShortcut: {
      isRegistered: (value) =>
        shortcuts.held.has(value) || (!escape && value === "Escape"),
      // Keys another app holds are listed in shortcuts.taken.
      register: (value, fn) => {
        if (shortcuts.taken.includes(value) || shortcuts.held.has(value))
          return false;
        shortcuts.held.set(value, fn);
        return true;
      },
      unregister: (value) => shortcuts.held.delete(value),
      unregisterAll() {
        shortcuts.unregisteredAll++;
      },
    },
    systemPreferences: {
      isTrustedAccessibilityClient: () => true,
      getMediaAccessStatus: () => "granted",
      askForMediaAccess: async () => true,
    },
    shell: {
      openPath: async (folder) => {
        opened.push(folder);
        return "";
      },
      openExternal: async (url) => {
        opened.push(url);
      },
    },
    screen: {
      getCursorScreenPoint: () => ({ x: 0, y: 0 }),
      dipToScreenPoint: (point) => ({ ...point }),
      screenToDipPoint: (point) => ({ ...point }),
      dipToScreenRect: (_, rect) => rect,
      getPrimaryDisplay: () => ({
        bounds: { x: 0, y: 0, width: 1000, height: 800 },
        workArea: { x: 0, y: 0, width: 1000, height: 800 },
        size: { width: 1000, height: 800 },
        scaleFactor: 1,
      }),
      // One display, the primary one, unless a test gives its own.
      getAllDisplays() {
        return [this.getPrimaryDisplay()];
      },
      getDisplayNearestPoint() {
        return this.getPrimaryDisplay();
      },
      getDisplayMatching() {
        return this.getPrimaryDisplay();
      },
      ...screen,
    },
  });
  stub("../../app/updates", {
    Updates: class {
      constructor(options) {
        hooks.updates = options;
        hooks.updater = this;
      }
      installs() {
        return false;
      }
      shouldTell() {
        return false;
      }
      close() {}
    },
  });
  stub("../../app/native", driver);
  stub("../../app/linux", { linux: () => driver });
  const helpers = access ?? {
    closes: 0,
    disposes: 0,
    warms: 0,
    warm() {
      this.warms++;
    },
    close() {
      this.closes++;
    },
    dispose() {
      this.disposes++;
    },
    run: async () => null,
  };
  // No test reads the real Start menu.
  const menuReads = [];
  const windowsApps = require("../../app/windows-apps");
  stub("../../app/windows-apps", {
    ...windowsApps,
    // Also when a test loaded that file before this one.
    openWindowsApp: (name) =>
      windowsApps.openWindowsApp(name, {
        run: processes.spawn,
        // The same on every computer, whatever is installed there.
        installed: () => true,
        exists: () => true,
      }),
    loadStartApps: async () => menuReads.push(platform),
  });
  stub("../../app/controls/platform", { platformAccess: () => helpers });
  stub("../../app/controls/windows", { facts: () => windows() });
  stub("../../app/controls/device", {
    ...require("../../app/controls/device"),
    createDevice: () => device,
  });
  stub("../../app/controls/device-change", {
    ...require("../../app/controls/device-change"),
    createChanger: () => changer,
  });
  stub("../../app/controls/device-tier2", {
    ...require("../../app/controls/device-tier2"),
    createTier2Helper: () => tier2,
  });
  stub("../../app/controls/front", {
    ...require("../../app/controls/front"),
    frontApp: (...args) => front(...args),
    frontWindow: () => "window",
  });
  stub("../../app/pointing", {
    ...require("../../app/pointing"),
    closeLabelWorker: () => labelWorkers.closes++,
  });
  stub("../../app/controls/review", {
    ...require("../../app/controls/review"),
    reviewing,
    reviewCount: () => 0,
    patchMatches: (a, b) => a === b,
    async approve(proposal, _tr, options) {
      approvals.push(proposal.step.action);
      reviews.push({
        step: { ...proposal.step },
        wait: options?.wait,
        options,
      });
      options?.onVisible?.(true);
      try {
        return approve ? await approve(proposal.step, proposal) : true;
      } finally {
        options?.onVisible?.(false);
      }
    },
  });
  stub("../../app/providers", {
    ...require("../../app/providers"),
    takeProviderEnvironment: () => ({}),
    availableKey: () => (client ? "chatgpt" : "claude"),
  });
  stub("../../app/intelligence/claude-code", {
    ...require("../../app/intelligence/claude-code"),
    ClaudeCode: FakeClaudeCode,
  });
  if (uiState)
    stub("../../app/ui-state", {
      ...require("../../app/ui-state"),
      ...uiState,
    });
  if (client)
    stub("../../app/codex", {
      ...require("../../app/codex"),
      Subscription: client,
    });
  const filename = require.resolve("../../app/main");
  const mainFrame = {};
  const fromBar = { sender: null, senderFrame: mainFrame };
  // Everything sent to the bar, in order: [channel, ...args].
  const sent = [];
  const testBar = {
    focused: false,
    visible: true,
    isDestroyed: () => false,
    isFocused: () => testBar.focused,
    isVisible: () => testBar.visible,
    getBounds: () => ({ x: 0, y: 0, width: 240, height: 42 }),
    // Whether Windows was asked to leave it out of pictures of the screen.
    leftOut: false,
    setContentProtection: (on) => (testBar.leftOut = on),
    getNativeWindowHandle: () => testBar,
    hide() {
      testBar.visible = false;
    },
    show() {
      testBar.visible = true;
    },
    showInactive() {
      testBar.visible = true;
    },
    focus() {},
    webContents: {
      mainFrame,
      send: (...args) => {
        sent.push(args);
        const [channel, name, data] = args;
        // The bar answers a capture request the way app/bar.js does.
        if (channel === "ui" && name === "media")
          setImmediate(() => {
            const value = media(data);
            if (value !== undefined)
              ipcMain.emit("result", fromBar, data.id, value);
          });
      },
    },
  };
  fromBar.sender = testBar.webContents;
  const hooks = {
    visibility: { park: () => false, restore() {}, review() {} },
    configPath: path.join(directory, "preferences.json"),
  };
  // The main process's own functions and objects, where it has them.
  const names = [
    "guard",
    "tasks",
    "taskState",
    "resources",
    "sharing",
    "settings",
    "finish",
    "newTask",
    "stop",
    "media",
    "leftOut",
    "perfState",
    "resourceState",
    "checkClaude",
    "ownWhisper",
    "ownOnDevice",
    "show",
    "watchPrevious",
    "toggleBar",
    "mark",
    "displayChanged",
    "displayAdded",
    "gridPoint",
    "pointerGrid",
    "placeBar",
    "layout",
    "barLoaded",
    "settingsWindow",
    "chat",
    "change",
    "personStop",
    "watchEscape",
    "ownFocused",
    "stateChanged",
    "choose",
    "startTalk",
    "changeTalk",
    "talk",
    "inputLease",
    "runBatch",
    "release",
    "handBack",
    // Phase 7D: the scheduler, the request runner and the one store.
    "schedules",
    "run",
    "stored",
    // D18: the wake that may start a spare Claude process.
    "wakeClaude",
    // Q29: the autonomous-mode policy, to read its run record.
    "autonomy",
    // D30: the words of a request that is carried on.
    "carryWords",
    // D31: a click on the resting orb, and the numbers on screen.
    "orbPressed",
    // L11: what the Windows Shell says about full-screen apps.
    "fullScreenTold",
    "readBack",
    "numbers",
    "presenceState",
    "ui",
    // The AI in use, to say something to it (VOICE-18).
    "connect",
    // What hears “Allow” while a question is open (ASK-5).
    "listenForAnswer",
    // What holds an offer back (PROACT-5).
    "suggestFacts",
    // The offers themselves, the way the app begins with them.
    "suggestions",
    "habits",
    "startOffers",
    // Meeting help (MEET-1 to MEET-16).
    "meeting",
    "openMeeting",
    "guardMeeting",
    "answerCapture",
    "write",
    "openSettingsWindow",
    "talkDecision",
    "overOwnWindow",
    "disconnectClaude",
    "emergencyStop",
    "offerReady",
    "sayReply",
    "startListening",
  ];
  const inside = names
    .map(
      (name) => `${name}: typeof ${name} === "undefined" ? undefined : ${name}`,
    )
    .join(", ");
  const boot = compileFunction(
    fs.readFileSync(filename, "utf8") +
      "\nbar = testBar; visibility = hooks.visibility;" +
      " configPath = hooks.configPath;" +
      " hooks.emergencyStop = emergencyStop;" +
      ` hooks.inside = { ${inside},` +
      " setCaptureTimeout: (ms) => {" +
      ' if (typeof captureTimeout !== "undefined") captureTimeout = ms; },' +
      " setConfig: (next) => (config = { ...config, ...next })," +
      " now: () => ({ busy, voice, executing, live })," +
      " words: () => ({ request, typedRequest, spokenRequest, acted, runs })," +
      " holding: () => holding, setHolding: (value) => (holding = value)," +
      " aim: () => aim, answer: () => answer," +
      // L18: the window the AI's input is for.
      " view: () => inView," +
      " setOverlay: (window) => (overlay = window)," +
      // A fake strip that isn't asked to step aside doesn't have to say so.
      " setWorking: (strip) => {" +
      ' for (const name of ["passes", "stepAside", "stepBack"])' +
      " strip[name] ??= () => false; working = strip; }," +
      // D31: the resting orb, made the way the app makes it on Windows.
      " useOrb: () => (orb = makeOrb())," +
      // D40: the glass of the open bar, the same way.
      " useGlass: () => ((behind = makeBehind()), protectBar(), behind)," +
      " setHotkey: (value) => (hotkey = value)," +
      " setSetup: (value) => (setup = value)," +
      " setShortcut: (value) => (shortcut = value)," +
      " setVerify: (fn) => (verifyStep = fn)," +
      " setFacts: (fn) => (readFacts = fn)," +
      " setFactWait: (ms) => {" +
      ' if (typeof factWait !== "undefined") factWait = ms; } };',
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
  if (lookAhead !== true) hooks.inside.setConfig({ lookAhead: false });
  const { guard, tasks } = hooks.inside;
  guard.read = async () => "frame";
  guard.delay = async () => {};
  const [command] = ipcMain.listeners("command");
  t.after(() => ipcMain.emit("stop", fromBar));
  return {
    claude,
    sent,
    hooks,
    // The fake user data folder.
    directory,
    inside: hooks.inside,
    opened,
    approvals,
    reviews,
    tasks,
    guard,
    helpers,
    menuReads,
    labelWorkers,
    shortcuts,
    bar: testBar,
    appEvents,
    ipcMain,
    fromBar,
    invoke: (name, ...args) => handlers.get(name)(fromBar, ...args),
    // The same, from another window or frame.
    invokeAs: async (event, name, ...args) =>
      handlers.get(name)(event, ...args),
    send: (name, ...args) => ipcMain.emit(name, fromBar, ...args),
    command: (input) => command(fromBar, input),
  };
}

// The messages sent on one channel, as [name, data].
const on = (sent, channel) =>
  sent.filter(([c]) => c === channel).map(([, ...rest]) => rest);
const ended = (sent) => on(sent, "ui").filter(([name]) => name === "end");
const lastEnd = (main) => ended(main.sent).at(-1)?.[1];
async function until(check, ms = 5000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) assert.fail("It never happened");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
const untilEnded = (main, count = 1) =>
  until(() => ended(main.sent).length >= count);

// A desktop where input works and nobody touches the mouse or keys.
function desk(extra = {}) {
  const log = { scrolls: [], typed: [], pressed: [], clicks: [], closes: 0 };
  return {
    log,
    active: () => "window",
    scroll: async (dy) => log.scrolls.push(dy),
    type: async (text) => log.typed.push(text),
    press: async (text) => log.pressed.push(text),
    click: async (place) => log.clicks.push(place),
    move: async () => {},
    typing: () => false,
    pressing: () => false,
    launch: async () => {},
    close: () => log.closes++,
    ...extra,
  };
}

// A fake AI in the ChatGPT slot. Its ask() runs `script` with main.js's own
// callbacks, then reports back the way the real clients do.
function fakeClient(script, record = {}) {
  return class {
    constructor(_, callbacks) {
      Object.assign(this, callbacks);
      record.instance = this;
      record.closes ??= 0;
    }
    async ask(text) {
      try {
        const result = await script(this, text);
        this.done(typeof result === "string" && result ? result : "Done");
      } catch (error) {
        this.error(error.message);
      }
    }
    interrupt() {
      this.cancel?.();
    }
    close() {
      record.closes++;
    }
    fail(message) {
      this.error(message);
    }
  };
}

module.exports = {
  loadMain,
  on,
  ended,
  lastEnd,
  until,
  untilEnded,
  desk,
  fakeClient,
};
