const { spawn, execFile } = require("node:child_process");
const { once } = require("node:events");
const { statSync, realpathSync } = require("node:fs");
const { readdir, readFile } = require("node:fs/promises");
const { win32: path } = require("node:path");
const { helperEnv } = require("./controls/windows");

const office = (exe) => [
  "Microsoft Office/root/Office16/" + exe,
  "Microsoft Office/Office16/" + exe,
];
const apps = {
  edge: {
    label: "Microsoft Edge",
    paths: ["Microsoft/Edge/Application/msedge.exe"],
  },
  chrome: {
    label: "Google Chrome",
    paths: ["Google/Chrome/Application/chrome.exe"],
    user: "Google/Chrome/Application/chrome.exe",
  },
  word: { label: "Word", paths: office("WINWORD.EXE") },
  excel: { label: "Excel", paths: office("EXCEL.EXE") },
  vscode: {
    label: "VS Code",
    paths: ["Microsoft VS Code/Code.exe"],
    user: "Programs/Microsoft VS Code/Code.exe",
  },
  whatsapp: {
    label: "WhatsApp",
    id: "5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App",
  },
  teams: { label: "Teams", id: "MSTeams_8wekyb3d8bbwe!MSTeams" },
};
const windowsApps = Object.freeze(Object.keys(apps));

