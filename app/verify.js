// Decides whether a step did what it was meant to, from facts the system can
// read. It only reads: it never sends input, never brings a window forward and
// keeps no field value. A value is compared and then dropped, and no reason
// repeats the words typed, a window title or a file path.
//
// A verdict is one of:
//   verified    a structured fact shows the intended outcome.
//   failed      a structured fact shows it did not happen.
//   unverified  no fact could say, and nothing visibly changed either.
//   changed     no fact could say, but the screen changed. That is not proof.
// A pixel change alone never gives "verified".
//
// `facts` is injected, so tests use fakes and a later task can back it with
// real drivers. Every member is optional and may be sync or async. One that is
// missing, returns null or undefined, or throws, counts as unavailable:
//
//   platform        "win32" | "darwin" | "linux". Defaults to process.platform.
//   filePlatform    Whose path rules a saved file's location follows (the
//                   disk fileStat reads). Defaults to platform.
//   frontApp()      { id, name?, file?, pid? } for the app in front, as
//                   controls/front.js frontApp() returns it, or null.
//   frontWindow()   A stable token for the foreground window (string or
//                   number), or null. Only compared for equality, never
//                   shown. On Windows, main.js adds it from the UI Automation
//                   helper (app/controls/windows.js facts()) for a model's
//                   steps. macOS tokens change on every focus change and
//                   Linux has none, so factsFor() leaves it out and window
//                   checks there fall back to changed or unverified.
//   fileStat(path)  { exists: boolean, isFile?: boolean, mtimeMs?: number },
//                   or null when the file system can't be asked.
//   fieldValue()    The focused field's current value as a string, or null
//                   when it can't be read (a password box, a field without
//                   a UI Automation ValuePattern, macOS, Linux). Read once
//                   before the step with capture(), which keeps only how
//                   often the text occurs, the length and a keyed hash (HMAC
//                   with a key that lives only in this process, so the hash
//                   can't be matched against a guess elsewhere), and once
//                   after.
//   fieldId()       An opaque string that names the focused field (for
//                   example a UI Automation runtime id), the same string for
//                   the same field and a different one for another field, or
//                   null when it isn't known. Read with fieldValue() before
//                   and after; only a keyed hash of it is kept, and it is
//                   only compared for equality. A typing step can be "failed"
//                   only when this is known and the same before and after: if
//                   focus moved to another field after the text was
//                   submitted, an unchanged value there proves nothing, and
//                   calling it failed would make recovery send it twice. On
//                   Windows, main.js adds it from the UI Automation helper
//                   for a model's steps; factsFor() leaves it out, so on macOS
//                   and Linux typing is never "failed".
//   editing()       Where the text box is that has the keyboard, as
//                   { x, y, w, h } in the 0 to 1000 grid of the step, or null
//                   when what has it takes no text. A plain click inside it is
//                   "verified": the keyboard is where the click was meant to
//                   put it, also when nothing else on the screen changed.
//                   main.js leaves it out for a click that could cost something.
//   scrollPosition() A number, or { x, y }, for the focused scrollable area,
//                   or null. Read once before the step with capture() and once
//                   after.
//   changed         true or false from the existing pixel check (Guard.after),
//                   or a function returning it. Missing means "no change seen".
//   now()           The current time in ms (Date.now() clock). Defaults to
//                   Date.now. A saved file dated well after it proves nothing,
//                   and an app opened less than `settleMs` before it is never
//                   "failed": its window may not be in front yet.
//
// What a step means comes from the step itself, or from `expect` when the
// action alone can't say (a save is a "press primary+s" with expect.file):
//   expect.app      { id?, file?, name? } the app that should be in front.
//   expect.window   the frontWindow() token that should be in front.
//   expect.file     the absolute path of a regular file that should exist,
//                   written after `startedAt`.
//   expect.text     the text the focused field should contain (default
//                   step.text for "type").
//   expect.target   { name, role?, near? }: a control that should be in the
//                   window now (app/locate.js describe()). Answered from
//                   `controls()`, never from pixels: one control that fits
//                   is "verified"; none, or more than one, is the fallback,
//                   never "failed", since the window may still be drawing.
//
//   controls()      The wide UI Automation map of the window in front, as
//                   controls/map.js controlMap(..., { wide: true }) gives
//                   it, or null. Names in it are only compared with the
//                   plan's words and never appear in a reason.
const path = require("node:path");
const { createHmac, randomBytes } = require("node:crypto");
const { programs, folders } = require("./commands");

