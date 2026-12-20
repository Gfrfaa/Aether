// The interface state main.js sends on its "state" channel (app/ui-state.js),
// checked against the mode the bar is in for every flow the app makes today.
// The bar's mode comes from a small model of app/bar.js `sky.on("ui")`, fed
// the same messages in the same order. Fake drivers and a fake AI only.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadMain,
  on,
  until,
  untilEnded,
  ended,
  desk,
  fakeClient,
} = require("./fixtures/main-harness");
const uiState = require("../app/ui-state");
const { perf } = require("../app/perf");

// The bar's mode as app/bar.js changes it on each "ui" message.
function barModel() {
  const bar = { mode: "idle", voice: false, busy: false, timer: null };
  const show = (mode) => {
    bar.mode = mode;
    bar.timer = null;
  };
  const finish = ({ kind }) => {
    if (kind === "notice") return show("idle");
    if (kind === "paused") return show("paused");
    if (kind === "missed" || kind === "note") {
      show("idle");
      bar.timer = () => show(bar.voice ? "listening" : "idle");
      return;
    }
    if (kind === "reply") return show(bar.voice ? "listening" : "idle");
    show("done");
    bar.timer = () =>
      bar.mode === "done" && show(bar.voice ? "listening" : "idle");
  };
  return Object.assign(bar, {
    apply(name, data) {
      switch (name) {
        case "opened":
          if (bar.mode === "paused") show("idle");
          break;
        case "review":
          if (data) show("waiting");
          else if (bar.mode === "waiting")
            show(bar.voice ? "listening" : "working");
          break;
        case "status":
          if (bar.mode !== "waiting" && bar.mode !== "recording")
            show("working");
          break;
        case "listening":
          if (bar.voice) show("listening");
          break;
        case "answering":
          bar.mode = "working";
          break;
        case "record":
          show("recording");
          break;
        case "end":
          finish(data);
          break;
        case "busy":
          bar.busy = data;
          if (!data && ["working", "recording", "waiting"].includes(bar.mode))
            show(bar.voice ? "listening" : "idle");
          break;
        case "reset":
          bar.voice = bar.busy = false;
          if (!["idle", "done", "paused"].includes(bar.mode)) show("idle");
          break;
      }
    },
    // A voice session the bar started: app/bar.js startVoice().
    voiceStarted() {
      bar.voice = true;
      show("listening");
    },
    // Time passes: the bar's own two- and five-second timers run.
    later() {
      bar.timer?.();
    },
  });
}

// Replays what was sent so far into the bar model and checks every "state"
// message against the mode the bar was in then.
function checker(main) {
  const bar = barModel();
  let at = 0;
  const states = [];
  function check(flow) {
    for (; at < main.sent.length; at++) {
      const [channel, name, data] = main.sent[at];
      if (channel === "ui") bar.apply(name, data);
      if (channel !== "state") continue;
      states.push(name.state);
      assert.ok(
        uiState.presentation.includes(name.state),
        `${flow}: ${name.state}`,
      );
      assert.ok(
        uiState.agrees(name.state, bar.mode, { busy: bar.busy }),
        `${flow}: state ${name.state} while the bar is ${bar.mode}` +
          ` (busy ${bar.busy}) after ${main.sent
            .slice(Math.max(0, at - 4), at)
            .map(([c, n]) => (c === "ui" ? n : c))
            .join(", ")}`,
      );
    }
  }
  return { bar, check, states };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
const never = () => new Promise(() => {});

test("a typed quick command", async (t) => {
  const main = loadMain(t, { platform: "linux", driver: desk() });
  const { check, states } = checker(main);
  main.command("scroll down");
  await untilEnded(main);
  await settle();
  check("quick command");
  assert.deepEqual([...new Set(states)].slice(-1), ["completed"]);
  assert.ok(states.includes("executing") || states.includes("thinking"));
});

test("a reply", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: fakeClient(async (client) => {
      client.status("Thinking");
      client.status("The answer is being");
      return "The answer is forty-two, and here is why it is so.\nIt adds up.";
    }),
  });
  const { check, states } = checker(main);
  main.command("What is the answer?");
  await untilEnded(main);
  await settle();
  check("reply");
  assert.equal(states.at(-1), "completed");
});

