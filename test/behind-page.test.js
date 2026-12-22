// The page's part of the real glass (app/behind-page.js), with a small fake page
// and a fake graphics card: which pieces are clear, when, and what is left when
// the picture goes. How it looks can only be seen on a real graphics card.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Mood, brightness, FRAGMENT } = require("../app/behind-page");

const read = (name) =>
  fs.readFileSync(path.join(__dirname, "../app", name), "utf8");
const tokens = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../design/tokens.json"), "utf8"),
);
const color = (name) =>
  [1, 3, 5].map((at) =>
    parseInt(tokens.color[name].$value.slice(at, at + 2), 16),
  );
const luminance = (rgb) =>
  rgb
    .map((n) => n / 255)
    .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4))
    .reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/* ---------- a graphics card that remembers what is on it */
function card(fail) {
  const log = { drawn: [], textures: [], shows: false };
  let texture = null;
  let target = null; // the texture being erased, or null for the canvas
  let values = {};
  const calls = {
    getExtension: () => null,
    getProgramParameter: () => !fail.link,
    getSyncParameter: () => (fail.slow ? "UNSIGNALED" : "SIGNALED"),
    getError: () => (fail.full ? 1 : 0),
    getUniformLocation: (_, name) => name,
    isContextLost: () => !!fail.lost,
    createFramebuffer: () => "eraser",
    createTexture() {
      log.textures.push((texture = { levels: 0, wiped: new Set() }));
      return texture;
    },
    texStorage2D: (_, levels) => (texture.levels = levels),
    texSubImage2D(...all) {
      if (fail.upload) throw Error("upload");
      texture.data = all.at(-1).slice();
      texture.wiped.clear();
    },
    bindFramebuffer: (_, to) => (target = to && {}),
    framebufferTexture2D: (_, _a, _b, to, level) => (target = { to, level }),
    clear() {
      if (fail.erase) throw Error("erase");
      if (target) target.to.wiped.add(target.level);
      else log.shows = false;
    },
    deleteTexture: (old) => (old.gone = true),
    drawArrays() {
      if (fail.draw) throw Error("draw");
      log.shows = true;
      log.drawn.push({ ...values });
    },
  };
  for (const n of [1, 2, 4])
    calls[`uniform${n}f`] = (name, ...v) =>
      (values = { ...values, [name]: n === 1 ? v[0] : v });
  const gl = new Proxy(calls, {
    get: (_, name) =>
      calls[name] ?? (/^[A-Z\d_]+$/.test(name) ? name : () => ({})),
  });
  return { gl, log };
}

