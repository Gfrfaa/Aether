// The task record (app/task.js) as main.js keeps it: the real command
// handler, the real batch dispatcher and Guard, fake drivers and a fake AI.
// Nothing real is opened, clicked or typed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { setImmediate: tick } = require("node:timers/promises");
const { compileFunction } = require("node:vm");
const { createRequire } = require("node:module");
const { TaskError } = require("../app/task");
const { perf } = require("../app/perf");

// `client` is a fake AI for the "chatgpt" slot; without it Claude is chosen
// and `request` answers for Claude Code. `opened` lists what was opened.
function loadMain(
  t,
  {
    platform,
    driver = {},
    client,
    request,
    approve,
    imageVerified = false,
  } = {},
) {
  if (platform && platform !== process.platform) {
    const real = Object.getOwnPropertyDescriptor(process, "platform");
    Object.defineProperty(process, "platform", { value: platform });
    t.after(() => Object.defineProperty(process, "platform", real));
  }
  const ipcMain = new EventEmitter();
  const handlers = new Map();
  ipcMain.handle = (name, fn) => handlers.set(name, fn);
  const claude = { requests: [], cancels: 0 };
  class FakeClaudeCode {
    constructor() {
      Object.assign(this, { id: "claude-code", name: "Claude" });
      this.imageVerified = imageVerified;
      claude.instance = this;
    }
    async status() {
      return { state: "ready" };
    }
    async request(input, options) {
      claude.requests.push({ input: structuredClone(input), options });
      if (request) return request(input, options, claude.requests.length);
      return { answer: "Claude answered.", steps: [], sawScreen: false };
    }
    cancel() {
      claude.cancels++;
    }
    close() {}
    async login() {
      return { ok: true, code: 0 };
    }
    cancelLogin() {}
    disconnect() {}
    connect() {}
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
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "task-wiring-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const opened = [];
  const approvals = [];
  stub("electron", {
    ipcMain,
    app: {
      commandLine: { appendSwitch() {} },
      relaunch() {},
      exit() {},
      requestSingleInstanceLock: () => false,
      quit() {},
      on() {},
      getPath: (name) => (name === "userData" ? directory : name),
      getVersion: () => "0.0.0",
      isPackaged: false,
    },
    globalShortcut: { isRegistered: () => true, unregister() {} },
    systemPreferences: {
      isTrustedAccessibilityClient: () => true,
      getMediaAccessStatus: () => "granted",
      askForMediaAccess: async () => true,
    },
    // Folders open through Electron's shell, the same on every desktop.
    shell: {
      openPath: async (folder) => {
        opened.push(folder);
        await driver.opening?.(folder);
        return "";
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
  stub("../app/controls/platform", {
    platformAccess: () => ({ close() {}, run: async () => null }),
  });
  stub("../app/controls/front", {
    ...require("../app/controls/front"),
    frontApp: () => null,
    frontWindow: () => "window",
  });
  stub("../app/controls/review", {
    ...require("../app/controls/review"),
    reviewing: () => false,
    reviewCount: () => 0,
    patchMatches: (a, b) => a === b,
    async approve({ step }) {
      approvals.push(step.action);
      return approve ? approve(step) : true;
    },
  });
  stub("../app/providers", {
    ...require("../app/providers"),
    takeProviderEnvironment: () => ({}),
    availableKey: () => (client ? "chatgpt" : "claude"),
  });
  stub("../app/intelligence/claude-code", {
    ...require("../app/intelligence/claude-code"),
    ClaudeCode: FakeClaudeCode,
  });
  if (client)
    stub("../app/codex", { ...require("../app/codex"), Subscription: client });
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
  const hooks = {
    visibility: { park: () => false, restore() {}, review() {} },
  };
  const boot = compileFunction(
    fs.readFileSync(filename, "utf8") +
      "\nbar = testBar; visibility = hooks.visibility;" +
      " hooks.emergencyStop = emergencyStop;" +
      " hooks.inside = { guard, tasks, taskState, stop," +
      " setVerify: (fn) => (verifyStep = fn)," +
      " setFacts: (fn) => (readFacts = fn) };",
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
  const { guard, tasks } = hooks.inside;
  // The Guard looks at one unchanging picture and never waits for real.
  guard.read = async () => "frame";
  guard.delay = async () => {};
  // Every task the app creates, with each state it moves to.
  const created = [];
  const create = tasks.create.bind(tasks);
  tasks.create = (options) => {
    const task = create(options);
    const states = [task.status];
    const to = task.to.bind(task);
    task.to = (next, reason) => {
      const moved = to(next, reason);
      states.push(next);
      return moved;
    };
    created.push({ task, states });
    return task;
  };
  const [command] = ipcMain.listeners("command");
  const fromBar = { sender: testBar.webContents, senderFrame: mainFrame };
  t.after(() => ipcMain.emit("stop", fromBar));
  return {
    claude,
    sent,
    hooks,
    stop: (message) => hooks.inside.stop(message),
    opened,
    approvals,
    created,
    tasks,
    guard,
    taskState: hooks.inside.taskState,
    setVerify: hooks.inside.setVerify,
    setFacts: hooks.inside.setFacts,
    command: (input) => command(fromBar, input),
  };
}

const ended = (sent) =>
  sent.filter(([channel, kind]) => channel === "ui" && kind === "end");
async function untilEnded(main, count = 1, ms = 5000) {
  const until = Date.now() + ms;
  while (ended(main.sent).length < count) {
    if (Date.now() > until) assert.fail("The request never ended");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
async function until(check, ms = 5000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) assert.fail("It never happened");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
const lastEnd = (main) => ended(main.sent).at(-1)?.[2];

// A desktop where scrolling works and nobody touches the mouse or keys.
function desk(extra = {}) {
  const log = { scrolls: [], typed: [] };
  return {
    log,
    active: () => "window",
    scroll: async (dy) => log.scrolls.push(dy),
    type: async (text) => log.typed.push(text),
    press: async (text) => (log.pressed ??= []).push(text),
    typing: () => false,
    pressing: () => false,
    launch: async () => {},
    ...extra,
  };
}

// A fake AI in the ChatGPT slot. Its ask() runs `script` with main.js's own
// callbacks, then reports back the way the real clients do.
function fakeClient(script) {
  return class {
    constructor(_, callbacks) {
      Object.assign(this, callbacks);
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
    close() {}
    fail(message) {
      this.error(message);
    }
  };
}

const platforms = ["linux", "win32", "darwin"];
const eachPlatform = (name, fn) => {
  for (const platform of platforms)
    test(`${name} (${platform})`, (t) => fn(t, platform));
};

eachPlatform(
  "a quick command is a task that goes through each state",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, { platform, driver });
    main.command("scroll down");
    await untilEnded(main);
    assert.deepEqual(driver.log.scrolls, [600]);
    assert.equal(main.created.length, 1);
    const [{ task, states }] = main.created;
    assert.equal(task.objective, "scroll down");
    assert.deepEqual(states, [
      "CREATED",
      "PLANNING",
      "EXECUTING",
      "VERIFYING",
      "PLANNING",
      "COMPLETED",
    ]);
    assert.equal(task.steps.length, 1);
    assert.equal(task.steps[0].action, "scroll");
    // Checked: scrolling costs nothing.
    assert.equal(task.steps[0].consequence, null);
    assert.equal(main.taskState().status, "COMPLETED");
    assert.deepEqual(lastEnd(main), { kind: "done", text: "Done" });
  },
);

eachPlatform(
  "the same quick command typed again is a new task that runs again",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, { platform, driver });
    main.command("scroll down");
    await untilEnded(main);
    main.command("scroll down");
    await untilEnded(main, 2);
    assert.deepEqual(driver.log.scrolls, [600, 600]);
    assert.equal(main.created.length, 2);
    assert.notEqual(main.created[0].task.id, main.created[1].task.id);
    assert.deepEqual(
      main.created.map(({ task }) => task.status),
      ["COMPLETED", "COMPLETED"],
    );
  },
);

eachPlatform(
  "a saved workflow is one task from start to end",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, { platform, driver });
    // Each look at the screen shows it changed.
    let frame = 0;
    main.guard.read = async () => "frame " + ++frame;
    await main.command('save workflow demo ["scroll down", "scroll up"]');
    await untilEnded(main);
    main.command("run workflow demo");
    await untilEnded(main, 2);
    assert.deepEqual(driver.log.scrolls, [600, -600]);
    const { task, states } = main.created.at(-1);
    assert.equal(task.objective, "run workflow demo");
    assert.deepEqual(states, [
      "CREATED",
      "PLANNING",
      "EXECUTING",
      "VERIFYING",
      "EXECUTING",
      "VERIFYING",
      "PLANNING",
      "COMPLETED",
    ]);
    assert.deepEqual(
      task.steps.map((step) => step.action),
      ["scroll", "scroll"],
    );
  },
);

eachPlatform(
  "a model step that needs approval waits for it, then runs and is checked",
  async (t, platform) => {
    const driver = desk({ keyboardTarget: async () => "window" });
    const main = loadMain(t, {
      platform,
      driver,
      client: fakeClient((client) =>
        client.act([{ action: "press", text: "enter" }]),
      ),
    });
    main.command("Press enter for me");
    await untilEnded(main);
    // Enter presses whatever has the keyboard, so it is asked about.
    assert.deepEqual(main.approvals, ["press"]);
    assert.deepEqual(driver.log.pressed, ["enter"]);
    const { task, states } = main.created.at(-1);
    assert.deepEqual(states.slice(0, 5), [
      "CREATED",
      "PLANNING",
      "WAITING_FOR_APPROVAL",
      "EXECUTING",
      "VERIFYING",
    ]);
    assert.equal(task.status, "COMPLETED");
    assert.equal(task.steps.length, 1);
    assert.equal(task.steps[0].consequence, "unknown");
  },
);

eachPlatform(
  "Stop in the middle of a step cancels the task and its signal",
  async (t, platform) => {
    const held = Promise.withResolvers();
    const started = Promise.withResolvers();
    const driver = desk({
      scroll: async () => {
        started.resolve();
        await held.promise;
      },
    });
    const main = loadMain(t, { platform, driver });
    const asked = main.command("scroll down");
    await started.promise;
    const { task } = main.created.at(-1);
    assert.equal(task.status, "EXECUTING");
    main.hooks.emergencyStop();
    assert.equal(task.status, "CANCELLED");
    assert.equal(task.signal.aborted, true);
    // The step was on its way, so it may have happened.
    assert.equal(task.steps[0].outcome, "interrupted");
    held.resolve();
    await asked;
    assert.equal(task.status, "CANCELLED");
    assert.equal(lastEnd(main).text, "Stopped.");
  },
);

eachPlatform(
  "taking over pauses the task, and nothing else is sent",
  async (t, platform) => {
    let touched = false;
    const driver = desk({ typing: () => touched });
    driver.scroll = async (dy) => {
      driver.log.scrolls.push(dy);
      // The person starts typing while SkyFall scrolls.
      touched = true;
    };
    const main = loadMain(t, {
      platform,
      driver,
      client: fakeClient((client) =>
        client.act([
          { action: "scroll", dy: 300 },
          { action: "scroll", dy: -300 },
        ]),
      ),
    });
    main.command("Look further down the page");
    await untilEnded(main);
    assert.deepEqual(driver.log.scrolls, [300]);
    const { task } = main.created.at(-1);
    assert.equal(task.status, "PAUSED");
    assert.equal(task.steps.length, 1);
    assert.equal(lastEnd(main).kind, "paused");
  },
);

eachPlatform(
  "only one task controls the desktop: a new request cancels the old first",
  async (t, platform) => {
    const held = Promise.withResolvers();
    const started = Promise.withResolvers();
    let calls = 0;
    const driver = desk({
      scroll: async (dy) => {
        driver.log.scrolls.push(dy);
        if (calls++ === 0) {
          started.resolve();
          await held.promise;
        }
      },
    });
    const main = loadMain(t, { platform, driver });
    const first = main.command("scroll down");
    await started.promise;
    const old = main.created[0].task;
    assert.equal(old.controlling, true);
    const second = main.command("scroll up");
    // The old one was cancelled before the new one was made.
    assert.equal(old.status, "CANCELLED");
    assert.equal(main.created.length, 2);
    assert.equal(main.tasks.current, main.created[1].task);
    held.resolve();
    await Promise.all([first, second]);
    await untilEnded(main);
    assert.equal(old.status, "CANCELLED");
    assert.equal(main.created[1].task.status, "COMPLETED");
    assert.deepEqual(driver.log.scrolls, [600, -600]);
  },
);

eachPlatform(
  "a mistake in the bookkeeping never breaks a quick command",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, { platform, driver });
    const before = perf.stats("task.bookkeeping").count;
    const create = main.tasks.create;
    main.tasks.create = (options) => {
      const task = create(options);
      for (const name of ["to", "propose", "start", "finish", "cancel"])
        task[name] = () => {
          throw new TaskError("illegal", "Broken bookkeeping");
        };
      return task;
    };
    main.command("scroll down");
    await untilEnded(main);
    assert.deepEqual(driver.log.scrolls, [600]);
    assert.deepEqual(lastEnd(main), { kind: "done", text: "Done" });
    assert.ok(perf.stats("task.bookkeeping").count > before);
  },
);

test("the guard tells whether the picture changed, and nothing else", async () => {
  const { Guard } = require("../app/controls/guard");
  const frames = ["before", "after", "after", "after", "after"];
  const guard = new Guard({
    bounds: () => null,
    access: { close() {}, run: async () => null },
    read: async () => frames.shift() ?? "after",
    patchMatches: (a, b) => a === b,
    approve: async () => true,
    showLabel() {},
    delay: async () => {},
  });
  const scroll = { action: "scroll", dy: 300 };
  assert.equal(guard.sawChange, false);
  await guard.observe("before");
  await guard.before(scroll, async () => {});
  const said = await guard.after(scroll, null);
  assert.equal(guard.sawChange, true);
  await guard.before(scroll, async () => {});
  const again = await guard.after(scroll, null);
  // Reading it changed nothing the guard says or does.
  assert.equal(guard.sawChange, false);
  assert.match(said, /screen changed/);
  assert.doesNotMatch(again, /screen changed/);
  guard.reset();
  assert.equal(guard.sawChange, false);
});

eachPlatform(
  "each step is checked by verify() and its verdict is recorded",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, { platform, driver });
    const seen = [];
    main.setFacts((changed) => ({ platform, changed, label: "facts" }));
    main.setVerify(async (step, { facts, startedAt, before }) => {
      seen.push({ action: step.action, facts, startedAt, before });
      return { verdict: "verified", reason: "The folder is open." };
    });
    main.command("open downloads");
    await untilEnded(main);
    assert.deepEqual(main.opened, ["downloads"]);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].action, "open");
    // A quick command isn't compared with the screen.
    assert.equal(seen[0].facts.changed, false);
    assert.ok(Number.isFinite(seen[0].startedAt));
    const { task } = main.created.at(-1);
    assert.equal(task.steps[0].outcome, "verified");
    assert.equal(task.steps[0].observed, "The folder is open.");
    // Recorded only: the command ends as it always did.
    assert.deepEqual(lastEnd(main), { kind: "done", text: "Done" });
  },
);

