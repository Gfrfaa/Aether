// Sensitive app exclusions as main.js applies them (app/exclusions.js): the
// real command handler, batch dispatcher and capture path, with a fake app in
// front. Nothing real is captured, clicked or typed.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadMain,
  on,
  lastEnd,
  until,
  untilEnded,
  desk,
  fakeClient,
} = require("./fixtures/main-harness");
const { defaults } = require("../app/exclusions");
const { setOption } = require("../app/options");

const keepass = {
  id: "C:\\Program Files\\KeePass\\KeePass.exe",
  name: "KeePass",
};
const bitwarden = { id: "com.bitwarden.desktop", name: "Bitwarden", pid: 7 };
const notepad = { id: "C:\\Windows\\notepad.exe", name: "notepad" };
const inFront = { win32: keepass, darwin: bitwarden };
const named = { win32: "KeePass", darwin: "Bitwarden" };
const captures = (main) => on(main.sent, "ui").filter(([n]) => n === "media");
const refusal = (name) => ({
  kind: "notice",
  notice: {
    title: "This app is protected",
    text: `Aether doesn’t look at or control ${name}.`,
    right: { label: "OK", act: "dismiss" },
  },
});

for (const platform of ["win32", "darwin"]) {
  test(`a quick command in front of a sensitive app sends nothing (${platform})`, async (t) => {
    const driver = desk();
    const main = loadMain(t, {
      platform,
      driver,
      front: () => inFront[platform],
    });
    main.command("scroll down");
    await untilEnded(main);
    assert.deepEqual(driver.log.scrolls, []);
    assert.deepEqual(lastEnd(main), refusal(named[platform]));
    assert.notEqual(main.inside.taskState()?.status, "COMPLETED");
  });

  test(`a model request in front of a sensitive app captures nothing (${platform})`, async (t) => {
    const driver = desk();
    const got = [];
    const main = loadMain(t, {
      platform,
      driver,
      front: () => inFront[platform],
      client: fakeClient(async (client) => {
        got.push(await client.frame());
        return client.act([{ action: "scroll", dy: 300 }]);
      }),
    });
    main.command("Look further down");
    await untilEnded(main);
    // No frame was asked of the bar and none reached the model.
    assert.equal(captures(main).length, 0);
    assert.deepEqual(got, []);
    assert.deepEqual(driver.log.scrolls, []);
    // One message only: the request's own failure adds nothing.
    assert.deepEqual(lastEnd(main), refusal(named[platform]));
    assert.equal(on(main.sent, "ui").filter(([n]) => n === "end").length, 1);
  });
}

test("on a task's own display, the app in front is checked again right before every picture", async (t) => {
  // The strip steps aside first, and KeePass comes to the front meanwhile.
  let front = notepad;
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    front: () => front,
    client: fakeClient(async (client) => {
      assert.notEqual(main.inside.aim(), null);
      main.inside.setWorking({
        update() {},
        close() {},
        look: async (read) => {
          front = keepass;
          return read();
        },
      });
      await client.frame();
    }),
  });
  main.inside.setConfig({ multiDisplay: true });
  main.command("Look further down");
  await untilEnded(main);
  assert.equal(captures(main).length, 0);
  assert.deepEqual(lastEnd(main), refusal("KeePass"));
});