function page({ fail = {}, scale = 1, platform = "Win32", prefers = "" } = {}) {
  let timers = [];
  let frames = [];
  let serial = 0;
  let time = 0;
  const { gl, log } = card(fail);
  const watchers = [];
  const queries = [];
  const heard = {};
  const node = (id = "", box = [0, 0, 0, 0]) => {
    const classes = new Set();
    const styles = {};
    const listeners = {};
    const camel = (name) =>
      name.replace("data-", "").replace(/-(\w)/g, (_, c) => c.toUpperCase());
    const self = {
      id,
      box,
      children: [],
      dataset: {},
      hidden: true,
      animations: [],
      style: {
        setProperty: (name, value) => (styles[name] = String(value)),
        getPropertyValue: (name) => styles[name] ?? "",
        removeProperty: (name) => delete styles[name],
      },
      classList: {
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
        contains: (name) => classes.has(name),
        toggle: (name, on) => classes[on ? "add" : "delete"](name),
      },
      get className() {
        return [...classes].join(" ");
      },
      set className(value) {
        for (const name of value.split(" ")) classes.add(name);
      },
      setAttribute() {},
      removeAttribute: (name) => delete self.dataset[camel(name)],
      toggleAttribute(name, on) {
        if (on) self.dataset[camel(name)] = "";
        else delete self.dataset[camel(name)];
      },
      append: (...inside) => self.children.push(...inside),
      prepend: (child) => self.children.unshift(child),
      addEventListener: (name, fn) => (listeners[name] ??= []).push(fn),
      tell: (name, event = {}) =>
        listeners[name]?.forEach((fn) =>
          fn({ target: self, button: 0, preventDefault() {}, ...event }),
        ),
      closest: (selector) =>
        selector
          .split(", ")
          .some((s) => s === "#" + id || classes.has(s.slice(1)))
          ? self
          : null,
      querySelectorAll: () => [],
      getAnimations: () => self.animations,
      getContext: () => (fail.missing ? null : gl),
      get offsetWidth() {
        return self.box[2];
      },
      getBoundingClientRect() {
        const [x, y, width, height] = self.box;
        const by = Number(styles["--press"]) || 1;
        return {
          x: x - (width * (by - 1)) / 2,
          y: y - (height * (by - 1)) / 2,
          width: width * by,
          height: height * by,
        };
      },
    };
    return self;
  };
  const parts = {
    bar: node("bar", [0, 0, 80, 42]),
    command: node("command", [0, 0, 80, 42]),
    card: node("card"),
    sheet: node("sheet"),
    settings: node("settings"),
    bead: node("bead"),
    go: node("go"),
  };
  parts.go.classList.add("rnd");
  let asked = 0;
  const wave = { target: 0.4, sets: [], set: (v) => wave.sets.push(v) };
  class Watcher {
    constructor(fn) {
      watchers.push(fn);
    }
    observe() {}
  }
  const context = vm.createContext({
    wave,
    navigator: { platform },
    document: {
      getElementById: (id) => parts[id] ?? null,
      createElement: () => node(),
      addEventListener() {},
      documentElement: node(),
    },
    getComputedStyle: () => ({
      borderTopLeftRadius: "21px",
      getPropertyValue: (name) =>
        tokens.glass[name.replace("--glass-", "")]?.$value ?? "",
    }),
    ResizeObserver: Watcher,
    MutationObserver: Watcher,
    addEventListener: (name, fn) => (heard[name] ??= []).push(fn),
    setTimeout: (fn, ms, ...args) => (
      timers.push({ fn: () => fn(...args), at: time + ms, id: ++serial }),
      serial
    ),
    clearTimeout: (id) => (timers = timers.filter((timer) => timer.id !== id)),
    requestAnimationFrame: (fn) => (frames.push({ fn, id: ++serial }), serial),
    cancelAnimationFrame: (id) =>
      (frames = frames.filter((frame) => frame.id !== id)),
    performance: { now: () => time },
    matchMedia(query) {
      const made = {
        query,
        get matches() {
          return prefers && query.includes(prefers);
        },
        addEventListener: (_, fn) => (made.changed = fn),
      };
      queries.push(made);
      return made;
    },
    sky: {
      on(name, fn) {
        assert.equal(name, "behind");
        heard.behind = fn;
        return () => asked++;
      },
    },
    get innerWidth() {
      return parts.bar.box[2];
    },
    get innerHeight() {
      return parts.bar.box[3];
    },
    devicePixelRatio: scale,
  });
  context.window = context;
  const it = {
    parts,
    log,
    wave,
    get canvas() {
      return parts.bar.children.find((n) => n.className === "glass-picture");
    },
    listens: () => !!heard.behind,
    asked: () => asked,
    // A picture of `width` by `height` in one grey, as physical pixels.
    picture(width = 80 * scale, height = 42 * scale, grey = 240) {
      const data = new Uint8Array(width * height * 4).fill(grey);
      heard.behind({ width, height, data });
      return data;
    },
    clear: () => heard.behind(null),
    changed: () => watchers.forEach((fn) => fn([])),
    // Runs what waits, for `ms`, a frame every 16.
    pass(ms = 0) {
      for (const end = time + ms; ; time += 16) {
        const due = timers.filter((timer) => timer.at <= time);
        timers = timers.filter((timer) => timer.at > time);
        for (const { fn } of due) fn();
        for (const { fn } of frames.splice(0)) fn(time);
        if (time >= end) return;
      }
    },
    waiting: () => timers.length + frames.length,
    lose() {
      fail.lost = true;
      it.canvas.tell("webglcontextlost");
    },
    restore() {
      fail.lost = false;
      it.canvas.tell("webglcontextrestored");
      it.pass(16);
    },
    prefer(value) {
      prefers = value;
      for (const query of queries) query.changed?.();
    },
    tell: (name) => heard[name]?.forEach((fn) => fn({})),
    live: () => ["command", "card"].filter((id) => "live" in parts[id].dataset),
  };
  for (const name of ["glass.js", "glass-boot.js", "behind-page.js"])
    vm.runInContext(read(name), context);
  return it;
}
// Nothing of the picture is on the page or on the graphics card.
function gone(it, why) {
  assert.deepEqual(it.live(), [], why);
  assert.equal(it.canvas.hidden, true, why);
  assert.deepEqual([it.canvas.width, it.canvas.height], [1, 1], why);
  for (const texture of it.log.textures) {
    assert.ok(texture.gone, why);
    assert.equal(texture.wiped.size, texture.levels, why + ": every copy");
  }
}

