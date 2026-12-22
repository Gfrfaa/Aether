// The page's part of the real glass (app/behind-page.js), run on a small fake
// page: which pieces get it, how dark it is, and what is left when it goes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = (name) =>
  fs.readFileSync(path.join(__dirname, "../app", name), "utf8");
const tokens = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../design/tokens.json"), "utf8"),
);
const tint = tokens.color["glass-tint"].$value;
const small = tokens.color["glass-text-2"].$value;
const saturate = tokens.glass["behind-saturate"].$value;
const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

function page({
  fail = {},
  scale = 1,
  platform = "Win32",
  still = false,
} = {}) {
  // A clock that only pass() moves.
  let time = 0;
  let timers = [];
  let serial = 0;
  const made = [];
  const node = (id = "", box = [0, 0, 0, 0]) => {
    const classes = new Set();
    const style = { setProperty: (name, value) => (style[name] = value) };
    const self = {
      id,
      box,
      style,
      dataset: {},
      hidden: true,
      children: [],
      classList: {
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
        contains: (name) => classes.has(name),
        toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
      },
      set className(value) {
        for (const name of value.split(" ")) classes.add(name);
      },
      append: (...inside) => self.children.push(...inside),
      prepend: (child) => ((child.parent = self), self.children.unshift(child)),
      remove: () =>
        self.parent.children.splice(self.parent.children.indexOf(self), 1),
      setAttribute() {},
      get offsetWidth() {
        return self.box[2];
      },
      get offsetHeight() {
        return self.box[3];
      },
      getBoundingClientRect: () => ({
        left: self.box[0],
        top: self.box[1],
        width: self.box[2],
        height: self.box[3],
      }),
      // What is drawn into it since it was last wiped, and through which filter.
      drawn: [],
    };
    const context = {
      filter: "none",
      putImageData: (image) => (self.pixels = image.data.slice()),
      clearRect: () => (self.drawn = []),
      drawImage(from) {
        fail.onDraw?.();
        if (fail.draw) throw Error("draw");
        self.drawn.push([context.filter, from.pixels]);
      },
    };
    self.getContext = () => {
      fail.contexts = (fail.contexts ?? 0) + 1;
      return fail.contexts === fail.missing ? null : context;
    };
    made.push(self);
    return self;
  };
  const parts = {
    bar: node("bar"),
    command: node("command", [0, 0, 80, 42]),
    card: node("card"),
    sheet: node("sheet"),
    settings: node("settings"),
  };
  const watchers = [];
  let heard;
  const values = {
    "--color-glass-tint": tint,
    "--blur": tokens.glass["behind-blur"].$value,
  };
  const context = vm.createContext({
    navigator: { platform },
    document: {
      getElementById: (id) => parts[id],
      createElement: () => node(),
      addEventListener() {},
      documentElement: node(),
    },
    getComputedStyle: () => ({
      borderTopLeftRadius: "21px",
      getPropertyValue: (name) =>
        values[name] ?? tokens.glass[name.replace("--glass-", "")].$value,
    }),
    ImageData: class {
      constructor(width, height) {
        if (fail.allocate) throw Error("allocation");
        Object.assign(this, { width, height });
        this.data = new Uint8ClampedArray(width * height * 4);
        fail.buffers?.push(this.data);
      }
    },
    ResizeObserver: class {
      constructor(fn) {
        watchers.push(fn);
      }
      observe() {}
    },
    MutationObserver: class {
      constructor(fn) {
        watchers.push(fn);
      }
      observe() {}
    },
    addEventListener() {},
    setTimeout(fn, ms) {
      timers.push({ id: ++serial, at: time + ms, fn });
      return serial;
    },
    clearTimeout: (id) => (timers = timers.filter((timer) => timer.id !== id)),
    matchMedia: () => ({ matches: still }),
    sky: { on: (name, fn) => (assert.equal(name, "behind"), (heard = fn)) },
    get innerWidth() {
      return Math.max(parts.command.box[2], parts.card.box[2]);
    },
    get innerHeight() {
      return parts.card.box[3] ? parts.card.box[1] + parts.card.box[3] : 42;
    },
    devicePixelRatio: scale,
    Math,
    Uint32Array,
    Uint8ClampedArray,
    Float64Array,
    Int32Array,
  });
  context.window = context;
  for (const name of ["glass.js", "behind-page.js"])
    vm.runInContext(read(name), context);
  const behind = (el) => parts[el].children.find((n) => n.children[0]);
  const seen = (el) => behind(el).children[0].drawn;
  return {
    parts,
    made,
    behind,
    listens: !!heard,
    // A picture of `width` by `height`, coloured by (x, y) => [r, g, b].
    picture(width, height, colour) {
      const data = new Uint8Array(width * height * 4);
      for (let y = 0, i = 0; y < height; y++)
        for (let x = 0; x < width; x++, i += 4) {
          const [r, g, b] = colour(x, y);
          data.set([b, g, r, 0], i);
        }
      heard({ width, height, data });
      return data;
    },
    clear: () => heard(null),
    // Lets `ms` go by, and says every tint the glass had meanwhile.
    pass(ms) {
      const end = time + ms;
      const tints = [this.tint()];
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        if (!(timers[0]?.at <= end)) break;
        const { at, fn } = timers.shift();
        time = at;
        fn();
        if (this.tint() !== tints.at(-1)) tints.push(this.tint());
      }
      time = end;
      return tints;
    },
    waiting: () => timers.length,
    changed: () => watchers.forEach((fn) => fn()),
    tint: (el = "command") => Number(behind(el).style["--tint"]),
    // The blurred picture, and the bent edge over it.
    pixels: (el = "command") => seen(el)[0][1],
    edge: (el = "command") => seen(el)[1][1],
    filters: (el = "command") => seen(el).map(([filter]) => filter),
  };
}
const flat = (colour) => () => colour;

