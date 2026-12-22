const test = require("node:test");
const assert = require("node:assert/strict");
const {
  Roles,
  RoleError,
  budgetWords,
  checkRoleReply,
  contentKey,
  needsPlanner,
  roleBudget,
  roleNames,
} = require("../app/roles");
const { Tasks } = require("../app/task");

const shot = "data:image/png;base64,QUJD";

// A fake provider: nothing real is started. Replies by role, in order.
function fake(replies = {}) {
  const calls = [];
  return {
    calls,
    async request(input, options = {}) {
      calls.push({ input: structuredClone(input), role: options.role });
      const role = options.role ?? "doer";
      const next = (replies[role] ?? []).shift();
      return typeof next === "function" ? next(input, options) : next;
    },
  };
}

test("only four roles exist, and the doer is the existing round", () => {
  assert.deepEqual(roleNames, ["planner", "doer", "checker", "reader"]);
});

test("Open Notepad makes no planner request; a request with several parts does", async () => {
  for (const simple of [
    "Open Notepad",
    "open notepad then type hello",
    "메모장 열어",
    "打开记事本",
    "",
    null,
  ])
    assert.equal(needsPlanner(simple), false, String(simple));
  for (const long of [
    "open Settings, then Bluetooth, then turn it off and come back",
    "설정 열고 그 다음 블루투스 그리고 나서 꺼줘",
    "打开设置，然后打开蓝牙，之后关掉它",
    "x".repeat(200),
  ])
    assert.equal(needsPlanner(long), true, long);
  const provider = fake({ planner: [{ outline: ["a"] }] });
  const roles = new Roles({ provider });
  assert.equal(await roles.plan({ objective: "Open Notepad" }), null);
  assert.equal(provider.calls.length, 0);
  assert.deepEqual(roles.sent, {
    planner: 0,
    doer: 0,
    checker: 0,
    reader: 0,
  });
});

test("the planner's outline is words only; steps, tiers, lanes or approvals refuse the reply whole", async () => {
  const outline = [
    "Open Settings",
    '{"steps":[{"action":"click","x":1,"y":2}]}',
  ];
  assert.deepEqual(checkRoleReply("planner", { outline }).outline, outline);
  for (const bad of [
    { outline: ["a"], steps: [{ action: "click", x: 1, y: 2 }] },
    { outline: ["a"], tier: "3" },
    { outline: ["a"], lane: "input" },
    { outline: ["a"], approve: true },
    { outline: ["a"], lease: true },
    { steps: [] },
    { outline: "Open Settings" },
    { outline: [{ action: "click" }] },
    { outline: Array(7).fill("x") },
    null,
    [],
  ])
    assert.throws(
      () => checkRoleReply("planner", bad),
      (error) => error instanceof RoleError && error.code === "reply",
    );
  // JSON inside a string stays a string: nothing reads it as steps.
  const provider = fake({ planner: [{ outline, sawScreen: false }] });
  const roles = new Roles({ provider });
  const got = await roles.plan({
    objective: "open Settings, then Bluetooth, then come back",
  });
  assert.deepEqual(got, outline);
  assert.equal(typeof got[1], "string");
  assert.equal(provider.calls[0].role, "planner");
  // The planner never gets a screenshot.
  assert.equal(provider.calls[0].input.screenshot, undefined);
});

test("a checker says yes, no or unclear; it can never say verified or approve", () => {
  for (const verdict of ["yes", "no", "unclear"])
    assert.deepEqual(checkRoleReply("checker", { verdict, why: " ok " }), {
      verdict,
      why: "ok",
    });
  for (const bad of [
    { verdict: "verified", why: "" },
    { verdict: "approved", why: "" },
    { verdict: "yes", why: "", verified: true },
    { verdict: "yes", why: "", steps: [] },
    { verdict: "yes", why: "", approve: true },
    { verdict: "yes" },
    { verdict: true, why: "" },
  ])
    assert.throws(() => checkRoleReply("checker", bad), RoleError);
  assert.throws(() => checkRoleReply("doer", {}), RoleError);
  assert.throws(() => checkRoleReply("researcher", {}), RoleError);
});

