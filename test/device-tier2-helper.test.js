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

test("replies are checked, bounded and copied; no path ever comes back", () => {
  assert.deepEqual(resultData("self", { elevated: false }), {
    elevated: false,
  });
  assert.deepEqual(
    resultData("apps", { apps: [{ token: "a1", name: "Spotify" }] }),
    { apps: [{ token: "a1", name: "Spotify" }] },
  );
  assert.deepEqual(resultData("bin", { items: 2, bytes: 5 }), {
    items: 2,
    bytes: 5,
  });
  assert.deepEqual(resultData("temp", { plan: "p1", items: 2, bytes: 5 }), {
    plan: "p1",
    items: 2,
    bytes: 5,
  });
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
    ["closeapp", { state: "weird", done: 0, skipped: 0 }],
    ["closeapp", { state: "done", done: 1, skipped: 0, name: "x" }],
    ["self", { elevated: "no" }],
  ])
    assert.equal(resultData(kind, odd), null, kind + JSON.stringify(odd));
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
  // and SkyFall itself, other sessions and Windows' own programs are refused.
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
  ])
    assert.match(script, new RegExp(`'${name}'`), name);
  // Files: the helper's own list, re-checked by size, time and file id, never
  // following a link, and recycled, not deleted.
  assert.match(script, /ReparsePoint/);
  assert.match(script, /FOF_ALLOWUNDO|0x40/);
  // Never a shell, the registry, runas, a service or another program.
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
    /if \(Test-Elevated\) \{ \$answer\.state = 'elevated'; return \$answer \}/,
  );
});
