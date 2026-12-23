// Tier 1 device changes (DM2, PRODUCT.md DEVICE-8 to DEVICE-15): who may
// start a change without a question (QUESTIONS.md Q8), and running one
// checked registry call through the change helper
// (app/controls/device-change.js) or the fixed Settings page table. The words
// that ask for a change are in ./words.js. No process, file or network of its
// own: main hands it the helper, the function that opens a Settings page,
// the journal (./journal.js) and the keep-or-revert question.

const { registry: builtinRegistry } = require("../tools/registry");
const { fits: valueFits } = require("../controls/device-change");
const { deviceChange } = require("./words");

const pages = require("./pages");
const settingsUri = (page) =>
  Object.hasOwn(pages, page) ? "ms-settings:" + page : null;

// How long the display waits for "Keep" before it is put back (DEVICE-15).
const keepSeconds = 15;

const fieldOf = (field) => (reading) => reading?.[field] ?? null;
const sizeOf = (reading) =>
  reading && reading.width !== null && reading.height !== null
    ? { width: reading.width, height: reading.height }
    : null;

// Each Tier 1 tool: the helper kind it changes, the input that carries the
// value, the read kind and field that report it now, the Settings page that
// opens when Windows gives no supported way, whether the new value waits for
// "Keep" (a display), and whether it is kept for after a restart only once
// kept. Undo is the same tool with the value Windows reported before.
const tools = Object.freeze({
  "sound.set_volume": {
    kind: "volume",
    input: "level",
    read: "sound",
    now: fieldOf("volume"),
  },
  "sound.set_mute": {
    kind: "mute",
    input: "on",
    read: "sound",
    now: fieldOf("muted"),
  },
  "sound.set_mic_mute": {
    kind: "micmute",
    input: "on",
    read: "sound",
    now: fieldOf("micMuted"),
  },
  "display.set_brightness": {
    kind: "brightness",
    input: "level",
    read: "screen",
    now: fieldOf("level"),
  },
  // DM2b.
  "network.set_wifi": {
    kind: "wifi",
    input: "on",
    read: "radios",
    now: fieldOf("wifi"),
    fallback: "network-wifi",
    what: "Wi-Fi",
    exact: true,
  },
  "bluetooth.set_radio": {
    kind: "bluetooth",
    input: "on",
    read: "radios",
    now: fieldOf("bluetooth"),
    fallback: "bluetooth",
    what: "Bluetooth",
    exact: true,
  },
  "network.set_hotspot": {
    kind: "hotspot",
    input: "on",
    read: "tethering",
    now: fieldOf("on"),
    fallback: "network-mobilehotspot",
    what: "the mobile hotspot",
    exact: true,
  },
  "power.set_plan": {
    kind: "plan",
    input: "plan",
    read: "power",
    now: fieldOf("plan"),
    fallback: "powersleep",
    what: "the power plan",
    exact: true,
  },
  "display.set_projection": {
    kind: "projection",
    input: "mode",
    read: "display",
    now: fieldOf("projection"),
    fallback: "display",
    what: "how your screens are used",
    exact: true,
    keep: true,
  },
  "display.set_resolution": {
    kind: "resolution",
    inputs: ["width", "height"],
    read: "display",
    now: sizeOf,
    keep: true,
    persist: true,
  },
  "display.set_refresh": {
    kind: "refresh",
    input: "hz",
    read: "display",
    now: fieldOf("hz"),
    keep: true,
    persist: true,
  },
  // No value is read or kept: Windows only says whether it started to
  // connect. An AI's connect always asks (Q8).
  "network.connect_wifi": { kind: "wificonnect", input: "name", ask: true },
  "session.lock": { kind: "lock" },
  "changes.undo": { undo: true },
  "settings.open": { page: true },
});
const valueOf = (tool, args) =>
  tool.kind === "lock"
    ? true
    : tool.inputs
      ? { width: args.width, height: args.height }
      : args[tool.input];
const same = (a, b) =>
  a !== null &&
  b !== null &&
  (typeof a === "object"
    ? a.width === b.width && a.height === b.height
    : a === b);
// The helper's own value checks, on top of the registry's: a network name
// with a control or formatting character never fits.
const fitting = (tool, args) =>
  !tool.kind ||
  tool.kind === "lock" ||
  valueFits(tool.kind, valueOf(tool, args));

