const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { compileFunction } = require("node:vm");
const { EmergencyStop, defaults, warning } = require("../app/emergency");
const { labels } = require("../app/hotkey");
const { translate } = require("../app/i18n");
const { setOption } = require("../app/options");

function shortcuts(refused = []) {
  const registered = new Map();
  return {
    registered,
    register(value, fn) {
      if (refused.includes(value) || registered.has(value)) return false;
      registered.set(value, fn);
      return true;
    },
    unregister(value) {
      registered.delete(value);
    },
  };
}

test("the default emergency stop is Ctrl+Alt+Shift+S and calls stop", () => {
  const keys = shortcuts();
  let stops = 0;
  const stop = new EmergencyStop(keys, () => stops++);
  assert.equal(stop.start(), "Control+Alt+Shift+S");
  assert.equal(defaults[0], "Control+Alt+Shift+S");
  keys.registered.get("Control+Alt+Shift+S")();
  assert.equal(stops, 1);
  assert.equal(stop.lost, false);
});

test("a saved shortcut is used when it is valid and free", () => {
  const keys = shortcuts();
  const stop = new EmergencyStop(keys, () => {}, { platform: "win32" });
  assert.equal(stop.start("Control+Alt+Q"), "Control+Alt+Q");
  assert.deepEqual([...keys.registered.keys()], ["Control+Alt+Q"]);
});

test("when another app owns the key, the next one is used and that is reported", () => {
  const keys = shortcuts(["Control+Alt+Q", "Control+Alt+Shift+S"]);
  const stop = new EmergencyStop(keys, () => {});
  assert.equal(stop.start("Control+Alt+Q"), "Control+Alt+Shift+X");
  assert.equal(stop.lost, true);
});

test("the stop never takes the shortcut that opens the bar", () => {
  const keys = shortcuts();
  const stop = new EmergencyStop(keys, () => {});
  assert.equal(
    stop.start("Control+Alt+Shift+S", "Control+Alt+Shift+S"),
    "Control+Alt+Shift+X",
  );
});

test("an invalid saved value falls back to the defaults", () => {
  const keys = shortcuts();
  const stop = new EmergencyStop(keys, () => {}, { platform: "win32" });
  // Win-key shortcuts belong to Windows; Escape alone is not a shortcut.
  assert.equal(stop.start("Super+S"), "Control+Alt+Shift+S");
  assert.equal(stop.start("Escape"), "Control+Alt+Shift+S");
});

test("no free key is reported instead of pretending", () => {
  const keys = shortcuts(defaults);
  const stop = new EmergencyStop(keys, () => {});
  assert.equal(stop.start(), null);
  assert.equal(stop.lost, true);
  assert.equal(stop.current, null);
});

test("closing releases the key, and restarting does not register twice", () => {
  const keys = shortcuts();
  const stop = new EmergencyStop(keys, () => {});
  stop.start();
  stop.start();
  assert.equal(keys.registered.size, 1);
  stop.close();
  assert.equal(keys.registered.size, 0);
});

test("the stop shortcut setting only accepts a real shortcut", () => {
  assert.equal(
    setOption({}, "stopShortcut", "Control+Alt+Shift+S").stopShortcut,
    "Control+Alt+Shift+S",
  );
  for (const bad of ["", "S", "Shift+S", "rm -rf", 5])
    assert.throws(() => setOption({}, "stopShortcut", bad));
});

