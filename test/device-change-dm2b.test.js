const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  changeKinds,
  readKinds,
  requestLine,
  resultData,
  script,
} = require("../app/controls/device-change");

// DM2b: the rest of Tier 1 in the change helper. Every kind takes one typed
// value, checked here and again by the script itself.

test("the DM2b kinds take one typed value each", () => {
  for (const kind of [
    "wifi",
    "bluetooth",
    "hotspot",
    "plan",
    "projection",
    "resolution",
    "refresh",
    "keepdisplay",
    "wificonnect",
  ])
    assert.ok(Object.hasOwn(changeKinds, kind), kind);
  for (const kind of ["radios", "power", "display", "tethering"])
    assert.ok(readKinds.includes(kind), kind);
  const ok = [
    [{ id: 1, kind: "radios" }, '{"id":1,"kind":"radios"}'],
    [
      { id: 1, kind: "wifi", value: false },
      '{"id":1,"kind":"wifi","value":false}',
    ],
    [
      { id: 1, kind: "plan", value: "balanced" },
      '{"id":1,"kind":"plan","value":"balanced"}',
    ],
    [
      { id: 1, kind: "projection", value: "extend" },
      '{"id":1,"kind":"projection","value":"extend"}',
    ],
    [
      { id: 1, kind: "resolution", value: { width: 1920, height: 1080 } },
      '{"id":1,"kind":"resolution","value":{"width":1920,"height":1080}}',
    ],
    [
      { id: 1, kind: "refresh", value: 120 },
      '{"id":1,"kind":"refresh","value":120}',
    ],
    [
      { id: 1, kind: "keepdisplay", value: true },
      '{"id":1,"kind":"keepdisplay","value":true}',
    ],
    [
      { id: 1, kind: "wificonnect", value: "Home Net 5G" },
      '{"id":1,"kind":"wificonnect","value":"Home Net 5G"}',
    ],
  ];
  for (const [request, line] of ok)
    assert.equal(requestLine(request), line + "\n");
  for (const odd of [
    { id: 1, kind: "wifi", value: "off" },
    { id: 1, kind: "plan", value: "ultimate" },
    { id: 1, kind: "plan", value: "381b4222-f694-41f0-9685-ff5bb260df2e" },
    { id: 1, kind: "projection", value: "mirror" },
    { id: 1, kind: "resolution", value: { width: 1920 } },
    { id: 1, kind: "resolution", value: { width: 1920, height: 1080, hz: 60 } },
    { id: 1, kind: "resolution", value: { width: 99999, height: 1080 } },
    { id: 1, kind: "resolution", value: { width: 1920.5, height: 1080 } },
    { id: 1, kind: "resolution", value: [1920, 1080] },
    { id: 1, kind: "refresh", value: 1000 },
    { id: 1, kind: "refresh", value: 10 },
    { id: 1, kind: "keepdisplay", value: false },
    { id: 1, kind: "wificonnect", value: "" },
    { id: 1, kind: "wificonnect", value: "x".repeat(33) },
    { id: 1, kind: "wificonnect", value: "Home\nNet" },
    { id: 1, kind: "wificonnect", value: "Home\u202eNet" },
    { id: 1, kind: "wificonnect", value: "Home\u2028Net" },
    { id: 1, kind: "wificonnect", value: 5 },
    { id: 1, kind: "radios", value: 1 },
  ])
    assert.equal(requestLine(odd), null, JSON.stringify(odd));
});

test("DM2b replies are checked, bounded and copied", () => {
  assert.deepEqual(resultData("radios", { wifi: true, bluetooth: null }), {
    wifi: true,
    bluetooth: null,
  });
  assert.deepEqual(resultData("power", { plan: "balanced" }), {
    plan: "balanced",
  });
  assert.deepEqual(
    resultData("display", {
      width: 1920,
      height: 1080,
      hz: 60,
      projection: "extend",
    }),
    { width: 1920, height: 1080, hz: 60, projection: "extend" },
  );
  assert.deepEqual(
    resultData("resolution", {
      state: "done",
      before: { width: 2560, height: 1600 },
      after: { width: 1920, height: 1080 },
    }),
    {
      state: "done",
      before: { width: 2560, height: 1600 },
      after: { width: 1920, height: 1080 },
    },
  );
  assert.deepEqual(
    resultData("wifi", { state: "unsupported", before: null, after: null }),
    {
      state: "unsupported",
      before: null,
      after: null,
    },
  );
  // A network connect reports no name and no value at all.
  assert.deepEqual(
    resultData("wificonnect", { state: "done", before: null, after: null }),
    {
      state: "done",
      before: null,
      after: null,
    },
  );
  for (const [kind, odd] of [
    ["radios", { wifi: "on", bluetooth: null }],
    ["radios", { wifi: true }],
    ["power", { plan: "other" }],
    ["display", { width: 1920, height: 1080, hz: 60 }],
    [
      "display",
      { width: 1920, height: 1080, hz: 60, projection: "extend", name: "DELL" },
    ],
    ["plan", { state: "done", before: "balanced", after: "turbo" }],
    ["wificonnect", { state: "done", before: "Home", after: "Home" }],
    [
      "resolution",
      {
        state: "done",
        before: { width: 1 },
        after: { width: 1920, height: 1080 },
      },
    ],
    ["keepdisplay", { state: "done", before: 1, after: null }],
  ])
    assert.equal(resultData(kind, odd), null, kind + JSON.stringify(odd));
});

test("the DM2b script uses supported interfaces only and never a command line", () => {
  for (const used of [
    "Windows.Devices.Radios.Radio",
    "RequestAccessAsync",
    "SetStateAsync",
    "PowerGetActiveScheme",
    "PowerSetActiveScheme",
    "NetworkOperatorTetheringManager",
    "SetDisplayConfig",
    "QueryDisplayConfig",
    "ChangeDisplaySettingsEx",
    "EnumDisplaySettings",
    "WlanGetProfileList",
    "WlanConnect",
  ])
    assert.ok(script.includes(used), used);
  for (const banned of [
    /netsh|powercfg|DisplaySwitch|reg(?:\.exe)?\s|Start-Process|Invoke-Expression|\biex\b|cmd\.exe/i,
    /WlanGetProfile\b|keyMaterial|WlanSetProfile|WlanDeleteProfile/i,
    /Out-File|Set-Content|New-Item|Remove-Item/i,
  ])
    assert.doesNotMatch(script, banned, String(banned));
  // A plan is one of three fixed Windows plans, by their documented GUIDs.
  for (const guid of [
    "381b4222-f694-41f0-9685-ff5bb260df2e",
    "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c",
    "a1841308-3541-4fab-bc81-f71556f20b4a",
  ])
    assert.ok(script.includes(guid), guid);
  // A network name is only ever compared with Windows' own list, exactly,
  // and the profile Windows listed is what connects.
  assert.match(
    script,
    /string\.Equals\(listed, name, StringComparison\.Ordinal\)/,
  );
  // The display mode asked for must be one Windows itself lists.
  assert.match(script, /function Test-Mode/);
});