const light = (colour) =>
  colour
    .map((n) => n / 255)
    .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4))
    .reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};
// The worst contrast of `text` over the glass: the picture blurred like the
// filter does (a plain average of the same reach, 7 px and more), with its colour
// raised, under the tint.
function worst(pixels, w, h, alpha, text, reach = 12) {
  let least = Infinity;
  for (let y = 9; y < h - 9; y += 3)
    for (let x = 9; x < w - 9; x += 3) {
      const sum = [0, 0, 0];
      let n = 0;
      for (let v = Math.max(0, y - reach); v < Math.min(h, y + reach); v += 2)
        for (
          let u = Math.max(0, x - reach);
          u < Math.min(w, x + reach);
          u += 2, n++
        )
          for (let k = 0; k < 3; k++) sum[k] += pixels[(v * w + u) * 4 + k];
      const mean = sum.map((v) => v / n);
      const grey = 0.213 * mean[0] + 0.715 * mean[1] + 0.072 * mean[2];
      const back = mean
        .map((v) => grey + (v - grey) * Number(saturate))
        .map((v) => Math.max(0, Math.min(255, v)))
        .map((v, k) => rgb(tint)[k] * alpha + v * (1 - alpha));
      least = Math.min(least, ratio(text, back));
    }
  return least;
}

test("words can be read over anything", () => {
  const cases = {
    white: flat([255, 255, 255]),
    black: flat([0, 0, 0]),
    yellow: flat([255, 255, 0]),
    cyan: flat([0, 255, 255]),
    checks: (x, y) => (((x >> 4) + (y >> 4)) % 2 ? [255, 255, 255] : [0, 0, 0]),
    lines: (x, y) => (y % 6 < 3 ? [255, 255, 255] : [0, 0, 0]),
  };
  // 200 made-up pictures: large and small blocks of any colour.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 200; n++) {
    const size = 2 ** (1 + Math.floor(random() * 6));
    const colours = Array.from({ length: 64 }, () =>
      [0, 0, 0].map(() => Math.round(random() ** 0.5 * 255)),
    );
    cases["random " + n] = (x, y) =>
      colours[(Math.floor(x / size) * 7 + Math.floor(y / size) * 13) % 64];
  }
  for (const [name, colour] of Object.entries(cases)) {
    const it = page();
    it.picture(80, 42, colour);
    const alpha = it.tint();
    assert.ok(alpha >= 0.33 && alpha <= 0.94, name);
    const main = worst(it.pixels(), 80, 42, alpha, [255, 255, 255]);
    const less = worst(it.pixels(), 80, 42, alpha, rgb(small));
    assert.ok(main >= 7, `${name}: ${main.toFixed(2)}`);
    assert.ok(less >= 4.5, `${name}: ${less.toFixed(2)}`);
  }
});

