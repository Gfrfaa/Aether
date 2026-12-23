// L18 (LEASE-9): which window the next input is for, how the wait for it ends
// and what the person sees meanwhile. The owner's laptop said “Waiting until you
// go back to your app…” for ever, in Notepad and in Calculator. The real main
// process runs here, with made-up windows and a fake Claude.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadMain,
  on,
  lastEnd,
  until,
  untilEnded,
  fakeClient,
  desk,
} = require("./fixtures/main-harness");
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Windows by name. `front` is the one with the keyboard.
function office(
  t,
  { files = {}, plans, words, driver: extra = {}, harness = {} } = {},
) {
  const state = {
    front: "Calculator",
    open: ["Calculator", "Discord"],
    clicks: 0,
    keys: 0,
    down: false,
    at: { x: 500, y: 500 },
    got: [],
    brought: [],
  };
  const programs = {
    Calculator: "calculatorapp.exe",
    Discord: "discord.exe",
    Notepad: "notepad.exe",
    "Notepad 2": "notepad.exe",
    Form: "chrome.exe",
    ...files,
  };
  const got = (what) => state.got.push([state.front, what]);
  const driver = desk({
    active: () => state.front,
    clicks: () => state.clicks,
    strokes: () => state.keys,
    exists: (window) => window === "desktop" || state.open.includes(window),
    desktop: (window) => window === "desktop",
    appOf: (window) => programs[window] ?? "",
    windowsOf: (file) => state.open.filter((name) => programs[name] === file),
    typing: () => state.down,
    heldKeys: () => (state.down ? [65] : []),
    focus(window) {
      state.front = window;
      main.bar.focused = false;
      return 1;
    },
    bringForward(window) {
      state.brought.push(window);
      return driver.focus(window);
    },
    type: async (text) => got(text),
    press: async (text) => got(text),
    scroll: async (dy) => got(dy),
    ...extra,
  });
  const picture = () =>
    "data:image/jpeg;base64,AAA" + state.front + state.got.length;
  const thinking = Promise.withResolvers();
  const main = loadMain(t, {
    platform: "win32",
    driver,
    ...harness,
    screen: {
      getCursorScreenPoint: () => ({ ...state.at }),
      ...harness.screen,
    },
    media: picture,
    request: async (_input, _options, round) => {
      if (round === 1) await thinking.promise;
      // Words with the last plan only: Aether shows them once it is confirmed.
      return {
        answer: round < plans.length ? "" : "Done",
        sawScreen: true,
        steps: plans[round - 1] ?? [],
      };
    },
  });
  main.claude.instance.imageVerified = true;
  main.inside.setConfig({
    provider: "claude",
    onboarded: true,
    reviewMode: "never",
  });
  main.inside.setVerify(async () => ({ verdict: "verified" }));
  main.guard.read = async () => picture();
  main.guard.delay = pause;
  main.bar.blur = () => {};
  main.bar.focus = () => {
    main.bar.focused = true;
    state.front = "bar";
  };
  return Object.assign(state, {
    main,
    driver,
    picture,
    ask: async () => {
      await main.inside.show({ listen: false });
      main.command(words);
      await until(() => main.claude.requests.length === 1);
      // The first picture was taken in the window they came from.
      return main;
    },
    planned: thinking.resolve,
    // They click in a window.
    click(window) {
      state.clicks++;
      main.bar.focused = false;
      state.front = window;
    },
    said: () => on(main.sent, "ui").filter(([name]) => name === "status"),
    waits: () => on(main.sent, "ui").filter(([name]) => name === "goOn"),
    text: () => state.got.map(([, what]) => what).join(""),
    typedIn: () => [...new Set(state.got.map(([window]) => window))],
  });
}
const openIt = { action: "open", text: "notepad", effect: "none" };
const type = { action: "type", text: "hi there", effect: "none" };
const scroll = { action: "scroll", dy: 300, effect: "none" };
const poem = "write 10 long sentences about space in notepad";
const inNotepad = "Waiting until you’re in Notepad…";
const waitsFor = (it, words) =>
  until(() => it.said().some(([, text]) => text === words));