// The behaviour of stop() itself is covered by the existing tests. Here we
// check that the emergency path reaches it and the steps around it.
test("the emergency stop releases the pointer pin, stops everything and is timed", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  const body = source.slice(source.indexOf("function emergencyStop()"));
  const fn = body.slice(0, body.indexOf("\n}\n"));
  // The lease frees the pointer on the emergency stop, whatever pinned it
  // (test/lease.test.js), and that is the first thing it does.
  assert.match(
    fn,
    /^function emergencyStop\(\) \{\n(?:\s*\/\/.*\n)*\s*inputLease\.revoke\("emergency"\);/,
  );
  assert.match(fn, /\n  stop\(\);/);
  assert.match(fn, /perf\.start\("stop\.emergency"\)/);
  assert.match(
    source,
    /emergency = new EmergencyStop\(globalShortcut, emergencyStop\)/,
  );
  assert.match(source, /emergency\?\.close\(\)/);
  // stop() ends listening, sharing, the model request and any approval.
  const stop = source.slice(source.indexOf("function stop(message"));
  const stopBody = stop.slice(0, stop.indexOf("\n}\n"));
  for (const step of [
    /cancel\(\);/,
    /sharing\.end\(\);/,
    /live\?\.close\(\);/,
    /voice = busy = holding = false;/,
    /ui\("reset"\);/,
  ])
    assert.match(stopBody, step);
  const cancel = source.slice(source.indexOf("function cancel()"));
  assert.match(
    cancel.slice(0, cancel.indexOf("\n}\n")),
    /guard\.reset\(|epoch\+\+/,
  );
});

test("the stop reports whether its keys are the chosen ones, others or none", () => {
  const keys = shortcuts(["Control+Alt+Q"]);
  const stop = new EmergencyStop(keys, () => {}, { platform: "win32" });
  assert.equal(stop.status().state, "off");
  stop.start();
  assert.deepEqual(stop.status(), {
    shortcut: "Control+Alt+Shift+S",
    chosen: "Control+Alt+Shift+S",
    state: "saved",
  });
  stop.start("Control+Alt+Q");
  assert.deepEqual(stop.status(), {
    shortcut: "Control+Alt+Shift+S",
    chosen: "Control+Alt+Q",
    state: "moved",
  });
  // Another app holds the default, so the next one is used.
  const busy = shortcuts(["Control+Alt+Shift+S"]);
  const other = new EmergencyStop(busy, () => {});
  other.start();
  assert.equal(other.status().state, "moved");
  assert.equal(other.status().shortcut, "Control+Alt+Shift+X");
  const none = new EmergencyStop(shortcuts(defaults), () => {});
  none.start();
  assert.deepEqual(none.status(), {
    shortcut: null,
    chosen: "Control+Alt+Shift+S",
    state: "none",
  });
});

test("the warning names the keys that stop Aether now, or says none do", () => {
  const tr = (text, values = {}) =>
    text.replace(/\{(\w+)\}/g, (_, name) => values[name]);
  const spell = (value) => labels(value, "win32").join(" + ");
  assert.equal(
    warning({ state: "saved", shortcut: "Control+Alt+Shift+S" }, tr, spell),
    null,
  );
  assert.equal(warning({ state: "off", shortcut: null }, tr, spell), null);
  const moved = warning(
    {
      state: "moved",
      shortcut: "Control+Alt+Shift+X",
      chosen: "Control+Alt+Shift+S",
    },
    tr,
    spell,
  );
  assert.equal(moved.title, "Stop shortcut changed");
  assert.match(moved.text, /^Ctrl \+ Alt \+ Shift \+ S is in use/);
  assert.match(moved.text, /Ctrl \+ Alt \+ Shift \+ X stops Aether/);
  assert.match(moved.text, /Esc and the Stop button still work\./);
  assert.deepEqual(moved.right, { label: "OK", act: "dismiss" });
  const none = warning(
    { state: "none", shortcut: null, chosen: "Control+Alt+Shift+S" },
    tr,
    spell,
  );
  assert.equal(none.title, "No stop shortcut");
  assert.match(none.text, /Esc and the Stop button still work\./);
  // Every word is translated, and the keys survive translation.
  for (const locale of ["ko", "zh-Hans", "zh-Hant"]) {
    const local = (text, values) => translate(locale, text, values);
    for (const status of [
      {
        state: "moved",
        shortcut: "Control+Alt+Shift+X",
        chosen: "Control+Alt+Shift+S",
      },
      { state: "none", shortcut: null, chosen: "Control+Alt+Shift+S" },
    ]) {
      const english = warning(status, tr, spell);
      const notice = warning(status, local, spell);
      assert.notEqual(notice.title, english.title);
      assert.notEqual(notice.text, english.text);
      assert.notEqual(notice.right.label, "OK");
      if (status.state === "moved") {
        assert.match(notice.text, /Ctrl \+ Alt \+ Shift \+ X/);
        assert.match(notice.text, /Ctrl \+ Alt \+ Shift \+ S/);
      }
      assert.match(notice.text, /Esc/);
    }
  }
});

// Runs the real main.js functions that decide when the bar is told.
function stopNotices(emergency, { waylandOnly = false } = {}) {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  const take = (start) => {
    const from = source.indexOf(start);
    assert.notEqual(from, -1, start);
    const body = source.slice(from);
    return body.slice(0, body.indexOf("\n}\n") + 3);
  };
  const state = { busy: false, voice: false, reviewing: false, setup: null };
  const ended = [];
  let refreshed = 0;
  // What the rest of main.js knows: whether Aether works, listens, asks or
  // runs setup.
  const scope = {
    waylandOnly,
    get busy() {
      return state.busy;
    },
    get voice() {
      return state.voice;
    },
    get setup() {
      return state.setup;
    },
    reviewing: () => state.reviewing,
  };
  const code = [
    "with (scope) {",
    "let stopWarning = null, stopTold = null;",
    "const spell = (value) => labels(value).join(' + ');",
    take("function stopStatus()"),
    take("function stopSettings()"),
    take("function stopChanged()"),
    take("function tellStop()"),
    "return { stopSettings, stopChanged, tellStop };",
    "}",
  ].join("\n");
  const fns = compileFunction(code, [
    "emergency",
    "labels",
    "stopNotice",
    "tr",
    "end",
    "refreshSettings",
    "scope",
  ]);
  const api = fns.call(
    null,
    emergency,
    (value) => labels(value, "win32"),
    warning,
    (text, values = {}) =>
      text.replace(/\{(\w+)\}/g, (_, name) => values[name]),
    (kind, data) => ended.push({ kind, data }),
    () => refreshed++,
    scope,
  );
  return { ...api, ended, state, refreshed: () => refreshed };
}

test("the bar is told once per start when the stop keys moved or are missing", () => {
  const keys = shortcuts(["Control+Alt+Shift+S"]);
  const emergency = new EmergencyStop(keys, () => {}, { platform: "win32" });
  emergency.start();
  const bar = stopNotices(emergency);
  bar.stopChanged();
  assert.equal(bar.refreshed(), 1);
  assert.deepEqual(bar.stopSettings(), {
    stopShortcut: "Control+Alt+Shift+X",
    stopShortcutKeys: ["Ctrl", "Alt", "Shift", "X"],
    stopShortcutChosen: "Control+Alt+Shift+S",
    stopShortcutState: "moved",
  });
  assert.equal(bar.tellStop(), true);
  assert.equal(bar.ended.length, 1);
  assert.equal(bar.ended[0].kind, "notice");
  assert.equal(bar.ended[0].data.title, "Stop shortcut changed");
  // Opening the bar again, or the same keys again, says nothing more.
  assert.equal(bar.tellStop(), false);
  emergency.start();
  bar.stopChanged();
  assert.equal(bar.tellStop(), false);
  // Losing every key is new, so it is said.
  keys.registered.clear();
  const none = new EmergencyStop(shortcuts(defaults), () => {});
  none.start();
  const empty = stopNotices(none);
  empty.stopChanged();
  assert.equal(empty.stopSettings().stopShortcutState, "none");
  assert.equal(empty.stopSettings().stopShortcut, null);
  assert.equal(empty.tellStop(), true);
  assert.equal(empty.ended[0].data.title, "No stop shortcut");
});

test("nothing is said when the chosen stop keys work", () => {
  const emergency = new EmergencyStop(shortcuts(), () => {});
  emergency.start();
  const bar = stopNotices(emergency);
  bar.stopChanged();
  assert.equal(bar.tellStop(), false);
  assert.equal(bar.ended.length, 0);
  assert.equal(bar.stopSettings().stopShortcutState, "saved");
});

test("the warning waits while Aether works, listens, asks or runs setup", () => {
  const emergency = new EmergencyStop(shortcuts(defaults), () => {});
  emergency.start();
  const bar = stopNotices(emergency);
  bar.stopChanged();
  for (const [name, value] of [
    ["busy", true],
    ["voice", true],
    ["reviewing", true],
    ["setup", { active: true }],
  ]) {
    bar.state[name] = value;
    assert.equal(bar.tellStop(), false, name);
    bar.state[name] = name === "setup" ? null : false;
  }
  assert.equal(bar.ended.length, 0);
  assert.equal(bar.tellStop(), true);
});

test("start-up and the bar tell the person about the stop keys", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  // Settings carries the active stop keys and their state.
  const settings = source.slice(source.indexOf("function settings()"));
  assert.match(
    settings.slice(0, settings.indexOf("\n}\n")),
    /\.\.\.stopSettings\(\)/,
  );
  // Opening the bar says it before any other news.
  const show = source.slice(source.indexOf("async function show("));
  assert.match(
    show.slice(0, show.indexOf("\n}\n")),
    /if \(!\(opened && tellStop\(\)\)\) tellNews\(\);/,
  );
  // Every start of the stop is followed by a check of what it got.
  const starts = source.match(/emergency\.start\([^)]*\);\n\s*(\S+)/g) || [];
  assert.ok(starts.length >= 1);
  for (const start of starts) assert.match(start, /stopChanged\(\);$/);
});

