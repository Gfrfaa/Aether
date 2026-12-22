// The input lease in the running app (Phase 7B): main.js sends input only
// through a lease it holds, lets go at once on a takeover, Stop, the
// emergency stop, an error and quit, and no file reaches the desktop driver
// another way.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  loadMain,
  on,
  lastEnd,
  until,
  untilEnded,
  desk,
  fakeClient,
} = require("./fixtures/main-harness");
const { inputMethods } = require("../app/lease");

const app = path.join(__dirname, "../app");
function sources(dir = app) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sources(full);
    return entry.name.endsWith(".js") ? [full] : [];
  });
}
const relative = (file) => path.relative(app, file).split(path.sep).join("/");
const read = (name) => fs.readFileSync(path.join(app, name), "utf8");

test("only main.js and the CLI load a desktop driver, and each hands it to the lease", () => {
  // Files that require this one module of app/, by its resolved path.
  const loads = (module) =>
    sources()
      .filter((file) =>
        [
          ...fs
            .readFileSync(file, "utf8")
            .matchAll(/require\(\s*["'](\.[^"']*)["']\s*\)/g),
        ].some(
          ([, name]) =>
            path.resolve(path.dirname(file), name).replace(/\.js$/, "") ===
            path.join(app, module),
        ),
      )
      .map(relative)
      .sort();
  const mention = (pattern) =>
    sources()
      .filter((file) => pattern.test(fs.readFileSync(file, "utf8")))
      .map(relative)
      .sort();
  // A new file here is a new way to send input: route it through the lease.
  assert.deepEqual(loads("native"), ["headless/cli.js", "main.js"]);
  assert.deepEqual(loads("linux"), [
    "headless/capture.js",
    "headless/cli.js",
    "main.js",
  ]);
  // Files that load the native bridge themselves. Only the driver binds a
  // function that sends input or moves a window; the others only read.
  const native = mention(/require\(\s*["']koffi["']\s*\)/);
  assert.deepEqual(native, [
    "controls/front.js",
    "controls/mac.js",
    "headless/capture.js",
    "native.js",
    "windows-apps.js",
  ]);
  const sends =
    /\b(?:SendInput|SetCursorPos|SetForegroundWindow|ClipCursor|ShowWindow(?:Async)?|SetWindowPos|BringWindowToTop|SwitchToThisWindow|SetFocus|SetActiveWindow|AllowSetForegroundWindow|keybd_event|mouse_event|PostMessage\w*|SendMessage\w*|CGEventPost\w*|CGWarpMouseCursorPosition|CGEventCreateKeyboardEvent|CGEventCreateMouseEvent|CGEventCreateScrollWheelEvent\w*|AXUIElementPerformAction|AXUIElementSetAttributeValue)\b/;
  // The macOS controls worker presses a button the way the Windows helper
  // does, only for the guard's press, which asserts the live lease first.
  const allowed = {
    "controls/mac.js": /int AXUIElementPerformAction\(void \*, void \*\)/g,
  };
  for (const file of native.filter((name) => name !== "native.js"))
    assert.doesNotMatch(
      read(file)
        // Comments may name a function; code may not.
        .replace(/^\s*\/\/.*$/gm, "")
        .replace(allowed[file] ?? /$^/, ""),
      sends,
      file,
    );
  // The keyboard helper only asks where keys would go.
  assert.deepEqual(mention(/\bcreateKeys\b/), [
    "controls/platform.js",
    "controls/windows.js",
  ]);
  // The capture helper reads the pointer and the monitor, nothing else.
  const capture = read("headless/capture.js");
  const used = [...capture.matchAll(/\bdriver\.(\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(used)].sort(), ["cursor", "monitor"]);
});

test("main.js never calls an input method of the plain driver", () => {
  const main = read("main.js");
  // The raw driver is named twice: where it is loaded and where the lease
  // takes it.
  assert.equal(main.match(/\bdesktopDriver\b/g).length, 2);
  assert.match(
    main,
    /const desktopDriver = linux\s*\?\s*require\("\.\/linux"\)\.linux\(\)\s*:\s*require\("\.\/native"\);/,
  );
  assert.match(main, /createLease\(\{\s*driver: desktopDriver,/);
  assert.match(main, /const driver = inputLease\.view;/);
  const names = inputMethods.join("|");
  const direct = new RegExp(`\\bdriver\\.(?:${names})\\b`, "g");
  assert.deepEqual(main.match(direct), null);
  assert.deepEqual(main.match(/\bdriver\[/g), null);
  // Helpers that send input get the lease's own driver.
  assert.match(main, /typeWindowsText\(\s*s\.text,\s*input,/);
  assert.doesNotMatch(main, /new Pointer\(\{\s*driver\s*[,}]/);
  // The guard's own button press counts as input: it needs the live lease.
  assert.match(main, /const onInput = \(\) => \{\s*input\.assert\(\);/);
  // Giving the keyboard back from Aether's own bar is a brief lease too.
  assert.match(main, /letGo\(bar, previous, input\.focus\)/);
  assert.match(main, /letGo\(bar, previous, \(target\) => \{[^}]*input\.focus/);
});

test("the emergency stop, quit and a crash revoke the lease before anything else", () => {
  const main = read("main.js");
  assert.match(
    main,
    /function emergencyStop\(\) \{\s*(?:\/\/[^\n]*\n\s*)*inputLease\.revoke\("emergency"\);/,
  );
  assert.match(
    main,
    /app\.on\("will-quit", \(\) => \{\s*(?:\/\/[^\n]*\n\s*)*quietly\(\(\) => inputLease\.revoke\("quit"\)\);/,
  );
  assert.match(
    main,
    /process\.on\("uncaughtExceptionMonitor", \(\) =>\s*quietly\(\(\) => inputLease\.revoke\("crash"\)\),?\s*\);/,
  );
  assert.match(
    main,
    /process\.on\("exit", \(\) => quietly\(\(\) => inputLease\.revoke\("exit"\)\)\);/,
  );
  // A new epoch (a new request, Stop, a display change) ends the old holder.
  assert.match(
    main,
    /function cancel\(\) \{[\s\S]*?epoch\+\+;\s*inputLease\.revoke\("epoch"\);/,
  );
});

test("the CLI sends input only through a lease of its own", () => {
  const cli = read("headless/cli.js");
  assert.match(cli, /createLease\(\{ driver \}\)/);
  assert.match(cli, /return input\[method\]\(\.\.\.args\);/);
  assert.doesNotMatch(cli, /return driver\[method\]\(\.\.\.args\);/);
});

// A Windows desktop that counts the releases of held keys and buttons.
function windowsDesk(extra = {}) {
  const driver = desk(extra);
  driver.log.order = [];
  driver.releaseHeld = () => driver.log.order.push("release");
  driver.unpin = () => driver.log.order.push("unpin");
  return driver;
}
const releases = (driver) =>
  driver.log.order.filter((name) => name === "release").length;

test("a person's command holds the lease while it sends, then lets go", async (t) => {
  const driver = windowsDesk();
  const main = loadMain(t, { platform: "win32", driver });
  const seen = [];
  driver.scroll = async (dy) => {
    seen.push(main.inside.inputLease.state());
    driver.log.scrolls.push(dy);
  };
  await main.command("scroll down");
  assert.deepEqual(driver.log.scrolls, [600]);
  assert.equal(seen[0].held, true);
  assert.equal(main.inside.inputLease.state().held, false);
  assert.ok(releases(driver) >= 1);
});

// On Windows typing only holds a batch back (D31, test/keep-going.test.js). A
// click while Aether types is a takeover.
test("a takeover mid-batch lets go at once, pauses and sends nothing more", async (t) => {
  let clicks = 0;
  const driver = windowsDesk({ clicks: () => clicks });
  driver.type = async (text) => {
    driver.log.typed.push(text);
    clicks++;
  };
  const main = loadMain(t, {
    platform: "win32",
    driver,
    client: fakeClient((client) =>
      client.act([
        { action: "type", text: "hello" },
        { action: "scroll", dy: 300 },
      ]),
    ),
  });
  main.command("Say hello and look further down the page");
  await untilEnded(main);
  assert.deepEqual(driver.log.typed, ["h"]);
  assert.deepEqual(driver.log.scrolls, []);
  assert.equal(lastEnd(main).kind, "paused");
  assert.equal(main.inside.inputLease.state().held, false);
  assert.ok(releases(driver) >= 1);
  assert.equal(main.inside.tasks.current.status, "PAUSED");
});

for (const [why, end] of [
  ["Stop", (main) => main.send("stop")],
  ["the emergency stop", (main) => main.hooks.emergencyStop()],
  ["quit", (main) => main.appEvents.emit("will-quit")],
])
  test(`${why} mid-batch lets go of held keys and sends nothing more`, async (t) => {
    const driver = windowsDesk();
    let main;
    let during;
    driver.scroll = async (dy) => {
      driver.log.scrolls.push(dy);
      const before = releases(driver);
      end(main);
      during = {
        released: releases(driver) - before,
        held: main.inside.inputLease.state().held,
      };
    };
    main = loadMain(t, {
      platform: "win32",
      driver,
      client: fakeClient((client) =>
        client.act([
          { action: "scroll", dy: 300 },
          { action: "scroll", dy: -300 },
        ]),
      ),
    });
    main.command("Look further down the page");
    await until(() => during);
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepEqual(driver.log.scrolls, [300]);
    // Let go of in the same tick as the stop, before the step returned.
    assert.ok(during.released >= 1);
    assert.equal(during.held, false);
  });

test("the emergency stop lets go of held keys before anything else", async (t) => {
  const driver = windowsDesk();
  const main = loadMain(t, { platform: "win32", driver });
  const cancel = main.claude.instance.cancel.bind(main.claude.instance);
  main.claude.instance.cancel = () => {
    driver.log.order.push("claude");
    cancel();
  };
  main.hooks.emergencyStop();
  assert.deepEqual(driver.log.order.slice(0, 2), ["release", "unpin"]);
  assert.ok(driver.log.order.indexOf("claude") > 0);
});

test("a step that throws ends the lease and lets go of held keys", async (t) => {
  const driver = windowsDesk();
  driver.scroll = async () => {
    throw Error("Windows blocked input to this window.");
  };
  const main = loadMain(t, { platform: "win32", driver });
  await main.command("scroll down");
  assert.equal(main.inside.inputLease.state().held, false);
  assert.ok(releases(driver) >= 1);
});

test("a second requester can't take the lease while a batch holds it", async (t) => {
  const driver = windowsDesk();
  let resume;
  const holding = new Promise((resolve) => (resume = resolve));
  let attempt;
  driver.scroll = async (dy) => {
    driver.log.scrolls.push(dy);
    try {
      main.inside.inputLease.tryAcquire({ purpose: "another" });
      attempt = "granted";
    } catch (error) {
      attempt = error.code;
    }
    await holding;
  };
  const main = loadMain(t, { platform: "win32", driver });
  const first = main.command("scroll down");
  await until(() => attempt);
  assert.equal(attempt, "held");
  await assert.rejects(
    main.inside.runBatch([{ action: "scroll", dy: 100 }], true, undefined, {
      own: true,
    }),
  );
  assert.equal(main.inside.inputLease.state().held, true);
  resume();
  await first;
  assert.deepEqual(driver.log.scrolls, [600]);
});

test("a batch that must wait says why, and Stop during the wait sends nothing", async (t) => {
  const driver = windowsDesk({ typing: () => true });
  const main = loadMain(t, { platform: "win32", driver });
  const pending = main.inside.runBatch(
    [{ action: "scroll", dy: 100 }],
    true,
    undefined,
    { own: true, wait: true },
  );
  await until(() =>
    on(main.sent, "ui").some(
      ([name, text]) =>
        name === "status" && text === "Waiting until you stop typing…",
    ),
  );
  assert.equal(main.inside.inputLease.state().waiting, true);
  main.send("stop");
  await assert.rejects(pending);
  assert.deepEqual(driver.log.scrolls, []);
  assert.equal(main.inside.inputLease.state().held, false);
  assert.equal(main.inside.inputLease.state().waiting, false);
});

test("a batch that waited runs once the person is done", async (t) => {
  let typing = true;
  const driver = windowsDesk({ typing: () => typing });
  const main = loadMain(t, { platform: "win32", driver });
  const pending = main.inside.runBatch(
    [{ action: "scroll", dy: 100 }],
    true,
    undefined,
    { own: true, wait: true },
  );
  await until(() => main.inside.inputLease.state().waiting);
  typing = false;
  await pending;
  assert.deepEqual(driver.log.scrolls, [100]);
  assert.equal(main.inside.inputLease.state().held, false);
});

test("a full-screen app never holds back the person's own request", async (t) => {
  // The ui-state and task-wiring tests hold the rest of the old behaviour:
  // a full-screen app never prevents a requested command.
  const driver = windowsDesk({ fullScreen: () => true });
  const main = loadMain(t, { platform: "win32", driver });
  await main.command("scroll down");
  assert.deepEqual(driver.log.scrolls, [600]);
  assert.equal(
    on(main.sent, "ui").some(
      ([name, text]) => name === "status" && /^Waiting until/.test(text ?? ""),
    ),
    false,
  );
});

// A click borrows the person's pointer: move, pin, click, unpin, move back.
function borrowDesk(during) {
  const order = [];
  const state = { touched: false };
  const driver = desk({ typing: () => state.touched });
  driver.releaseHeld = () => order.push("release");
  driver.unpin = () => order.push("unpin");
  driver.pin = () => {
    order.push("pin");
    during(state);
  };
  driver.move = async () => order.push("move");
  driver.click = async () => order.push("click");
  return { driver, order: () => order.filter((name) => name !== "release") };
}

test("a key held inside a borrowed click puts the pointer back at once, and the click goes out later, once", async (t) => {
  let hand;
  const { driver, order } = borrowDesk((state) => {
    if (hand) return;
    hand = state;
    state.touched = true;
  });
  const main = loadMain(t, {
    platform: "win32",
    driver,
    client: fakeClient((client) =>
      client.act([{ action: "click", x: 500, y: 500 }]),
    ),
  });
  main.command("Click the middle");
  await until(() =>
    on(main.sent, "ui").some(
      ([name, text]) =>
        name === "status" && text === "Waiting until you stop typing…",
    ),
  );
  // The lease is still live while the borrow unwinds: one move puts the
  // person's pointer back where their hand left it (LEASE-4), and it isn't
  // held in place while Aether waits (D31).
  assert.deepEqual(order(), ["move", "pin", "unpin", "move"]);
  hand.touched = false;
  await untilEnded(main);
  // The second move is because this fake pointer never arrives.
  assert.deepEqual(order().slice(4), [
    "move",
    "pin",
    "move",
    "click",
    "unpin",
    "move",
  ]);
  assert.equal(main.inside.inputLease.state().held, false);
});

for (const [why, end] of [
  ["Stop", (main) => main.send("stop")],
  ["the emergency stop", (main) => main.hooks.emergencyStop()],
])
  test(`${why} inside a borrowed click leaves the pointer where it is`, async (t) => {
    let main;
    const { driver, order } = borrowDesk(() => end(main));
    main = loadMain(t, {
      platform: "win32",
      driver,
      client: fakeClient((client) =>
        client.act([{ action: "click", x: 500, y: 500 }]),
      ),
    });
    main.command("Click the middle");
    await untilEnded(main);
    await new Promise((resolve) => setTimeout(resolve, 50));
    // The lease ended first, so the pin is freed and nothing more is sent,
    // not even the move back (LEASE-4).
    assert.deepEqual(order(), ["move", "pin", "unpin"]);
    assert.equal(main.inside.inputLease.state().held, false);
  });

// While someone else holds the lease the bar can't give the keyboard back.
// That is never silent: the hand-back is tried again, and a request that
// needs the keyboard pauses instead of going on.
test("a hand-back refused by the lease is kept for the next try", async (t) => {
  const driver = windowsDesk();
  const focused = [];
  driver.focus = (target) => (focused.push(target), true);
  const main = loadMain(t, { platform: "win32", driver });
  main.bar.focused = true;
  main.bar.blur = () => {};
  main.inside.setHolding(true);
  const other = main.inside.inputLease.tryAcquire({ purpose: "other" });
  main.inside.handBack();
  assert.equal(main.inside.holding(), true);
  other.release("finished");
  main.inside.handBack();
  assert.equal(main.inside.holding(), false);
});

test("a release refused by the lease pauses instead of carrying on", async (t) => {
  const driver = windowsDesk();
  driver.focus = () => true;
  const main = loadMain(t, { platform: "win32", driver });
  main.bar.focused = true;
  main.bar.blur = () => {};
  const other = main.inside.inputLease.tryAcquire({ purpose: "other" });
  await assert.rejects(main.inside.release(), {
    message: "Paused · Another action is pending.",
  });
  other.release("finished");
  const result = await main.inside.release();
  assert.equal(typeof result.forced, "boolean");
});

// Every last-moment check needs the live lease, so a lease that ended
// without a new epoch (an uncaught error) stops input that doesn't go
// through the driver, such as opening an app.
test("a lease that ended mid-batch stops the next step, even an open", async (t) => {
  const launched = [];
  let main;
  const driver = desk({
    launch: async (name) => launched.push(name),
  });
  driver.scroll = async (dy) => {
    driver.log.scrolls.push(dy);
    main.inside.inputLease.revoke("crash");
  };
  main = loadMain(t, {
    driver,
    client: fakeClient((client) =>
      client.act([
        { action: "scroll", dy: 300 },
        { action: "open", text: "notepad" },
      ]),
    ),
  });
  main.command("Scroll, then open Notepad");
  await untilEnded(main);
  assert.deepEqual(driver.log.scrolls, [300]);
  assert.deepEqual(launched, []);
});
