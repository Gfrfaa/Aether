// D32: on Windows a held key, typing or one of Aether's own windows never ends
// a task. Aether waits just before its next input, says what for, and then looks
// at everything again. A key that is stuck is left out. The real main process
// runs here, with a fake desktop and a fake AI.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadMain,
  on,
  lastEnd,
  until,
  untilEnded,
  desk,
  fakeClient,
} = require("./fixtures/main-harness");
const input = require("../app/input-guard");

const [A, SHIFT, CTRL, ENTER, RIGHT, WIN] = [65, 16, 17, 13, 0x27, 91];
// A desktop with a keyboard read the way app/native.js reads it. `fast` makes
// the seconds that a stuck key takes pass sooner.
function keyboardDesk(extra = {}, fast = 5) {
  const down = new Set();
  const held = (key) => (down.has(key) ? -32768 : 0);
  const keyboard = input.watchKeys(held, {
    now: () => performance.now() * fast,
  });
  const release = { look: keyboard.holding };
  const driver = desk({
    typing: () => keyboard.holding().length > 0,
    heldKeys: keyboard.holding,
    strokes: input.countStrokes(held, keyboard.down),
    jumps: input.countStrokes(held, keyboard.last, { counts: input.movesAway }),
    clicks: () => driver.handClicks,
    enterHeld: () => held(ENTER) < 0,
    waitForEnterRelease: (options) =>
      input.waitForEnterRelease(held, { ...release, ...options }),
    waitForApprovalRelease: (options) =>
      input.waitForApprovalRelease(held, { ...release, ...options }),
    ...extra,
  });
  return Object.assign(driver, { down, handClicks: 0 });
}
const windows = (t, options) => loadMain(t, { platform: "win32", ...options });
const statuses = (main) =>
  on(main.sent, "ui")
    .filter(([name]) => name === "status")
    .map(([, text]) => text);
const waiting = (main, words) => until(() => statuses(main).includes(words));
const forTyping = "Waiting until you stop typing…";
const forApp = "Waiting until you go back to your app…";
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const steps = (...list) => fakeClient((client) => client.act(list));
const typed = (driver) => driver.log.typed.join("");
const type = { action: "type", text: "hello" };
const scroll = { action: "scroll", dy: 300 };

test("the owner's case: a key that is down all the time, and every command still finishes", async (t) => {
  const driver = keyboardDesk();
  driver.down.add(RIGHT);
  const main = windows(t, {
    driver,
    client: steps(scroll, type),
  });
  // Sent with Enter, the way they do it.
  driver.down.add(ENTER);
  setTimeout(() => driver.down.delete(ENTER), 60);
  await main.command("scroll down");
  assert.deepEqual(driver.log.scrolls, [600]);
  assert.equal(lastEnd(main).kind, "done");
  main.command("Fill in my name");
  await untilEnded(main, 2);
  assert.deepEqual(driver.log.scrolls, [600, 300]);
  assert.equal(typed(driver), "hello");
  await main.command("zoom in");
  assert.deepEqual(driver.log.pressed, ["primary+="]);
  assert.doesNotMatch(JSON.stringify(main.sent), /took over/);
});

test("while the AI thinks, typing, a held key and the bar end nothing", async (t) => {
  const driver = keyboardDesk({}, 1);
  const thinking = Promise.withResolvers();
  const main = windows(t, {
    driver,
    client: fakeClient(async (client) => {
      client.arm();
      await thinking.promise;
      return client.act([scroll]);
    }),
  });
  main.command("Look further down");
  await until(() => main.inside.now().busy);
  for (const [begin, end] of [
    [() => driver.down.add(A), () => driver.down.delete(A)],
    [() => driver.down.add(CTRL), () => driver.down.delete(CTRL)],
    [() => (main.bar.focused = true), () => (main.bar.focused = false)],
  ]) {
    begin();
    await pause(150);
    end();
  }
  assert.equal(lastEnd(main), undefined);
  assert.ok(!statuses(main).some((text) => /^Waiting/.test(text)));
  thinking.resolve();
  await untilEnded(main);
  assert.deepEqual(driver.log.scrolls, [300]);
});

for (const [name, key, words] of [
  ["a letter", A, forTyping],
  ["Ctrl", CTRL, "Waiting until you let go of Ctrl…"],
  ["Shift", SHIFT, "Waiting until you let go of Shift…"],
  ["Alt", 18, "Waiting until you let go of Alt…"],
  ["the Windows key", WIN, "Waiting until you let go of the Windows key…"],
])
  test(`${name} held just before input holds it back, and nothing is sent twice`, async (t) => {
    const driver = keyboardDesk({}, 1);
    const main = windows(t, { driver, client: steps(scroll, type) });
    driver.down.add(key);
    main.command("Fill in my name");
    await waiting(main, words);
    await pause(300);
    assert.deepEqual([driver.log.scrolls, driver.log.typed], [[], []]);
    assert.equal(lastEnd(main), undefined);
    driver.down.delete(key);
    const began = performance.now();
    await untilEnded(main);
    assert.ok(performance.now() - began >= 400, "a quiet time first");
    assert.equal(typed(driver), "hello");
    assert.deepEqual(driver.log.scrolls, [300]);
  });

test("a held Ctrl, Shift, Alt or Windows key never counts as stuck", () => {
  let now = 0;
  const down = new Set([SHIFT, 0xa0, CTRL, 18, WIN, RIGHT]);
  const keyboard = input.watchKeys((key) => (down.has(key) ? -32768 : 0), {
    now: () => now,
    every: () => () => {},
  });
  assert.ok(keyboard.holding().includes(RIGHT));
  for (; now < 60_000; now += 100) keyboard.down();
  assert.deepEqual(
    new Set(keyboard.holding()),
    new Set([SHIFT, 0xa0, CTRL, 18, WIN]),
  );
});

