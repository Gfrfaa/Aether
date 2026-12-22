const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { local, validate, tool } = require("../app/commands");
const {
  isWindowsApp,
  loadStartApps,
  openWindowsApp,
  setStartApps,
} = require("../app/windows-apps");

test("only Windows advertises and accepts these installed apps", () => {
  const names =
    tool.parameters.properties.steps.items.properties.text.description
      .split(": ")[1]
      .split(", ");
  for (const [label, name] of [
    ["Microsoft Edge", "edge"],
    ["WhatsApp", "whatsapp"],
    ["Microsoft Excel", "excel"],
    ["Word", "word"],
    ["Microsoft Teams", "teams"],
    ["VS Code", "vscode"],
    ["Visual Studio Code", "vscode"],
  ]) {
    const input = "Open up my " + label + " app";
    const step = { action: "open", text: name };
    assert.deepEqual(local(input, "en", "win32"), step);
    assert.deepEqual(local("open " + name, "en", "win32"), step);
    for (const platform of ["darwin", "linux"])
      assert.equal(local("open " + name, "en", platform), undefined);
    assert.equal(names.includes(name), process.platform === "win32");
    const proposed = [{ action: "open", text: label }];
    if (process.platform === "win32")
      assert.deepEqual(validate(proposed), [step]);
    else assert.throws(() => validate(proposed), /Unsupported app/);
  }
});

test("paths, extra arguments and Store IDs cannot become launch commands", async () => {
  for (const text of [
    "word /m",
    "edge https://example.org",
    "word and type hello",
    "excel.exe",
    "C:\\Apps\\Code.exe",
    "shell:AppsFolder\\other!App",
    "whatsapp:",
    "__proto__",
  ]) {
    assert.equal(local("open " + text, "en", "win32"), undefined);
    assert.throws(
      () => validate([{ action: "click" }, { action: "open", text }]),
      /Unsupported app/,
    );
    await assert.rejects(
      openWindowsApp(text, { run: assert.fail }),
      /Unsupported app/,
    );
  }
});

const env = {
  ProgramFiles: "C:\\Program Files",
  "ProgramFiles(x86)": "C:\\Program Files (x86)",
  LOCALAPPDATA: "D:\\Profile",
  SystemRoot: "C:\\Windows",
  PATH: "C:\\Other",
};
function launch(file, args = []) {
  return (actual, argv, options) => {
    assert.equal(actual, file);
    assert.deepEqual(argv, args);
    assert.equal(options.shell, false);
    const child = new EventEmitter();
    child.unref = () => {};
    queueMicrotask(() => child.emit("spawn"));
    return child;
  };
}
test("Edge, Office and VS Code use fixed executable paths with no arguments", async () => {
  for (const [name, file] of [
    [
      "edge",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    ],
    [
      "word",
      "C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE",
    ],
    ["excel", "C:\\Program Files (x86)\\Microsoft Office\\Office16\\EXCEL.EXE"],
    ["vscode", "D:\\Profile\\Programs\\Microsoft VS Code\\Code.exe"],
  ])
    await openWindowsApp(name, {
      env,
      exists: (path) => path === file,
      run: launch(file),
    });
});

test("Store apps require registration and launch only by their fixed identifier", async () => {
  const explorer = "C:\\Windows\\explorer.exe";
  for (const [name, id] of [
    ["whatsapp", "5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App"],
    ["teams", "MSTeams_8wekyb3d8bbwe!MSTeams"],
  ]) {
    const exists = (path) => path === explorer;
    await openWindowsApp(name, {
      env,
      exists,
      installed: (family) => family === id.split("!")[0],
      run: launch(explorer, ["shell:AppsFolder\\" + id]),
    });
    await assert.rejects(
      openWindowsApp(name, {
        env,
        exists,
        installed: () => false,
        run: assert.fail,
      }),
      /was not found/,
    );
  }
});

test("missing files and invalid install folders never fall back to PATH", async () => {
  for (const root of [
    "",
    "relative",
    "C:relative",
    "\\\\server\\share",
    "D:\\Apps\\..",
  ]) {
    await assert.rejects(
      openWindowsApp("edge", {
        env: { ProgramFiles: root, PATH: env.PATH },
        exists: assert.fail,
        run: assert.fail,
      }),
      /was not found/,
    );
  }
  await assert.rejects(
    openWindowsApp("word", { env, exists: () => false, run: assert.fail }),
    /was not found/,
  );
});

