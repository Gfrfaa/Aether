const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { ridge } = require("../app/wave");

const source = fs.readFileSync(path.join(__dirname, "../app/sky.js"), "utf8");

// sky.js is a classic script that uses wave.js's globals. In Node it exports
// its scheduling rule the way app/i18n.js does.
function load() {
  const module = { exports: {} };
  vm.runInNewContext(source, { ridge, module });
  return module.exports;
}

test("sky.js loads as a classic script and as a module", () => {
  const { shouldAnimate, idleLimit } = load();
  assert.equal(typeof shouldAnimate, "function");
  assert.equal(idleLimit, 30000);
});

test("the sky moves only while someone is using a visible, focused window", () => {
  const { shouldAnimate } = load();
  const base = {
    hidden: false,
    focused: true,
    idleMs: 0,
    reducedMotion: false,
    climbing: false,
  };
  assert.equal(shouldAnimate(base), true);
  assert.equal(shouldAnimate({ ...base, idleMs: 29999 }), true);
  assert.equal(shouldAnimate({ ...base, idleMs: 30000 }), false);
  assert.equal(shouldAnimate({ ...base, focused: false }), false);
  assert.equal(shouldAnimate({ ...base, hidden: true }), false);
  assert.equal(shouldAnimate({ ...base, reducedMotion: true }), false);
  // A climb between steps finishes even when idle or unfocused.
  for (const rest of [{ idleMs: 60000 }, { focused: false }])
    assert.equal(shouldAnimate({ ...base, ...rest, climbing: true }), true);
  // Hidden or reduced motion still win over a climb.
  assert.equal(shouldAnimate({ ...base, hidden: true, climbing: true }), false);
  assert.equal(
    shouldAnimate({ ...base, reducedMotion: true, climbing: true }),
    false,
  );
});

// A fake renderer: a clock, animation frames that run when asked, and a 2D
// context that accepts every call.
function renderer({ focused = true, reduced = false } = {}) {
  let now = 0,
    queued = [];
  const listeners = {},
    documentListeners = {};
  const context = new Proxy(
    {},
    {
      get: (_, name) =>
        name === "createRadialGradient" || name === "createLinearGradient"
          ? () => ({ addColorStop() {} })
          : () => {},
      set: () => true,
    },
  );
  const canvas = () => ({ width: 0, height: 0, getContext: () => context });
  const document = {
    hidden: false,
    hasFocus: () => focused,
    createElement: canvas,
    addEventListener: (type, fn) => (documentListeners[type] = fn),
  };
  const sandbox = {
    ridge,
    hash: (n) => {
      const s = Math.sin(n * 127.1) * 43758.5453;
      return s - Math.floor(s);
    },
    document,
    devicePixelRatio: 1,
    performance: { now: () => now },
    matchMedia: () => ({ matches: reduced }),
    requestAnimationFrame: (fn) => queued.push(fn),
    addEventListener: (type, fn) => (listeners[type] = fn),
  };
  vm.runInNewContext(source + "\nthis.Sky = Sky;", sandbox);
  const sky = new sandbox.Sky(canvas());
  let draws = 0;
  const draw = sky.draw.bind(sky);
  sky.draw = (time) => {
    draws++;
    sky.drawn = time;
    draw(time);
  };
  return {
    sky,
    document,
    listeners,
    documentListeners,
    setFocus: (value) => (focused = value),
    get draws() {
      return draws;
    },
    get pending() {
      return queued.length;
    },
    // Advance the clock frame by frame, running each queued frame.
    advance(ms, frame = 33) {
      for (let t = 0; t < ms; t += frame) {
        now += frame;
        const run = queued;
        queued = [];
        for (const fn of run) fn(now);
      }
    },
  };
}

test("the sky rests after 30 seconds without input and wakes on input", () => {
  const r = renderer();
  r.sky.run();
  r.advance(1000);
  assert.ok(r.draws > 20);
  assert.equal(r.pending, 1);
  r.advance(30000);
  assert.equal(r.pending, 0, "no frame is queued once idle");
  const resting = r.draws;
  const last = r.sky.drawn;
  r.advance(5000);
  assert.equal(r.draws, resting);
  r.listeners.pointermove();
  assert.equal(r.pending, 1);
  r.advance(1000);
  assert.ok(r.draws > resting + 20);
  // It carries on where it stopped instead of jumping ahead.
  assert.ok(r.sky.drawn - last < 1500);
  for (const type of ["pointerdown", "keydown", "wheel"])
    assert.equal(typeof r.listeners[type], "function");
});

test("the sky rests when the window loses focus and starts on focus", () => {
  const r = renderer();
  r.sky.run();
  // The first climb, from the start of the clock, takes 1.4 seconds.
  r.advance(2000);
  r.setFocus(false);
  r.advance(200);
  assert.equal(r.pending, 0);
  const resting = r.draws;
  r.advance(2000);
  assert.equal(r.draws, resting);
  r.setFocus(true);
  r.listeners.focus();
  r.advance(500);
  assert.ok(r.draws > resting);
});

test("an unfocused window still draws its picture and finishes a climb", () => {
  const r = renderer({ focused: false });
  r.sky.climb(1);
  r.advance(100);
  assert.ok(r.draws >= 1, "the first picture is drawn");
  r.advance(1500);
  assert.equal(r.sky.height, 1);
  r.advance(200);
  assert.equal(r.pending, 0);
});

test("a hidden window draws nothing and resumes when shown", () => {
  const r = renderer();
  r.sky.run();
  r.advance(200);
  r.document.hidden = true;
  r.advance(200);
  assert.equal(r.pending, 0);
  const resting = r.draws;
  r.listeners.pointermove();
  assert.equal(r.pending, 0, "input does not start a hidden window");
  r.document.hidden = false;
  r.documentListeners.visibilitychange();
  r.advance(500);
  assert.ok(r.draws > resting);
});

test("reduced motion draws one still picture", () => {
  const r = renderer({ reduced: true });
  r.sky.climb(0.5);
  r.advance(2000);
  assert.equal(r.draws, 1);
  assert.equal(r.sky.drawn, 52000);
  assert.equal(r.sky.height, 0.5);
  assert.equal(r.pending, 0);
});

// Fourth independent review: after more than 30 s idle, coming back to the
// window by focus alone drew one frame and rested again. Focus is activity.
test("focus after a long idle counts as activity and resumes the sky", () => {
  const r = renderer();
  r.sky.run();
  r.advance(2000);
  r.setFocus(false);
  r.advance(40000);
  assert.equal(r.pending, 0);
  const resting = r.draws;
  r.setFocus(true);
  r.listeners.focus();
  r.advance(2000);
  assert.ok(r.draws > resting + 20, `drew ${r.draws - resting} frames`);
  assert.equal(r.pending, 1, "it keeps moving after focus");
  // And it rests again 30 s after that focus with no other input.
  r.advance(31000);
  assert.equal(r.pending, 0);
});
