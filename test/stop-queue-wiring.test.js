// Stop, a pause and the queue as the bar sees them (LEASE-8, QUEUE-1, QUEUE-2,
// SORT-3, STOP-1), through main.js itself with a fake desktop and a fake Claude.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadMain,
  on,
  ended,
  lastEnd,
  until,
  untilEnded,
  desk,
} = require("./fixtures/main-harness");

const states = (main) => on(main.sent, "state").map(([state]) => state);
const settle = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));

// Enter is down when the words arrive and comes up a moment later.
function enter(extra = {}) {
  let down = true;
  setTimeout(() => (down = false), 25);
  return {
    enterHeld: () => down,
    heldKeys: () => (down ? [13] : []),
    typing: () => down,
    async waitForEnterRelease({ interrupted }) {
      while (down) {
        if (interrupted()) throw Error("Paused · You took control");
        await settle(5);
      }
    },
    ...extra,
  };
}
const saidWaiting = (main) =>
  on(main.sent, "ui")
    .filter(([name]) => name === "status")
    .map(([, text]) => text)
    .filter((text) => /Waiting until/.test(text));

test("a request that types nothing never waits for the bar it was typed in", async (t) => {
  const main = loadMain(t, {
    platform: "win32",
    driver: desk({ ...enter(), active: () => null }),
  });
  main.bar.focused = true;
  main.command("how much battery do i have");
  await untilEnded(main);
  assert.equal(lastEnd(main).kind, "reply");
  assert.deepEqual(saidWaiting(main), []);
});

test("with no other window the bar steps aside instead of keeping the keyboard", async (t) => {
  const main = loadMain(t, {
    platform: "win32",
    // Nothing is open: Windows leaves the bar the keyboard while it shows.
    driver: desk({ ...enter(), active: () => null }),
  });
  main.bar.focused = true;
  main.bar.blur = () => {};
  Object.defineProperty(main.bar, "isFocused", {
    value: () => main.bar.focused && main.bar.visible,
  });
  main.command("what is 17 times 23");
  await untilEnded(main);
  assert.match(lastEnd(main).text, /^Claude answered\./);
  assert.deepEqual(saidWaiting(main), []);
  // As after a picture: it comes back when the request is over.
  assert.equal(main.hooks.visibility.parked, true);
});

// Claude answers each request when the test says so.
function slowClaude() {
  const asked = [];
  return {
    asked,
    request: (input) =>
      new Promise((resolve) =>
        asked.push({
          words: input.objective ?? input.request ?? "",
          input,
          answer: (answer, steps = []) =>
            resolve({ answer, steps, sawScreen: false }),
        }),
      ),
  };
}
const replies = (main) =>
  ended(main.sent)
    .map(([, data]) => data)
    .filter((data) => data.kind === "reply")
    .map((data) => data.text.split("\n")[0]);
const statuses = (main) =>
  on(main.sent, "ui")
    .filter(([name]) => name === "status")
    .map(([, text]) => text);

// A request at work with a draft open beside it, and the keyboard in the draft.
async function drafting(t, extra = {}) {
  const claude = slowClaude();
  const main = loadMain(t, {
    platform: "win32",
    escape: true,
    driver: desk(extra),
    ...claude,
  });
  main.command("explain photosynthesis");
  await until(() => claude.asked.length === 1);
  main.bar.focused = true;
  main.send("editing", true);
  const working = () => main.inside.now().busy;
  assert.equal(working(), true);
  return {
    main,
    claude,
    working,
    escape: main.shortcuts.held.get("Escape"),
    cleared: () =>
      on(main.sent, "ui").filter(([name]) => name === "draft").length,
  };
}

test("Escape in a draft closes the draft, and the answer still arrives", async (t) => {
  const { main, claude, working, escape, cleared } = await drafting(t);
  escape();
  assert.equal(working(), true);
  assert.equal(cleared(), 1);
  claude.asked[0].answer("Plants make sugar from light.");
  await until(() => replies(main).length === 1);
  assert.deepEqual(replies(main), ["Plants make sugar from light."]);
});

test("the next Escape stops, also when it is held or the bar says nothing more", async (t) => {
  // The bar never reports that its draft is gone, as when its page hangs.
  const tapped = await drafting(t);
  tapped.escape();
  tapped.escape();
  assert.equal(tapped.working(), false);
  let down = true;
  t.after(() => (down = false));
  const held = await drafting(t, { escapeHeld: () => down });
  held.escape();
  assert.equal(held.working(), true);
  held.escape();
  assert.equal(held.working(), false);
});

test("a draft slows down no other way to stop", async (t) => {
  for (const [name, stop] of Object.entries({
    "Escape with the keyboard elsewhere": ({ main, escape }) => {
      main.bar.focused = false;
      escape();
    },
    "Escape with a question open": ({ main, escape }) => {
      main.inside.ui("review", true);
      escape();
    },
    "the Stop button": ({ main }) => main.send("stop"),
    "the word": ({ main }) => main.command("stop"),
    "the emergency stop": ({ main }) => main.hooks.emergencyStop(),
  })) {
    const draft = await drafting(t);
    stop(draft);
    assert.equal(draft.working(), false, name);
    assert.equal(draft.cleared(), 0, name);
  }
});

