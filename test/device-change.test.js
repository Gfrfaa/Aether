const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const {
  createChanger,
  changeKinds,
  readKinds,
  requestLine,
  resultData,
  script,
} = require("../app/controls/device-change");
const { script: readScript } = require("../app/controls/device");

const turn = () => new Promise(setImmediate);

// No Windows calls. The test plays the helper's side of every line.
function bridge(limits) {
  const children = [];
  const changer = createChanger((file, args, options) => {
    const child = new EventEmitter();
    child.exitCode = null;
    child.command = { file, args, options };
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.lines = [];
    child.stdin.on("data", (chunk) =>
      child.lines.push(...chunk.toString().split("\n").filter(Boolean)),
    );
    child.kill = () => {
      child.killed = true;
      child.exitCode = 1;
    };
    children.push(child);
    return child;
  }, limits);
  const latest = () => children.at(-1);
  return {
    changer,
    children,
    get asked() {
      return (latest()?.lines ?? []).map(JSON.parse);
    },
    send(value) {
      latest().stdout.write(JSON.stringify(value) + "\r\n");
    },
    hello() {
      this.send({ ready: true });
    },
    answer(result, id = this.asked.at(-1).id) {
      this.send({ id, result });
    },
  };
}

test("only the fixed kinds with one typed value are ever sent", () => {
  assert.deepEqual(Object.keys(changeKinds).sort(), [
    "bluetooth",
    "brightness",
    "hotspot",
    "keepdisplay",
    "lock",
    "micmute",
    "mute",
    "plan",
    "projection",
    "refresh",
    "resolution",
    "volume",
    "wifi",
    "wificonnect",
  ]);
  assert.deepEqual([...readKinds].sort(), [
    "display",
    "power",
    "radios",
    "screen",
    "sound",
    "tethering",
  ]);
  for (const [request, line] of [
    [{ id: 1, kind: "sound" }, '{"id":1,"kind":"sound"}'],
    [{ id: 2, kind: "screen" }, '{"id":2,"kind":"screen"}'],
    [{ id: 3, kind: "volume", value: 0 }, '{"id":3,"kind":"volume","value":0}'],
    [
      { id: 4, kind: "brightness", value: 100 },
      '{"id":4,"kind":"brightness","value":100}',
    ],
    [
      { id: 5, kind: "mute", value: false },
      '{"id":5,"kind":"mute","value":false}',
    ],
    [
      { id: 6, kind: "micmute", value: true },
      '{"id":6,"kind":"micmute","value":true}',
    ],
    [
      { id: 7, kind: "lock", value: true },
      '{"id":7,"kind":"lock","value":true}',
    ],
  ])
    assert.equal(requestLine(request), line + "\n");
  for (const odd of [
    null,
    [],
    "volume",
    { id: 1, kind: "volume" },
    { id: 1, kind: "volume", value: 101 },
    { id: 1, kind: "volume", value: -1 },
    { id: 1, kind: "volume", value: 50.5 },
    { id: 1, kind: "volume", value: "50" },
    { id: 1, kind: "volume", value: true },
    { id: 1, kind: "mute", value: 1 },
    { id: 1, kind: "mute", value: "true" },
    { id: 1, kind: "lock", value: false },
    { id: 1, kind: "lock" },
    { id: 1, kind: "sound", value: 1 },
    { id: 1, kind: "VOLUME", value: 1 },
    { id: 1, kind: "registry", value: 1 },
    { id: 1, kind: "theme", value: true },
    { id: 1, kind: "nightlight", value: true },
    { id: 1, kind: "volume", value: 5, path: "HKCU" },
    { id: 1, kind: "volume", value: 5, command: "Set-ItemProperty" },
    { id: 0, kind: "sound" },
    { id: 2 ** 31, kind: "sound" },
    { id: "1", kind: "sound" },
  ])
    assert.equal(requestLine(odd), null, JSON.stringify(odd));
});

