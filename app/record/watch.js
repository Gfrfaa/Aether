const { spawn } = require("node:child_process");
const { cleanName } = require("../controls/map");

// The recording helper (Phase 8A, PRODUCT.md LEARN-1 to LEARN-9). The same
// style as the UI Automation helper in ../controls/windows.js and the device
// helper in ../controls/device.js: Windows PowerShell started with a constant
// script and a minimal environment, one JSON line per message, an allow-list
// of request kinds checked on both sides. It is a third instance, started only
// for a recording the person asked for and ended with it, so watching never
// delays the answers input deadlines depend on.
//
// What it watches: the first window the person brings to the front after
// asking (never SkyFall's own), and the process tree of the program that owns
// it. Everything is filtered inside the helper before a line is written:
//
// - Only UI Automation focus, invoke, selection and window opened and closed
//   events from that process tree. Anything from another process is dropped.
// - A control's own Name is sent only for buttons, links, check boxes, radio
//   buttons, menus and menu items. A text field's, document's, combo box's,
//   list's, list item's or tree item's own Name is often its contents (a file
//   name, a mail subject), so theirs comes only from the element that labels
//   it, or is empty. A tab's is a page or file title, so it has none. A
//   window's title is never read.
// - Typing is one "typed" line naming the field's kind and label. The value
//   and text are never read: the change handlers don't open their event
//   arguments, and no text or value pattern is ever asked for its contents.
// - A password field with focus is one "password" line, and nothing about it.
// - Which program is in front is sent as its file name ("keepass.exe") so the
//   session can pause for an excluded app, UAC or sign-in. Never a path.
// - No screen pixels, no keyboard hook, no clipboard.
//
// The script is entirely constant. Only requestLine() lines travel over stdin:
// "watch" with SkyFall's own process id, and "end". Nothing in a request is
// ever run, loaded or used as a path.
const script = String.raw`
$ErrorActionPreference = 'Stop'
$wpf = [IO.Path]::Combine([Runtime.InteropServices.RuntimeEnvironment]::GetRuntimeDirectory(), 'WPF')
$references = foreach ($lib in 'WindowsBase', 'UIAutomationTypes', 'UIAutomationClient') {
  $file = [IO.Path]::Combine($wpf, $lib + '.dll')
  [void][Reflection.Assembly]::LoadFrom($file)
  $file
}
Import-Module -Name ([IO.Path]::Combine($PSHOME, 'Modules', 'Microsoft.PowerShell.Utility', 'Microsoft.PowerShell.Utility.psd1'))
Add-Type -ReferencedAssemblies $references -TypeDefinition @'
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Automation;

public static class Lines {
  static readonly object gate = new object();
  static readonly StreamWriter writer = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));

  static string Quote(string text) {
    var b = new StringBuilder("\"");
    foreach (char c in text) {
      if (c == '"' || c == '\\') { b.Append('\\'); b.Append(c); }
      else if (c < ' ' || c > '~') b.Append("\\u").Append(((int)c).ToString("x4"));
      else b.Append(c);
    }
    return b.Append('"').ToString();
  }

  // One flat object of strings, whole numbers, booleans and nulls.
  public static void Send(params object[] pairs) {
    var b = new StringBuilder("{");
    for (int i = 0; i + 1 < pairs.Length; i += 2) {
      if (i > 0) b.Append(',');
      b.Append(Quote((string)pairs[i])).Append(':');
      object v = pairs[i + 1];
      if (v == null) b.Append("null");
      else if (v is bool) b.Append((bool)v ? "true" : "false");
      else if (v is int) b.Append(((int)v).ToString(System.Globalization.CultureInfo.InvariantCulture));
      else b.Append(Quote((string)v));
    }
    b.Append('}');
    lock (gate) { writer.WriteLine(b.ToString()); writer.Flush(); }
  }
}

public static class Watcher {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr window, out int pid);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(int access, bool inherit, int pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
  static extern bool QueryFullProcessImageNameW(IntPtr process, int flags, StringBuilder name, ref int size);
  [DllImport("kernel32.dll")] static extern IntPtr CreateToolhelp32Snapshot(int flags, int pid);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32FirstW(IntPtr snap, ref Entry entry);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32NextW(IntPtr snap, ref Entry entry);

  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct Entry {
    public int size, usage, pid;
    public IntPtr heap;
    public int module, threads, parent, priority, flags;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string file;
  }

  static int self, root;
  static readonly HashSet<int> tree = new HashSet<int>();
  static readonly Dictionary<int, long> outside = new Dictionary<int, long>();
  static readonly Dictionary<string, int> windows = new Dictionary<string, int>();
  static readonly BlockingCollection<Action> work = new BlockingCollection<Action>(256);
  static Timer front;
  static Thread worker;
  static int lastFront = -1;
  static bool password;
  static AutomationElement field;
  static string fieldRole, fieldName;
  static long typedAt;
  static AutomationPropertyChangedEventHandler valueChanged;
  static AutomationEventHandler textChanged;
  static volatile bool ended;

  static long Now() { return Environment.TickCount & 0x7fffffff; }

  // The program's file name only, lower case, never its folder.
  static string Program(int pid) {
    IntPtr process = OpenProcess(0x1000, false, pid);
    if (process == IntPtr.Zero) return null;
    try {
      var name = new StringBuilder(1024);
      int size = name.Capacity;
      if (!QueryFullProcessImageNameW(process, 0, name, ref size)) return null;
      string file = Path.GetFileName(name.ToString(0, size)).ToLowerInvariant();
      return file.Length > 0 && file.Length <= 128 ? file : null;
    } finally { CloseHandle(process); }
  }

  static int Owner(IntPtr window) {
    int pid = 0;
    if (window == IntPtr.Zero) return 0;
    GetWindowThreadProcessId(window, out pid);
    return pid;
  }

  // Waits for the person to bring a window that isn't SkyFall's to the front.
  public static int Choose(int me, int waitMs) {
    self = me;
    long until = Now() + waitMs;
    while (Now() < until) {
      int pid = Owner(GetForegroundWindow());
      if (pid > 0 && pid != self) return pid;
      Thread.Sleep(100);
    }
    return 0;
  }

  public static string Name(int pid) { return Program(pid); }

  // Whether a process is the watched program or started from it. A process
  // seen outside the tree is asked about again after five seconds at most.
  static bool Inside(int pid) {
    if (pid <= 0 || pid == self) return false;
    if (tree.Contains(pid)) return true;
    long seen;
    if (outside.TryGetValue(pid, out seen) && Now() - seen < 5000) return false;
    var parents = new Dictionary<int, int>();
    IntPtr snap = CreateToolhelp32Snapshot(2, 0);
    if (snap == IntPtr.Zero || snap == new IntPtr(-1)) return false;
    try {
      var entry = new Entry();
      entry.size = Marshal.SizeOf(typeof(Entry));
      for (bool more = Process32FirstW(snap, ref entry); more; more = Process32NextW(snap, ref entry))
        parents[entry.pid] = entry.parent;
    } finally { CloseHandle(snap); }
    int at = pid;
    for (int depth = 0; depth < 16 && parents.ContainsKey(at); depth++) {
      at = parents[at];
      if (at == self || at <= 0) break;
      if (tree.Contains(at)) {
        tree.Add(pid);
        Lines.Send("event", "tree", "pid", pid);
        return true;
      }
    }
    outside[pid] = Now();
    return false;
  }

  // A fixed word for the kind of control, or null for kinds left out.
  static string Role(ControlType type) {
    if (type == ControlType.Button || type == ControlType.SplitButton) return "button";
    if (type == ControlType.Hyperlink) return "link";
    if (type == ControlType.TabItem) return "tab";
    if (type == ControlType.CheckBox) return "checkbox";
    if (type == ControlType.RadioButton) return "radio";
    if (type == ControlType.MenuItem) return "menuitem";
    if (type == ControlType.Menu || type == ControlType.MenuBar) return "menu";
    if (type == ControlType.Edit) return "edit";
    if (type == ControlType.Document) return "document";
    if (type == ControlType.ComboBox) return "combobox";
    if (type == ControlType.List || type == ControlType.DataGrid) return "list";
    if (type == ControlType.ListItem || type == ControlType.DataItem) return "listitem";
    if (type == ControlType.Tree) return "tree";
    if (type == ControlType.TreeItem) return "treeitem";
    if (type == ControlType.Window) return "window";
    if (type == ControlType.ToolBar) return "toolbar";
    return "other";
  }

  static bool OwnName(string role) {
    return role == "button" || role == "link" || role == "checkbox" ||
      role == "radio" || role == "menuitem" || role == "menu";
  }

  static string Short(string text) {
    if (String.IsNullOrWhiteSpace(text)) return "";
    text = text.Trim();
    return text.Length > 96 ? "" : text;
  }

  // A button's own short name; a field's only from what labels it; a
  // window's never.
  static string Label(AutomationElement element, string role) {
    try {
      if (OwnName(role)) return Short(element.Current.Name);
      if (role == "window" || role == "other" || role == "toolbar") return "";
      AutomationElement by = element.Current.LabeledBy;
      return by == null ? "" : Short(by.Current.Name);
    } catch (Exception) { return ""; }
  }

  // A developer's id for buttons and their like; nothing for anything whose
  // id may be made from its contents.
  static string Id(AutomationElement element, string role) {
    if (!OwnName(role)) return "";
    try {
      string id = element.Current.AutomationId ?? "";
      if (id.Length > 64) return "";
      foreach (char c in id)
        if (!(Char.IsLetterOrDigit(c) && c < 128) && c != '_' && c != '.' && c != '-') return "";
      return id;
    } catch (Exception) { return ""; }
  }

  static void Control(string kind, AutomationElement element) {
    if (element == null) return;
    int pid;
    bool secret;
    ControlType type;
    try {
      var current = element.Current;
      pid = current.ProcessId;
      secret = current.IsPassword;
      type = current.ControlType;
    } catch (Exception) { return; }
    if (!Inside(pid)) return;
    if (kind == "focus") Follow(null, null, null);
    if (secret) {
      if (kind == "focus" && !password) { password = true; Lines.Send("event", "password", "on", true); }
      return;
    }
    if (kind == "focus" && password) { password = false; Lines.Send("event", "password", "on", false); }
    if (password) return;
    string role = Role(type);
    string name = Label(element, role);
    if (kind == "opened") {
      bool modal = false;
      try {
        object pattern;
        if (element.TryGetCurrentPattern(WindowPattern.Pattern, out pattern))
          modal = ((WindowPattern)pattern).Current.IsModal;
        windows[String.Join(".", element.GetRuntimeId())] = pid;
      } catch (Exception) {}
      Lines.Send("event", "opened", "pid", pid, "role", modal ? "dialog" : "window");
      return;
    }
    Lines.Send("event", kind, "pid", pid, "role", role, "name", name, "auto", Id(element, role));
    if (kind == "focus" && (role == "edit" || role == "document" || role == "combobox"))
      Follow(element, role, name);
  }

  // Notices changes in the focused field without reading them: the handlers
  // below never open their event arguments.
  static void Follow(AutomationElement element, string role, string name) {
    if (field != null) {
      try { Automation.RemoveAutomationPropertyChangedEventHandler(field, valueChanged); } catch (Exception) {}
      try { Automation.RemoveAutomationEventHandler(TextPattern.TextChangedEvent, field, textChanged); } catch (Exception) {}
    }
    field = element;
    fieldRole = role;
    fieldName = name;
    if (element == null) return;
    int pid = 0;
    try { pid = element.Current.ProcessId; } catch (Exception) { field = null; return; }
    AutomationElement watched = element;
    valueChanged = (s, e) => Post(() => Typed(watched, pid));
    textChanged = (s, e) => Post(() => Typed(watched, pid));
    try { Automation.AddAutomationPropertyChangedEventHandler(element, TreeScope.Element, valueChanged, ValuePattern.ValueProperty); } catch (Exception) {}
    try { Automation.AddAutomationEventHandler(TextPattern.TextChangedEvent, element, TreeScope.Element, textChanged); } catch (Exception) {}
  }

  static void Typed(AutomationElement element, int pid) {
    if (password || element != field || Now() - typedAt < 1000) return;
    typedAt = Now();
    Lines.Send("event", "typed", "pid", pid, "role", fieldRole, "name", fieldName);
  }

  static void Closed(WindowClosedEventArgs e) {
    string key = String.Join(".", e.GetRuntimeId());
    int pid;
    if (!windows.TryGetValue(key, out pid)) return;
    windows.Remove(key);
    Lines.Send("event", "closed", "pid", pid, "role", "window");
  }

  static void Front() {
    int pid = Owner(GetForegroundWindow());
    if (pid == lastFront) return;
    lastFront = pid;
    if (pid == self) { Lines.Send("event", "front", "app", "skyfall", "inside", false); return; }
    bool inside = Inside(pid);
    Lines.Send("event", "front", "app", pid > 0 ? Program(pid) : null, "inside", inside);
  }

  static void Post(Action job) {
    if (!ended) work.TryAdd(job);
  }

  public static void Start(int pid) {
    root = pid;
    tree.Add(pid);
    worker = new Thread(() => {
      foreach (var job in work.GetConsumingEnumerable()) {
        try { job(); } catch (Exception) {}
      }
    });
    worker.IsBackground = true;
    worker.Start();
    var top = AutomationElement.RootElement;
    Automation.AddAutomationFocusChangedEventHandler((s, e) => Post(() => Control("focus", s as AutomationElement)));
    Automation.AddAutomationEventHandler(InvokePattern.InvokedEvent, top, TreeScope.Descendants,
      (s, e) => Post(() => Control("invoke", s as AutomationElement)));
    Automation.AddAutomationEventHandler(SelectionItemPattern.ElementSelectedEvent, top, TreeScope.Descendants,
      (s, e) => Post(() => Control("select", s as AutomationElement)));
    Automation.AddAutomationEventHandler(WindowPattern.WindowOpenedEvent, top, TreeScope.Subtree,
      (s, e) => Post(() => Control("opened", s as AutomationElement)));
    Automation.AddAutomationEventHandler(WindowPattern.WindowClosedEvent, top, TreeScope.Subtree, (s, e) => {
      var closed = e as WindowClosedEventArgs;
      if (closed != null) Post(() => Closed(closed));
    });
    front = new Timer(_ => Post(Front), null, 0, 250);
  }

  public static void Stop() {
    ended = true;
    if (front != null) front.Dispose();
    try { Automation.RemoveAllEventHandlers(); } catch (Exception) {}
    work.CompleteAdding();
  }
}
'@
function Test-Number($value, [long]$least, [long]$most) {
  return ($value -is [int] -or $value -is [long]) -and $value -ge $least -and $value -le $most
}
# Only "watch" with SkyFall's own process id, then only "end".
function Test-Request($value, [string]$kind) {
  if ($value -isnot [Management.Automation.PSCustomObject]) { return $false }
  if (!(Test-Number $value.id 1 2147483647) -or $value.kind -cne $kind) { return $false }
  $fields = 'id', 'kind'
  if ($kind -ceq 'watch') { $fields = 'id', 'kind', 'self' }
  $names = @($value.PSObject.Properties | ForEach-Object { $_.Name })
  if ($names.Count -ne $fields.Count) { return $false }
  foreach ($name in $names) { if ($fields -cnotcontains $name) { return $false } }
  return ($kind -ceq 'end') -or (Test-Number $value.self 1 2147483647)
}
function Read-Request([string]$text) {
  $value = $null
  try { if ($null -ne $text -and $text.Length -le 256) { $value = ConvertFrom-Json -InputObject $text } } catch { $value = $null }
  return ,$value
}
[Lines]::Send('ready', $true)
$request = Read-Request ([Console]::ReadLine())
if (!(Test-Request $request 'watch')) { exit 0 }
$id = [int]($request.id)
$pid0 = [Watcher]::Choose([int]($request.self), 30000)
if ($pid0 -le 0) { [Lines]::Send('id', $id, 'watching', $false); exit 0 }
[Lines]::Send('id', $id, 'watching', $true, 'pid', $pid0, 'app', [Watcher]::Name($pid0))
[Watcher]::Start($pid0)
while ($true) {
  $line = [Console]::ReadLine()
  if ($null -eq $line) { break }
  if (Test-Request (Read-Request $line) 'end') { break }
}
[Watcher]::Stop()
exit 0
`;