// Runs the real show() from main.js with a stop warning waiting. The bar can
// be up with Settings open, as when macOS sends "activate" for a Dock click
// or another launch reveals it again. A notice there would close Settings
// under the person's hand, so it waits until the bar really opens.
function opening(emergency, { visible, waylandOnly = false, target } = {}) {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  const take = (start) => {
    const from = source.indexOf(start);
    assert.notEqual(from, -1, start);
    const body = source.slice(from);
    return body.slice(0, body.indexOf("\n}\n") + 3);
  };
  const sent = [];
  let news = 0;
  const bar = {
    visible,
    isDestroyed: () => false,
    isVisible: () => bar.visible,
    isFocused: () => bar.visible,
    show: () => (bar.visible = true),
    focus() {},
  };
  const scope = {
    bar,
    visibility: { parked: false },
    setup: null,
    waylandOnly,
    busy: false,
    voice: false,
    previous: undefined,
    driver: { active: () => null },
    wayland: { target: target || (async () => ({})) },
    stop() {},
    guard: { access: {}, signal: { aborted: false } },
    // The resource policy as it is with nothing running.
    gameInFront: () => false,
    fullScreenAtOpen: false,
    resourceState: () => ({ mode: "idle", warmHelpers: true }),
    // D18: opening the bar may wake a spare Claude process.
    wakeClaude() {},
    // It also reads the Start menu again when the list is old.
    quietly: (fn) => fn(),
    loadStartApps() {},
    reviewing: () => false,
    ui: (name) => sent.push(name),
    problems: [],
    problem: (message) => scope.problems.push(message),
    tellNews: () => news++,
  };
  const code = [
    "with (scope) {",
    "let stopWarning = null, stopTold = null;",
    "const spell = (value) => labels(value).join(' + ');",
    take("function stopStatus()"),
    take("function stopChanged()"),
    take("function tellStop()"),
    take("async function show("),
    "return { stopChanged, show };",
    "}",
  ].join("\n");
  const ended = [];
  const api = compileFunction(code, [
    "emergency",
    "labels",
    "stopNotice",
    "tr",
    "end",
    "refreshSettings",
    "scope",
  ]).call(
    null,
    emergency,
    (value) => labels(value, "win32"),
    warning,
    (text, values = {}) =>
      text.replace(/\{(\w+)\}/g, (_, name) => values[name]),
    (kind, data) => ended.push({ kind, data }),
    () => {},
    scope,
  );
  return { ...api, bar, ended, sent, scope, news: () => news };
}

