// How much Aether may do right now, and what it must end when it quits.
// Pure policy plus bookkeeping: it reads facts the main process already has
// and never starts, stops or shows anything by itself.
//
// Modes:
//   idle        nothing is running: no timers beyond what the OS requires and
//               no animation.
//   active      a task is running, or the person is talking to the bar: what
//               the current task needs.
//   background  voice is on but the bar is hidden: never takes focus, moves
//               the pointer or shows a window over a full-screen app.
//   gaming      the low-resource setting is on, or a full-screen exclusive
//               app is in front (detected on Windows only): no proactive
//               checks, no warm helpers, no animation, the bar stays hidden
//               until called and voice stays off unless push-to-talk is used.
//
// A task the person asked for still runs in gaming conditions: the mode is
// then active, so it can take focus and move the pointer, but the gaming
// limits on animation, warm helpers, proactive checks and voice still apply.

const modes = Object.freeze(["idle", "active", "background", "gaming"]);
const permissions = Object.freeze([
  "animations",
  "warmHelpers",
  "proactiveChecks",
  "takeFocus",
  "movePointer",
  "showOverFullScreen",
  "showBarUnprompted",
  "voiceWithoutPushToTalk",
]);

// What each mode allows before the gaming limits are applied.
const base = Object.freeze({
  idle: Object.freeze({
    animations: false,
    warmHelpers: true,
    proactiveChecks: true,
    takeFocus: false,
    movePointer: false,
    showOverFullScreen: false,
    showBarUnprompted: true,
    voiceWithoutPushToTalk: true,
  }),
  active: Object.freeze({
    animations: true,
    warmHelpers: true,
    proactiveChecks: true,
    takeFocus: true,
    movePointer: true,
    showOverFullScreen: true,
    showBarUnprompted: true,
    voiceWithoutPushToTalk: true,
  }),
  background: Object.freeze({
    animations: false,
    warmHelpers: true,
    proactiveChecks: true,
    takeFocus: false,
    movePointer: false,
    showOverFullScreen: false,
    showBarUnprompted: false,
    voiceWithoutPushToTalk: true,
  }),
  gaming: Object.freeze({
    animations: false,
    warmHelpers: false,
    proactiveChecks: false,
    takeFocus: false,
    movePointer: false,
    showOverFullScreen: false,
    showBarUnprompted: false,
    voiceWithoutPushToTalk: false,
  }),
});
// Turned off whenever gaming conditions hold, whatever the mode.
const gamingLimits = Object.freeze([
  "animations",
  "warmHelpers",
  "proactiveChecks",
  "voiceWithoutPushToTalk",
]);

// Facts (anything not exactly true counts as false):
//   task        a task is running
//   voice       a voice session is on
//   barVisible  the bar is on screen
//   lowResource the person turned on the low-resource setting
//   fullScreen  a full-screen exclusive app is in front (Windows detection)
function mode(facts = {}) {
  const on = (key) => facts[key] === true;
  if (on("task")) return "active";
  if (on("lowResource") || on("fullScreen")) return "gaming";
  if (on("voice")) return on("barVisible") ? "active" : "background";
  return "idle";
}

function decide(facts = {}) {
  const name = mode(facts);
  const gaming = facts.lowResource === true || facts.fullScreen === true;
  const allowed = { ...base[name] };
  if (gaming) for (const key of gamingLimits) allowed[key] = false;
  return Object.freeze({ mode: name, gaming, ...allowed });
}

// The policy as it changes. update() takes the facts that changed and returns
// the decision; onChange hears each change of mode, once.
function createPolicy({ onChange } = {}) {
  let facts = {};
  let current = decide(facts);
  return {
    get mode() {
      return current.mode;
    },
    get current() {
      return current;
    },
    allows(name) {
      return permissions.includes(name) && current[name] === true;
    },
    update(changed = {}) {
      facts = { ...facts, ...changed };
      const previous = current;
      current = decide(facts);
      if (previous.mode !== current.mode && typeof onChange === "function") {
        try {
          onChange(current, previous);
        } catch {
          // A listener can't break the policy.
        }
      }
      return current;
    },
  };
}

