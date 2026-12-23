// Bind once. No shell or helper process on the input path.
const ffi = require("koffi");
const {
  watchKeys,
  windowsClick,
  countPresses,
  countStrokes,
  movesAway,
  waitForApprovalRelease,
  waitForEnterRelease,
} = require("./input-guard");
const { normalizeShortcut } = require("./commands");
const { windowReads } = require("./front-window");
const { systemKeys } = require("./shortcuts");
const { createStrip } = require("./strip");
const mac = process.platform === "darwin";
const unavailable = "That isn’t available on this computer yet.";
// What each system key from Aether's own commands becomes. Windows has
// virtual keys for volume and media, and sets window states itself, so a
// maximised window minimises in one go. A Mac sends volume and media keys as
// a different kind of event, which this driver can't post yet, and has no
// restore key. A string is a shortcut, a number a virtual key.
const system = {
  win32: {
    volumemute: 0xad,
    volumedown: 0xae,
    volumeup: 0xaf,
    nexttrack: 0xb0,
    previoustrack: 0xb1,
    playpause: 0xb3,
    minimizewindow: { show: 6 }, // SW_MINIMIZE
    maximizewindow: { show: 3 }, // SW_MAXIMIZE
    restorewindow: { show: 9 }, // SW_RESTORE
  },
  darwin: {
    minimizewindow: "primary+m",
    // Full screen, the nearest a Mac has to maximise. It switches back too.
    maximizewindow: "ctrl+primary+f",
  },
};
const keys = {
  enter: [36, 13],
  tab: [48, 9],
  space: [49, 32],
  escape: [53, 27],
  backspace: [51, 8],
  delete: [117, 46],
  left: [123, 37],
  right: [124, 39],
  down: [125, 40],
  up: [126, 38],
  home: [115, 36],
  end: [119, 35],
  pageup: [116, 33],
  pagedown: [121, 34],
  primary: [55, 17],
  ctrl: [59, 17],
  shift: [56, 16],
  alt: [58, 18],
  meta: [55, 91],
  "-": [27, 189],
  "=": [24, 187],
  ",": [43, 188],
  ".": [47, 190],
  "/": [44, 191],
  "[": [33, 219],
  "]": [30, 221],
};
[
  0, 11, 8, 2, 14, 3, 5, 4, 34, 38, 40, 37, 46, 45, 31, 35, 12, 15, 1, 17, 32,
  9, 13, 7, 16, 6,
].forEach((code, i) => (keys[String.fromCharCode(97 + i)] = [code, 65 + i]));
[29, 18, 19, 20, 21, 23, 22, 26, 28, 25].forEach(
  (code, i) => (keys[i] = [code, 48 + i]),
);
[122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111].forEach(
  (code, i) => (keys["f" + (i + 1)] = [code, 112 + i]),
);