// Apps from the Start menu that bring their one window back instead of opening
// another, with the program that is in front then. Read from the real apps: a
// name alone doesn't tell (WhatsApp is WhatsApp.Root.exe).
const oneWindow = { discord: "discord.exe", whatsapp: "whatsapp.root.exe" };

const result = (verdict, reason) => ({ verdict, reason });

// How long a just-launched app may take to bring its window to the front, in
// ms. Callers should wait about this long after an `open` before checking it;
// until then a different app in front is not evidence that opening failed, so
// openApp() gives the fallback instead of "failed".
const settleMs = 1500;

// Asks one fact. Any failure means the fact is unavailable.
async function ask(facts, name, ...args) {
  const fact = facts?.[name];
  if (typeof fact !== "function") return null;
  try {
    const value = await fact(...args);
    return value ?? null;
  } catch {
    return null;
  }
}
async function screenChanged(facts) {
  const value = facts?.changed;
  if (typeof value !== "function") return value === true;
  try {
    return (await value()) === true;
  } catch {
    return false;
  }
}
// What to say when no structured fact could decide.
async function fallback(facts, what) {
  return (await screenChanged(facts))
    ? result(
        "changed",
        `The screen changed, but Aether could not check ${what}.`,
      )
    : result("unverified", `Aether could not check ${what}.`);
}

// The app that `open` should bring to the front, from the same table that
// opens it. Null when the table can't say which process that is, for example
// a Windows link such as "ms-settings:" or the Windows-only apps.
function expectedApp(name, platform = process.platform) {
  const program = folders.includes(name) ? "files" : name;
  if (platform === "win32" && Object.hasOwn(oneWindow, program))
    return { id: oneWindow[program] };
  const entry = Object.hasOwn(programs, program) ? programs[program] : null;
  if (!entry) return null;
  if (platform === "darwin") return { file: entry[0] + ".app" };
  if (platform === "win32" && /\.exe$/i.test(entry[1])) return { id: entry[1] };
  return null;
}
// Apps whose foreground process is known to be the process the table names,
// so another app in front is evidence that opening failed. Anything else
// only ever gives verified or the fallback. Windows Store apps such as
// Calculator are hosted by ApplicationFrameHost.exe (or run as
// CalculatorApp.exe), so a different process in front is not evidence of
// failure. The desktop shells, explorer.exe and Finder, own the desktop
// (and the taskbar) as well as folder windows, so they are never proof
// either way (see openApp).
const owners = {
  win32: new Set(["notepad.exe", "chrome.exe", "msedge.exe"]),
  darwin: new Set([
    "calculator.app",
    "calendar.app",
    "google chrome.app",
    "mail.app",
    "music.app",
    "notes.app",
    "photo booth.app",
    "safari.app",
    "system settings.app",
    "textedit.app",
  ]),
};
function owns(expected, platform) {
  const key = expected.file ?? expected.id;
  return typeof key === "string" && !!owners[platform]?.has(key.toLowerCase());
}
// Every way expect.app or the table can name a desktop shell, on any
// platform: whichever field names it, the shell rule applies.
const shells = new Set([
  "explorer.exe",
  "explorer",
  "finder.app",
  "finder",
  "com.apple.finder",
]);
const shell = (expected) =>
  [expected.id, expected.file, expected.name].some(
    (key) => typeof key === "string" && shells.has(key.toLowerCase()),
  );
function sameApp(front, expected) {
  const same = (a, b) =>
    typeof a === "string" &&
    typeof b === "string" &&
    a.toLowerCase() === b.toLowerCase();
  if (expected.file) return same(front.file, expected.file);
  if (expected.id) return same(front.id, expected.id);
  return same(front.name, expected.name);
}
function position(value) {
  if (Number.isFinite(value)) return { x: 0, y: value };
  if (value && Number.isFinite(value.x) && Number.isFinite(value.y))
    return { x: value.x, y: value.y };
  return null;
}