test("a bar that is already up never gets the stop notice over its Settings", async () => {
  // Every default refused, as when other apps hold the keys.
  const emergency = new EmergencyStop(shortcuts(defaults), () => {}, {
    platform: "win32",
  });
  emergency.start();
  const up = opening(emergency, { visible: true });
  up.stopChanged();
  await up.show();
  await up.show({ listen: false });
  assert.deepEqual(up.ended, []);
  assert.equal(up.news(), 2);
  // Opening it for something else, such as Settings, doesn't say it either.
  const hidden = opening(emergency, { visible: false });
  hidden.stopChanged();
  await hidden.show({ listen: false });
  assert.deepEqual(hidden.ended, []);
  // The next real opening does, once.
  hidden.bar.visible = false;
  await hidden.show();
  assert.equal(hidden.ended.length, 1);
  assert.equal(hidden.ended[0].kind, "notice");
  assert.equal(hidden.ended[0].data.title, "No stop shortcut");
  hidden.bar.visible = false;
  await hidden.show();
  assert.equal(hidden.ended.length, 1);
});

// Runs the real start-up and change code from main.js with the real Hotkey
// and EmergencyStop, on a fake set of global shortcuts.
function desktopKeys({
  gnome = false,
  waylandOnly = false,
  config = {},
  hotkey = {},
} = {}) {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  const take = (start) => {
    const from = source.indexOf(start);
    assert.notEqual(from, -1, start);
    const body = source.slice(from);
    return body.slice(0, body.indexOf("\n}\n") + 3);
  };
  const keys = shortcuts();
  keys.isRegistered = (value) => keys.registered.has(value);
  const order = [];
  const register = keys.register;
  keys.register = (value, fn) => {
    const ok = register(value, fn);
    if (ok) order.push(value);
    return ok;
  };
  const scope = {
    config: { ...config },
    shortcut: undefined,
    driver: { gnome },
    waylandOnly,
    // Declared in main.js, and only set when Aether has a stop shortcut.
    emergency: undefined,
    // Push-to-talk (app/talk.js) has its own tests; here it holds no keys.
    talk: undefined,
    startTalk() {},
    presence: { refresh() {} },
    changes: 0,
    written: [],
    write(next) {
      scope.written.push(next);
      scope.config = next;
    },
    refreshSettings() {},
    stopChanged() {
      scope.changes++;
    },
  };
  const { Hotkey, standards, normalise } = require("../app/hotkey");
  scope.barKeys = standards;
  scope.normalise = normalise;
  scope.hotkey = new Hotkey(keys, () => {}, { platform: "win32", ...hotkey });
  if (!waylandOnly)
    scope.emergency = new EmergencyStop(keys, () => {}, {
      platform: "win32",
    });
  const code = [
    "with (scope) {",
    take("function startStop("),
    take("async function startShortcuts()"),
    take("async function changeShortcut("),
    "return { startShortcuts, changeShortcut };",
    "}",
  ].join("\n");
  const api = compileFunction(code, ["scope"]).call(null, scope);
  return { ...api, keys, order, scope };
}

