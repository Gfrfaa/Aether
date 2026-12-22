const test = require("node:test");
const assert = require("node:assert/strict");
const {
  Updates,
  findUpdate,
  installsItself,
  verifyManifest,
  publishers,
} = require("../app/updates");
const fs = require("node:fs");
const path = require("node:path");
const release = (version, ...names) => ({
  tag_name: "v" + version,
  assets: names.map((name) => ({
    name: name.startsWith("latest") ? name : "Aether-" + version + "-" + name,
    state: "uploaded",
  })),
});
const mac = release("0.10.1", "mac-arm64.zip", "latest-mac.yml");
const manifest = {
  version: "0.10.1",
  files: [
    {
      url: "Aether-0.10.1-mac-arm64.zip",
      sha512: Buffer.alloc(64).toString("base64"),
    },
  ],
};
test("updates select the newest stable platform and architecture, even for split releases", () => {
  const list = [
    { ...mac, draft: true, tag_name: "v1.0.0" },
    { ...mac, prerelease: true, tag_name: "v2.0.0" },
    release("4.0.0-beta", "mac-arm64.zip"),
    release("0.9.9", "mac-arm64.zip"),
    mac,
    release(
      "0.9.1",
      "win-x64-Setup.exe",
      "latest.yml",
      "linux-x64.AppImage",
      "latest-linux.yml",
    ),
  ];
  const latest = (os, arch = "x64", version = "0.8.3") =>
    findUpdate(list, version, os, arch);
  assert.equal(latest("darwin", "arm64").version, "0.10.1");
  assert.equal(latest("darwin"), undefined);
  assert.equal(latest("darwin", "arm64", "0.10.1"), undefined);
  assert.equal(latest("win32").version, "0.9.1");
  assert.ok(latest("linux").automatic);
  assert.equal(latest("linux", "arm64"), undefined);
  assert.equal(latest("win32", "x64", "1.0.1"), undefined);
  assert.equal(
    findUpdate([release("0.8.8", "linux-x64.tar.gz")], "0.8.0", "linux", "x64")
      .automatic,
    false,
  );
});
test("manifest must match the selected version, filename and SHA-512 format", () => {
  const target = findUpdate([mac], "0.6.1", "darwin", "arm64");
  verifyManifest(manifest, target);
  for (const bad of [
    { version: "1.0.0" },
    { files: [] },
    { files: [{ ...manifest.files[0], sha512: "" }] },
    {
      files: [
        ...manifest.files,
        {
          url: "https://example.org/foo.zip",
          sha512: manifest.files[0].sha512,
        },
      ],
    },
  ])
    assert.throws(() => verifyManifest({ ...manifest, ...bad }, target));
});
function fixture(answers, overrides = {}) {
  const events = [];
  const engine = {
    on() {},
    setFeedURL(o) {
      events.push(o.url);
    },
    checkForUpdates: async () => ({
      isUpdateAvailable: true,
      updateInfo: manifest,
    }),
    downloadUpdate: async () => events.push("download"),
    quitAndInstall: () => events.push("install"),
  };
  const client = new Updates({
    // The mechanism is tested against the release feed it was written for.
    repository: "saadkamal/opensky",
    publisher: ["Aether Test Publisher"],
    app: { getVersion: () => "0.6.2", isPackaged: true },
    platform: "darwin",
    arch: "arm64",
    request: async (url) => {
      assert.match(
        url,
        /^https:\/\/api.github.com\/repos\/saadkamal\/opensky\/releases\?/,
      );
      return Response.json([mac]);
    },
    ask: async ({ action }) => {
      events.push(action || "OK");
      return answers.shift();
    },
    engine: () => engine,
    busy: () => false,
    beforeRestart: () => events.push("stop"),
    ...overrides,
  });
  return { client, events, engine };
}
test("download and restart are separate user choices", async () => {
  const { client, events, engine } = fixture([false, true, false, true]);
  await client.check();
  assert.deepEqual(events, ["Download update"]);
  await client.check();
  assert.equal(engine.autoInstallOnAppQuit, false);
  assert.equal(engine.autoDownload, false);
  assert.ok(
    events.includes(
      "https://github.com/saadkamal/opensky/releases/download/v0.10.1/",
    ),
  );
  assert.ok(!events.includes("install"));
  await client.check();
  assert.equal(events.filter((e) => e === "download").length, 1);
  assert.deepEqual(events.slice(-2), ["stop", "install"]);
});
test("the update prompt names both versions and can be put off", async () => {
  let prompt;
  const { client, events } = fixture([], {
    ask: async (options) => {
      prompt = options;
      return false;
    },
  });
  await client.check();
  assert.equal(prompt.action, "Download update");
  assert.match(prompt.title, /Aether 0\.10\.1/);
  assert.match(prompt.text, /0\.6\.2/);
  assert.deepEqual(events, []);
});
test("an active task blocks installation even if it starts inside the confirmation dialog", async () => {
  let n = 0;
  const { client, events } = fixture([true, true], { busy: () => ++n > 1 });
  await client.check();
  assert.ok(!events.includes("install"));
});
test("a source build only opens the official release page", async () => {
  let target;
  const { client, events } = fixture([true], {
    app: { getVersion: () => "0.6.2", isPackaged: false },
    shell: {
      openExternal: async (url) => {
        target = url;
      },
    },
  });
  client.schedule(true);
  assert.equal(client.enabled, false);
  await client.check();
  assert.equal(
    target,
    "https://github.com/saadkamal/opensky/releases/tag/v0.10.1",
  );
  assert.deepEqual(events, ["View release"]);
});
async function daily(answers = [], overrides = {}) {
  const offers = [];
  const all = fixture(answers, {
    offered: () => offers.push(all.client.offer?.version),
    installs: () => true,
    ...overrides,
  });
  all.client.schedule(true);
  clearTimeout(all.client.launchTimer);
  clearInterval(all.client.timer);
  return { ...all, offers };
}
const address =
  "https://github.com/saadkamal/opensky/releases/download/v0.10.1/";
