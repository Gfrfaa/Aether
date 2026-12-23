// The input lease (Phase 7B): who holds the mouse and keyboard. One holder at
// a time, and nothing sends input without the token it was granted. The
// desktop driver goes in once; what comes out is `view`, which passes through
// only the reads listed below and throws on every input method, and a driver
// bound to one token for each holder. A driver member on neither list is not
// there at all, so a new driver method is unreachable until it is classified
// (test/lease-driver.test.js). Pure: it keeps no file and starts nothing, so a restart
// begins with no holder.
const { setTimeout: wait } = require("node:timers/promises");

// Everything that reaches another app: pointer, keys, wheel, paste, a window
// brought to the front or resized, and the pointer held in place.
const inputMethods = Object.freeze([
  "move",
  "click",
  "scroll",
  "key",
  "type",
  "press",
  "paste",
  "focus",
  "bringForward",
  "showWindow",
  "pin",
]);

// What the view passes through: questions about the desktop and the person,
// which send nothing. `activates`, `watchFullScreen` and `watchPower` change only
// Aether's own bar window (app/orb.js), never another app's.
const readMethods = Object.freeze([
  "activates",
  "active",
  "appOf",
  "bareDesktop",
  "behindOwn",
  "clicks",
  "desktop",
  "enterHeld",
  "escapeHeld",
  "exists",
  "foregroundBounds",
  "fullScreen",
  "fullScreenApp",
  "heldKeys",
  "jumps",
  "leftOut",
  "passing",
  "powerStatus",
  "pressing",
  "primaryScreen",
  "screenBusy",
  "strip",
  "strokes",
  "typing",
  "waitForApprovalRelease",
  "waitForEnterRelease",
  "watchFullScreen",
  "watchPower",
  "windowAt",
  "windowsOf",
  "windowBounds",
]);
// The Linux drivers' session helpers (GNOME's portal, Hyprland, app
// launching). Some of them act on the desktop without the lease; Aether is
// built for Windows 11 only (D11), so they pass through for the Linux build
// and smoke test and are not part of LEASE-1.
const linuxMethods = Object.freeze([
  "close",
  "cursor",
  "gnome",
  "hypr",
  "keyboardTarget",
  "launch",
  "monitor",
  "open",
  "portal",
  "ready",
  "release",
  "reviewed",
  "screenshot",
  "typable",
  "wayland",
]);

const messages = {
  held: "Paused · Another action is pending.",
  waiting: "Waiting for you · This needs the mouse and keyboard.",
  busy: "Paused · You were using the computer, so Aether did nothing. Ask again.",
  // A holder that ended: the stop, takeover or error that ended it says why.
  ended: "Cancelled",
  stopped: "Cancelled",
  "no-lease": "Cancelled",
};
const refusal = (code) => Object.assign(Error(messages[code]), { code });

