const { parse } = require("./hotkey");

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
  // that registers. Never the shortcut that opens the bar.
  start(saved, taken = null) {
    this.close();
    const wanted = parse(saved, this.platform) ? [saved] : [];
    this.chosen = wanted[0] || defaults[0];
    for (const value of [...new Set([...wanted, ...defaults])]) {
      if (value === taken) continue;
      let ok = false;
      try {
        ok = this.globalShortcut.register(value, () => this.onStop());
      } catch {
        ok = false;
      }
      if (ok) {
        this.current = value;
        this.lost = !!wanted.length && value !== saved;
        return value;
      }
    }
    this.lost = true;
    return null;
  }
  // What stops SkyFall now, beside what the person chose (or the default).
  status() {
    const chosen = this.chosen || defaults[0];
    if (this.chosen === undefined)
      return { shortcut: null, chosen, state: "off" };
    if (!this.current) return { shortcut: null, chosen, state: "none" };
    const state = this.current === chosen ? "saved" : "moved";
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