test("a key is stuck only without a break, whatever auto-repeat adds, until it is let go", () => {
  let now = 0,
    running = 0;
  const down = new Set();
  // Auto-repeat sets the low bit, "pressed since the last look", again and again.
  const keyboard = input.watchKeys((key) => (down.has(key) ? -32767 : 1), {
    now: () => now,
    every: () => (running++, () => running--),
  });
  const pass = (ms) => {
    for (let i = 0; i < ms; i += 100) {
      now += 100;
      keyboard.down();
    }
  };
  assert.deepEqual(keyboard.holding(), []);
  assert.equal(running, 0);
  down.add(RIGHT);
  pass(2900);
  assert.deepEqual(keyboard.holding(), [RIGHT]);
  pass(200);
  assert.deepEqual(keyboard.holding(), []);
  // It keeps looking by itself while a key is down, and only then.
  assert.equal(running, 1);
  // Another key is still the person's.
  down.add(A);
  assert.deepEqual(keyboard.holding(), [A]);
  // Let go of once, it counts again from the start.
  down.clear();
  pass(100);
  assert.equal(running, 0);
  down.add(RIGHT);
  pass(1000);
  assert.deepEqual(keyboard.holding(), [RIGHT]);
  // Nobody looked for a while, so it may have been let go in between.
  now += 5000;
  assert.deepEqual(keyboard.holding(), [RIGHT]);
});

for (const [name, end] of [
  ["Stop", (main) => main.send("stop")],
  [
    "Escape",
    (main) => {
      main.shortcuts.held.get("Escape")();
    },
  ],
  ["the emergency stop", (main) => main.hooks.emergencyStop()],
  ["quit", (main) => main.appEvents.emit("will-quit")],
  [
    "Disconnect",
    (main) => {
      main.inside.setConfig({ provider: "claude" });
      return main.invoke("disconnectClaude");
    },
  ],
])
  test(`${name} ends the wait at once`, async (t) => {
    const driver = keyboardDesk({}, 1);
    let asked = 0;
    const main = windows(t, {
      driver,
      escape: true,
      client: fakeClient((client) =>
        ++asked === 1 ? client.act([type]) : "An answer.",
      ),
    });
    driver.down.add(CTRL);
    main.command("Fill in my name");
    await waiting(main, "Waiting until you let go of Ctrl…");
    assert.equal(main.inside.inputLease.state().held, true);
    end(main);
    assert.equal(main.inside.inputLease.state().held, false);
    const said = statuses(main).length;
    driver.down.clear();
    await pause(600);
    assert.equal(typed(driver), "");
    // The old wait has nothing more to say.
    assert.ok(!statuses(main).slice(said).includes("Typing"));
  });

test("a new typed request doesn't end the wait: it comes after (QUEUE-1)", async (t) => {
  const driver = keyboardDesk({}, 1);
  let asked = 0;
  const main = windows(t, {
    driver,
    client: fakeClient((client) =>
      ++asked === 1 ? client.act([type]) : "An answer.",
    ),
  });
  driver.down.add(CTRL);
  main.command("Fill in my name");
  await waiting(main, "Waiting until you let go of Ctrl…");
  main.command("What is this?");
  await pause(100);
  assert.equal(main.inside.inputLease.state().held, true);
  assert.equal(asked, 1);
  driver.down.clear();
  await untilEnded(main, 2);
  assert.equal(typed(driver), "hello");
  assert.equal(asked, 2);
});

test("one of Aether's own windows holds input back, and another app afterwards gets nothing", async (t) => {
  for (const other of [false, true]) {
    let front = "window";
    const driver = keyboardDesk({ active: () => front });
    const main = windows(t, {
      driver,
      client: fakeClient(async (client) => {
        await client.act([scroll]);
        main.bar.focused = true;
        front = "bar";
        return client.act([scroll, { action: "press", text: "tab" }]);
      }),
    });
    const reviews = [];
    main.hooks.visibility.review = (visible) => reviews.push(visible);
    main.command("Look further down");
    await waiting(main, forApp);
    await pause(100);
    assert.deepEqual(driver.log.scrolls, [300]);
    // The bar shows while it waits, so the words and Stop can be seen.
    assert.deepEqual(reviews, [true]);
    main.bar.focused = false;
    if (other) {
      front = "another app";
      await pause(600);
      assert.deepEqual([driver.log.scrolls, driver.log.pressed], [[300], []]);
      assert.equal(lastEnd(main), undefined);
    }
    front = "window";
    await untilEnded(main);
    assert.deepEqual(reviews.slice(0, 2), [true, false]);
    assert.deepEqual(driver.log.scrolls, [300, 300]);
    assert.deepEqual(driver.log.pressed, ["tab"]);
  }
});

test("a window that changed during the wait gets nothing, and the step goes on once theirs is back", async (t) => {
  let front = "window",
    open = true;
  const driver = keyboardDesk(
    { active: () => front, exists: (window) => window !== "window" || open },
    1,
  );
  const main = windows(t, { driver, client: steps(scroll) });
  driver.down.add(A);
  main.command("Look further down");
  await waiting(main, forTyping);
  front = "another app";
  driver.down.clear();
  await waiting(main, forApp);
  await pause(600);
  assert.deepEqual(driver.log.scrolls, []);
  front = "window";
  await untilEnded(main);
  assert.deepEqual(driver.log.scrolls, [300]);
  // A window that was closed never comes back.
  driver.down.add(A);
  main.command("Look further down");
  await until(() => statuses(main).at(-1) === forTyping);
  front = "another app";
  open = false;
  driver.down.clear();
  await untilEnded(main, 2);
  assert.deepEqual(driver.log.scrolls, [300]);
  assert.equal(lastEnd(main).notice.text, "The target changed. Ask again.");
});