test("Stop, or the person typing, during the wait after a click sends nothing more", async (t) => {
  for (const [name, interrupt] of [
    ["Stop", (main) => main.send("stop")],
    ["typing", (_main, driver) => (driver.typing = () => true)],
  ]) {
    const driver = desk();
    const main = loadMain(t, {
      platform: "win32",
      driver,
      front: () => notepad,
      client: fakeClient((client) =>
        client.act([
          { action: "click", x: 500, y: 500 },
          { action: "type", text: "hello" },
        ]),
      ),
    });
    // Nothing changes on this screen, so the wait is a long one.
    let waits = 0;
    let taken = 0;
    main.guard.read = async () => (taken++, "frame");
    let before;
    main.guard.delay = async () => {
      if (!driver.log.clicks.length || ++waits !== 8) return;
      before = taken;
      interrupt(main, driver);
    };
    main.command("Write hello there");
    // A key makes Aether wait on Windows (D32): nothing ends until Stop.
    if (name === "typing") {
      await until(() =>
        on(main.sent, "ui").some(
          ([kind, text]) =>
            kind === "status" && text === "Waiting until you stop typing…",
        ),
      );
      assert.deepEqual(driver.log.typed, []);
      main.send("stop");
    }
    await untilEnded(main);
    await until(() => !main.inside.now().busy);
    assert.equal(waits >= 8, true, name);
    assert.equal(driver.log.clicks.length, 1, name);
    assert.deepEqual(driver.log.typed, [], name);
    if (name === "Stop") assert.equal(taken, before, "no more pictures");
  }
});

test("volume keys still work in front of a sensitive app; its window keys don't", async (t) => {
  const driver = desk();
  const main = loadMain(t, { platform: "win32", driver, front: () => keepass });
  main.command("volume up");
  await untilEnded(main);
  assert.deepEqual(driver.log.pressed, ["volumeup"]);
  assert.equal(lastEnd(main).kind, "done");
  main.command("type hello");
  await untilEnded(main, 2);
  assert.deepEqual(driver.log.typed, []);
  assert.deepEqual(lastEnd(main), refusal("KeePass"));
});

test("a sensitive app that comes to the front during a question gets no input", async (t) => {
  const driver = desk();
  let front = notepad;
  const main = loadMain(t, {
    platform: "win32",
    driver,
    front: () => front,
    approve: async () => {
      front = keepass;
      return true;
    },
    client: fakeClient((client) =>
      client.act([{ action: "type", text: "secret" }]),
    ),
  });
  main.inside.setConfig({ reviewMode: "all" });
  main.command("Fill in my password");
  await untilEnded(main);
  assert.equal(main.approvals.length, 1);
  assert.deepEqual(driver.log.typed, []);
  assert.deepEqual(lastEnd(main), refusal("KeePass"));
});

test("a recording ends as soon as a sensitive app comes to the front", async (t) => {
  const driver = desk();
  let front = notepad;
  let answer;
  const main = loadMain(t, {
    platform: "win32",
    driver,
    front: () => front,
    // The bar answers once the recording is stopped.
    media: (data) => {
      if (data.kind !== "record") return "data:image/jpeg;base64,AAAA";
      answer = data.id;
      return undefined;
    },
  });
  main.command("record 10 seconds");
  await until(() => answer);
  front = keepass;
  await untilEnded(main);
  assert.deepEqual(lastEnd(main), refusal("KeePass"));
  // The request was stopped, so the bar released the stream.
  assert.ok(on(main.sent, "ui").some(([n]) => n === "reset"));
});

test("on Windows and macOS an unnamed app just after a sensitive one isn't captured", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  let front = keepass;
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    front: () => front,
  });
  await assert.rejects(main.inside.media("frame"), /KeePass/);
  front = null;
  t.mock.timers.tick(1500);
  // Within 2 seconds, an app that can't be named is refused too.
  await assert.rejects(main.inside.media("frame"), /KeePass/);
  assert.equal(captures(main).length, 0);
  t.mock.timers.tick(600);
  // After that, as before, an unnamed app is allowed.
  assert.equal(await main.inside.media("frame"), "data:image/jpeg;base64,AAAA");
  // Input is never held to the 2 seconds: each step checks again.
});

test("on Linux, where no app can be named, everything works as before", async (t) => {
  const driver = desk();
  const main = loadMain(t, { platform: "linux", driver, front: () => null });
  main.command("scroll down");
  await untilEnded(main);
  assert.deepEqual(driver.log.scrolls, [600]);
  assert.equal(await main.inside.media("frame"), "data:image/jpeg;base64,AAAA");
});

