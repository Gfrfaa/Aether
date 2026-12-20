const { parse, normalise } = require("./hotkey");

// Push-to-talk (Phase 3C). Electron's global shortcuts say when keys go down
// and never when they come up, so a global key can't be held. One press starts
// listening, the next press sends what was said. Holding works on the pill,
// where the window sees the release (app/bar.js).

// What a press does, from the facts the main process holds. Never anything
// that answers, approves or cancels: a question that is open, or a task that
// is running, makes the press do nothing at all.
//   listening: a voice session is open. busy: SkyFall is working, which is
//   also true from the first word spoken. heard: an utterance is in progress.
function pressed({ allowed, reviewing, listening, busy, heard = false }) {
  if (!allowed || reviewing) return "ignore";
  if (!listening) return busy ? "ignore" : "start";
  if (heard) return "send";
  return busy ? "ignore" : "close";
}

// The one global key for push-to-talk. It has no default: it exists only once
// the person picks keys. It is never the key that opens SkyFall or the
// emergency stop, whatever the order of its modifiers.
class TalkKey {
  constructor(globalShortcut, onPress, { platform = process.platform } = {}) {
    Object.assign(this, { globalShortcut, onPress, platform });
    this.current = null;
    this.lost = false;
  }
  // `owners` lists [name, keys] of SkyFall's other shortcuts.
  refusal(value, owners) {
    if (!parse(value, this.platform)) return { error: "unsuitable" };
    const key = normalise(value);
    for (const [owner, keys] of owners)
      if (keys && normalise(keys) === key) return { error: "taken", owner };
    return null;
  }
  register(value) {
    try {
      return !!this.globalShortcut.register(value, () => this.onPress());
    } catch {
      return false;
    }
  }
  start(saved, owners) {
    this.clear();
    this.lost = false;
    if (typeof saved !== "string" || !saved) return null;
    if (this.refusal(saved, owners) || !this.register(saved)) {
      this.lost = true;
      return null;
    }
    this.current = saved;
    return saved;
  }
  change(value, owners) {
    const refused = this.refusal(value, owners);
    if (refused) return refused;
    if (normalise(value) === normalise(this.current)) return { value };
    // The new keys first, so the old ones keep working if these fail.
    if (!this.register(value)) return { error: "taken", owner: null };
    if (this.current) this.globalShortcut.unregister(this.current);
    this.current = value;
    this.lost = false;
    return { value };
  }
  // While someone presses new keys, the old ones must not start listening.
  pause() {
    if (this.current) this.globalShortcut.unregister(this.current);
  }
  resume() {
    if (this.current && !this.globalShortcut.isRegistered(this.current))
      this.register(this.current);
  }
  clear() {
    if (this.current) this.globalShortcut.unregister(this.current);
    this.current = null;
  }
}

module.exports = { pressed, TalkKey };