eachPlatform(
  "typing and scrolling are measured before the input goes out",
  async (t, platform) => {
    const order = [];
    const driver = desk({
      scroll: async () => order.push("scroll"),
    });
    const main = loadMain(t, { platform, driver });
    main.setFacts((changed) => ({
      changed,
      scrollPosition: () => {
        order.push("position");
        return order.includes("scroll") ? 600 : 0;
      },
    }));
    main.command("scroll down");
    await untilEnded(main);
    assert.deepEqual(order, ["position", "scroll", "position"]);
    const { task } = main.created.at(-1);
    assert.equal(task.steps[0].outcome, "verified");
  },
);

eachPlatform(
  "a model step gets the guard's pixel fact, and the notice works as before",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, {
      platform,
      driver,
      client: fakeClient(async (client) => {
        // The model looked at the screen first, as real clients do.
        await client.observe("frame 0");
        return client.act([{ action: "scroll", dy: 300 }]);
      }),
    });
    let frame = 0;
    main.guard.read = async () => "frame " + ++frame;
    const facts = [];
    main.setFacts((changed) => {
      facts.push(changed);
      return { changed };
    });
    main.command("Look further down");
    await untilEnded(main);
    // The real verify(): a pixel change alone is never "verified".
    const { task } = main.created.at(-1);
    assert.equal(facts.at(-1), true);
    assert.equal(task.steps[0].outcome, "changed");
    // The guard's words go back as the reply, as before.
    assert.deepEqual(lastEnd(main), {
      kind: "reply",
      text: "The screen changed. Check the result in the new image before continuing.",
    });
  },
);

