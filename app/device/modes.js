// Modes (DM7, plan 14 D6, PRODUCT.md DEVICE-32 to DEVICE-38): Gaming,
// Presentation and Quiet. A mode is a fixed, person-chosen set of Tier 1
// changes plus holds (suggestions and toasts wait; Gaming also counts as
// lowResource), and optional app closes the person named at set-up. It is
// entered and left only by the person's own words, shown first in the
// approval window. Leaving puts back each value Windows reported before,
// and skips any the person changed since. What's on is kept in the store
// ("modeOn") before the first change, so a crash mid-mode offers leave at
// the next start. Pure: main hands it the store, the reads, the changes,
// the approval window and the remembered close.

const pages = require("./pages");

// The tools a mode may hold: Tier 1, read back by Windows, with one simple
// value. Never a display setting that waits for Keep, a network connect, a
// lock, an undo or a Tier 2 tool (Q7: a setting with no supported way is a
// page line instead).
const kinds = Object.freeze({
  "sound.set_volume": { input: "level", type: "int" },
  "sound.set_mute": { input: "on", type: "bool" },
  "sound.set_mic_mute": { input: "on", type: "bool" },
  "display.set_brightness": { input: "level", type: "int" },
  "power.set_plan": { input: "plan", type: "plan" },
});
const plans = ["balanced", "performance", "saver"];

const builtIn = Object.freeze({
  gaming: Object.freeze({
    title: "Gaming",
    changes: Object.freeze([
      Object.freeze({ tool: "power.set_plan", args: { plan: "performance" } }),
    ]),
    lowResource: true,
    pages: Object.freeze(["quiethours"]),
  }),
  presentation: Object.freeze({
    title: "Presentation",
    changes: Object.freeze([
      Object.freeze({ tool: "display.set_brightness", args: { level: 100 } }),
    ]),
    lowResource: false,
    pages: Object.freeze(["quiethours", "powersleep"]),
  }),
  quiet: Object.freeze({
    title: "Quiet",
    changes: Object.freeze([
      Object.freeze({ tool: "sound.set_mute", args: { on: true } }),
    ]),
    lowResource: false,
    pages: Object.freeze(["quiethours"]),
  }),
});
const names = Object.freeze(Object.keys(builtIn));

// A value as the store keeps it, and back.
function encode(tool, value) {
  const kind = kinds[tool];
  if (!kind) return null;
  if (kind.type === "int")
    return Number.isInteger(value) && value >= 0 && value <= 100
      ? String(value)
      : null;
  if (kind.type === "bool")
    return typeof value === "boolean" ? String(value) : null;
  return plans.includes(value) ? value : null;
}
function decode(tool, text) {
  const kind = kinds[tool];
  if (!kind || typeof text !== "string") return null;
  if (kind.type === "int") return /^\d{1,3}$/.test(text) ? Number(text) : null;
  if (kind.type === "bool")
    return text === "true" ? true : text === "false" ? false : null;
  return plans.includes(text) ? text : null;
}

// Whether a mode's changes are all ones a mode may hold.
function valid(mode) {
  return (
    !!mode &&
    Array.isArray(mode.changes) &&
    mode.changes.every(
      (c) =>
        Object.hasOwn(kinds, c.tool) &&
        encode(c.tool, c.args?.[kinds[c.tool].input]) !== null,
    ) &&
    mode.pages.every((page) => Object.hasOwn(pages, page))
  );
}

// A program name as the person typed it at set-up: a plain app name, never
// a path or a pattern.
const programName = /^[\p{L}\p{N}][\p{L}\p{N} ._+-]{0,39}$/u;
const plainProgram = (text) =>
  typeof text === "string" &&
  programName.test(text.trim()) &&
  !/\.\.|[\\/:*?]/.test(text)
    ? text.trim()
    : null;

// The person's words for a mode. "gaming mode", "start quiet mode", "leave
// mode", "gaming mode closes Steam, Discord", "gaming mode closes nothing".
const modeWord = "(gaming|game|presentation|presenting|quiet)";
const enterWords = new RegExp(
  "^(?:(?:start|enter|turn on|switch to|go into|use) )?(?:the )?" +
    modeWord +
    " mode(?: on)?$",
  "i",
);
const leaveWords = new RegExp(
  "^(?:(?:leave|exit|end|stop|turn off|quit) (?:the )?(?:" +
    modeWord +
    " )?mode|" +
    modeWord +
    " mode off)$",
  "i",
);
const closeWords = new RegExp("^" + modeWord + " mode closes (.+)$", "i");
const canonical = (word) =>
  ({ game: "gaming", presenting: "presentation" })[word.toLowerCase()] ??
  word.toLowerCase();