const most = 2 ** 31 - 1;
const whole = (n, least, top) =>
  Number.isSafeInteger(n) && n >= least && n <= top;
const plain = (value) =>
  !!value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.getPrototypeOf(value) === Object.prototype;
function exactly(value, keys) {
  if (!plain(value)) return false;
  const names = Object.keys(value);
  return names.length === keys.length && names.every((k) => keys.includes(k));
}

// The only lines the helper is ever sent.
function requestLine(request) {
  if (exactly(request, ["id", "kind", "self"]))
    return request.kind === "watch" &&
      whole(request.id, 1, most) &&
      whole(request.self, 1, most)
      ? JSON.stringify(request) + "\n"
      : null;
  if (exactly(request, ["id", "kind"]))
    return request.kind === "end" && whole(request.id, 1, most)
      ? JSON.stringify(request) + "\n"
      : null;
  return null;
}

// Kinds of control, as the helper names them.
const roles = Object.freeze([
  "button",
  "link",
  "tab",
  "checkbox",
  "radio",
  "menuitem",
  "menu",
  "edit",
  "document",
  "combobox",
  "list",
  "listitem",
  "tree",
  "treeitem",
  "window",
  "toolbar",
  "other",
]);
// The kinds that keep their own short name. Every other kind's name may only
// come from what labels it, so it is checked harder below.
const named = new Set([
  "button",
  "link",
  "checkbox",
  "radio",
  "menuitem",
  "menu",
]);
const fields = new Set(["edit", "document", "combobox"]);
// A program file name, as exclusions.js names programs on Windows.
const program = /^[\p{L}\p{N}_][\p{L}\p{M}\p{N} ._()+-]{0,123}\.exe$/u;
const autoId = /^[A-Za-z0-9_.-]{0,64}$/;
// Names that look like a file, a folder, an address or a drive: never kept,
// whatever kind of control said them.
const looksLikePlace = /[\\/]|^[a-z]:|:\/\/|\.[a-z0-9]{1,5}$|^~|%[a-z]+%/iu;