test("a new request while Claude thinks waits, and both are answered", async (t) => {
  const claude = slowClaude();
  const main = loadMain(t, { platform: "win32", driver: desk(), ...claude });
  main.command("explain photosynthesis for my homework");
  await until(() => claude.asked.length === 1);
  main.command("what is the capital of peru");
  await settle();
  assert.equal(claude.asked.length, 1, "it waits");
  assert.equal(main.tasks.waiting().length, 1);
  assert(statuses(main).some((text) => / · 1 queued$/.test(text)));
  claude.asked[0].answer("Plants make sugar from light.");
  await until(() => replies(main).length === 1);
  assert.deepEqual(replies(main), ["Plants make sugar from light."]);
  // The answer can be read first; the person closes it.
  await settle(500);
  assert.equal(claude.asked.length, 1, "the answer is still on screen");
  main.send("held", false, false);
  await until(() => claude.asked.length === 2);
  claude.asked[1].answer("Lima.");
  await until(() => replies(main).length === 2);
  assert.deepEqual(replies(main), ["Plants make sugar from light.", "Lima."]);
});

test("the words of a request that waits don't count for the task in front (ASK-13, QUEUE-2)", async (t) => {
  const claude = slowClaude();
  const main = loadMain(t, { platform: "win32", driver: desk(), ...claude });
  main.command("explain photosynthesis");
  await until(() => claude.asked.length === 1);
  const front = main.inside.words();
  main.command("open example.com and log in");
  // Nor those of one that is only handed back.
  main.command("volume up and open notepad");
  assert.deepEqual(main.inside.words(), front);
  assert.equal(front.request, "explain photosynthesis");
  claude.asked[0].answer("Plants.");
  await until(() => replies(main).includes("Plants."));
});

test("a device question beside Claude shows its answer and leaves the task alone", async (t) => {
  const claude = slowClaude();
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    ...claude,
    device: {
      read: async () => ({ present: true, percent: 64, plugged: true }),
      close() {},
    },
  });
  main.command("explain photosynthesis");
  await until(() => claude.asked.length === 1);
  main.command("how much battery do i have");
  await until(() => statuses(main).some((text) => /64/.test(text)));
  assert.equal(main.inside.now().busy, true);
  claude.asked[0].answer("Plants.");
  await until(() => replies(main).includes("Plants."));
});

for (const words of ["stop pls", "ok stop", "nvm", "stop now", "wait stop"])
  test(`“${words}” stops the task instead of waiting behind it`, async (t) => {
    const claude = slowClaude();
    const main = loadMain(t, { platform: "win32", driver: desk(), ...claude });
    main.command("explain photosynthesis");
    await until(() => claude.asked.length === 1);
    main.command(words);
    assert.equal(main.inside.now().busy, false);
    assert.equal(main.tasks.waiting().length, 0);
    assert.equal(claude.asked.length, 1);
  });

test("after Stop in the middle of a scroll the bar is idle, not Working", async (t) => {
  let scrolling;
  const main = loadMain(t, {
    platform: "win32",
    driver: desk({
      scroll: () => new Promise((resolve) => (scrolling = resolve)),
    }),
  });
  main.command("scroll down");
  await until(() => scrolling);
  main.send("stop");
  await settle();
  scrolling();
  await settle();
  assert.equal(main.inside.now().executing, undefined);
  assert.equal(states(main).at(-1).state, "idle");
  assert.equal(states(main).at(-1).canStop, false);
});

test("a new request replaces a pause", async (t) => {
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    request: async () => ({ answer: "Lima.", steps: [], sawScreen: false }),
  });
  main.command("explain photosynthesis");
  main.inside.stop("Paused · You took control");
  assert.equal(lastEnd(main).kind, "paused");
  await settle();
  assert.equal(states(main).at(-1).state, "paused");
  main.command("what is the capital of peru");
  await until(() => replies(main).includes("Lima."));
  await settle();
  assert.equal(states(main).at(-1).state, "completed");
});

test("the shortcut gives a paused bar its field back, and closes it only when pressed again", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  main.bar.focused = true;
  main.bar.blur = () => {};
  main.command("explain photosynthesis");
  main.inside.stop("Paused · You took control");
  const names = () => on(main.sent, "ui").map(([name]) => name);
  main.sent.length = 0;
  main.bar.visible = true;
  main.inside.setConfig({ onboarded: true });
  main.inside.toggleBar();
  await settle();
  assert(names().includes("opened"));
  assert.equal(main.bar.visible, true);
  main.inside.toggleBar();
  assert.equal(main.bar.visible, false);
});

test("words typed over a pause end it for main as well", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  main.command("explain photosynthesis");
  main.inside.stop("Paused · You took control");
  await settle();
  main.send("next", "dismiss");
  await settle();
  assert.equal(states(main).at(-1).state, "idle");
});