test("launch errors omit local paths and never try another program", async () => {
  let attempts = 0;
  await assert.rejects(
    openWindowsApp("vscode", {
      env,
      exists: () => true,
      run(file) {
        attempts++;
        const child = new EventEmitter();
        queueMicrotask(() => child.emit("error", Error("spawn " + file)));
        return child;
      },
    }),
    { message: "Could not open VS Code." },
  );
  assert.equal(attempts, 1);
});

test("package lookup errors omit system details", async () => {
  await assert.rejects(
    openWindowsApp("teams", {
      env,
      installed() {
        throw Error("private installation path");
      },
      run: assert.fail,
    }),
    { message: "Could not check whether Teams is installed." },
  );
});

test(
  "Windows can query a package without starting Explorer",
  {
    skip: process.platform !== "win32",
  },
  async () => {
    // No launch root, whether or not the package is registered.
    await assert.rejects(
      openWindowsApp("whatsapp", {
        env: {},
        exists: assert.fail,
        run: assert.fail,
      }),
      /was not found/,
    );
  },
);

test("any Start-menu app opens by its exact name through explorer", async () => {
  setStartApps([
    { Name: "Roblox", AppID: "com.Roblox.Player" },
    { Name: "Roblox Studio", AppID: "C:\\Roblox\\RobloxStudioBeta.exe" },
    { Name: "Help Page", AppID: "https://example.org" },
    { Name: "Two\nLines", AppID: "x" },
    { Name: "Quote", AppID: 'a" b' },
    { Name: "Word", AppID: "Some.Other.Word" },
  ]);
  try {
    assert.equal(isWindowsApp("roblox"), true);
    assert.equal(isWindowsApp("roblox studio"), true);
    for (const name of [
      "help page",
      "two lines",
      "quote",
      "robl",
      "roblox.exe",
    ])
      assert.equal(isWindowsApp(name), false, name);
    if (process.platform === "win32") {
      assert.deepEqual(local("open roblox", "en", "win32"), {
        action: "open",
        text: "roblox",
      });
      assert.deepEqual(validate([{ action: "open", text: "Roblox" }]), [
        { action: "open", text: "roblox" },
      ]);
    }
    assert.throws(
      () => validate([{ action: "open", text: "roblox /x" }]),
      /Unsupported app/,
    );
    const calls = [];
    const run = (file, args, options) => {
      calls.push([file, args, options.shell]);
      const child = new EventEmitter();
      child.unref = () => {};
      setImmediate(() => child.emit("spawn"));
      return child;
    };
    await openWindowsApp("roblox", {
      env: { SystemRoot: "C:\\Windows" },
      exists: () => true,
      run,
    });
    assert.deepEqual(calls, [
      [
        "C:\\Windows\\explorer.exe",
        ["shell:AppsFolder\\com.Roblox.Player"],
        false,
      ],
    ]);
    await assert.rejects(
      openWindowsApp("help page", {
        env: { SystemRoot: "C:\\Windows" },
        exists: () => true,
        run,
      }),
      /Unsupported app/,
    );
  } finally {
    setStartApps([]);
  }
});

// The fields the fixed command prints, with this PC's kinds of entries.
const menu = [
  { Name: "Roblox", AppID: "com.Roblox.Player", Gone: true },
  { Name: "Roblox Player", AppID: "roblox-player", Gone: false },
  { Name: "Roblox Studio", AppID: "roblox-studio", Gone: false },
  { Name: "Epic Games Launcher", AppID: "epic", Gone: false },
  { Name: "Blender 5.3", AppID: "blender", Gone: false },
  { Name: "Red Dead Redemption 2", AppID: "steam://rungameid/1174180" },
  { Name: "Opera Browser", AppID: "opera", Gone: false },
  { Name: "Tor Browser", AppID: "tor-1", Gone: false },
  { Name: "Tor Launcher", AppID: "tor-2", Gone: false },
  { Name: "Intel® Tools", AppID: "intel", Gone: false },
  { Name: "Discord", AppID: "com.squirrel.Discord", Gone: true },
  { Name: "Bad Game", AppID: "steam://rungameid/1/../2" },
];
const epic = {
  DisplayName: "Fortnite",
  AppName: "Fortnite",
  CatalogNamespace: "fn",
  CatalogItemId: "4fe75bbc",
  MainGameAppName: "",
  bIsApplication: true,
};
const explorer = "C:\\Windows\\explorer.exe";
const opens = (name, file, args) =>
  openWindowsApp(name, {
    env,
    exists: (path) => path === file,
    installed: assert.fail,
    run: launch(file, args),
  });