function quartz() {
  const lib = ffi.load(
    "/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices",
  );
  const point = ffi.struct("SkyPoint", { x: "double", y: "double" });
  const mouse = lib.func("CGEventCreateMouseEvent", "void *", [
    "void *",
    "int",
    point,
    "int",
  ]);
  const wheel = lib.func(
    "void *CGEventCreateScrollWheelEvent(void *, int, uint32_t, ...)",
  );
  const keyboard = lib.func(
    "void *CGEventCreateKeyboardEvent(void *, uint16_t, bool)",
  );
  const unicode = lib.func(
    "void CGEventKeyboardSetUnicodeString(void *, unsigned long, const void *)",
  );
  const flags = lib.func("void CGEventSetFlags(void *, uint64_t)");
  const field = lib.func(
    "void CGEventSetIntegerValueField(void *, int, int64_t)",
  );
  const post = lib.func("void CGEventPost(int, void *)");
  const release = lib.func("void CFRelease(void *)");
  const idle = lib.func(
    "double CGEventSourceSecondsSinceLastEventType(int, uint32_t)",
  );
  const held = lib.func("bool CGEventSourceButtonState(int, uint32_t)");
  const counter = lib.func(
    "uint32_t CGEventSourceCounterForEventType(int, uint32_t)",
  );
  const emit = (e, place = 0) => {
    post(place, e);
    release(e);
  };
  return {
    typing: () => idle(1, 10) < 0.032,
    pressing: () => [0, 1, 2].some((button) => held(1, button)),
    // How often a mouse button has gone down. Only the difference means something.
    clicks: () => [1, 3, 25].reduce((sum, type) => sum + counter(1, type), 0),
    // The same for keys. What Aether types isn't in here.
    strokes: () => counter(1, 10),
    move: (p) => emit(mouse(null, 5, p, 0)),
    click(p, button, count) {
      const right = button === "right";
      for (let i = 1; i <= count; i++)
        for (const type of right ? [3, 4] : [1, 2]) {
          const e = mouse(null, type, p, +right);
          field(e, 1, i);
          emit(e);
        }
    },
    scroll: (dy) => emit(wheel(null, 0, 1, "int", -dy)),
    key(code, down, mask) {
      const e = keyboard(null, code, down);
      flags(e, mask);
      emit(e);
    },
    // Takes the key events that macText prepares. They enter after the hardware
    // (1), or `typing` above would take them for the person's own keys.
    type(events) {
      for (const text of events) {
        for (const down of [true, false]) {
          const e = keyboard(null, 0, down);
          flags(e, 0);
          unicode(e, text.length, Buffer.from(text, "utf16le"));
          emit(e, 1);
        }
      }
    },
  };
}
function windows() {
  const lib = ffi.load("user32.dll");
  // The shell distinguishes exclusive Direct3D from an ordinary maximised
  // window, presentation mode or quiet time. Bind on demand so a missing
  // shell API cannot stop input from loading.
  let notificationState;
  function shellState() {
    try {
      notificationState ??= ffi
        .load("shell32.dll")
        .func(
          "int32_t __stdcall SHQueryUserNotificationState(_Out_ int32_t *)",
        );
      const state = [0];
      return notificationState(state) === 0 ? state[0] : null;
    } catch {
      return null;
    }
  }
  const fullScreen = () => shellState() === 3; // QUNS_RUNNING_D3D_FULL_SCREEN
  const { coversDisplay, nextWindow, ...windowsNow } = windowReads(ffi, lib);
  // “Busy” (2) alone isn't enough: a see-through window on top of everything,
  // such as a crosshair, makes Windows say it all day (L11).
  const screenBusy = () => [2, 3, 4].includes(shellState());
  // Null when Windows can't say.
  const fullScreenApp = () => {
    const state = shellState();
    if (state === null) return null;
    return state === 3 || state === 4 || (state === 2 && coversDisplay());
  };
  // The Shell tells a registered window when a full-screen app opens and when
  // the last one closes, so the resting orb needs no timer to find out. The
  // window takes no room: it never asks for an edge.
  let appBar;
  function shellBar(message, handle, id = 0) {
    appBar ??= ffi
      .load("shell32.dll")
      .func("uintptr_t __stdcall SHAppBarMessage(uint32_t, void *)");
    const data = Buffer.alloc(48); // APPBARDATA
    data.writeUInt32LE(48);
    handle.copy(data, 8);
    data.writeUInt32LE(id, 16);
    return Number(appBar(message, data));
  }
  // Whether the laptop runs on battery and how much is left, null when Windows
  // doesn't know. No program and no wait.
  let status;
  function powerStatus() {
    status ??= ffi
      .load("kernel32.dll")
      .func("int __stdcall GetSystemPowerStatus(void *)");
    const data = Buffer.alloc(12); // SYSTEM_POWER_STATUS
    if (!status(data) || data[0] > 1) return null;
    return {
      onBattery: data[0] === 0,
      percent: data[2] > 100 ? null : data[2],
      saving: data[3] === 1, // Energy saver is on
    };
  }
  const move = lib.func("int SetCursorPos(int, int)");
  const mouse = lib.func(
    "void mouse_event(uint32_t, uint32_t, uint32_t, uint32_t, uintptr_t)",
  );
  const send = lib.func("uint32_t SendInput(uint32_t, const void *, int)");
  const active = lib.func("void *GetForegroundWindow()");
  const rect = lib.func("int GetWindowRect(void *, void *)");
  const focus = lib.func("int SetForegroundWindow(void *)");
  const classOf = lib.func("int GetClassNameW(void *, void *, int)");
  const held = countPresses(lib.func("int16_t GetAsyncKeyState(int)"));
  const keyboard = watchKeys(held);
  const strokes = countStrokes(held, keyboard.down);
  // Every 10 ms both are asked, `strokes` first (app/controls/guard.js hands()).
  // One look at the keyboard is enough for the two.
  const jumps = countStrokes(held, keyboard.last, { counts: movesAway });
  const exists = lib.func("int IsWindow(void *)");
  // A POINT is two 32-bit numbers in one register.
  const under = lib.func("void *WindowFromPoint(int64_t)");
  const ancestor = lib.func("void *GetAncestor(void *, uint32_t)");
  const metric = lib.func("int GetSystemMetrics(int)");
  const clip = lib.func("int ClipCursor(const void *)");
  const affinity = lib.func(
    "int GetWindowDisplayAffinity(void *, _Out_ uint32_t *)",
  );
  const device = lib.func(
    "int EnumDisplayDevicesW(const void *, uint32_t, void *, uint32_t)",
  );
  const show = lib.func("int ShowWindowAsync(void *, int)");
  const messageOf = lib.func("uint32_t RegisterWindowMessageW(str16)");
  const threadInfo = lib.func("int GetGUIThreadInfo(uint32_t, void *)");
  const classAt = lib.func("int GetClassNameW(uintptr_t, void *, int)");
  const post = lib.func(
    "int PostMessageW(uintptr_t, uint32_t, uintptr_t, intptr_t)",
  );
  const styleOf = lib.func("intptr_t GetWindowLongPtrW(void *, int)");
  const setStyle = lib.func(
    "intptr_t SetWindowLongPtrW(void *, int, intptr_t)",
  );
  // Page Up through the arrows and Delete share scan codes with the keypad.
  // Without the extended flag, Num Lock makes Windows release Shift around them.
  // A keyboard sends the volume and media keys as extended keys too.
  const extended = new Set([
    33, 34, 35, 36, 37, 38, 39, 40, 46, 0xad, 0xae, 0xaf, 0xb0, 0xb1, 0xb3,
  ]);
  // Keys Aether pressed and hasn't let go of, and the buttons of a click
  // Windows took only part of. The input lease lets go of them when it ends
  // (releaseHeld).
  const pressed = new Map();
  const buttons = new Set();
  function key(code, down, unicode = false) {
    const b = Buffer.alloc(40);
    b.writeUInt32LE(1);
    b.writeUInt16LE(code, unicode ? 10 : 8);
    b.writeUInt32LE(
      (unicode ? 4 : extended.has(code) ? 1 : 0) | (down ? 0 : 2),
      12,
    );
    if (!send(1, b, 40)) throw Error("Windows blocked input to this window.");
    const id = code + (unicode ? "u" : "");
    if (down) pressed.set(id, [code, unicode]);
    else pressed.delete(id);
  }
  // The text box that has the keyboard in the app in front, when it is one of
  // Windows' own, as in Notepad: its handle, and whether it is the newer kind.
  // Otherwise null.
  function editBox() {
    const info = Buffer.alloc(72); // GUITHREADINFO
    info.writeUInt32LE(72);
    if (!threadInfo(0, info)) return null; // 0: the thread in front.
    const box = info.readBigUInt64LE(16);
    const name = Buffer.alloc(64);
    const length = box && classAt(box, name, 32);
    const kind = /^(?:Edit|(RichEdit)\w*)$/i.exec(
      name.toString("utf16le", 0, length ? length * 2 : 0),
    );
    return kind && { box, rich: !!kind[1] };
  }
  // Physical coordinates in the virtual desktop, including negative origins.
  function boundsOf(window) {
    const box = Buffer.alloc(16);
    if (!rect(window, box)) return null;
    const [x, y, right, bottom] = [0, 4, 8, 12].map((at) =>
      box.readInt32LE(at),
    );
    return { x, y, width: right - x, height: bottom - y };
  }
  function classNamed(window, pattern) {
    const name = Buffer.alloc(64);
    const length = classOf(window, name, 32);
    return pattern.test(name.toString("utf16le", 0, length * 2));
  }
  // The taskbar has the keyboard for a moment while it moves between apps.
  const passing = (window) =>
    classNamed(window, /^Shell_(?:Secondary)?TrayWnd$/);
  return {
    active,
    fullScreen,
    // An app in front that fills its screen (2), an exclusive game (3) or a
    // presentation (4), whatever it is drawn with.
    fullScreenApp,
    // The same as Windows says it, whatever is in front.
    screenBusy,
    // desktop, appOf, windowsOf and bringForward.
    ...windowsNow,
    // `changed(true)` when Windows says that a full-screen app opened, which
    // the caller has to check with fullScreenApp(), and `changed(false)` when
    // the last one closed. Returns how to end it, or null when Windows refuses. A
    // taskbar that starts again has forgotten the window, and says so.
    watchFullScreen(win, changed) {
      const id = 0x8000 + 0x4ae; // WM_APP and up are the app's own.
      const handle = win.getNativeWindowHandle();
      win.hookWindowMessage(id, (wParam, lParam) => {
        if (wParam.readUInt32LE(0) === 2) changed(lParam.readUInt32LE(0) !== 0); // ABN_FULLSCREENAPP
      });
      if (!shellBar(0, handle, id)) return null; // ABM_NEW
      win.hookWindowMessage(messageOf("TaskbarCreated"), () => {
        shellBar(0, handle, id);
        changed(screenBusy());
      });
      return () => shellBar(1, handle); // ABM_REMOVE
    },
    powerStatus,
    // `changed()` when Windows says that the charger came or went, or that the
    // battery has another percentage, so nothing has to look for it. Returns
    // how to end it, or null when Windows refuses.
    watchPower(win, changed) {
      const register = lib.func(
        "void * __stdcall RegisterPowerSettingNotification(void *, void *, uint32_t)",
      );
      const end = lib.func(
        "int __stdcall UnregisterPowerSettingNotification(void *)",
      );
      const window = ffi.decode(win.getNativeWindowHandle(), "void *");
      // GUID_BATTERY_PERCENTAGE_REMAINING
      const what = Buffer.from("4180ada75ab4ae4c87a3eecbb468a9e1", "hex");
      const watch = register(window, what, 0);
      if (!watch) return null;
      win.hookWindowMessage(0x218, () => changed()); // WM_POWERBROADCAST
      return () => {
        end(watch);
        if (!win.isDestroyed()) win.unhookWindowMessage(0x218);
      };
    },
    // Whether a click gives this window the keyboard (WS_EX_NOACTIVATE).
    // Electron's setFocusable() also moves the keyboard and the taskbar button.
    activates(handle, on) {
      const window = ffi.decode(handle, "void *");
      const style = Number(styleOf(window, -20));
      setStyle(window, -20, on ? style & ~0x08000000 : style | 0x08000000);
    },
    foregroundBounds(window = active()) {
      const bounds = window && !passing(window) ? boundsOf(window) : null;
      return active() === window ? bounds : null;
    },
    // Where one of Aether's own windows is. Electron's own answer can be two
    // pixels wider than the window when the scale isn't whole.
    windowBounds: (handle) => boundsOf(ffi.decode(handle, "void *")),
    // The window right behind Aether's own, and where it is.
    behindOwn() {
      const window = nextWindow();
      return window ? { window, bounds: boundsOf(window) } : null;
    },
    // Only the desktop is in front. Its window is as large as the display.
    bareDesktop: (window) => classNamed(window, /^(?:Progman|WorkerW)$/),
    // Reads what is behind the open bar (app/behind.js).
    strip: () => createStrip(ffi),
    focus,
    passing,
    // Minimise, maximise or restore the window that has the keyboard. The
    // caller has just checked that it is the one the person came from.
    showWindow(command) {
      const window = active();
      if (!window || passing(window))
        throw Error("Paused · The target changed. Ask again.");
      if (!show(window, command))
        throw Error("Windows blocked input to this window.");
    },
    typing: () => keyboard.holding().length > 0,
    pressing: () => [1, 2, 4].some((button) => held(button) < 0),
    clicks: () => held.clicks(),
    strokes,
    jumps,
    // The window at a point in physical pixels, as `active` would name it.
    windowAt({ x, y }) {
      const point = Buffer.alloc(8);
      point.writeInt32LE(x);
      point.writeInt32LE(y, 4);
      const window = under(point.readBigInt64LE());
      return window && ancestor(window, 2); // GA_ROOT
    },
    // Whether this window is still there.
    exists: (window) => !!exists(window),
    enterHeld: () => held(13) < 0,
    escapeHeld: () => held(27) < 0,
    heldKeys: keyboard.holding,
    // The number Windows gives the main display, or null if that's unclear.
    // Chromium numbers the screens it captures in the same order.
    primaryScreen() {
      const main = [];
      for (let i = 0; i < 64; i++) {
        const info = Buffer.alloc(840); // DISPLAY_DEVICEW
        info.writeUInt32LE(info.length);
        if (!device(null, i, info, 0)) break;
        // Switched on (1) and main (4).
        if ((info.readUInt32LE(324) & 5) === 5) main.push(i);
      }
      return main.length === 1 ? main[0] : null;
    },
    // Did Windows agree to leave this window out of pictures of the screen?
    leftOut(handle) {
      const value = [0];
      return (
        !!affinity(ffi.decode(handle, "void *"), value) && value[0] === 0x11
      );
    },
    waitForApprovalRelease: (options) =>
      waitForApprovalRelease(held, { look: keyboard.holding, ...options }),
    waitForEnterRelease: (options) =>
      waitForEnterRelease(held, { look: keyboard.holding, ...options }),
    move: (p) => {
      if (!move(p.x, p.y)) throw Error("Windows could not move the pointer.");
    },
    // Keep the pointer on one spot for a moment. A click goes wherever it is
    // when the app gets to it, and a hand on the mouse would move that.
    pin({ x, y }) {
      const area = Buffer.alloc(16);
      [x, y, x + 1, y + 1].forEach((v, i) => area.writeInt32LE(v, i * 4));
      clip(area);
    },
    unpin: () => clip(null),
    // The click also carries its own position.
    click(p, button, count) {
      const flag = button === "right" ? 8 : 2;
      const area = [76, 77, 78, 79].map((index) => metric(index));
      const events = windowsClick(p, area, flag, count);
      const size = events.length / 40;
      const taken = send(size, events, 40);
      if (taken !== size) {
        // The move, then presses and releases in turn: an even count ends
        // on a press.
        if (taken >= 2 && taken % 2 === 0) buttons.add(flag);
        throw Error("Windows blocked input to this window.");
      }
    },
    releaseHeld() {
      for (const [id, [code, unicode]] of [...pressed].reverse()) {
        pressed.delete(id);
        try {
          key(code, false, unicode);
        } catch {
          // Windows refused. Nothing else can let go of it.
        }
      }
      for (const flag of buttons) {
        const up = Buffer.alloc(40); // A mouse event: type 0.
        up.writeUInt32LE(flag * 2, 20);
        send(1, up, 40);
      }
      buttons.clear();
    },
    scroll: (dy) => mouse(2048, 0, 0, -dy >>> 0, 0),
    key: (code, down) => key(code, down),
    // Windows keeps one place for a character that comes without a key, and the
    // new Notepad looks there late when the PC is busy: “one two three” arrived
    // as “nne two three”. It looks at Shift late too, so real keys are no better,
    // and it drops a line break. So Windows' own text boxes get each character as
    // a message of its own, which can't be mixed up.
    type(value) {
      const found = editBox();
      if (found) {
        for (let i = 0; i < value.length; i++) {
          const line = value[i] === "\n";
          // WM_CHAR. The newer kind makes a line of the Return key instead:
          // WM_KEYDOWN and WM_KEYUP.
          const messages =
            line && found.rich
              ? [
                  [0x100, 13, 0x1c0001],
                  [0x101, 13, 0xc01c0001],
                ]
              : [[0x102, line ? 13 : value.charCodeAt(i), 1]];
          for (const message of messages)
            if (!post(found.box, ...message))
              throw Error("Windows blocked input to this window.");
        }
        return;
      }
      for (let i = 0; i < value.length; i++)
        for (const down of [true, false]) key(value.charCodeAt(i), down, true);
    },
  };
}
const driver = mac ? quartz() : windows();
function pressSystem(name) {
  const mapped = system[mac ? "darwin" : "win32"][name];
  if (mapped === undefined) throw Error(unavailable);
  if (typeof mapped === "string") return driver.press(mapped);
  if (typeof mapped === "object") return driver.showWindow(mapped.show);
  driver.key(mapped, true, 0);
  driver.key(mapped, false, 0);
}
driver.press = (value) => {
  const name = normalizeShortcut(value);
  if (systemKeys.includes(name)) return pressSystem(name);
  const chord = name.split("+");
  const modifiers = {
    primary: 1 << 20,
    meta: 1 << 20,
    shift: 1 << 17,
    ctrl: 1 << 18,
    alt: 1 << 19,
  };
  if (
    chord.length > 5 ||
    chord.some(
      (k, i) =>
        !Object.hasOwn(keys, k) ||
        (i < chord.length - 1 && !Object.hasOwn(modifiers, k)),
    )
  )
    throw Error("Unsupported shortcut");
  let mask = 0;
  const held = [];
  try {
    for (const k of chord) {
      mask |= modifiers[k] || 0;
      driver.key(keys[k][mac ? 0 : 1], true, mask);
      held.unshift(k);
    }
  } finally {
    for (const k of held) {
      mask &= ~(modifiers[k] || 0);
      driver.key(keys[k][mac ? 0 : 1], false, mask);
    }
  }
};
module.exports = driver;