/* ---------- light or dark */
const white = 0.94;
const dark = 0.14;
// Feeds level(t) every 33 ms, as the app does. Says when the words changed.
function run(level, ms, options) {
  const mood = new Mood();
  const swaps = [];
  let was = null;
  for (let t = 0; t <= ms; t += 33) {
    const light = mood.feed(level(t), t, options) >= 0.5;
    if (was !== null && light !== was) swaps.push(t);
    was = light;
  }
  return { swaps, light: was };
}
const flips = (level, ms) => run(level, ms).swaps.length;

test("the glass follows a real change once, and soon", () => {
  // A cut from one page to another, one that fades in, and the end of
  // something that moved until then.
  const cut = (from, to) => (t) => (t < 990 ? from : to);
  const fade = (from, to) => (t) =>
    from + (to - from) * Math.min(1, Math.max(0, (t - 990) / 250));
  const moved = (from, to) => (t) =>
    t < 990 ? from + 0.05 * Math.sin(t / 60) : to;
  for (const [from, to] of [
    [white, dark],
    [dark, white],
  ])
    for (const [level, reading, most] of [
      [cut, false, 270],
      [cut, true, 270],
      [fade, false, 520],
      [moved, false, 720],
      [moved, true, 950],
    ]) {
      const { swaps, light } = run(level(from, to), 8000, { reading });
      assert.equal(swaps.length, 1);
      assert.equal(light, to === white);
      assert.ok(swaps[0] - 990 <= most, String(swaps[0] - 990));
    }
});

test("another app every two or four seconds never leaves the wrong glass for long", () => {
  for (const every of [2000, 4000])
    for (const reading of [false, true]) {
      const mood = new Mood();
      let wrong = 0;
      for (let t = 0; t < 60000; t += 16) {
        const light = Math.floor(t / every) % 2 === 0;
        const mix = mood.feed(light ? white : dark, t, { reading });
        wrong = mix >= 0.5 === light ? 0 : wrong + 16;
        assert.ok(wrong <= 270, `${every}: ${wrong} ms at ${t}`);
      }
    }
});

test("nothing that moves makes it blink", () => {
  const near = (t) => 0.63 + 0.06 * Math.sin(t / 90);
  assert.equal(flips(near, 20000), 0, "near the limit");
  const every = (ms) => (t) => (t % (2 * ms) < ms ? white : dark);
  assert.equal(flips(every(200), 20000), 0, "fast scrolling");
  // A video cuts from shot to shot too, but its pictures never stand still.
  const video = (t) => every(2000)(t) + 0.03 * Math.sin(t / 110);
  assert.ok(flips(video, 30000) <= 3, "a video");
  // The first cut after a pause turns it, and the ones close behind don't.
  assert.ok(flips((t) => (t < 990 ? white : every(200)(t)), 20000) <= 1);
  // The screen stood still for a while: what was seen counts, not the pause.
  const paused = new Mood();
  paused.feed(white, 0);
  paused.feed(dark, 9000);
  assert.ok(paused.average > 0.9 && !paused.settled);
});

