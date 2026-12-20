const test = require("node:test");
const assert = require("node:assert/strict");
const { setImmediate: tick } = require("node:timers/promises");
const { Perf } = require("../app/perf");
const { VoiceTiming } = require("../app/voice-timing");

function clock() {
  let t = 0;
  const perf = new Perf({ now: () => t });
  return { perf, advance: (ms) => (t += ms) };
}

test("end of speech to text and to the first spoken word", () => {
  const { perf, advance } = clock();
  const timing = new VoiceTiming({ perf });
  timing.speechEnded(360);
  advance(400);
  timing.heard();
  advance(100);
  // Only the first transcript after the end of speech counts.
  timing.heard();
  advance(1500);
  timing.spoke();
  timing.spoke();
  assert.equal(perf.stats("voice.silenceWait").median, 360);
  assert.deepEqual(perf.series.get("voice.endToText"), [400]);
  assert.deepEqual(perf.series.get("voice.endToFirstWord"), [2000]);
});

test("a spoken reply with no spoken request records nothing", () => {
  const { perf } = clock();
  const timing = new VoiceTiming({ perf });
  timing.spoke();
  timing.heard();
  assert.equal(perf.series.size, 0);
});

test("only numbers are kept, never words or audio", () => {
  const { perf, advance } = clock();
  const timing = new VoiceTiming({ perf });
  timing.speechEnded(260);
  advance(5);
  timing.heard("open the secret file");
  timing.early(true);
  const report = JSON.stringify(perf.report());
  assert.doesNotMatch(report, /secret/);
  for (const values of perf.series.values())
    assert(values.every((v) => typeof v === "number"));
});

test("cancel forgets the open request", () => {
  const { perf, advance } = clock();
  const timing = new VoiceTiming({ perf });
  timing.speechEnded(260);
  timing.cancel();
  advance(10);
  timing.heard();
  timing.spoke();
  assert(!perf.series.has("voice.endToText"));
  assert(!perf.series.has("voice.endToFirstWord"));
});

test("Speech marks the end of speech and the transcript", async () => {
  const { Speech } = require("../app/speech");
  const { perf } = clock();
  const timing = new VoiceTiming({ perf });
  let submitted;
  const speech = new Speech(
    () => {},
    (audio, pending) => (submitted = { audio, pending }),
    undefined,
    16000,
  );
  speech.timing = timing;
  speech.useLocalTranscription(async () => "hello there");
  const loud = Buffer.alloc(16000 / 25, 20);
  const quiet = Buffer.alloc(16000 / 25, 0);
  for (let i = 0; i < 20; i++) speech.push(loud);
  for (let i = 0; i < 60 && !submitted; i++) {
    speech.push(quiet);
    await tick();
  }
  assert(submitted, "the request ended");
  assert(perf.series.has("voice.silenceWait"));
  const text = await speech.transcript(
    submitted.audio,
    new AbortController().signal,
    submitted.pending,
  );
  assert.equal(text, "hello there");
  assert(perf.series.has("voice.endToText"));
  // The early transcript was used, so no second Whisper call was needed.
  assert.deepEqual(perf.series.get("voice.earlyUsed"), [1]);
  assert(!perf.series.has("voice.earlyMissed"));
});

test("the packaged Whisper warms when the microphone is armed", async () => {
  const { warmWhisper, usePackagedWhisper } = require("../app/local-services");
  let starts = 0;
  usePackagedWhisper({
    start: async () => {
      starts++;
      return "http://127.0.0.1:1/x";
    },
  });
  try {
    assert.equal(await warmWhisper(), true);
    assert.equal(starts, 1);
    // A damaged install never starts, and a failure is quiet.
    usePackagedWhisper({ incomplete: true, start: assert.fail });
    assert.equal(await warmWhisper(), false);
    usePackagedWhisper({ start: async () => assert.fail("no") });
    assert.equal(await warmWhisper(), false);
    usePackagedWhisper(null);
    assert.equal(await warmWhisper(), false);
  } finally {
    usePackagedWhisper(null);
  }
});

test("the debug script prints only voice durations", () => {
  const { voiceReport } = require("../scripts/voice-timing");
  const out = voiceReport({
    spans: {
      "voice.endToText": { count: 3, median: 412.4, p95: 800, max: 800 },
      "voice.earlyUsed": { count: 4, median: 1, p95: 1, max: 1 },
      "capture.frame": { count: 9, median: 5, p95: 6, max: 7 },
    },
  });
  assert.match(out, /end of speech to text\s+n=3 median 412 ms p95 800 ms/);
  assert.match(out, /early transcript used\s+4 times/);
  assert.doesNotMatch(out, /capture/);
  assert.match(voiceReport({}), /No voice timings yet/);
});
