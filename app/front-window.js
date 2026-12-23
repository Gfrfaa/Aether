// Which windows are on the screen, for Windows: what fills it (PRODUCT.md
// ORB-5), which app a window belongs to and where the app is that a task works
// in (LEASE-9). app/native.js adds these to its driver. They read a window's
// class, style, place and program, never its title or what is in it. Only
// bringForward() changes anything, and it needs the input lease.
const { programs } = require("./commands");

// The programs of apps that only Windows opens (app/windows-apps.js).
const windowsOnly = {
  edge: "msedge.exe",
  word: "winword.exe",
  excel: "excel.exe",
  vscode: "code.exe",
  whatsapp: "whatsapp.root.exe",
  teams: "ms-teams.exe",
  discord: "discord.exe",
};
// The program whose window is there afterwards, where another one starts it.
const becomes = {
  "calc.exe": "calculatorapp.exe",
  "ms-settings:": "systemsettings.exe",
  "spotify:": "spotify.exe",
  "slack:": "slack.exe",
};
// The program behind an app Aether can open, or null when nobody can tell.
// Folder windows share theirs with the desktop, so they have none here.
function programOf(name) {
  const target = Object.hasOwn(windowsOnly, name)
    ? windowsOnly[name]
    : Object.hasOwn(programs, name)
      ? programs[name][1]
      : "";
  const file = becomes[target] ?? target;
  return /\.exe$/.test(file) && file !== "explorer.exe" ? file : null;
}
const known = [...Object.keys(windowsOnly), ...Object.keys(programs)];
const spelled = {
  edge: "Microsoft Edge",
  vscode: "VS Code",
  whatsapp: "WhatsApp",
};
// What to call the app a program belongs to: Aether's own name for it, or the
// name of its file.
function appLabel(file) {
  if (typeof file !== "string" || !file) return "";
  const name =
    known.findLast((name) => programOf(name) === file) ??
    file.replace(/\.exe$/, "");
  return spelled[name] ?? name.replace(/^\w/, (c) => c.toUpperCase());
}
// Whether the person's own words name the app this program belongs to.
function namesApp(words, file) {
  const said =
    " " +
    String(words)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ") +
    " ";
  return known.some(
    (name) =>
      programOf(name) === file &&
      [name, (spelled[name] ?? name).toLowerCase()].some((one) =>
        said.includes(" " + one + " "),
      ),
  );
}

