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
