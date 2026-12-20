// Tier 1 device changes (DM2, PRODUCT.md DEVICE-8 to DEVICE-14): what the
// person's own words ask for, who may start a change without a question
// (QUESTIONS.md Q8), and running one checked registry call through the change
// helper (app/controls/device-change.js) or the fixed Settings page table.
// No process, file or network of its own: main hands it the helper, the
// function that opens a Settings page and the journal.

const { registry: builtinRegistry } = require("../tools/registry");
const { spoken } = require("../commands");

const pages = require("./pages");
const settingsUri = (page) =>
  Object.hasOwn(pages, page) ? "ms-settings:" + page : null;

// Each Tier 1 tool, the helper kind it changes and the input that carries the
// value. Undo is the same tool with the value Windows reported before.
const tools = Object.freeze({
  "sound.set_volume": { kind: "volume", input: "level", read: "sound" },
  "sound.set_mute": { kind: "mute", input: "on", read: "sound" },
  "sound.set_mic_mute": { kind: "micmute", input: "on", read: "sound" },
  "display.set_brightness": {
    kind: "brightness",
    input: "level",
    read: "screen",
  },
  "session.lock": { kind: "lock" },
  "changes.undo": { undo: true },
  "settings.open": { page: true },
});
// Where a read kind keeps the value a change kind sets.
const current = {
  volume: (sound) => sound?.volume ?? null,
  mute: (sound) => sound?.muted ?? null,
  micmute: (sound) => sound?.micMuted ?? null,
  brightness: (screen) => screen?.level ?? null,
};

// Settings Windows gives no supported way to change (Q7 default (a)): the
// words name the setting, and SkyFall opens its page. Never a registry write.
const unsupported = [
  [
    /^(?:turn|switch) (?:on|off) (?:the )?night ?light$|^night ?light(?: on| off)?$/,
    "nightlight",
    "Night light",
  ],
  [
    /^(?:turn|switch) (?:on|off) dark mode$|^(?:turn|switch) (?:on|off) light mode$|^(?:use |switch to )?(?:dark|light) (?:mode|theme)$/,
    "colors",
    "Dark and light mode",
  ],
  [
    /^(?:turn|switch) (?:on|off) do not disturb$|^do not disturb(?: on| off)?$/,
    "notifications",
    "Do not disturb",
  ],
  [
    /^(?:start|stop|turn on|turn off) (?:a )?focus(?: session)?$/,
    "quiethours",
    "Focus",
  ],
  [
    /^(?:change|set) (?:the )?(?:display |screen )?scaling$|^(?:make )?(?:text|everything) (?:bigger|smaller)$/,
    "display",
    "Display scaling",
  ],
  [
    /^(?:turn|switch) (?:on|off) (?:airplane|aeroplane|flight) mode$|^(?:airplane|aeroplane|flight) mode(?: on| off)?$/,
    "network-airplanemode",
    "Airplane mode",
  ],
  [
    /^(?:change|set) (?:my |the )?default (?:apps?|browser)$/,
    "defaultapps",
    "Default apps",
  ],
  [
    /^(?:turn|switch) (?:on|off) (?:the )?(?:battery|energy) saver$|^(?:battery|energy) saver(?: on| off)?$/,
    "batterysaver",
    "Energy saver",
  ],
  [
    /^(?:change|switch) (?:my |the )?(?:default )?(?:speakers?|headphones|sound output|audio device|output device)$/,
    "sound",
    "The default sound device",
  ],
];
// Pages asked for by name.
const named = [
  [/^open (?:the )?(?:night ?light) settings$/, "nightlight"],
  [/^open (?:the )?(?:display|screen) settings$/, "display"],
  [/^open (?:the )?(?:sound|audio) settings$/, "sound"],
  [/^open (?:the )?bluetooth settings$/, "bluetooth"],
  [/^open (?:the )?(?:wi-?fi|wireless) settings$/, "network-wifi"],
  [/^open (?:the )?(?:mobile )?hotspot settings$/, "network-mobilehotspot"],
  [/^open (?:the )?(?:power|battery) settings$/, "powersleep"],
  [/^open (?:the )?notifications? settings$/, "notifications"],
  [/^open (?:the )?(?:colou?r|theme|personali[sz]ation) settings$/, "colors"],
  [/^open (?:the )?default apps? settings$/, "defaultapps"],
];