// Q8 (b): no question when the person's own words map to the tool here, or
// when an AI proposes it in a task that has read no outside text. Otherwise
// one question. A task whose reading isn't known counts as having read some.
// An AI's network connect always asks: the name is its own text. So do words
// that were heard, for a video can say them too (VOICE-18), except for what one
// more word puts back at once.
const easy = new Set([
  "sound.set_volume",
  "sound.set_mute",
  "sound.set_mic_mute",
  "display.set_brightness",
  "settings.open",
]);
function needsQuestion({ source, tainted, tool, heard } = {}) {
  if (source === "owner") return heard === true && !easy.has(tool);
  if (typeof tool === "string" && Object.hasOwn(tools, tool) && tools[tool].ask)
    return true;
  return tainted !== false;
}

const planNames = {
  balanced: "Balanced",
  performance: "High performance",
  saver: "Power saver",
};
// Windows + P's own names.
const projectionNames = {
  internal: "PC screen only",
  clone: "Duplicate",
  extend: "Extend",
  external: "Second screen only",
};
const sizeWords = (value) => value.width + " × " + value.height;

// Why Aether changes nothing while it runs as administrator (DEVICE-14), and the
// way out. With User Account Control off there is no normal start.
const asAdministrator = (uacOff, tr) =>
  uacOff
    ? tr(
        "Windows User Account Control is off, so every app runs as administrator and Aether changes nothing on this computer. Search Start for “UAC”, move the slider up, restart the computer and ask again.",
      )
    : tr(
        "Aether is running as administrator, so it changes nothing on this computer. Start it normally and ask again.",
      );

// What a change said, in plain words (DEVICE-10).
function said(name, args, result, tr) {
  const { state, before, after } = result;
  if (state === "elevated" || state === "uacoff")
    return asAdministrator(state === "uacoff", tr);
  if (name === "session.lock")
    return state === "done"
      ? tr("Your computer is locked.")
      : tr("Windows didn’t lock the computer.");
  if (name === "network.connect_wifi")
    return state === "done"
      ? tr("Windows is connecting to that saved network.")
      : state === "missing"
        ? tr(
            "Windows has no saved network with exactly that name. Settings › Network & internet › Wi-Fi lists them.",
          )
        : tr("Windows didn’t make that change. Aether didn’t try again.");
  if (state === "unlisted")
    return tr("Windows doesn’t offer that display setting for this screen.");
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
        "Windows doesn’t let Aether change this screen’s brightness. Use the screen’s own buttons or Settings › System › Display.",
      ),
      "display.set_resolution": tr(
        "Windows doesn’t report this screen’s display settings.",
      ),
      "display.set_refresh": tr(
        "Windows doesn’t report this screen’s display settings.",
      ),
    }[name];
  if (state === "failed" || state === "unsupported")
    return tr("Windows didn’t make that change. Aether didn’t try again.");
  const was = state === "same";
  if (name === "sound.set_volume")
    return was
      ? tr("The volume is already {after}%.", { after })
      : tr("The volume is now {after}%. It was {before}%.", { after, before });
  if (name === "display.set_brightness")
    return was
      ? tr("The screen brightness is already {after}%.", { after })
      : tr("The screen brightness is now {after}%. It was {before}%.", {
          after,
          before,
        });
  if (name === "sound.set_mute")
    return after
      ? was
        ? tr("The sound is already muted.")
        : tr("The sound is muted.")
      : was
        ? tr("The sound is already on.")
        : tr("The sound is on again.");
  if (name === "sound.set_mic_mute")
    return after
      ? was
        ? tr("Your microphone is already muted.")
        : tr("Your microphone is muted.")
      : was
        ? tr("Your microphone is already on.")
        : tr("Your microphone is on again.");
  if (name === "network.set_wifi")
    return after
      ? was
        ? tr("Wi-Fi is already on.")
        : tr("Wi-Fi is on.")
      : was
        ? tr("Wi-Fi is already off.")
        : tr("Wi-Fi is off.");
  if (name === "bluetooth.set_radio")
    return after
      ? was
        ? tr("Bluetooth is already on.")
        : tr("Bluetooth is on.")
      : was
        ? tr("Bluetooth is already off.")
        : tr("Bluetooth is off.");
  if (name === "network.set_hotspot")
    return after
      ? was
        ? tr("Your mobile hotspot is already on.")
        : tr("Your mobile hotspot is on.")
      : was
        ? tr("Your mobile hotspot is already off.")
        : tr("Your mobile hotspot is off.");
  if (name === "power.set_plan")
    return was
      ? tr("The power plan is already {after}.", {
          after: tr(planNames[after]),
        })
      : tr("The power plan is now {after}. It was {before}.", {
          after: tr(planNames[after]),
          before: tr(planNames[before]),
        });
  if (name === "display.set_projection")
    return was
      ? tr("Your screens already use {after}.", {
          after: tr(projectionNames[after]),
        })
      : tr("Your screens now use {after}. It was {before}.", {
          after: tr(projectionNames[after]),
          before: tr(projectionNames[before]),
        });
  if (name === "display.set_resolution")
    return was
      ? tr("The display is already {after}.", { after: sizeWords(after) })
      : tr("The display is now {after}. It was {before}.", {
          after: sizeWords(after),
          before: sizeWords(before),
        });
  return was
    ? tr("The refresh rate is already {after} Hz.", { after })
    : tr("The refresh rate is now {after} Hz. It was {before} Hz.", {
        after,
        before,
      });
}
// A value in words, for the keep-or-revert question and its answer.
function valueWords(name, value, tr) {
  if (name === "display.set_resolution") return sizeWords(value);
  if (name === "display.set_refresh") return tr("{hz} Hz", { hz: value });
  return tr(projectionNames[value]);
}

