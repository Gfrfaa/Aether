const fs = require("node:fs");
const path = require("node:path");

// SkyFall keeps its data in a folder named after the app. Before the
// rename that folder was "Opensky". Copy settings and saved workflows
// across once, without overwriting anything SkyFall already has. The old
// folder stays as it was. Keys saved with the system's key store still
// open, because the same person on the same computer reads them.
const carried = ["preferences.json", "workflows.json"];

function migrateUserData({ app, io = fs, oldName = "Opensky" }) {
  const target = app.getPath("userData");
  // A profile chosen on purpose, such as a test's, is never filled in.
  if (
    path.resolve(target) !== path.resolve(app.getPath("appData"), app.getName())
  )
    return [];
  const source = path.join(app.getPath("appData"), oldName);
  if (path.resolve(source) === path.resolve(target)) return [];
  const copied = [];
  for (const name of carried) {
    const from = path.join(source, name);
    const to = path.join(target, name);
    try {
      if (!io.existsSync(from) || io.existsSync(to)) continue;
      io.mkdirSync(target, { recursive: true, mode: 0o700 });
      io.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
      io.chmodSync?.(to, 0o600);
      copied.push(name);
    } catch {
      // A file that can't be copied is left for SkyFall to start without.
    }
  }
  return copied;
}

module.exports = { migrateUserData, carried };