test("the person's additions and removals decide the list", async (t) => {
  const driver = desk();
  let front = keepass;
  const main = loadMain(t, { platform: "win32", driver, front: () => front });
  main.inside.setConfig({ excludedAppsRemoved: ["keepass.exe"] });
  main.command("scroll down");
  await untilEnded(main);
  assert.deepEqual(driver.log.scrolls, [600]);
  main.inside.setConfig({ excludedApps: ["notepad.exe"] });
  front = notepad;
  main.command("scroll down");
  await untilEnded(main, 2);
  assert.deepEqual(driver.log.scrolls, [600]);
  assert.deepEqual(lastEnd(main), refusal("notepad"));
  // A damaged saved list is ignored, which keeps every default on.
  main.inside.setConfig({
    excludedAppsRemoved: ["../keepass"],
    excludedApps: 5,
  });
  front = keepass;
  main.command("scroll down");
  await untilEnded(main, 3);
  assert.deepEqual(lastEnd(main), refusal("KeePass"));
});

test("the list is in the settings data, validated like other settings", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  const data = main.inside.settings();
  assert.deepEqual(data.excludedAppsInEffect, [...defaults]);
  assert.deepEqual(data.excludedApps, []);
  assert.deepEqual(data.excludedAppsRemoved, []);
  const added = await main.invoke("set", "excludedApps", ["Notes.exe"]);
  assert.deepEqual(added.excludedApps, ["notes.exe"]);
  assert.ok(added.excludedAppsInEffect.includes("notes.exe"));
  const removed = await main.invoke("set", "excludedAppsRemoved", [
    "keepass.exe",
  ]);
  assert.ok(!removed.excludedAppsInEffect.includes("keepass.exe"));
  for (const value of [
    ["C:\\x\\a.exe"],
    ["*.exe"],
    "keepass.exe",
    [1],
    Array(201).fill("a.exe"),
  ])
    assert.throws(
      () => setOption({}, "excludedApps", value),
      /couldn’t be changed/,
    );
  assert.throws(
    () => setOption({}, "excludedAppsRemoved", [""]),
    /couldn’t be changed/,
  );
});

test("the app list and the app in front never reach a model", async (t) => {
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    front: () => keepass,
    request: () => ({ answer: "Done.", steps: [], sawScreen: false }),
  });
  main.command("What is on my screen?");
  await untilEnded(main);
  const text = JSON.stringify(main.claude.requests).toLowerCase();
  assert.ok(!text.includes("keepass"));
  for (const name of defaults) assert.ok(!text.includes(name));
});

// Fifth review, item 1: the app in front is checked again when the picture
// comes back. Notepad is in front when the capture is asked for; the bar
// answers after KeePass came to the front.
test("a sensitive app that comes to the front while the bar captures gets no frame to the model", async (t) => {
  let front = notepad;
  const got = [];
  const driver = desk();
  const main = loadMain(t, {
    platform: "win32",
    driver,
    front: () => front,
    media: () => {
      front = keepass;
      return "data:image/jpeg;base64,SECRET";
    },
    client: fakeClient(async (client) => {
      got.push(await client.frame());
      return client.act([{ action: "scroll", dy: 300 }]);
    }),
  });
  main.command("Look further down");
  await untilEnded(main);
  assert.equal(captures(main).length, 1);
  assert.deepEqual(got, []);
  assert.deepEqual(driver.log.scrolls, []);
  assert.deepEqual(lastEnd(main), refusal("KeePass"));
  assert.ok(!JSON.stringify(main.claude.requests).includes("SECRET"));
});

test("a picture that comes after its request was stopped is no picture, and no error", async (t) => {
  const got = [];
  let id;
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    front: () => notepad,
    media: (data) => void (id = data.id),
    client: fakeClient(async (client) => {
      got.push(await client.frame());
      return "";
    }),
  });
  main.command("Look further down");
  await until(() => id !== undefined);
  main.send("stop");
  main.send("result", id, "data:image/jpeg;base64,LATE");
  await until(() => got.length === 1);
  assert.deepEqual(got, [""]);
});