const identity = (text, values = {}) =>
  text.replace(/\{([a-z]+)\}/g, (token, key) =>
    Object.hasOwn(values, key) ? String(values[key]) : token,
  );
// Waits for the answer, or for the stop, whichever comes first. Only true
// keeps; anything else, a failure or a stop puts the display back.
function answer(confirm, question, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(false);
    const stop = () => resolve(false);
    signal?.addEventListener("abort", stop, { once: true });
    Promise.resolve()
      .then(() => confirm(question, { signal }))
      .then(
        (value) => resolve(value === true),
        () => resolve(false),
      )
      .finally(() => signal?.removeEventListener("abort", stop));
  });
}
// The journal as main hands it over (./journal.js), or a plain function for
// a record of outcomes only (older callers and tests).
function journalOf(journal) {
  if (typeof journal === "function")
    return {
      intend: (entry) => entry,
      finish: (entry, { outcome, undoable = false }) =>
        journal({ tool: entry.tool, tier: entry.tier, outcome, undoable }),
    };
  return journal;
}

// `helper` is createChanger() (read, change, close). `openSettings(uri)`
// opens one ms-settings: page. `journal` is createJournal() (./journal.js):
// a change is written ahead as intended, and one that can't be written
// changes nothing. `confirm(question)` shows the keep-or-revert question
// ({ title, details, seconds, yes, no }) and resolves true only when the
// person chose Keep; without it a display change is always put back. The
// before and after values live in memory only, for one undo.
// `registry` is the app's own; a test may hand in another to prove that a
// tool it doesn't call tier 1 never runs.
function createChanges({
  helper,
  openSettings,
  journal = () => {},
  confirm = async () => false,
  tr = identity,
  registry = builtinRegistry,
}) {
  const notes = journalOf(journal);
  // The last change that can be undone: { tool, kind, before, after }.
  let last = null;

  async function open(page) {
    try {
      await openSettings(settingsUri(page));
      return true;
    } catch {
      return false;
    }
  }
  async function change(name, args, signal, { keeping = true } = {}) {
    const tool = tools[name];
    if (tool.page) {
      const uri = settingsUri(args.page);
      if (!uri)
        return {
          text: tr("Aether can’t open that page."),
          outcome: "refused",
        };
      if (!(await open(args.page)))
        return {
          text: tr("Windows didn’t open Settings. Aether didn’t try again."),
          outcome: "failed",
        };
      return {
        text: tr("Settings is open at {place}.", {
          place: tr(pages[args.page]),
        }),
        outcome: "done",
      };
    }
    const value = valueOf(tool, args);
    // Checked once more just before the change leaves (AGENTS.md).
    if (signal?.aborted) return { text: null, outcome: "refused" };
    const result = await helper.change(tool.kind, value, { signal });
    if (signal?.aborted && !result) return { text: null, outcome: "refused" };
    if (!result)
      return {
        text: tr("Windows didn’t make that change. Aether didn’t try again."),
        outcome: "failed",
      };
    // No supported way here: its Settings page instead (Q7), tried once.
    if (result.state === "unsupported" && tool.fallback) {
      if (!(await open(tool.fallback)))
        return {
          text: tr("Windows didn’t open Settings. Aether didn’t try again."),
          outcome: "failed",
        };
      return {
        text:
          tr("Windows doesn’t let Aether switch {what} here.", {
            what: tr(tool.what),
          }) +
          " " +
          tr("Settings is open at {place}.", {
            place: tr(pages[tool.fallback]),
          }) +
          " " +
          tr("Change it there."),
        outcome: "done",
        noted: "skipped",
      };
    }
    // A switch or choice Windows reports as other than asked wasn't made.
    if (result.state === "done" && tool.exact && result.after !== value)
      return {
        text: tr("Windows didn’t make that change. Aether didn’t try again."),
        outcome: "failed",
      };
    const text = said(name, args, result, tr);
    if (result.state === "done" && tool.keep && keeping)
      return keepOrRevert(name, result, text, signal);
    if (result.state === "done" && tool.now)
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
        : ["elevated", "uacoff"].includes(result.state)
          ? "refused"
          : "failed";
    return { text, outcome };
  }

  // A new display setting stays only when the person keeps it within 15
  // seconds; otherwise, on a stop and when the question can't be asked, it
  // is put back (DEVICE-15). The put back runs even after a stop: it
  // restores what Windows reported before.
  async function keepOrRevert(name, result, text, signal) {
    const tool = tools[name];
    const kept = await answer(
      confirm,
      {
        title: tr("Keep this display setting?"),
        details: tr(
          "{after} now. Aether puts back {before} in {seconds} seconds unless you keep it.",
          {
            after: valueWords(name, result.after, tr),
            before: valueWords(name, result.before, tr),
            seconds: keepSeconds,
          },
        ),
        seconds: keepSeconds,
        yes: tr("Keep"),
        no: tr("Put back"),
      },
      signal,
    );
    if (kept) {
      const undo = {
        tool: name,
        kind: tool.kind,
        before: result.before,
        after: result.after,
      };
      if (!tool.persist) return { text, outcome: "done", undo };
      const saved = await helper.change("keepdisplay", true);
      return {
        text:
          saved?.state === "done"
            ? text
            : text + " " + tr("Windows didn’t keep it for after a restart."),
        outcome: "done",
        undo,
      };
    }
    const back = await helper.change(tool.kind, result.before);
    if (back && ["done", "same"].includes(back.state))
      return {
        text:
          tr("Put back.") +
          " " +
          tr("The display is {before} again.", {
            before: valueWords(name, result.before, tr),
          }),
        outcome: "undone",
      };
    const opened = await open("display");
    return {
      text:
        tr("Windows didn’t put the display back.") +
        " " +
        (opened
          ? tr("Settings is open at {place}.", { place: tr(pages.display) })
          : tr("Use Settings › System › Display.")),
      outcome: "failed",
    };
  }

  // One change, written ahead in the journal and then its outcome. A
  // journal that can't take the first entry changes nothing.
  async function noted(name, run) {
    let intent;
    try {
      intent = notes.intend({ tool: name, tier: 1 });
    } catch {
      return {
        text: tr(
          "Aether couldn’t note this change in its journal, so it changed nothing.",
        ),
        outcome: "failed",
      };
    }
    const done = await run();
    try {
      notes.finish(intent, {
        outcome: done.noted ?? (done.text === null ? "refused" : done.outcome),
        undoable: !!done.undo,
      });
    } catch {}
    return done;
  }

  return {
    // One call. `source` is "owner" for the person's own words, "model" for
    // an AI's step; `tainted` says whether the task has read outside text and
    // `heard` that the person's words came through the microphone;
    // `approved` is true only after the approval window said yes. Returns
    // { text, outcome } or { ask } when it needs the approval window first.
    async run(call, { source, tainted, heard, approved = false, signal } = {}) {
      if (!call || typeof call !== "object")
        return {
          text: tr("That is not a change Aether can make."),
          outcome: "refused",
        };
      const checked = registry.check(call.tool, call.args ?? {});
      if (
        !checked.ok ||
        checked.tier !== "1" ||
        !Object.hasOwn(tools, checked.name) ||
        !fitting(tools[checked.name], checked.args)
      )
        return {
          text: tr("That is not a change Aether can make."),
          outcome: "refused",
        };
      if (
        needsQuestion({ source, tainted, heard, tool: checked.name }) &&
        approved !== true
      )
        return {
          ask: preview(checked.name, checked.args, tr),
          outcome: "asked",
        };
      if (tools[checked.name].undo) return this.undo({ signal });
      const done = await noted(checked.name, () =>
        change(checked.name, checked.args, signal),
      );
      if (done.text === null) return done;
      if (done.undo) last = done.undo;
      // An unsupported setting says so first (Q7).
      if (call.unsupported && done.outcome === "done")
        done.text =
          tr("{what} has no supported way for Aether to change it.", {
            what: tr(call.unsupported),
          }) +
          " " +
          done.text +
          " " +
          tr("Change it there.");
      return { text: done.text, outcome: done.outcome };
    },
    // Puts back the last change, only while Windows still reports the value
    // Aether set. If anyone changed it since, it stays (08-plan S5).
    async undo({ signal } = {}) {
      const entry = last;
      if (!entry)
        return {
          text: tr("There’s no change of Aether’s to undo."),
          outcome: "refused",
        };
      const tool = tools[entry.tool];
      const now = tool.now(await helper.read(tool.read, { signal }));
      if (signal?.aborted) return { text: null, outcome: "refused" };
      if (now === null)
        return {
          text: tr(
            "Aether couldn’t read that from Windows. Try again in a moment.",
          ),
          outcome: "failed",
        };
      if (!same(now, entry.after)) {
        last = null;
        return {
          text: tr("That was changed again since, so Aether left it as it is."),
          outcome: "refused",
        };
      }
      // Undo is the same registry call at the same tier, with the value
      // Windows reported before.
      const args = tool.inputs
        ? { width: entry.before.width, height: entry.before.height }
        : { [tool.input]: entry.before };
      const checked = registry.check(entry.tool, args);
      if (!checked.ok)
        return {
          text: tr("That is not a change Aether can make."),
          outcome: "refused",
        };
      // Putting back a display setting needs no keep-or-revert: it is the
      // one Windows had before.
      const done = await noted(entry.tool, async () => {
        const result = await change(checked.name, checked.args, signal, {
          keeping: false,
        });
        if (result.outcome === "done" && result.undo && tool.persist)
          await helper.change("keepdisplay", true);
        return result.outcome === "done"
          ? { ...result, outcome: "undone", undo: undefined }
          : result;
      });
      if (done.text === null) return done;
      const undone = done.outcome === "undone";
      if (undone) last = null;
      return {
        text: undone ? tr("Put back.") + " " + done.text : done.text,
        outcome: done.outcome,
      };
    },
    // Which tool the last change used, while it can still be undone; never
    // its values (the Device sheet's Undo button, DM4).
    lastTool: () => (last ? last.tool : null),
    // What Windows reports now for one Tier 1 tool's setting, or null: the
    // before and leave checks of a mode (DM7, ./modes.js). Reads only.
    async current(name, { signal } = {}) {
      const tool = Object.hasOwn(tools, name) ? tools[name] : null;
      if (!tool?.now) return null;
      try {
        return tool.now(await helper.read(tool.read, { signal }));
      } catch {
        return null;
      }
    },
    // Forgets the last change (emergency stop, quit) and ends the helper.
    close() {
      last = null;
      helper.close();
    },
  };
}

