const { spawn } = require("node:child_process");
const { win32: path } = require("node:path");
const { cleanName, focusData } = require("./map");

// Windows PowerShell ships with the .NET Framework UI Automation client. Keep
// it out of Electron's UI thread: a single provider call can block indefinitely.
// This entire command is constant. Only requestLine() lines travel over stdin:
// a fixed kind, a PID, a window token, a point and (after verifying the
// response) a fixed "invoke" or "skip". The helper checks them again.
const script = String.raw`
$ErrorActionPreference = 'Stop'
$writer = [IO.StreamWriter]::new([Console]::OpenStandardOutput(), [Text.UTF8Encoding]::new($false))
$writer.AutoFlush = $true
# Use the installed .NET Framework's WPF assemblies directly. A name-only
# Add-Type can spend the entire input deadline searching for a module.
$wpf = [IO.Path]::Combine([Runtime.InteropServices.RuntimeEnvironment]::GetRuntimeDirectory(), 'WPF')
$references = foreach ($lib in 'WindowsBase', 'UIAutomationTypes', 'UIAutomationClient') {
  $file = [IO.Path]::Combine($wpf, $lib + '.dll')
  [void][Reflection.Assembly]::LoadFrom($file)
  $file
}
Import-Module -Name ([IO.Path]::Combine($PSHOME, 'Modules', 'Microsoft.PowerShell.Utility', 'Microsoft.PowerShell.Utility.psd1'))
Add-Type -ReferencedAssemblies $references -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Windows;
using System.Windows.Automation;

public sealed class ControlInfo {
  public string id, role, name;
  public double x, y, width, height;

  public bool Same(ControlInfo other) {
    return other != null && id == other.id && role == other.role && name == other.name &&
      x == other.x && y == other.y && width == other.width && height == other.height;
  }
}

public sealed class Place {
  public string id;
  public double x, y, width, height;

  public static Place From(Rect box) {
    return box.IsEmpty || box.Width < 1 || box.Height < 1 ? null :
      new Place { x = box.X, y = box.Y, width = box.Width, height = box.Height };
  }
}

// One row of the wider map: a fixed kind word, whether it can be used, and
// where it is. A button and its like keep their own short Name, as in the
// plain map. A text field's, combo box's, list's, list item's or scrolling
// area's label comes only from the element that labels it, or is empty,
// because their own Name is often their text: a field's contents, a file
// name, a mail subject. No value, text or selection is ever read here.
public sealed class KindInfo {
  public string id, role, name;
  public bool enabled;
  public double x, y, width, height;
}

// The window's title is never sent. Only whether it has one.
public sealed class WideView {
  public string window;
  public bool hasTitle;
  public List<KindInfo> controls;
}

// Facts about the focused element, for checking a step Aether just took.
// Only a text field's own value is read, never a password box's, only when the
// request says "value: true", and it goes back to Aether alone. Otherwise
// value stays null. v and h are scroll percents, or null. Whether text can be
// typed there is asked without reading any of it.
public sealed class ScrollInfo {
  public object v, h;
}

public sealed class FieldFacts {
  public string id, kind, value;
  public bool enabled, password;
  public ScrollInfo scroll;
  // Where it is, only when somebody can type in it.
  public Place box;
}

public sealed class FieldView {
  public string window;
  public FieldFacts field;
}

public sealed class FocusInfo {
  public string window;
  public Place frame, field;
}

public sealed class ActiveWindow {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr window, out int pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, int flags);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Pixel point);
  struct Pixel { public int x, y; }

  public string window;
  public List<ControlInfo> controls = new List<ControlInfo>();
  readonly IntPtr handle;
  readonly int owner, self;
  readonly AutomationElement root;
  readonly CacheRequest cache = new CacheRequest();
  readonly CacheRequest wideCache = new CacheRequest();
  readonly List<KindInfo> kinds = new List<KindInfo>();
  int listItems = 0;
  readonly TreeWalker walker = TreeWalker.ControlViewWalker;
  readonly Stopwatch timer = Stopwatch.StartNew();
  int remaining = 512;
  AutomationElement target;

  static string Identity(AutomationElement element, string prefix) {
    int[] id = element.GetRuntimeId();
    if (id == null || id.Length == 0) throw new InvalidOperationException();
    using (var sha = SHA256.Create()) {
      var bytes = Encoding.UTF8.GetBytes(prefix + ":" + String.Join(".", id));
      return BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-", "").ToLowerInvariant();
    }
  }

  public ActiveWindow(int self) {
    this.self = self;
    // PER_MONITOR_AWARE_V2 keeps the native hit test in UIA physical pixels.
    if (SetThreadDpiAwarenessContext(new IntPtr(-4)) == IntPtr.Zero)
      throw new InvalidOperationException();
    handle = GetForegroundWindow();
    GetWindowThreadProcessId(handle, out owner);
    if (self <= 0 || owner == self || owner <= 0 || !Active()) throw new InvalidOperationException();
    root = AutomationElement.FromHandle(handle);
    if (root.Current.ProcessId == self || root.Current.IsPassword || root.Current.IsOffscreen)
      throw new InvalidOperationException();
    using (var app = Process.GetProcessById(owner))
      window = Identity(root, owner + ":" + app.StartTime.Ticks + ":" + handle);
    cache.Add(AutomationElement.ControlTypeProperty);
    cache.Add(AutomationElement.ProcessIdProperty);
    cache.Add(AutomationElement.IsPasswordProperty);
    cache.Add(AutomationElement.IsOffscreenProperty);
    cache.Add(AutomationElement.IsEnabledProperty);
    cache.Add(AutomationElement.BoundingRectangleProperty);
    wideCache.Add(AutomationElement.ControlTypeProperty);
    wideCache.Add(AutomationElement.ProcessIdProperty);
    wideCache.Add(AutomationElement.IsPasswordProperty);
    wideCache.Add(AutomationElement.IsOffscreenProperty);
    wideCache.Add(AutomationElement.IsEnabledProperty);
    wideCache.Add(AutomationElement.BoundingRectangleProperty);
    wideCache.Add(AutomationElement.IsScrollPatternAvailableProperty);
  }

  public bool Active() {
    int pid;
    return handle != IntPtr.Zero && GetForegroundWindow() == handle &&
      GetWindowThreadProcessId(handle, out pid) != 0 && pid == owner &&
      IsWindowVisible(handle) && IsWindowEnabled(handle) && !IsIconic(handle);
  }

  // Which control gets the keys. Only an opaque ID and a place. Its name, kind
  // and text are never asked for.
  public static FocusInfo Focus(int self) {
    var view = new ActiveWindow(self);
    var info = new FocusInfo {
      window = view.window, frame = Place.From(view.root.Current.BoundingRectangle)
    };
    try {
      var element = AutomationElement.FocusedElement;
      if (element != null && element.Current.ProcessId != self && element.Current.HasKeyboardFocus &&
          !Automation.Compare(element, view.root)) {
        var field = Place.From(element.Current.BoundingRectangle);
        if (field != null) {
          field.id = Identity(element, view.window);
          info.field = field;
        }
      }
    } catch (Exception) {
      info.field = null;
    }
    return view.Active() ? info : null;
  }

  bool Allowed(AutomationElement element) {
    var info = element.Cached;
    var type = info.ControlType;
    return info.ProcessId > 0 && info.ProcessId != self && info.IsEnabled && !info.IsPassword && !info.IsOffscreen &&
      type != ControlType.Edit && type != ControlType.ComboBox && type != ControlType.Spinner &&
      type != ControlType.Window;
  }

  static string Role(ControlType type) {
    if (type == ControlType.Button) return "button";
    if (type == ControlType.Hyperlink) return "link";
    if (type == ControlType.CheckBox) return "checkbox";
    if (type == ControlType.TabItem) return "tab";
    if (type == ControlType.RadioButton) return "radio";
    if (type == ControlType.MenuItem) return "menuitem";
    return null;
  }

  AutomationElement Hit(int x, int y) {
    var hwnd = WindowFromPoint(new Pixel { x = x, y = y });
    if (hwnd == IntPtr.Zero || GetAncestor(hwnd, 2 /* GA_ROOT */) != handle) return null;
    var element = AutomationElement.FromPoint(new Point(x, y));
    // A button's caption or icon can be the deepest element at its center.
    for (int i = 0; i < 4 && element != null; i++) {
      var type = element.Current.ControlType;
      if (type != ControlType.Text && type != ControlType.Image) return element;
      element = walker.GetParent(element);
    }
    return null;
  }

  ControlInfo Read(AutomationElement element) {
    var info = element.Cached;
    string role = Role(info.ControlType);
    var box = info.BoundingRectangle;
    if (role == null || box.IsEmpty || box.Width < 1 || box.Height < 1) return null;
    int x = checked((int)Math.Floor(box.X + box.Width / 2));
    int y = checked((int)Math.Floor(box.Y + box.Height / 2));
    var hit = Hit(x, y);
    if (hit == null || !Automation.Compare(element, hit)) return null;
    if (role == "button" && (bool)element.GetCurrentPropertyValue(AutomationElement.IsTogglePatternAvailableProperty))
      role = "switch";
    // Never cache Name across the tree or inspect text/value patterns.
    string name = element.Current.Name;
    if (String.IsNullOrWhiteSpace(name) || name.Length > 96) return null;
    return new ControlInfo {
      id = Identity(element, info.ProcessId.ToString()), role = role, name = name,
      x = box.X, y = box.Y, width = box.Width, height = box.Height
    };
  }

  bool Done() {
    return remaining <= 0 || timer.ElapsedMilliseconds >= 600 || controls.Count >= 96 ||
      kinds.Count >= 96;
  }

  public void Walk() { Visit(root, 0); }

  void Visit(AutomationElement parent, int depth) {
    if (depth >= 32 || Done()) return;
    var node = walker.GetFirstChild(parent, cache);
    while (node != null && !Done()) {
      remaining--;
      if (Allowed(node)) {
        var row = Read(node);
        if (row != null) controls.Add(row);
        Visit(node, depth + 1);
      }
      if (Done()) return;
      node = walker.GetNextSibling(node, cache);
    }
  }

  // The wider map: the kinds above, disabled ones too, and text fields, combo
  // boxes, lists, list items and areas that scroll. Password fields and
  // anything inside them stay out. Nothing found here can be pressed: Press()
  // only takes what Probe() found.
  public WideView Wide() {
    bool titled = false;
    try { titled = !String.IsNullOrWhiteSpace(root.Current.Name); } catch (Exception) { titled = false; }
    return new WideView { window = window, hasTitle = titled, controls = kinds };
  }

  public void WalkAll() { VisitAll(root, 0); }

  bool Seen(AutomationElement element) {
    var info = element.Cached;
    var type = info.ControlType;
    return info.ProcessId > 0 && info.ProcessId != self && !info.IsPassword && !info.IsOffscreen &&
      type != ControlType.Spinner && type != ControlType.Window;
  }

  static string Kind(AutomationElement element) {
    var type = element.Cached.ControlType;
    if (type == ControlType.Edit) return "edit";
    if (type == ControlType.ComboBox) return "combobox";
    if (type == ControlType.List) return "list";
    if (type == ControlType.ListItem) return "listitem";
    object able = element.GetCachedPropertyValue(AutomationElement.IsScrollPatternAvailableProperty);
    if (able is bool && (bool)able && Scrolls(element)) return "scroll";
    return null;
  }

  static bool Scrolls(AutomationElement element) {
    try {
      object v = element.GetCurrentPropertyValue(ScrollPattern.VerticallyScrollableProperty);
      object h = element.GetCurrentPropertyValue(ScrollPattern.HorizontallyScrollableProperty);
      return (v is bool && (bool)v) || (h is bool && (bool)h);
    } catch (Exception) {
      return false;
    }
  }

  // The name of the element that labels this one, never this one's own Name.
  static string Label(AutomationElement element) {
    try {
      var label = element.Current.LabeledBy;
      if (label == null) return "";
      string name = label.Current.Name;
      return name == null || name.Length > 96 ? "" : name;
    } catch (Exception) {
      return "";
    }
  }

  // Whether the element at a point is this one or inside it.
  bool Within(AutomationElement element, AutomationElement found, int levels) {
    for (int i = 0; i <= levels && found != null; i++) {
      if (Automation.Compare(element, found)) return true;
      if (Automation.Compare(found, root)) return false;
      found = walker.GetParent(found);
    }
    return false;
  }

  KindInfo ReadKind(AutomationElement element, string role) {
    var info = element.Cached;
    var box = info.BoundingRectangle;
    if (box.IsEmpty || box.Width < 1 || box.Height < 1) return null;
    int x = checked((int)Math.Floor(box.X + box.Width / 2));
    int y = checked((int)Math.Floor(box.Y + box.Height / 2));
    var hit = Hit(x, y);
    if (hit == null || !Within(element, hit, 8)) return null;
    // Never this element's own Name. See KindInfo above.
    string name = Label(element);
    return new KindInfo {
      id = Identity(element, info.ProcessId.ToString()), role = role, name = name, enabled = info.IsEnabled,
      x = box.X, y = box.Y, width = box.Width, height = box.Height
    };
  }

  KindInfo Row(AutomationElement element) {
    if (Role(element.Cached.ControlType) != null) {
      var row = Read(element);
      if (row == null) return null;
      return new KindInfo {
        id = row.id, role = row.role, name = row.name, enabled = element.Cached.IsEnabled,
        x = row.x, y = row.y, width = row.width, height = row.height
      };
    }
    string kind = Kind(element);
    return kind == null ? null : ReadKind(element, kind);
  }

  void VisitAll(AutomationElement parent, int depth) {
    if (depth >= 32 || Done()) return;
    AutomationElement node = null;
    try { node = walker.GetFirstChild(parent, wideCache); } catch (Exception) { return; }
    while (node != null && !Done()) {
      remaining--;
      bool deeper = false;
      try {
        if (Seen(node)) {
          var type = node.Cached.ControlType;
          // A long list is cut short, so the rest of the window still fits.
          if (type == ControlType.ListItem && listItems >= 32) return;
          var row = Row(node);
          if (row != null) {
            kinds.Add(row);
            if (type == ControlType.ListItem) listItems++;
          }
          // A field's or a combo box's parts hold its text or its choices.
          deeper = type != ControlType.Edit && type != ControlType.ComboBox;
        }
      } catch (Exception) {
        deeper = false;
      }
      if (deeper) VisitAll(node, depth + 1);
      if (Done()) return;
      try { node = walker.GetNextSibling(node, wideCache); } catch (Exception) { return; }
    }
  }

  // The focused element of this window, or no field when focus is elsewhere.
  // Its value is read only when withValue is set.
  public FieldView Field(bool withValue) {
    var view = new FieldView { window = window };
    try {
      var element = AutomationElement.FocusedElement;
      if (element != null && Inside(element)) view.field = Describe(element, withValue);
    } catch (Exception) {
      view.field = null;
    }
    return view;
  }

  bool Inside(AutomationElement element) {
    if (element.Current.ProcessId == self || Automation.Compare(element, root)) return false;
    var node = walker.GetParent(element);
    for (int i = 0; i < 64 && node != null; i++) {
      if (Automation.Compare(node, root)) return true;
      node = walker.GetParent(node);
    }
    return false;
  }

  static string FieldKind(ControlType type) {
    if (type == ControlType.Edit) return "edit";
    if (type == ControlType.Document) return "document";
    if (type == ControlType.ComboBox) return "combobox";
    if (type == ControlType.List) return "list";
    if (type == ControlType.ListItem) return "listitem";
    string role = Role(type);
    return role != null ? role : "other";
  }

  FieldFacts Describe(AutomationElement element, bool withValue) {
    var current = element.Current;
    var type = current.ControlType;
    var info = new FieldFacts {
      id = Identity(element, window), kind = FieldKind(type), enabled = current.IsEnabled,
      password = current.IsPassword, value = null, scroll = Position(element),
      box = current.IsEnabled && Editable(element, type) ? Place.From(current.BoundingRectangle) : null
    };
    if (withValue && !info.password && (type == ControlType.Edit || type == ControlType.Document))
      info.value = ReadValue(element);
    return info;
  }

  // A web page or a read-only document has the keyboard too, but takes no text.
  static bool Editable(AutomationElement element, ControlType type) {
    if (type != ControlType.Edit && type != ControlType.Document) return false;
    object pattern;
    try {
      if (element.TryGetCurrentPattern(ValuePattern.Pattern, out pattern))
        return !((ValuePattern)pattern).Current.IsReadOnly;
      if (element.TryGetCurrentPattern(TextPattern.Pattern, out pattern)) {
        object locked = ((TextPattern)pattern).DocumentRange.GetAttributeValue(TextPattern.IsReadOnlyAttribute);
        return locked is bool && !(bool)locked;
      }
    } catch (Exception) {
      return false;
    }
    return false;
  }

  // A value longer than this is not sent at all: a cut one would look as if
  // the end of the text never changed.
  static string ReadValue(AutomationElement element) {
    object pattern;
    try {
      if (element.TryGetCurrentPattern(ValuePattern.Pattern, out pattern)) {
        string value = ((ValuePattern)pattern).Current.Value;
        return value != null && value.Length <= 20000 ? value : null;
      }
      if (element.TryGetCurrentPattern(TextPattern.Pattern, out pattern)) {
        string text = ((TextPattern)pattern).DocumentRange.GetText(20001);
        return text != null && text.Length <= 20000 ? text : null;
      }
    } catch (Exception) {
      return null;
    }
    return null;
  }

  // The nearest area around the element that can scroll, up to the window.
  ScrollInfo Position(AutomationElement element) {
    var info = new ScrollInfo();
    try {
      var node = element;
      for (int i = 0; i < 32 && node != null; i++) {
        object pattern;
        if (node.TryGetCurrentPattern(ScrollPattern.Pattern, out pattern)) {
          var scroll = ((ScrollPattern)pattern).Current;
          if (scroll.VerticallyScrollable || scroll.HorizontallyScrollable) {
            info.v = Percent(scroll.VerticallyScrollable, scroll.VerticalScrollPercent);
            info.h = Percent(scroll.HorizontallyScrollable, scroll.HorizontalScrollPercent);
            return info;
          }
        }
        if (Automation.Compare(node, root)) break;
        node = walker.GetParent(node);
      }
    } catch (Exception) {
      info.v = null;
      info.h = null;
    }
    return info;
  }

  static object Percent(bool able, double value) {
    if (able && value >= 0 && value <= 100) return value;
    return null;
  }

  public void Probe(int x, int y) {
    var hit = Hit(x, y);
    if (hit == null) return;
    var node = hit.GetUpdatedCache(cache);
    var ancestor = node;
    for (int depth = 0; depth < 32 && ancestor != null; depth++) {
      if (!Allowed(ancestor)) return;
      ancestor = walker.GetParent(ancestor, cache);
      if (ancestor != null && Automation.Compare(ancestor, root)) {
        var row = Read(node);
        object pattern;
        if (row != null && (row.role != "button" ||
            node.TryGetCurrentPattern(InvokePattern.Pattern, out pattern))) {
          target = node;
          controls.Add(row);
        }
        return;
      }
    }
  }

  public bool Press() {
    object pattern;
    if (target == null || controls.Count != 1 || controls[0].role != "button" ||
        !target.TryGetCurrentPattern(InvokePattern.Pattern, out pattern)) return false;
    var current = target.GetUpdatedCache(cache);
    if (!Allowed(current) || !controls[0].Same(Read(current)) ||
        !current.Current.IsEnabled || !Active()) return false;
    ((InvokePattern)pattern).Invoke();
    return true;
  }
}
'@
$line = [Console]::ReadLine()
if ($null -eq $line) { exit 0 }
$request = $null
try { $request = ConvertFrom-Json -InputObject $line } catch { $request = $null }
# Compiling takes a second, so both kinds of helper stay and answer until stdin
# closes. This one only says where the keys go.
if ($request.follow) {
  while ($null -ne $line) {
    $request = ConvertFrom-Json -InputObject $line
    $focus = $null
    if ($request.self) { try { $focus = [ActiveWindow]::Focus($request.self) } catch {} }
    $writer.WriteLine((ConvertTo-Json -InputObject @{ id = $request.id; focus = $focus } -Depth 4 -Compress))
    $line = [Console]::ReadLine()
  }
  exit 0
}
# Everything else is one request per line, answered in order until stdin
# closes. Only these kinds, with these typed and bounded fields, are accepted.
# Nothing in a request is ever run, loaded or used as a path.
function Test-Number($value, [long]$least, [long]$most) {
  return ($value -is [int] -or $value -is [long]) -and $value -ge $least -and $value -le $most
}
function Test-Request($value) {
  if ($value -isnot [Management.Automation.PSCustomObject]) { return $false }
  if (!(Test-Number $value.id 1 2147483647) -or $value.kind -isnot [string]) { return $false }
  if ('snapshot', 'matches', 'press', 'field', 'invoke', 'skip' -cnotcontains $value.kind) { return $false }
  $fields = 'id', 'kind'
  if ($value.kind -ceq 'snapshot' -and $null -ne $value.PSObject.Properties['wide']) { $fields = 'id', 'kind', 'self', 'wide' }
  elseif ($value.kind -ceq 'field' -and $null -ne $value.PSObject.Properties['value']) { $fields = 'id', 'kind', 'self', 'value' }
  elseif ($value.kind -ceq 'snapshot' -or $value.kind -ceq 'field') { $fields = 'id', 'kind', 'self' }
  elseif ($value.kind -ceq 'matches' -or $value.kind -ceq 'press') { $fields = 'id', 'kind', 'self', 'window', 'x', 'y' }
  $names = @($value.PSObject.Properties | ForEach-Object { $_.Name })
  if ($names.Count -ne $fields.Count) { return $false }
  foreach ($name in $names) { if ($fields -cnotcontains $name) { return $false } }
  if ($fields.Count -eq 2) { return $true }
  if (!(Test-Number $value.self 1 2147483647)) { return $false }
  if ($fields.Count -eq 3) { return $true }
  # A wide snapshot's 'wide' and a field's 'value' may only be true.
  if ($fields.Count -eq 4) {
    $flag = $value.PSObject.Properties[$fields[3]].Value
    return ($flag -is [bool]) -and $flag
  }
  if ($value.window -isnot [string] -or $value.window -cnotmatch '^[a-f0-9]{64}\z') { return $false }
  return (Test-Number $value.x (-1000000) 1000000) -and (Test-Number $value.y (-1000000) 1000000)
}
function Read-Request([string]$text) {
  $value = $null
  try { if ($text.Length -le 1024) { $value = ConvertFrom-Json -InputObject $text } } catch { $value = $null }
  # The comma keeps an array an array, so it can't pass as one request.
  return ,$value
}
function Send-Line($value) {
  $writer.WriteLine((ConvertTo-Json -InputObject $value -Depth 6 -Compress))
}
# Starting took until here. From now on the app is being asked.
$writer.WriteLine('{"ready":true}')
while ($null -ne $line) {
  $request = Read-Request $line
  $line = $null
  $id = 0
  if ($request -is [Management.Automation.PSCustomObject] -and (Test-Number $request.id 1 2147483647)) {
    $id = [int]($request.id)
  }
  if (!(Test-Request $request) -or $request.kind -ceq 'invoke' -or $request.kind -ceq 'skip') {
    Send-Line @{ id = $id; error = $true }
  } else {
    Send-Line @{ id = $id; started = $true }
    $view = $null
    $answer = $null
    try {
      $view = [ActiveWindow]::new([int]($request.self))
      $answer = $view
      if ($request.kind -ceq 'snapshot' -and $request.wide) {
        $view.WalkAll()
        $answer = $view.Wide()
      } elseif ($request.kind -ceq 'snapshot') {
        $view.Walk()
      } elseif ($request.kind -ceq 'field') {
        # Test-Request let 'value' through only as true.
        $answer = $view.Field(($request.value -is [bool]) -and $request.value)
      } elseif ($request.window -cne $view.window) {
        $answer = $null
      } else {
        $view.Probe([int]($request.x), [int]($request.y))
      }
      if ($null -ne $answer -and !$view.Active()) { $answer = $null }
    } catch {
      $answer = $null
    }
    Send-Line @{ id = $id; view = $answer }
    # A press waits for one more line. Only "invoke" for this very request
    # presses, after the control is checked again. "skip" or anything else
    # leaves it alone, and anything else is the next request.
    if ($request.kind -ceq 'press' -and $null -ne $answer) {
      $line = [Console]::ReadLine()
      $answer = Read-Request $line
      $mine = (Test-Request $answer) -and $answer.id -eq $id
      if ($mine -and ($answer.kind -ceq 'invoke' -or $answer.kind -ceq 'skip')) {
        $line = $null
        if ($answer.kind -ceq 'invoke') {
          $pressed = $false
          try { $pressed = $view.Press() } catch { $pressed = $false }
          Send-Line @{ id = $id; pressed = $pressed }
        }
      }
    }
  }
  if ($null -eq $line) { $line = [Console]::ReadLine() }
}
`;