test("an app to leave alone that is in front after the wait gets nothing", async (t) => {
  let app = { id: "notepad.exe", name: "notepad" };
  const driver = keyboardDesk({}, 1);
  const main = windows(t, {
    driver,
    front: () => app,
    client: steps(scroll),
  });
  driver.down.add(A);
  main.command("Look further down");
  await waiting(main, forTyping);
  app = { id: "KeePass.exe", name: "KeePass" };
  driver.down.clear();
  await untilEnded(main);
  assert.deepEqual(driver.log.scrolls, []);
  assert.equal(lastEnd(main).notice.title, "This app is protected");
});

test("a screen that changed during the wait gets no text", async (t) => {
  const driver = keyboardDesk({}, 1);
  const main = windows(t, { driver, client: steps(type) });
  let picture = "frame";
  main.guard.read = async () => picture;
  let begin;
  const { before } = main.guard;
  main.guard.before = async function (...args) {
    const result = await before.apply(this, args);
    begin ??= driver.down.add(A);
    return result;
  };
  main.command("Fill in my name");
  await waiting(main, forTyping);
  picture = "something else";
  driver.down.clear();
  await untilEnded(main);
  assert.equal(typed(driver), "");
  assert.equal(lastEnd(main).notice.text, "The target changed. Ask again.");
});

// Aether is at the second letter when the person presses a key.
const midText = (change = {}) => {
  const state = { field: "name", named: true };
  const driver = keyboardDesk({}, 1);
  driver.type = async (text) => {
    driver.log.typed.push(text);
    if (driver.log.typed.length === 2) driver.down.add(A);
  };
  return Object.assign(state, change, { driver });
};
const focusOf = (state) => async () => ({
  window: "window",
  frame: { x: 0, y: 0, width: 1000, height: 800 },
  field: state.named
    ? { id: state.field, x: 100, y: 100, width: 200, height: 40 }
    : null,
});
for (const [name, during, goesOn] of [
  ["the same box", () => {}, true],
  ["another box", (state) => (state.field = "address"), false],
  ["a box the app doesn't name", (state) => (state.named = false), false],
  ["a click", (state) => state.driver.handClicks++, false],
])
  test(`a key in the middle of a text: ${name}`, async (t) => {
    const state = midText();
    const { driver } = state;
    const main = windows(t, { driver, client: steps(type) });
    main.helpers.focus = focusOf(state);
    main.command("Fill in my name");
    await waiting(main, forTyping);
    await pause(100);
    assert.equal(typed(driver), "he");
    during(state);
    driver.down.clear();
    await untilEnded(main);
    // The rest once, or nothing more. Never the first letters again.
    assert.equal(typed(driver), goesOn ? "hello" : "he");
    if (name === "a click") assert.equal(lastEnd(main).kind, "paused");
    else if (!goesOn)
      assert.equal(lastEnd(main).notice.text, "The target changed. Ask again.");
  });

test("a held mouse button waits as long as it takes, instead of ending the click", async (t) => {
  let pressing = true;
  const driver = keyboardDesk({ pressing: () => pressing });
  const main = windows(t, {
    driver,
    client: steps({ action: "click", x: 500, y: 500 }),
  });
  main.command("Click the middle");
  await waiting(main, "Waiting until you let go of the mouse…");
  assert.deepEqual(driver.log.clicks, []);
  pressing = false;
  await untilEnded(main);
  assert.equal(driver.log.clicks.length, 1);
});

test("a wait after the question asks nothing twice, and a no stays a no", async (t) => {
  for (const answer of [true, false]) {
    const driver = keyboardDesk({}, 1);
    const main = windows(t, {
      driver,
      client: steps(type),
      approve: async () => {
        driver.down.add(CTRL);
        setTimeout(() => driver.down.clear(), 300);
        return answer;
      },
    });
    main.inside.setConfig({ reviewMode: "all" });
    main.command("Fill in my name");
    if (answer) await untilEnded(main);
    else await until(() => !main.inside.now().busy);
    assert.deepEqual(main.approvals, ["type"]);
    assert.equal(typed(driver), answer ? "hello" : "");
  }
});

test("a yes counts for the window it was given in, once the question is gone", async (t) => {
  for (const [next, text] of [
    ["window", "hello"],
    ["another app", ""],
  ]) {
    let front = "window";
    const driver = keyboardDesk({ active: () => front }, 1);
    const main = windows(t, {
      driver,
      client: steps(type),
      approve: async () => {
        front = "the question";
        setTimeout(() => (front = next), 200);
        return true;
      },
    });
    main.inside.setConfig({ reviewMode: "all" });
    main.command("Fill in my name");
    await untilEnded(main);
    assert.equal(typed(driver), text);
    if (!text)
      assert.equal(lastEnd(main).notice.text, "The target changed. Ask again.");
  }
});

