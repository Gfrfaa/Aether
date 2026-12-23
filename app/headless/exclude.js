// The desktop app's sensitive-app rule for the CLI. While an excluded app is
// in front, the CLI captures nothing and sends no input, and the request ends
// with the same plain message. The list and the app's name stay on this
// computer: neither is ever part of a request to a model.
const exclusions = require("../exclusions");
const { frontApp } = require("../controls/front");

// The CLI has no saved settings: the defaults, plus any --exclude names.
// Throws for a name that isn't a program file or a bundle id.
function excludedApps(added = []) {
  try {
    return exclusions.merge(exclusions.defaults, exclusions.validate(added));
  } catch {
    throw Object.assign(
      Error(
        "--exclude takes a program file such as keepass.exe or a bundle id such as com.bitwarden.desktop.",
      ),
      { exit: 2 },
    );
  }
}

// Volume and media keys from the person's own command go to the system, so
// they still work in front of an excluded app, as in the desktop app.
const systemOnly = [
  "volumeup",
  "volumedown",
  "volumemute",
  "playpause",
  "nexttrack",
  "previoustrack",
];
const inputActions = [
  "move",
  "click",
  "double_click",
  "right_click",
  "scroll",
  "press",
  "type",
];
const systemKey = (text) =>
  systemOnly.includes(String(text).trim().toLowerCase());
function sendsInput(step, localOnly) {
  if (!inputActions.includes(step?.action)) return false;
  return !(localOnly && step.action === "press" && systemKey(step.text));
}

// Returns check(kind), where kind is "capture" or "input". It returns null to
// go ahead, or the message to refuse with. Mirrors excludedNow() in main.js:
// an app that can't be named is allowed, except that on Windows and macOS a
// capture is refused while nothing can be named within 2 seconds of an
// excluded app being in front, so a flicker as it closes can't leak a frame.
function createExclusion({
  list = exclusions.defaults,
  front = frontApp,
  platform = process.platform,
  now = Date.now,
} = {}) {
  let seen = -Infinity,
    seenName = "";
  return function check(kind) {
    let app = null;
    try {
      app = front(platform);
    } catch {}
    const result = exclusions.excluded(app, list, platform);
    if (result.excluded) {
      seen = now();
      seenName = result.name;
    }
    const strict =
      kind === "capture" &&
      (platform === "win32" || platform === "darwin") &&
      result.unknown === true &&
      now() - seen < 2000;
    if (!exclusions.mustRefuse(result, { strict })) return null;
    const { template, name } = exclusions.reason(
      result.excluded ? result.name : seenName,
    );
    return template.replace("{name}", name);
  };
}

module.exports = { createExclusion, excludedApps, sendsInput, systemKey };
