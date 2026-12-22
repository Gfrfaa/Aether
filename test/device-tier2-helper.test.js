const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  changeKinds,
  readKinds,
  requestLine,
  resultData,
  script,
} = require("../app/controls/device-tier2");

// The Tier 2 helper (DM3): a fourth constant PowerShell helper of the same
// kind. Only tokens it issued itself, fixed choices and counts travel to it.

test("only fixed kinds with one typed value are ever sent", () => {
  assert.deepEqual(Object.keys(changeKinds).sort(), [
    "cleantemp",
    "closeapp",
    "emptybin",
    "endprocess",
    "forgetwifi",
    "power",
  ]);
  assert.deepEqual([...readKinds].sort(), ["apps", "bin", "self", "temp"]);
  for (const [request, line] of [
    [{ id: 1, kind: "apps" }, '{"id":1,"kind":"apps"}'],
    [
      { id: 2, kind: "closeapp", value: ["a1", "a22"] },
      '{"id":2,"kind":"closeapp","value":["a1","a22"]}',
    ],
    [
      { id: 3, kind: "emptybin", value: { items: 3, bytes: 10 } },
      '{"id":3,"kind":"emptybin","value":{"items":3,"bytes":10}}',
    ],
    [
      { id: 4, kind: "cleantemp", value: "p7" },
      '{"id":4,"kind":"cleantemp","value":"p7"}',
    ],
    [
      { id: 5, kind: "power", value: "restart" },
      '{"id":5,"kind":"power","value":"restart"}',
    ],
    [
      { id: 6, kind: "forgetwifi", value: "Home Net" },
      '{"id":6,"kind":"forgetwifi","value":"Home Net"}',
    ],
  ])
    assert.equal(requestLine(request), line + "\n");
  for (const odd of [
    { id: 1, kind: "closeapp", value: [] },
    {
      id: 1,
      kind: "closeapp",
      value: ["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9"],
    },
    { id: 1, kind: "closeapp", value: [1234] },
    { id: 1, kind: "closeapp", value: ["notepad.exe"] },
    { id: 1, kind: "endprocess", value: "a1" },
    { id: 1, kind: "emptybin", value: { items: 3 } },
    { id: 1, kind: "emptybin", value: { items: -1, bytes: 0 } },
    { id: 1, kind: "cleantemp", value: "C:\\Users\\x\\AppData\\Local\\Temp" },
    { id: 1, kind: "power", value: "hibernate" },
    { id: 1, kind: "power", value: "restart /t 0" },
    { id: 1, kind: "forgetwifi", value: "" },
    { id: 1, kind: "forgetwifi", value: "a\nb" },
    { id: 1, kind: "apps", value: 1 },
    { id: 1, kind: "uninstall", value: "x" },
  ])
    assert.equal(requestLine(odd), null, JSON.stringify(odd));
});

test("replies are checked, bounded and copied; no file path ever comes back", () => {
  assert.deepEqual(resultData("self", { elevated: true, uacOff: true }), {
    elevated: true,
    uacOff: true,
  });
  assert.deepEqual(
    resultData("apps", { apps: [{ token: "a1", name: "Spotify" }] }),
    { apps: [{ token: "a1", name: "Spotify" }] },
  );
  assert.deepEqual(resultData("bin", { items: 2, bytes: 5 }), {
    items: 2,
    bytes: 5,
  });
  // A plan must name its folder for the question (final review 1).
  assert.equal(resultData("temp", { plan: "p1", items: 2, bytes: 5 }), null);
  // Final review 1, findings 2 and 3: the temp folder itself comes back for
  // the question (no file in it), a refusal is one of two words, and
  // "removed" means not all went to the Recycle Bin.
  const folder = "C:\\Users\\Sam\\AppData\\Local\\Temp";
  assert.deepEqual(
    resultData("temp", { plan: "p1", items: 2, bytes: 5, folder }),
    { plan: "p1", items: 2, bytes: 5, folder },
  );
  assert.deepEqual(resultData("temp", { refused: "folder" }), {
    refused: "folder",
  });
  assert.deepEqual(resultData("temp", { refused: "bin" }), { refused: "bin" });
  assert.deepEqual(
    resultData("cleantemp", { state: "removed", done: 3, skipped: 0 }),
    { state: "removed", done: 3, skipped: 0 },
  );
  assert.deepEqual(
    resultData("cleantemp", { state: "partly", done: 3, skipped: 1 }),
    { state: "partly", done: 3, skipped: 1 },
  );
  for (const [kind, odd] of [
    ["apps", { apps: [{ token: "a1", name: "C:\\Program Files\\x.exe" }] }],
    ["apps", { apps: [{ token: "a1", name: "Spotify", path: "C:\\x" }] }],
    ["apps", { apps: [{ token: "../1", name: "Spotify" }] }],
    ["apps", { apps: new Array(65).fill({ token: "a1", name: "x" }) }],
    ["temp", { plan: "p1", items: 2, bytes: 5, files: ["C:\\x"] }],
    ["bin", { items: 2 }],
    ["temp", { refused: "other" }],
    ["temp", { plan: "p1", items: 2, bytes: 5, folder: "\\\\server\\x" }],
    ["temp", { plan: "p1", items: 2, bytes: 5, folder: "C:\\x\nC:\\y" }],
    ["temp", { plan: "p1", items: 2, bytes: 5, folder: "x".repeat(261) }],
    ["closeapp", { state: "weird", done: 0, skipped: 0 }],
    ["closeapp", { state: "done", done: 1, skipped: 0, name: "x" }],
    ["self", { elevated: "no", uacOff: false }],
    ["self", { elevated: true }],
  ])
    assert.equal(resultData(kind, odd), null, kind + JSON.stringify(odd));
});

