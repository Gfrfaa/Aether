const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Behind, fills, works } = require("../app/behind");
const { createStrip } = require("../app/strip");

const settled = () => new Promise((resolve) => setImmediate(resolve));

// The glass with a fake bar, screen and clock. `is` is what the app would
// answer; `log` is every read, wait, blanking and message to the page.
function glass(t, over = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const is = {
    wanted: true,
    open: true,
    focused: false,
    front: true,
    quiet: false,
    paused: false,
    slow: false,
    busy: false,
    leftOut: true,
    same: false,
    took: 5,
    ...over,
  };
  const log = [];
  let time = 0;
  // A read can be held open: `gate` resolves it.
  let gate = null;
  let live = 0;
  const reader = {
    async drawn() {
      log.push("drawn");
      is.onDrawn?.();
    },
    async read(rect) {
      assert.equal(++live, 1, "one read at a time");
      log.push("read");
      time += is.took;
      if (gate) await gate.promise;
      live--;
      if (is.fails) throw Error("BitBlt");
      const { width, height } = rect;
      const data = Buffer.alloc(width * height * 4);
      return is.refused ? null : { width, height, data, same: is.same };
    },
    clear() {
      assert.equal(live, 0, "never blanked during a read");
      log.push("clear");
    },
  };
  const made = new Behind({
    ...Object.fromEntries(
      [
        "wanted",
        "open",
        "focused",
        "front",
        "quiet",
        "paused",
        "slow",
        "busy",
        "leftOut",
      ].map((name) => [name, () => is[name]]),
    ),
    front: () => (is.focused ? null : is.front),
    now: () => time,
    reader,
    rect: () => ({ x: 0, y: 0, width: 4, height: is.height ?? 2 }),
    send: (value) => log.push(value ? "picture" : "smoked"),
  });
  t.after(() => made.leave("quit"));
  const count = (what) => log.filter((x) => x === what).length;
  return {
    is,
    log,
    made,
    count,
    hold() {
      gate = Promise.withResolvers();
      return () => (gate.resolve(), (gate = null), settled());
    },
    look: () => (made.look(), settled()),
    // Lets `ms` pass, and says how many reads happened in it.
    async pass(ms) {
      const before = count("read");
      for (let i = 0; i < ms; i += 5) {
        time += 5;
        t.mock.timers.tick(5);
        await settled();
      }
      return count("read") - before;
    },
  };
}

test("real glass needs Windows 10 2004, transparency and no high contrast", () => {
  const theme = {
    prefersReducedTransparency: false,
    shouldUseHighContrastColors: false,
  };
  assert.equal(works(theme, "win32", "10.0.26300"), true);
  assert.equal(works(theme, "win32", "10.0.19041"), true);
  assert.equal(works(theme, "win32", "10.0.18363"), false);
  assert.equal(works(theme, "darwin", "25.0.26300"), false);
  assert.equal(works(undefined, "win32", "10.0.26300"), false);
  for (const name of Object.keys(theme))
    assert.equal(
      works({ ...theme, [name]: true }, "win32", "10.0.26300"),
      false,
    );
});

test("a window covers a display only when it reaches every edge", () => {
  const displays = [
    { x: 0, y: 0, width: 1920, height: 1080 },
    { x: -2560, y: 0, width: 2560, height: 1440 },
  ];
  assert.equal(
    fills({ x: 0, y: 0, width: 1920, height: 1080 }, displays),
    true,
  );
  assert.equal(
    fills({ x: -2560, y: 0, width: 2559, height: 1440 }, displays),
    true,
  );
  // Maximised above the taskbar, with Windows' border outside the display.
  assert.equal(
    fills({ x: -8, y: -8, width: 1936, height: 1048 }, displays),
    false,
  );
  assert.equal(
    fills({ x: 100, y: 0, width: 1920, height: 1080 }, displays),
    false,
  );
});