eachPlatform(
  "a verifier that fails records unverified and breaks nothing",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, { platform, driver });
    main.setVerify(async () => {
      throw Error("No facts today");
    });
    main.command("scroll down");
    await untilEnded(main);
    assert.deepEqual(lastEnd(main), { kind: "done", text: "Done" });
    assert.equal(main.created.at(-1).task.steps[0].outcome, "unverified");
  },
);

const told = (main) => lastEnd(main)?.notice?.text;

// Claude's batches, opened in blind mode (open and wait only).
const claudeBatch = (...steps) => ({ answer: "", steps, sawScreen: false });
const open = (text) => ({ action: "open", text });

eachPlatform(
  "Claude: a step that may already have happened is not sent again, and the person is told",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, {
      platform,
      driver,
      request: (_input, _options, n) =>
        n === 1
          ? claudeBatch(open("downloads"), open("downloads"))
          : { answer: "Finished.", steps: [], sawScreen: false },
    });
    main.setVerify(async () => ({
      verdict: "unverified",
      reason: "SkyFall could not check the result.",
    }));
    main.command("Show me what I downloaded");
    await untilEnded(main);
    assert.deepEqual(main.opened, ["downloads"]);
    assert.equal(main.claude.requests.length, 1);
    assert.equal(lastEnd(main).kind, "notice");
    assert.equal(
      told(main),
      "SkyFall didn’t repeat a step it couldn’t confirm.",
    );
    const { task } = main.created.at(-1);
    assert.equal(task.steps.length, 1);
    assert.equal(task.status, "PAUSED");
  },
);