test("at start-up the stop steps aside from the bar's keys", async () => {
  const same = "Control+Alt+Shift+S";
  const desk = desktopKeys({
    config: { shortcut: same, stopShortcut: same },
  });
  await desk.startShortcuts();
  // The bar keeps the keys the person chose for it.
  assert.equal(desk.scope.shortcut, same);
  assert.equal(desk.scope.hotkey.lost, false);
  // The stop is registered first, off the bar's keys, and keeps its keys
  // when it is started again beside the bar.
  assert.deepEqual(desk.order, ["Control+Alt+Shift+X", same]);
  assert.equal(desk.scope.emergency.current, "Control+Alt+Shift+X");
  assert.equal(desk.scope.emergency.status().state, "moved");
  // Once at once, once beside the bar's keys.
  assert.equal(desk.scope.changes, 2);
});

test("at start-up without a clash both shortcuts keep their keys", async () => {
  const desk = desktopKeys({ config: {} });
  await desk.startShortcuts();
  assert.equal(desk.scope.shortcut, "Control+Space");
  assert.equal(desk.scope.emergency.current, "Control+Alt+Shift+S");
  assert.equal(desk.scope.emergency.status().state, "saved");
  assert.deepEqual(desk.order, ["Control+Alt+Shift+S", "Control+Space"]);
});

test("the stop is registered before the bar's keys are known, and never without keys", async () => {
  // As on macOS, where finding the bar's keys asks the system and can take
  // seconds.
  const desk = desktopKeys({ config: {} });
  const real = desk.scope.hotkey.start.bind(desk.scope.hotkey);
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  desk.scope.hotkey.start = async (saved) => {
    await gate;
    return real(saved);
  };
  const stop = desk.scope.emergency;
  const started = desk.startShortcuts();
  // Nothing has been awaited, and the stop already holds its keys.
  assert.equal(stop.current, "Control+Alt+Shift+S");
  assert.ok(desk.keys.registered.has("Control+Alt+Shift+S"));
  assert.equal(desk.scope.shortcut, undefined);
  // The stop is never without keys from here on.
  const unregister = desk.keys.unregister;
  desk.keys.unregister = (value) => {
    unregister(value);
    assert.ok(stop.current === null || desk.keys.registered.has(stop.current));
  };
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(stop.current, "Control+Alt+Shift+S");
  release();
  await started;
  assert.equal(desk.scope.shortcut, "Control+Space");
  assert.equal(stop.current, "Control+Alt+Shift+S");
  assert.equal(stop.status().state, "saved");
});