for (const words of ["type hello", "press enter", "scroll down"]) {
  for (const enter of [false, true]) {
    test(`${words} by ${enter ? "Enter" : "Send"} stops when the window behind the bar closes`, async (t) => {
      const it = office(t, {
        driver: {
          focus: () => 0,
          enterHeld: () => enter,
          waitForEnterRelease: async () => {},
        },
      });
      const { main } = it;
      await main.inside.show({ listen: false });
      it.open = ["Discord"];
      main.bar.blur = () => {
        main.bar.focused = false;
        it.front = "Discord";
      };
      await main.command(words);
      await untilEnded(main);
      assert.deepEqual(it.got, []);
      assert.match(lastEnd(main).notice.text, /The target changed/);
    });
  }
}

test("clicking the bar after switching apps types in the newly chosen window", async (t) => {
  const it = office(t);
  const { main } = it;
  await main.inside.show({ listen: false });
  main.inside.watchPrevious();
  t.after(() => (main.bar.isDestroyed = () => true));
  it.click("Discord");
  await pause(250);
  main.bar.focus();
  await main.command("type hello");
  await untilEnded(main);
  assert.deepEqual([it.typedIn(), it.text()], [["Discord"], "hello"]);
});

test("Claude looks again when an old Notepad comes forward without the bar focused", async (t) => {
  const it = office(t, {
    words: poem,
    plans: [[openIt, { ...type, text: "first" }], [type]],
  });
  it.front = "Discord";
  it.open.push("Notepad");
  const main = await it.ask();
  it.planned();
  await until(() => main.opened.length === 1);
  it.front = "Notepad";
  await untilEnded(main);
  assert.deepEqual([it.typedIn(), it.text()], [["Notepad"], "hi there"]);
  assert.equal(main.claude.requests.length, 2);
});

// Live round 3: Ctrl + N in Notepad, whose new tab was still being drawn. It
// ended with "Paused. The target changed." and nothing typed.
test("a picture that changes by itself before the text makes Claude look again", async (t) => {
  const tab = { action: "press", text: "primary+n", effect: "none" };
  for (const always of [false, true]) {
    const it = office(t, {
      words: poem,
      plans: [
        [tab, { ...type, text: "first" }],
        ...Array(always ? 9 : 1).fill([type]),
      ],
    });
    const { read } = it.main.guard;
    let looks = 0;
    // The new tab is drawn until Claude looks again, or for ever.
    it.main.guard.read = async () =>
      it.got.length > 0 && (always || it.main.claude.requests.length < 2)
        ? (await read()) + ++looks
        : read();
    const main = await it.ask();
    it.planned();
    await untilEnded(main);
    assert.equal(it.text().includes("first"), false);
    const told = JSON.stringify(main.claude.requests[1].input.history);
    assert.match(told, /did not run: the screen changed by itself/);
    if (!always) {
      assert.equal(it.text().endsWith("hi there"), true);
      assert.equal(main.claude.requests.length, 2);
      assert.equal(lastEnd(main).kind, "done");
      continue;
    }
    // A page that never holds still: after three looks it is theirs.
    assert.equal(it.text().includes("hi there"), false);
    assert.equal(main.claude.requests.length, 4);
    assert.match(JSON.stringify(lastEnd(main)), /The target changed/);
  }
});

