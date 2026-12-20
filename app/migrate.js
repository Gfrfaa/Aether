const fs = require("node:fs");
const path = require("node:path");

// Aether keeps its data in a folder named after the app (on Windows,
// %APPDATA%\Aether). Before the rename (DECISIONS D23) that folder was
// "SkyFall", and before that "Opensky". On the first start after the rename
// the SkyFall folder is copied across once, so settings, saved keys, the
// task store, workflows and the rest carry over. It runs before Electron is
// ready, so Chromium hasn't opened the new folder yet.
//
// Nothing is lost or exposed:
// - The old folder is never deleted or changed. Only the downloaded models
//   move, by a rename in the same folder, because they can be gigabytes;
//   if that rename fails they stay where they were.
// - The copy is made in a staging folder and renamed into place only when
//   every file arrived. If Electron already made the new folder (it makes
//   Crashpad there before this code runs), each copied entry is renamed in
//   beside Electron's own. If anything fails, the staging copy (ours) is
//   removed and this run uses the SkyFall folder itself, so the next start
//   tries again and nothing is missing meanwhile.
// - Links are never followed. Folders are made private (0700) and files
//   0600 where the system has such modes.
// - When both folders are there already, Aether's own files win: only the
//   app's own data files it lacks are copied, never Chromium's "Local State",
//   which holds the key for the keys Aether saved itself.
// - A file left in the new folder says where its data came from, so the
//   copy happens once.
// Keys saved with the system's key store still open on Windows because
// "Local State" comes along and the same person on the same computer reads
// it. macOS and Linux name their key store entry after the app; that is
// outside this Windows build and is not carried.

const BEFORE = "SkyFall";
const OPENSKY = "Opensky";
const MARKER = "carried-from.json";
const STAGING = ".carrying-";
const STALE_MS = 10 * 60 * 1000;
// Copied from Opensky's folder, as before the rename to SkyFall.
const carried = ["preferences.json", "workflows.json"];
// The app's own data files, copied into an existing folder that lacks them.
const own = ["preferences.json", "workflows.json", "store.json"];
// Chromium's caches and locks: rebuilt on their own, never carried.
const skipped = new Set([
  "Cache",
  "Code Cache",
  "GPUCache",
  "DawnCache",
  "DawnGraphiteCache",
  "DawnWebGPUCache",
  "GrShaderCache",
  "GraphiteDawnCache",
  "ShaderCache",
  "Crashpad",
  "lockfile",
  "SingletonLock",
  "SingletonCookie",
  "SingletonSocket",
  "models",
]);
// Moved, not copied, once the copy is in place.
const moved = ["models"];
// Electron makes the new folder (Crashpad, a GPU cache) before the app's
// code runs. A folder without any of these is not yet the app's own.
const ownMarks = [...own, "Local State", MARKER];

const exists = (io, file) => {
  try {
    io.lstatSync(file);
    return true;
  } catch {
    return false;
  }
};

function isFolder(io, dir) {
  try {
    const info = io.lstatSync(dir);
    return info.isDirectory() && !info.isSymbolicLink();
  } catch {
    return false;
  }
}

// Copies a folder's real files and folders, never a link. Throws on the
// first file that can't be copied.
function copyTree(io, from, to, top = true) {
  io.mkdirSync(to, { mode: 0o700 });
  io.chmodSync?.(to, 0o700);
  const names = [];
  for (const entry of io.readdirSync(from, { withFileTypes: true })) {
    if (top && skipped.has(entry.name)) continue;
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) copyTree(io, source, target, false);
    else if (entry.isFile()) {
      io.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
      io.chmodSync?.(target, 0o600);
    } else continue;
    names.push(entry.name);
  }
  return names;
}

const note = (from, now) =>
  JSON.stringify({ from, at: new Date(now()).toISOString() }) + "\n";

// The copy from Opensky's folder, unchanged since the rename to SkyFall.
function fromOpensky(io, source, target) {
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
      // A file that can't be copied is left for the app to start without.
    }
  }
  return { from: copied.length ? OPENSKY : null, copied };
}

// Into a folder that is already there: only the app's own files it lacks.
function intoExisting(io, source, target, now) {
  const copied = [];
  for (const name of own) {
    const from = path.join(source, name);
    const to = path.join(target, name);
    try {
      const info = io.lstatSync(from);
      if (!info.isFile() || exists(io, to)) continue;
      io.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
      io.chmodSync?.(to, 0o600);
      copied.push(name);
    } catch {
      // Left in the old folder, which still has it.
    }
  }
  try {
    io.writeFileSync(path.join(target, MARKER), note(BEFORE, now), {
      flag: "wx",
      mode: 0o600,
    });
  } catch {
    // Without the note the same check runs next time; it overwrites nothing.
  }
  return { from: BEFORE, copied };
}

function migrateUserData({
  app,
  io = fs,
  now = Date.now,
  pid = process.pid,
} = {}) {
  const none = { from: null, copied: [] };
  const target = app.getPath("userData");
  const appData = app.getPath("appData");
  // A profile chosen on purpose, such as a test's, is never filled in.
  if (path.resolve(target) !== path.resolve(appData, app.getName()))
    return none;
  if (exists(io, path.join(target, MARKER))) return none;
  const source = path.join(appData, BEFORE);
  if (path.resolve(source) === path.resolve(target) || !isFolder(io, source))
    return fromOpensky(io, path.join(appData, OPENSKY), target);
  const made = exists(io, target);
  if (made && ownMarks.some((name) => exists(io, path.join(target, name))))
    return intoExisting(io, source, target, now);

  // A staging copy left by a crash is ours, a copy; clear it first. One
  // younger than ten minutes may be another start's copy in progress.
  const prefix = path.basename(target) + STAGING;
  try {
    for (const name of io.readdirSync(appData)) {
      const left = path.join(appData, name);
      if (!name.startsWith(prefix)) continue;
      if (now() - io.lstatSync(left).mtimeMs < STALE_MS) continue;
      io.rmSync(left, { recursive: true, force: true });
    }
  } catch {
    // The next step fails the same way if this mattered.
  }
  const staging = path.join(appData, prefix + pid);
  let copied;
  const mark = (dir) =>
    io.writeFileSync(path.join(dir, MARKER), note(BEFORE, now), {
      flag: "wx",
      mode: 0o600,
    });
  try {
    copied = copyTree(io, source, staging);
    if (!made) {
      mark(staging);
      io.renameSync(staging, target);
    } else {
      // Electron's own entries stay; each copied one moves in beside them,
      // and the note is written last.
      for (const name of copied)
        if (!exists(io, path.join(target, name)))
          io.renameSync(path.join(staging, name), path.join(target, name));
      io.rmSync(staging, { recursive: true, force: true });
      mark(target);
    }
  } catch {
    try {
      io.rmSync(staging, { recursive: true, force: true });
    } catch {
      // Cleared on the next start.
    }
    return { ...none, failed: true, use: source };
  }
  for (const name of moved) {
    const from = path.join(source, name);
    const to = path.join(target, name);
    try {
      if (!isFolder(io, from) || exists(io, to)) continue;
      io.renameSync(from, to);
      copied.push(name);
    } catch {
      // Left where it was; it can be downloaded again.
    }
  }
  return { from: BEFORE, copied };
}

module.exports = { migrateUserData, carried, MARKER };