const roles = new Set([
  "button",
  "link",
  "tab",
  "checkbox",
  "radio",
  "menuitem",
  "switch",
]);
const token = (value) =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

function item(value) {
  if (!value) return null;
  const { id, name, role, x, y, width, height } = value;
  if (
    !token(id) ||
    !roles.has(role) ||
    !cleanName(name) ||
    ![x, y, width, height].every(
      (n) => Number.isFinite(n) && Math.abs(n) <= 1_000_000,
    ) ||
    width < 1 ||
    height < 1
  )
    return null;
  return { id, name, role, x, y, width, height };
}

// The wider map's kinds. These are never pressed or matched: item() above
// refuses them, so press() and matches() can't be pointed at one.
const kinds = new Set([
  ...roles,
  "edit",
  "combobox",
  "list",
  "listitem",
  "scroll",
]);
function wideItem(value) {
  if (!value) return null;
  const { id, name, role, enabled, x, y, width, height } = value;
  if (
    !token(id) ||
    !kinds.has(role) ||
    typeof enabled !== "boolean" ||
    typeof name !== "string" ||
    // A button and its like still need a label. A text field may have none.
    (name ? !cleanName(name) : roles.has(role)) ||
    ![x, y, width, height].every(
      (n) => Number.isFinite(n) && Math.abs(n) <= 1_000_000,
    ) ||
    width < 1 ||
    height < 1
  )
    return null;
  return { id, name, role, enabled, x, y, width, height };
}