test("until the bar has its keys the stop stays off every key the bar may take", async () => {
  const { standards } = require("../app/hotkey");
  for (const stopShortcut of [...standards, "Control+Alt+Q"]) {
    const desk = desktopKeys({
      config: { shortcut: "Control+Alt+Q", stopShortcut },
    });
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    const real = desk.scope.hotkey.start.bind(desk.scope.hotkey);
    desk.scope.hotkey.start = async (saved) => {
      await gate;
      return real(saved);
    };
    const started = desk.startShortcuts();
    const stop = desk.scope.emergency;
    // Neither the bar's saved keys nor its fallbacks are held by the stop.
    assert.equal(stop.current, "Control+Alt+Shift+S", stopShortcut);
    release();
    await started;
    assert.equal(desk.scope.shortcut, "Control+Alt+Q");
    // Its own keys come back once they turn out to be free.
    const wanted =
      stopShortcut === "Control+Alt+Q" ? "Control+Alt+Shift+S" : stopShortcut;
    assert.equal(stop.current, wanted, stopShortcut);
    assert.ok(desk.keys.registered.has(wanted));
    assert.ok(desk.keys.registered.has("Control+Alt+Q"));
  }
});

test("the order of modifiers doesn't make keys different", () => {
  const { normalise } = require("../app/hotkey");
  assert.equal(
    normalise("Alt+Control+Shift+S"),
    normalise("Control+Alt+Shift+S"),
  );
  assert.equal(normalise("Shift+Alt+Control+S"), "Control+Alt+Shift+S");
  assert.notEqual(normalise("Control+Alt+S"), normalise("Control+Alt+Shift+S"));
  const keys = shortcuts();
  const stop = new EmergencyStop(keys, () => {}, { platform: "win32" });
  // The bar's keys, written another way, are still not taken.
  assert.equal(
    stop.start("Control+Alt+Shift+S", "Alt+Control+Shift+S"),
    "Control+Alt+Shift+X",
  );
  // A list of taken keys works the same, in any order.
  assert.equal(
    stop.start(undefined, ["Shift+Alt+Control+S", "Alt+Shift+Control+X"]),
    "Control+Alt+F12",
  );
  assert.deepEqual([...keys.registered.keys()], ["Control+Alt+F12"]);
  // A saved value spelled another way counts as the chosen keys.
  const other = new EmergencyStop(shortcuts(), () => {}, { platform: "win32" });
  other.start("Alt+Control+Shift+S");
  assert.equal(other.status().state, "saved");
  assert.equal(other.lost, false);
  // Restarting with the same keys spelled another way keeps them.
  const held = [...other.globalShortcut.registered.keys()];
  other.start("Shift+Control+Alt+S");
  assert.deepEqual([...other.globalShortcut.registered.keys()], held);
});

test("in Wayland-only mode the bar says once that no stop shortcut exists", async () => {
  const bar = stopNotices(undefined, { waylandOnly: true });
  assert.equal(bar.stopSettings().stopShortcutState, "none");
  assert.equal(bar.stopSettings().stopShortcut, null);
  bar.stopChanged();
  assert.equal(bar.tellStop(), true);
  assert.equal(bar.ended[0].kind, "notice");
  assert.equal(bar.ended[0].data.title, "No stop shortcut");
  assert.match(bar.ended[0].data.text, /Esc/);
  bar.stopChanged();
  assert.equal(bar.tellStop(), false);
  // Outside Wayland-only mode, no stop yet means "off", with nothing to say.
  const off = stopNotices(undefined);
  assert.equal(off.stopSettings().stopShortcutState, "off");
  off.stopChanged();
  assert.equal(off.tellStop(), false);
  // Opening the Wayland-only bar tells it, unless a problem is shown first.
  const failing = opening(undefined, {
    visible: false,
    waylandOnly: true,
    target: async () => ({ error: Error("Cannot read the Wayland session.") }),
  });
  failing.stopChanged();
  await failing.show();
  assert.equal(failing.scope.problems.length, 1);
  assert.equal(failing.ended.length, 0);
  const open = opening(undefined, { visible: false, waylandOnly: true });
  open.stopChanged();
  await open.show();
  assert.equal(open.ended.length, 1);
  assert.equal(open.ended[0].data.title, "No stop shortcut");
});