test("a step nobody was asked about is asked when autonomous mode ended during the wait", async (t) => {
  for (const ends of [true, false]) {
    const driver = keyboardDesk({}, 1);
    const main = windows(t, { driver, client: steps(type) });
    main.inside.setConfig({ reviewMode: "all" });
    main.command("autonomous 30m");
    const { approve } = main.guard;
    let once;
    main.guard.approve = async (proposal) => {
      const answer = await approve(proposal);
      once ??= driver.down.add(CTRL);
      return answer;
    };
    main.command("Fill in my name");
    await waiting(main, "Waiting until you let go of Ctrl…");
    assert.deepEqual(main.approvals, []);
    if (ends) main.inside.autonomy.stop("time");
    driver.down.clear();
    await until(() => typed(driver) === "hello");
    assert.deepEqual(main.approvals, ends ? ["type"] : []);
  }
});

test("a button the app presses itself waits too, and is pressed once", async (t) => {
  const driver = keyboardDesk({}, 1);
  const presses = [];
  const button = {
    id: "1",
    name: "Save",
    role: "button",
    x: 450,
    y: 360,
    width: 100,
    height: 80,
  };
  let once;
  const access = {
    warm() {},
    close() {},
    dispose() {},
    async run(method, options) {
      if (method === "snapshot") return { window: "7", controls: [button] };
      if (method === "matches") return true;
      if (method !== "press") return null;
      // Right before the press, the way app/controls/windows.js asks.
      once ??= driver.down.add(A);
      try {
        await options.check();
      } catch {
        return false;
      }
      presses.push("Save");
      return true;
    },
  };
  const main = windows(t, {
    driver,
    access,
    client: fakeClient(async (client) => {
      await client.observe("frame");
      return client.act([{ action: "click", x: 500, y: 500 }]);
    }),
  });
  main.command("Save it");
  await waiting(main, forTyping);
  assert.deepEqual(presses, []);
  driver.down.clear();
  await untilEnded(main);
  assert.deepEqual([presses, driver.log.clicks], [["Save"], []]);
});

// A click that worked, then a key of theirs: the text isn't sent blind, and the
// task isn't ended either. Claude looks again and goes on.
test("a key right after Claude's click makes it look again, not stop", async (t) => {
  let strokes = 0,
    clicks = 0;
  // Also when nothing can be seen after the click, as in a box that had the
  // keyboard already, but the app says that it worked. When nobody can say,
  // Claude looks again after a harmless click (L3), with or without a key of
  // theirs. The text after it that nobody can confirm either still asks.
  for (const [what, shows, sure] of [
    ["key", true],
    ["key", false, true],
    ["key", false],
    ["nothing", false],
    ["click", true],
  ]) {
    const driver = desk({ strokes: () => strokes, clicks: () => clicks });
    driver.click = async (place) => {
      driver.log.clicks.push(place);
      clicks++; // Windows counts Aether's own click too.
      setTimeout(
        () => (what === "key" ? strokes++ : what === "click" ? clicks++ : 0),
        20,
      );
    };
    const picture = () =>
      "data:image/jpeg;base64,AAA" + (shows ? driver.log.clicks.length : 0);
    const main = windows(t, {
      driver,
      media: picture,
      request: (_input, _options, round) => ({
        answer: "Done",
        sawScreen: true,
        steps: [
          [
            { action: "click", x: 500, y: 500, effect: "none" },
            { action: "type", text: "early", effect: "none" },
          ],
          [{ action: "type", text: "hello", effect: "none" }],
          [],
        ][Math.min(round - 1, 2)],
      }),
    });
    main.claude.instance.imageVerified = true;
    if (sure) main.inside.setVerify(async () => ({ verdict: "verified" }));
    main.inside.setConfig({ provider: "claude" });
    main.guard.read = async () => picture();
    main.guard.delay = pause;
    main.command("Say hello there");
    await untilEnded(main);
    assert.equal(driver.log.clicks.length, 1);
    if (what !== "click" && !shows && !sure) {
      assert.equal(lastEnd(main).notice.id, "unsure");
      assert.equal(typed(driver), "hello");
      continue;
    }
    assert.equal(typed(driver), what === "key" ? "hello" : "");
    if (what === "click")
      assert.equal(lastEnd(main).notice.text, "The target changed. Ask again.");
  }
});

test("a stuck key doesn't hold back a task from the queue", async (t) => {
  const held = Promise.withResolvers();
  const driver = keyboardDesk();
  driver.scroll = async (dy) => {
    driver.log.scrolls.push(dy);
    if (driver.log.scrolls.length === 1) await held.promise;
  };
  const main = windows(t, { driver });
  driver.down.add(RIGHT);
  const first = main.command("scroll down");
  await until(() => driver.log.scrolls.length === 1);
  main.command("scroll up");
  held.resolve();
  await first;
  await until(() => driver.log.scrolls.length === 2);
  assert.deepEqual(driver.log.scrolls, [600, -600]);
});

test("asking for something else gives the keyboard back, so the task in front goes on", async (t) => {
  let front = "window";
  const driver = keyboardDesk({
    active: () => front,
    focus(window) {
      front = window;
      main.bar.focused = false;
      return 1;
    },
  });
  const main = windows(t, { driver });
  main.bar.blur = () => {};
  main.bar.focus = () => {
    main.bar.focused = true;
    front = "bar";
  };
  driver.scroll = async (dy) => {
    driver.log.scrolls.push(dy);
    // They open the bar in the middle of the workflow.
    if (driver.log.scrolls.length === 1) await main.inside.show();
  };
  main.guard.read = async () => "frame" + driver.log.scrolls.length;
  await main.command('save workflow twice ["scroll down","scroll down"]');
  const run = main.command("run workflow twice");
  await waiting(main, forApp);
  main.command("scroll up");
  await run;
  await until(() => driver.log.scrolls.length === 3);
  assert.deepEqual(driver.log.scrolls, [600, 600, -600]);
});