// The kinds of child process and worker Aether starts. Every one is owned
// here so quitting can end it.
const kinds = Object.freeze([
  "speech",
  "on-device",
  "windows-helper",
  // The Windows device facts helper (app/controls/device.js), on demand only.
  "device-helper",
  // The Windows Tier 1 change helper (app/controls/device-change.js), on
  // demand only.
  "device-changer",
  // The Windows Tier 2 helper (app/controls/device-tier2.js), on demand only.
  "device-tier2",
  // The Windows recording helper (app/record/watch.js), for one recording
  // the person started (Phase 8A).
  "recording",
  // The MCP servers the person added (app/mcp/local.js), one per call or
  // per add, ended with it (Phase 6).
  "mcp",
  "desktop-helper",
  "claude",
  // The warm spare Claude Code process (D18): started only on a wake event,
  // ended after warmMinutes unused, on Stop, quit, Gaming mode and
  // lowResource.
  "claude-spare",
  "model-client",
  "ocr-worker",
]);

// Resources Aether owns, ended together on quit. own(kind, stop) returns a
// disposer that forgets the resource without stopping it (for one that ended
// on its own or was stopped by its owner). closeAll() calls every remaining
// stop exactly once, newest first, all of them synchronously before it
// returns, then waits for them together, up to `timeout` ms each (so one
// stop that hangs delays the report by `timeout` at most, and never delays
// the others). It never throws and reports which failed. Reports carry only
// kinds and a reason, never an error's message, which could carry anything.
//
// For quit, the synchronous part is what matters: in Electron's `will-quit`
// the process may exit before any promise settles, so each stop must start
// ending its helper (child.kill(), worker.terminate()) in the call itself,
// not after an await. Awaiting the returned promise is only for the report.
function createRegistry({ timeout = 2000 } = {}) {
  const owned = [];
  let closing = null;
  let closed = false;

  // Calls the stop now, in this tick, and returns a promise of its outcome.
  function end(entry) {
    let done;
    try {
      done = Promise.resolve(entry.stop());
    } catch {
      return Promise.resolve("failed");
    }
    // A late rejection must not become an unhandled one.
    done.catch(() => {});
    let timer;
    return Promise.race([
      done.then(
        () => "stopped",
        () => "failed",
      ),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve("timeout"), timeout);
      }),
    ]).finally(() => clearTimeout(timer));
  }

  function report(entries, outcomes) {
    const stopped = [];
    const failed = [];
    entries.forEach((entry, i) => {
      if (outcomes[i] === "stopped") stopped.push(entry.kind);
      else failed.push({ kind: entry.kind, reason: outcomes[i] });
    });
    return Object.freeze({ stopped, failed });
  }

  return {
    own(kind, stop) {
      if (typeof kind !== "string" || !kind)
        throw new TypeError("A resource needs a kind.");
      if (typeof stop !== "function")
        throw new TypeError("A resource needs a stop function.");
      const entry = { kind, stop };
      if (closed || closing) {
        // Started while quitting: end it straight away.
        end(entry);
        return () => false;
      }
      owned.push(entry);
      return () => {
        const at = owned.indexOf(entry);
        if (at < 0) return false;
        owned.splice(at, 1);
        return true;
      };
    },
    list() {
      return owned.map((entry) => entry.kind);
    },
    get closed() {
      return closed;
    },
    closeAll() {
      if (closing) return closing;
      // Taken out first, so each stop runs once however often this is called.
      const entries = owned.splice(0).reverse();
      // Every stop is called here, before the first await.
      const pending = entries.map(end);
      closing = Promise.all(pending).then((outcomes) => {
        closed = true;
        return report(entries, outcomes);
      });
      return closing;
    },
  };
}

module.exports = {
  createPolicy,
  createRegistry,
  decide,
  kinds,
  mode,
  modes,
  permissions,
};