test("the owner's case: a click on the desktop, the bar opened, and the text still arrives", async (t) => {
  // Its window is new. Or Notepad was open already: that window can hold the
  // person's own text, so Claude looks at it before anything is typed.
  for (const was of [false, true]) {
    const it = office(t, {
      words: poem,
      plans: [[openIt, type], ...(was ? [[type]] : [])],
    });
    if (was) it.open.push("Notepad");
    const main = await it.ask();
    assert.equal(main.inside.view().front, "Calculator");
    // Their click goes through to the desktop, and Ctrl + Space opens the bar.
    it.click("desktop");
    await pause(60);
    main.inside.toggleBar();
    await pause(60);
    it.planned();
    await until(() => main.opened.length === 1);
    // Its window comes after Aether first looked.
    await pause(400);
    if (!was) it.open.push("Notepad");
    main.bar.focused = false;
    it.front = "Notepad";
    await untilEnded(main);
    assert.equal(it.text(), "hi there", String(was));
    assert.deepEqual(it.typedIn(), ["Notepad"]);
    assert.equal(main.claude.requests.length, was ? 2 : 1);
    assert.equal(lastEnd(main).kind, "done");
    // The desktop is never what it waits for.
    assert.equal(main.inside.view().front, "Notepad");
  }
});

test("a click elsewhere while the app opens makes Claude look again, it ends nothing", async (t) => {
  const it = office(t, { words: poem, plans: [[openIt, type], [scroll]] });
  it.open.push("Notepad");
  const main = await it.ask();
  it.planned();
  await until(() => main.opened.length === 1);
  await pause(400);
  it.click("Discord");
  await untilEnded(main);
  assert.equal(lastEnd(main).kind, "done");
  assert.equal(it.text(), "300", "no word went to the wrong app");
  assert.equal(main.claude.requests.length, 2);
});

test("an app the request opened comes back by itself once the hands are still", async (t) => {
  const it = office(t, { words: poem, plans: [[openIt], [scroll]] });
  it.open.push("Notepad");
  const main = await it.ask();
  const look = Promise.withResolvers();
  const { request } = main.claude.instance;
  main.claude.instance.request = async function (...args) {
    if (main.claude.requests.length === 1) await look.promise;
    return request.apply(this, args);
  };
  it.planned();
  await until(() => main.opened.length === 1);
  it.front = "Notepad";
  // The second picture shows Notepad. While Claude thinks they go to Discord.
  await until(() => main.inside.view().front === "Notepad");
  await pause(300);
  it.click("Discord");
  look.resolve();
  await waitsFor(it, inNotepad);
  assert.deepEqual(it.waits().at(-1), ["goOn", inNotepad]);
  // They write there, with pauses shorter than Aether's patience.
  for (let i = 0; i < 3; i++) {
    it.down = true;
    it.keys++;
    await pause(120);
    it.down = false;
    await pause(700);
  }
  // Moving the mouse counts as well.
  for (let i = 0; i < 8; i++) {
    it.at.x++;
    await pause(120);
  }
  assert.deepEqual([it.brought, it.got], [[], []]);
  await untilEnded(main);
  assert.deepEqual(it.brought, ["Notepad"]);
  assert.deepEqual(it.got, [["Notepad", 300]]);
  assert.deepEqual(it.waits().at(-1), ["goOn", false]);
});

test("a window they never named is waited for by name, and Carry on brings it back", async (t) => {
  const it = office(t, { words: "fill in the rest", plans: [[scroll]] });
  it.front = "Form";
  it.open.push("Form");
  const main = await it.ask();
  it.click("Discord");
  it.planned();
  await waitsFor(it, "Waiting until you’re in Chrome…");
  await pause(2200);
  assert.deepEqual([it.brought, it.got], [[], []]);
  assert.equal(lastEnd(main), undefined);
  // Only the bar's own page can say so.
  main.ipcMain.emit("next", { sender: {}, senderFrame: {} }, "goOn");
  assert.deepEqual(it.brought, []);
  main.bar.focus();
  main.send("next", "goOn");
  assert.deepEqual(it.brought, ["Form"]);
  await untilEnded(main);
  assert.deepEqual(it.got, [["Form", 300]]);
  // Without a wait the button does nothing.
  main.send("next", "goOn");
  assert.deepEqual(it.brought, ["Form"]);
});

