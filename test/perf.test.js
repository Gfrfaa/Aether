const test = require("node:test");
const assert = require("node:assert/strict");
const { Perf, summary, readMetrics } = require("../app/perf");

test("summary gives nearest-rank median, p95 and max", () => {
  assert.deepEqual(summary([]), { count: 0 });
  const values = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.deepEqual(summary(values), {
    count: 100,
    median: 50,
    p95: 95,
    max: 100,
  });
  assert.deepEqual(summary([7]), { count: 1, median: 7, p95: 7, max: 7 });
});

test("a span records once, from start to end", () => {
  let clock = 10;
  const perf = new Perf({ now: () => clock });
  const done = perf.start("capture.frame");
  clock = 34;
  done();
  clock = 90;
  done();
  assert.deepEqual(perf.stats("capture.frame"), {
    count: 1,
    median: 24,
    p95: 24,
    max: 24,
  });
});

test("only names and finite numbers are kept, and each list is bounded", () => {
  const perf = new Perf();
  perf.record("x", NaN);
  perf.record("x", "12");
  perf.record(42, 1);
  assert.equal(perf.stats("x").count, 0);
  for (let i = 0; i < 600; i++) perf.record("x", i);
  assert.equal(perf.stats("x").count, 500);
  assert.equal(perf.stats("x").max, 599);
  assert.deepEqual(Object.keys(perf.report().spans), ["x"]);
});

test("samples are summarised per state and sampling stops cleanly", async () => {
  const perf = new Perf();
  let state = "idle";
  let cpu = 0;
  perf.startSampling(() => ({ cpu: cpu++, workingSetMB: 100 }), {
    intervalMs: 5,
    label: () => state,
  });
  assert.equal(perf.sampling, true);
  await new Promise((r) => setTimeout(r, 40));
  state = "listening";
  await new Promise((r) => setTimeout(r, 40));
  perf.stopSampling();
  assert.equal(perf.sampling, false);
  const count = perf.samples.length;
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(perf.samples.length, count, "no samples after stop");
  const states = perf.report().states;
  assert.ok(states.idle.cpu.count > 0);
  assert.ok(states.listening.cpu.count > 0);
  assert.equal(states.idle.workingSetMB.median, 100);
  assert.ok(Number.isFinite(states.idle.loopP95.median));
});

test("a failing reading is skipped", async () => {
  const perf = new Perf();
  perf.startSampling(
    () => {
      throw Error("gone");
    },
    { intervalMs: 5 },
  );
  await new Promise((r) => setTimeout(r, 20));
  perf.stopSampling();
  assert.equal(perf.samples.length, 0);
});

test("process metrics are added up across processes", () => {
  const app = {
    getAppMetrics: () => [
      {
        type: "Browser",
        cpu: { percentCPUUsage: 0.5 },
        memory: { workingSetSize: 102400, privateBytes: 51200 },
      },
      {
        type: "GPU",
        cpu: { percentCPUUsage: 0.25 },
        memory: { workingSetSize: 51200, privateBytes: 25600 },
      },
      { type: "Tab", cpu: { percentCPUUsage: 0 }, memory: {} },
    ],
  };
  assert.deepEqual(readMetrics(app), {
    processes: 3,
    cpu: 0.8,
    gpuProcessCpu: 0.3,
    workingSetMB: 150,
    privateMB: 75,
  });
  // Linux reports no private bytes, so the field is left out.
  const linux = {
    getAppMetrics: () => [
      {
        type: "Browser",
        cpu: { percentCPUUsage: 1 },
        memory: { workingSetSize: 1024 },
      },
    ],
  };
  assert.equal("privateMB" in readMetrics(linux), false);
});