test("a daily check downloads quietly and then offers a restart", async () => {
  const shown = [];
  const { client, events, engine, offers } = await daily([], {
    progress: (text, percent) => percent !== undefined && shown.push(percent),
  });
  await client.check(false);
  // No question and no window. Quitting installs it, and nothing restarts.
  assert.deepEqual(events, [address, "download"]);
  assert.deepEqual(shown, []);
  assert.deepEqual(offers, ["0.10.1"]);
  assert.equal(engine.autoInstallOnAppQuit, true);
  // Later means until the next check, which doesn't download it again.
  client.later();
  assert.equal(client.offer, null);
  await client.check(false);
  assert.deepEqual(events, [address, "download"]);
  assert.equal(client.offer.version, "0.10.1");
  await client.restart();
  assert.deepEqual(events.slice(2), ["stop", "install"]);
});
test("quitting still installs the update after the timers stop", async () => {
  const { client, engine } = await daily();
  await client.check(false);
  client.close();
  assert.equal(engine.autoInstallOnAppQuit, true);
  client.schedule(false);
  assert.equal(engine.autoInstallOnAppQuit, false);
});
test("a restart waits until Aether has nothing to do", async () => {
  let busy = true;
  const { client, events } = await daily([true], { busy: () => busy });
  await client.check(false);
  await client.restart();
  assert.deepEqual(events, [address, "download", "OK"]);
  busy = false;
  await client.restart();
  assert.deepEqual(events.slice(-2), ["stop", "install"]);
});
test("a copy that can’t replace itself gets a link and no download", async () => {
  let opened;
  const { client, events, offers } = await daily([], {
    installs: () => false,
    shell: { openExternal: async (url) => void (opened = url) },
  });
  await client.check(false);
  assert.deepEqual(events, []);
  assert.deepEqual(offers, ["0.10.1"]);
  assert.equal(client.ready, undefined);
  await client.restart();
  assert.deepEqual(events, []);
  await client.page();
  assert.equal(
    opened,
    "https://github.com/saadkamal/opensky/releases/tag/v0.10.1",
  );
});
test("up to date is said only after a look that found nothing newer", async () => {
  let answer = () => Response.json([]);
  const { client } = fixture([true, true, true], { request: () => answer() });
  assert.equal(client.newest, false);
  await client.check();
  assert.equal(client.newest, true);
  answer = () => {
    throw Error("offline");
  };
  await client.check(false);
  assert.equal(client.newest, false, "a look that failed knows nothing");
  answer = () => Response.json([mac]);
  await client.check(false);
  assert.equal(client.newest, false);
});
test("a daily check that fails says nothing and tries again", async () => {
  const { client, events, engine, offers } = await daily();
  const { downloadUpdate } = engine;
  engine.downloadUpdate = async () => {
    throw Error("offline");
  };
  await client.check(false);
  assert.deepEqual(events, [address]);
  assert.deepEqual(offers, []);
  engine.downloadUpdate = downloadUpdate;
  await client.check(false);
  assert.deepEqual(offers, ["0.10.1"]);
});
test("Check now joins a download that already started", async () => {
  const shown = [];
  const file = Promise.withResolvers();
  const started = Promise.withResolvers();
  const { client, events, engine } = await daily([true], {
    progress: (text, percent) => shown.push([text, percent]),
  });
  engine.downloadUpdate = () => {
    started.resolve();
    return file.promise;
  };
  const check = client.check(false);
  await started.promise;
  shown.length = 0;
  await client.check();
  assert.deepEqual(shown, [["Getting Aether 0.10.1", 0]]);
  file.resolve();
  await check;
  assert.deepEqual(events, [address, "Restart", "stop", "install"]);
});
test("a rejected update takes its offer back", async () => {
  let fail;
  const { client, engine, events, offers } = await daily();
  engine.on = (event, listener) => {
    if (event === "error") fail = listener;
  };
  await client.check(false);
  fail(Error("The signature doesn’t match"));
  assert.equal(client.ready, null);
  assert.equal(client.offer, null);
  assert.deepEqual(offers, ["0.10.1", undefined]);
  await client.restart();
  assert.deepEqual(events, [address, "download"]);
});
test("turning it off during the check stops before the download", async () => {
  const { client, events, offers } = await daily([], {
    request: async () => {
      client.schedule(false);
      return Response.json([mac]);
    },
  });
  await client.check(false);
  assert.deepEqual(events, []);
  assert.deepEqual(offers, []);
});
test("only an installed copy replaces itself", () => {
  const files = new Set([
    "/Programs/Aether/Uninstall Aether.exe",
    "/home/sam/Apps",
  ]);
  const installs = (platform, execPath, env = {}) =>
    installsItself({
      platform,
      execPath,
      env,
      exists: (file) => files.has(file.replaceAll("\\", "/")),
      writable: (folder) => files.has(folder),
    });
  const app = "Aether.app/Contents/MacOS/Aether";
  assert.ok(installs("darwin", "/Applications/" + app));
  // A disk image, or a download macOS runs from a read-only copy.
  assert.ok(!installs("darwin", "/Volumes/Aether/" + app));
  assert.ok(!installs("darwin", "/private/var/x/AppTranslocation/1/d/" + app));
  assert.ok(installs("win32", "/Programs/Aether/Aether.exe"));
  assert.ok(!installs("win32", "/Downloads/Aether/Aether.exe"));
  const image = (folder) =>
    installs("linux", "/tmp/opensky", { APPIMAGE: folder + "/Aether" });
  assert.ok(image("/home/sam/Apps"));
  assert.ok(!image("/opt"));
  assert.ok(!installs("linux", "/opt/opensky/opensky"));
});