// `activity()` names what the person is doing ("typing", a held key's name,
// "pressing", "moving", "fullScreen") or returns null. A holder that asks with `wait`
// is granted only after `quiet` ms without any, and gives up after
// `patience` ms.
function createLease({
  driver,
  activity = () => null,
  delay = wait,
  now = () => performance.now(),
  quiet = 400,
  patience = 30_000,
  poll = 50,
} = {}) {
  let holder = null;
  // The one request that waits for the person, if any.
  let waiter = null;
  // Keys pressed down through a lease and not yet up, oldest first.
  const down = new Map();
  // Whether a holder pinned the pointer and hasn't unpinned it. Unpinning is
  // ClipCursor(NULL) on Windows, which frees any clip, a game's included, so
  // only a pin of Aether's own is ever removed (and everything on the
  // emergency stop).
  let pinned = false;

  // Every key Aether holds goes up, then the driver lets go of its own, then
  // the pointer is free again. One failure doesn't stop the rest.
  function releaseHeld(force = false) {
    for (const code of [...down.keys()].reverse()) {
      try {
        driver.key(code, false, 0);
      } catch {
        // The driver's own release below tries again.
      }
    }
    down.clear();
    const steps = pinned || force ? ["releaseHeld", "unpin"] : ["releaseHeld"];
    pinned = false;
    for (const step of steps)
      try {
        driver[step]?.();
      } catch {
        // Nothing more can be done for this one.
      }
  }

  // Only what the driver has: `driver.focus?.()` still means the same.
  const methods = inputMethods.filter(
    (name) => typeof driver[name] === "function",
  );
  const view = {};
  for (const name of [...readMethods, ...linuxMethods]) {
    if (!(name in driver)) continue;
    if (typeof driver[name] === "function")
      view[name] = (...args) => driver[name](...args);
    else
      Object.defineProperty(view, name, {
        enumerable: true,
        get: () => driver[name],
      });
  }
  for (const name of methods)
    view[name] = () => {
      throw refusal("no-lease");
    };
  // Freeing the pointer is the lease's own job (see releaseHeld).
  view.unpin = () => {};

  const live = (token) => !!holder && holder.token === token;
  function bind(token) {
    const input = Object.create(view);
    const assert = () => {
      if (!live(token)) throw refusal("ended");
    };
    for (const name of methods)
      input[name] = (...args) => {
        assert();
        if (name === "key") {
          if (args[1]) down.set(args[0], true);
          else down.delete(args[0]);
        }
        if (name === "pin") pinned = true;
        return driver[name](...args);
      };
    // Only the live holder frees the pointer: an ended holder unwinding after
    // Stop can't remove the next holder's pin.
    if (typeof driver.unpin === "function")
      input.unpin = () => {
        if (!live(token) || !pinned) return;
        pinned = false;
        return driver.unpin();
      };
    Object.assign(input, {
      live: () => live(token),
      assert,
      // Work that sends input another way, such as a native button press.
      run(fn) {
        assert();
        return fn();
      },
      release: (why) => end(token, why),
    });
    return input;
  }
  function grant(purpose) {
    const token = Symbol(purpose);
    holder = { token, purpose: String(purpose ?? "") };
    return bind(token);
  }
  function refuseFirst(lane) {
    if (lane !== "input") throw refusal("waiting");
    if (holder || waiter) throw refusal("held");
  }
  function tryAcquire({ purpose, lane = "input" } = {}) {
    refuseFirst(lane);
    return grant(purpose);
  }
  // Until `look` has named nothing the person does for `quiet` ms in a row. One
  // quiet look is not a quiet time: between two keys no key is down, and the
  // first look can't tell a moving pointer. `stopped` is asked after each pause.
  async function untilQuiet(
    look,
    { stopped, onWait = () => {}, patience = Infinity, pause = delay },
  ) {
    const started = now();
    let reason = look(),
      quietSince = reason ? null : started,
      said = null;
    for (;;) {
      if (reason) {
        quietSince = null;
        if (reason !== said) onWait((said = reason));
      } else {
        quietSince ??= now();
        if (now() - quietSince >= quiet) return;
      }
      if (now() - started >= patience) throw refusal("busy");
      await pause(poll);
      if (stopped()) throw refusal("stopped");
      reason = look();
    }
  }
  async function acquire({
    purpose,
    lane = "input",
    wait: waits = false,
    signal,
    onWait = () => {},
  } = {}) {
    refuseFirst(lane);
    if (signal?.aborted) throw refusal("stopped");
    if (!waits) return grant(purpose);
    const me = (waiter = { stopped: false });
    try {
      const look = () => {
        try {
          return activity();
        } catch {
          throw refusal("busy");
        }
      };
      await untilQuiet(look, {
        stopped: () => me.stopped || signal?.aborted,
        onWait,
        patience,
      });
      if (me.stopped || signal?.aborted) throw refusal("stopped");
      waiter = null;
      return grant(purpose);
    } finally {
      if (waiter === me) waiter = null;
    }
  }
  // The holder's own end: finished, failed, taken over. An old token ends
  // nothing.
  function end(token, _why) {
    if (!live(token)) return false;
    holder = null;
    releaseHeld();
    return true;
  }
  // Stop, the emergency stop, a new request, quit or a crash: whoever holds
  // or waits is ended, and held keys are let go even when nobody held it.
  function revoke(why) {
    const had = !!holder;
    holder = null;
    if (waiter) waiter.stopped = true;
    waiter = null;
    // The emergency stop frees the pointer whatever pinned it, as before.
    releaseHeld(why === "emergency");
    return had;
  }
  return {
    view,
    acquire,
    tryAcquire,
    // For a holder that waits for the person in the middle of its work (D32).
    untilQuiet,
    revoke,
    state: () => ({
      held: !!holder,
      purpose: holder?.purpose ?? null,
      waiting: !!waiter,
    }),
  };
}

module.exports = {
  createLease,
  inputMethods,
  readMethods,
  linuxMethods,
  messages,
};