test("choosing the stop's keys for the bar moves the stop, and it never goes without keys", async () => {
  const desk = desktopKeys({ config: {} });
  await desk.startShortcuts();
  const stop = desk.scope.emergency;
  // Every time the stop is started, check it holds some keys.
  const start = stop.start.bind(stop);
  const held = [];
  stop.start = (...args) => {
    const value = start(...args);
    held.push(value);
    return value;
  };
  const result = await desk.changeShortcut("Control+Alt+Shift+S");
  assert.deepEqual(result, { value: "Control+Alt+Shift+S" });
  assert.equal(desk.scope.shortcut, "Control+Alt+Shift+S");
  assert.equal(desk.scope.config.shortcut, "Control+Alt+Shift+S");
  // The bar holds the keys now.
  assert.ok(desk.keys.registered.has("Control+Alt+Shift+S"));
  assert.equal(stop.current, "Control+Alt+Shift+X");
  assert.equal(stop.status().state, "moved");
  assert.ok(held.length && held.every(Boolean));
  // Moving the bar away again gives the stop its chosen keys back.
  await desk.changeShortcut("Control+Alt+Space");
  assert.equal(desk.scope.shortcut, "Control+Alt+Space");
  assert.equal(stop.current, "Control+Alt+Shift+S");
  assert.equal(stop.status().state, "saved");
  assert.ok(!desk.keys.registered.has("Control+Alt+Shift+X"));
});

test("a refused change leaves the bar's keys and puts the stop back", async () => {
  const desk = desktopKeys({ config: {} });
  await desk.startShortcuts();
  const result = await desk.changeShortcut("Shift+S");
  assert.equal(result.error, "unsuitable");
  assert.equal(desk.scope.shortcut, "Control+Space");
  assert.equal(desk.scope.emergency.current, "Control+Alt+Shift+S");
  assert.deepEqual(desk.scope.written, []);
});

test("on GNOME the desktop holds the bar's keys, so the stop starts at once with its own", async () => {
  const desk = desktopKeys({
    gnome: true,
    config: { shortcut: "Control+Alt+Shift+S" },
  });
  const started = desk.startShortcuts();
  // Nothing is awaited before the stop is registered.
  assert.equal(desk.scope.emergency.current, "Control+Alt+Shift+S");
  await started;
  assert.equal(desk.scope.shortcut, undefined);
  assert.deepEqual(desk.order, ["Control+Alt+Shift+S"]);
});

test("in Wayland-only mode Aether registers no global shortcut", async () => {
  const desk = desktopKeys({ waylandOnly: true, config: {} });
  await desk.startShortcuts();
  assert.deepEqual(desk.order, []);
  assert.equal(desk.scope.changes, 0);
});

test("start-up and Settings use the ordered shortcut code", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  assert.match(source, /\n    startShortcuts\(\);\n/);
  assert.match(source, /await changeShortcut\(value\)/);
  // No other code starts either shortcut.
  assert.equal(source.match(/hotkey\.start\(/g).length, 1);
  assert.equal(source.match(/hotkey\.change\(/g).length, 1);
  assert.equal(source.match(/emergency\.start\(/g).length, 1);
});

// Phase 3B: every stop path silences a spoken reply at once, in the main
// process, without waiting for the bar (SPEAK-4). Fake Electron, fake AI.
const { loadMain, on, desk, fakeClient } = require("./fixtures/main-harness");
const settle = () => new Promise((resolve) => setImmediate(resolve));
const saidTo = (main) => on(main.sent, "say").map(([value]) => value);
const shown = (main) =>
  main.sent.filter(([c]) => c === "state").map(([, value]) => value.state);

async function speaking(t, options = {}) {
  const record = {};
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: fakeClient(options.script ?? (async () => "Done"), record),
    ...options,
  });
  await main.invoke("voice");
  record.instance.partial("What time is it?");
  record.instance.done("It is three o’clock. The sun is up.");
  await settle();
  const [say] = saidTo(main);
  assert.ok(say, "a reply was sent to be said");
  main.send("spoke", say.id, "started");
  await settle();
  assert.equal(shown(main).at(-1), "speaking");
  return { main, record, say };
}
// After a stop path, the old reply's late reports change nothing.
async function silenced(main, say, path) {
  await settle();
  assert.notEqual(shown(main).at(-1), "speaking", path);
  const count = shown(main).filter((s) => s === "speaking").length;
  main.send("spoke", say.id, "started");
  main.send("spoke", say.id, "ended");
  await settle();
  assert.equal(shown(main).filter((s) => s === "speaking").length, count, path);
}