// The question shown before an AI's change in a task that read outside text:
// what will change, in plain words (Q8). A network's name is shown as data.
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
  if (name === "network.set_wifi")
    return args.on ? tr("Turn on Wi-Fi?") : tr("Turn off Wi-Fi?");
  if (name === "bluetooth.set_radio")
    return args.on ? tr("Turn on Bluetooth?") : tr("Turn off Bluetooth?");
  if (name === "network.set_hotspot")
    return args.on
      ? tr("Turn on your mobile hotspot?")
      : tr("Turn off your mobile hotspot?");
  if (name === "power.set_plan")
    return tr("Switch to the {plan} power plan?", {
      plan: tr(planNames[args.plan]),
    });
  if (name === "display.set_projection")
    return tr("Set your screens to {mode}?", {
      mode: tr(projectionNames[args.mode]),
    });
  if (name === "display.set_resolution")
    return tr("Set the display to {size}?", { size: sizeWords(args) });
  if (name === "display.set_refresh")
    return tr("Set the refresh rate to {hz} Hz?", { hz: args.hz });
  if (name === "network.connect_wifi")
    return tr("Connect to the saved Wi-Fi network “{name}”?", {
      name: args.name,
    });
  if (name === "session.lock") return tr("Lock your computer?");
  if (name === "changes.undo") return tr("Undo Aether’s last change?");
  return tr("Open {place}?", { place: tr(pages[args.page]) });
}

module.exports = {
  asAdministrator,
  createChanges,
  deviceChange,
  fitting,
  keepSeconds,
  needsQuestion,
  preview,
  pages,
  settingsUri,
  tools,
};