function wideData(value) {
  if (
    !token(value?.window) ||
    typeof value.hasTitle !== "boolean" ||
    !Array.isArray(value.controls) ||
    value.controls.length > 96
  )
    return null;
  const controls = value.controls.map(wideItem).filter(Boolean);
  if (new Set(controls.map((c) => c.id)).size !== controls.length) return null;
  return { window: value.window, hasTitle: value.hasTitle, controls };
}

// Facts about the focused field, as the helper reported them. Anything odd
// means unknown. The value is kept apart from the rest (see facts() below).
const fieldKinds = new Set([
  ...roles,
  "edit",
  "document",
  "combobox",
  "list",
  "listitem",
  "other",
]);
const valueLimit = 20_000;
const percent = (n) =>
  n === null ? null : Number.isFinite(n) && n >= 0 && n <= 100 ? n : undefined;
// A value comes only with an answer that was asked for one. Any other answer
// that carries one is odd.
function fieldData(value, wanted) {
  if (!token(value?.window)) return null;
  const { window, field } = value;
  if (field === null) return { facts: { window, field: null }, typed: null };
  if (!field || typeof field !== "object" || Array.isArray(field)) return null;
  const { id, kind, enabled, password, scroll, box } = field;
  const v = percent(scroll?.v),
    h = percent(scroll?.h);
  if (
    !token(id) ||
    !fieldKinds.has(kind) ||
    typeof enabled !== "boolean" ||
    typeof password !== "boolean" ||
    v === undefined ||
    h === undefined ||
    (field.value !== null && (!wanted || typeof field.value !== "string"))
  )
    return null;
  const readable =
    wanted &&
    !password &&
    (kind === "edit" || kind === "document") &&
    typeof field.value === "string" &&
    field.value.length <= valueLimit;
  const editable =
    box &&
    ["x", "y", "width", "height"].every(
      (key) => Number.isFinite(box[key]) && Math.abs(box[key]) <= 1_000_000,
    );
  return {
    facts: {
      window,
      field: {
        id,
        kind,
        enabled,
        password,
        scroll: { v, h },
        ...(editable
          ? {
              box: { x: box.x, y: box.y, width: box.width, height: box.height },
            }
          : {}),
      },
    },
    typed: readable ? field.value : null,
  };
}

