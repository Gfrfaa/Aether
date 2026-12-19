const { parse, normalise } = require("./hotkey");

// The emergency stop works from any app, at any time, not only while a task
// runs. Windows keeps Ctrl+Shift+Esc (Task Manager), Ctrl+Alt+Del and the
// Win-key shortcuts for itself; Ctrl+Alt+Shift with a letter is not a
// system shortcut. An app can still own it, so registration is checked and
// the next choice is tried.
const defaults = [
  "Control+Alt+Shift+S",
  "Control+Alt+Shift+X",
  "Control+Alt+F12",
];

class EmergencyStop {
  constructor(globalShortcut, onStop, { platform = process.platform } = {}) {
    Object.assign(this, { globalShortcut, onStop, platform });
    this.current = null;
  }
  // Use the saved shortcut if it's valid and free, else the first default
  // that registers. Never a shortcut in `taken`: the keys that open the bar,
  // or a list of keys the bar may still take. Keys are compared whatever the
  // order of their modifiers.
  //
  // The new keys are registered before the old ones are released, and keys
  // it already holds are kept, so a restart never leaves a moment without a
  // stop. Only when no key can be registered does it hold none.
  start(saved, taken = null) {
    const wanted = parse(saved, this.platform) ? [saved] : [];
    this.chosen = wanted[0] || defaults[0];
    const skip = new Set(
      (Array.isArray(taken) ? taken : [taken]).map(normalise).filter(Boolean),
    );
    const held = normalise(this.current);
    const seen = new Set();
    for (const value of [...wanted, ...defaults]) {
      const key = normalise(value);
      if (seen.has(key)) continue;
      seen.add(key);
      if (skip.has(key)) continue;
      if (key === held) return this.use(this.current, wanted, saved);
      let ok = false;
      try {
        ok = this.globalShortcut.register(value, () => this.onStop());
      } catch {
        ok = false;
      }
      if (ok) {
        this.close();
        return this.use(value, wanted, saved);
      }
    }
    this.close();
    this.lost = true;
    return null;
  }
  use(value, wanted, saved) {
    this.current = value;
    this.lost = !!wanted.length && normalise(value) !== normalise(saved);
    return value;
  }
  // What stops SkyFall now, beside what the person chose (or the default).
  status() {
    const chosen = this.chosen || defaults[0];
    if (this.chosen === undefined)
      return { shortcut: null, chosen, state: "off" };
    if (!this.current) return { shortcut: null, chosen, state: "none" };
    const state =
      normalise(this.current) === normalise(chosen) ? "saved" : "moved";
    return { shortcut: this.current, chosen, state };
  }
  close() {
    if (this.current) this.globalShortcut.unregister(this.current);
    this.current = null;
  }
}

// What the bar says when the stop keys aren't the ones chosen. Nothing when
// they are. `keys` spells a shortcut the way the keyboard prints it.
function warning(status, tr, keys) {
  const right = { label: tr("OK"), act: "dismiss" };
  if (status.state === "none")
    return {
      title: tr("No stop shortcut"),
      text: tr(
        "Every stop shortcut SkyFall tried is in use. Esc and the Stop button still work.",
      ),
      right,
    };
  if (status.state === "moved")
    return {
      title: tr("Stop shortcut changed"),
      text: tr(
        "{wanted} is in use, so {keys} stops SkyFall from any app now. Esc and the Stop button still work.",
        { wanted: keys(status.chosen), keys: keys(status.shortcut) },
      ),
      right,
    };
  return null;
}

module.exports = { EmergencyStop, defaults, warning };