test("with reduced motion the change is one step", () => {
  const still = new Mood();
  still.feed(white, 0);
  for (let t = 33; t < 3000; t += 33)
    assert.ok([0, 1].includes(still.feed(dark, t, { still: true })));
  assert.equal(still.mix, 0);
});

test("brightness reads BGRX", () => {
  const pixel = (...bgrx) => ({
    data: Uint8Array.from(Array(64).fill(bgrx).flat()),
    width: 8,
    height: 8,
  });
  assert.ok(brightness(pixel(0, 0, 255, 0)) < brightness(pixel(0, 255, 0, 0)));
  assert.ok(Math.abs(brightness(pixel(255, 255, 255, 0)) - 1) < 1e-6);
});

/* ---------- words */
test("the shader's own limit keeps every word at 4.5 to 1 over any brightness", () => {
  // limit() as the shader has it, read as JavaScript.
  const [, body] = /float limit\(float y\) \{([\s\S]*?)\n\}/.exec(FRAGMENT);
  const limit = new Function(
    "y",
    "light",
    "const {pow, min} = Math, mix = (a, b, t) => a + (b - a) * t;" +
      body.replace(/float /g, "const "),
  );
  const step = Number(/mix \* (0\.\d+) :/.exec(read("behind-page.js"))[1]);
  const words = {
    dark: ["white", "dark-glass-text-2", "dark-glass-warn"],
    light: ["light-glass-text", "light-glass-text-2", "light-glass-warn"],
  };
  for (let y = 0; y <= 1; y += 0.002) {
    for (const [at, names] of [
      [0, words.dark],
      [1, words.light],
    ])
      for (const name of names) {
        const read = ratio(luminance(color(name)), limit(y, at));
        assert.ok(read >= 4.5, `${name} over ${y}: ${read.toFixed(2)}`);
      }
    // While it turns every word is pure white, then pure black.
    for (let mix = 0; mix <= 1; mix += 0.01) {
      const light = mix < 0.5 ? mix * step : 1 - (1 - mix) * step;
      const read = ratio(mix < 0.5 ? 1 : 0, limit(y, light));
      assert.ok(read >= 4.55, `turning ${mix} over ${y}: ${read.toFixed(2)}`);
    }
  }
});

test("the words change in the frame in which the glass passes half way", () => {
  const it = page();
  it.picture();
  assert.equal(it.parts.bar.dataset.tone, "light");
  assert.equal(it.log.drawn.at(-1).light, 1);
  it.pass(1000);
  assert.equal(it.waiting(), 0, "nothing runs while nothing changes");
  const { sets } = it.wave;
  sets.length = 0;
  it.picture(80, 42, 20);
  const seen = [];
  for (let n = 0; n < 60; n++) {
    it.pass(16);
    const { tone, turning } = it.parts.bar.dataset;
    seen.push([tone, turning === "", it.log.drawn.at(-1).light]);
  }
  for (const [tone, turning, light] of seen) {
    assert.equal(tone, light < 0.5 ? "dark" : "light");
    if (light > 0 && light < 1) assert.ok(turning);
    assert.ok(light <= 0.46 || light >= 0.54, "not exactly half way");
  }
  assert.deepEqual(seen.at(-1), ["dark", false, 0]);
  // The level wave takes the new colours, also with reduced motion.
  assert.deepEqual(sets, [0.4]);
  assert.equal(it.waiting(), 0);
});