test("an app they named comes back by itself too, but not over a game", async (t) => {
  let game = true;
  const it = office(t, {
    words: "scroll down in Chrome please, a bit",
    plans: [[scroll]],
    driver: { fullScreenApp: () => game },
  });
  it.front = "Form";
  it.open.push("Form");
  const main = await it.ask();
  it.click("Discord");
  it.planned();
  await waitsFor(it, "Waiting until you’re in Chrome…");
  await pause(2000);
  assert.deepEqual(it.brought, []);
  game = false;
  await untilEnded(main);
  assert.deepEqual([it.brought, it.got], [["Form"], [["Form", 300]]]);
});

test("when Windows refuses, Aether tries once and keeps waiting", async (t) => {
  const tries = [];
  const it = office(t, {
    words: poem,
    plans: [[scroll]],
    driver: { bringForward: (window) => (tries.push(window), false) },
  });
  it.front = "Notepad";
  it.open.push("Notepad");
  const main = await it.ask();
  it.click("Discord");
  it.planned();
  await until(() => tries.length === 1);
  await pause(2000);
  assert.deepEqual([tries, it.got], [["Notepad"], []]);
  it.click("Notepad");
  await untilEnded(main);
  assert.deepEqual(it.got, [["Notepad", 300]]);
});

test("nobody knows the window: Claude looks again, and nothing is sent before", async (t) => {
  // From the desktop, and after an app whose program Aether doesn't know.
  for (const start of ["desktop", "Calculator"]) {
    const { setStartApps } = require("../app/windows-apps");
    setStartApps([{ Name: "Blender", AppID: "Blender" }]);
    const it = office(t, {
      words: "scroll down over there",
      plans: [
        start === "desktop"
          ? [scroll]
          : [{ action: "open", text: "blender", effect: "none" }, scroll],
        [{ ...scroll, dy: 200 }],
      ],
    });
    it.front = start;
    const main = await it.ask();
    if (start === "desktop") it.click("Discord");
    it.planned();
    if (start !== "desktop") {
      await until(() => main.opened.length === 1);
      it.click("Discord");
    }
    await untilEnded(main);
    assert.deepEqual(it.got, [["Discord", 200]], start);
    assert.equal(lastEnd(main).kind, "done");
    const told = JSON.stringify(main.claude.requests[1].input.history);
    assert.match(told, /did not run: nobody could tell which window/);
  }
});

test("a window the app had before is not taken for the one that was opened", async (t) => {
  const it = office(t, { words: poem, plans: [[openIt, type], [scroll]] });
  it.open.push("Notepad");
  const main = await it.ask();
  main.inside.toggleBar();
  it.planned();
  await until(() => main.opened.length === 1);
  await pause(500);
  it.click("Discord");
  await untilEnded(main);
  assert.ok(!it.got.some(([, what]) => typeof what === "string"));
  assert.deepEqual(it.brought, []);
});

test("Stop ends such a wait, and Carry on is gone with it", async (t) => {
  const it = office(t, { words: "fill in the rest", plans: [[scroll]] });
  it.front = "Form";
  it.open.push("Form");
  const main = await it.ask();
  it.click("Discord");
  it.planned();
  await waitsFor(it, "Waiting until you’re in Chrome…");
  main.send("stop");
  main.send("next", "goOn");
  await pause(300);
  assert.deepEqual([it.brought, it.got], [[], []]);
  assert.equal(main.inside.now().busy, false);
});

// Their Notepad was in Claude's last picture, and they are in `window` now.
async function elsewhere(t, window, options) {
  const it = office(t, { words: poem, plans: [[scroll]], ...options });
  it.front = "Notepad";
  it.open.push("Notepad", window);
  const main = await it.ask();
  it.click(window);
  it.planned();
  await waitsFor(it, inNotepad);
  return { it, main };
}