// Every app in the person's Start menu, read from Windows with a fixed command
// (no model, screen or file text in it), and their Epic games. An app starts by
// its Start-menu ID through explorer, a game through its launcher, never a
// shell. A shortcut whose program was deleted never starts.
const menuCommand = String.raw`[Console]::OutputEncoding = [Text.Encoding]::UTF8
(New-Object -ComObject Shell.Application).NameSpace('shell:AppsFolder').Items() | ForEach-Object {
  $target = [string]$_.ExtendedProperty('System.Link.TargetParsingPath')
  [pscustomobject]@{ Name = $_.Name; AppID = $_.Path; Gone = $target -match '^[A-Za-z]:\\' -and -not (Test-Path -LiteralPath $target) }
} | ConvertTo-Json -Compress`;
let startApps = new Map();
const plainName = (text) =>
  text.replace(/[®™]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
// "Epic Games Launcher" is also "epic games" and "epic", "Blender 5.3" is also
// "blender". A lone number stays: it is part of a game's name.
function shortNames(name) {
  const names = [];
  for (;;) {
    const short = name.replace(
      / (?:(?:media )?player|launcher|app|browser|games|\d+(?:\.\d+)+)$/,
      "",
    );
    if (short === name) return names;
    names.push((name = short));
  }
}
function epicGame(game) {
  // Extra content for a game has its own entry, which can't start by itself.
  if (game?.bIsApplication !== true || game.MainGameAppName) return;
  const ids = [game.CatalogNamespace, game.CatalogItemId, game.AppName];
  if (!ids.every((id) => typeof id === "string" && /^[\w-]{1,80}$/.test(id)))
    return;
  return {
    paths: ["Win64", "Win32"].map(
      (bits) =>
        "Epic Games/Launcher/Portal/Binaries/" +
        bits +
        "/EpicGamesLauncher.exe",
    ),
    args: [
      "com.epicgames.launcher://apps/" +
        ids.join("%3A") +
        "?action=launch&silent=true",
    ],
  };
}
function menuApp({ AppID: id, Gone }) {
  if (typeof id !== "string" || Gone === true) return;
  if (/^steam:\/\/rungameid\/\d{1,20}$/.test(id))
    return { paths: ["Steam/steam.exe"], args: ["--", id] };
  // Web links and anything that could split into more arguments stay out.
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(id) || /["\r\n]/.test(id)) return;
  return { id };
}
function setStartApps(list, games = []) {
  const next = new Map();
  const put = (label, app) => {
    if (!app || typeof label !== "string") return;
    if (!/^[\p{L}\p{N} .()+&'®™-]{1,80}$/u.test(label)) return;
    const name = plainName(label);
    if (!windowsApps.includes(name) && !next.has(name))
      next.set(name, { label, ...app });
  };
  for (const entry of [list].flat()) put(entry?.Name, entry && menuApp(entry));
  for (const game of games) put(game?.DisplayName, epicGame(game));
  // A short name counts only when a single app has it.
  const short = new Map();
  for (const [name, app] of next)
    for (const other of shortNames(name))
      short.set(other, short.has(other) ? null : app);
  for (const [name, app] of short)
    if (app && !windowsApps.includes(name) && !next.has(name))
      next.set(name, app);
  // An app whose program was deleted keeps its name only when no other app
  // has it, so opening it can say what is wrong.
  for (const entry of [list].flat())
    if (entry?.Gone === true) put(entry.Name, { gone: true });
  startApps = next;
}
// Epic keeps one small file for each installed game in this folder.
async function readEpicGames(root) {
  if (!/^[a-z]:[\\/]/i.test(root || "")) return [];
  const dir = path.join(root, "Epic/EpicGamesLauncher/Data/Manifests");
  const files = await readdir(dir).catch(() => []);
  return Promise.all(
    files
      .filter((file) => file.endsWith(".item"))
      .map((file) =>
        readFile(path.join(dir, file), "utf8")
          .then(JSON.parse)
          .catch(() => null),
      ),
  );
}
let loading;
let loadedAt = -Infinity;
// Apps move when they update, so a list older than ten minutes is read again.
// Until that ends, and when it fails, the known apps keep working.
function loadStartApps({
  run = execFile,
  env = process.env,
  now = Date.now(),
} = {}) {
  if (process.platform !== "win32" && run === execFile)
    return Promise.resolve();
  if (!loading && now - loadedAt < 10 * 60_000) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const shell = path.join(
      env.SystemRoot || "C:\\Windows",
      "System32\\WindowsPowerShell\\v1.0\\powershell.exe",
    );
    run(
      shell,
      ["-NoProfile", "-NonInteractive", "-Command", menuCommand],
      {
        windowsHide: true,
        timeout: 20000,
        maxBuffer: 4 << 20,
        env: helperEnv(env),
      },
      (error, stdout) => (error ? reject(error) : resolve(String(stdout))),
    );
  })
    .then(async (text) => {
      setStartApps(JSON.parse(text), await readEpicGames(env.ProgramData));
      loadedAt = now;
    })
    .catch(() => {
      loadedAt = -Infinity;
    })
    .finally(() => {
      loading = undefined;
    });
  return loading;
}
const isWindowsApp = (name) =>
  windowsApps.includes(name) || startApps.has(name);
const windowsAppNames = () => [...windowsApps, ...startApps.keys()];

function isFile(file) {
  try {
    // Do not follow an install directory or executable redirected elsewhere.
    return (
      statSync(file).isFile() &&
      realpathSync.native(file).toLowerCase() === file.toLowerCase()
    );
  } catch {
    return false;
  }
}

let getPackages;
function registered(family) {
  // A size query checks registration for this user without listing their apps.
  getPackages ??= require("koffi")
    .load("kernel32.dll")
    .func(
      "int GetPackagesByPackageFamily(const char16_t *, void *, void *, void *, void *)",
    );
  const count = Buffer.alloc(4);
  const result = getPackages(family, count, null, Buffer.alloc(4), null);
  return result === 122 && count.readUInt32LE() > 0; // ERROR_INSUFFICIENT_BUFFER
}

// No PATH search. Only fixed locations or an exact packaged app ID can launch.
async function openWindowsApp(
  name,
  {
    env = process.env,
    exists = isFile,
    installed = registered,
    run = spawn,
  } = {},
) {
  const listed = windowsApps.includes(name);
  const app = listed ? apps[name] : startApps.get(name);
  if (!app) throw Error("Unsupported app");
  if (app.gone)
    throw Error(
      app.label +
        "’s program is missing on this PC. Install it again to open it.",
    );
  const candidates = [];
  const add = (root, relative) => {
    if (/^[a-z]:[\\/]/i.test(root) && !root.split(/[\\/]/).includes(".."))
      candidates.push(path.join(root, relative));
  };
  const args = [...(app.args ?? [])];
  if (app.id) {
    try {
      if (!listed || installed(app.id.split("!")[0]))
        add(env.SystemRoot, "explorer.exe");
    } catch {
      throw Error("Could not check whether " + app.label + " is installed.");
    }
    args.push("shell:AppsFolder\\" + app.id);
  } else {
    for (const root of new Set([
      env.ProgramFiles,
      env.ProgramW6432,
      env["ProgramFiles(x86)"],
    ]))
      for (const relative of app.paths) add(root, relative);
    if (app.user) add(env.LOCALAPPDATA, app.user);
  }
  const file = candidates.find(exists);
  if (!file)
    throw Error(
      app.label + " was not found in a standard Windows installation.",
    );
  try {
    const child = run(file, args, {
      detached: true,
      stdio: "ignore",
      shell: false,
    });
    await once(child, "spawn");
    child.unref();
  } catch {
    // A spawn error can contain the user's full installation path.
    throw Error("Could not open " + app.label + ".");
  }
}

module.exports = {
  windowsApps,
  openWindowsApp,
  isWindowsApp,
  windowsAppNames,
  setStartApps,
  loadStartApps,
};