test("a Start-menu app whose program is gone gives way to the one that works", async () => {
  setStartApps(menu);
  try {
    // "Roblox" points at a deleted version; "Roblox Player" is the live one.
    for (const name of ["roblox", "roblox player"])
      await opens(name, explorer, ["shell:AppsFolder\\roblox-player"]);
    await opens("roblox studio", explorer, ["shell:AppsFolder\\roblox-studio"]);
  } finally {
    setStartApps([]);
  }
});

test("an app whose program is gone says so instead of being unknown", async () => {
  setStartApps(menu);
  try {
    assert.deepEqual(local("open Discord", "en", "win32"), {
      action: "open",
      text: "discord",
    });
    await assert.rejects(
      openWindowsApp("discord", { env, run: assert.fail }),
      /^Error: Discord’s program is missing on this PC. Install it again to open it\.$/,
    );
  } finally {
    setStartApps([]);
  }
});

test("short names work only when one app fits", async () => {
  setStartApps(menu);
  try {
    for (const [name, id] of [
      ["epic games", "epic"],
      ["epic", "epic"],
      ["blender", "blender"],
      ["opera", "opera"],
      ["intel tools", "intel"],
    ])
      await opens(name, explorer, ["shell:AppsFolder\\" + id]);
    for (const name of ["tor", "red dead redemption", "robl", "bad game"])
      assert.equal(isWindowsApp(name), false, name);
  } finally {
    setStartApps([]);
  }
});

test("Steam and Epic games start through their own launcher", async () => {
  const steam = "C:\\Program Files (x86)\\Steam\\steam.exe";
  const launcher =
    "C:\\Program Files (x86)\\Epic Games\\Launcher\\Portal\\Binaries\\Win64\\EpicGamesLauncher.exe";
  setStartApps(menu, [
    { ...epic, DisplayName: "Extra Pack", MainGameAppName: "Fortnite" },
    { ...epic, DisplayName: "Not A Game", bIsApplication: false },
    { ...epic, DisplayName: "Odd Id", AppName: "x?action=other" },
    { ...epic, DisplayName: "No Id", CatalogItemId: undefined },
    null,
    epic,
  ]);
  try {
    await opens("red dead redemption 2", steam, [
      "--",
      "steam://rungameid/1174180",
    ]);
    await opens("fortnite", launcher, [
      "com.epicgames.launcher://apps/fn%3A4fe75bbc%3AFortnite?action=launch&silent=true",
    ]);
    for (const name of ["extra pack", "not a game", "odd id", "no id"])
      assert.equal(isWindowsApp(name), false, name);
    await assert.rejects(
      openWindowsApp("fortnite", {
        env,
        exists: () => false,
        run: assert.fail,
      }),
      /Fortnite was not found/,
    );
  } finally {
    setStartApps([]);
  }
});

test("Chrome opens from its fixed folder, not from PATH", async () => {
  await opens(
    "chrome",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  );
  const names =
    tool.parameters.properties.steps.items.properties.text.description
      .split(": ")[1]
      .split(", ");
  assert.equal(names.filter((name) => name === "chrome").length, 1);
});

test("everyday ways to ask for an app open it without an AI", () => {
  setStartApps(menu, [epic]);
  try {
    for (const input of [
      "Launch Roblox",
      "Start Roblox.",
      "run roblox",
      "Turn on Roblox",
      "fire up roblox",
      "Play Roblox",
      "Open Roblox for me",
      "Hey, open Roblox",
      "Okay, can you open the Roblox app for me, please?",
      "open up roblox now",
    ])
      assert.deepEqual(
        local(input, "en", "win32"),
        { action: "open", text: "roblox" },
        input,
      );
    for (const [input, text] of [
      ["Open Blender 5.3", "blender 5.3"],
      ["play Red Dead Redemption 2", "red dead redemption 2"],
      ["play the Fortnite game", "fortnite"],
      ["launch Google Chrome", "chrome"],
      ["start the calculator", "calculator"],
    ])
      assert.deepEqual(local(input, "en", "win32"), { action: "open", text });
    for (const input of [
      "start the music",
      "turn on music",
      "play chrome",
      "play spotify",
      "don't open roblox",
      "open roblox and buy robux",
      "start of roblox",
    ])
      assert.notEqual(local(input, "en", "win32")?.action, "open", input);
    assert.equal(local("play roblox", "en", "linux"), undefined);
  } finally {
    setStartApps([]);
  }
});