test("GitHub hears nothing until Aether has said it checks", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const asked = (choice, packaged = true) => {
    let requests = 0;
    const { client } = fixture([], {
      app: { getVersion: () => "0.8.0", isPackaged: packaged },
      request: async () => {
        requests++;
        return Response.json([]);
      },
    });
    return {
      client,
      start: () => client.schedule(choice),
      count: () => requests,
    };
  };
  // A missing value is someone who was never told. It starts the same way
  // from a click and at login, so neither may send anything.
  for (const [choice, first, tell] of [
    [undefined, 0, true],
    ["true", 0, true],
    [false, 0, false],
    [true, 1, false],
  ]) {
    const { client, start, count } = asked(choice);
    start();
    t.mock.timers.tick(30000);
    await new Promise(setImmediate);
    assert.equal(count(), first, String(choice));
    t.mock.timers.tick(24 * 60 * 60 * 1000);
    await new Promise(setImmediate);
    assert.equal(count(), first * 2, String(choice));
    assert.equal(client.shouldTell(choice), tell, String(choice));
    client.schedule(false);
  }
  const { client, start, count } = asked(true, false);
  start();
  t.mock.timers.tick(30000);
  assert.equal(count(), 0);
  assert.equal(client.shouldTell(undefined), false);
});

test("findUpdate skips malformed releases without aborting the check", () => {
  const found = findUpdate(
    [
      null,
      { tag_name: "v9.0.0" },
      { tag_name: "v9.1.0", assets: null },
      { tag_name: "v9.2.0", assets: [null, { state: "uploaded", name: 123 }] },
      mac,
    ],
    "0.6.2",
    "darwin",
    "arm64",
  );
  assert.equal(found.version, "0.10.1");
});

