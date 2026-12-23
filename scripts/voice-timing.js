// Print how long voice took, from the diagnostics file Aether writes when it
// quits with AETHER_PERF=1 (app/voice-timing.js). The file holds only names
// and durations: no audio, no words. Nothing is uploaded.
//
//   set AETHER_PERF=1 && npm start      (talk to it a few times, then quit)
//   node scripts/voice-timing.js [diagnostics folder or perf-*.json file]
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const order = [
  ["voice.silenceWait", "pause waited after the last word"],
  ["voice.endToText", "end of speech to text"],
  ["voice.endToFirstWord", "end of speech to first spoken word"],
  ["voice.whisper.warm", "Whisper start while the mic opened"],
  ["voice.whisper.ready", "wait for Whisper before a clip"],
  ["voice.whisper.run", "one Whisper request"],
  ["voice.earlyUsed", "early transcript used"],
  ["voice.earlyMissed", "Whisper ran again at the end"],
];

function defaultFolder(platform = process.platform, env = process.env) {
  const home = os.homedir();
  const base =
    platform === "win32"
      ? env.APPDATA || path.join(home, "AppData", "Roaming")
      : platform === "darwin"
        ? path.join(home, "Library", "Application Support")
        : env.XDG_CONFIG_HOME || path.join(home, ".config");
  return path.join(base, "Aether", "diagnostics");
}
function newest(target) {
  if (fs.statSync(target).isFile()) return target;
  const files = fs
    .readdirSync(target)
    .filter((name) => /^perf-.*\.json$/.test(name))
    .sort();
  if (!files.length) throw Error("No perf-*.json in " + target + ".");
  return path.join(target, files.at(-1));
}
function voiceReport(report) {
  const spans = report?.spans || {};
  const lines = [];
  for (const [name, label] of order) {
    const s = spans[name];
    if (!s?.count) continue;
    lines.push(
      name.startsWith("voice.early")
        ? label.padEnd(40) + " " + s.count + " times"
        : label.padEnd(40) +
            " n=" +
            s.count +
            " median " +
            Math.round(s.median) +
            " ms" +
            " p95 " +
            Math.round(s.p95) +
            " ms",
    );
  }
  return lines.length
    ? lines.join("\n")
    : "No voice timings yet. Speak a few requests with AETHER_PERF=1.";
}
if (require.main === module) {
  const file = newest(process.argv[2] || defaultFolder());
  console.log(file);
  console.log(voiceReport(JSON.parse(fs.readFileSync(file, "utf8"))));
}
module.exports = { voiceReport, defaultFolder, newest };
