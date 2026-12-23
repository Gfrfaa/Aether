// The glass of the open bar in main.js (PRODUCT.md GLASS-1 to GLASS-9), with a
// fake bar, a fake reader and a fake Windows. No screen is read.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
// The Windows that it pretends to run on, also on Linux: app/behind.js asks.
require("node:os").release = () => "10.0.26100";
const { EventEmitter } = require("node:events");
const { loadMain, desk, until } = require("./fixtures/main-harness");
const { Visibility } = require("../app/visibility");

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const screenful = { x: 0, y: 0, width: 1000, height: 800 };
const window = { x: 50, y: 60, width: 500, height: 400 };

function glass(t, { is = {}, ...options } = {}) {
  is = { app: "notepad.exe", bounds: window, desktop: false, ...is };
  const theme = Object.assign(new EventEmitter(), {
    prefersReducedTransparency: false,
    shouldUseHighContrastColors: false,
  });
  const power = Object.assign(new EventEmitter(), {
    isOnBatteryPower: () => false,
    getSystemIdleState: () => is.idle ?? "active",
  });
  // Every read, and whether Windows left the bar out at that moment.
  const reads = [];
  let shade = 0;
  const main = loadMain(t, {
    platform: "win32",
    escape: true,
    theme,
    power,
    front: (_, handle) => {
      is.queried?.push(handle);
      const app = is.under && handle === is.under ? is.under : is.app;
      return (
        app && {
          id: app,
          name: app,
          pid: app === path.basename(process.execPath) ? process.pid : -1,
        }
      );
    },
    driver: desk({
      activates() {},
      focus() {},
      leftOut: (win) => win.leftOut,
      fullScreen: () => is.game === true,
      fullScreenApp: () => is.shell === true || is.game === true,
      active: () => is.app ?? "unknown-window",
      foregroundBounds: (handle) => {
        is.queried?.push(handle);
        if (is.switch) is.app = "keepass.exe";
        return is.bounds;
      },
      behindOwn: () =>
        is.under
          ? { window: is.under, bounds: is.underBounds ?? window }
          : null,
      bareDesktop: (handle) => {
        is.queried?.push(handle);
        return is.desktop;
      },
      windowBounds: () => ({ x: 7, y: 7, width: 4, height: 2 }),
      strip: () => ({
        drawn: async () => {
          await is.present?.();
        },
        clear() {},
        async read(rect) {
          reads.push({ ...rect, leftOut: main.bar.leftOut });
          const data = Buffer.alloc(rect.width * rect.height * 4, ++shade);
          return { ...rect, data, same: false };
        },
      }),
    }),
    ...options,
  });
  const { bar } = main;
  const events = new EventEmitter();
  // The bar's window tells what happens to it, as Electron's does.
  const say = (name, change) => {
    const real = bar[name];
    bar[name] = (...args) => {
      const was = [bar.visible, bar.focused];
      change?.();
      real(...args);
      if (was[0] !== bar.visible) events.emit(bar.visible ? "show" : "hide");
      if (was[1] && !bar.focused) events.emit("blur");
    };
  };
  bar.on = (name, fn) => events.on(name, fn);
  bar.setBounds = bar.setShape = () => {};
  bar.blur = () => {};
  bar.focus = () => (bar.focused = true);
  say("hide", () => (bar.focused = false));
  for (const name of ["show", "showInactive"]) say(name);
  // Every change of protection while the bar can be seen.
  const seen = [];
  const protect = bar.setContentProtection;
  bar.setContentProtection = (on) => {
    protect(on);
    if (bar.visible) seen.push(on);
  };
  // The real way the bar steps aside and comes back.
  const aside = Object.assign(main.hooks.visibility, { win: bar });
  for (const name of ["park", "restore", "review"])
    aside[name] = Visibility.prototype[name];
  const orb = main.inside.useOrb();
  main.send("held", false, false);
  orb.rest();
  const behind = main.inside.useGlass();
  t.after(() => behind.leave("quit"));
  const pictures = () =>
    main.sent.filter(([channel]) => channel === "behind").map(([, v]) => !!v);
  return {
    main,
    bar,
    orb,
    aside,
    behind,
    is,
    theme,
    power,
    reads,
    seen,
    pictures,
    // How many reads happen from now on, in a moment.
    async more(ms = 90) {
      await wait(40);
      const before = reads.length;
      await wait(ms);
      return reads.length - before;
    },
    leave: () => ((bar.focused = false), events.emit("blur")),
  };
}
const smoked = async (it, why) => {
  assert.equal(await it.more(), 0, why);
  assert.notEqual(it.pictures().at(-1), true, why + ": the page has none");
};