test("nothing comes forward by itself over a password app", async (t) => {
  let id = "discord.exe";
  const { it, main } = await elsewhere(t, "Vault", {
    harness: { front: () => ({ id, name: id }) },
  });
  id = "1password.exe";
  await pause(2300);
  assert.deepEqual([it.brought, it.got], [[], []]);
  assert.equal(lastEnd(main), undefined);
  assert.deepEqual(it.waits().at(-1), ["goOn", inNotepad]);
  id = "discord.exe";
  await untilEnded(main);
  assert.deepEqual([it.brought, it.got], [["Notepad"], [["Notepad", 300]]]);
});

test("nor over a film, a game in a window without a frame, or in gaming mode", async (t) => {
  let film = true;
  const { it, main } = await elsewhere(t, "Movie", {
    driver: { fullScreen: () => false, fullScreenApp: () => film },
  });
  await pause(2000);
  assert.deepEqual([it.brought, it.got], [[], []]);
  const store = main.inside.stored();
  const { id } = store.add("modeOn", { mode: "gaming", changes: [] });
  film = false;
  await pause(600);
  assert.deepEqual([it.brought, it.got], [[], []]);
  store.remove("modeOn", id);
  await untilEnded(main);
  assert.deepEqual(it.brought, ["Notepad"]);
});

// Another AI's steps, held back until `go` is resolved.
function other(t, plan, options) {
  const go = Promise.withResolvers();
  const seen = Promise.withResolvers();
  const it = office(t, {
    words: poem,
    plans: [],
    ...options,
    harness: {
      client: fakeClient(async (c) => {
        await c.frame();
        seen.resolve();
        await go.promise;
        await c.act(plan);
        return "I wrote it.";
      }),
    },
  });
  it.main.inside.setConfig({ provider: "chatgpt" });
  const ask = async () => {
    await it.main.inside.show({ listen: false });
    it.main.command(poem);
    await seen.promise;
    // The bar is open while the app opens.
    it.main.inside.toggleBar();
    await pause(60);
    go.resolve();
    await until(() => it.main.opened.length === 1);
    await waitsFor(it, inNotepad);
  };
  return { it, main: it.main, ask };
}

test("another AI's steps wait for the app that was opened, never for the window from before", async (t) => {
  // They click in Notepad, or press Carry on.
  for (const press of [false, true]) {
    const { it, main, ask } = other(t, [openIt, type]);
    it.open.push("Notepad");
    await ask();
    assert.ok(!it.said().some(([, text]) => /Calculator/.test(text)));
    if (press) {
      main.bar.focus();
      main.send("next", "goOn");
    } else {
      it.click("Calculator");
      await pause(900);
      assert.deepEqual(it.got, [], "their old window gets nothing");
      it.click("Notepad");
    }
    await untilEnded(main);
    assert.deepEqual([it.typedIn(), it.text()], [["Notepad"], "hi there"]);
    assert.deepEqual(it.brought, press ? ["Notepad"] : []);
  }
});

test("Carry on never picks one of two windows, and an app nobody can name ends it", async (t) => {
  const two = other(t, [openIt, type]);
  two.it.open.push("Notepad", "Notepad 2");
  await two.ask();
  two.main.bar.focus();
  two.main.send("next", "goOn");
  await untilEnded(two.main);
  assert.deepEqual([two.it.brought, two.it.got], [[], []]);
  assert.match(lastEnd(two.main).notice.text, /The target changed/);

  const { setStartApps } = require("../app/windows-apps");
  setStartApps([{ Name: "Blender", AppID: "Blender" }]);
  const { it, main, ask } = other(t, [{ ...openIt, text: "blender" }, type]);
  void ask().catch(() => {});
  await until(() => main.opened.length === 1);
  await pause(300);
  it.click("Calculator");
  await untilEnded(main);
  assert.deepEqual(it.got, []);
  assert.match(lastEnd(main).notice.text, /The target changed/);
});

