const fs = require("node:fs");
const path = require("node:path");
const { writeAtomic } = require("../atomic-file");

// The record that lets Aether send Claude a picture of the screen. Only the
// owner's run of scripts/claude-probe.js, or of scripts/sight-check.js, which
// starts with the same probe, writes it, after Claude has named a picture's
// colours right. The app only reads it, and any doubt means no.
const proofFile = "claude-image.json";
const maxBytes = 1024;
const keys = ["at", "claudeVersion", "imageSeen", "version"];

// Claude Code gets a patch almost daily, so a check holds for its minor
// version. A new minor may treat a picture differently and is checked again.
function minorOf(version) {
  const found = /^(\d{1,6}\.\d{1,6})\.\d{1,6}(?:[-+][\w.+-]{1,20})?$/.exec(
    typeof version === "string" ? version : "",
  );
  return found?.[1] ?? null;
}

function provenFor(dir, version, now = Date.now) {
  try {
    const minor = minorOf(version);
    if (!minor) return false;
    const file = path.join(dir, proofFile);
    // lstat, so a link is seen as a link and not as what it points to.
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size > maxBytes) return false;
    const proof = JSON.parse(fs.readFileSync(file, "utf8"));
    if (Object.keys(proof).sort().join() !== keys.join()) return false;
    if (proof.version !== 1 || proof.imageSeen !== true) return false;
    const at = new Date(proof.at);
    if (at.toISOString() !== proof.at || at.getTime() > now()) return false;
    return minorOf(proof.claudeVersion) === minor;
  } catch {
    return false;
  }
}

function recordProof(dir, version, now = Date.now) {
  if (!minorOf(version)) throw Error("This Claude Code version isn't known.");
  writeAtomic(
    path.join(dir, proofFile),
    JSON.stringify({
      version: 1,
      imageSeen: true,
      claudeVersion: version,
      at: new Date(now()).toISOString(),
    }) + "\n",
  );
}

function forgetProof(dir) {
  fs.rmSync(path.join(dir, proofFile), { force: true });
}

module.exports = { proofFile, minorOf, provenFor, recordProof, forgetProof };
