// Distances use the logical screen coordinates reported by the desktop.
const limits = { sensitive: 5, standard: 10, controller: 16 };
function pointerMode(value, platform = process.platform) {
  if (typeof value === "string" && Object.hasOwn(limits, value)) return value;
  return platform === "win32" ? "standard" : "sensitive";
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// While executing, always measure from the intended position. An accepted
// offset must never let the next step drift farther from its target.
function movedDuringAction(mode, expected, current) {
  return distance(expected, current) > limits[pointerMode(mode)];
}

// Start fresh for each model wait. Only Controller follows gradual drift.
// Compare before following, and cap both the per-sample and total allowance
// so a long event-loop stall or a series of small moves can't hide a takeover.
function watchMovement(mode) {
  const limit = Math.max(6, limits[pointerMode(mode)]);
  let origin, anchor, previous;
  return (point, now = performance.now()) => {
    if (!origin) {
      origin = anchor = point;
      previous = now;
      return false;
    }
    const offset = distance(anchor, point);
    if (offset > limit) return true;
    if (mode === "controller") {
      if (distance(origin, point) > 64) return true;
      // Allow up to 25 logical pixels per second of slow stick drift.
      const allowance = Math.min(150, Math.max(0, now - previous)) / 40;
      previous = now;
      const fraction = offset ? Math.min(1, allowance / offset) : 0;
      anchor = {
        x: anchor.x + (point.x - anchor.x) * fraction,
        y: anchor.y + (point.y - anchor.y) * fraction,
      };
    }
    return false;
  };
}

// Windows sends a click wherever the cursor is. Use the user's tolerance to
// decide whether to retry a drifting pointer, never to accept a nearby click.
function alignWindowsPointer(target, current, screen, move, mode) {
  const atTarget = (p) => p.x === target.x && p.y === target.y;
  if (atTarget(current)) return;
  const physical = screen.dipToScreenPoint(target);
  move(physical);
  const observed = screen.getCursorScreenPoint();
  if (atTarget(observed)) return;
  if (mode && !movedDuringAction(mode, target, observed)) {
    move(physical);
    if (atTarget(screen.getCursorScreenPoint())) return;
  }
  throw Error("Paused · The pointer moved off target");
}

function* windowsKeys(held) {
  for (let vk = 8; vk < 223; vk++) {
    // VK_GAMEPAD_A through VK_GAMEPAD_RIGHT_THUMBSTICK_LEFT are controller
    // states. A separately mapped keyboard key still counts as typing.
    if (vk >= 0xc3 && vk <= 0xda) continue;
    if (held(vk) < 0) yield vk;
  }
}
function windowsTyping(held) {
  return !windowsKeys(held).next().done;
}

// Windows can report a key as down for minutes that nobody holds: a jammed key,
// or a release that got lost. After this long without a break it counts as stuck
// and is left out until it is let go. Only "down or not" is read, so the presses
// that auto-repeat adds are no change: neither a break nor a new key. A held
// Ctrl, Shift, Alt or Windows key always counts, because it would change what
// Aether's own keys mean.
const stuckAfter = 3000;
const often = (look) => {
  const timer = setInterval(look, 100);
  timer.unref?.();
  return () => clearInterval(timer);
};
function watchKeys(
  held,
  { now = () => performance.now(), every = often } = {},
) {
  const since = new Map();
  let looked = -Infinity,
    list = [],
    rest = null;
  // Every key that is down. While one is, it keeps looking by itself, so a stuck
  // key stays known between requests and a release isn't missed.
  function down() {
    const at = now();
    const keys = new Set(windowsKeys(held));
    // After a long gap, such as sleep, a release may have been missed.
    if (at - looked > 1000) since.clear();
    looked = at;
    for (const key of since.keys()) if (!keys.has(key)) since.delete(key);
    for (const key of keys) if (!since.has(key)) since.set(key, at);
    if (keys.size) rest ??= every(down);
    else {
      rest?.();
      rest = null;
    }
    return (list = [...keys]);
  }
  // The ones a person may be holding: all but the stuck ones.
  const holding = () =>
    down().filter(
      (key) => modifiers.has(key) || now() - since.get(key) < stuckAfter,
    );
  // `last` is what was down at the last look, without another one.
  return { down, holding, last: () => list };
}

// MOUSEINPUT records: one that places the pointer, then each press and release.
// Windows counts positions across all displays in 65,536 steps. Rounding up
// lands on the same pixel when Windows rounds down.
function windowsClick({ x, y }, [left, top, width, height], flag, count) {
  const step = (value, size) => Math.ceil((value * 65536) / size);
  const flags = [0xc001]; // Move, absolute, all displays.
  for (let i = 0; i < count; i++) flags.push(flag, flag * 2);
  const events = Buffer.alloc(flags.length * 40);
  flags.forEach((value, i) => {
    if (!i) {
      events.writeInt32LE(step(x - left, width), 8);
      events.writeInt32LE(step(y - top, height), 12);
    }
    events.writeUInt32LE(value, i * 40 + 20);
  });
  return events;
}

// Counts how often a mouse button went down, whoever asks about it. Windows says
// once if a button was pressed since the last look, even if it's up again.
function countPresses(read) {
  const buttons = [1, 2, 4, 5, 6];
  const down = new Set();
  let count = 0;
  function held(key) {
    const state = read(key);
    if (!buttons.includes(key)) return state;
    if (state & 1 || (state < 0 && !down.has(key))) count++;
    if (state < 0) down.add(key);
    else down.delete(key);
    return state;
  }
  held.clicks = () => {
    buttons.forEach(held);
    return count;
  };
  return held;
}

// Counts how often a key went down. Shift, Ctrl, Alt and the Windows key do
// nothing by themselves. Aether's own keys are up again before anyone looks.
const modifiers = new Map([
  ...[16, 0xa0, 0xa1].map((key) => [key, "Shift"]),
  ...[17, 0xa2, 0xa3].map((key) => [key, "Ctrl"]),
  ...[18, 0xa4, 0xa5].map((key) => [key, "Alt"]),
  ...[91, 92].map((key) => [key, "the Windows key"]),
]);
// The name of a modifier key that is held with no other key, or null.
function heldModifier(keys) {
  return keys.length && keys.every((key) => modifiers.has(key))
    ? modifiers.get(keys[0])
    : null;
}
// `own` says one of Aether's windows has the keyboard: a key that goes down
// then is not for another app. Nor are the keys that opened that window, which
// are still down. A key that has been down for a second or more stays counted.
function countStrokes(
  held,
  keys = () => windowsKeys(held),
  { counts = (key) => !modifiers.has(key), now = () => performance.now() } = {},
) {
  let down = new Map(),
    count = 0;
  return (own = false) => {
    const at = now();
    const list = [...keys()];
    const next = new Map();
    for (const key of list) {
      const before = down.get(key) ?? { at, counted: false };
      const counted = down.has(key)
        ? before.counted && !(own && at - before.at < 1000)
        : !own && counts(key, list);
      count += counted - before.counted;
      next.set(key, { at: before.at, counted });
    }
    down = next;
    return count;
  };
}
// Whether a key can take the text cursor somewhere else, or put another chat or
// a menu in its place, although the app still names the same box. Letters,
// digits, signs, Space, Backspace, Caps Lock and the media keys can't, unless
// Ctrl, Alt or the Windows key is down too. Alt or the Windows key alone can:
// a tap of Alt opens a menu bar.
const typesOnly = (key) =>
  [8, 20, 32].includes(key) ||
  (key >= 48 && key <= 57) ||
  (key >= 65 && key <= 90) ||
  (key >= 0x60 && key <= 0x6f) ||
  (key >= 0xad && key <= 0xb3) ||
  (key >= 0xba && key <= 0xc0) ||
  (key >= 0xdb && key <= 0xdf);
function movesAway(key, down) {
  const name = modifiers.get(key);
  if (name) return name !== "Ctrl" && name !== "Shift";
  return (
    !typesOnly(key) ||
    down.some((k) => (modifiers.get(k) ?? "Shift") !== "Shift")
  );
}

// While the keyboard moves from one app to another, Windows names no window in
// front, and often the taskbar in between. That usually takes less than 15 ms and
// isn't a person taking over, so look again for a moment. Nothing may be sent
// until a window is back, and the caller decides if it's the right one. `check`
// runs after every pause and throws if someone takes over meanwhile. `passing`
// tells which windows only pass through, unless it's the `expected` one.
async function foreground(
  active,
  check,
  delay = require("node:timers/promises").setTimeout,
  { expected, passing = () => false } = {},
) {
  const deadline = performance.now() + 400;
  for (;;) {
    const window = active();
    if (
      (window && (window === expected || !passing(window))) ||
      performance.now() >= deadline
    )
      return window;
    await delay(5);
    await check();
  }
}

// Notepad can repeat the last VK_PACKET character in a burst. Give the
// receiving window time to process each code point, including surrogate pairs.
// The caller must supply the window selected before any approval wait. `check`
// hears how many characters are out, because after the first the screen has
// Aether's own text on it.
async function typeWindowsText(text, driver, check, delay, target) {
  let sent = 0;
  const ready = () => check(sent);
  for (const character of text.replace(/\r\n?/g, "\n")) {
    await ready();
    const { active, passing } = driver;
    const now =
      target &&
      (await foreground(active, ready, delay, { expected: target, passing }));
    if (!target || now !== target)
      throw Error("Paused · The target changed. Ask again.");
    await driver.type(character);
    sent++;
    await delay(15);
  }
}

// Split text into key events for a Mac, in parts of at most 60 characters. The
// caller checks the window before each part. Calculator and other apps without
// a text box read only the first character of an event, so short text and
// numbers get an event for each. Long text would arrive too slowly that way.
// A line break or tab on its own could press a button, so it stays with its
// neighbors. Emoji, accents and joined letters are never cut, unless one is
// longer than the 20 code units that macOS accepts.
function* macText(text) {
  const segments = new Intl.Segmenter("und", { granularity: "grapheme" });
  const pieces = [...segments.segment(text)].flatMap(({ segment }) =>
    segment.length > 20 ? segment.match(/.{1,10}/gsu) : segment,
  );
  const alone =
    !/\p{Cc}/u.test(text) && (pieces.length <= 60 || !/\p{L}/u.test(text));
  const size = (value) => [...value].length;
  let part = [],
    total = 0;
  for (const piece of pieces) {
    const length = size(piece);
    const control = /^\p{Cc}+$/u.test(piece);
    if (total + length > 60 && !control) {
      yield part;
      part = [];
      total = 0;
    }
    total += length;
    const joined = (part.at(-1) ?? "") + piece;
    if (
      alone ||
      !part.length ||
      // Leave room for a line break after it.
      joined.length > (control ? 20 : 18) ||
      (size(joined) > 12 && !control)
    )
      part.push(piece);
    else part[part.length - 1] = joined;
  }
  if (part.length) yield part;
}

// Windows fires on key down. Only keys held at the first sample may
// remain down, and each loses its exception as soon as it's released.
async function waitForRelease(
  held,
  allowed,
  {
    signal,
    interrupted,
    delay = require("node:timers/promises").setTimeout,
    now = () => performance.now(),
    // The driver leaves out a key that is stuck.
    look = () => windowsKeys(held),
  },
) {
  let remaining = new Set(allowed);
  const deadline = now() + 600;
  for (;;) {
    signal.throwIfAborted();
    const down = [...look()];
    if (
      now() >= deadline ||
      interrupted() ||
      [1, 2, 4, 5, 6].some((button) => held(button) < 0) ||
      down.some((key) => !remaining.has(key))
    )
      throw Error("Paused · You took control");
    if (!down.length) return;
    remaining = new Set(down);
    await delay(12);
  }
}

function waitForApprovalRelease(held, options) {
  // Ctrl+Shift+Enter including the left and right modifier variants.
  return waitForRelease(held, [13, 16, 17, 0xa0, 0xa1, 0xa2, 0xa3], options);
}

// People who type fast press Enter before the last letter is up. `keys` are the
// ones that were down when they sent the command. All of them have to lift.
function waitForEnterRelease(held, { keys = [13], ...options }) {
  return waitForRelease(held, keys, options);
}

module.exports = {
  pointerMode,
  movedDuringAction,
  watchMovement,
  alignWindowsPointer,
  windowsKeys,
  windowsTyping,
  watchKeys,
  heldModifier,
  windowsClick,
  countPresses,
  countStrokes,
  movesAway,
  foreground,
  typeWindowsText,
  macText,
  waitForApprovalRelease,
  waitForEnterRelease,
};
