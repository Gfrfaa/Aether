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
//   frontApp()      { id, name?, file?, pid? } for the app in front, as
//                   controls/front.js frontApp() returns it, or null.
//   frontWindow()   A token for the foreground window (string or number), or
//                   null. Only compared for equality, never shown.
//   fileStat(path)  { exists: boolean, mtimeMs?: number }, or null when the
//                   file system can't be asked.
//   fieldValue()    The focused field's current value as a string, or null
//                   when it can't be read (a password box, no UI Automation
//                   ValuePattern yet, Linux).
//   scrollPosition() A number, or { x, y }, for the focused scrollable area,
//                   or null. Read once before the step with capture() and once
//                   after.
//   changed         true or false from the existing pixel check (Guard.after),
//                   or a function returning it. Missing means "no change seen".
//
// What a step means comes from the step itself, or from `expect` when the
// action alone can't say (a save is a "press primary+s" with expect.file):
//   expect.app      { id?, file?, name? } the app that should be in front.
//   expect.window   the frontWindow() token that should be in front.
//   expect.file     the path that should exist, written after `startedAt`.
//   expect.text     the text the focused field should contain (default
//                   step.text for "type").
const { programs, folders } = require("./commands");

const result = (verdict, reason) => ({ verdict, reason });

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
        `The screen changed, but SkyFall could not check ${what}.`,
      )
    : result("unverified", `SkyFall could not check ${what}.`);
}

// The app that `open` should bring to the front, from the same table that
// opens it. Null when the table can't say which process that is, for example
// a Windows link such as "ms-settings:" or the Windows-only apps.
function expectedApp(name, platform = process.platform) {
  const program = folders.includes(name) ? "files" : name;
  const entry = Object.hasOwn(programs, program) ? programs[program] : null;
  if (!entry) return null;
  if (platform === "darwin") return { file: entry[0] + ".app" };
  if (platform === "win32" && /\.exe$/i.test(entry[1])) return { id: entry[1] };
  return null;
}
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

// Facts that must be read before the step runs. Only scrolling needs one now.
async function capture(step, facts) {
  if (step?.action !== "scroll") return {};
  return { scroll: position(await ask(facts, "scrollPosition")) };
}

async function openApp(step, expect, facts) {
  const expected =
    expect.app ?? expectedApp(step.text, facts?.platform ?? process.platform);
  if (!expected) return fallback(facts, "which app this opens");
  const front = await ask(facts, "frontApp");
  if (!front) return fallback(facts, "which app is in front");
  return sameApp(front, expected)
    ? result("verified", "The app is open and in front.")
    : result("failed", "Another app is in front.");
}
async function switchWindow(expect, facts) {
  const front = await ask(facts, "frontWindow");
  if (front === null) return fallback(facts, "which window is in front");
  return front === expect.window
    ? result("verified", "The window is in front.")
    : result("failed", "Another window is in front.");
}
const lines = (text) => text.replace(/\r\n?/g, "\n");
async function typeText(step, expect, facts) {
  const wanted = expect.text ?? step.text;
  if (typeof wanted !== "string" || !wanted)
    return result("unverified", "There was no text to check.");
  let value = await ask(facts, "fieldValue");
  if (typeof value !== "string") {
    // Typing changes pixels almost always, so that proves nothing here.
    return result("unverified", "SkyFall could not read the text box.");
  }
  const found = lines(value).includes(lines(wanted));
  value = null;
  return found
    ? result("verified", "The text box has the text.")
    : result("failed", "The text box doesn't have the text.");
}
async function saveFile(expect, startedAt, facts) {
  if (!Number.isFinite(startedAt))
    return result("unverified", "SkyFall doesn't know when the save started.");
  const stat = await ask(facts, "fileStat", expect.file);
  if (!stat || typeof stat.exists !== "boolean")
    return fallback(facts, "the file");
  if (!stat.exists) return result("failed", "The file isn't there.");
  if (!Number.isFinite(stat.mtimeMs))
    return fallback(facts, "when the file was saved");
  return stat.mtimeMs >= startedAt
    ? result("verified", "The file was saved.")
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
// clock) just before it ran, `before` what capture() returned then.
async function verify(step, { startedAt, facts, expect = {}, before } = {}) {
  if (!step || typeof step.action !== "string")
    return result("unverified", "There was no step to check.");
  if (expect.file != null) return saveFile(expect, startedAt, facts);
  if (step.action === "open") return openApp(step, expect, facts);
  if (expect.window != null) return switchWindow(expect, facts);
  if (step.action === "type") return typeText(step, expect, facts);
  if (step.action === "scroll") return scroll(before, facts);
  return fallback(facts, "the result");
}

// Facts from what SkyFall can already read: the app in front (Windows and
// macOS), the front window (macOS) and files. Field values and scroll
// positions need UI Automation patterns the helpers don't expose yet, so they
// are left out and read as unavailable. `changed` is the pixel check's answer.
function factsFor({ platform = process.platform, changed } = {}) {
  const front = require("./controls/front");
  const { stat } = require("node:fs/promises");
  return {
    platform,
    changed,
    frontApp: () => front.frontApp(platform),
    frontWindow: platform === "darwin" ? () => front.frontWindow() : undefined,
    async fileStat(path) {
      if (typeof path !== "string" || !path) return null;
      try {
        return { exists: true, mtimeMs: (await stat(path)).mtimeMs };
      } catch (error) {
        return error?.code === "ENOENT" ? { exists: false } : null;
      }
    },
  };
}

module.exports = { verify, capture, expectedApp, factsFor };