test("it reads 30 times a second while something moves, and 4 once it is still", async (t) => {
  const { is, look, pass, count, log } = glass(t, { took: 0 });
  await look();
  // Twice drawn without the bar before the first read.
  assert.deepEqual(log.slice(0, 4), ["drawn", "drawn", "read", "picture"]);
  const moving = await pass(1000);
  assert.ok(moving >= 29 && moving <= 31, String(moving));
  is.same = true;
  await pass(1100);
  const before = count("picture");
  const still = await pass(2000);
  assert.ok(still >= 7 && still <= 9, String(still));
  assert.equal(count("picture"), before, "an unchanged strip isn't sent");
  assert.equal(count("clear"), 0);
});

test("15 a second with an answer or on battery, 4 while it listens or works", async (t) => {
  const { is, look, pass } = glass(t, { slow: true });
  await look();
  const slow = await pass(1000);
  assert.ok(slow >= 13 && slow <= 16, String(slow));
  is.busy = true;
  await pass(100);
  const busy = await pass(1000);
  assert.ok(busy >= 3 && busy <= 5, String(busy));
});

test("nothing is read unless the bar is open, and nothing is left at rest", async (t) => {
  const { is, look, pass, log } = glass(t, { open: false });
  await look();
  assert.equal(await pass(2000), 0);
  is.open = true;
  await look();
  await pass(100);
  is.open = false;
  await look();
  assert.deepEqual(log.slice(-2), ["smoked", "clear"]);
  log.length = 0;
  assert.equal(await pass(5000), 0);
  assert.deepEqual(log, [], "no timer is left");
});

test("transparency off, gaming mode and the app in front each stop it", async (t) => {
  for (const [name, bad, good] of [
    ["wanted", false, true],
    ["quiet", true, false],
    ["front", false, true],
    ["leftOut", false, true],
  ])
    await t.test(name, async (t) => {
      const { is, look, pass, log } = glass(t);
      await look();
      await pass(100);
      is[name] = bad;
      log.length = 0;
      await look();
      assert.deepEqual(log, ["smoked", "clear"]);
      assert.equal(await pass(1000), 0);
      is[name] = good;
      await look();
      assert.ok((await pass(500)) > 5, "it comes back");
      assert.ok(log.includes("picture"));
    });
});

test("no read from lock to unlock, or from sleep to waking", async (t) => {
  const { is, look, pass, made, log } = glass(t);
  await look();
  made.leave("sleep");
  made.leave("lock");
  await settled();
  assert.deepEqual(log.slice(-3), ["smoked", "clear", "clear"]);
  await look();
  assert.equal(await pass(2000), 0);
  // The laptop wakes on its lock screen.
  made.back("sleep");
  assert.equal(await pass(2000), 0);
  made.back("lock");
  assert.ok((await pass(200)) > 0);
  // Only a bar that is still open starts again.
  made.leave("lock");
  await settled();
  is.open = false;
  made.back("lock");
  assert.equal(await pass(1000), 0);
});

test("with the keyboard in the bar, what was in front before it counts", async (t) => {
  await t.test("never asked: nothing is read", async (t) => {
    const { look, pass } = glass(t, { focused: true });
    await look();
    assert.equal(await pass(1000), 0);
  });
  await t.test("asked just before: that answer holds", async (t) => {
    const { is, made, look, pass } = glass(t, { open: false });
    made.ask();
    Object.assign(is, { open: true, focused: true, front: false });
    await look();
    assert.ok((await pass(200)) > 0);
    // The person goes back to an app that must be left alone.
    is.focused = false;
    await look();
    assert.equal(await pass(500), 0);
    // Clicking into the bar doesn't forget that.
    Object.assign(is, { focused: true, front: true });
    await look();
    assert.equal(await pass(500), 0);
  });
  await t.test("our own window keeps the last answer", async (t) => {
    const { is, look, pass } = glass(t, { front: null });
    await look();
    assert.equal(await pass(500), 0);
    is.front = true;
    await look();
    is.front = null;
    assert.ok((await pass(200)) > 0);
  });
  await t.test("closing the bar forgets it", async (t) => {
    const { is, look, pass } = glass(t);
    await look();
    is.open = false;
    await look();
    Object.assign(is, { open: true, focused: true });
    await look();
    assert.equal(await pass(500), 0);
  });
});