// The person's own words, the way the built-in commands read them (CMD-2).
function words(input) {
  return spoken(input.replaceAll("’", "'"));
}
const percent = /(\d{1,3})(?: ?%| percent)?/.source;
const volumeWords = new RegExp(
  `^(?:set (?:the )?volume (?:to )?|(?:turn |put )?(?:the )?volume (?:to |at )?)${percent}$`,
);
const brightnessWords = new RegExp(
  `^(?:set (?:the )?(?:screen )?brightness (?:to )?|(?:turn |put )?(?:the )?(?:screen )?brightness (?:to |at )?)${percent}$`,
);
const mic = "(?:my |the )?(?:mic|microphone)";
const muteMic = new RegExp(`^(?:mute ${mic}|turn off ${mic}|turn ${mic} off)$`);
const unmuteMic = new RegExp(
  `^(?:unmute ${mic}|turn on ${mic}|turn ${mic} on)$`,
);
const unmute =
  /^(?:unmute|unmute (?:the )?(?:sound|volume|audio)|turn (?:the )?sound (?:back )?on|sound on)$/;
const lock =
  /^(?:lock (?:my |the |this )?(?:computer|pc|laptop|screen)|lock windows)$/;
const undo =
  /^(?:undo (?:that|the last|my last) (?:device |settings? )?change|put (?:it|that) back(?: how it was)?|change (?:it|that) back)$/;

// A Tier 1 change the person asked for in their own words, as a registry
// call, or undefined. The whole sentence has to match (DEVICE-4).
function deviceChange(input) {
  if (typeof input !== "string" || input.length > 200) return;
  const text = words(input);
  let match;
  if ((match = volumeWords.exec(text))) {
    const level = Number(match[1]);
    if (level <= 100) return { tool: "sound.set_volume", args: { level } };
    return;
  }
  if ((match = brightnessWords.exec(text))) {
    const level = Number(match[1]);
    if (level <= 100)
      return { tool: "display.set_brightness", args: { level } };
    return;
  }
  if (muteMic.test(text))
    return { tool: "sound.set_mic_mute", args: { on: true } };
  if (unmuteMic.test(text))
    return { tool: "sound.set_mic_mute", args: { on: false } };
  if (unmute.test(text)) return { tool: "sound.set_mute", args: { on: false } };
  if (lock.test(text)) return { tool: "session.lock", args: {} };
  if (undo.test(text)) return { tool: "changes.undo", args: {} };
  for (const [pattern, page] of named)
    if (pattern.test(text)) return { tool: "settings.open", args: { page } };
  for (const [pattern, page, what] of unsupported)
    if (pattern.test(text))
      return { tool: "settings.open", args: { page }, unsupported: what };
}

// Q8 (b): no question when the person's own words map to the tool here, or
// when an AI proposes it in a task that has read no outside text. Otherwise
// one question. A task whose reading isn't known counts as having read some.
function needsQuestion({ source, tainted } = {}) {
  if (source === "owner") return false;
  return tainted !== false;
}