eachPlatform(
  "other AIs: the record only keeps count, and every step runs as before",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, {
      platform,
      driver,
      client: fakeClient(async (client) => {
        await client.act([{ action: "open", text: "downloads" }]);
        return client.act([{ action: "open", text: "downloads" }]);
      }),
    });
    main.setVerify(async () => ({ verdict: "unverified" }));
    const before = perf.stats("task.bookkeeping").count;
    main.command("Show me what I downloaded");
    await untilEnded(main);
    assert.deepEqual(main.opened, ["downloads", "downloads"]);
    assert.deepEqual(lastEnd(main), { kind: "done", text: "Done" });
    // The step the record would refuse goes unrecorded and is counted.
    assert.equal(main.created.at(-1).task.steps.length, 1);
    assert.ok(perf.stats("task.bookkeeping").count > before);
  },
);

eachPlatform(
  "a model step that was verified may run again",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, {
      platform,
      driver,
      client: fakeClient(async (client) => {
        await client.act([{ action: "open", text: "downloads" }]);
        return client.act([{ action: "open", text: "downloads" }]);
      }),
    });
    main.setVerify(async () => ({ verdict: "verified", reason: "Open." }));
    main.command("Show me what I downloaded, twice");
    await untilEnded(main);
    assert.deepEqual(main.opened, ["downloads", "downloads"]);
    assert.equal(main.created.at(-1).task.status, "COMPLETED");
  },
);

