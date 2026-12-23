const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const { spawnSync } = require("node:child_process");
const {
  createDevice,
  deviceKinds,
  requestLine,
  factsData,
  script,
} = require("../app/controls/device");

const turn = () => new Promise(setImmediate);

// No WMI calls. The test plays the helper's side of every line. Each start of
// the helper makes a new fake child; `desk` speaks for the newest.
function bridge(limits, create = createDevice) {
  const children = [];
  const device = create((file, args, options) => {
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
    device,
    children,
    get asked() {
      return (latest()?.lines ?? []).map(JSON.parse);
    },
    get id() {
      return this.asked.at(-1).id;
    },
    send(value) {
      latest().stdout.write(JSON.stringify(value) + "\r\n");
    },
    hello() {
      this.send({ ready: true });
    },
    answer(facts, id = this.id) {
      this.send({ id, facts });
    },
  };
}

test("aborting a sent Tier 2 change ends the helper and the next question starts a new one", async () => {
  const { createTier2Helper } = require("../app/controls/device-tier2");
  const desk = bridge({}, createTier2Helper);
  const stop = new AbortController();
  const pending = desk.device.change("cleantemp", "p1", {
    signal: stop.signal,
  });
  desk.hello();
  assert.equal(desk.asked[0].kind, "cleantemp");
  stop.abort();
  assert.equal(await pending, null);
  assert.equal(desk.children[0].killed, true);
  const next = desk.device.read("self");
  assert.equal(desk.children.length, 2);
  desk.hello();
  const result = { elevated: false, uacOff: false };
  desk.send({ id: desk.id, result });
  assert.deepEqual(await next, result);
  desk.device.close();
});

const samples = {
  cpu: { load: 12, cores: 8, top: [{ name: "chrome", percent: 6.5 }] },
  memory: {
    total: 16 * 1024 ** 3,
    free: 4 * 1024 ** 3,
    top: [{ name: "chrome", bytes: 4.1 * 1024 ** 3 }],
  },
  gpu: { load: 3, used: 512 * 1024 ** 2 },
  disks: {
    drives: [{ drive: "C:", size: 512 * 1024 ** 3, free: 100 * 1024 ** 3 }],
  },
  battery: {
    present: true,
    percent: 80,
    power: "battery",
    minutes: 190,
    health: 91,
  },
  uptime: { seconds: 3 * 86400 + 4 * 3600 },
};

test("the device kinds are the fixed six, and only they are ever sent", () => {
  assert.deepEqual([...deviceKinds].sort(), [
    "battery",
    "cpu",
    "disks",
    "gpu",
    "memory",
    "uptime",
  ]);
  for (const kind of deviceKinds)
    assert.equal(
      requestLine({ id: 1, kind }),
      JSON.stringify({ id: 1, kind }) + "\n",
    );
  for (const odd of [
    null,
    [],
    "cpu",
    { id: 1 },
    { id: 1, kind: "CPU" },
    { id: 1, kind: "run" },
    { id: 1, kind: "snapshot" },
    { id: 0, kind: "cpu" },
    { id: 1.5, kind: "cpu" },
    { id: "1", kind: "cpu" },
    { id: 2 ** 31, kind: "cpu" },
    { id: 1, kind: ["cpu"] },
    { id: 1, kind: "cpu", path: "C:\\Windows" },
    { id: 1, kind: "cpu", command: "Get-Process" },
    { id: 1, kind: "cpu", top: 5 },
    { id: 1, kind: "memory", self: 1 },
  ])
    assert.equal(requestLine(odd), null, JSON.stringify(odd));
});

test("the helper script is constant and its request check allows only the six kinds", () => {
  // The whole command is a constant: no template gaps, nothing from outside.
  assert.equal(typeof script, "string");
  assert.doesNotMatch(script, /\$\{/);
  assert.match(
    script,
    /'cpu', 'memory', 'gpu', 'disks', 'battery', 'uptime'/,
    "the allow-list of kinds",
  );
  assert.match(script, /-cnotcontains \$value\.kind/);
  assert.match(script, /\$text\.Length -le 256/);
  // Supported interfaces only, and nothing that runs text or touches files.
  for (const banned of [
    /Invoke-Expression/i,
    /\biex\b/i,
    /Start-Process/i,
    /Add-Type/i,
    /\[ScriptBlock\]/i,
    /Set-|Remove-|New-Item|Out-File|Stop-Process/i,
    /SerialNumber|UniqueID|MACAddress|IPAddress|SSID|UserName|Win32_UserAccount/i,
    /VolumeName|VolumeSerialNumber|\$\w+\.Path\b|MainModule|CommandLine/i,
  ])
    assert.doesNotMatch(script, banned, String(banned));
  for (const used of [
    "Win32_Processor",
    "Win32_OperatingSystem",
    "Win32_LogicalDisk",
    "Win32_Battery",
    "BatteryFullChargedCapacity",
    "BatteryStaticData",
    "GPUEngine",
    "GPUAdapterMemory",
    "[Diagnostics.Process]::GetProcesses()",
  ])
    assert.ok(script.includes(used), used);
});

test("the device helper starts the same PowerShell with the same minimal environment", async () => {
  const desk = bridge();
  const pending = desk.device.read("cpu");
  const { file, args, options } = desk.children[0].command;
  assert.match(file, /\\System32\\WindowsPowerShell\\v1\.0\\powershell\.exe$/i);
  assert.deepEqual(args.slice(0, -1), [
    "-NoLogo",
    "-NoProfile",
    "-NonInteractive",
    "-Mta",
    "-Command",
  ]);
  assert.equal(args.at(-1), script);
  assert.equal(options.shell, false);
  assert.equal(options.windowsHide, true);
  for (const key of Object.keys(options.env))
    assert.doesNotMatch(key, /KEY|TOKEN|SECRET|ANTHROPIC|OPENAI|CLAUDE/i);
  desk.device.close();
  assert.equal(await pending, null);
});

test("every fact is read from one helper across 100 questions, in order", async () => {
  const desk = bridge();
  for (let i = 0; i < 100; i++) {
    const kind = deviceKinds[i % deviceKinds.length];
    const pending = desk.device.read(kind);
    if (i === 0) desk.hello();
    await turn();
    assert.deepEqual(desk.asked.at(-1), { id: i + 1, kind });
    desk.answer(samples[kind]);
    assert.deepEqual(await pending, samples[kind]);
  }
  assert.equal(desk.children.length, 1);
  desk.device.close();
});

test("nothing starts or asks while idle, and the helper leaves after a minute without work", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const desk = bridge({ idle: 60_000 });
  t.mock.timers.tick(10 * 60_000);
  assert.equal(desk.children.length, 0, "no helper before a question");
  const pending = desk.device.read("uptime");
  desk.hello();
  await turn();
  desk.answer(samples.uptime);
  await pending;
  const lines = desk.asked.length;
  t.mock.timers.tick(59_000);
  assert.equal(desk.children[0].killed, undefined);
  t.mock.timers.tick(1_000);
  assert.equal(desk.children[0].killed, true, "gone after a minute idle");
  t.mock.timers.tick(10 * 60_000);
  assert.equal(desk.asked.length, lines, "no query while idle");
  assert.equal(desk.children.length, 1, "not started again by itself");
});

test("questions wait their turn and are answered once each", async () => {
  const desk = bridge();
  const first = desk.device.read("cpu");
  const second = desk.device.read("disks");
  desk.hello();
  await turn();
  assert.deepEqual(desk.asked, [{ id: 1, kind: "cpu" }]);
  desk.answer(samples.cpu, 1);
  assert.deepEqual(await first, samples.cpu);
  await turn();
  assert.deepEqual(desk.asked.at(-1), { id: 2, kind: "disks" });
  // A repeated or stale answer is never taken for the next one.
  desk.answer(samples.cpu, 1);
  desk.answer(samples.disks, 2);
  assert.deepEqual(await second, samples.disks);
  desk.device.close();
});

test("a slow counter times out cleanly and the stuck helper goes", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const desk = bridge({ timeout: 10_000 });
  const pending = desk.device.read("gpu");
  desk.hello();
  await turn();
  t.mock.timers.tick(10_000);
  assert.equal(await pending, null);
  assert.equal(desk.children[0].killed, true);
  // The next question starts a fresh helper.
  const next = desk.device.read("uptime");
  assert.equal(desk.children.length, 2);
  desk.hello();
  await turn();
  desk.answer(samples.uptime);
  assert.deepEqual(await next, samples.uptime);
  desk.device.close();
});