for (const kind of ["frame", "crop", "record"])
  test(`the bar's ${kind} is dropped when a sensitive app came to the front meanwhile`, async (t) => {
    let front = notepad;
    const main = loadMain(t, {
      platform: "win32",
      driver: desk(),
      front: () => front,
      media: () => {
        front = keepass;
        return "data:image/jpeg;base64,SECRET";
      },
    });
    const arg = kind === "crop" ? { x: 0, y: 0, w: 500, h: 500 } : 1;
    await assert.rejects(main.inside.media(kind, arg), /KeePass/);
    assert.deepEqual(lastEnd(main), refusal("KeePass"));
  });

for (const kind of ["frame", "crop"])
  test(`a ${kind} Aether takes itself is dropped when a sensitive app came to the front meanwhile`, async (t) => {
    let front = notepad;
    const images = [];
    const main = loadMain(t, {
      platform: "win32",
      images,
      front: () => front,
      // A compositor desktop, where main.js takes the picture itself.
      driver: desk({
        hypr: true,
        cursor: () => ({ x: 0, y: 0 }),
        monitor: async () => ({ name: "one" }),
        screenshot: async () => {
          front = keepass;
          return { width: 1000, height: 800 };
        },
      }),
    });
    const arg = kind === "crop" ? { x: 0, y: 0, w: 500, h: 500 } : undefined;
    await assert.rejects(main.inside.media(kind, arg), /KeePass/);
    // Nothing was made of the picture.
    assert.deepEqual(images, []);
    assert.equal(captures(main).length, 0);
    assert.deepEqual(lastEnd(main), refusal("KeePass"));
  });

// Fifth review, item 2: pointing reads the names of the controls in the
// window in front, so it is a look at that app too.
function recordingAccess() {
  const calls = [];
  return {
    calls,
    warm() {},
    close() {},
    dispose() {},
    run: async (name) => {
      calls.push(name);
      return null;
    },
  };
}

test("“point to …” in front of a sensitive app reads none of its controls", async (t) => {
  const access = recordingAccess();
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    access,
    front: () => keepass,
  });
  main.command("point to the Copy password");
  await untilEnded(main);
  assert.ok(!access.calls.includes("snapshot"), access.calls.join(", "));
  assert.deepEqual(lastEnd(main), refusal("KeePass"));
});

test("a model's “point to …” after a sensitive app came to the front reads none of its controls", async (t) => {
  const access = recordingAccess();
  let front = notepad;
  let pointed;
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    access,
    front: () => front,
    client: fakeClient(async (client) => {
      front = keepass;
      const before = access.calls.length;
      try {
        pointed = await client.point("point to the Copy password");
      } finally {
        access.calls.splice(0, before);
      }
      return "Marked";
    }),
  });
  main.command("Help me log in");
  await untilEnded(main);
  assert.equal(pointed, undefined);
  assert.ok(!access.calls.includes("snapshot"), access.calls.join(", "));
  assert.deepEqual(lastEnd(main), refusal("KeePass"));
});

test("a request for a model in front of a sensitive app is refused before the model is asked", async (t) => {
  let asked = 0;
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    front: () => keepass,
    client: fakeClient(async () => {
      asked++;
      return "Done";
    }),
  });
  main.command("What is the master password?");
  await untilEnded(main);
  assert.equal(asked, 0);
  assert.deepEqual(main.claude.requests, []);
  assert.deepEqual(lastEnd(main), refusal("KeePass"));
  assert.equal(on(main.sent, "ui").filter(([n]) => n === "end").length, 1);
  // The person's own Level 1 commands and “stop” still work there.
  main.command("volume up");
  await untilEnded(main, 2);
  assert.equal(lastEnd(main).kind, "done");
});