test("Claude looks again when they go back to the window from before an open", async (t) => {
  const it = office(t, { words: poem, plans: [[openIt, type], [scroll]] });
  it.open.push("Notepad");
  const main = await it.ask();
  main.inside.toggleBar();
  await pause(60);
  it.planned();
  await until(() => main.opened.length === 1);
  await pause(400);
  main.bar.focused = false;
  it.front = "Notepad";
  await until(() => main.inside.view().lost);
  it.click("Calculator");
  await untilEnded(main);
  assert.equal(main.claude.requests.length, 2);
  assert.deepEqual(it.got, [["Calculator", 300]]);
});

test("a window that only says the app is starting doesn't end the task when it goes", async (t) => {
  const { it, main, ask } = other(t, [openIt, type], {
    files: { Splash: "notepad.exe" },
  });
  await ask();
  it.open.push("Splash");
  await pause(700);
  it.open = it.open.filter((name) => name !== "Splash");
  await pause(300);
  assert.equal(lastEnd(main), undefined);
  it.open.push("Notepad");
  main.bar.focused = false;
  it.front = "Notepad";
  await untilEnded(main);
  assert.deepEqual([it.typedIn(), it.text()], [["Notepad"], "hi there"]);
});

test("Claude looks again when the app's window only came during the wait", async (t) => {
  // It was slow, or its first window only said that it is starting.
  for (const splash of [false, true]) {
    const it = office(t, {
      words: poem,
      plans: [[openIt, type], [type]],
      files: { Splash: "notepad.exe" },
    });
    const main = await it.ask();
    it.planned();
    await until(() => main.opened.length === 1);
    main.inside.toggleBar();
    await pause(60);
    if (splash) it.open.push("Splash");
    await pause(1500);
    it.open = it.open.filter((name) => name !== "Splash");
    it.open.push("Notepad");
    main.bar.focused = false;
    it.front = "Notepad";
    await untilEnded(main);
    assert.equal(lastEnd(main).kind, "done", String(splash));
    assert.deepEqual([it.typedIn(), it.text()], [["Notepad"], "hi there"]);
  }
});

test("a quick command from the desktop doesn't wait for the desktop", async (t) => {
  const it = office(t, { words: "scroll down", plans: [] });
  const { main } = it;
  it.front = "desktop";
  it.down = true;
  await main.inside.show({ listen: false });
  main.command("scroll down");
  await pause(200);
  it.click("Discord");
  it.down = false;
  await untilEnded(main);
  assert.deepEqual([it.got, it.brought], [[], []]);
  assert.match(lastEnd(main).notice.text, /The target changed/);
  assert.equal(main.inside.now().busy, false);
});

test("with two displays, a click on the other one waits as well", async (t) => {
  const display = (id, x) => {
    const bounds = { x, y: 0, width: 1000, height: 800 };
    const size = { width: 1000, height: 800 };
    return { id, bounds, workArea: bounds, size, scaleFactor: 1, rotation: 0 };
  };
  const all = [display(1, 0), display(2, 1000)];
  let it = null;
  it = office(t, {
    words: "fill in the rest",
    plans: [[scroll]],
    driver: {
      foregroundBounds: () => ({
        x: it?.front === "Discord" ? 1100 : 100,
        y: 100,
        width: 500,
        height: 400,
      }),
    },
    harness: {
      screen: {
        getAllDisplays: () => all,
        getPrimaryDisplay: () => all[0],
        getDisplayNearestPoint: () => all[0],
        getDisplayMatching: () => all[0],
      },
    },
  });
  it.main.inside.setConfig({ multiDisplay: true });
  it.front = "Form";
  it.open.push("Form");
  const main = await it.ask();
  it.click("Discord");
  it.planned();
  await waitsFor(it, "Waiting until you’re in Chrome…");
  await pause(600);
  assert.equal(lastEnd(main), undefined);
  it.click("Form");
  await untilEnded(main);
  assert.deepEqual(it.got, [["Form", 300]]);
});