test("a counter Windows doesn't have is null, and a refused request is null", async () => {
  const desk = bridge();
  const gone = desk.device.read("gpu");
  desk.hello();
  await turn();
  desk.answer(null);
  assert.equal(await gone, null);
  const refused = desk.device.read("cpu");
  await turn();
  desk.send({ id: desk.id, error: true });
  assert.equal(await refused, null);
  assert.equal(desk.children.length, 1, "neither breaks the helper");
  desk.device.close();
});

test("an odd answer is unknown, and a broken line ends the helper", async () => {
  const desk = bridge();
  const odd = desk.device.read("memory");
  desk.hello();
  await turn();
  desk.answer({ total: -1, free: 2, top: [] });
  assert.equal(await odd, null);
  const broken = desk.device.read("memory");
  await turn();
  desk.send("not json");
  desk.children[0].stdout.write("{oops\n");
  assert.equal(await broken, null);
  assert.equal(desk.children[0].killed, true);
});

test("an unknown kind or a cancelled question never reaches the helper", async () => {
  const desk = bridge();
  assert.equal(await desk.device.read("processes"), null);
  assert.equal(await desk.device.read("cpu; Get-Process"), null);
  const signal = AbortSignal.abort();
  assert.equal(await desk.device.read("cpu", { signal }), null);
  assert.equal(desk.children.length, 0);
  // Cancelled while waiting for its turn: nothing is sent for it.
  const controller = new AbortController();
  const first = desk.device.read("cpu");
  const second = desk.device.read("disks", { signal: controller.signal });
  controller.abort();
  assert.equal(await second, null);
  desk.hello();
  await turn();
  desk.answer(samples.cpu);
  await first;
  await turn();
  assert.deepEqual(
    desk.asked.map((line) => line.kind),
    ["cpu"],
  );
  desk.device.close();
});