test("verifyManifest throws a manifest error for non-array or null-entry files", () => {
  const target = findUpdate([mac], "0.6.1", "darwin", "arm64");
  for (const bad of [
    { files: "not-an-array" },
    { files: {} },
    { files: [manifest.files[0], null] },
  ])
    assert.throws(
      () => verifyManifest({ ...manifest, ...bad }, target),
      /manifest does not match/,
    );
});

test("download progress ignores non-finite percentages and clamps valid ones", async () => {
  const listeners = new Map();
  const progress = [];
  const { client } = fixture([true, false], {
    progress: (text, percent) =>
      percent !== undefined && progress.push([text, percent]),
    engine: () => ({
      on(event, fn) {
        listeners.set(event, fn);
      },
      setFeedURL() {},
      checkForUpdates: async () => ({
        isUpdateAvailable: true,
        updateInfo: manifest,
      }),
      downloadUpdate: async () => {
        const emit = listeners.get("download-progress");
        emit(null);
        emit({ percent: null });
        emit({ percent: undefined });
        emit({ percent: NaN });
        emit({ percent: -5 });
        emit({ percent: 42.6 });
        emit({ percent: 120 });
      },
      quitAndInstall() {},
    }),
  });
  await client.check();
  // Once when the download starts, then for every valid number.
  const text = "Getting Aether 0.10.1";
  assert.deepEqual(progress, [
    [text, 0],
    [text, 0],
    [text, 43],
    [text, 100],
  ]);
});

test("an updater error while the restart prompt is open invalidates its confirmation", async () => {
  const { client, engine, events } = fixture([true, false, false]);
  let fail;
  engine.on = (event, listener) => {
    if (event === "error") fail = listener;
  };
  await client.check();
  assert.ok(client.ready);

  const prompt = Promise.withResolvers();
  const { ask } = client;
  client.ask = (options) =>
    options.action === "Restart" ? prompt.promise : ask(options);
  const restart = client.check();
  fail(Error("Update unavailable"));
  prompt.resolve(true);
  await restart;

  assert.equal(client.ready, null);
  assert.ok(events.includes("View releases"));
  assert.ok(!events.includes("stop"));
  assert.ok(!events.includes("install"));
});

test("without a release feed nothing is checked, scheduled or announced", async () => {
  const asked = [];
  const requests = [];
  const client = new Updates({
    app: { getVersion: () => "0.9.2", isPackaged: true },
    shell: { openExternal: async (url) => requests.push(url) },
    request: async (url) => requests.push(url),
    ask: async (question) => asked.push(question.title),
  });
  assert.equal(client.repository, null);
  client.schedule(true);
  assert.equal(client.enabled, false);
  assert.equal(client.shouldTell(undefined), false);
  await client.check(true);
  await client.check(false);
  await client.page();
  assert.deepEqual(requests, []);
  assert.deepEqual(asked, ["Updates are off"]);
  client.close();
});

test("a repository name must be owner/name", () => {
  const app = { getVersion: () => "0.9.2", isPackaged: true };
  assert.equal(new Updates({ app, repository: "a/b" }).repository, "a/b");
  for (const bad of ["a", "a/b/c", "https://evil.example/a/b", "", 5])
    assert.equal(new Updates({ app, repository: bad }).repository, null);
});

test("a repository without a publisher leaves updates off", async () => {
  const app = { getVersion: () => "0.9.2", isPackaged: true };
  for (const publisher of [
    undefined,
    null,
    [],
    "",
    [""],
    ["  "],
    [5],
    ["Aether", null],
    "Monstar Lab Pte Ltd",
    ["Aether", "Monstar Lab Pte Ltd"],
    ["monstar lab pte ltd"],
  ]) {
    const asked = [];
    const requests = [];
    const client = new Updates({
      app,
      repository: "a/b",
      publisher,
      shell: { openExternal: async (url) => requests.push(url) },
      request: async (url) => requests.push(url),
      ask: async (question) => asked.push(question.title),
      engine: () => assert.fail("no updater without a publisher"),
    });
    assert.equal(client.publisher, null);
    assert.equal(client.on, false);
    client.schedule(true);
    assert.equal(client.enabled, false);
    assert.equal(client.shouldTell(undefined), false);
    await client.check(true);
    await client.check(false);
    await client.page();
    await assert.rejects(
      client.download({ version: "0.10.1", file: "x" }),
      /Updates are off/,
    );
    assert.deepEqual(requests, []);
    assert.deepEqual(asked, ["Updates are off"]);
    client.close();
  }
  assert.deepEqual(publishers(" Aether "), ["Aether"]);
  assert.deepEqual(publishers(["A", "B"]), ["A", "B"]);
});