// Fifth review, item 3: the Windows sign-in and permission prompts and the
// Mac password apps can't be taken off the list, and one bad addition no
// longer drops the good ones.
const pinned = [
  "consent.exe",
  "credentialuibroker.exe",
  "com.apple.keychainaccess",
  "com.apple.passwords",
];

test("the sign-in and permission prompts and the Mac password apps stay on the list", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  const removed = await main.invoke("set", "excludedAppsRemoved", [
    ...defaults,
  ]);
  // Every other default was taken off.
  assert.deepEqual(
    [...removed.excludedAppsInEffect].sort(),
    [...pinned].sort(),
  );
  // Spelled another way, they still stay.
  const shouted = await main.invoke("set", "excludedAppsRemoved", [
    "CONSENT.EXE",
    "CredentialUIBroker.exe ",
    "Com.Apple.Passwords",
  ]);
  for (const name of pinned)
    assert.ok(shouted.excludedAppsInEffect.includes(name), name);
});

for (const [platform, front, name] of [
  [
    "win32",
    { id: "C:\\Windows\\System32\\consent.exe" },
    "User Account Control",
  ],
  [
    "win32",
    { id: "C:\\Windows\\System32\\CredentialUIBroker.exe" },
    "Windows sign-in",
  ],
  ["darwin", { id: "com.apple.keychainaccess" }, "Keychain Access"],
  ["darwin", { id: "com.apple.Passwords" }, "Passwords"],
])
  test(`${name} is refused even after every default was taken off (${platform})`, async (t) => {
    const driver = desk();
    const main = loadMain(t, { platform, driver, front: () => front });
    main.inside.setConfig({ excludedAppsRemoved: [...defaults] });
    main.command("scroll down");
    await untilEnded(main);
    assert.deepEqual(driver.log.scrolls, []);
    assert.deepEqual(lastEnd(main), refusal(name));
    await assert.rejects(main.inside.media("frame"), new RegExp(name));
  });

test("a saved addition that isn't valid is dropped on its own", async (t) => {
  const driver = desk();
  let front = notepad;
  const main = loadMain(t, { platform: "win32", driver, front: () => front });
  main.inside.setConfig({
    excludedApps: ["notepad.exe", "../evil", 7, "*.exe", "Notes.exe"],
  });
  const data = main.inside.settings();
  assert.ok(data.excludedAppsInEffect.includes("notepad.exe"));
  assert.ok(data.excludedAppsInEffect.includes("notes.exe"));
  // Settings shows the ones that are kept.
  assert.deepEqual(data.excludedApps, ["notepad.exe", "notes.exe"]);
  for (const name of defaults)
    assert.ok(data.excludedAppsInEffect.includes(name), name);
  main.command("scroll down");
  await untilEnded(main);
  assert.deepEqual(driver.log.scrolls, []);
  assert.deepEqual(lastEnd(main), refusal("notepad"));
});

// Sixth review: more than 200 saved additions keep the first 200 valid ones,
// and Settings reports only the removals that took effect.
test("more than 200 saved additions keep the first 200 valid ones", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  const names = Array.from({ length: 205 }, (_, i) => `tool${i}.exe`);
  main.inside.setConfig({
    excludedApps: ["../evil", names[0], ...names],
  });
  const data = main.inside.settings();
  assert.deepEqual(data.excludedApps, names.slice(0, 200));
  for (const name of defaults)
    assert.ok(data.excludedAppsInEffect.includes(name), name);
});

test("a default that can't be taken off isn't reported as removed", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  const data = await main.invoke("set", "excludedAppsRemoved", [
    "consent.exe",
    "keepass.exe",
    "Com.Apple.Passwords",
  ]);
  assert.deepEqual(data.excludedAppsRemoved, ["keepass.exe"]);
  assert.ok(data.excludedAppsInEffect.includes("consent.exe"));
  assert.ok(!data.excludedAppsInEffect.includes("keepass.exe"));
});