test("the open bar reads its own rectangle, the orb and a hidden bar nothing", async (t) => {
  const it = glass(t);
  assert.equal(it.bar.leftOut, true);
  await smoked(it, "the orb");
  await it.main.inside.show({ listen: false });
  assert.ok((await it.more()) > 0);
  assert.deepEqual(it.reads[0], {
    ...{ x: 7, y: 7, width: 4, height: 2 },
    leftOut: true,
  });
  // The picture goes to the bar's page and nowhere else.
  assert.ok(it.pictures().includes(true));
  assert.ok(
    it.main.sent.every(([channel, value]) =>
      channel === "behind"
        ? true
        : !JSON.stringify(value ?? "").includes("data"),
    ),
  );
  it.orb.close();
  await until(() => it.orb.resting);
  await smoked(it, "at rest again");
  it.orb.sendAway();
  await smoked(it, "hidden");
});

test("every way the bar opens asks who is in front first", async (t) => {
  const ways = {
    show: (it) => it.main.inside.show({ listen: false }),
    wake: (it) => it.main.send("held", true, true),
    async restore(it) {
      await ways.wake(it);
      it.leave();
      it.aside.park();
      await wait(20);
      it.reads.length = 0;
      it.aside.restore();
    },
  };
  const why = {
    "an app to leave alone": { app: "keepass.exe" },
    "a game without a border": { bounds: screenful },
    "a game": { game: true },
    "a video in full screen": { shell: true },
    "no answer": { bounds: null },
    "unidentified process": { app: null },
    // The bar itself, before Electron says it has the keyboard.
    "Aether itself": { app: path.basename(process.execPath) },
  };
  for (const [way, open] of Object.entries(ways)) {
    for (const [name, is] of Object.entries(why))
      await t.test(`${way}: ${name}`, async (t) => {
        const it = glass(t, { is });
        await open(it);
        await smoked(it, name);
        assert.equal(it.reads.length, 0);
      });
    for (const [name, is] of [
      ["the bare desktop", { bounds: screenful, desktop: true }],
      ["a maximised window", { bounds: { ...screenful, height: 760 } }],
    ])
      await t.test(`${way}: ${name}`, async (t) => {
        const it = glass(t, { is });
        await open(it);
        assert.ok((await it.more()) > 0);
      });
  }
});

// The owner's: "u got rid of the liquid glass". Right after the start Aether is in
// front itself and saw nobody else before, so the bar stayed solid.
test("opened with Aether itself in front, it asks about the window behind", async (t) => {
  const app = path.basename(process.execPath);
  for (const [is, reads] of [
    [{ under: "notepad.exe" }, true],
    [{ under: "keepass.exe" }, false],
    [{ under: "game.exe", underBounds: screenful }, false],
    [{}, false],
  ]) {
    const it = glass(t, { is: { app, ...is } });
    await it.main.inside.show({ listen: false });
    assert.equal((await it.more()) > 0, reads, JSON.stringify(is));
    it.behind.leave("quit");
  }
});

test("a parked bar shown for a question reads nothing", async (t) => {
  const it = glass(t);
  it.main.send("held", true, true);
  await it.more();
  it.aside.park();
  it.aside.review(true);
  assert.equal(it.bar.visible, true);
  await smoked(it, "parked");
});

test("an app to leave alone that comes to the front clears an open bar with a draft", async (t) => {
  const it = glass(t);
  await it.main.inside.show({ listen: false });
  it.main.send("held", true, false);
  assert.ok((await it.more()) > 0);
  it.is.app = "KeePassXC.exe";
  it.leave();
  assert.equal(it.pictures().at(-1), false, "at once");
  await smoked(it, "in front");
  // A click into the bar doesn't make it forget who was there.
  it.main.inside.orbPressed();
  it.bar.focused = true;
  await smoked(it, "behind a bar with the keyboard");
  it.is.app = "notepad.exe";
  it.leave();
  assert.ok((await it.more()) > 0);
});

