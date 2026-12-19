const { monitorEventLoopDelay, performance } = require("node:perf_hooks");

// Local performance diagnostics. Durations are always kept, a few hundred
// numbers per name, which costs nothing noticeable. Resource sampling only
// runs when diagnostics are switched on, so it never adds idle work.
// Only names and numbers are stored: never commands, text or screen content.
const limit = 500;

function summary(values) {
  if (!values.length) return { count: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  // Nearest-rank percentiles, like docs/benchmarks.
  const rank = (p) => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
  const round = (v) => Math.round(v * 100) / 100;
  return {
    count: sorted.length,
    median: round(rank(0.5)),
    p95: round(rank(0.95)),
    max: round(sorted.at(-1)),
  };
}

class Perf {
  constructor({ now = () => performance.now() } = {}) {
    this.now = now;
    this.series = new Map();
    this.samples = [];
    this.sampler = null;
  }
  record(name, value) {
    if (typeof name !== "string" || !Number.isFinite(value)) return;
    let list = this.series.get(name);
    if (!list) this.series.set(name, (list = []));
    list.push(value);
    if (list.length > limit) list.shift();
  }
  // const done = perf.start("capture.frame"); ... done();
  start(name) {
    const began = this.now();
    let ended = false;
    return () => {
      if (ended) return;
      ended = true;
      this.record(name, this.now() - began);
    };
  }
  stats(name) {
    return summary(this.series.get(name) || []);
  }
  // Samples come from a function so tests and the benchmark can supply
  // their own. In the app it reads Electron's process metrics.
  startSampling(read, { intervalMs = 1000, label = () => "" } = {}) {
    this.stopSampling();
    const resolution = 10;
    const loop = monitorEventLoopDelay({ resolution });
    loop.enable();
    const tick = () => {
      try {
        const sample = read();
        this.samples.push({
          at: Math.round(this.now()),
          state: label(),
          ...sample,
          // The histogram measures each timer tick, so the tick itself is
          // subtracted to leave the delay.
          loopP95:
            Math.round(
              Math.max(0, loop.percentile(95) / 1e6 - resolution) * 100,
            ) / 100,
        });
        if (this.samples.length > 3600) this.samples.shift();
      } catch {
        // A failed reading is skipped, never fatal.
      }
      loop.reset();
    };
    const timer = setInterval(tick, intervalMs);
    timer.unref?.();
    this.sampler = { timer, loop };
  }
  stopSampling() {
    if (!this.sampler) return;
    clearInterval(this.sampler.timer);
    this.sampler.loop.disable();
    this.sampler = null;
  }
  get sampling() {
    return !!this.sampler;
  }
  // Per state: median, p95 and max of every numeric field.
  sampleSummary() {
    const byState = {};
    for (const sample of this.samples) {
      const state = (byState[sample.state || "all"] ??= {});
      for (const [key, value] of Object.entries(sample))
        if (key !== "at" && key !== "state" && Number.isFinite(value))
          (state[key] ??= []).push(value);
    }
    return Object.fromEntries(
      Object.entries(byState).map(([state, fields]) => [
        state,
        Object.fromEntries(
          Object.entries(fields).map(([key, values]) => [key, summary(values)]),
        ),
      ]),
    );
  }
  report() {
    return {
      spans: Object.fromEntries(
        [...this.series.keys()].sort().map((name) => [name, this.stats(name)]),
      ),
      states: this.sampleSummary(),
    };
  }
}

// One reading of every Electron process, added up. CPU is percent of one
// core since the last reading. Private memory is what the processes alone
// hold, available on Windows and macOS; the working set counts shared pages
// in every process, so it overstates the total.
function readMetrics(app) {
  const metrics = app.getAppMetrics();
  let cpu = 0;
  let workingSetMB = 0;
  let privateMB = 0;
  let gpuCpu = 0;
  for (const m of metrics) {
    cpu += m.cpu?.percentCPUUsage || 0;
    workingSetMB += (m.memory?.workingSetSize || 0) / 1024;
    privateMB += (m.memory?.privateBytes || 0) / 1024;
    if (m.type === "GPU") gpuCpu += m.cpu?.percentCPUUsage || 0;
  }
  const round = (v) => Math.round(v * 10) / 10;
  return {
    processes: metrics.length,
    cpu: round(cpu),
    gpuProcessCpu: round(gpuCpu),
    workingSetMB: round(workingSetMB),
    ...(privateMB > 0 && { privateMB: round(privateMB) }),
  };
}

const perf = new Perf();
module.exports = { Perf, perf, summary, readMetrics };