// A control's name, or "" when it can't be kept: too long, secret-shaped (the
// map's cleanName rule), or looking like a file or an address.
function safeName(name) {
  const clean = cleanName(name);
  return clean && !looksLikePlace.test(clean) ? clean : "";
}

// One line from the helper, checked, as the session may keep it, or null.
// Every kind has an exact set of keys: a line with any other (text, value,
// title, keys, path, url) is refused whole, never trimmed.
const shapes = {
  focus: ["event", "pid", "role", "name", "auto"],
  invoke: ["event", "pid", "role", "name", "auto"],
  select: ["event", "pid", "role", "name", "auto"],
  typed: ["event", "pid", "role", "name"],
  opened: ["event", "pid", "role"],
  closed: ["event", "pid", "role"],
  tree: ["event", "pid"],
  front: ["event", "app", "inside"],
  password: ["event", "on"],
};
function eventData(value) {
  if (!plain(value) || typeof value.event !== "string") return null;
  if (!Object.hasOwn(shapes, value.event)) return null;
  if (!exactly(value, shapes[value.event])) return null;
  const kind = value.event;
  if (kind === "password")
    return typeof value.on === "boolean" ? { event: kind, on: value.on } : null;
  if (kind === "front") {
    const { app, inside } = value;
    if (typeof inside !== "boolean") return null;
    if (app === null || app === "skyfall")
      return { event: kind, app, inside: false };
    if (typeof app !== "string" || !program.test(app)) return null;
    return { event: kind, app: app.toLowerCase(), inside };
  }
  if (!whole(value.pid, 1, most)) return null;
  if (kind === "tree") return { event: kind, pid: value.pid };
  if (kind === "opened" || kind === "closed")
    return ["window", "dialog"].includes(value.role)
      ? { event: kind, pid: value.pid, role: value.role }
      : null;
  if (!roles.includes(value.role) || typeof value.name !== "string")
    return null;
  if (value.name.length > 96) return null;
  const name = safeName(value.name);
  if (kind === "typed") {
    if (!fields.has(value.role)) return null;
    return { event: kind, pid: value.pid, role: value.role, name };
  }
  if (typeof value.auto !== "string" || !autoId.test(value.auto)) return null;
  // A window or an unknown kind is never named; a field's id is never kept.
  const keepName = named.has(value.role) || fields.has(value.role);
  return {
    event: kind,
    pid: value.pid,
    role: value.role,
    name: keepName ? name : "",
    auto: named.has(value.role) ? value.auto : "",
  };
}

