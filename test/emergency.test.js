const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { EmergencyStop, defaults } = require("../app/emergency");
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
  assert.match(fn, /driver\.unpin\?\.\(\)/);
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