test("a name written the way it sounds still opens the one app it fits", () => {
  const app = (Name) => ({ Name, AppID: "Vendor." + Name + "_x!App" });
  try {
    setStartApps([app("Fortnite"), app("Roblox"), app("Medal")]);
    for (const [said, name] of [
      ["Launch fortnight.", "fortnite"],
      ["launch for tonight", "fortnite"],
      ["Open row blocks", "roblox"],
      ["open Spatifio", "spotify"],
    ])
      assert.deepEqual(
        local(said, undefined, "win32"),
        { action: "open", text: name },
        said,
      );
    // Short names, other words, folders and longer requests are not guessed.
    for (const said of [
      "open metal",
      "open crow",
      "open the report",
      "open the fortnight folder",
      "open fortnight and queue",
    ])
      assert.equal(local(said, undefined, "win32"), undefined, said);
    assert.equal(local("open fortnight", undefined, "darwin"), undefined);
    // Two apps that sound the same: neither is picked.
    setStartApps([app("Fortnite"), app("Fort Nite")]);
    assert.equal(local("open fortnight", undefined, "win32"), undefined);
  } finally {
    setStartApps([]);
  }
});

test("the Start menu is read with one fixed command and bad output is ignored", async () => {
  const reads = [];
  const read = (output, now) =>
    loadStartApps({
      env: {
        SystemRoot: "C:\\Windows",
        ANTHROPIC_API_KEY: "secret",
        PATH: "C:\\Other",
      },
      now,
      run: (file, args, options, done) => {
        reads.push([file, args, options]);
        done(null, output);
      },
    });
  try {
    await read("not json", 1);
    const [file, args, options] = reads[0];
    assert.equal(
      file,
      "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
    );
    assert.deepEqual(args.slice(0, 3), [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
    ]);
    assert.match(args[3], /shell:AppsFolder/);
    // PowerShell must get both backslashes, or the pattern is an error.
    assert.ok(args[3].includes(String.raw`'^[A-Za-z]:\\'`), args[3]);
    assert.equal(options.env.ANTHROPIC_API_KEY, undefined);
    assert.doesNotMatch(options.env.PATH, /Other/);
    assert.equal(isWindowsApp("roblox"), false);
    // A failed read is tried again, a good one is kept for ten minutes, and a
    // later failure keeps the apps already known.
    await read(JSON.stringify(menu), 2);
    assert.equal(isWindowsApp("roblox"), true);
    await read("[]", 3);
    assert.equal(reads.length, 2);
    await read("not json", 2 + 10 * 60_000);
    assert.equal(reads.length, 3);
    assert.deepEqual(reads[2][1], args);
    assert.equal(isWindowsApp("roblox"), true);
  } finally {
    setStartApps([]);
  }
});

test(
  "Epic games come from the launcher's own folder",
  { skip: process.platform !== "win32" },
  async () => {
    const root = mkdtempSync(join(tmpdir(), "aether-epic-"));
    const dir = join(root, "Epic\\EpicGamesLauncher\\Data\\Manifests");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "a.item"), JSON.stringify(epic));
    writeFileSync(join(dir, "b.item"), "not json");
    writeFileSync(
      join(dir, "c.txt"),
      JSON.stringify({ ...epic, DisplayName: "Other" }),
    );
    try {
      await loadStartApps({
        env: { SystemRoot: "C:\\Windows", ProgramData: root },
        now: Infinity,
        run: (file, args, options, done) => done(null, "[]"),
      });
      assert.equal(isWindowsApp("fortnite"), true);
      assert.equal(isWindowsApp("other"), false);
    } finally {
      setStartApps([]);
      rmSync(root, { recursive: true, force: true });
    }
  },
);