test("close() ends a question in progress and the helper", async () => {
  const desk = bridge();
  const pending = desk.device.read("battery");
  desk.hello();
  await turn();
  desk.device.close();
  assert.equal(await pending, null);
  assert.equal(desk.children[0].killed, true);
});

test("a helper that can't start is not started again and again", async () => {
  let starts = 0;
  const device = createDevice(() => {
    starts++;
    throw Error("no PowerShell");
  });
  for (let i = 0; i < 5; i++) assert.equal(await device.read("cpu"), null);
  assert.ok(starts <= 2, `${starts} starts`);
  device.close();
  assert.equal(await device.read("cpu"), null);
  assert.ok(starts <= 3);
});

test("off Windows there is no helper and every read is null", async () => {
  const device = createDevice(false);
  assert.equal(await device.read("cpu"), null);
});

test("each fact's shape is checked, bounded and copied", () => {
  for (const [kind, value] of Object.entries(samples))
    assert.deepEqual(factsData(kind, value), value, kind);
  const extra = { ...samples.uptime, serial: "ABC" };
  assert.equal(factsData("uptime", extra), null, "no extra key");
  assert.equal(factsData("cpu", { ...samples.cpu, load: 101 }), null);
  assert.equal(
    factsData("cpu", {
      ...samples.cpu,
      top: Array(6).fill(samples.cpu.top[0]),
    }),
    null,
  );
  assert.equal(
    factsData("cpu", {
      ...samples.cpu,
      top: [{ name: "a\u0000b", percent: 1 }],
    }),
    null,
  );
  assert.equal(
    factsData("memory", { ...samples.memory, free: samples.memory.total + 1 }),
    null,
  );
  assert.equal(
    factsData("disks", {
      drives: [{ drive: "\\\\server\\share", size: 1, free: 0 }],
    }),
    null,
  );
  assert.equal(
    factsData("disks", {
      drives: [
        { drive: "C:", size: 2, free: 1 },
        { drive: "C:", size: 2, free: 1 },
      ],
    }),
    null,
  );
  assert.equal(
    factsData("battery", { ...samples.battery, power: "nuclear" }),
    null,
  );
  // No battery means nothing else about it.
  assert.deepEqual(
    factsData("battery", {
      present: false,
      percent: null,
      power: null,
      minutes: null,
      health: null,
    }),
    { present: false, percent: null, power: null, minutes: null, health: null },
  );
  assert.equal(
    factsData("battery", {
      present: false,
      percent: 50,
      power: null,
      minutes: null,
      health: null,
    }),
    null,
  );
  // Missing values are null, not guesses.
  assert.deepEqual(factsData("gpu", { load: null, used: null }), {
    load: null,
    used: null,
  });
  assert.equal(factsData("uptime", { seconds: -1 }), null);
  assert.equal(factsData("nope", {}), null);
});