// What a change said, in plain words (DEVICE-10).
function said(name, args, result, tr) {
  const { state, before, after } = result;
  if (state === "elevated")
    return tr(
      "SkyFall is running as administrator, so it changes nothing on this computer. Start it normally and ask again.",
    );
  if (name === "session.lock")
    return state === "done"
      ? tr("Your computer is locked.")
      : tr("Windows didn’t lock the computer.");
  if (state === "missing")
    return {
      "sound.set_volume": tr(
        "Windows doesn’t report a sound device to change.",
      ),
      "sound.set_mute": tr("Windows doesn’t report a sound device to change."),
      "sound.set_mic_mute": tr(
        "Windows doesn’t report a microphone to change.",
      ),
      "display.set_brightness": tr(
        "Windows doesn’t let SkyFall change this screen’s brightness. Use the screen’s own buttons or Settings › System › Display.",
      ),
    }[name];
  if (state === "failed")
    return tr("Windows didn’t make that change. SkyFall didn’t try again.");
  const same = state === "same";
  if (name === "sound.set_volume")
    return same
      ? tr("The volume is already {after}%.", { after })
      : tr("The volume is now {after}%. It was {before}%.", { after, before });
  if (name === "display.set_brightness")
    return same
      ? tr("The screen brightness is already {after}%.", { after })
      : tr("The screen brightness is now {after}%. It was {before}%.", {
          after,
          before,
        });
  if (name === "sound.set_mute")
    return after
      ? same
        ? tr("The sound is already muted.")
        : tr("The sound is muted.")
      : same
        ? tr("The sound is already on.")
        : tr("The sound is on again.");
  return after
    ? same
      ? tr("Your microphone is already muted.")
      : tr("Your microphone is muted.")
    : same
      ? tr("Your microphone is already on.")
      : tr("Your microphone is on again.");
}

const identity = (text, values = {}) =>
  text.replace(/\{([a-z]+)\}/g, (token, key) =>
    Object.hasOwn(values, key) ? String(values[key]) : token,
  );