test("Aether's own Settings never changes the answer about the app behind it", async (t) => {
  for (const [app, may] of [
    ["keepass.exe", false],
    ["notepad.exe", true],
  ])
    await t.test(app, async (t) => {
      const it = glass(t, { is: { app } });
      await it.main.inside.show({ listen: false });
      it.main.send("held", true, false);
      assert.equal((await it.more()) > 0, may);
      // Settings takes the keyboard from the bar, and gives it back.
      it.is.app = path.basename(process.execPath);
      it.main.inside.settingsWindow.focused = () => true;
      it.leave();
      assert.equal((await it.more()) > 0, may, "Settings in front");
      it.main.inside.settingsWindow.focused = () => false;
      it.bar.focused = true;
      it.behind.look();
      // A still glass looks four times a second.
      assert.equal((await it.more(300)) > 0, may, "back in the bar");
      assert.equal(it.pictures().includes(true), may);
    });
});

test("the low-resource setting, transparency and contrast each end it", async (t) => {
  const it = glass(t);
  it.main.send("held", true, true);
  assert.ok((await it.more()) > 0);
  it.main.inside.setConfig({ lowResource: true });
  it.behind.look();
  await smoked(it, "low resource");
  it.main.inside.setConfig({ lowResource: false });
  it.behind.look();
  assert.ok((await it.more()) > 0);
  for (const name of [
    "prefersReducedTransparency",
    "shouldUseHighContrastColors",
  ]) {
    it.theme[name] = true;
    it.theme.emit("updated");
    assert.equal(it.bar.leftOut, true, "still protected until the plain frame");
    const [, picture, id] = it.main.sent.findLast(
      ([channel]) => channel === "behind",
    );
    assert.equal(picture, null);
    assert.ok(Number.isSafeInteger(id));
    const elsewhere = { ...it.main.fromBar, senderFrame: {} };
    it.main.ipcMain.emit("glass-cleared", elsewhere, id);
    it.main.send("glass-cleared", id - 1);
    await wait(5);
    assert.equal(it.bar.leftOut, true);
    it.main.send("glass-cleared", id);
    await smoked(it, name);
    // Then the bar is in the person's own pictures again.
    assert.equal(it.bar.leftOut, false, name);
    it.theme[name] = false;
    it.theme.emit("updated");
    assert.equal(it.bar.leftOut, true, name);
    assert.ok((await it.more()) > 0);
  }
});

test("a locked or sleeping laptop reads nothing until Windows says it is back", async (t) => {
  const it = glass(t);
  it.main.send("held", true, true);
  assert.ok((await it.more()) > 0);
  it.power.emit("suspend");
  it.power.emit("lock-screen");
  await smoked(it, "asleep");
  it.power.emit("resume");
  await smoked(it, "still locked");
  it.power.emit("unlock-screen");
  assert.ok((await it.more()) > 0);
});

test("the bar is left out from the orb to the bar and back, with no gap", async (t) => {
  const it = glass(t);
  it.seen.length = 0;
  it.orb.wake();
  it.main.send("held", true, true);
  it.leave();
  it.aside.park();
  it.aside.restore();
  await it.main.inside.show({ listen: false });
  it.main.send("held", false, false);
  it.orb.close();
  await until(() => it.orb.resting);
  // Hidden at rest, then opened.
  it.orb.sendAway();
  await it.main.inside.show({ listen: false });
  assert.ok(it.seen.length > 0);
  assert.ok(it.seen.every(Boolean), String(it.seen));
  assert.ok(it.reads.every((read) => read.leftOut));
});

test("it holds still from the start to the end of every picture for an AI", async (t) => {
  const answers = [];
  const it = glass(t, { media: () => undefined });
  it.main.send("held", true, true);
  assert.ok((await it.more()) > 0);
  const taking = it.main.inside.media("frame").then((v) => answers.push(v));
  const [, , { id }] = await (async () => {
    const asked = () =>
      it.main.sent.find(([c, name]) => c === "ui" && name === "media");
    await until(asked);
    return asked();
  })();
  assert.equal(await it.more(), 0);
  assert.equal(it.pictures().at(-1), true, "its last picture stays");
  it.main.ipcMain.emit(
    "result",
    it.main.fromBar,
    id,
    "data:image/jpeg;base64,AAAA",
  );
  await taking;
  assert.equal(answers.length, 1);
  await until(() => it.behind.reading || it.behind.timer);
  assert.ok((await it.more(300)) > 0);
});

test("quitting ends it", async (t) => {
  const it = glass(t);
  it.main.send("held", true, true);
  assert.ok((await it.more()) > 0);
  it.main.appEvents.emit("will-quit");
  await smoked(it, "quit");
});

