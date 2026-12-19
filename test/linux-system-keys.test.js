const { test } = require("node:test");
const assert = require("node:assert/strict");

// GNOME on Wayland sends keys through the portal helper. Record what it gets.
const portal = [];
const gnomePath = require.resolve("../app/gnome");
const real = require("../app/gnome");
require.cache[gnomePath].exports = {
  ...real,
  gnome: () => ({ press: async (keys) => portal.push(keys) }),
};
const { linux } = require("../app/linux");
const { local, validate } = require("../app/commands");

const media = {
  "volume up": ["XF86AudioRaiseVolume", 0x1008ff13],
  "volume down": ["XF86AudioLowerVolume", 0x1008ff11],
  mute: ["XF86AudioMute", 0x1008ff12],
  play: ["XF86AudioPlay", 0x1008ff14],
  "next track": ["XF86AudioNext", 0x1008ff17],
  "previous track": ["XF86AudioPrev", 0x1008ff16],
};
const windows = {
  minimise: "super+h",
  "maximise the window": "super+Up",
  "restore the window": "super+Down",
};
const step = (text) => validate([local(text, "auto", "linux")])[0].text;
function recorder(env) {
  const calls = [];
  const driver = linux(env, async (file, args) => {
    calls.push([file, ...args]);
    return Buffer.from("");
  });
  return { driver, calls };
}

test("X11 sends the XF86 volume and media keys with xdotool", async () => {
  const { driver, calls } = recorder({ XDG_CURRENT_DESKTOP: "KDE" });
  for (const [text, [name]] of Object.entries(media)) {
    await driver.press(step(text));
    assert.deepEqual(
      calls.splice(0),
      [["xdotool", "key", "--clearmodifiers", name]],
      text,
    );
  }
});

test("Hyprland sends the same keys with wtype", async () => {
  const { driver, calls } = recorder({
    HYPRLAND_INSTANCE_SIGNATURE: "test",
    WAYLAND_DISPLAY: "wayland-1",
  });
  for (const [text, [name]] of Object.entries(media)) {
    await driver.press(step(text));
    assert.deepEqual(calls.splice(0), [["wtype", "-k", name]], text);
  }
});

test("GNOME on X11 uses its own window keys, other desktops say they can't", async () => {
  const gnome = recorder({ XDG_CURRENT_DESKTOP: "ubuntu:GNOME" });
  for (const [text, keys] of Object.entries(windows)) {
    await gnome.driver.press(step(text));
    assert.deepEqual(
      gnome.calls.splice(0),
      [["xdotool", "key", "--clearmodifiers", keys]],
      text,
    );
  }
  for (const env of [
    { XDG_CURRENT_DESKTOP: "KDE" },
    {},
    { HYPRLAND_INSTANCE_SIGNATURE: "test", WAYLAND_DISPLAY: "wayland-1" },
  ]) {
    const other = recorder(env);
    for (const text of Object.keys(windows))
      await assert.rejects(
        other.driver.press(step(text)),
        /That isn’t available on this computer yet\./,
      );
    assert.deepEqual(other.calls, []);
  }
});

test("GNOME on Wayland sends key symbols and window shortcuts through the portal", async () => {
  const driver = linux({
    WAYLAND_DISPLAY: "wayland-0",
    XDG_CURRENT_DESKTOP: "GNOME",
  });
  for (const [text, [, symbol]] of Object.entries(media)) {
    await driver.press(step(text));
    assert.deepEqual(portal.splice(0), [[symbol]], text);
  }
  await driver.press(step("minimise"));
  await driver.press(step("maximise"));
  await driver.press(step("restore window"));
  assert.deepEqual(portal.splice(0), [
    ["meta", "h"],
    ["meta", "up"],
    ["meta", "down"],
  ]);
});

test("switching windows uses Alt+Tab on Linux", async () => {
  const { driver, calls } = recorder({});
  await driver.press(local("next window", "auto", "linux").text);
  await driver.press(local("previous window", "auto", "linux").text);
  assert.deepEqual(calls, [
    ["xdotool", "key", "--clearmodifiers", "alt+Tab"],
    ["xdotool", "key", "--clearmodifiers", "alt+shift+Tab"],
  ]);
});

test("Linux never presses a system key alongside other keys", async () => {
  const { driver, calls } = recorder({});
  for (const text of ["ctrl+volumeup", "volumeup+a", "super+minimizewindow"])
    await assert.rejects(driver.press(text), /Unsupported shortcut/);
  assert.deepEqual(calls, []);
});