test("an approval", async (t) => {
  const driver = desk();
  let asked;
  const main = loadMain(t, {
    platform: "linux",
    driver,
    approve: async () => {
      await settle();
      asked = true;
      return true;
    },
    client: fakeClient((client) =>
      client.act([{ action: "type", text: "hello" }]),
    ),
  });
  main.inside.setConfig({ reviewMode: "all" });
  const { check, states } = checker(main);
  main.command("Fill in my name");
  await untilEnded(main);
  await settle();
  check("approval");
  assert.ok(asked);
  assert.ok(states.includes("awaitingApproval"), states.join());
  // The fake screen never changes, so the guard can't confirm the typing
  // and says so: a problem, shown as an error.
  const ending = on(main.sent, "ui")
    .filter(([n]) => n === "end")
    .at(-1)[1];
  assert.equal(ending.notice?.id, "unsure");
  assert.equal(states.at(-1), "error");
});

test("a takeover pauses, and opening the bar again ends the pause", async (t) => {
  let typing = false;
  const main = loadMain(t, {
    platform: "linux",
    driver: desk({ typing: () => typing }),
    client: fakeClient((client) => {
      typing = true;
      return client.act([{ action: "scroll", dy: 300 }]);
    }),
  });
  const { check, states } = checker(main);
  main.command("Look further down");
  await untilEnded(main);
  await settle();
  check("takeover");
  assert.equal(states.at(-1), "paused");
  typing = false;
  main.bar.visible = false;
  await main.inside.show();
  await settle();
  check("opened");
  assert.notEqual(states.at(-1), "paused");
});

test("a pause told as a notice", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: fakeClient(
      async () => "Paused · Click the window you want to use, then try again.",
    ),
  });
  const { check, states } = checker(main);
  main.command("What is this?");
  await untilEnded(main);
  await settle();
  check("pause notice");
  assert.equal(main.inside.taskState().status, "PAUSED");
  assert.equal(states.at(-1), "error");
});

test("a failure", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: fakeClient(async () => {
      throw Error("The provider stopped answering.");
    }),
  });
  const { check, states } = checker(main);
  main.command("What is this?");
  await untilEnded(main);
  await settle();
  check("failure");
  assert.equal(states.at(-1), "error");
});

test("a voice session", async (t) => {
  const record = {};
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: fakeClient(async () => "Done", record),
  });
  const { bar, check, states } = checker(main);
  await main.invoke("voice");
  bar.voiceStarted();
  await settle();
  check("voice start");
  record.instance.status("Listening…");
  record.instance.partial("open");
  await settle();
  check("heard");
  main.command("scroll down");
  await untilEnded(main);
  await settle();
  check("voice request");
  assert.equal(states.at(-1), "completed");
  bar.later();
  record.instance.missed();
  await settle();
  check("missed");
  assert.equal(states.at(-1), "idle");
  main.send("stop");
  await settle();
  check("voice stop");
  assert.equal(states.at(-1), "idle");
});

test("a recording", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    media: (data) =>
      data.kind === "record"
        ? new ArrayBuffer(4)
        : "data:image/jpeg;base64,AAAA",
  });
  const { check, states } = checker(main);
  main.command("record 1 second");
  await untilEnded(main);
  await settle();
  check("recording");
  assert.ok(states.includes("executing"));
  assert.equal(states.at(-1), "completed");
});

test("a note, from the emergency stop", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: fakeClient(never),
  });
  const { check, states } = checker(main);
  main.command("What is this?");
  await until(() => main.inside.now().busy);
  await settle();
  main.hooks.emergencyStop();
  await settle();
  check("note");
  assert.equal(states.at(-1), "idle");
});

test("Stop during a request", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: fakeClient(never),
  });
  const { check, states } = checker(main);
  main.command("What is this?");
  await until(() => main.inside.now().busy);
  await settle();
  check("busy");
  assert.equal(states.at(-1), "thinking");
  main.send("stop");
  await settle();
  check("stop");
  assert.equal(states.at(-1), "idle");
});