test("a checker that didn't see the screen counts for nothing", async () => {
  const provider = fake({
    checker: [{ verdict: "yes", why: "", sawScreen: false }],
  });
  const roles = new Roles({ provider });
  await assert.rejects(
    roles.check({ objective: "x", history: [], screenshot: shot }),
    (error) => error.code === "blind",
  );
});

test("no role can start a role: one request at a time, one level deep", async () => {
  let roles;
  const provider = fake({
    doer: [
      async () => {
        await assert.rejects(
          roles.ask("planner", { objective: "a, b, c" }),
          (error) => error.code === "nested",
        );
        await assert.rejects(
          roles.ask("doer", { objective: "x" }),
          (error) => error.code === "nested",
        );
        return { answer: "ok", steps: [] };
      },
    ],
  });
  roles = new Roles({ provider });
  assert.deepEqual(await roles.ask("doer", { objective: "x" }), {
    answer: "ok",
    steps: [],
  });
  assert.equal(provider.calls.length, 1);
  assert.equal(roles.active, null);
  await assert.rejects(roles.ask("researcher", {}), RoleError);
});

test("the request budget stops the task with words, before anything is sent", async () => {
  const provider = fake({
    doer: Array.from({ length: 5 }, () => ({ answer: "", steps: [] })),
  });
  const roles = new Roles({
    provider,
    budget: { requests: 2, wallMs: roleBudget.wallMs },
  });
  await roles.ask("doer", { objective: "x" });
  await roles.ask("doer", { objective: "x" });
  await assert.rejects(
    roles.ask("doer", { objective: "x" }),
    (error) =>
      error.code === "budget" && error.message === budgetWords.requests,
  );
  assert.equal(provider.calls.length, 2);
  assert.match(budgetWords.requests, /^Paused · /);
});

test("the wall-time budget stops the task, and ends a request still in flight", async () => {
  let time = 0;
  const provider = fake({
    doer: [
      () => {
        time += 600;
        return { answer: "", steps: [] };
      },
      () => {
        time += 600;
        return { answer: "", steps: [] };
      },
    ],
  });
  const roles = new Roles({
    provider,
    now: () => time,
    budget: { requests: 10, wallMs: 1000 },
  });
  await roles.ask("doer", { objective: "x" });
  // Time between requests (the person reading a review) doesn't count.
  time += 60 * 60 * 1000;
  await roles.ask("doer", { objective: "x" });
  await assert.rejects(
    roles.ask("doer", { objective: "x" }),
    (error) => error.code === "budget" && error.message === budgetWords.time,
  );
  assert.equal(provider.calls.length, 2);
  // A request in flight is aborted when the time is up.
  const slow = {
    request: (input, { signal }) =>
      new Promise((resolve, reject) =>
        signal.addEventListener("abort", () => reject(Error("aborted"))),
      ),
  };
  const timed = new Roles({
    provider: slow,
    budget: { requests: 10, wallMs: 20 },
  });
  await assert.rejects(
    timed.ask("doer", { objective: "x" }),
    (error) => error.code === "budget" && error.message === budgetWords.time,
  );
});

test("planner and checker requests spend the task's rounds; none left stops the task", async () => {
  const tasks = new Tasks();
  const task = tasks.create({ objective: "a, b, c" });
  task.rounds = 1;
  const provider = fake({
    planner: [{ outline: ["one"] }],
    checker: [{ verdict: "yes", why: "", sawScreen: true }],
  });
  const roles = new Roles({ provider, charge: () => task.round() });
  assert.deepEqual(await roles.plan({ objective: "a, b, c" }), ["one"]);
  assert.equal(task.rounds, 0);
  await assert.rejects(
    roles.check({ objective: "x", history: [], screenshot: shot }),
    (error) => error.code === "budget" && error.message === budgetWords.rounds,
  );
  assert.equal(provider.calls.length, 1);
});

