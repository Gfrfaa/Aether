// L11 and L18: what fills the screen, which app a window belongs to and where a
// task's app is, read from a made-up list of windows. No Windows library is
// loaded and no real window is looked at.
const { test } = require("node:test");
const assert = require("node:assert/strict");

Object.defineProperty(process, "platform", { value: "win32" });
const koffi = require.resolve("koffi");
const screenBox = [0, 0, 1920, 1080];
const normal = [100, 100, 900, 700];
// Topmost first, as Windows lists them.
let windows = [],
  front = 0,
  state = 5,
  sent = [];
const at = (id) => windows.find((w) => w.id === id) ?? {};
const box = (out, values, from = 0) =>
  values.forEach((v, i) => out.writeInt32LE(v, from + i * 4));
const calls = {
  GetForegroundWindow: () => front,
  GetWindowLongPtrW: (w) => at(w).style ?? 0,
  GetClassNameW: (w, name) => {
    const text = at(w).class ?? "Window";
    name.write(text, "utf16le");
    return text.length;
  },
  GetWindowThreadProcessId: (w, pid) => (pid[0] = at(w).pid ?? 0),
  OpenProcess: (_, __, pid) => pid,
  CloseHandle: () => 1,
  QueryFullProcessImageNameW: (pid, _, path, size) => {
    const text =
      "C:\\Apps\\" + { 1: "Notepad.exe", 2: "ApplicationFrameHost.exe" }[pid];
    if (text.endsWith("undefined")) return 0;
    path.write(text, "utf16le");
    size[0] = text.length;
    return 1;
  },
  FindWindowExW: (w) => at(w).inner ?? 0,
  GetWindow: (w, how) => {
    if (how === 4) return at(w).owner ?? 0;
    return windows[windows.findIndex(({ id }) => id === w) + 1]?.id ?? 0;
  },
  GetTopWindow: () => windows[0]?.id ?? 0,
  IsWindowVisible: (w) => +(at(w).hidden !== true),
  DwmGetWindowAttribute: (w, _, out) => ((out[0] = +!!at(w).cloaked), 0),
  MonitorFromWindow: () => 1,
  GetMonitorInfoW: (_, info) => (box(info, screenBox, 4), 1),
  GetWindowRect: (w, out) => (box(out, at(w).box ?? normal), 1),
  IsIconic: (w) => +!!at(w).minimized,
  ShowWindowAsync: (w, how) => sent.push(["show", w, how]),
  SendInput: (count, events) => sent.push(["input", count, events]),
  SetForegroundWindow: (w) => (sent.push(["front", w]), 1),
  SHQueryUserNotificationState: (out) => ((out[0] = state), 0),
};
require.cache[koffi] = {
  loaded: true,
  exports: {
    load: () => ({
      func: (signature) => {
        const name = /(\w+)\(/.exec(signature)[1];
        return (...args) => calls[name]?.(...args) ?? 0;
      },
    }),
  },
};
const driver = require("../app/native");
const { appLabel, namesApp, programOf } = require("../app/front-window");
const put = (...list) => {
  windows = list.map((w, i) => ({ id: i + 1, pid: 1, ...w }));
  front = 1;
  sent = [];
};

test("only an app in front that covers its display counts as full screen", () => {
  const cover = { box: screenBox };
  for (const [what, first, answer] of [
    ["a game or a video", cover, true],
    ["an ordinary window", {}, false],
    [
      "a window over everything that lets clicks through",
      { ...cover, style: 0x20 },
      false,
    ],
    ["the desktop", { ...cover, class: "Progman" }, false],
    ["the desktop behind its icons", { ...cover, class: "WorkerW" }, false],
    ["a window of Aether's own", { ...cover, pid: process.pid }, false],
    ["one that leaves the taskbar free", { box: [-8, -8, 1928, 1040] }, false],
  ]) {
    put(first);
    state = 2;
    assert.equal(driver.fullScreenApp(), answer, what);
    assert.equal(driver.screenBusy(), true, what);
  }
  // The owner's case: a crosshair over everything, and another app in front.
  put({}, { ...cover, style: 0x20 });
  assert.equal(driver.fullScreenApp(), false);
  // An exclusive game and a presentation say it themselves.
  for (state of [3, 4]) assert.equal(driver.fullScreenApp(), true);
  put(cover);
  for (state of [0, 1, 5, 6, 7]) assert.equal(driver.fullScreenApp(), false);
});

test("the main windows of an app, without dialogs, tools and hidden ones", () => {
  put(
    { owner: 2 },
    {},
    { hidden: true },
    { cloaked: true },
    { style: 0x80 },
    { pid: 9 },
    {},
    { pid: process.pid },
  );
  assert.deepEqual(driver.windowsOf("notepad.exe"), [2, 7]);
  assert.equal(driver.appOf(2), "notepad.exe");
  assert.equal(driver.appOf(6), "", "Windows won't say");
  assert.equal(driver.appOf(0), "");
  // A Store app lives in a frame that Windows owns.
  put({ pid: 2, inner: 2 }, { pid: 1 }, { pid: 2 });
  assert.equal(driver.appOf(1), "notepad.exe");
  assert.equal(driver.appOf(3), "applicationframehost.exe");
});

test("the window right behind Aether's own, and none that only lies over the screen", () => {
  put(
    { pid: process.pid },
    { style: 0x20 },
    { style: 0x80 },
    { style: 0x08000000 },
    { hidden: true },
    { cloaked: true },
    { minimized: true },
    { class: "Shell_TrayWnd" },
    { owner: 10, box: [1, 2, 30, 40] },
    {},
  );
  // A password manager's own question counts as much as its window.
  assert.deepEqual(driver.behindOwn(), {
    window: 9,
    bounds: { x: 1, y: 2, width: 29, height: 38 },
  });
  put({ pid: process.pid }, { class: "Progman", box: screenBox });
  assert.equal(driver.behindOwn().window, 2);
  put({ pid: process.pid });
  assert.equal(driver.behindOwn(), null);
});

test("bringing a window forward sends no button, move or key", () => {
  put({}, { minimized: true });
  assert.equal(driver.bringForward(2), true);
  assert.deepEqual(
    sent.map(([what]) => what),
    ["show", "input", "front"],
  );
  assert.deepEqual(sent[0], ["show", 2, 9]);
  assert.deepEqual([...sent[1][2]], Array(40).fill(0));
  put({});
  driver.bringForward(1);
  assert.deepEqual(
    sent.map(([what]) => what),
    ["input", "front"],
  );
});

test("an app's own name, from Aether's list or from its file", () => {
  assert.equal(programOf("notepad"), "notepad.exe");
  assert.equal(programOf("calculator"), "calculatorapp.exe");
  assert.equal(programOf("edge"), "msedge.exe");
  for (const name of ["files", "mail", "fortnite", "constructor"])
    assert.equal(programOf(name), null, name);
  assert.equal(appLabel("notepad.exe"), "Notepad");
  assert.equal(appLabel("calculatorapp.exe"), "Calculator");
  assert.equal(appLabel("msedge.exe"), "Microsoft Edge");
  assert.equal(appLabel("blender.exe"), "Blender");
  assert.equal(appLabel(""), "");
  assert.equal(namesApp("Write it in Notepad.", "notepad.exe"), true);
  assert.equal(namesApp("open microsoft edge", "msedge.exe"), true);
  assert.equal(namesApp("reword this", "winword.exe"), false);
});