// `user` is user32.dll. Everything else is bound on first use, so a missing
// function can't stop input from loading.
function windowReads(ffi, user, { own = process.pid } = {}) {
  const bound = new Map();
  const call = (signature, library) => {
    if (!bound.has(signature))
      bound.set(
        signature,
        (library ? ffi.load(library) : user).func(signature),
      );
    return bound.get(signature);
  };
  const active = () => call("void *GetForegroundWindow()")();
  const styleOf = (window) =>
    Number(call("intptr_t GetWindowLongPtrW(void *, int)")(window, -20));
  function classOf(window) {
    const name = Buffer.alloc(128);
    const length = call("int GetClassNameW(void *, void *, int)")(
      window,
      name,
      64,
    );
    return name.toString("utf16le", 0, length * 2);
  }
  function ownerOf(window) {
    const pid = [0];
    call("uint32_t GetWindowThreadProcessId(void *, _Out_ uint32_t *)")(
      window,
      pid,
    );
    return pid[0];
  }
  function fileOf(pid) {
    const open = call(
      "void *OpenProcess(uint32_t, int, uint32_t)",
      "kernel32.dll",
    );
    const close = call("int CloseHandle(void *)", "kernel32.dll");
    const image = call(
      "int QueryFullProcessImageNameW(void *, uint32_t, void *, _Inout_ uint32_t *)",
      "kernel32.dll",
    );
    const process = pid && open(0x1000, 0, pid);
    if (!process) return "";
    try {
      const path = Buffer.alloc(2048);
      const size = [1024];
      if (!image(process, 0, path, size)) return "";
      return path
        .toString("utf16le", 0, size[0] * 2)
        .split("\\")
        .at(-1)
        .toLowerCase();
    } finally {
      close(process);
    }
  }
  // The desktop with its icons.
  const desktop = (window) => /^(?:Progman|WorkerW)$/.test(classOf(window));
  // The program a window belongs to, such as "notepad.exe". Windows puts the
  // window of a Store app in a frame of its own, so look inside that.
  function appOf(window) {
    if (!window) return "";
    const file = fileOf(ownerOf(window));
    if (file !== "applicationframehost.exe") return file;
    const inner = call(
      "void *FindWindowExW(void *, void *, str16, const void *)",
    )(window, null, "Windows.UI.Core.CoreWindow", null);
    return (inner && fileOf(ownerOf(inner))) || file;
  }
  // The main windows of a program, the one used last first.
  function windowsOf(file) {
    const found = [];
    const next = call("void *GetWindow(void *, uint32_t)");
    const visible = call("int IsWindowVisible(void *)");
    const cloaked = call(
      "int32_t DwmGetWindowAttribute(void *, uint32_t, _Out_ uint32_t *, uint32_t)",
      "dwmapi.dll",
    );
    let window = call("void *GetTopWindow(void *)")(null);
    for (let i = 0; window && i < 5000; i++, window = next(window, 2)) {
      // An owned window is a dialog; a tool window has no place in Alt + Tab.
      if (!visible(window) || next(window, 4) || styleOf(window) & 0xa0)
        continue;
      const hidden = [0];
      if (cloaked(window, 14, hidden, 4) === 0 && hidden[0]) continue;
      if (ownerOf(window) !== own && appOf(window) === file) found.push(window);
    }
    return found;
  }
  // The window right behind Aether's own ones, a dialog too, or null. Not one
  // that only lies over the screen, lets clicks through or never gets the
  // keyboard, and not the taskbar.
  function nextWindow() {
    const next = call("void *GetWindow(void *, uint32_t)");
    const visible = call("int IsWindowVisible(void *)");
    const minimized = call("int IsIconic(void *)");
    const cloaked = call(
      "int32_t DwmGetWindowAttribute(void *, uint32_t, _Out_ uint32_t *, uint32_t)",
      "dwmapi.dll",
    );
    let window = call("void *GetTopWindow(void *)")(null);
    for (let i = 0; window && i < 5000; i++, window = next(window, 2)) {
      if (!visible(window) || minimized(window)) continue;
      if (styleOf(window) & 0x080000a0 || ownerOf(window) === own) continue;
      const hidden = [0];
      if (cloaked(window, 14, hidden, 4) === 0 && hidden[0]) continue;
      if (!/^Shell_(?:Secondary)?TrayWnd$/.test(classOf(window))) return window;
    }
    return null;
  }
  // Whether the window in front covers its whole display. Windows also says
  // “busy” for a window that only lies over the screen and lets every click
  // through, such as a crosshair (L11).
  // shortcut: a maximized window with a hidden taskbar covers it too, change
  // this when somebody misses the orb there.
  function coversDisplay() {
    const window = active();
    if (!window || ownerOf(window) === own || desktop(window)) return false;
    if (styleOf(window) & 0x20) return false; // WS_EX_TRANSPARENT
    const box = Buffer.alloc(16);
    const info = Buffer.alloc(40); // MONITORINFO
    info.writeUInt32LE(40);
    const display = call("void *MonitorFromWindow(void *, uint32_t)")(
      window,
      2,
    );
    if (
      !call("int GetWindowRect(void *, void *)")(window, box) ||
      !call("int GetMonitorInfoW(void *, void *)")(display, info)
    )
      return false;
    const at = (from, i) => from.readInt32LE(i * 4);
    return (
      at(box, 0) <= at(info, 1) &&
      at(box, 1) <= at(info, 2) &&
      at(box, 2) >= at(info, 3) &&
      at(box, 3) >= at(info, 4)
    );
  }
  // Puts a window in front. Windows lets only the program that sent the last
  // input do that, so an empty mouse event goes first: no move and no button.
  // Windows can still refuse. The caller looks at what is in front afterwards.
  function bringForward(window) {
    if (call("int IsIconic(void *)")(window))
      call("int ShowWindowAsync(void *, int)")(window, 9); // SW_RESTORE
    call("uint32_t SendInput(uint32_t, const void *, int)")(
      1,
      Buffer.alloc(40),
      40,
    );
    return !!call("int SetForegroundWindow(void *)")(window);
  }
  return {
    desktop,
    appOf,
    windowsOf,
    nextWindow,
    coversDisplay,
    bringForward,
  };
}

module.exports = { windowReads, programOf, appLabel, namesApp };