test("glass checks one handle once and rejects a switch during the check", (t) => {
  const { is, behind } = glass(t);
  is.queried = [];
  is.switch = true;
  assert.equal(behind.front(), false);
  assert.deepEqual(is.queried, Array(3).fill("notepad.exe"));
});

test("an unidentified window revokes a previous yes", async (t) => {
  const it = glass(t);
  it.main.send("held", true, true);
  await until(() => it.pictures().includes(true));
  it.is.app = null;
  it.leave();
  assert.equal(it.pictures().at(-1), false);
  await smoked(it, "unknown");
});

test("a full-screen notification stops a focused bar", async (t) => {
  const it = glass(t);
  await it.main.inside.show({ listen: false });
  await until(() => it.pictures().includes(true));
  assert.ok(it.bar.focused);
  it.main.inside.fullScreenTold(true);
  assert.equal(it.pictures().at(-1), false);
  await smoked(it, "full screen");
});

test("a crosshair that Windows calls full screen all day keeps the glass (L11)", async (t) => {
  const it = glass(t);
  // Told while the person's own window was in front, and that doesn't cover.
  it.main.inside.fullScreenTold(true);
  it.main.send("held", true, true);
  await until(() => it.pictures().includes(true));
  assert.ok(!it.bar.focused);
  // Told while the bar has the keyboard: nobody can look, so it stops.
  await it.main.inside.show({ listen: false });
  it.main.inside.fullScreenTold(true);
  assert.equal(it.pictures().at(-1), false);
  const before = it.reads.length;
  it.behind.look();
  assert.equal(it.reads.length, before);
  // Their own window is in front again: now it can be looked at.
  it.leave();
  await until(() => it.reads.length > before);
});

test("a windowed game is covered by gaming mode, not its name", async (t) => {
  const it = glass(t, { is: { app: "sample-game.exe" } });
  const store = it.main.inside.stored();
  const { id, ok } = store.add("modeOn", { mode: "gaming", changes: [] });
  assert.ok(ok);
  it.main.send("held", true, true);
  await smoked(it, "gaming mode");
  store.remove("modeOn", id);
  it.behind.look();
  await until(() => it.reads.length);
});

test("readback freezes glass while the voice question is pending", async (t) => {
  const it = glass(t);
  it.main.send("held", true, true);
  await until(() => it.reads.length);
  const answer = it.main.inside.readBack.ask(
    "sample",
    new AbortController().signal,
  );
  assert.equal(await it.more(320), 0);
  it.main.send("readback", "cancel");
  await answer;
  assert.ok(await it.more(350));
});

test("startup needs a known unlocked desktop", async (t) => {
  for (const idle of ["locked", "unknown", "idle"])
    await t.test(idle, async (t) => {
      const it = glass(t, { is: { idle } });
      it.main.send("held", true, true);
      if (idle !== "idle") {
        await smoked(it, idle);
        assert.equal(it.reads.length, 0);
        it.power.emit("unlock-screen");
      }
      await until(() => it.reads.length);
    });
});

test("only the bar's own page can ask for the picture again", async (t) => {
  const it = glass(t);
  it.main.send("held", true, true);
  await until(() => it.pictures().includes(true));
  const elsewhere = { ...it.main.fromBar, senderFrame: {} };
  it.main.ipcMain.emit("glass-again", elsewhere);
  assert.equal(it.behind.wants, false);
  it.main.send("glass-again");
  assert.equal(it.behind.wants, true);
});

test("a late plain frame cannot release protection over a new picture", async (t) => {
  const it = glass(t);
  it.main.send("held", true, true);
  await until(() => it.pictures().includes(true));
  const present = Promise.withResolvers();
  it.is.present = () => present.promise;
  it.theme.prefersReducedTransparency = true;
  it.theme.emit("updated");
  const [, , id] = it.main.sent.findLast(([name]) => name === "behind");
  it.main.send("glass-cleared", id);
  assert.equal(it.bar.leftOut, true);
  it.is.present = null;
  it.theme.prefersReducedTransparency = false;
  it.theme.emit("updated");
  await until(() => it.pictures().at(-1) === true);
  it.theme.prefersReducedTransparency = true;
  it.theme.emit("updated");
  present.resolve();
  await wait(10);
  assert.equal(it.bar.leftOut, true);
});