// The record refuses a step that isn't the same as any before it, as it does
// for every input after an unconfirmed one.
function refusing(main, code) {
  const create = main.tasks.create;
  main.tasks.create = (options) => {
    const task = create(options);
    const propose = task.propose.bind(task);
    task.propose = (step, more) => {
      if (step.text === "documents")
        throw new TaskError(code, "Refused by the record.");
      return propose(step, more);
    };
    return task;
  };
}

eachPlatform(
  "Claude: any refusal from the record stops the batch before its input",
  async (t, platform) => {
    for (const code of ["repeat", "type"]) {
      const driver = desk();
      const main = loadMain(t, {
        platform,
        driver,
        request: (_input, _options, n) =>
          n === 1
            ? claudeBatch(open("downloads"))
            : n === 2
              ? claudeBatch(open("documents"), open("pictures"))
              : { answer: "Finished.", steps: [], sawScreen: false },
      });
      main.setVerify(async () => ({ verdict: "verified" }));
      refusing(main, code);
      main.command("Show me where my files are");
      await untilEnded(main);
      // Nothing after the refused step ran either.
      assert.deepEqual(main.opened, ["downloads"], code);
      assert.equal(main.claude.requests.length, 2, code);
      assert.equal(lastEnd(main).kind, "notice", code);
      assert.match(told(main), /didn’t (?:repeat|run)/, code);
    }
  },
);