test("picture and tint change together, and only lighter eases", () => {
  const it = page();
  it.picture(80, 42, flat([0, 0, 0]));
  const dark = it.tint();
  it.picture(80, 42, flat([255, 255, 255]));
  const bright = it.tint();
  assert.ok(bright > 0.7, "at once");
  assert.deepEqual([...it.pixels().slice(0, 4)], [255, 255, 255, 255]);
  it.picture(80, 42, flat([0, 0, 0]));
  assert.deepEqual([...it.pixels().slice(0, 4)], [0, 0, 0, 255]);
  assert.deepEqual(it.pass(990), [bright], "not before a second");
  const seen = it.pass(300);
  assert.equal(seen.at(-1), dark);
  assert.ok(seen.length >= 5 && seen.length <= 7, String(seen));
  assert.ok(seen.every((n, i) => !i || n < seen[i - 1]));
  assert.equal(it.waiting(), 0);
  // Without animations it gets there in one step.
  const quiet = page({ still: true });
  quiet.picture(80, 42, flat([255, 255, 255]));
  quiet.picture(80, 42, flat([0, 0, 0]));
  assert.deepEqual(quiet.pass(1100), [bright, dark]);
});

test("a blinking cursor or a page that scrolls doesn't make it pulse", () => {
  const it = page();
  const cursor = (on) =>
    it.picture(80, 42, (x, y) =>
      on && x >= 50 && x < 61 && y >= 10 && y < 34
        ? [255, 255, 255]
        : [20, 20, 30],
    );
  cursor(false);
  const clear = it.tint();
  cursor(true);
  const needed = it.tint();
  assert.ok(needed > clear + 0.1);
  for (let n = 1; n < 12; n++) {
    assert.deepEqual(it.pass(530), [needed], "blink " + n);
    cursor(n % 2 === 0);
  }
  // The cursor is gone.
  assert.equal(it.pass(1300).at(-1), clear);
  // Lighter goes only as far as the last second allows, then further.
  it.picture(80, 42, flat([255, 255, 255]));
  it.picture(80, 42, flat([140, 140, 140]));
  it.pass(500);
  it.picture(80, 42, flat([0, 0, 0]));
  const first = it.pass(900).at(-1);
  assert.ok(first > clear + 0.1, String(first));
  assert.equal(it.pass(1500).at(-1), clear);
});

test("the edge bends inwards, red most, and is there with every new shape", () => {
  const it = page();
  it.parts.card.box = [0, 50, 80, 60];
  it.parts.sheet.dataset.kind = "reply";
  // Each colour is the place it came from.
  const place = (x, y) => [x, y, x];
  it.picture(80, 110, place);
  const at = (x, y, w = 80) => [
    ...it.edge("card").slice((y * w + x) * 4, (y * w + x) * 4 + 4),
  ];
  const [red, , blue, cover] = at(2, 30);
  assert.ok(red > blue && blue > 2, `${red} ${blue}`);
  assert.ok(red <= 2 + 9, String(red));
  assert.equal(cover, 255);
  const [far, , , same] = at(77, 30);
  assert.ok(far < 77);
  assert.equal(same, 255);
  assert.ok(at(30, 2)[1] > 2, "the top edge too");
  // Only the blur in the middle, and a soft change to it.
  assert.equal(at(40, 30)[3], 0);
  assert.ok(at(9, 30)[3] > 0 && at(9, 30)[3] < 255);
  // A line more: bent in the same picture, with nothing to wait for.
  it.parts.card.box = [0, 50, 80, 80];
  it.picture(80, 130, place);
  assert.ok(at(30, 77)[1] < 127 && at(30, 77)[3] === 255);
  assert.equal(it.waiting(), 0);
});