function modeCommand(input) {
  if (typeof input !== "string" || input.length > 200) return undefined;
  const text = input.trim().replace(/[.!]+$/, "");
  let match = enterWords.exec(text);
  if (match) return { mode: { act: "enter", name: canonical(match[1]) } };
  match = leaveWords.exec(text);
  if (match) return { mode: { act: "leave" } };
  match = closeWords.exec(text);
  if (match) {
    const list = match[2].trim();
    if (/^(?:nothing|none|no apps?)$/i.test(list))
      return { mode: { act: "closes", name: canonical(match[1]), apps: [] } };
    const apps = list.split(/\s*(?:,|\band\b)\s*/i).filter(Boolean);
    return { mode: { act: "closes", name: canonical(match[1]), apps } };
  }
  return undefined;
}

const identity = (text, values = {}) =>
  text.replace(/\{([a-z]+)\}/g, (token, key) =>
    Object.hasOwn(values, key) ? String(values[key]) : token,
  );

// `store` is the local store; `read(tool)` is Windows' value now or null;
// `change(call)` runs one Tier 1 call as the person's own words and gives
// { text, outcome }; `confirm(words)` is the approval window; `close(app)`
// asks one named app to close (the remembered close: main checks
// mayClose() and still shows the frozen Tier 2 plan's words in the report).
function createModes({
  store,
  read,
  change,
  confirm,
  close = async () => ({ outcome: "refused" }),
  describe = (call) => call.tool,
  tr = identity,
}) {
  const record = () => store.list("modeOn")[0] ?? null;
  const saved = (name) =>
    store.list("modes").find((entry) => entry.mode === name) ?? null;
  const refuse = (text) => ({ text, outcome: "refused" });
  const mine = (origin) => origin === "owner";

  function active() {
    const on = record();
    return on && Object.hasOwn(builtIn, on.mode) ? on.mode : null;
  }
  // What the mode on now holds: every mode holds suggestions and toasts;
  // Gaming also counts as lowResource.
  function holds() {
    const on = active();
    return {
      mode: on,
      lowResource: on ? builtIn[on].lowResource : false,
      quiet: on !== null,
    };
  }
  function closes(name) {
    return saved(name)?.apps ?? [];
  }
  // The remembered close: only a program the person named for this mode at
  // set-up, compared whole and without case. Not a general allow.
  function mayClose(name, app) {
    const wanted = typeof app === "string" ? app.trim().toLowerCase() : "";
    return (
      !!wanted && closes(name).some((named) => named.toLowerCase() === wanted)
    );
  }

  // Set-up: which apps this mode closes. The person's typed words only.
  function setCloses(name, apps, { origin } = {}) {
    if (origin !== "typed")
      return refuse(tr("To set up a mode, type it in the bar."));
    if (!Object.hasOwn(builtIn, name))
      return refuse(tr("There’s no such mode."));
    if (!Array.isArray(apps) || apps.length > 8)
      return refuse(tr("A mode closes at most 8 apps."));
    const clean = apps.map(plainProgram);
    if (clean.some((app) => app === null))
      return refuse(tr("That isn’t an app name SkyFall can keep."));
    const title = tr(builtIn[name].title);
    const known = saved(name);
    const result = known
      ? store.update("modes", known.id, { apps: clean })
      : store.add("modes", { mode: name, apps: clean });
    if (!result.ok) return refuse(tr("SkyFall couldn’t save that."));
    return {
      text: clean.length
        ? tr("{mode} mode will close {apps}.", {
            mode: title,
            apps: clean.join(", "),
          })
        : tr("{mode} mode closes no apps.", { mode: title }),
      outcome: "done",
    };
  }

  function lines(name) {
    const mode = builtIn[name];
    const out = mode.changes.map((call) => "• " + describe(call));
    if (mode.lowResource)
      out.push("• " + tr("SkyFall uses less of the laptop"));
    out.push("• " + tr("Suggestions and SkyFall’s notifications wait"));
    for (const app of closes(name))
      out.push("• " + tr("Ask {app} to close", { app }));
    for (const page of mode.pages)
      out.push(
        "• " +
          tr("Not changed by SkyFall: {place}", { place: tr(pages[page]) }),
      );
    return out;
  }

  async function enter(name, { origin, signal } = {}) {
    if (!mine(origin))
      return refuse(tr("Only you can start a mode, in your own words."));
    if (!Object.hasOwn(builtIn, name) || !valid(builtIn[name]))
      return refuse(tr("There’s no such mode."));
    const title = tr(builtIn[name].title);
    const on = active();
    if (on)
      return refuse(
        tr("{mode} mode is on. Leave it first.", {
          mode: tr(builtIn[on].title),
        }),
      );
    const allowed =
      !signal?.aborted &&
      (await confirm({
        title: tr("Start {mode} mode?", { mode: title }),
        details:
          lines(name).join("\n") +
          "\n" +
          tr("“Leave mode” puts back what SkyFall changed."),
        yes: tr("Start"),
        no: tr("Don’t start"),
      })) === true;
    if (!allowed || signal?.aborted)
      return {
        text: tr("{mode} mode didn’t start. Nothing changed.", { mode: title }),
        outcome: "declined",
      };
    // Written before the first change, so a crash still offers leave.
    const added = store.add("modeOn", { mode: name, changes: [] });
    if (!added.ok)
      return refuse(
        tr("SkyFall couldn’t note the mode, so it changed nothing."),
      );
    const kept = [];
    const said = [];
    for (const call of builtIn[name].changes) {
      if (signal?.aborted) break;
      const before = encode(call.tool, await read(call.tool));
      const after = encode(call.tool, call.args[kinds[call.tool].input]);
      if (before === null) {
        said.push(
          tr("SkyFall couldn’t read that from Windows. Try again in a moment."),
        );
        continue;
      }
      if (before === after) continue;
      // Noted before the change: leave reads it back and puts it back only
      // if Windows still reports the mode's value.
      kept.push({ tool: call.tool, before, after });
      store.update("modeOn", added.id, { changes: kept });
      const done = await change(call);
      if (done.text) said.push(done.text);
      if (done.outcome !== "done") {
        kept.pop();
        store.update("modeOn", added.id, { changes: kept });
      }
    }
    for (const app of closes(name)) {
      if (signal?.aborted) break;
      if (!mayClose(name, app)) continue;
      const done = await close(app, signal);
      if (done?.text) said.push(done.text);
    }
    return {
      text: [tr("{mode} mode is on.", { mode: title }), ...said].join(" "),
      outcome: "done",
    };
  }

  async function leave({ origin, signal } = {}) {
    if (!mine(origin))
      return refuse(tr("Only you can leave a mode, in your own words."));
    const on = record();
    if (!on)
      return { text: tr("No mode is on. Nothing changed."), outcome: "same" };
    const title = Object.hasOwn(builtIn, on.mode)
      ? tr(builtIn[on.mode].title)
      : tr("The");
    const said = [];
    let skipped = 0;
    for (const entry of [...(on.changes ?? [])].reverse()) {
      if (signal?.aborted) break;
      const kind = kinds[entry.tool];
      const before = decode(entry.tool, entry.before);
      if (!kind || before === null) continue;
      const now = encode(entry.tool, await read(entry.tool));
      if (now !== entry.after) {
        skipped++;
        continue;
      }
      const done = await change({
        tool: entry.tool,
        args: { [kind.input]: before },
      });
      if (done.text) said.push(done.text);
    }
    if (signal?.aborted) return { text: null, outcome: "refused" };
    store.remove("modeOn", on.id);
    if (skipped)
      said.push(
        tr("{count} setting changed since stayed as you left it.", {
          count: skipped,
        }),
      );
    return {
      text: [tr("{mode} mode is off.", { mode: title }), ...said].join(" "),
      outcome: "done",
    };
  }

  // At start: a mode still on (SkyFall stopped mid-mode) is offered for
  // leaving; the answer is the person's own, in the approval window.
  async function offerLeave({ signal } = {}) {
    const on = active();
    if (!on) return null;
    const yes =
      (await confirm({
        title: tr("{mode} mode was on when SkyFall stopped. Leave it now?", {
          mode: tr(builtIn[on].title),
        }),
        details: tr("“Leave mode” puts back what SkyFall changed."),
        yes: tr("Leave mode"),
        no: tr("Keep it on"),
      })) === true;
    return yes ? leave({ origin: "owner", signal }) : null;
  }

  return Object.freeze({
    active,
    holds,
    closes,
    mayClose,
    setCloses,
    enter,
    leave,
    offerLeave,
  });
}

module.exports = {
  builtIn,
  createModes,
  decode,
  encode,
  kinds,
  modeCommand,
  names,
  valid,
};