eachPlatform(
  "other AIs: a refusal from the record never blocks a step",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, {
      platform,
      driver,
      client: fakeClient(async (client) => {
        await client.act([{ action: "open", text: "downloads" }]);
        return client.act([
          { action: "open", text: "documents" },
          { action: "open", text: "pictures" },
        ]);
      }),
    });
    main.setVerify(async () => ({ verdict: "verified" }));
    refusing(main, "repeat");
    main.command("Show me where my files are");
    await untilEnded(main);
    assert.deepEqual(main.opened, ["downloads", "documents", "pictures"]);
    assert.deepEqual(lastEnd(main), { kind: "done", text: "Done" });
  },
);

eachPlatform(
  "the person's own commands are never blocked by what came before",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, { platform, driver });
    main.setVerify(async () => ({ verdict: "unverified" }));
    main.command("open downloads");
    await untilEnded(main);
    main.command("open downloads");
    await untilEnded(main, 2);
    let frame = 0;
    main.guard.read = async () => "frame " + ++frame;
    await main.command('save workflow twice ["scroll down", "scroll down"]');
    await untilEnded(main, 3);
    main.command("run workflow twice");
    await untilEnded(main, 4);
    assert.deepEqual(main.opened, ["downloads", "downloads"]);
    assert.deepEqual(driver.log.scrolls, [600, 600]);
  },
);

// Claude's rounds, as main.js runs them: each reply is one round.
const rounds =
  (...replies) =>
  (_input, _options, n) =>
    replies[n - 1] ?? { answer: "Finished.", steps: [], sawScreen: false };
const opening = (text, more = {}) => ({
  answer: "",
  steps: [{ action: "open", text, ...more }],
  sawScreen: false,
});

eachPlatform(
  "Claude: a failed harmless step is replanned, and a different step runs",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, {
      platform,
      driver,
      request: rounds(opening("downloads"), opening("documents")),
    });
    const verdicts = ["failed", "verified"];
    main.setVerify(async () => ({
      verdict: verdicts.shift(),
      reason: "Another window is in front.",
    }));
    main.command("Show me what I downloaded");
    await untilEnded(main);
    assert.deepEqual(main.opened, ["downloads", "documents"]);
    const { task, states } = main.created.at(-1);
    assert.ok(states.includes("RECOVERING"));
    // The second step names the first as the one it replaces.
    assert.equal(task.steps[1].root, task.steps[0].id);
    assert.equal(task.replansLeft(task.steps[1].id), 1);
    // Claude was told, in the round after, to take another way.
    const [, second] = main.claude.requests;
    assert.match(second.input.history[0].observed, /different approach/);
    assert.equal(main.claude.requests.length, 3);
    assert.equal(task.status, "COMPLETED");
  },
);