test("it holds still while a picture is taken for an AI", async (t) => {
  const { is, look, pass, log } = glass(t);
  await look();
  await pass(100);
  is.paused = true;
  await pass(50);
  log.length = 0;
  assert.equal(await pass(3000), 0);
  assert.deepEqual(log, [], "the last picture stays");
  // But an app to leave alone still clears it.
  is.front = false;
  await pass(300);
  assert.deepEqual(log.slice(0, 2), ["smoked", "clear"]);
});

test("a question that opens during a read never gets into the glass", async (t) => {
  const { is, look, hold, log, pass } = glass(t);
  await look();
  const release = hold();
  await pass(40);
  log.length = 0;
  is.paused = true;
  await release();
  assert.deepEqual(log, ["clear"], "blanked, and the picture before it stays");
  assert.equal(await pass(1000), 0);
  // The page may be one picture behind, so the next one goes to it.
  is.paused = false;
  await pass(300);
  assert.ok(log.includes("picture"));
});

test("the wait for the next look is never negative", async (t) => {
  let time = 0;
  const waits = [];
  const real = globalThis.setTimeout;
  t.after(() => (globalThis.setTimeout = real));
  globalThis.setTimeout = (fn, ms) => (waits.push(ms), 0);
  const yes = () => true;
  const no = () => false;
  const made = new Behind({
    // A clock that moves between any two looks at it.
    now: () => (time += 45),
    reader: {
      drawn: async () => {},
      read: async () => ({ width: 1, height: 1, data: Buffer.alloc(4) }),
      clear() {},
    },
    ...{ wanted: yes, open: yes, front: yes, leftOut: yes },
    ...{ focused: no, quiet: no, paused: no, slow: no, busy: no },
    rect: () => ({}),
    send() {},
  });
  made.look();
  await settled();
  assert.equal(waits.length, 2, "deadline and next look");
  assert.ok(
    waits.every((ms) => ms >= 0),
    String(waits),
  );
});