// `helper` is createChanger() (read, change, close). `openSettings(uri)`
// opens one ms-settings: page. `journal(entry)` keeps one record in the local
// store ({ tool, tier, outcome, undoable }); a journal that fails changes
// nothing. The before and after values live in memory only, for one undo.
// `registry` is the app's own; a test may hand in another to prove that a
// tool it doesn't call tier 1 never runs.
function createChanges({
  helper,
  openSettings,
  journal = () => {},
  tr = identity,
  registry = builtinRegistry,
}) {
  // The last change that can be undone: { tool, kind, before, after }.
  let last = null;
  const keep = (entry) => {
    try {
      journal(Object.freeze({ ...entry }));
    } catch {}
  };

  async function change(name, args, signal) {
    const tool = tools[name];
    if (tool.page) {
      const uri = settingsUri(args.page);
      if (!uri)
        return {
          text: tr("SkyFall can’t open that page."),
          outcome: "refused",
        };
      try {
        await openSettings(uri);
      } catch {
        return {
          text: tr("Windows didn’t open Settings. SkyFall didn’t try again."),
          outcome: "failed",
        };
      }
      return {
        text: tr("Settings is open at {place}.", {
          place: tr(pages[args.page]),
        }),
        outcome: "done",
      };
    }
    const value = tool.kind === "lock" ? true : args[tool.input];
    // Checked once more just before the change leaves (AGENTS.md).
    if (signal?.aborted) return { text: null, outcome: "refused" };
    const result = await helper.change(tool.kind, value, { signal });
    if (signal?.aborted && !result) return { text: null, outcome: "refused" };
    if (!result)
      return {
        text: tr("Windows didn’t make that change. SkyFall didn’t try again."),
        outcome: "failed",
      };
    const text = said(name, args, result, tr);
    if (result.state === "done" && tool.kind !== "lock")
      return {
        text,
        outcome: "done",
        undo: {
          tool: name,
          kind: tool.kind,
          before: result.before,
          after: result.after,
        },
      };
    const outcome =
      result.state === "done" || result.state === "same"
        ? "done"
        : result.state === "elevated"
          ? "refused"
          : "failed";
    return { text, outcome };
  }

  return {
    // One call. `source` is "owner" for the person's own words, "model" for
    // an AI's step; `tainted` says whether the task has read outside text;
    // `approved` is true only after the approval window said yes. Returns
    // { text, outcome } or { ask } when it needs the approval window first.
    async run(call, { source, tainted, approved = false, signal } = {}) {
      if (!call || typeof call !== "object")
        return {
          text: tr("That is not a change SkyFall can make."),
          outcome: "refused",
        };
      const checked = registry.check(call.tool, call.args ?? {});
      if (
        !checked.ok ||
        checked.tier !== "1" ||
        !Object.hasOwn(tools, checked.name)
      )
        return {
          text: tr("That is not a change SkyFall can make."),
          outcome: "refused",
        };
      if (needsQuestion({ source, tainted }) && approved !== true)
        return {
          ask: preview(checked.name, checked.args, tr),
          outcome: "asked",
        };
      if (tools[checked.name].undo) return this.undo({ signal });
      const done = await change(checked.name, checked.args, signal);
      if (done.text === null) return done;
      keep({
        tool: checked.name,
        tier: 1,
        outcome: done.outcome,
        undoable: !!done.undo,
      });
      if (done.undo) last = done.undo;
      // An unsupported setting says so first (Q7).
      if (call.unsupported && done.outcome === "done")
        done.text =
          tr("{what} has no supported way for SkyFall to change it.", {
            what: tr(call.unsupported),
          }) +
          " " +
          done.text +
          " " +
          tr("Change it there.");
      return { text: done.text, outcome: done.outcome };
    },
    // Puts back the last change, only while Windows still reports the value
    // SkyFall set. If anyone changed it since, it stays (08-plan S5).
    async undo({ signal } = {}) {
      const entry = last;
      if (!entry)
        return {
          text: tr("There’s no change of SkyFall’s to undo."),
          outcome: "refused",
        };
      const tool = tools[entry.tool];
      const now = current[tool.kind](await helper.read(tool.read, { signal }));
      if (signal?.aborted) return { text: null, outcome: "refused" };
      if (now === null)
        return {
          text: tr(
            "SkyFall couldn’t read that from Windows. Try again in a moment.",
          ),
          outcome: "failed",
        };
      if (now !== entry.after) {
        last = null;
        return {
          text: tr(
            "That was changed again since, so SkyFall left it as it is.",
          ),
          outcome: "refused",
        };
      }
      // Undo is the same registry call at the same tier, with the value
      // Windows reported before.
      const checked = registry.check(entry.tool, {
        [tool.input]: entry.before,
      });
      if (!checked.ok)
        return {
          text: tr("That is not a change SkyFall can make."),
          outcome: "refused",
        };
      const done = await change(checked.name, checked.args, signal);
      if (done.text === null) return done;
      const undone = done.outcome === "done";
      keep({
        tool: entry.tool,
        tier: 1,
        outcome: undone ? "undone" : done.outcome,
        undoable: false,
      });
      if (undone) last = null;
      return {
        text: undone ? tr("Put back.") + " " + done.text : done.text,
        outcome: undone ? "undone" : done.outcome,
      };
    },
    // Forgets the last change (emergency stop, quit) and ends the helper.
    close() {
      last = null;
      helper.close();
    },
  };
}

// The question shown before an AI's change in a task that read outside text:
// what will change, in plain words (Q8).
function preview(name, args, tr = identity) {
  if (name === "sound.set_volume")
    return tr("Set the volume to {level}%?", { level: args.level });
  if (name === "display.set_brightness")
    return tr("Set the screen brightness to {level}%?", { level: args.level });
  if (name === "sound.set_mute")
    return args.on ? tr("Mute the sound?") : tr("Turn the sound on?");
  if (name === "sound.set_mic_mute")
    return args.on
      ? tr("Mute your microphone?")
      : tr("Turn your microphone on?");
  if (name === "session.lock") return tr("Lock your computer?");
  if (name === "changes.undo") return tr("Undo SkyFall’s last change?");
  return tr("Open {place}?", { place: tr(pages[args.page]) });
}

module.exports = {
  createChanges,
  deviceChange,
  needsQuestion,
  preview,
  pages,
  settingsUri,
  tools,
};