function snapshotData(value) {
  if (
    !token(value?.window) ||
    !Array.isArray(value.controls) ||
    value.controls.length > 96
  )
    return null;
  const controls = value.controls.map(item).filter(Boolean);
  if (new Set(controls.map((c) => c.id)).size !== controls.length) return null;
  return { window: value.window, controls };
}

function sameTarget(reply, window, expected) {
  if (
    reply?.window !== window ||
    !Array.isArray(reply.controls) ||
    reply.controls.length !== 1
  )
    return false;
  const current = item(reply.controls[0]);
  return (
    current &&
    Object.keys(expected).every((key) => current[key] === expected[key])
  );
}

// Everything a fixed PowerShell helper needs from this app's environment.
function helperEnv(env = process.env) {
  const { SystemRoot = "C:\\Windows", TEMP, TMP } = env;
  const dir = path.join(SystemRoot, "System32", "WindowsPowerShell", "v1.0");
  return {
    SystemRoot,
    WINDIR: SystemRoot,
    TEMP,
    TMP,
    // PowerShell and the .NET compiler need their normal per-user cache
    // directories. Keep provider keys and third-party module paths out.
    USERPROFILE: env.USERPROFILE,
    APPDATA: env.APPDATA,
    LOCALAPPDATA: env.LOCALAPPDATA,
    ProgramData: env.ProgramData,
    ProgramFiles: env.ProgramFiles,
    ComSpec: path.join(SystemRoot, "System32", "cmd.exe"),
    PATH: [path.join(SystemRoot, "System32"), SystemRoot, dir].join(";"),
    PSModulePath: path.join(dir, "Modules"),
  };
}