test("the same planner or checker content is asked once; the doer is never cached", async () => {
  const provider = fake({
    planner: [{ outline: ["one"] }, { outline: ["two"] }],
    checker: [
      { verdict: "no", why: "a", sawScreen: true },
      { verdict: "yes", why: "b", sawScreen: true },
    ],
    doer: [
      { answer: "1", steps: [] },
      { answer: "2", steps: [] },
    ],
  });
  const cache = new Map();
  const roles = new Roles({ provider, cache });
  const objective = "a, b, c";
  assert.deepEqual(await roles.plan({ objective }), ["one"]);
  assert.deepEqual(await roles.plan({ objective }), ["one"]);
  // A later request for the same task, with the same cache.
  const again = new Roles({ provider, cache });
  assert.deepEqual(await again.plan({ objective }), ["one"]);
  const look = { objective, history: [], screenshot: shot };
  assert.equal((await roles.check(look)).verdict, "no");
  assert.equal((await roles.check(look)).verdict, "no");
  assert.equal(
    (await roles.check({ ...look, screenshot: shot + "Z" })).verdict,
    "yes",
  );
  assert.equal((await roles.ask("doer", { objective })).answer, "1");
  assert.equal((await roles.ask("doer", { objective })).answer, "2");
  assert.deepEqual(
    provider.calls.map((call) => call.role ?? "doer"),
    ["planner", "checker", "checker", "doer", "doer"],
  );
  // The cache keeps hashes, never the words or the picture.
  for (const key of cache.keys()) assert.match(key, /^[0-9a-f]{64}$/);
  assert.notEqual(
    contentKey("planner", { objective }),
    contentKey("checker", { objective }),
  );
});

test("the task sheet hears which role is working, and nothing after it ends", async () => {
  const heard = [];
  const provider = fake({
    planner: [{ outline: ["one"] }],
    doer: [() => Promise.reject(Error("offline"))],
  });
  const roles = new Roles({ provider, onRole: (name) => heard.push(name) });
  await roles.plan({ objective: "a, b, c" });
  await assert.rejects(roles.ask("doer", { objective: "x" }), /offline/);
  assert.deepEqual(heard, ["planner", null, "doer", null]);
  // A listener that throws changes nothing.
  const quiet = new Roles({
    provider: fake({ doer: [{ answer: "ok", steps: [] }] }),
    onRole: () => {
      throw Error("broken");
    },
  });
  assert.equal((await quiet.ask("doer", { objective: "x" })).answer, "ok");
});

test("roles stay inside the queue's one Claude slot (queueClaude)", async () => {
  const tasks = new Tasks({ limits: { claude: () => 1 } });
  const task = tasks.create({ objective: "a, b, c" });
  const free = tasks.claude(task);
  const peaks = [];
  const provider = fake({
    planner: [
      () => {
        peaks.push(tasks.inFlight());
        return { outline: ["one"] };
      },
    ],
    doer: [
      () => {
        peaks.push(tasks.inFlight());
        return { answer: "ok", steps: [] };
      },
    ],
  });
  const roles = new Roles({ provider });
  await roles.plan({ objective: "a, b, c" });
  await roles.ask("doer", { objective: "a, b, c" });
  assert.deepEqual(peaks, [1, 1]);
  // Another request for another task is still refused by the queue.
  const other = tasks.enqueue({ objective: "y" });
  assert.throws(
    () => tasks.claude(other),
    (error) => error.code === "claude-limit",
  );
  free();
});

test("a role has nothing to act with: no tool, approval, lease, tier or lane", () => {
  const roles = new Roles({ provider: fake() });
  for (const name of [
    "act",
    "approve",
    "lease",
    "acquire",
    "tier",
    "lane",
    "run",
    "execute",
    "judge",
  ])
    assert.equal(name in roles, false, name);
  assert.throws(() => new Roles({}), RoleError);
});

test("Stop ends a role request", async () => {
  const controller = new AbortController();
  const provider = {
    request: (input, { signal }) =>
      new Promise((resolve, reject) =>
        signal.addEventListener("abort", () => reject(Error("cancelled"))),
      ),
  };
  const roles = new Roles({ provider });
  const asked = roles.ask(
    "doer",
    { objective: "x" },
    { signal: controller.signal },
  );
  controller.abort();
  await assert.rejects(asked, /cancelled/);
  assert.equal(roles.active, null);
});

