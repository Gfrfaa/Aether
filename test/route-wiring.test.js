const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createRouting } = require("../app/route-wiring");
const { local, stopCommand, deviceQuestion } = require("../app/commands");

// app/route-wiring.js with fakes: no model, no desktop, no store.
function fake({ current = null, queue = [], finished = [] } = {}) {
  const log = { ui: [], end: [], stops: 0, pauses: [], reruns: [], perf: [] };
  const state = { acted: false, runs: 1 };
  const list = { current, queue, finished };
  const routing = createRouting({
    config: () => ({}),
    tr: (text, values = {}) =>
      text.replace(/\{(\w+)\}/g, (_, key) => values[key]),
    ui: (...args) => log.ui.push(args),
    end: (kind, text) => log.end.push({ kind, text }),
    perf: { now: () => 0, record: (name) => log.perf.push(name) },
    tasks: () => list,
    recognize: {
      stop: (text) => stopCommand(text),
      numbers: () => undefined,
      command: (text) => local(text, "win32"),
      peek: (text) => local(text, "win32"),
      device: (text) => deviceQuestion(text),
      procedure: () => false,
      kept: () => null,
      point: () => null,
    },
    personStop: () => log.stops++,
    pause: (id) => log.pauses.push(id),
    showTasks: () => {},
    rerun: (...args) => log.reruns.push(args),
    state: () => state,
  });
  return { routing, log, state, list };
}
const task = (id, objective, extra = {}) => ({
  id,
  objective,
  lane: "foreground",
  done: false,
  status: "EXECUTING",
  ...extra,
});

for (const words of [
  "use Claude for this: type hello",
  "use Claude for this: volume up",
  "use Claude for this: remember the meeting",
  "use Claude for this: open notepad and type hello",
  "new task: type hello",
]) {
  test(`the queue keeps the route for “${words}”`, async (t) => {
    const {
      loadMain,
      desk,
      until,
      untilEnded,
    } = require("./fixtures/main-harness");
    const first = Promise.withResolvers();
    const driver = desk();
    const main = loadMain(t, {
      platform: "win32",
      driver,
      request: async (_, _options, round) => {
        if (round === 1) await first.promise;
        return { answer: "Fine.", steps: [], sawScreen: false };
      },
    });
    main.inside.setConfig({ provider: "claude" });
    main.command("explain rain");
    await until(() => main.claude.requests.length === 1);
    await main.command(words);
    first.resolve();
    await untilEnded(main);
    main.send("held", false);
    await until(() => main.tasks.waiting().length === 0, 2000);
    assert.deepEqual(driver.log.typed, []);
    assert.deepEqual(driver.log.pressed, []);
    assert.deepEqual(main.opened, []);
    await untilEnded(main, 2);
    assert.equal(main.claude.requests.length, 2);
    assert.ok(
      main.claude.requests[1].input.objective.endsWith(words.split(": ")[1]),
    );
  });
}

test("each request is counted on its rung, by name only", () => {
  const { routing, log } = fake();
  routing.ladder("volume up");
  routing.ladder("write me a poem");
  routing.ladder("battery");
  assert.deepEqual(log.perf, ["route.command", "route.claude", "route.device"]);
  assert.deepEqual(routing.counts.view().byRung, [0, 1, 1, 0, 0, 0, 1, 0]);
});

test("“pause” alone is the media key, unless their own task is at work", () => {
  // It would wait in the queue while Aether goes on (QUEUE-1).
  const mine = task("t1", "Rename the photos");
  const { routing, log, list } = fake({ current: mine, queue: [mine] });
  assert.equal(routing.control("pause"), true);
  assert.equal(routing.control("pause the task"), true);
  assert.deepEqual(log.pauses, ["t1", "t1"]);
  for (const current of [
    null,
    { ...mine, status: "PAUSED" },
    { ...mine, done: true },
    { ...mine, scheduled: 5 },
  ]) {
    list.current = current;
    assert.equal(routing.control("pause"), false);
  }
  list.current = mine;
  // Resume, skip, slower and undo pass on as before.
  for (const text of ["carry on", "continue", "undo", "skip", "slow down"])
    assert.equal(routing.control(text), false, text);
});

test("control words never act on a scheduled task", () => {
  const scheduled = task("s1", "Battery check", { scheduled: 5 });
  const { routing, log } = fake({ current: scheduled, queue: [scheduled] });
  assert.equal(routing.control("hold on"), true);
  assert.deepEqual(log.pauses, []);
  assert.match(log.end.at(-1).text, /Nothing of yours/);
});

test("“new task” after a join: a waiting task forgets it; a request that acted isn't repeated", () => {
  const running = task("t1", "Move the photos");
  const { routing, log, state, list } = fake({
    current: running,
    queue: [running],
  });
  const join = routing.sortWords("no, the other folder");
  assert.equal(join.kind, "AMEND");
  const waiting = task("t2", "no, the other folder", { status: "CREATED" });
  list.queue.push(waiting);
  routing.shown(join, "no, the other folder", null, waiting);
  assert.equal(routing.joinOf(waiting), join);
  routing.separate();
  assert.equal(routing.joinOf(waiting), undefined);
  assert.equal(log.stops, 0);
  assert.match(log.end.at(-1).text, /Kept as a new task/);
  // The answer is remembered for that kind of phrase.
  assert.equal(routing.sortWords("no, the blue one").kind, "NEW");
  // In flight, but something was done: nothing is stopped or repeated.
  routing.clear();
  const now = {
    kind: "CONTINUE",
    cue: "and",
    task: "t2",
    objective: "Move the photos",
  };
  list.current = waiting;
  routing.shown(now, "and make it bold", 1, waiting);
  state.acted = true;
  routing.separate();
  assert.equal(log.stops, 0);
  assert.deepEqual(log.reruns, []);
  assert.match(log.end.at(-1).text, /already acted/);
  // Nothing done yet: asked again, with the task it was (pasted words stay so).
  state.acted = false;
  routing.shown(now, "and make it bold", 1, waiting);
  routing.separate();
  assert.deepEqual(log.reruns, [
    ["new task: and make it bold", "and make it bold", waiting],
  ]);
});

test("the emergency stop clears every join and answer", () => {
  const finished = task("t1", "Bold the title", {
    done: true,
    status: "COMPLETED",
    updated: Date.now(),
  });
  const { routing } = fake({ finished: [finished] });
  assert.equal(routing.sortWords("and make it red").kind, "CONTINUE");
  routing.clear();
  assert.equal(routing.sortWords("and make it red").kind, "NEW");
});