// The device helper (app/controls/device.js) starts its own constant script
// the same way, with the same minimal environment (Q6: a second instance).
function openHelper(start, command = script) {
  const env = helperEnv();
  const dir = path.join(
    env.SystemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
  );
  return start(
    path.join(dir, "powershell.exe"),
    ["-NoLogo", "-NoProfile", "-NonInteractive", "-Mta", "-Command", command],
    {
      shell: false,
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
      cwd: dir,
      env,
    },
  );
}

const most = 2 ** 31 - 1;
const whole = (n, least, top) =>
  Number.isSafeInteger(n) && n >= least && n <= top;
const fields = {
  snapshot: ["id", "kind", "self"],
  matches: ["id", "kind", "self", "window", "x", "y"],
  press: ["id", "kind", "self", "window", "x", "y"],
  field: ["id", "kind", "self"],
  invoke: ["id", "kind"],
  skip: ["id", "kind"],
};
// A snapshot of the wider map says so with `wide: true`, and a field request
// that wants the field's value with `value: true`. Nothing else is added.
const flags = {
  snapshot: ["wide", ["id", "kind", "self", "wide"]],
  field: ["value", ["id", "kind", "self", "value"]],
};

// The only lines the helper is ever sent: a fixed kind with typed, bounded
// fields. The helper checks the same again. Null for anything else.
function requestLine(request) {
  if (!request || typeof request !== "object" || Array.isArray(request))
    return null;
  let shape =
    typeof request.kind === "string" &&
    Object.hasOwn(fields, request.kind) &&
    fields[request.kind];
  const flag =
    shape && Object.hasOwn(flags, request.kind) && flags[request.kind];
  if (flag && Object.hasOwn(request, flag[0])) shape = flag[1];
  const keys = Object.keys(request);
  if (
    !shape ||
    keys.length !== shape.length ||
    !keys.every((key) => shape.includes(key)) ||
    !whole(request.id, 1, most)
  )
    return null;
  if (shape.includes("self") && !whole(request.self, 1, most)) return null;
  if (flag && shape === flag[1] && request[flag[0]] !== true) return null;
  if (
    shape.includes("window") &&
    (!token(request.window) ||
      !whole(request.x, -1_000_000, 1_000_000) ||
      !whole(request.y, -1_000_000, 1_000_000))
  )
    return null;
  return JSON.stringify(request) + "\n";
}