test("an approval shortcut's release ignores a stuck key, and nothing else", async () => {
  const run = async (keys, stuck) => {
    const down = new Set(keys);
    let elapsed = 0;
    const held = (key) => (down.has(key) ? -32768 : 0);
    return input.waitForApprovalRelease(held, {
      signal: new AbortController().signal,
      interrupted: () => false,
      now: () => elapsed,
      delay: async (ms) => {
        elapsed += ms;
        for (const key of [ENTER, SHIFT, CTRL]) down.delete(key);
      },
      ...(stuck && { look: () => [...down].filter((key) => key !== RIGHT) }),
    });
  };
  await run([ENTER, SHIFT, CTRL, RIGHT], true);
  await assert.rejects(run([ENTER, SHIFT, CTRL, RIGHT], false), /took control/);
  await assert.rejects(run([ENTER, SHIFT, CTRL, A], true), /took control/);
});

// The desktop has two apps, A and B, and Aether's keys and scrolls say which
// one got them.
function twoApps(extra = {}) {
  const state = { front: "A", field: "name", got: [] };
  const got = (what) => state.got.push([state.front, what]);
  state.driver = keyboardDesk(
    {
      active: () => state.front,
      type: async (text) => (got(text), state.onType?.()),
      press: async (text) => got(text),
      scroll: async (dy) => (got(dy), state.onScroll?.()),
      ...extra,
    },
    1,
  );
  state.app = async () => ({
    window: state.front,
    frame: { x: 0, y: 0, width: 1000, height: 800 },
    field: state.field
      ? { id: state.field, x: 100, y: 100, width: 200, height: 40 }
      : null,
  });
  return state;
}
const image = "data:image/jpeg;base64,AAA";
const looks = (...list) =>
  fakeClient(async (client) => {
    await client.observe(await client.frame());
    client.arm();
    return client.act(list);
  });
const press = (text) => ({ action: "press", text });
const letters = (app, text) => [...text].map((letter) => [app, letter]);
const TAB = 9,
  ALT = 18;
async function tap(driver, ...keys) {
  for (const key of keys) {
    driver.down.add(key);
    await pause(30);
  }
  driver.down.clear();
  await pause(30);
}

test("Alt+Tab while the AI thinks: the other app gets nothing, and the task goes on in its own", async (t) => {
  for (const list of [
    [press("primary+a"), type],
    [scroll],
    [type],
    [{ action: "click", x: 500, y: 500 }],
  ]) {
    const state = twoApps();
    const { driver } = state;
    const looked = Promise.withResolvers();
    // Whatever Aether sends shows.
    const picture = () => image + state.got.length;
    const thinking = Promise.withResolvers();
    const main = windows(t, {
      driver,
      media: picture,
      client: fakeClient(async (client) => {
        await client.observe(await client.frame());
        client.arm();
        looked.resolve();
        await thinking.promise;
        return client.act(list);
      }),
    });
    main.helpers.focus = state.app;
    main.guard.read = async () => picture();
    main.command("Fill in my name");
    await looked.promise;
    driver.down.add(ALT);
    await pause(30);
    driver.down.add(TAB);
    await pause(30);
    state.front = "B";
    driver.down.clear();
    thinking.resolve();
    await waiting(main, forApp);
    await pause(600);
    assert.deepEqual([state.got, driver.log.clicks], [[], []]);
    assert.equal(lastEnd(main), undefined);
    state.front = "A";
    await untilEnded(main);
    const expected = {
      press: [["A", "primary+a"], ...letters("A", "hello")],
      scroll: [["A", 300]],
      type: letters("A", "hello"),
      click: [],
    }[list[0].action];
    assert.deepEqual(state.got, expected);
    assert.equal(driver.log.clicks.length, list[0].action === "click" ? 1 : 0);
  }
});

test("a key that needs no question doesn't follow the person into another box", async (t) => {
  const state = twoApps();
  const { driver } = state;
  const main = windows(t, {
    driver,
    media: () => image,
    client: looks(press("primary+a"), type),
  });
  main.helpers.focus = state.app;
  main.guard.read = async () => image;
  driver.down.add(A);
  main.command("Fill in my name");
  await waiting(main, forTyping);
  state.field = "essay";
  driver.down.clear();
  await untilEnded(main);
  assert.deepEqual(state.got, []);
  assert.equal(lastEnd(main).notice.text, "The target changed. Ask again.");
});

// The app names the same box all the time.
for (const [name, keys, named, goesOn] of [
  ["Alt+Down, the next chat", [ALT, 40], true, false],
  ["Ctrl+A, which selects it all", [CTRL, A], true, false],
  ["Enter", [ENTER], true, false],
  ["a tap of Alt, which opens a menu", [ALT], true, false],
  ["a tap of Alt in a box without a name", [ALT], false, false],
  ["Ctrl alone", [CTRL], true, true],
  ["a capital letter", [SHIFT, A], true, true],
])
  test(`in the middle of a text: ${name}`, async (t) => {
    const state = twoApps();
    const { driver } = state;
    if (!named) state.field = null;
    const held = Promise.withResolvers();
    state.onType = () => {
      if (state.got.length !== 2) return;
      for (const key of keys) driver.down.add(key);
      held.resolve();
    };
    const main = windows(t, { driver, client: steps(type) });
    main.helpers.focus = state.app;
    main.command("Fill in my name");
    await held.promise;
    await pause(100);
    driver.down.clear();
    await untilEnded(main);
    assert.deepEqual(state.got, letters("A", goesOn ? "hello" : "he"));
    if (!goesOn)
      assert.equal(lastEnd(main).notice.text, "The target changed. Ask again.");
  });

