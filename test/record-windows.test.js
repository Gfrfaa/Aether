const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { createWatch, eventData } = require("../app/record/watch");

// The real recording helper (app/record/watch.js) on a Windows runner (CI:
// windows-latest), watching a synthetic form that a second PowerShell shows.
// The form has a title, a text box it types a secret into and a button; the
// helper must say what kind of control was used and nothing else. Nothing on
// the runner is changed: the form only focuses its own controls and types
// into its own box.
const secretText = "hunter2-correct-horse";
const fakeTitle = "Quarterly plan Q7Z";

// Every key a line from the helper may carry, by line kind (the handshake
// lines and then the event kinds eventData() accepts).
const allowed = {
  ready: ["ready"],
  none: ["id", "watching"],
  watching: ["id", "watching", "pid", "app"],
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

// A WinForms window with a title, a text box and a Save button. A timer moves
// focus between the box and the button and types the secret into the box,
// and keeps the form in front. It prints its own process id once shown.
const form = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Front {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, int flags, IntPtr extra);
}
'@
$global:form = New-Object Windows.Forms.Form
$global:form.Text = '${fakeTitle}'
$global:form.TopMost = $true
$global:box = New-Object Windows.Forms.TextBox
$global:box.Top = 10
$global:form.Controls.Add($global:box)
$global:button = New-Object Windows.Forms.Button
$global:button.Text = 'Save'
$global:button.Top = 50
$global:form.Controls.Add($global:button)
$global:n = 0
$global:timer = New-Object Windows.Forms.Timer
$global:timer.Interval = 400
$global:timer.Add_Tick({
  $global:n++
  if ([Front]::GetForegroundWindow() -ne $global:form.Handle) {
    [Front]::keybd_event(0x12, 0, 0, [IntPtr]::Zero)
    [Front]::keybd_event(0x12, 0, 2, [IntPtr]::Zero)
    [void][Front]::SetForegroundWindow($global:form.Handle)
  }
  if ($global:n % 2) { [void]$global:box.Focus(); $global:box.AppendText('${secretText}') }
  else { [void]$global:button.Focus() }
  if ($global:n -gt 200) { $global:form.Close() }
})
$global:form.Add_Shown({
  $global:form.Activate()
  [Console]::Out.WriteLine('shown ' + $PID)
  [Console]::Out.Flush()
  $global:timer.Start()
})
[Windows.Forms.Application]::Run($global:form)
`;

function kindOf(line) {
  if (Object.hasOwn(line, "ready")) return "ready";
  if (Object.hasOwn(line, "watching"))
    return line.watching === true ? "watching" : "none";
  return line.event;
}

// It opens a real window with a text box, which gets in the way of whoever is
// using this computer. The Windows CI job runs it; here it needs a yes.
const noWindow =
  process.platform !== "win32" ||
  (!process.env.CI && !process.env.AETHER_OPEN_WINDOWS
    ? "opens a window; set AETHER_OPEN_WINDOWS=1 to run it here"
    : false);
test(
  "Windows: the real recording helper watches a form and says only what kind of control was used",
  { skip: noWindow, timeout: 180_000 },
  async () => {
    const { SystemRoot = "C:\\Windows" } = process.env;
    const shell = path.join(
      SystemRoot,
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    );
    const shown = spawn(
      shell,
      ["-NoLogo", "-NoProfile", "-Sta", "-Command", form],
      { shell: false, stdio: ["ignore", "pipe", "pipe"] },
    );
    let errors = "";
    shown.stderr.on("data", (chunk) => (errors += chunk));
    try {
      const formPid = await new Promise((resolve, reject) => {
        let out = "";
        const timer = setTimeout(
          () => reject(new Error("the form did not show: " + errors)),
          90_000,
        );
        shown.stdout.on("data", (chunk) => {
          out += chunk;
          const seen = /shown (\d+)/.exec(out);
          if (seen) {
            clearTimeout(timer);
            resolve(Number(seen[1]));
          }
        });
        shown.once("exit", (code) =>
          reject(new Error(`the form ended (${code}): ${errors}`)),
        );
      });

      // The real helper through the real createWatch(), with the raw text of
      // every line kept for the searches below.
      let raw = "";
      let closed;
      const ended = new Promise((resolve) => (closed = resolve));
      const open = createWatch((file, args, options) => {
        const child = spawn(file, args, options);
        child.stdout.on("data", (chunk) => (raw += String(chunk)));
        child.once("close", closed);
        return child;
      });
      const heard = [];
      let refused = 0;
      const helper = open({
        self: process.pid,
        onEvent: (event) => heard.push(event),
        onRefused: () => refused++,
        onEnd: () => {},
      });
      const chosen = await helper.begun;
      console.log(`Watch: form ${formPid}, chose ${JSON.stringify(chosen)}`);
      if (chosen) await new Promise((resolve) => setTimeout(resolve, 10_000));
      helper.end("stop");
      await Promise.race([
        ended,
        new Promise((resolve) => setTimeout(resolve, 15_000)),
      ]);

      const lines = raw
        .split(/\r?\n/)
        .filter(Boolean)
        .map((text) => JSON.parse(text));
      assert.deepEqual(lines[0], { ready: true });
      for (const line of lines) {
        const kind = kindOf(line);
        assert.ok(
          Object.hasOwn(allowed, kind),
          "kind: " + JSON.stringify(line),
        );
        assert.deepEqual(
          Object.keys(line).sort(),
          [...allowed[kind]].sort(),
          "keys: " + JSON.stringify(line),
        );
        if (line.event)
          assert.notEqual(eventData(line), null, JSON.stringify(line));
      }
      assert.equal(refused, 0, "every event line passed the check");
      // Nothing typed and no title, in any form, in anything it said.
      for (const secret of [secretText, "hunter2", fakeTitle, "Q7Z"])
        assert.ok(!raw.includes(secret), "leaked: " + secret);
      assert.ok(
        !JSON.stringify(heard).includes("hunter2"),
        "nothing typed reached the session",
      );
      // When the form was chosen, the helper heard it being used.
      if (chosen?.pid === formPid) {
        assert.equal(chosen.app, "powershell.exe");
        const kinds = new Set(heard.map((e) => e.event));
        console.log(`Watch: heard ${heard.length} events: ${[...kinds]}`);
        assert.ok(kinds.has("focus"), "focus changes were heard");
        for (const e of heard.filter((e) => e.event === "typed"))
          assert.equal(e.role, "edit");
      }
    } finally {
      try {
        shown.kill();
      } catch {}
    }
  },
);