// One helper process answers every snapshot, match and press, because starting
// PowerShell and compiling the C# above takes a second or more. It starts on
// first use, leaves after a minute without work and is killed by close(). One
// that breaks is started again once. If that one breaks too, it isn't started
// again until close(), and every request fails the way a helper that couldn't
// start always has.
function createAdapter(
  start = process.platform === "win32" && spawn,
  { timeout = 1850, idle = 60_000, startup = 30_000 } = {},
) {
  let helper,
    count = 0,
    failures = 0,
    // What a helper that can't be had says: "unknown" when PowerShell itself
    // didn't start, otherwise a no.
    refusal;

  function stop(current, broken) {
    if (!current || current.stopped) return;
    current.stopped = true;
    if (helper === current) helper = undefined;
    clearTimeout(current.idle);
    clearTimeout(current.starting);
    if (broken) {
      failures++;
      refusal = broken === "error" ? "unknown" : "no";
    }
    if (current.child.exitCode === null) current.child.kill();
    const { job } = current;
    current.job = null;
    job?.gone(broken === "error");
  }

  function hear(current, chunk) {
    if (current.stopped) return;
    current.buffer += chunk;
    const lines = current.buffer.split("\n");
    current.buffer = lines.pop();
    // A field's value may be 20000 characters, each escaped as six. Only an
    // answer that was asked for a value may be that long.
    const limit = current.job?.long ? 192 : 96;
    if (current.buffer.length > limit * 1024) return stop(current, "protocol");
    for (const text of lines) {
      if (current.stopped) return;
      let reply;
      try {
        reply = JSON.parse(text);
      } catch {
        return stop(current, "protocol");
      }
      if (!reply || typeof reply !== "object" || Array.isArray(reply))
        return stop(current, "protocol");
      if (!current.ready) {
        if (reply.ready !== true || Object.keys(reply).length !== 1)
          return stop(current, "protocol");
        current.ready = true;
        clearTimeout(current.starting);
        continue;
      }
      if (!whole(reply.id, 0, most)) return stop(current, "protocol");
      // An answer to a request that was cancelled or timed out is never taken
      // for the answer to a later one.
      if (current.job && reply.id === current.job.id) current.job.hear(reply);
    }
  }

  function open() {
    if (helper) return helper;
    if (failures >= 2) return null;
    const current = { buffer: "", ready: false, job: null };
    try {
      current.child = openHelper(start);
    } catch {
      failures++;
      refusal = "no";
      return null;
    }
    helper = current;
    const { child } = current;
    child.on("error", () => stop(current, "error"));
    child.once("close", () => stop(current, "exit"));
    child.stdin.on("error", () => stop(current, "exit"));
    child.stdout.on("error", () => stop(current, "exit"));
    child.stdout
      .setEncoding("utf8")
      .on("data", (chunk) => hear(current, chunk));
    // Compiling can take several seconds on a slow computer, but not this long.
    current.starting = setTimeout(() => stop(current, "exit"), startup);
    current.starting.unref?.();
    return current;
  }

  function send(current, request) {
    const line = requestLine(request);
    if (!line || current.stopped)
      throw Error("Not a request the helper takes.");
    current.child.stdin.write(line);
  }

  function run(method, options) {
    const { window, control, signal, check, wide, value } = options ?? {};
    const reading = method === "snapshot" || method === "field",
      press = method === "press";
    const failure = reading ? null : false;
    // Said only while nothing can have been pressed: "late" for a check,
    // "unsent" for a press. The caller then decides from the picture.
    const unknown = reading ? null : press ? "unsent" : "late";
    if (!start || signal?.aborted) return Promise.resolve(failure);
    const request = { id: 0, kind: method, self: process.pid };
    if (method === "snapshot" && wide === true) request.wide = true;
    // Only fieldValue() asks for a field's value. See readers below.
    const valued = method === "field" && value === true;
    if (valued) Object.assign(request, { value: true });
    let expected;
    if (!reading) {
      expected = item(control);
      if (!token(window) || !expected || (press && expected.role !== "button"))
        return Promise.resolve(false);
      request.window = window;
      request.x = Math.floor(expected.x + expected.width / 2);
      request.y = Math.floor(expected.y + expected.height / 2);
    }
    if (helper?.job) return Promise.resolve(failure);
    const current = open();
    if (!current)
      return Promise.resolve(refusal === "unknown" ? unknown : failure);
    count = count >= most ? 1 : count + 1;
    request.id = count;
    if (!requestLine(request)) return Promise.resolve(failure);

    return new Promise((resolve) => {
      let started = false,
        stuck = false,
        viewed = false,
        checking = false,
        confirmed = false,
        done = false,
        settle;
      const finish = (value) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        clearTimeout(settle);
        signal?.removeEventListener("abort", cancel);
        if (current.job === job && !current.stopped) {
          current.job = null;
          clearTimeout(current.idle);
          current.idle = setTimeout(() => stop(current), idle);
          current.idle.unref?.();
        }
        resolve(value);
      };
      // The control was seen and nothing was pressed. Tell the helper so.
      const skip = () => {
        try {
          send(current, { id: request.id, kind: "skip" });
        } catch {
          stop(current);
        }
      };
      const cancel = () => {
        finish(failure);
        // A press that is cancelled can't be finished later, even by mistake.
        if (press) stop(current);
      };
      // PowerShell may still be starting, which doesn't mean the control
      // changed. Once the helper is looking, an app that keeps it waiting is a
      // different matter and counts as a no. Once the press may have gone out,
      // or while somebody is taking over, silence is never a reason to click.
      const late = () => {
        if (done) return;
        finish(confirmed || checking || stuck ? failure : unknown);
        if (checking) skip();
        // On a busy PC starting takes most of the time. A helper that only just
        // got ready stays once, or the next one would start from nothing and be
        // stopped the same way, and nothing could be checked any more.
        else if (current.ready && (stuck || current.spared))
          stop(current, "timeout");
        else if (current.ready) current.spared = true;
      };
      const timer = setTimeout(late, timeout);
      const deadline = performance.now() + timeout;
      const job = {
        id: request.id,
        long: valued,
        gone(error) {
          if (error) late();
          else finish(failure);
        },
        async hear(reply) {
          if (done) return;
          const keys = Object.keys(reply).sort().join();
          if (!started) {
            if (keys === "error,id" && reply.error === true)
              return finish(failure);
            if (keys !== "id,started" || reply.started !== true)
              return stop(current, "protocol");
            started = true;
            settle = setTimeout(() => (stuck = true), 600);
            return;
          }
          if (!viewed) {
            if (keys !== "id,view") return stop(current, "protocol");
            viewed = true;
            failures = 0;
            current.spared = false;
            const { view } = reply;
            if (view === null) return finish(failure);
            if (method === "field") return finish(fieldData(view, valued));
            if (reading)
              return finish(request.wide ? wideData(view) : snapshotData(view));
            if (signal?.aborted || !sameTarget(view, window, expected)) {
              if (press) skip();
              return finish(false);
            }
            if (!press) return finish(true);
            try {
              // A user may take over while PowerShell or a provider starts.
              if (check) {
                checking = true;
                const ok = await check();
                if (done) return;
                checking = false;
                if (ok === false) {
                  skip();
                  return finish(false);
                }
              }
            } catch {
              if (done) return;
              skip();
              return finish(false);
            }
            if (done) return;
            if (signal?.aborted) return cancel();
            // Too little time left to hear how the press went. Nothing was
            // pressed yet, so say that instead.
            if (performance.now() >= deadline - 400) {
              skip();
              return finish(unknown);
            }
            confirmed = true;
            try {
              send(current, { id: request.id, kind: "invoke" });
            } catch {
              stop(current);
              return finish(false);
            }
            return;
          }
          if (!confirmed || keys !== "id,pressed")
            return stop(current, "protocol");
          finish(reply.pressed === true);
        },
      };
      current.job = job;
      clearTimeout(current.idle);
      signal?.addEventListener("abort", cancel, { once: true });
      try {
        send(current, request);
      } catch {
        stop(current, "exit");
      }
    });
  }
  const api = {
    snapshot: (options) => run("snapshot", options),
    matches: (options) => run("matches", options),
    press: (options) => run("press", options),
    // The focused field of the window in front: { window, field } with the
    // field's id, kind, enabled, password and scroll, or field null when
    // focus is elsewhere. Null when that can't be told. Never its value.
    field: async ({ signal } = {}) =>
      (await run("field", { signal }))?.facts ?? null,
    // Kills the helper and forgets earlier failures. It's called whenever a
    // request is over, and when Aether quits. The next request starts anew.
    close() {
      stop(helper);
      failures = 0;
      refusal = undefined;
    },
  };
  readers.set(api, ({ signal } = {}) => run("field", { signal, value: true }));
  return api;
}