test("the person's own command: another box, or a message they were writing, ends it", async (t) => {
  for (const [input, during, sent] of [
    ["type hello", (state) => (state.field = "password"), false],
    ["press enter", (state) => (state.field = "password"), false],
    ["type hello", (state) => tap(state.driver, TAB), false],
    ["type hello", (state) => tap(state.driver, ALT), false],
    ["press enter", (state) => tap(state.driver, A + 1), false],
    ["press enter", () => {}, true],
    ["type hello", (state) => tap(state.driver, A + 1), true],
  ]) {
    const state = twoApps();
    const { driver } = state;
    const main = windows(t, { driver });
    main.helpers.focus = state.app;
    driver.down.add(A);
    main.command(input);
    await waiting(main, forTyping);
    await pause(60);
    driver.down.clear();
    await during(state);
    await untilEnded(main);
    const all =
      input === "press enter" ? [["A", "enter"]] : letters("A", "hello");
    assert.deepEqual(state.got, sent ? all : [], input + " " + during);
    if (!sent)
      assert.equal(lastEnd(main).notice.text, "The target changed. Ask again.");
  }
});

test("a window that came to the front before the wait began isn't the one to go back to", async (t) => {
  for (const command of ["Look further down", "run workflow twice"]) {
    const state = twoApps();
    const { driver } = state;
    state.onScroll = () => {
      if (state.got.length > 1) return;
      state.front = "B";
      driver.down.add(A);
    };
    const main = windows(t, { driver, client: steps(scroll, scroll) });
    let pictures = 0;
    main.guard.read = async () => "frame" + pictures++;
    await main.command('save workflow twice ["scroll down","scroll down"]');
    main.command(command);
    await waiting(main, forTyping);
    driver.down.clear();
    await waiting(main, forApp);
    await pause(600);
    assert.equal(state.got.length, 1);
    state.front = "A";
    await untilEnded(main, 2);
    assert.deepEqual(
      state.got.map(([app]) => app),
      ["A", "A"],
    );
  }
});

for (const words of ["click", "double click", "right click", "scroll down"]) {
  test(`a queued ${words} checks the window under the pointer`, async (t) => {
    for (const at of ["A", "B"]) {
      const held = Promise.withResolvers();
      const driver = desk({
        active: () => "A",
        windowAt: () => at,
        press: () => held.promise,
      });
      const main = windows(t, { driver });
      const first = main.command("press enter");
      await until(() => main.inside.now().executing !== undefined);
      await main.command(words);
      const [queued] = main.tasks.waiting();
      held.resolve();
      await first;
      await until(() => queued.done || queued.status === "PAUSED");
      const sent =
        words === "scroll down" ? driver.log.scrolls : driver.log.clicks;
      assert.equal(sent.length, at === "A" ? 1 : 0);
      if (at === "B")
        assert.match(lastEnd(main).notice.text, /The target changed/);
    }
  });
}

test("a window that comes up right after a command was sent doesn't get it", async (t) => {
  for (const input of ["press enter", "type hello", "scroll down"]) {
    const state = twoApps();
    const { driver } = state;
    const main = windows(t, { driver });
    main.helpers.focus = state.app;
    main.command(input);
    setTimeout(() => (state.front = "popup"), 15);
    await waiting(main, forApp);
    await pause(100);
    assert.deepEqual(state.got, [], input);
    state.front = "A";
    await untilEnded(main);
    assert.ok(
      state.got.length && state.got.every(([app]) => app === "A"),
      input,
    );
  }
});

test("a click into another box ends the person's own text too", async (t) => {
  for (const [clicked, sent] of [
    [true, "he"],
    [false, "hello"],
  ]) {
    const state = twoApps();
    const { driver } = state;
    state.onType = () => {
      if (state.got.length === 2 && clicked) driver.handClicks++;
    };
    const main = windows(t, { driver });
    main.helpers.focus = state.app;
    // Clicks from before the command, also since an AI's last step, are none.
    main.guard.aimed = { clicks: 0 };
    driver.handClicks = 3;
    await main.command("type hello");
    await untilEnded(main);
    assert.deepEqual(state.got, letters("A", sent));
    assert.equal(lastEnd(main).kind, clicked ? "paused" : "done");
  }
});

// Which program each window of a test belongs to.
const programs = { A: "app.exe", dialog: "app.exe", popup: "chat.exe" };
const click = { action: "click", x: 500, y: 500 };
const tabKey = { action: "press", text: "tab" };
// Claude, whose first plan is `steps` and who then answers.
function planned(t, state, steps, options) {
  const driver = state.driver;
  const picture = () => image + state.front + state.got.length;
  const main = windows(t, {
    driver,
    media: picture,
    front: () => ({ id: programs[state.front] }),
    request: (_input, _options, round) => ({
      answer: "Here it is.",
      sawScreen: true,
      steps: (round === 1 ? steps : []).map((step) => ({
        effect: "none",
        ...step,
      })),
    }),
    ...options,
  });
  main.claude.instance.imageVerified = true;
  main.inside.setConfig({ provider: "claude" });
  main.helpers.focus = state.app;
  main.guard.read = async () => picture();
  return main;
}