const lines = (text) => text.replace(/\r\n?/g, "\n");
// How often `wanted` occurs in `value`, without overlaps.
function occurrences(value, wanted) {
  let count = 0;
  for (let at = value.indexOf(wanted); at !== -1; count++)
    at = value.indexOf(wanted, at + wanted.length);
  return count;
}
function wantedText(step, expect) {
  const wanted = expect?.text ?? step?.text;
  return typeof wanted === "string" && wanted ? lines(wanted) : null;
}

// Keyed per process, so a field's hash only means "the same value" here.
const secret = randomBytes(32);
const digest = (value) =>
  createHmac("sha256", secret).update(value).digest("hex");

// The keyed hash of a field identity, or null when it isn't known.
const fieldToken = (id) =>
  typeof id === "string" && id ? digest(`field\u0000${id}`) : null;

// Facts that must be read before the step runs: the scroll position, and for
// typing how often the text already occurs in the field, its length and a
// keyed hash of it. The field's value itself is never kept.
async function capture(step, facts, { expect = {} } = {}) {
  if (step?.action === "scroll")
    return { scroll: position(await ask(facts, "scrollPosition")) };
  if (step?.action === "type") {
    const wanted = wantedText(step, expect);
    let value = wanted && (await ask(facts, "fieldValue"));
    if (typeof value !== "string") return { field: null };
    value = lines(value);
    const field = {
      count: occurrences(value, wanted),
      length: value.length,
      hash: digest(value),
    };
    value = null;
    const id = fieldToken(await ask(facts, "fieldId"));
    if (id) field.id = id;
    return { field };
  }
  return {};
}

async function openApp(step, expect, facts, startedAt) {
  const platform = facts?.platform ?? process.platform;
  const expected = expect.app ?? expectedApp(step.text, platform);
  if (!expected) return fallback(facts, "which app this opens");
  const front = await ask(facts, "frontApp");
  if (!front) return fallback(facts, "which app is in front");
  if (shell(expected)) {
    // The shell is in front almost always (desktop, taskbar), so only a
    // window fact can say the folder opened.
    if (expect.window == null || !sameApp(front, expected))
      return fallback(facts, "which folder window is in front");
    const window = await ask(facts, "frontWindow");
    return window !== null && window === expect.window
      ? result("verified", "The folder is open and in front.")
      : fallback(facts, "which folder window is in front");
  }
  if (sameApp(front, expected))
    return result("verified", "The app is open and in front.");
  if (!owns(expected, platform))
    return fallback(facts, "which app is in front");
  if (Number.isFinite(startedAt) && (await clock(facts)) - startedAt < settleMs)
    return result(
      "unverified",
      "The app was only just opened, so its window may not be in front yet.",
    );
  return result("failed", "Another app is in front.");
}
async function switchWindow(expect, facts) {
  const front = await ask(facts, "frontWindow");
  if (front === null) return fallback(facts, "which window is in front");
  return front === expect.window
    ? result("verified", "The window is in front.")
    : result("failed", "Another window is in front.");
}
// The field must be the same one before and after for "failed" (see
// fieldId above): a known, different field falls back to unverified, and an
// unknown identity never gives "failed".
// Verified only when the text is new: it occurs more often than before, or
// the field grew by at least its length and holds it. Text that was already
// there proves nothing. Failed only when the field didn't change at all (its
// keyed hash is the same as before) and the text isn't there: a field that
// changed may have taken the typing in another form (auto-capitalise,
// autocorrect, a mask, a lower-casing field that replaced a selection of the
// same length), and calling that failed would let recovery type it twice. A
// capture without a hash can't show that nothing changed. When the field can
// be read, these rules decide and the pixel check is never consulted. When
// it can't be read, before or after, the step falls back like any other
// action: changed when the pixel check saw a change, unverified when it saw
// none. Never verified from pixels.
async function typeText(step, expect, facts, before) {
  const wanted = wantedText(step, expect);
  if (!wanted) return result("unverified", "There was no text to check.");
  const start = before?.field;
  if (
    !start ||
    !Number.isInteger(start.count) ||
    !Number.isInteger(start.length)
  )
    return fallback(facts, "the text box before typing");
  let value = await ask(facts, "fieldValue");
  if (typeof value !== "string") return fallback(facts, "the text box");
  value = lines(value);
  const count = occurrences(value, wanted);
  const grew = value.length - start.length >= wanted.length;
  const unchanged =
    typeof start.hash === "string" && digest(value) === start.hash;
  value = null;
  const after = fieldToken(await ask(facts, "fieldId"));
  const known = typeof start.id === "string" && after !== null;
  if (known && after !== start.id)
    return result(
      "unverified",
      "The focus moved to another text box, so Aether can't tell if the text was typed.",
    );
  if (count > start.count || (grew && count > 0))
    return result("verified", "The text box has the text.");
  if (unchanged && count === 0)
    return known
      ? result("failed", "The text box didn't change.")
      : result(
          "unverified",
          "The text box didn't change, but Aether can't tell if it is the same box.",
        );
  if (unchanged)
    return result(
      "unverified",
      "The text box already had this text, so Aether can't tell if it was typed.",
    );
  return result(
    "unverified",
    "The text box changed, but Aether can't find the exact text in it.",
  );
}