test("the blur and the bend are drawn once for each picture, never as styles", () => {
  const it = page({ scale: 2 });
  it.picture(160, 84, flat([90, 20, 20]));
  const blur = parseFloat(tokens.glass["behind-blur"].$value) * 2;
  assert.deepEqual(it.filters(), [
    `blur(${blur}px) saturate(${saturate})`,
    `blur(1px) saturate(${saturate})`,
  ]);
  it.pass(5000);
  assert.equal(it.filters().length, 2, "nothing is drawn meanwhile");
  // Chromium would work these out again at every frame of the thinking light.
  const css = read("behind.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(css, /filter:|mask|transition|will-change/);
});

test("each piece gets its own part, in the right colours, at any scale", () => {
  for (const scale of [1, 1.25, 1.5, 2]) {
    const it = page({ scale });
    it.parts.command.box = [16, 0, 48, 42];
    it.parts.card.box = [0, 50, 80, 60];
    it.parts.sheet.dataset.kind = "reply";
    const [w, h] = [Math.round(80 * scale), Math.round(110 * scale)];
    it.picture(w, h, (x, y) => [x, y, 9]);
    const first = (el) => [...it.pixels(el).slice(0, 4)];
    assert.deepEqual(first("command"), [Math.round(16 * scale), 0, 9, 255]);
    assert.deepEqual(first("card"), [0, Math.round(50 * scale), 9, 255]);
  }
});

test("only the open bar and its answer get it", () => {
  const it = page();
  const real = (el) => it.parts[el].classList.contains("real");
  it.parts.card.box = [0, 50, 80, 60];
  it.parts.sheet.dataset.kind = "reply";
  // The window is still the size of the bar alone: its strip isn't used.
  it.picture(80, 42, flat([200, 200, 200]));
  assert.deepEqual([real("command"), real("card")], [false, false]);
  it.picture(80, 110, flat([200, 200, 200]));
  assert.deepEqual([real("command"), real("card")], [true, true]);
  // “Did Aether hear you right?” is a question, and Settings is Settings.
  it.parts.sheet.dataset.kind = "readback";
  it.changed();
  assert.deepEqual([real("command"), real("card")], [true, false]);
  it.parts.sheet.dataset.kind = "reply";
  it.parts.settings.hidden = false;
  it.changed();
  assert.equal(real("card"), false);
  // The orb.
  it.parts.settings.hidden = true;
  it.parts.bar.classList.add("orb");
  it.changed();
  assert.deepEqual([real("command"), real("card")], [false, false]);
  assert.equal(it.behind("command"), undefined);
  // Other systems never listen for a picture.
  assert.equal(page({ platform: "MacIntel" }).listens, false);
  // Other windows have no such layer.
  for (const name of ["controls/review.html", "settings.html", "working.html"])
    assert.doesNotMatch(
      fs.readFileSync(path.join(__dirname, "../app", name), "utf8"),
      /behind/,
    );
});

test("when it goes, nothing of the picture is left on the page", () => {
  const it = page();
  const first = it.picture(80, 42, flat([10, 20, 30]));
  const second = it.picture(80, 42, flat([40, 50, 60]));
  assert.ok(
    first.every((byte) => byte === 0),
    "the older one is blanked",
  );
  // The one on the page and the one beside it.
  const canvases = it.made.filter((n) => n.pixels || n.drawn.length);
  assert.equal(canvases.length, 2);
  it.clear();
  assert.ok(second.every((byte) => byte === 0));
  for (const canvas of canvases)
    assert.deepEqual([canvas.width, canvas.height], [0, 0]);
  assert.equal(it.parts.command.children.length, 0);
  assert.equal(it.parts.command.classList.contains("real"), false);
  // Clearing twice is fine.
  it.clear();
});

test("a missing context, allocation or drawing error clears both pieces", () => {
  for (const bad of [
    { missing: 3 },
    { missing: 4 },
    { allocate: true },
    { draw: true },
  ]) {
    const fail = { buffers: [] };
    const it = page({ fail });
    const first = it.picture(80, 42, flat([10, 20, 30]));
    Object.assign(fail, bad);
    it.parts.card.box = [0, 45, 80, 40];
    const data = it.picture(80, 85, flat([40, 50, 60]));
    for (const el of ["command", "card"]) {
      assert.equal(it.behind(el), undefined);
      assert.equal(it.parts[el].classList.contains("real"), false);
    }
    assert.ok([first, data, ...fail.buffers].every((b) => b.every((n) => !n)));
    assert.equal(it.waiting(), 0);
  }
});

test("a draw failure during resize also drops the last picture", () => {
  const fail = {};
  const it = page({ fail });
  const data = it.picture(80, 42, flat([1, 2, 3]));
  fail.draw = true;
  it.changed();
  assert.ok(data.every((n) => !n));
  assert.equal(it.behind("command"), undefined);
});

test("the ordinary background stays through the first draw", () => {
  const fail = {};
  const it = page({ fail });
  const seen = [];
  fail.onDraw = () => seen.push(it.parts.command.classList.contains("real"));
  it.picture(80, 42, flat([1, 2, 3]));
  assert.deepEqual(seen, [false, false]);
  assert.equal(it.parts.command.classList.contains("real"), true);
});