eachPlatform(
  "Claude: the same step proposed as a different approach is refused",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, {
      platform,
      driver,
      request: rounds(opening("downloads"), opening("downloads")),
    });
    main.setVerify(async () => ({ verdict: "failed" }));
    main.command("Show me what I downloaded");
    await untilEnded(main);
    assert.deepEqual(main.opened, ["downloads"]);
    assert.equal(main.claude.requests.length, 2);
    assert.equal(
      told(main),
      "SkyFall didn’t repeat a step it couldn’t confirm.",
    );
  },
);

eachPlatform(
  "Claude: after two other ways, SkyFall stops and says so",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, {
      platform,
      driver,
      request: rounds(
        opening("downloads"),
        opening("documents"),
        opening("pictures"),
        opening("desktop"),
      ),
    });
    main.setVerify(async () => ({ verdict: "failed" }));
    main.command("Show me what I downloaded");
    await untilEnded(main);
    // The first try and two replans; never a third.
    assert.deepEqual(main.opened, ["downloads", "documents", "pictures"]);
    assert.equal(main.claude.requests.length, 3);
    assert.equal(main.created.at(-1).task.status, "FAILED");
    assert.match(
      JSON.stringify(lastEnd(main)),
      /SkyFall tried other ways and stopped\./,
    );
  },
);

eachPlatform(
  "Claude: an unconfirmed step that could have consequences is put to the person",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, {
      platform,
      driver,
      request: rounds(opening("downloads", { effect: "run" })),
    });
    main.setVerify(async () => ({ verdict: "changed" }));
    main.command("Show me what I downloaded");
    await untilEnded(main);
    assert.deepEqual(main.opened, ["downloads"]);
    // No further round.
    assert.equal(main.claude.requests.length, 1);
    const { task } = main.created.at(-1);
    assert.equal(task.steps[0].consequence, "run");
    assert.equal(task.status, "PAUSED");
    assert.equal(lastEnd(main).notice?.id, "unsure");
  },
);

eachPlatform(
  "Claude: a harmless step that changed the screen goes on to the next round",
  async (t, platform) => {
    const driver = desk();
    const main = loadMain(t, {
      platform,
      driver,
      request: rounds(opening("downloads")),
    });
    main.setVerify(async () => ({ verdict: "changed" }));
    main.command("Show me what I downloaded");
    await untilEnded(main);
    assert.equal(main.claude.requests.length, 2);
    assert.equal(main.created.at(-1).task.status, "COMPLETED");
  },
);

eachPlatform(
  "Claude: the emergency stop during a round sends nothing more",
  async (t, platform) => {
    const main = loadMain(t, {
      platform,
      driver: desk({
        // The person hits the emergency stop as the first folder opens.
        opening: (folder) =>
          folder === "downloads" && main.hooks.emergencyStop(),
      }),
      request: rounds(
        {
          answer: "",
          steps: [
            { action: "open", text: "downloads" },
            { action: "wait" },
            { action: "open", text: "documents" },
          ],
          sawScreen: false,
        },
        opening("pictures"),
      ),
    });
    main.command("Show me what I downloaded");
    await until(() => lastEnd(main)?.text === "Stopped.");
    await new Promise((resolve) => setTimeout(resolve, 600));
    assert.deepEqual(main.opened, ["downloads"]);
    assert.equal(main.claude.requests.length, 1);
    const { task } = main.created.at(-1);
    assert.equal(task.status, "CANCELLED");
    assert.equal(task.signal.aborted, true);
  },
);

eachPlatform(
  "Stop with a message that isn't words still cancels everything",
  async (t, platform) => {
    for (const message of [{ not: "words" }, 42, Error("Boom"), ["a"]]) {
      const held = Promise.withResolvers();
      const started = Promise.withResolvers();
      const driver = desk({
        scroll: async () => {
          started.resolve();
          await held.promise;
        },
      });
      const main = loadMain(t, { platform, driver });
      main.command("scroll down");
      await started.promise;
      const { task } = main.created.at(-1);
      assert.doesNotThrow(() => main.stop(message));
      held.resolve();
      assert.equal(task.signal.aborted, true);
      assert.equal(task.status, "FAILED");
      // The scroll that was going out may have happened.
      assert.equal(task.steps.at(-1)?.outcome, "interrupted");
    }
  },
);