// Saved file times can be coarse (FAT keeps two seconds) and clocks drift a
// little, so a time only just before the start doesn't prove the save failed.
const slack = 2500;
// A file dated more than this after now has a wrong clock or a forged time,
// so its time proves nothing.
const ahead = 2 * 60_000;
async function clock(facts) {
  const now = await ask(facts, "now");
  return Number.isFinite(now) ? now : Date.now();
}
function absolute(file, platform) {
  if (platform === "win32")
    return /^[a-zA-Z]:[\\/]/.test(file) || /^\\\\[^\\]+\\[^\\]+/.test(file);
  return path.posix.isAbsolute(file);
}
async function saveFile(expect, startedAt, facts) {
  if (!Number.isFinite(startedAt))
    return result("unverified", "Aether doesn't know when the save started.");
  // Paths follow the rules of the disk the facts read, which can differ from
  // the platform label used for app identity.
  const platform = facts?.filePlatform ?? facts?.platform ?? process.platform;
  if (typeof expect.file !== "string" || !absolute(expect.file, platform))
    return result(
      "unverified",
      "Aether needs the file's full location to check it.",
    );
  const stat = await ask(facts, "fileStat", expect.file);
  if (!stat || typeof stat.exists !== "boolean")
    return fallback(facts, "the file");
  if (!stat.exists) return result("failed", "The file isn't there.");
  if (stat.isFile === false)
    return result("failed", "That location is a folder, not a file.");
  if (stat.isFile !== true) return fallback(facts, "whether that is a file");
  if (!Number.isFinite(stat.mtimeMs))
    return fallback(facts, "when the file was saved");
  if (stat.mtimeMs - (await clock(facts)) > ahead)
    return result(
      "unverified",
      "The file's time is in the future, so Aether can't tell when it was saved.",
    );
  if (stat.mtimeMs >= startedAt)
    return result("verified", "The file was saved.");
  return startedAt - stat.mtimeMs < slack
    ? result(
        "unverified",
        "The file was saved just before the step, so Aether can't tell.",
      )
    : result("failed", "The file wasn't saved again.");
}
async function scroll(before, facts) {
  const start = before?.scroll ?? null;
  const end = start && position(await ask(facts, "scrollPosition"));
  if (!start || !end) return fallback(facts, "the scroll position");
  return start.x !== end.x || start.y !== end.y
    ? result("verified", "The page scrolled.")
    : result("failed", "The page didn't move. It may be at the end.");
}

