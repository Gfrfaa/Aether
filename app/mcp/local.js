// The MCP servers with this computer's own files and processes (Phase 6).
// main.js makes one of these; app/mcp/wiring.js holds every rule.
//
// - The list is one file in Aether's user data folder, written whole or not
//   at all (app/atomic-file.js).
// - A program is found on PATH only by its exact name (on Windows, only an
//   .exe), and started with child_process.spawn, never a shell.
// - On Windows a program is ended with its own children by taskkill /T,
//   started the same way; if that can't run, the program alone is ended.

const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { writeAtomic } = require("../atomic-file");
const { createMcp } = require("./wiring");

const isFile = (file) => {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};

function finder(env = process.env, platform = process.platform) {
  const p = platform === "win32" ? path.win32 : path.posix;
  const key = Object.keys(env).find((k) => k.toUpperCase() === "PATH");
  const dirs = String((key && env[key]) || "")
    .split(platform === "win32" ? ";" : ":")
    .filter((dir) => dir && p.isAbsolute(dir));
  return (name) => {
    if (!/^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/.test(name)) return null;
    const names =
      platform === "win32" && !/\.exe$/i.test(name) ? [name + ".exe"] : [name];
    for (const dir of dirs)
      for (const each of names) {
        const full = p.join(dir, each);
        if (isFile(full)) return full;
      }
    return null;
  };
}

function killTree(pid, fallback) {
  if (process.platform !== "win32" || !Number.isInteger(pid)) return false;
  const root =
    process.env.SystemRoot || process.env.SYSTEMROOT || "C:\\Windows";
  try {
    const killer = spawn(
      path.win32.join(root, "System32", "taskkill.exe"),
      ["/PID", String(pid), "/T", "/F"],
      { shell: false, windowsHide: true, stdio: "ignore" },
    );
    killer.on("error", fallback);
    killer.on("exit", fallback);
    return true;
  } catch {
    return false;
  }
}

function createLocalMcp({ dir, review, journal, tr, changed, noted }) {
  return createMcp({
    dir,
    spawn,
    killTree,
    find: finder(),
    isFile,
    read: (file) => fs.readFileSync(file, "utf8"),
    write: (file, text) => writeAtomic(file, text),
    makeDir: (folder) => fs.mkdirSync(folder, { recursive: true }),
    review,
    journal,
    tr,
    changed,
    noted,
  });
}

module.exports = { createLocalMcp, finder, killTree };