// The helper for one recording. begin() starts it and waits for the person
// to bring the window to watch to the front; events arrive on `onEvent`,
// checked; a line that fails the check goes to `onRefused` and is never
// passed on. end() ends it. One recording, one helper: it is never reused.
function createWatch(
  start = process.platform === "win32" && spawn,
  { startup = 30_000, choose = 35_000 } = {},
) {
  return function open({ self, onEvent, onRefused, onEnd }) {
    let child,
      buffer = "",
      phase = "starting",
      timer,
      settled = false,
      resolveBegin;
    const begun = new Promise((resolve) => (resolveBegin = resolve));
    function settle(value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolveBegin(value);
    }
    function end(cause = "end") {
      if (phase === "ended") return;
      const was = phase;
      phase = "ended";
      clearTimeout(timer);
      settle(null);
      try {
        const line = requestLine({ id: 2, kind: "end" });
        if (child?.stdin?.writable) child.stdin.end(line);
      } catch {}
      try {
        if (child && child.exitCode === null) child.kill();
      } catch {}
      if (was === "watching") onEnd?.(cause);
    }
    function hear(chunk) {
      if (phase === "ended") return;
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      if (buffer.length > 16 * 1024) return end("protocol");
      for (const text of lines) {
        if (phase === "ended") return;
        let value;
        try {
          value = JSON.parse(text);
        } catch {
          return end("protocol");
        }
        if (phase === "starting") {
          if (!exactly(value, ["ready"]) || value.ready !== true)
            return end("protocol");
          phase = "choosing";
          clearTimeout(timer);
          timer = setTimeout(() => end("timeout"), choose);
          timer.unref?.();
          const line = requestLine({ id: 1, kind: "watch", self });
          if (!line) return end("protocol");
          child.stdin.write(line);
          continue;
        }
        if (phase === "choosing") {
          clearTimeout(timer);
          if (exactly(value, ["id", "watching"]) && value.watching === false)
            return end("none");
          const app =
            exactly(value, ["id", "watching", "pid", "app"]) &&
            value.id === 1 &&
            value.watching === true &&
            whole(value.pid, 1, most) &&
            typeof value.app === "string" &&
            program.test(value.app)
              ? { pid: value.pid, app: value.app.toLowerCase() }
              : null;
          if (!app) return end("protocol");
          phase = "watching";
          settle(app);
          continue;
        }
        const checked = eventData(value);
        if (checked) onEvent?.(checked);
        else onRefused?.();
      }
    }
    if (!start || !whole(self, 1, most)) {
      phase = "ended";
      settle(null);
      return { begun, end() {} };
    }
    try {
      child = require("../controls/windows").openHelper(start, script);
    } catch {
      phase = "ended";
      settle(null);
      return { begun, end() {} };
    }
    child.on("error", () => end("error"));
    child.once("close", () => end("exit"));
    child.stdin.on("error", () => end("exit"));
    child.stdout.on("error", () => end("exit"));
    child.stdout.setEncoding("utf8").on("data", hear);
    timer = setTimeout(() => end("timeout"), startup);
    timer.unref?.();
    return { begun, end };
  };
}

module.exports = {
  createWatch,
  eventData,
  requestLine,
  roles,
  safeName,
  script,
};