test("on Windows the packaged publisher list must match before a download", async () => {
  const win = release("0.10.1", "win-x64-Setup.exe", "latest.yml");
  const winManifest = {
    version: "0.10.1",
    files: [{ ...manifest.files[0], url: "Aether-0.10.1-win-x64-Setup.exe" }],
  };
  const missing = Object.assign(Error("no app-update.yml"), {
    code: "ENOENT",
  });
  const run = async (config) => {
    const { client, events } = fixture([true, false], {
      platform: "win32",
      arch: "x64",
      request: async () => Response.json([win]),
      engine: () => ({
        on() {},
        setFeedURL() {},
        configOnDisk: config,
        checkForUpdates: async () => ({
          isUpdateAvailable: true,
          updateInfo: winManifest,
        }),
        downloadUpdate: async () => events.push("download"),
        quitAndInstall: () => events.push("install"),
      }),
    });
    await client.check();
    return events;
  };
  const value = (publisherName) => ({
    value: Promise.resolve({ provider: "generic", publisherName }),
  });
  // electron-updater would skip verification for the first two.
  for (const config of [
    value(undefined),
    { value: Promise.reject(missing) },
    undefined,
    value([]),
    value(["Monstar Lab Pte Ltd"]),
    value(["Aether Test Publisher", "Monstar Lab Pte Ltd"]),
    value(["Someone Else"]),
  ]) {
    const events = await run(config);
    assert.ok(!events.includes("download"), JSON.stringify(config));
    assert.ok(events.includes("View releases"));
  }
  for (const name of [["Aether Test Publisher"], "Aether Test Publisher"]) {
    const events = await run(value(name));
    assert.ok(events.includes("download"));
    assert.ok(!events.includes("View releases"));
  }
});

test("the packaged publisher list must equal Aether's as a set, duplicates included", async () => {
  const { checkPublishers } = require("../app/updates");
  const engine = (publisherName) => ({
    configOnDisk: { value: Promise.resolve({ publisherName }) },
  });
  const fails = [
    [
      ["A", "A"],
      ["A", "B"],
    ],
    [
      ["A", "B"],
      ["A", "A"],
    ],
    [["A"], ["A", "B"]],
    [["A", "B"], ["A"]],
    [["a"], ["A"]],
    [
      ["A", "B", "C"],
      ["A", "B"],
    ],
  ];
  for (const [packaged, expected] of fails)
    await assert.rejects(
      checkPublishers(engine(packaged), expected),
      /does not match/,
      JSON.stringify([packaged, expected]),
    );
  for (const [packaged, expected] of [
    [
      ["A", "B"],
      ["B", "A"],
    ],
    [
      ["A", "A", "B"],
      ["A", "B"],
    ],
    [
      ["A", "B"],
      ["A", "B", "B"],
    ],
    ["A", ["A"]],
  ])
    await checkPublishers(engine(packaged), expected);
});

test("the build and Aether's code never name the upstream publisher or skip verification", () => {
  const root = path.join(__dirname, "..");
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json")));
  assert.doesNotMatch(JSON.stringify(pkg.build), /Monstar/i);
  assert.doesNotMatch(JSON.stringify(pkg.build), /verifyUpdateCodeSignature/);
  const sources = (dir) =>
    fs
      .readdirSync(dir, { withFileTypes: true, recursive: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".js"))
      .map((entry) => path.join(entry.parentPath, entry.name));
  for (const file of sources(path.join(root, "app")))
    assert.doesNotMatch(
      fs.readFileSync(file, "utf8"),
      /verifyUpdateCodeSignature\s*=|verifyUpdateCodeSignature:/,
      file,
    );
  // The release check names its publisher. There is no default to fall
  // back on, upstream or otherwise.
  const verify = fs.readFileSync(
    path.join(root, "scripts", "verify-windows.ps1"),
    "utf8",
  );
  assert.match(
    verify,
    /\[Parameter\(Mandatory\)\]\[ValidateNotNullOrEmpty\(\)\]\[string\]\$Publisher\s*\)/,
  );
  assert.doesNotMatch(verify, /\$Publisher\s*=/);
  assert.doesNotMatch(verify, /Monstar/i);
  const fixtureScript = fs.readFileSync(
    path.join(root, "test", "verify-windows.ps1"),
    "utf8",
  );
  const calls = fixtureScript.match(/& \$verify [^\n]*/g);
  assert.ok(calls.length >= 3);
  for (const call of calls) assert.match(call, /-Publisher \$publisher\b/);
  assert.doesNotMatch(fixtureScript, /Monstar/i);
});
