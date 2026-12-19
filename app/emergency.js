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
  close() {
    if (this.current) this.globalShortcut.unregister(this.current);
    this.current = null;
  }
}

module.exports = { EmergencyStop, defaults };
