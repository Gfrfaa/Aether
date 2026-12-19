const { test } = require("node:test");
const assert = require("node:assert/strict");

// Load the Windows driver against a recording user32.dll. Each test file runs
// in its own process, so the platform override stays here.
Object.defineProperty(process, "platform", { value: "win32" });
const sent = [];
const shown = [];
let front = 0x1234;
let taskbar = false;
let allowed = 1;
const user32 = {
  func: (signature) => {
    if (signature.includes("SendInput"))
      return (count, input) => {
        sent.push(Buffer.from(input));
        return count;
      };
    if (signature.includes("ShowWindowAsync"))
      return (window, command) => {
        shown.push([window, command]);
        return allowed;
      };
    if (signature.includes("GetForegroundWindow")) return () => front;
    if (signature.includes("GetClassNameW"))
      return (window, name) => {
        const text = taskbar ? "Shell_TrayWnd" : "Notepad";
        name.write(text, "utf16le");
        return text.length;
      };
    return () => 1;
  },
};
const koffi = require.resolve("koffi");
require.cache[koffi] = {
  id: koffi,
  filename: koffi,
  loaded: true,
  exports: { load: () => user32 },
};
const driver = require("../app/native");
const { local, validate } = require("../app/commands");
const events = () =>
  sent
    .splice(0)
    .map((b) => ({ vk: b.readUInt16LE(8), flags: b.readUInt32LE(12) }));

test("Windows sends its own volume and media virtual keys as extended keys", () => {
  const keys = {
    "volume up": 0xaf,
    "volume down": 0xae,
    mute: 0xad,
    "play pause": 0xb3,
    "next track": 0xb0,
    "previous track": 0xb1,
  };
  for (const [text, vk] of Object.entries(keys)) {
    const [step] = validate([local(text, "auto", "win32")]);
    driver.press(step.text);
    assert.deepEqual(
      events(),
      [
        { vk, flags: 1 },
        { vk, flags: 3 },
      ],
      text,
    );
  }
  assert.deepEqual(shown, []);
});

test("Windows sets the state of the window in front without keys", () => {
  for (const [text, command] of [
    ["minimise", 6],
    ["maximise the window", 3],
    ["restore the window", 9],
  ]) {
    const [step] = validate([local(text, "auto", "win32")]);
    driver.press(step.text);
    assert.deepEqual(shown.splice(0), [[front, command]], text);
  }
  assert.deepEqual(events(), []);
  // No window, or only the taskbar, is never guessed at.
  front = 0;
  assert.throws(() => driver.press("minimizewindow"), /target changed/);
  front = 0x1234;
  taskbar = true;
  assert.throws(() => driver.press("maximizewindow"), /target changed/);
  taskbar = false;
  allowed = 0;
  assert.throws(() => driver.press("restorewindow"), /Windows blocked input/);
  allowed = 1;
  assert.deepEqual(shown.splice(0), [[0x1234, 9]]);
});

test("Windows switches windows with Alt+Tab and Alt+Shift+Tab", () => {
  driver.press(local("next window", "auto", "win32").text);
  assert.deepEqual(events(), [
    { vk: 18, flags: 0 },
    { vk: 9, flags: 0 },
    { vk: 9, flags: 2 },
    { vk: 18, flags: 2 },
  ]);
  driver.press(local("previous window", "auto", "win32").text);
  assert.deepEqual(events(), [
    { vk: 18, flags: 0 },
    { vk: 16, flags: 0 },
    { vk: 9, flags: 0 },
    { vk: 9, flags: 2 },
    { vk: 16, flags: 2 },
    { vk: 18, flags: 2 },
  ]);
});

test("Windows never presses a system key alongside other keys", () => {
  for (const text of ["ctrl+volumeup", "volumeup+a", "shift+minimizewindow"])
    assert.throws(() => driver.press(text), /Unsupported shortcut/);
  assert.deepEqual(events(), []);
  assert.deepEqual(shown, []);
});