/* ---------- where and when */
test("only the open bar and its answer get it", () => {
  const it = page();
  const { bar, command, card, sheet, settings } = it.parts;
  assert.equal(command.dataset.lens, "bar");
  sheet.dataset.kind = "reply";
  it.picture();
  assert.deepEqual(it.live(), ["command"]);
  // The card just opened: the picture is still the one of the bar alone.
  Object.assign(bar.box, [0, 0, 112, 110]);
  Object.assign(command.box, [16, 0, 80, 42]);
  Object.assign(card.box, [0, 50, 112, 60]);
  it.changed();
  assert.deepEqual(it.live(), ["command"]);
  // It lies where it was: 16 further in, as the window grew round its middle.
  assert.deepEqual(it.log.drawn.at(-1).shown, [16, 0, 80, 42]);
  assert.deepEqual(it.log.drawn.at(-1).box, [16, 0, 80, 42]);
  assert.deepEqual([it.canvas.width, it.canvas.height], [112, 110]);
  it.picture(112, 110);
  assert.deepEqual(it.live(), ["command", "card"]);
  assert.deepEqual(it.log.drawn.at(-1).shown, [0, 0, 112, 110]);
  assert.deepEqual(it.log.drawn.at(-1).box, [0, 50, 112, 60]);
  // Settings is solid, and the glass is back when it closes.
  settings.hidden = false;
  it.changed();
  assert.deepEqual([it.live(), bar.dataset.tone], [[], "dark"]);
  settings.hidden = true;
  it.changed();
  assert.equal(it.live().length, 2);
  // At rest nothing is kept.
  bar.classList.add("orb");
  it.changed();
  assert.equal(command.dataset.lens, "orb");
  gone(it, "the orb");
  // Other systems never listen for a picture.
  assert.equal(page({ platform: "MacIntel" }).listens(), false);
  // Other windows have no such layer.
  for (const name of ["controls/review.html", "settings.html", "working.html"])
    assert.doesNotMatch(read(name), /behind/);
});

test("“Did Aether hear you right?” forgets the picture and asks for a new one", () => {
  const it = page();
  const { bar, sheet } = it.parts;
  it.picture();
  const before = it.asked();
  sheet.dataset.kind = "readback";
  it.changed();
  gone(it, "a question");
  assert.equal(bar.dataset.tone, "light", "as it was");
  // One that was on its way doesn't stay either.
  it.picture();
  gone(it, "a late picture");
  assert.equal(it.asked(), before);
  // It closes: solid until there is a new picture, never the old one.
  sheet.dataset.kind = "";
  it.changed();
  it.changed();
  assert.equal(it.asked(), before + 1, "once");
  assert.deepEqual(it.live(), []);
  it.picture(80, 42, 20);
  assert.deepEqual(it.live(), ["command"]);
  assert.equal(bar.dataset.tone, "dark", "at once");
});

test("a card that grows by a line stays clear, and the canvas grows with it", () => {
  const it = page({ scale: 1.25 });
  const { bar, command, card, sheet } = it.parts;
  sheet.dataset.kind = "reply";
  Object.assign(bar.box, [0, 0, 112, 136]);
  Object.assign(command.box, [16, 0, 80, 42]);
  Object.assign(card.box, [0, 50, 112, 86]);
  it.picture(140, 170);
  it.pass(500);
  // The page grows first and the window after it. Both before a new picture.
  for (const [grown, window] of [
    [107, 136],
    [107, 158],
    [208, 260],
  ]) {
    card.box[3] = grown;
    bar.box[3] = window;
    it.changed();
    assert.deepEqual(it.live(), ["command", "card"], grown + " in " + window);
    const { box, shown } = it.log.drawn.at(-1);
    assert.deepEqual(box, [0, 50, 112, grown]);
    assert.deepEqual(shown, [0, 0, 112, 136], "the picture isn't stretched");
    assert.equal(it.canvas.height, Math.ceil(window * 1.25));
  }
  // A window that changed size is drawn twice more, in the next two frames.
  const drawn = it.log.drawn.length;
  it.pass(100);
  assert.equal(it.log.drawn.length, drawn + 2 * 2, "bar and card, twice");
  assert.equal(it.waiting(), 0);
  // The bar widens a little before the next picture. Far more is no longer it.
  command.box[2] = 88 + 32;
  command.box[0] = -4;
  it.changed();
  assert.ok(it.live().includes("command"));
  Object.assign(command.box, [-40, 0, 192, 42]);
  it.changed();
  assert.ok(!it.live().includes("command"));
});