// What reads a field's value, for each adapter. Only facts() below asks it.
const readers = new WeakMap();

// The verifier's facts (app/verify.js), from one adapter. A value and the
// following identity must describe the same UI Automation observation.
// fieldValue() is the only way out for a field's value: it
// hands it to the verifier in memory, which keeps only a count, a length and
// a keyed hash. It is never logged, stored, sent to a model or put in an error.
function facts(adapter = module.exports) {
  // Each verification phase gets its own facts object. Keep only the id
  // until the verifier asks for it, never the value or the helper reply.
  let pairedId;
  const look = async () => {
    try {
      return (await adapter?.field?.()) ?? null;
    } catch {
      return null;
    }
  };
  return {
    async frontWindow() {
      return (await look())?.window ?? null;
    },
    async fieldId() {
      if (pairedId !== undefined) {
        const id = pairedId;
        pairedId = undefined;
        return id;
      }
      return (await look())?.field?.id ?? null;
    },
    // Where the text box is that has the keyboard, in physical pixels, or null
    // when what has it takes no text.
    async editing() {
      return (await look())?.field?.box ?? null;
    },
    async scrollPosition() {
      const scroll = (await look())?.field?.scroll;
      const v = scroll?.v ?? null,
        h = scroll?.h ?? null;
      if (v === null && h === null) return null;
      return h === null ? v : { x: h, y: v ?? 0 };
    },
    async fieldValue() {
      const read = readers.get(adapter);
      if (!read) return null;
      try {
        pairedId = undefined;
        const reply = await read();
        const text = reply?.typed ?? null;
        if (text !== null) pairedId = reply.facts.field.id;
        return text;
      } catch {
        return null;
      }
    },
  };
}

