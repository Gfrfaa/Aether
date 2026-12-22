const { pointerMode } = require("./input-guard");
const { parse } = require("./hotkey");
const exclusions = require("./exclusions");
const { modelFor, validWords } = require("./whisper");
const { allowable } = require("./device/tier2");
const { validKinds } = require("./suggest");
const { validChoice } = require("./model-choice");

// Settings apply one at a time, as soon as someone changes them. Each has its
// own check, so a window can't store anything else.
const flag = (value) => typeof value === "boolean";
const options = {
  voice: flag,
  autoListen: flag,
  localVoice: flag,
  slow: flag,
  shareControls: flag,
  // Whether a typed “watch” may send Claude moments of the screen (D25). Off
  // when unset, and again when the AI changes. It only allows one: nothing
  // but the person's own typed command ever starts a watch.
  shareVideo: flag,
  // Whether Claude may search the web once to answer a request (D30). On when
  // unset, because the owner chose it. Only Claude ever uses it.
  searchWeb: flag,
  automaticUpdates: flag,
  // Only Aether stops using Claude. Claude Code stays signed in.
  claudeDisconnected: flag,
  // Starts nothing before it's needed: no warm helpers, no check at start.
  lowResource: flag,
  // A model's task works on the display in front instead of the primary one
  // (app/displays.js). Off until it has been checked on real mixed-DPI
  // displays (docs/overnight/LAPTOP.md).
  multiDisplay: flag,
  // How long a paused task can still be carried on (app/checkpoint.js), in
  // hours. 24 when unset.
  checkpointHours: (value) =>
    Number.isInteger(value) && value >= 1 && value <= 168,
  // The task queue (Phase 7A, app/task.js queueLimits): how many background
  // tasks run together (1 to 8, 3 when unset) and how many requests to
  // Claude may be in flight (1 to 4, 2 when unset).
  queueBackground: (value) =>
    Number.isInteger(value) && value >= 1 && value <= 8,
  queueClaude: (value) => Number.isInteger(value) && value >= 1 && value <= 4,
  // How long after a task ends a follow-up can still join it (D20,
  // app/sort.js), in minutes: 1 to 30, 2 when unset.
  sameTaskMinutes: (value) =>
    Number.isInteger(value) && value >= 1 && value <= 30,
  // Schedules (Phase 7D, app/schedule.js): the battery level below which
  // no schedule runs on battery (5 to 100, 20 when unset), and quiet hours
  // for their notifications in minutes after midnight (both set and
  // different, or off).
  scheduleBattery: (value) =>
    Number.isInteger(value) && value >= 5 && value <= 100,
  quietFrom: (value) => Number.isInteger(value) && value >= 0 && value < 1440,
  quietTo: (value) => Number.isInteger(value) && value >= 0 && value < 1440,
  // D18: minutes a spare Claude process waits unused before it ends, 0 to
  // 30 (0: no spare). 5 when unset.
  warmMinutes: (value) => Number.isInteger(value) && value >= 0 && value <= 30,
  // D29: the effort mode for Claude: "fast" (Quick), "standard" (Normal) or
  // "strongest" (Smart). "auto", from before the modes, is Normal, and so is
  // unset (app/model-choice.js). Anything else is refused.
  brainTier: validChoice,
  // D19: drafts of the next batch while one runs. On when unset.
  lookAhead: flag,
  // My notes (M2, app/notes.js): true turns them off. Off, Claude sees
  // none and nothing is saved; they can still be listed, exported and
  // deleted. On when unset.
  notesOff: flag,
  // Whether the chat may offer to remember something the person typed
  // (app/remember.js). On when unset. A yes is still needed each time.
  suggestNotes: flag,
  // Proactive suggestions (Phase 9, app/suggest.js): the kinds that are on
  // (none when unset: everything is off by default) and how many a day at
  // most (1 to 10, 3 when unset). The task list's switches are the only
  // place Aether itself changes the kinds.
  suggestKinds: validKinds,
  suggestDaily: (value) => Number.isInteger(value) && value >= 1 && value <= 10,
  // How sure the locator (app/locate.js, LV1) must be of a target before it
  // can be used for input, 0.5 to 1. 0.9 when unset. Below it Aether stops
  // and asks: Claude first, then you.
  targetConfidence: (value) =>
    typeof value === "number" && value >= 0.5 && value <= 1,
  // Whether replies are said aloud (app/speak.js): never, when the request
  // was spoken, or always. And which Windows voice says them ("" picks one).
  speak: (value) => ["off", "voice", "always"].includes(value),
  // Which pinned local Whisper model hears you (app/whisper.js). Only a model
  // whose digest is pinned is accepted; "base" is used when unset.
  speechModel: (value) => {
    try {
      return modelFor(value).name === value;
    } catch {
      return false;
    }
  },
  // Words the person added to help Whisper hear names and terms (up to 50,
  // each short and plain). The only source of a hint besides app names.
  speechWords: validWords,
  // How long Aether waits after a sentence that isn't a whole built-in
  // command, in ms: 500 to 900 in steps of 20 (app/speech.js). 900 when unset.
  speechPause: (value) =>
    Number.isInteger(value) && value >= 500 && value <= 900 && value % 20 === 0,
  // Show what was heard, and let the person fix it, before it is sent
  // (app/readback.js). Off when unset.
  readBack: flag,
  speechVoice: (value) => typeof value === "string" && value.length <= 200,
  reviewMode: (value) => ["matters", "all", "never"].includes(value),
  speed: (value) => ["", "priority", "ultrafast"].includes(value),
  pointerMode: (value) => value === pointerMode(value),
  preferences: (value) => typeof value === "string" && value.length <= 3000,
  show: (value) => ["bar", "dock", "both"].includes(value),
  stopShortcut: (value) => parse(value) !== null,
  setupStep: (value) =>
    typeof value === "string" && /^[a-z]{1,20}$/.test(value),
  // Apps Aether never looks at or controls (app/exclusions.js): the ones the
  // person added, and the defaults they took off. Program file names on
  // Windows, bundle ids on macOS.
  excludedApps: exclusions.valid,
  excludedAppsRemoved: exclusions.valid,
  // Tier 2 device operations the person lets run from their own words
  // without asking (DM3). Off for every tool until set; never for a noAllow
  // one (deletes, restart, shut down, sign out), here and again when read.
  deviceAllow: (value) =>
    Array.isArray(value) &&
    value.length <= 16 &&
    value.every((name) => allowable(name)),
};
function setOption(config, name, value) {
  if (!Object.hasOwn(options, name) || !options[name](value))
    throw Error("That setting couldn’t be changed.");
  const next = { ...config, [name]: value };
  // This is their own choice now, so an update leaves it alone.
  if (name === "reviewMode") next.asksLess = true;
  return next;
}
module.exports = { setOption };