test("opening from the orb waits for the first picture, not in the last colours", () => {
  const it = page();
  const { bar, command } = it.parts;
  const waits = () => "waits" in command.dataset;
  const open = () => {
    bar.classList.add("orb");
    it.changed();
    bar.classList.remove("orb");
    it.changed();
  };
  it.picture(80, 42, 20);
  open();
  assert.equal(bar.dataset.tone, "dark", "from last time");
  assert.deepEqual([waits(), it.live()], [true, []]);
  it.pass(64);
  it.picture();
  assert.deepEqual([waits(), it.live()], [false, ["command"]]);
  assert.equal(bar.dataset.tone, "light");
  assert.equal(it.log.drawn.at(-1).light, 1, "at once");
  // None comes: solid after a moment. A no: solid at once.
  it.pass(300);
  open();
  it.pass(300);
  assert.deepEqual([waits(), it.live()], [false, []]);
  open();
  assert.ok(waits());
  it.clear();
  assert.equal(waits(), false);
  // Without a graphics card there is nothing to wait for.
  const plain = page({ fail: { missing: true } });
  plain.parts.bar.classList.add("orb");
  plain.changed();
  plain.parts.bar.classList.remove("orb");
  plain.changed();
  assert.equal("waits" in plain.parts.command.dataset, false);
});

test("a stretch, a press and the swings of an error are followed frame by frame", () => {
  const it = page();
  const { command } = it.parts;
  it.picture();
  const count = () => it.log.drawn.length;
  let before = count();
  it.changed();
  before = count();
  command.style.scale = "0.95 0.98";
  it.changed();
  assert.ok(count() > before);
  // Four px over the side is still the bar.
  command.box[0] = -4;
  command.animations.push("lgshake");
  it.changed();
  assert.deepEqual(it.live(), ["command"]);
  assert.equal(it.waiting(), 1, "the next frame");
  command.animations.pop();
  command.box[0] = 0;
  it.pass(32);
  assert.equal(it.waiting(), 0);
});

test("a press grows what is in the bar by 6 px and never the glass", () => {
  const it = page();
  const { command, bar, bead, go } = it.parts;
  const press = () => Number(command.style.getPropertyValue("--press")) || 1;
  it.picture();
  command.tell("pointerdown");
  const most = [];
  for (let n = 0; n < 60; n++) {
    it.pass(16);
    it.changed();
    most.push(press());
    assert.deepEqual(
      it.log.drawn.at(-1).box.map((v) => Math.round(v * 1e6) / 1e6 + 0),
      [0, 0, 80, 42],
    );
    assert.equal(it.log.drawn.at(-1).press, press());
  }
  assert.ok(Math.abs(press() - (1 + 6 / 80)) < 1e-3, String(press()));
  assert.ok(Math.max(...most) > 1 + 6 / 80, "it is a spring");
  assert.ok("pressed" in command.dataset);
  it.tell("pointerup");
  it.pass(1500);
  assert.equal(press(), 1);
  assert.equal("pressed" in command.dataset, false);
  // Not on the bead, which drags the window, not on a button, which grows
  // itself, not on the orb, and not with Windows' animations off.
  command.tell("pointerdown", { target: bead });
  command.tell("pointerdown", { target: go });
  bar.classList.add("orb");
  command.tell("pointerdown");
  it.pass(200);
  assert.equal(press(), 1);
  const still = page({ prefers: "prefers-reduced-motion" });
  still.parts.command.tell("pointerdown");
  still.pass(200);
  assert.equal(still.parts.command.style.getPropertyValue("--press"), "");
});