// One helper that stays ready between requests, because starting it takes about
// a second. It only looks when asked, and leaves after a while without work.
function createKeys(
  start = process.platform === "win32" && spawn,
  idle = 600_000,
) {
  let helper,
    count = 0,
    // How often it left without a single answer, such as where PowerShell isn't
    // allowed. Starting it again and again wouldn't help.
    failures = 0;
  function close(old = helper) {
    if (!old) return;
    if (helper === old) helper = undefined;
    clearTimeout(old.idle);
    for (const resolve of old.waiting.values()) resolve(null);
    old.waiting.clear();
    if (old.child.exitCode === null) old.child.kill();
  }
  function open() {
    if (helper) return helper;
    if (failures >= 3) throw Error("The keyboard helper doesn’t start.");
    const current = (helper = {
      child: openHelper(start),
      waiting: new Map(),
      buffer: "",
    });
    const gone = () => {
      if (helper === current && !current.ready) failures++;
      close(current);
    };
    current.gone = gone;
    const { child } = current;
    child.once("error", gone).once("close", gone);
    child.stdin.once("error", gone);
    child.stdout.once("error", gone);
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      current.buffer += chunk;
      const lines = current.buffer.split("\n");
      current.buffer = lines.pop();
      if (current.buffer.length > 4096) return gone();
      for (const line of lines)
        try {
          const { id, focus } = JSON.parse(line);
          current.ready = true;
          failures = 0;
          current.waiting.get(id)?.(focusData(focus, token));
        } catch {
          return gone();
        }
    });
    child.unref?.();
    return current;
  }
  function ask(request, signal) {
    if (!start || signal?.aborted) return Promise.resolve(null);
    return new Promise((resolve) => {
      let current;
      try {
        current = open();
      } catch {
        helper = undefined;
        return resolve(null);
      }
      const id = ++count;
      // A helper that never answers is stuck, so it goes. The first answer can
      // take several seconds on a slow computer.
      const stuck = setTimeout(
        () => current.gone(),
        current.ready ? 5000 : 30_000,
      );
      stuck.unref();
      const abort = () => resolve(null);
      current.waiting.set(id, (value) => {
        clearTimeout(stuck);
        current.waiting.delete(id);
        signal?.removeEventListener("abort", abort);
        resolve(value);
      });
      signal?.addEventListener("abort", abort, { once: true });
      clearTimeout(current.idle);
      current.idle = setTimeout(() => close(current), idle);
      current.idle.unref();
      current.child.stdin.write(
        JSON.stringify({ ...request, follow: true, id }) + "\n",
      );
    });
  }
  const warm = () => void ask({});
  return {
    // Until it's ready, the answer is unknown. Waiting would only hold up the
    // request, and by then the picture is too old for the answer.
    async focus({ signal } = {}) {
      if (helper?.ready) return ask({ self: process.pid }, signal);
      if (!helper && !signal?.aborted) warm();
      return null;
    },
    warm,
    dispose: () => close(),
  };
}

const shared = createAdapter();
module.exports = {
  createAdapter,
  createKeys,
  requestLine,
  facts,
  helperEnv,
  openHelper,
  ...shared,
};
readers.set(module.exports, readers.get(shared));