test("the change script is constant, checks requests itself and uses supported interfaces only", () => {
  assert.doesNotMatch(script, /\$\{/);
  assert.match(script, /\$reads = 'sound', 'screen'/);
  assert.match(script, /\$levels = 'volume', 'brightness'/);
  assert.match(script, /\$switches = 'mute', 'micmute'/);
  assert.match(script, /\$text\.Length -le 256/);
  // Elevated: change nothing (08-plan S6).
  assert.match(
    script,
    /if \(Test-Elevated\) \{ \$answer\.state = Get-ElevatedState; return \$answer \}/,
  );
  for (const used of [
    "IAudioEndpointVolume",
    "GetDefaultAudioEndpoint",
    "WmiMonitorBrightness",
    "WmiSetBrightness",
    "LockWorkStation",
  ])
    assert.ok(script.includes(used), used);
  // Never the registry, a policy, a shell, another program or text that runs.
  for (const banned of [
    /HKCU|HKLM|Registry|ItemProperty|reg(?:\.exe)?\s+add/i,
    /Invoke-Expression|\biex\b|\[ScriptBlock\]|Start-Process|cmd\.exe|powercfg|rundll32/i,
    /New-Item|Out-File|Remove-|Stop-Process|Set-Content/i,
    /IPolicyConfig|SystemUsesLightTheme|NightLight|QuietHours|airplane/i,
    /runas|Verb|consent\.exe|credential/i,
  ])
    assert.doesNotMatch(script, banned, String(banned));
  // The read-only helper stays read-only.
  assert.doesNotMatch(readScript, /Add-Type|LockWorkStation|WmiSetBrightness/);
});

test("replies are checked, bounded and copied", () => {
  assert.deepEqual(
    resultData("sound", { volume: 40, muted: false, micMuted: null }),
    {
      volume: 40,
      muted: false,
      micMuted: null,
    },
  );
  assert.deepEqual(resultData("screen", { level: 70 }), { level: 70 });
  assert.deepEqual(
    resultData("volume", { state: "done", before: 70, after: 40 }),
    { state: "done", before: 70, after: 40 },
  );
  assert.deepEqual(
    resultData("lock", { state: "done", before: null, after: null }),
    {
      state: "done",
      before: null,
      after: null,
    },
  );
  for (const [kind, odd] of [
    ["sound", { volume: 101, muted: false, micMuted: false }],
    ["sound", { volume: 4, muted: "no", micMuted: false }],
    ["sound", { volume: 4, muted: false }],
    ["screen", { level: -1 }],
    ["screen", { level: 5, extra: 1 }],
    ["volume", { state: "done", before: 70, after: null }],
    ["volume", { state: "done", before: 70, after: 40.5 }],
    ["volume", { state: "weird", before: 1, after: 2 }],
    ["volume", { state: "elevated", before: null, after: 5 }],
    ["mute", { state: "done", before: 0, after: 1 }],
    ["lock", { state: "done", before: 1, after: null }],
    ["volume", { state: "done", before: 1, after: 2, note: "x" }],
    ["volume", null],
    ["registry", { state: "done", before: 1, after: 2 }],
  ])
    assert.equal(resultData(kind, odd), null, kind + " " + JSON.stringify(odd));
});

test("a change is one line to one helper, and its answer comes from Windows", async () => {
  const desk = bridge();
  const pending = desk.changer.change("volume", 40);
  desk.hello();
  await turn();
  assert.deepEqual(desk.asked, [{ id: 1, kind: "volume", value: 40 }]);
  desk.answer({ state: "done", before: 70, after: 40 });
  assert.deepEqual(await pending, { state: "done", before: 70, after: 40 });
  const read = desk.changer.read("sound");
  await turn();
  desk.answer({ volume: 40, muted: false, micMuted: true });
  assert.deepEqual(await read, { volume: 40, muted: false, micMuted: true });
  assert.equal(desk.children.length, 1, "one helper");
  // Its own PowerShell, with the same minimal environment as the others.
  const { file, args, options } = desk.children[0].command;
  assert.match(file, /\\System32\\WindowsPowerShell\\v1\.0\\powershell\.exe$/i);
  assert.equal(args.at(-1), script);
  assert.equal(options.shell, false);
  for (const key of Object.keys(options.env))
    assert.doesNotMatch(key, /KEY|TOKEN|SECRET|ANTHROPIC|OPENAI|CLAUDE/i);
  desk.changer.close();
});

test("an odd change never reaches the helper, and nothing starts for it", async () => {
  const desk = bridge();
  for (const [kind, value] of [
    ["volume", 101],
    ["volume", "40"],
    ["mute", 1],
    ["lock", false],
    ["theme", true],
    ["sound", undefined],
  ])
    assert.equal(await desk.changer.change(kind, value), null, kind);
  assert.equal(await desk.changer.read("volume"), null);
  assert.equal(desk.children.length, 0, "nothing started");
});

test("a slow change times out once and is not tried again", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const desk = bridge({ timeout: 1000 });
  const pending = desk.changer.change("brightness", 30);
  desk.hello();
  await turn();
  t.mock.timers.tick(1000);
  assert.equal(await pending, null);
  assert.equal(desk.children[0].killed, true);
  assert.equal(desk.asked.length, 1, "no retry");
});

test("a cancelled change is never sent", async () => {
  const desk = bridge();
  const controller = new AbortController();
  controller.abort();
  assert.equal(
    await desk.changer.change("volume", 10, { signal: controller.signal }),
    null,
  );
  assert.equal(desk.children.length, 0);
});