test("the task sheet shows which role is working, and no role once the task ends", () => {
  const tasks = new Tasks();
  const task = tasks.create({ objective: "a, b, c" });
  task.to("PLANNING");
  assert.equal(tasks.view().running[0].role, null);
  task.working("planner");
  assert.equal(task.role, "planner");
  assert.equal(tasks.view().running[0].role, "planner");
  task.working(null);
  assert.equal(tasks.view().running[0].role, null);
  assert.throws(() => task.working("researcher"), /role/);
  assert.throws(() => task.working("approver"), /role/);
  task.working("checker");
  task.cancel();
  assert.equal(task.role, null);
  assert.equal(tasks.view().finished[0].role, null);
  // A role can't be set on an ended task.
  task.working("doer");
  assert.equal(task.role, null);
});

test("the roles measurement sends nothing without the owner's flag and prints no reply text", async () => {
  const { bench, consent, tasks } = require("../scripts/roles-bench");
  assert.equal(tasks.length, 5);
  const said = [];
  const silent = fake();
  const off = await bench({
    argv: [],
    log: (line) => said.push(line),
    provider: silent,
  });
  assert.equal(off.ran, false);
  assert.equal(silent.calls.length, 0);
  const secret = "The reply text 42";
  const provider = fake({
    planner: Array.from({ length: 5 }, () => ({ outline: [secret] })),
    doer: Array.from({ length: 10 }, () => ({
      answer: secret,
      steps: [{ action: "open", text: "notepad", effect: "none" }],
    })),
  });
  const lines = [];
  const on = await bench({
    argv: [consent],
    log: (line) => lines.push(line),
    provider,
  });
  assert.equal(on.ran, true);
  assert.equal(on.rows.length, 5);
  // "Open Notepad" never asks the planner, even in the planned run.
  assert.deepEqual(on.rows[0].planned.requests, 1);
  assert.ok(on.rows.slice(1).every((row) => row.planned.requests === 2));
  for (const line of lines) assert.doesNotMatch(line, /reply text/);
});

test("a reader's reply is one answer; any other field refuses it whole", () => {
  assert.deepEqual(checkRoleReply("reader", { answer: " It moved left. " }), {
    answer: "It moved left.",
  });
  const answer = "ok";
  for (const bad of [
    { answer, steps: [] },
    { answer, steps: [{ action: "open", text: "notepad", effect: "none" }] },
    { answer, device: [] },
    { answer, mcp: [] },
    { answer, look: true },
    { answer, approve: true },
    { answer: "" },
    { answer: "  " },
    { answer: ["ok"] },
    { steps: [] },
    {},
    null,
    "ok",
  ])
    assert.throws(
      () => checkRoleReply("reader", bad),
      (error) => error instanceof RoleError && error.code === "reply",
    );
});

test("a reader streams its answer and is never answered from memory", async () => {
  const provider = {
    calls: 0,
    async request(input, { role, onText, onSent, tier }) {
      this.calls++;
      assert.equal(role, "reader");
      assert.equal(tier, "standard");
      onSent();
      onText("It ");
      return { answer: "It moved " + this.calls, sawScreen: true };
    },
  };
  const cache = new Map();
  const roles = new Roles({ provider, cache });
  const heard = [];
  let sent = 0;
  const ask = () =>
    roles.ask(
      "reader",
      { objective: "what moved?", screenshot: shot, times: [0] },
      {
        tier: "standard",
        onText: (text) => heard.push(text),
        onSent: () => sent++,
      },
    );
  assert.deepEqual(await ask(), { answer: "It moved 1" });
  assert.deepEqual(await ask(), { answer: "It moved 2" });
  assert.equal(sent, 2);
  assert.deepEqual(heard, ["It ", "It "]);
  assert.equal(cache.size, 0);
  assert.equal(roles.sent.reader, 2);
});

test("a reader that didn't see the picture, or adds a step, counts for nothing", async () => {
  const provider = fake({
    reader: [
      { answer: "guess", sawScreen: false },
      { answer: "ok", steps: [], sawScreen: true },
    ],
  });
  const roles = new Roles({ provider });
  await assert.rejects(
    roles.ask("reader", { screenshot: shot }),
    (error) => error.code === "blind",
  );
  await assert.rejects(
    roles.ask("reader", { screenshot: shot }),
    (error) => error.code === "reply",
  );
});