/* ---------- what is left when it goes */
test("when it goes, nothing of the picture is left", () => {
  const it = page();
  const strips = [it.picture(80, 42, 10), it.picture(80, 42, 40)];
  assert.ok(
    strips.every((data) => data.every((byte) => !byte)),
    "the page keeps no copy",
  );
  assert.equal(it.log.textures.at(-1).data[0], 40);
  assert.ok(it.log.shows && !it.canvas.hidden);
  it.clear();
  gone(it, "cleared");
  assert.equal(it.log.shows, false);
  assert.equal(it.waiting(), 0);
  // Clearing twice is fine, and a picture of another size wipes the last one.
  it.clear();
  it.picture();
  const old = it.log.textures.at(-1);
  it.picture(80, 60);
  assert.ok(old.gone && old.wiped.size === old.levels);
});

test("every failure ends in the solid look at once", () => {
  for (const what of ["upload", "draw", "full", "lost"]) {
    const fail = {};
    const it = page({ fail });
    it.picture();
    assert.deepEqual(it.live(), ["command"]);
    fail[what] = true;
    const data = it.picture(80, 60);
    assert.deepEqual(it.live(), [], what);
    assert.equal(it.canvas.hidden, true, what);
    assert.equal(it.canvas.width, 1, what);
    assert.ok(
      data.every((byte) => !byte),
      what,
    );
    if (what !== "lost") gone(it, what);
    fail[what] = false;
    it.picture();
    assert.deepEqual(it.live(), ["command"], what + ": it comes back");
  }
  // While it only changes shape too.
  const fail = {};
  const it = page({ fail });
  it.picture();
  fail.draw = true;
  it.changed();
  gone(it, "a resize");
});

test("a graphics card that fails to erase still leaves the solid look", () => {
  const fail = {};
  const it = page({ fail });
  it.picture();
  fail.erase = true;
  it.clear();
  assert.deepEqual(it.live(), []);
  assert.equal(it.canvas.hidden, true);
  assert.deepEqual([it.canvas.width, it.canvas.height], [1, 1]);
  assert.ok(it.log.textures.at(-1).gone, "the memory is given back");
  fail.erase = false;
  it.picture();
  assert.deepEqual(it.live(), ["command"], "it comes back");
  it.clear();
  assert.equal(it.log.shows, false);
});

test("without WebGL2 or its shader the bar stays solid", () => {
  for (const fail of [{ missing: true }, { link: true }]) {
    const it = page({ fail });
    const data = it.picture();
    assert.deepEqual(it.live(), []);
    assert.ok(data.every((byte) => !byte));
    assert.equal(it.asked(), 0);
  }
  // Drawn by the processor it would cost too much, so that counts as missing.
  assert.match(read("behind-page.js"), /failIfMajorPerformanceCaveat: true/);
});

test("a picture that came too early or was lost is asked for again", () => {
  const fail = { slow: true };
  const it = page({ fail });
  const data = it.picture();
  assert.deepEqual([it.live(), it.asked()], [[], 0]);
  assert.ok(data.every((byte) => !byte));
  fail.slow = false;
  it.pass(16);
  assert.equal(it.asked(), 1);
  it.picture();
  assert.deepEqual(it.live(), ["command"]);
  // The graphics driver restarts.
  it.lose();
  assert.deepEqual(it.live(), []);
  assert.equal(it.canvas.hidden, true);
  it.picture();
  assert.deepEqual(it.live(), []);
  it.restore();
  assert.equal(it.asked(), 2);
  it.picture();
  assert.deepEqual(it.live(), ["command"]);
});

test("transparency off or more contrast clears it, and it comes back", () => {
  for (const query of [
    "prefers-reduced-transparency",
    "prefers-contrast",
    "forced-colors",
  ]) {
    const it = page();
    it.picture();
    it.prefer(query);
    gone(it, query);
    it.picture();
    assert.deepEqual(it.live(), []);
    const before = it.asked();
    it.prefer("");
    assert.equal(it.asked(), before + 1);
  }
});