test("a state that can't be worked out never breaks a request", async (t) => {
  const driver = desk();
  const main = loadMain(t, {
    platform: "linux",
    driver,
    uiState: {
      present: () => {
        throw Error("No state today");
      },
    },
  });
  const before = perf.stats("ui.state.failed").count ?? 0;
  main.command("scroll down");
  await untilEnded(main);
  await settle();
  assert.deepEqual(driver.log.scrolls, [600]);
  assert.equal(
    on(main.sent, "ui")
      .filter(([n]) => n === "end")
      .at(-1)[1].kind,
    "done",
  );
  assert.equal(on(main.sent, "state").length, 0);
  assert.ok((perf.stats("ui.state.failed").count ?? 0) > before);
});

test("the execution engine never reads the interface state", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const main = fs.readFileSync(path.join(__dirname, "../app/main.js"), "utf8");
  // Only the "state" sender uses it: present() and the message table.
  const uses = [...main.matchAll(/uiState\.(\w+)/g)].map(([, name]) => name);
  assert.deepEqual([...new Set(uses)].sort(), [
    "message",
    "messages",
    "present",
  ]);
  const body = main.slice(main.indexOf("async function execute("));
  assert.ok(
    !/uiState|interfaceState/.test(body.slice(0, body.indexOf("\n}\n"))),
  );
});

// Spoken replies (app/speak.js): main sends the text on "say" and learns only
// "started" and "ended" back, with the number it was sent.
const said = (main) => on(main.sent, "say").map(([value]) => value);
const states = (main) =>
  main.sent.filter(([c]) => c === "state").map(([, value]) => value.state);

async function voiceReply(t, config) {
  const record = {};
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: fakeClient(async () => "Done", record),
  });
  if (config) main.inside.setConfig(config);
  await main.invoke("voice");
  record.instance.partial("What time is it?");
  record.instance.done("It is three o’clock. The sun is up.");
  await settle();
  return { main, record };
}

test("a reply to a spoken request is sent to be said, then speaking, then completed", async (t) => {
  const { main } = await voiceReply(t);
  const [say, ...more] = said(main);
  assert.deepEqual(more, []);
  assert.equal(say.text, "It is three o’clock. The sun is up.");
  assert.ok(Number.isSafeInteger(say.id) && say.id > 0);
  assert.notEqual(states(main).at(-1), "speaking");
  main.send("spoke", say.id, "started");
  await settle();
  assert.equal(states(main).at(-1), "speaking");
  main.send("spoke", say.id, "ended");
  await settle();
  assert.equal(states(main).at(-1), "completed");
});

test("a typed reply is never said, and a report with no reply to match changes nothing", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: fakeClient(async () => "The answer is forty-two. It adds up."),
  });
  main.command("What is the answer?");
  await untilEnded(main);
  await settle();
  assert.deepEqual(said(main), []);
  for (const id of [1, 2, 3]) main.send("spoke", id, "started");
  await settle();
  assert.ok(!states(main).includes("speaking"));
});

test("speak always says a typed reply, and speak off says nothing", async (t) => {
  const reply = async () => "The answer is forty-two. It adds up.";
  for (const [mode, count] of [
    ["always", 1],
    ["off", 0],
  ]) {
    const main = loadMain(t, {
      platform: "linux",
      driver: desk(),
      client: fakeClient(reply),
    });
    main.inside.setConfig({ speak: mode });
    main.command("What is the answer?");
    await untilEnded(main);
    await settle();
    assert.equal(said(main).length, count, mode);
  }
  const { main } = await voiceReply(t, { speak: "off" });
  assert.deepEqual(said(main), []);
});

test("only a reply is said: a done, a notice and a hint are not", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
  });
  main.inside.setConfig({ speak: "always" });
  main.command("scroll down");
  await untilEnded(main);
  await settle();
  assert.equal(ended(main.sent).at(-1)[1].kind, "done");
  assert.deepEqual(said(main), []);
});

test("Stop silences speech, and a late report from the old reply changes nothing", async (t) => {
  const { main, record } = await voiceReply(t);
  const [first] = said(main);
  main.send("spoke", first.id, "started");
  await settle();
  assert.equal(states(main).at(-1), "speaking");
  main.send("stop");
  await settle();
  assert.notEqual(states(main).at(-1), "speaking");
  main.send("spoke", first.id, "started");
  main.send("spoke", first.id, "ended");
  await settle();
  const speaking = states(main).filter((name) => name === "speaking").length;
  assert.notEqual(states(main).at(-1), "speaking");
  main.send("spoke", first.id, "started");
  await settle();
  assert.equal(
    states(main).filter((name) => name === "speaking").length,
    speaking,
  );
  assert.equal(said(main).length, 1);
  assert.ok(record.instance);
});