test("a read that fails halfway is painted black too", async () => {
  // Windows' own calls, faked: what is selected, painted and freed.
  const log = [];
  let selected = "default";
  const calls = {
    GetDC: () => "screen",
    CreateCompatibleDC: () => "memory",
    CreateCompatibleBitmap: () => "picture",
    SelectObject(_, next) {
      const was = selected;
      selected = next;
      return was;
    },
    PatBlt: () => log.push("black on " + selected),
    DeleteObject: (what) => log.push("freed " + what),
  };
  const ffi = {
    load: () => ({
      func(signature) {
        const name = /(\w+)\(/.exec(signature)[1];
        const call = (...args) => calls[name]?.(...args) ?? 1;
        call.async = (...args) =>
          args.at(-1)(name === "GetDIBits" ? Error("no memory") : null, 1);
        return call;
      },
    }),
  };
  const strip = createStrip(ffi);
  await assert.rejects(strip.read({ x: 0, y: 0, width: 2, height: 2 }));
  strip.clear();
  assert.deepEqual(log, ["black on picture", "freed picture"]);
  assert.equal(selected, "default");
});

test("a read that ends after the bar closed is thrown away", async (t) => {
  const { is, look, hold, log, pass } = glass(t);
  await look();
  const release = hold();
  await pass(40);
  assert.equal(log.at(-1), "read");
  is.open = false;
  await look();
  // The page is cleared at once, the buffers when the read has ended.
  assert.equal(log.at(-1), "smoked");
  await release();
  assert.equal(log.at(-1), "clear");
  assert.ok(!log.slice(log.lastIndexOf("read")).includes("picture"));
  assert.equal(await pass(1000), 0);
});

test("a read that fails or is refused leaves the smoked glass and tries again", async (t) => {
  for (const how of ["fails", "refused"]) {
    await t.test(how, async (t) => {
      const { is, look, pass, log } = glass(t);
      await look();
      is[how] = true;
      log.length = 0;
      await pass(100);
      assert.deepEqual(log, ["read", "smoked", "clear"]);
      const tries = await pass(1000);
      assert.ok(tries >= 3 && tries <= 5, String(tries));
      is[how] = false;
      await pass(300);
      assert.ok(log.slice(-6).includes("picture"));
    });
  }
});

test("three slow reads in a row end it until the bar opens again", async (t) => {
  const { is, look, pass, log } = glass(t, { took: 61 });
  await look();
  assert.equal(await pass(1000), 2);
  assert.deepEqual(log.slice(-2), ["smoked", "clear"]);
  await look();
  assert.equal(await pass(1000), 0);
  is.open = false;
  await look();
  Object.assign(is, { open: true, took: 5 });
  await look();
  assert.ok((await pass(200)) > 0);
});

test("a new page gets the picture again", async (t) => {
  const { is, look, pass, made, count } = glass(t);
  await look();
  is.same = true;
  await pass(500);
  const before = count("picture");
  made.loaded();
  await pass(300);
  assert.equal(count("picture"), before + 1);
});

test("a page that lost its picture gets the next one, also when nothing changed", async (t) => {
  const { is, look, pass, made, count, log } = glass(t);
  await look();
  is.same = true;
  await pass(500);
  const before = count("picture");
  made.again();
  await pass(300);
  assert.equal(count("picture"), before + 1);
  await pass(1000);
  assert.equal(count("picture"), before + 1, "once");
  // It doesn't wait its turn: a question under the bar has just closed.
  made.again();
  assert.equal(await pass(40), 1);
  assert.equal(count("picture"), before + 2);
  // It asked while the page did have one: a no must still clear it.
  made.again();
  is.front = false;
  await look();
  assert.deepEqual(log.slice(-2), ["smoked", "clear"]);
});

test("glass has no forbidden dependencies, storage, logging or export calls", () => {
  const read = (name) =>
    fs.readFileSync(path.join(__dirname, "../app", name), "utf8");
  const needs = (text) =>
    [...text.matchAll(/require\("([^"]+)"\)/g)].map(([, name]) => name);
  assert.deepEqual(needs(read("behind.js")), ["node:os"]);
  assert.deepEqual(needs(read("strip.js")), []);
  for (const name of ["behind.js", "strip.js", "behind-page.js"])
    assert.doesNotMatch(
      read(name),
      /console|perf\b|fetch|import\(|writeFile|WebSocket|localStorage|indexedDB/,
      name,
    );
  // The page's part can't hand a picture out of its one function.
  const page = read("behind-page.js");
  assert.doesNotMatch(
    page,
    /\.send|invoke|toDataURL|toBlob|captureStream|getImageData|postMessage|globalThis|(?:window|self)\.\w+ =/,
  );
  // Only the bar's page has it, and only its closure listens.
  const app = path.join(__dirname, "../app");
  for (const file of fs.readdirSync(app, { recursive: true })) {
    if (!/\.(html|js)$/.test(file)) continue;
    const text = read(file);
    if (file.endsWith(".html"))
      assert.equal(/behind/.test(text), file === "bar.html", file);
    else if (file !== "behind-page.js")
      assert.doesNotMatch(text, /sky\.on\("behind"/, file);
  }
  // Claude's pictures are drawn from the shared screen and nothing else.
  const bar = read("bar.js");
  const media = bar.slice(
    bar.indexOf("async function media("),
    bar.indexOf("// A recording of the person"),
  );
  assert.equal(bar.match(/drawImage\(/g).length, 1);
  assert.match(media, /drawImage\(\s+video,/);
  assert.match(media, /new MediaRecorder\(display,/);
});

test("closing or revoking permission invalidates a read even after reopening", async (t) => {
  for (const reason of ["open", "lock", "front", "quiet", "leftOut"])
    await t.test(reason, async (t) => {
      const { made, is, hold, look, log } = glass(t);
      const finish = hold();
      await look();
      if (reason === "lock") {
        made.leave("lock");
        made.back("lock");
      } else {
        is[reason] = !is[reason];
        await look();
        is[reason] = !is[reason];
        await look();
      }
      await finish();
      assert.equal(log.at(-1), "clear");
      assert.ok(!log.includes("picture"));
    });
});

test("a pause during either initial wait prevents the read", async (t) => {
  const { is, look, count } = glass(t);
  let waits = 0;
  is.onDrawn = () => {
    if (++waits === 2) is.paused = true;
  };
  await look();
  assert.equal(count("read"), 0);
});

test("a stalled read goes plain before completion and retains its buffers", async (t) => {
  const { look, pass, hold, log, count } = glass(t);
  await look();
  const finish = hold();
  await pass(1500);
  assert.equal(log.at(-1), "smoked");
  assert.equal(count("clear"), 0);
  assert.equal(count("read"), 2);
  await finish();
  assert.equal(log.at(-1), "clear");
  assert.equal(count("picture"), 1);
  assert.ok(await pass(500));
});

test("failed picture and clearing messages still release the reader", async (t) => {
  const { made, look, pass, count } = glass(t);
  const send = made.send;
  made.send = () => {
    throw Error("gone");
  };
  made.look();
  await made.reading?.catch(() => {});
  assert.equal(count("clear"), 1);
  assert.equal(made.reading, null);
  made.send = send;
  await pass(500);
  assert.ok(count("picture"));
});

test("resizes respect the next read time but exclusion clears immediately", async (t) => {
  for (const [mode, max] of [
    ["slow", 15],
    ["busy", 4],
  ])
    await t.test(mode, async (t) => {
      const { is, look, pass, count, log } = glass(t, {
        [mode]: true,
        took: 0,
      });
      for (let i = 0; i < 100; i++) {
        await look();
        await pass(10);
      }
      assert.ok(
        count("read") <= max + 1 && count("read") >= max - 1,
        String(count("read")),
      );
      is.front = false;
      await look();
      assert.equal(log.at(-2), "smoked");
    });
});

test("a bar that grew is read at once, within 30 a second", async (t) => {
  for (const when of ["between two reads", "during a read"])
    await t.test(when, async (t) => {
      const { is, look, pass, hold } = glass(t, { busy: true, height: 100 });
      await look();
      await pass(1000);
      const release = when === "during a read" ? hold() : null;
      if (release) await pass(250);
      is.height = 120;
      await look();
      await release?.();
      assert.equal(await pass(35), 1);
      assert.equal(await pass(200), 0, "then its turn counts again");
      assert.equal(await pass(100), 1);
    });
  const { is, look, pass } = glass(t, { busy: true, took: 0 });
  await look();
  let reads = 0;
  for (let i = 0; i < 100; i++) {
    is.height = 100 + i;
    await look();
    reads += await pass(10);
  }
  assert.ok(reads <= 31, String(reads));
  // Not while a question is open: the glass holds still.
  is.paused = true;
  await pass(300);
  is.height = 40;
  await look();
  assert.equal(await pass(1000), 0);
});

test("a failed initial wait needs two fresh frames before any read", async (t) => {
  const { is, log, look, pass, count } = glass(t);
  is.onDrawn = () => {
    throw Error("composition");
  };
  await look();
  assert.equal(count("read"), 0);
  is.onDrawn = null;
  await pass(250);
  assert.deepEqual(log.slice(-4), ["drawn", "drawn", "read", "picture"]);
});

test("a stalled initial wait cannot authorize the next frame", async (t) => {
  const { made, look, pass, count } = glass(t);
  const gate = Promise.withResolvers();
  made.reader.drawn = () => gate.promise;
  await look();
  await pass(1500);
  gate.resolve();
  await settled();
  assert.equal(count("read"), 0);
  assert.equal(count("clear"), 1);
});

test("a change seen before focus cancels an outstanding read", async (t) => {
  const { made, hold, look, is, count } = glass(t);
  const finish = hold();
  await look();
  is.front = false;
  made.ask();
  is.front = true;
  await finish();
  assert.equal(count("picture"), 0);
});