// The real helper, on a Windows runner (CI: windows-latest). Nothing changes:
// every kind only reads. Odd requests get an error and are never run.
test(
  "Windows runs the fixed device script and answers each kind with checked facts",
  { skip: process.platform !== "win32" },
  async () => {
    const desk = bridge();
    const pending = desk.device.read("cpu");
    desk.device.close();
    await pending;
    const { file, args, options } = desk.children[0].command;
    const odd = [
      { id: 1, kind: "run" },
      { id: 2, kind: "cpu", path: "C:\\Windows" },
      { id: 3, kind: "CPU" },
      { id: 4, kind: ["cpu"] },
      { id: 5, kind: "snapshot", self: 1 },
      { id: 6, kind: "cpu", top: 5 },
    ];
    const asked = deviceKinds.map((kind, i) => ({ id: 10 + i, kind }));
    const input = [...odd, ...asked]
      .map((line) => JSON.stringify(line))
      .concat("[1]", "x".repeat(300))
      .join("\n");
    const started = performance.now();
    const result = spawnSync(file, args, {
      ...options,
      stdio: "pipe",
      input: input + "\n",
      encoding: "utf8",
      timeout: 60_000,
    });
    console.log(
      `Device timing: all kinds ${Math.round(performance.now() - started)} ms`,
    );
    assert.equal(result.status, 0, String(result.error?.code ?? ""));
    const lines = result.stdout.trim().split(/\r?\n/).map(JSON.parse);
    assert.deepEqual(lines[0], { ready: true });
    assert.deepEqual(
      lines.slice(1, 1 + odd.length),
      odd.map(({ id }) => ({ id, error: true })),
    );
    const answers = lines.slice(1 + odd.length, 1 + odd.length + asked.length);
    for (const [i, { id, kind }] of asked.entries()) {
      assert.equal(answers[i].id, id, kind);
      // A runner may not report every counter (no battery, no GPU), but what
      // it does report has the checked shape.
      if (answers[i].facts !== null)
        assert.notEqual(
          factsData(kind, answers[i].facts),
          null,
          kind + ": " + JSON.stringify(answers[i].facts),
        );
    }
    const kinds = Object.fromEntries(
      answers.map((a, i) => [asked[i].kind, a.facts]),
    );
    assert.ok(kinds.memory?.total > 0, "memory is always reported");
    assert.ok(kinds.uptime?.seconds >= 0, "uptime is always reported");
    assert.ok(kinds.disks?.drives?.length >= 1, "a fixed drive is reported");
    assert.equal(typeof kinds.battery?.present, "boolean");
    assert.deepEqual(lines.slice(-2), [
      { id: 0, error: true },
      { id: 0, error: true },
    ]);
  },
);