test("a late ended for an old reply does not clear a newer one", async (t) => {
  const { main, record } = await voiceReply(t);
  const [first] = said(main);
  main.send("spoke", first.id, "started");
  record.instance.partial("And now?");
  record.instance.done("Now it is four. The sun is lower.");
  await settle();
  const [, second] = said(main);
  assert.ok(second.id > first.id);
  main.send("spoke", second.id, "started");
  await settle();
  main.send("spoke", first.id, "ended");
  await settle();
  assert.equal(states(main).at(-1), "speaking");
});

test("the bar's spoke report cannot come from another window or carry anything but two words", async (t) => {
  const { main } = await voiceReply(t);
  const [say] = said(main);
  main.ipcMain.emit(
    "spoke",
    { sender: {}, senderFrame: {} },
    say.id,
    "started",
  );
  main.send("spoke", say.id, "approved");
  main.send("spoke", String(say.id), "started");
  main.send("spoke", say.id);
  await settle();
  assert.ok(!states(main).includes("speaking"));
});

// Phase 4A: the pill says Done only when SkyFall's own checks confirmed every
// step the model sent. Fake verifier, fake drivers.
const unconfirmed = "Finished, but SkyFall couldn’t confirm the result.";
function acting(t, verdict, reply = "Done", steps) {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: fakeClient(async (client) => {
      await client.act(steps ?? [{ action: "open", text: "notepad" }]);
      return reply;
    }),
  });
  main.inside.setVerify(async () => ({ verdict }));
  return main;
}
const lastResult = (main) => ended(main.sent).at(-1)[1];

for (const verdict of ["changed", "unverified", "failed"])
  test(`a model step that ended ${verdict} doesn't end as Done`, async (t) => {
    const main = acting(t, verdict);
    main.command("I need somewhere to write");
    await untilEnded(main);
    assert.deepEqual(lastResult(main), { kind: "done", text: unconfirmed });
    assert.equal(main.tasks.current.reason, unconfirmed);
    assert.notEqual(main.tasks.current.evidence().level, "confirmed");
  });

test("every model step verified ends as Done", async (t) => {
  const main = acting(t, "verified");
  main.command("I need somewhere to write");
  await untilEnded(main);
  assert.deepEqual(lastResult(main), { kind: "done", text: "Done" });
  assert.equal(main.tasks.current.evidence().level, "confirmed");
});

test("an answer with no steps is unchanged", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: fakeClient(async () => "It is three o’clock."),
  });
  main.command("What time is it?");
  await untilEnded(main);
  assert.deepEqual(lastResult(main), {
    kind: "reply",
    text: "It is three o’clock.",
  });
});

test("the person's own quick command is unchanged", async (t) => {
  const main = loadMain(t, { platform: "linux", driver: desk() });
  main.inside.setVerify(async () => ({ verdict: "unverified" }));
  main.command("volume up");
  await untilEnded(main);
  assert.equal(lastResult(main).kind, "done");
  assert.notEqual(lastResult(main).text, unconfirmed);
});

test("an unconfirmed reply keeps the model's words after the sentence and says only the sentence", async (t) => {
  const main = acting(
    t,
    "changed",
    "I opened Notepad and typed your note.\nAnything else?",
  );
  main.inside.setConfig({ speak: "always" });
  main.command("I need somewhere to write a note");
  await untilEnded(main);
  await settle();
  const result = lastResult(main);
  assert.equal(result.kind, "reply");
  assert.equal(
    result.text,
    unconfirmed + "\n\nI opened Notepad and typed your note.\nAnything else?",
  );
  const [say, ...more] = said(main);
  assert.deepEqual(more, []);
  assert.equal(say.text, unconfirmed);
  // The interface state shows the same words.
  const last = main.sent.filter(([c]) => c === "state").at(-1)[1];
  assert.equal(last.state, "completed");
  assert.ok(last.text.startsWith(unconfirmed));
});

test("the unconfirmed sentence is in Korean and both Chinese scripts", () => {
  const { translate } = require("../app/i18n");
  for (const locale of ["ko", "zh-Hans", "zh-Hant"])
    assert.notEqual(translate(locale, unconfirmed), unconfirmed, locale);
});