// `step` is the action as executed, `startedAt` the time in ms (Date.now()
// clock) just before it ran, `before` what capture() returned then (pass the
// same `expect` to both).
// The control a step should have brought up (LV1).
async function targetThere(expect, facts) {
  const { describe, match } = require("./locate");
  const wanted = describe(expect.target);
  const items = wanted && (await ask(facts, "controls"));
  if (!Array.isArray(items)) return fallback(facts, "the expected control");
  const found = match(items, wanted);
  return found.item
    ? result("verified", "The expected control is there.")
    : fallback(facts, "the expected control");
}

// A click that put the keyboard in a text box, or left it there (L3).
async function clicked(step, facts) {
  const box = await ask(facts, "editing");
  return box &&
    step.x >= box.x &&
    step.y >= box.y &&
    step.x <= box.x + box.w &&
    step.y <= box.y + box.h
    ? result("verified", "The text box that was clicked has the keyboard.")
    : fallback(facts, "the result");
}

// Whether the person's own typed words are in the box, letter for letter but for
// capitals, quotes and spaces that an app changes by itself. True too when the
// box can't be read, or when the keyboard is no longer in the box with that `id`
// or `there` says no: then what is read isn't what was typed. An app that is
// behind gets `wait` ms to show them, slow answers included; then the last whole
// look counts.
// shortcut: the same words from before count as well; read the box before typing
// too if that ever hides a lost letter.
async function typedWhole(
  text,
  facts,
  { delay, wait = 2500, id = null, there = () => true },
) {
  const plain = (value) =>
    value
      .toLowerCase()
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/\s+/g, " ")
      .trim();
  let lost = false,
    timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(resolve, wait);
  }).then(() => {
    timer = null;
    return !lost || !there();
  });
  const look = async () => {
    for (let spent = 0; timer; spent += 150) {
      if (!there()) return true;
      const value = await ask(facts, "fieldValue");
      if (typeof value !== "string" || plain(value).includes(plain(text)))
        return true;
      // It belongs to the value that was just read.
      if (id !== null && (await ask(facts, "fieldId")) !== id) return true;
      if (!there()) return true;
      lost = true;
      if (spent >= wait) return false;
      await delay(150);
    }
  };
  try {
    return await Promise.race([look(), late]);
  } finally {
    clearTimeout(timer);
  }
}

async function verify(step, { startedAt, facts, expect = {}, before } = {}) {
  if (!step || typeof step.action !== "string")
    return result("unverified", "There was no step to check.");
  if (expect.file != null) return saveFile(expect, startedAt, facts);
  if (expect.target != null) return targetThere(expect, facts);
  if (step.action === "open") return openApp(step, expect, facts, startedAt);
  if (expect.window != null) return switchWindow(expect, facts);
  if (step.action === "type") return typeText(step, expect, facts, before);
  if (step.action === "scroll") return scroll(before, facts);
  if (step.action === "click") return clicked(step, facts);
  return fallback(facts, "the result");
}

// Facts from what Aether can already read: the app in front (Windows and
// macOS) and files. The window, field and scroll facts come from the Windows
// UI Automation helper, which main.js adds for a model's steps on Windows;
// here they are left out and read as unavailable. The macOS front-window
// token is left out too: it changes on every focus change, so it isn't a
// stable identity (see frontWindow above).
// `changed` is the pixel check's answer. `platform` names the desktop for app
// identity; files are read from this machine's disk, so their paths are judged
// by this machine's rules (`filePlatform`), and a relative path is never
// resolved against the working folder.
function factsFor({ platform = process.platform, changed } = {}) {
  const front = require("./controls/front");
  const { stat } = require("node:fs/promises");
  return {
    platform,
    filePlatform: process.platform,
    changed,
    frontApp: () => front.frontApp(platform),
    async fileStat(file) {
      if (typeof file !== "string" || !absolute(file, process.platform))
        return null;
      try {
        const info = await stat(file);
        return { exists: true, isFile: info.isFile(), mtimeMs: info.mtimeMs };
      } catch (error) {
        return error?.code === "ENOENT" ? { exists: false } : null;
      }
    },
  };
}

module.exports = {
  verify,
  capture,
  expectedApp,
  factsFor,
  settleMs,
  typedWhole,
};