test("L15 only a confirmed UAC refusal can report a pending restart", () => {
  const self = { elevated: true, uacOff: true, restartRequired: true };
  assert.deepEqual(resultData("self", self), self);
  assert.equal(resultData("self", { ...self, restartRequired: 1 }), null);
  assert.equal(resultData("self", { ...self, uacOff: false }), null);
  assert.match(script, /Registry\]::GetValue\(.*'EnableLUA'/);
  assert.doesNotMatch(script, /SetValue|Set-ItemProperty|reg\.exe/i);
});

test("the Tier 2 script is constant, checks requests itself and uses supported interfaces only", () => {
  assert.doesNotMatch(script, /\$\{/);
  for (const used of [
    "CloseMainWindow",
    "SHQueryRecycleBin",
    "SHEmptyRecycleBin",
    "SHFileOperation",
    "InitiateSystemShutdownEx",
    "AbortSystemShutdown",
    "ExitWindowsEx",
    "SetSuspendState",
    "WlanDeleteProfile",
    "GetFileInformationByHandle",
  ])
    assert.ok(script.includes(used), used);
  // A process is re-checked by its start time and program, never by name,
  // and Aether itself, other sessions and Windows' own programs are refused.
  assert.match(script, /StartTime\.Ticks -ne \$known\.Start/);
  assert.match(script, /\$protected = /);
  for (const name of [
    "lsass",
    "csrss",
    "winlogon",
    "MsMpEng",
    "consent",
    "LogonUI",
    "explorer",
    // Final review 1, finding 7.
    "ShellExperienceHost",
    "StartMenuExperienceHost",
    "SearchHost",
    "TextInputHost",
    "ApplicationFrameHost",
    "SystemSettings",
    "LockApp",
    "RuntimeBroker",
    "smartscreen",
    "SecurityHealthHost",
    "WindowsTerminal",
    "cmd",
    "pwsh",
  ])
    assert.match(script, new RegExp(`'${name}'`), name);
  // Files: the helper's own list, re-checked by size, time and file id, never
  // following a link, and recycled, not deleted.
  assert.match(script, /ReparsePoint/);
  assert.match(script, /FOF_ALLOWUNDO|0x40/);
  // Final review 1: Windows is asked to warn instead of deleting for good
  // (FOF_WANTNUKEWARNING), the root is the account's own known temp folder,
  // never TEMP or TMP as inherited, and the bin's count is checked after.
  assert.match(script, /0x4000/);
  assert.doesNotMatch(script, /GetTempPath/);
  assert.match(script, /LocalApplicationData/);
  assert.match(script, /\$answer\.state = 'removed'/);
  // Never a shell, registry provider commands, runas, a service or another program.
  for (const banned of [
    /Invoke-Expression|\biex\b|Start-Process|cmd\.exe|shutdown\.exe|rundll32|winget/i,
    /HKCU|HKLM|ItemProperty|Set-Service|Stop-Service|runas|Verb/i,
    /Remove-Item|\.Delete\(|DeleteFile|Format-Volume|Clear-Disk/i,
    /WlanGetProfile\b|keyMaterial/i,
  ])
    assert.doesNotMatch(script, banned, String(banned));
  // Elevated: change nothing.
  assert.match(
    script,
    /if \(Test-Elevated\) \{ \$answer\.state = Get-ElevatedState; return \$answer \}/,
  );
});

// Final review 1, finding 6: the real Tier 2 helper on a Windows runner (CI:
// windows-latest). This compiles its C# and runs its read-only paths only:
// who it runs as, the apps list, the Recycle Bin counts and a temp plan,
// which lists files but changes nothing. TEMP and TMP point at a folder of
// Aether's choosing, with an old file in it; the plan must still be the
// account's own LocalAppData\Temp (finding 2) and never name that file.
test(
  "Windows: the real Tier 2 helper reads, and plans only inside the account's own temp folder",
  { skip: process.platform !== "win32", timeout: 120_000 },
  async (t) => {
    const fs = require("node:fs");
    const os = require("node:os");
    const path = require("node:path");
    const { createTier2Helper } = require("../app/controls/device-tier2");
    const fake = fs.mkdtempSync(path.join(os.homedir(), "aether-not-temp-"));
    const old = path.join(fake, "keep-me.txt");
    fs.writeFileSync(old, "not a temporary file");
    const longAgo = new Date(Date.now() - 3 * 24 * 3600 * 1000);
    fs.utimesSync(old, longAgo, longAgo);
    const saved = { TEMP: process.env.TEMP, TMP: process.env.TMP };
    process.env.TEMP = fake;
    process.env.TMP = fake;
    const helper = createTier2Helper(undefined, { timeout: 60_000 });
    t.after(() => {
      helper.close();
      for (const [name, value] of Object.entries(saved))
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      fs.rmSync(fake, { recursive: true, force: true });
    });
    const self = await helper.read("self");
    assert.equal(typeof self?.elevated, "boolean", JSON.stringify(self));
    const apps = await helper.read("apps");
    assert.ok(Array.isArray(apps?.apps), JSON.stringify(apps));
    const bin = await helper.read("bin");
    assert.ok(Number.isInteger(bin?.items), JSON.stringify(bin));
    const temp = await helper.read("temp");
    assert.ok(temp, "the temp plan came back");
    if (temp.refused) {
      // Only the bin may be the reason here; the folder is the runner's own.
      assert.equal(temp.refused, "bin");
    } else {
      const own = path.join(process.env.LOCALAPPDATA, "Temp");
      assert.equal(temp.folder.toLowerCase(), own.toLowerCase());
      assert.ok(Number.isInteger(temp.items) && temp.items <= 2000);
    }
    // Nothing was changed: the file in the fake TEMP is still there.
    assert.ok(fs.existsSync(old));
  },
);
