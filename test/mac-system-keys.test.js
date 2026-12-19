const { test } = require("node:test");
const assert = require("node:assert/strict");

// Load the Mac driver against a recording ApplicationServices. Each test file
// runs in its own process, so the platform override stays here.
Object.defineProperty(process, "platform", { value: "darwin" });
const posted = [];
const quartz = {
  CGEventCreateKeyboardEvent: (_, code, down) => ({ code, down }),
  CGEventSetFlags: (e, mask) => (e.mask = mask),
  CGEventPost: (place, e) => posted.push(e),
  CFRelease: () => {},
};
const koffi = require.resolve("koffi");
require.cache[koffi] = {
  id: koffi,
  filename: koffi,
  loaded: true,
  exports: {
    struct: () => "SkyPoint",
    load: () => ({
      func: (signature) =>
        quartz[/(CG\w+|CF\w+)/.exec(signature)[1]] || (() => 0),
    }),
  },
};
const driver = require("../app/native");
const { local, validate } = require("../app/commands");
const command = 1 << 20,
  control = 1 << 18,
  shift = 1 << 17;

test("a Mac minimises with Command-M and goes full screen with Control-Command-F", () => {
  driver.press(validate([local("minimise", "auto", "darwin")])[0].text);
  assert.deepEqual(posted.splice(0), [
    { code: 55, down: true, mask: command },
    { code: 46, down: true, mask: command },
    { code: 46, down: false, mask: command },
    { code: 55, down: false, mask: 0 },
  ]);
  driver.press(validate([local("maximise", "auto", "darwin")])[0].text);
  assert.deepEqual(posted.splice(0), [
    { code: 59, down: true, mask: control },
    { code: 55, down: true, mask: control | command },
    { code: 3, down: true, mask: control | command },
    { code: 3, down: false, mask: control | command },
    { code: 55, down: false, mask: control },
    { code: 59, down: false, mask: 0 },
  ]);
});

test("a Mac switches apps with Command-Tab and Command-Shift-Tab", () => {
  driver.press(local("next window", "auto", "darwin").text);
  assert.deepEqual(
    posted.splice(0).map((e) => [e.code, e.down]),
    [
      [55, true],
      [48, true],
      [48, false],
      [55, false],
    ],
  );
  driver.press(local("previous window", "auto", "darwin").text);
  assert.deepEqual(posted.splice(0)[1], {
    code: 56,
    down: true,
    mask: command | shift,
  });
});

test("a Mac says volume, media and restore aren't available, and sends nothing", () => {
  for (const text of [
    "volume up",
    "volume down",
    "mute",
    "play",
    "next track",
    "previous track",
    "restore the window",
  ]) {
    const [step] = validate([local(text, "auto", "darwin")]);
    assert.throws(
      () => driver.press(step.text),
      /That isn’t available on this computer yet\./,
      text,
    );
  }
  assert.deepEqual(posted, []);
});