test("a window that Aether's own step opened or clicked in is where the next step goes", async (t) => {
  for (const [front, at] of [
    ["dialog", "A"],
    // Another program's window beside theirs, which was there before the click.
    ["popup", "popup"],
  ]) {
    const state = twoApps({
      windowAt: () => at,
      click: async () => {
        state.got.push([state.front, "click"]);
        state.front = front;
      },
    });
    const main = planned(t, state, [click, tabKey]);
    main.command("Open the options");
    await untilEnded(main);
    assert.deepEqual(state.got, [
      ["A", "click"],
      [front, "tab"],
    ]);
  }
});

test("a stranger's window gets nothing, and nobody has to do anything", async (t) => {
  for (const [first, front, name] of [
    [scroll, "popup", "another program's, after a scroll"],
    [scroll, "dialog", "the same program's: a scroll opens nothing"],
    [click, "popup", "another program's, after a click"],
  ]) {
    const come = () => (state.front = front);
    const state = twoApps({
      windowAt: () => "A",
      click: async () => (state.got.push([state.front, "click"]), come()),
    });
    state.onScroll = come;
    const main = planned(t, state, [first, tabKey, tabKey]);
    main.command("Look further down");
    await untilEnded(main);
    assert.equal(state.got.length, 1, name);
    assert.match(
      JSON.stringify(main.claude.requests[1].input.history),
      /Step 2 \(press\) did not run: another window came to the front/,
      name,
    );
    assert.ok(!statuses(main).includes(forApp), name);
    assert.match(lastEnd(main).kind, /^(?:done|reply)$/, name);
  }
});

test("another AI hears it too, and sends nothing more before it has looked", async (t) => {
  const state = twoApps();
  state.onScroll = () => (state.front = "popup");
  const said = [];
  const main = windows(t, {
    driver: state.driver,
    media: () => image + state.front,
    client: fakeClient(async (client) => {
      await client.observe(await client.frame());
      said.push(await client.act([scroll, scroll]));
      said.push(await client.act([scroll]));
      await client.observe(await client.frame());
      state.onScroll = null;
      await client.act([scroll]);
    }),
  });
  main.command("Look further down");
  await untilEnded(main);
  for (const words of said)
    assert.match(words, /Something else may have the keyboard/);
  // It has seen the window by then, so what it does there is meant for it.
  assert.deepEqual(state.got, [
    ["A", 300],
    ["popup", 300],
  ]);
});

test("the person's own steps wait for their app after a scroll, and follow what a key opened", async (t) => {
  for (const [first, waits] of [
    ["scroll down", true],
    ["press primary+n", false],
  ]) {
    const state = twoApps();
    const come = () => state.got.length === 1 && (state.front = "popup");
    state.onScroll = come;
    const { press: send } = state.driver;
    state.driver.press = async (text) => (await send(text), come());
    const main = windows(t, { driver: state.driver });
    let pictures = 0;
    main.guard.read = async () => "frame" + pictures++;
    main.guard.patchMatches = () => true;
    await main.command(`save workflow two ["${first}","scroll down"]`);
    main.command("run workflow two");
    if (waits) {
      await waiting(main, forApp);
      assert.equal(state.got.length, 1);
      state.front = "A";
    }
    await untilEnded(main, 2);
    assert.deepEqual(
      state.got.map(([app]) => app),
      ["A", waits ? "A" : "popup"],
    );
  }
});

test("a window that an app opened by itself gets nothing until Claude has seen it", async (t) => {
  const state = twoApps();
  const picture = () => image + state.front;
  const main = windows(t, {
    driver: state.driver,
    media: picture,
    request: (_input, _options, round) => {
      if (round === 1) state.front = "B";
      return {
        answer: "Done",
        sawScreen: true,
        steps:
          round < 3 ? [{ action: "scroll", dy: round, effect: "none" }] : [],
      };
    },
  });
  main.claude.instance.imageVerified = true;
  main.inside.setConfig({ provider: "claude" });
  main.guard.read = async () => picture() + state.got.length;
  main.command("Look further down");
  await untilEnded(main);
  assert.deepEqual(state.got, [["B", 2]]);
  assert.match(
    JSON.stringify(main.claude.requests[1].input.history),
    /another window came to the front/,
  );
});

test("a bar that keeps the keyboard gives a command to no other app than theirs", async (t) => {
  for (const [after, sent] of [
    ["B", []],
    ["A", [["A", "enter"]]],
  ]) {
    const state = twoApps({ focus: () => 0 });
    const { driver } = state;
    const main = windows(t, { driver });
    main.bar.blur = () => {};
    main.bar.focus = () => {
      main.bar.focused = true;
      state.front = "bar";
    };
    await main.inside.show({ listen: false });
    await tap(driver, ENTER);
    driver.down.add(ENTER);
    main.command("press enter");
    driver.down.clear();
    await waiting(main, forApp);
    main.bar.focused = false;
    state.front = after;
    await untilEnded(main);
    assert.deepEqual(state.got, sent);
  }
});

test("the shortcut opens the bar and gives the keyboard back, and the task goes on", async (t) => {
  let front = "window";
  const driver = keyboardDesk({
    active: () => front,
    focus(window) {
      front = window;
      main.bar.focused = false;
      return 1;
    },
  });
  const thinking = Promise.withResolvers();
  const main = windows(t, {
    driver,
    client: fakeClient(async (client) => {
      client.arm();
      await thinking.promise;
      return client.act([scroll]);
    }),
  });
  main.bar.blur = () => {};
  main.bar.focus = () => {
    main.bar.focused = true;
    front = "bar";
  };
  main.inside.setConfig({ onboarded: true });
  main.command("Look further down");
  await until(() => main.inside.now().live);
  // While it thinks, and again while Aether waits for them.
  main.inside.toggleBar();
  assert.equal(main.bar.focused, true);
  main.inside.toggleBar();
  assert.deepEqual([main.bar.focused, main.bar.visible], [false, true]);
  assert.equal(main.inside.now().busy, true);
  main.inside.toggleBar();
  thinking.resolve();
  await waiting(main, forApp);
  main.inside.toggleBar();
  await untilEnded(main);
  assert.equal(lastEnd(main).kind, "done");
  assert.deepEqual(driver.log.scrolls, [300]);
  // With nothing at work it closes the bar, as before.
  main.inside.toggleBar();
  main.inside.toggleBar();
  assert.equal(main.bar.visible, false);
});