test("off Windows there is no change helper", async () => {
  const changer = createChanger(false);
  assert.equal(await changer.change("volume", 10), null);
  assert.equal(await changer.read("sound"), null);
});

// The real helper, on a Windows runner (CI: windows-latest). Only the two
// read kinds and odd requests are sent: nothing on the runner changes.
test(
  "Windows runs the fixed change script, refuses odd requests and reads sound and screen",
  { skip: process.platform !== "win32" },
  () => {
    const { spawnSync } = require("node:child_process");
    const desk = bridge();
    const pending = desk.changer.read("sound");
    desk.changer.close();
    void pending;
    const { file, args, options } = desk.children[0].command;
    const odd = [
      { id: 1, kind: "volume" },
      { id: 2, kind: "volume", value: 101 },
      { id: 3, kind: "mute", value: 1 },
      { id: 4, kind: "lock", value: false },
      { id: 5, kind: "theme", value: true },
      { id: 6, kind: "sound", value: 1 },
    ];
    const asked = [
      { id: 10, kind: "sound" },
      { id: 11, kind: "screen" },
    ];
    const input = [...odd, ...asked]
      .map((line) => JSON.stringify(line))
      .concat("[1]", "x".repeat(300))
      .join("\n");
    const result = spawnSync(file, args, {
      ...options,
      stdio: "pipe",
      input: input + "\n",
      encoding: "utf8",
      timeout: 120_000,
    });
    assert.equal(result.status, 0, String(result.error?.code ?? ""));
    const lines = result.stdout.trim().split(/\r?\n/).map(JSON.parse);
    assert.deepEqual(lines[0], { ready: true });
    assert.deepEqual(
      lines.slice(1, 1 + odd.length),
      odd.map(({ id }) => ({ id, error: true })),
    );
    for (const [i, { id, kind }] of asked.entries()) {
      const answer = lines[1 + odd.length + i];
      assert.equal(answer.id, id, kind);
      // A runner has no speakers or built-in screen: values may be null, but
      // the shape holds.
      if (answer.result !== null)
        assert.notEqual(resultData(kind, answer.result), null, kind);
    }
  },
);

// Mutation proof (docs/overnight/DM2-MUTATIONS.md): each test below failed
// against one deliberate break of the code it names.

test("the script's own request check holds exactly the fixed kinds (DEVICE-8)", () => {
  for (const line of [
    "$reads = 'sound', 'screen', 'radios', 'power', 'display', 'tethering'",
    "$levels = 'volume', 'brightness'",
    "$switches = 'mute', 'micmute', 'wifi', 'bluetooth', 'hotspot'",
    "$planNames = 'balanced', 'performance', 'saver'",
    "$projections = 'internal', 'clone', 'extend', 'external'",
  ])
    assert.ok(
      script.split(/\r?\n/).some((row) => row.trim() === line),
      line,
    );
});

test("the script reads before, skips a value already as asked and reads back after (DEVICE-10)", () => {
  const body = script.slice(script.indexOf("function Invoke-Change"));
  const order = [
    "if (Test-Elevated) { $answer.state = Get-ElevatedState; return $answer }",
    "$answer.before = Read-Value $kind",
    "if (Test-Same $kind $answer.before $value) { $answer.after = $answer.before; $answer.state = 'same'; return $answer }",
    "if (!(Test-Listed $kind $value)) { $answer.state = 'unlisted'; return $answer }",
    "if (Write-Value $kind $value) {",
    "$answer.after = Read-Value $kind",
  ];
  let at = 0;
  for (const step of order) {
    const found = body.indexOf(step, at);
    assert.ok(found > -1, step);
    at = found + step.length;
  }
  // The answer's after value is only ever what Windows reads back.
  assert.equal([...body.matchAll(/\$answer\.after = /g)].length, 2);
});

test("an elevation check that fails counts as elevated (DEVICE-14)", () => {
  const start = script.indexOf("function Test-Elevated");
  const body = script.slice(start, script.indexOf("\n}\n", start));
  assert.match(body, /\} catch \{ return \$true \}/);
  assert.doesNotMatch(body, /return \$false/);
});

test("the change helper leaves after a minute without a change (DEVICE-14)", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const desk = bridge();
  const pending = desk.changer.change("volume", 40);
  desk.hello();
  await turn();
  desk.answer({ state: "done", before: 70, after: 40 });
  await pending;
  t.mock.timers.tick(59_999);
  assert.notEqual(desk.children[0].killed, true, "still there before a minute");
  t.mock.timers.tick(1);
  assert.equal(desk.children[0].killed, true, "gone after a minute");
});