test("the emergency stop, hide, quit and a typed request each silence speech in main", async (t) => {
  const paths = {
    emergency: (main) => main.hooks.emergencyStop(),
    hide: (main) => main.send("hide"),
    quit: (main) => main.appEvents.emit("before-quit"),
    typed: (main) => main.command("What else?"),
    stop: (main) => main.send("stop"),
  };
  for (const [path, act] of Object.entries(paths)) {
    const { main, say } = await speaking(t);
    const before = main.sent.length;
    act(main);
    // The bar is told to go quiet in the same tick.
    assert.ok(
      main.sent
        .slice(before)
        .some(([c, name]) => c === "ui" && ["cancel", "reset"].includes(name)),
      path,
    );
    await silenced(main, say, path);
  }
});

test("a question appearing silences speech before it is shown", async (t) => {
  let speakingAtQuestion;
  const { main, say } = await speaking(t, {
    script: (client, text) =>
      text === "Fill in my name"
        ? client.act([{ action: "type", text: "hello" }])
        : "Done",
    approve: async () => {
      speakingAtQuestion = shown(main).at(-1) === "speaking";
      return false;
    },
  });
  main.inside.setConfig({ reviewMode: "all" });
  main.command("Fill in my name");
  for (let i = 0; i < 200 && speakingAtQuestion === undefined; i++) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.equal(speakingAtQuestion, false);
  await silenced(main, say, "question");
});

test("the bar's barge-in ends speech in main, and the words after it go on as a request", async (t) => {
  const { main, record, say } = await speaking(t);
  const heard = [];
  record.instance.audio = (bytes) => heard.push(bytes);
  const block = new Uint8Array(960).buffer;
  // While Aether speaks, main passes no audio on, whatever the bar sends.
  main.send("audio", block);
  assert.equal(heard.length, 0);
  main.send("spoke", say.id, "interrupted");
  await silenced(main, say, "interrupted");
  main.send("audio", block);
  assert.equal(heard.length, 1);
  // Nothing was said again.
  assert.equal(saidTo(main).length, 1);
});

test("an interruption records how long it took to notice as the speech.cancel span", async (t) => {
  const { perf } = require("../app/perf");
  const count = () => perf.stats("speech.cancel").count ?? 0;
  const { main, say } = await speaking(t);
  const before = count();
  // A stale reply, or a number out of range, records nothing.
  main.send("spoke", say.id + 1, "interrupted", 80);
  main.send("spoke", say.id, "interrupted", -5);
  assert.equal(count(), before);
  assert.equal(shown(main).at(-1), "speaking");
  main.send("spoke", say.id, "interrupted", 80);
  assert.equal(count(), before + 1);
  assert.equal(perf.series.get("speech.cancel").at(-1), 80);
  await silenced(main, say, "interrupted");
});

test("an interruption from another window, or for an old reply, changes nothing", async (t) => {
  const { main, say } = await speaking(t);
  main.ipcMain.emit(
    "spoke",
    { sender: {}, senderFrame: {} },
    say.id,
    "interrupted",
  );
  main.send("spoke", say.id + 1, "interrupted");
  await settle();
  assert.equal(shown(main).at(-1), "speaking");
});

test("an interruption, current or stale, approves, answers and starts nothing", async (t) => {
  let approvals = 0,
    asked = 0;
  const { main, say } = await speaking(t, {
    script: async () => {
      asked++;
      return "Done";
    },
    approve: async () => {
      approvals++;
      return false;
    },
  });
  const before = main.sent.length;
  main.send("spoke", say.id, "interrupted", 40);
  main.send("spoke", say.id, "interrupted");
  main.send("spoke", say.id + 1, "interrupted");
  await settle();
  await settle();
  assert.equal(approvals, 0);
  assert.equal(asked, 0, "no request reached the AI");
  const after = main.sent.slice(before);
  assert.ok(
    !after.some(([c, name]) => c === "ui" && ["busy", "review"].includes(name)),
    "nothing was started or asked",
  );
});

test("an interruption only ends speech: it can't approve, answer or start anything", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  const handler = source.slice(source.indexOf('ipcMain.on("spoke"'));
  const body = handler.slice(0, handler.indexOf("\n});\n"));
  assert.doesNotMatch(body, /approve|answer|run\(|command|ask\(|execute/);
});