test("the bar isn't in the AI's picture: it waits until they are back in their app", async (t) => {
  const state = twoApps();
  const { driver } = state;
  const shown = [];
  const main = windows(t, {
    driver,
    media: () => (shown.push(main.bar.visible && main.bar.focused), image),
    client: fakeClient(async (client) => {
      // They open it again right after they sent the request.
      main.bar.focused = true;
      await client.observe(await client.frame());
      return client.act([type]);
    }),
  });
  main.hooks.visibility.park = () => false;
  main.helpers.focus = async () => (main.bar.focused ? null : state.app());
  main.guard.read = async () => image;
  main.command("Fill in my name");
  await waiting(main, forApp);
  await pause(100);
  assert.deepEqual(shown, []);
  main.bar.focused = false;
  await untilEnded(main);
  assert.ok(shown.length && !shown.includes(true));
  assert.deepEqual(state.got, letters("A", "hello"));
});

test("a click on the bar, or the shortcut that opens it, doesn't end a half typed text", async (t) => {
  for (const [how, named, sent] of [
    ["click", true, "hello"],
    ["shortcut", true, "hello"],
    ["shortcut", false, "hello"],
    ["click elsewhere", true, "he"],
  ]) {
    const state = twoApps({ clicks: () => clicks });
    const { driver } = state;
    let clicks = 0;
    if (!named) state.field = null;
    const at = { x: 500, y: 500 };
    const opened = Promise.withResolvers();
    const open = () => {
      main.bar.focused = true;
      state.front = "bar";
      opened.resolve();
    };
    state.onType = () => {
      if (state.got.length !== 2) return;
      if (how === "shortcut") {
        for (const key of [ALT, 32]) driver.down.add(key);
        setTimeout(open, 5);
        setTimeout(() => driver.down.clear(), 80);
        return;
      }
      if (how === "click") Object.assign(at, { x: 20, y: 20 });
      clicks++;
      setTimeout(open, 30);
    };
    const main = windows(t, {
      driver,
      client: steps(type),
      screen: { getCursorScreenPoint: () => ({ ...at }) },
    });
    main.helpers.focus = state.app;
    main.guard.delay = pause;
    main.command("Fill in my name");
    await opened.promise;
    if (sent === "hello") {
      await waiting(main, forApp);
      // Keys in the bar are the bar's.
      await tap(driver, TAB);
      main.bar.focused = false;
      state.front = "A";
    }
    await untilEnded(main);
    assert.deepEqual(state.got, letters("A", sent), how + named);
    if (sent === "he") assert.equal(lastEnd(main).kind, "paused");
  }
});

test("a sound in the room doesn't end a task of Claude's, and words do", async (t) => {
  const { ClaudeClient } = require("../app/intelligence/claude-client");
  for (const [words, ends] of [
    ["", false],
    ["Open the other file", true],
  ]) {
    const answer = Promise.withResolvers();
    const log = [];
    const client = new ClaudeClient(null, {
      claude: {
        request: () => answer.promise,
        cancel: () => log.push("cancel"),
      },
      arm() {},
      status: (text) => log.push(text),
      done: (text) => log.push(text),
      error: (text) => log.push(text),
      cancel: () => log.push("ended"),
      missed: () => log.push("missed"),
    });
    t.after(() => client.close());
    client.speech.recognize = async () => words;
    const asked = client.ask("Write a poem");
    await pause(10);
    const block = (loud) =>
      Buffer.from(new Int16Array(320).fill(loud ? 1500 : 0).buffer);
    for (let i = 0; i < 20; i++) client.audio(block(true));
    assert.ok(!log.includes("ended"));
    for (let i = 0; i < 60; i++) {
      client.audio(block(false));
      await null;
    }
    await pause(20);
    assert.equal(log.includes("ended"), ends);
    answer.resolve({ answer: "A poem.", steps: [], sawScreen: false });
    await asked;
    if (!ends) assert.ok(log.at(-1).startsWith("A poem."));
  }
});

test("a task from the queue waits for them as long as it takes", async (t) => {
  let later = 0;
  const { now } = performance;
  t.mock.method(performance, "now", () => now.call(performance) + later);
  let pressing = true;
  const held = Promise.withResolvers();
  const driver = desk({ pressing: () => pressing });
  driver.scroll = async (dy) => {
    driver.log.scrolls.push(dy);
    if (driver.log.scrolls.length === 1) await held.promise;
  };
  const main = windows(t, { driver });
  pressing = false;
  const first = main.command("scroll down");
  await until(() => driver.log.scrolls.length === 1);
  main.command("scroll up");
  pressing = true;
  held.resolve();
  await waiting(main, "Waiting until you let go of the mouse…");
  later = 3_600_000;
  await pause(200);
  assert.doesNotMatch(JSON.stringify(main.sent), /using the computer/);
  pressing = false;
  await first;
  await until(() => driver.log.scrolls.length === 2);
  assert.deepEqual(driver.log.scrolls, [600, -600]);
});
