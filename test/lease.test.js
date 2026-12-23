// The input lease (Phase 7B, LEASE-1 to LEASE-7): one holder of the mouse and
// keyboard at a time, nothing sent without the live token, and every key and
// button Aether holds let go whenever a lease ends, for any reason.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createLease, inputMethods } = require("../app/lease");

// A desktop driver that counts every input call and every key it holds down.
function fakeDriver() {
  const log = [];
  const down = new Set();
  const driver = { log, down, released: 0, unpinned: 0 };
  for (const name of inputMethods)
    driver[name] = (...args) => {
      log.push([name, ...args]);
      if (name === "key") args[1] ? down.add(args[0]) : down.delete(args[0]);
    };
  driver.typing = () => false;
  driver.active = () => "window";
  driver.releaseHeld = () => {
    driver.released++;
    log.push(["releaseHeld"]);
  };
  driver.unpin = () => {
    driver.unpinned++;
    log.push(["unpin"]);
  };
  return driver;
}

// A clock that moves only when the lease waits.
function clock() {
  let at = 0;
  return {
    now: () => at,
    delay: async (ms) => {
      at += ms;
      await null;
    },
  };
}

test("every input method of the plain driver throws and sends nothing", () => {
  const driver = fakeDriver();
  const lease = createLease({ driver });
  assert.deepEqual([...inputMethods].sort(), [
    "bringForward",
    "click",
    "focus",
    "key",
    "move",
    "paste",
    "pin",
    "press",
    "scroll",
    "showWindow",
    "type",
  ]);
  for (const name of inputMethods)
    assert.throws(() => lease.view[name]({ x: 1, y: 1 }), { code: "no-lease" });
  assert.deepEqual(driver.log, []);
  // Reading goes through.
  assert.equal(lease.view.active(), "window");
  assert.equal(lease.view.typing(), false);
});

test("a granted lease sends input, and nothing once it has ended", async () => {
  const driver = fakeDriver();
  const lease = createLease({ driver });
  const input = await lease.acquire({ purpose: "task" });
  assert.equal(input.live(), true);
  input.click({ x: 1, y: 2 }, "left", 1);
  input.press("ctrl+s");
  assert.deepEqual(driver.log, [
    ["click", { x: 1, y: 2 }, "left", 1],
    ["press", "ctrl+s"],
  ]);
  input.release("finished");
  assert.equal(input.live(), false);
  driver.log.length = 0;
  for (const name of inputMethods)
    assert.throws(() => input[name]("x"), { code: "ended" });
  assert.throws(() => input.assert(), { code: "ended" });
  // Only the release of held keys was sent at the end.
  assert.deepEqual(driver.log, []);
});

test("two holders never overlap, and a second requester can't take it", async () => {
  const driver = fakeDriver();
  const lease = createLease({ driver });
  const first = await lease.acquire({ purpose: "first" });
  await assert.rejects(lease.acquire({ purpose: "second" }), { code: "held" });
  assert.throws(() => lease.tryAcquire({ purpose: "second" }), {
    code: "held",
  });
  // The first is untouched by the attempts.
  assert.equal(first.live(), true);
  first.move({ x: 0, y: 0 });
  first.release("finished");
  const second = await lease.acquire({ purpose: "second" });
  assert.equal(second.live(), true);
  assert.equal(first.live(), false);
  // An old token never comes back to life.
  assert.throws(() => first.move({ x: 0, y: 0 }), { code: "ended" });
  // Ending an old token doesn't end the new holder.
  first.release("again");
  assert.equal(second.live(), true);
});

test("a second requester can't take it while the first is still waiting", async () => {
  const driver = fakeDriver();
  const time = clock();
  let typing = true;
  const lease = createLease({
    driver,
    activity: () => (typing ? "typing" : null),
    ...time,
  });
  const waiting = lease.acquire({ purpose: "first", wait: true });
  await null;
  assert.equal(lease.state().waiting, true);
  await assert.rejects(lease.acquire({ purpose: "second" }), { code: "held" });
  typing = false;
  const first = await waiting;
  assert.equal(first.live(), true);
});

test("a background task never gets a token: it waits for you", async () => {
  const driver = fakeDriver();
  const lease = createLease({ driver });
  await assert.rejects(
    lease.acquire({ purpose: "background", lane: "background" }),
    { code: "waiting", message: /^Waiting for you/ },
  );
  assert.throws(
    () => lease.tryAcquire({ purpose: "background", lane: "background" }),
    { code: "waiting" },
  );
  // Any lane but the input lane is the background.
  await assert.rejects(lease.acquire({ lane: "other" }), { code: "waiting" });
  assert.equal(lease.state().held, false);
  assert.deepEqual(driver.log, []);
});

for (const [why, end] of [
  ["finish", (lease, input) => input.release("finished")],
  ["a throw", (lease, input) => input.release("error")],
  ["Stop", (lease) => lease.revoke("stop")],
  ["the emergency stop", (lease) => lease.revoke("emergency")],
  ["a takeover", (lease, input) => input.release("takeover")],
  ["an epoch change", (lease) => lease.revoke("epoch")],
  ["quit", (lease) => lease.revoke("quit")],
  ["a crash", (lease) => lease.revoke("crash")],
])
  test(`held keys and buttons are let go on ${why}`, async () => {
    const driver = fakeDriver();
    const lease = createLease({ driver });
    const input = await lease.acquire({ purpose: "task" });
    // Shift and A are down when the lease ends.
    input.key(16, true, 0);
    input.key(65, true, 0);
    input.pin({ x: 1, y: 1 });
    driver.log.length = 0;
    end(lease, input);
    assert.equal(lease.state().held, false);
    assert.equal(input.live(), false);
    // Released in the opposite order, then the driver's own held keys and
    // buttons, then the pointer pin.
    assert.deepEqual(driver.log, [
      ["key", 65, false, 0],
      ["key", 16, false, 0],
      ["releaseHeld"],
      ["unpin"],
    ]);
    assert.equal(driver.down.size, 0);
    // Ending again sends nothing more.
    driver.log.length = 0;
    input.release("again");
    assert.deepEqual(driver.log, []);
  });

test("the release goes on when one part of it fails", async () => {
  const driver = fakeDriver();
  const lease = createLease({ driver });
  const input = await lease.acquire({ purpose: "task" });
  input.key(16, true, 0);
  driver.key = () => {
    throw Error("Windows blocked input to this window.");
  };
  driver.log.length = 0;
  assert.doesNotThrow(() => lease.revoke("emergency"));
  assert.deepEqual(driver.log, [["releaseHeld"], ["unpin"]]);
});

test("the emergency stop lets go even with no holder, and ends a waiter", async () => {
  const driver = fakeDriver();
  const time = clock();
  const lease = createLease({ driver, activity: () => "typing", ...time });
  const waiting = lease.acquire({ purpose: "task", wait: true });
  await null;
  lease.revoke("emergency");
  await assert.rejects(waiting, { code: "stopped" });
  assert.equal(lease.state().held, false);
  assert.equal(lease.state().waiting, false);
  assert.equal(driver.released, 1);
  assert.equal(driver.unpinned, 1);
  // Nothing else was sent.
  assert.deepEqual(
    driver.log.filter(([name]) => !["releaseHeld", "unpin"].includes(name)),
    [],
  );
});

test("typing, a held button, a moving pointer or a full-screen app delays the grant", async () => {
  for (const reason of ["typing", "pressing", "moving", "fullScreen"]) {
    const driver = fakeDriver();
    const time = clock();
    let busy = 3;
    const said = [];
    const lease = createLease({
      driver,
      activity: () => (busy-- > 0 ? reason : null),
      quiet: 300,
      poll: 50,
      ...time,
    });
    const input = await lease.acquire({
      purpose: "task",
      wait: true,
      onWait: (why) => said.push(why),
    });
    assert.equal(input.live(), true);
    assert.deepEqual(said, [reason], reason);
    // Three busy looks, then quiet for the whole quiet time.
    assert.ok(time.now() >= 3 * 50 + 300 - 50, reason + " " + time.now());
  }
});

test("a quiet desktop is granted only after a whole quiet time, without a wait message", async () => {
  const driver = fakeDriver();
  const time = clock();
  const said = [];
  let looks = 0;
  const lease = createLease({
    driver,
    activity: () => (looks++, null),
    quiet: 400,
    poll: 50,
    ...time,
  });
  const input = await lease.acquire({
    purpose: "task",
    wait: true,
    onWait: (why) => said.push(why),
  });
  assert.equal(input.live(), true);
  // One quiet look is not a quiet time: it watched the whole 400 ms.
  assert.ok(time.now() >= 400, String(time.now()));
  assert.ok(looks > 1, String(looks));
  assert.deepEqual(said, []);
});

test("typing with gaps between keys is never granted between two keys", async () => {
  const driver = fakeDriver();
  const time = clock();
  const said = [];
  let look = 0;
  // A sentence: no key down every other look, for a second.
  const lease = createLease({
    driver,
    activity: () => (look++ < 20 ? (look % 2 ? null : "typing") : null),
    quiet: 400,
    poll: 50,
    ...time,
  });
  await lease.acquire({
    purpose: "task",
    wait: true,
    onWait: (why) => said.push(why),
  });
  // Granted only once the typing stopped and a whole quiet time passed.
  assert.ok(look > 20, String(look));
  assert.ok(time.now() >= 19 * 50 + 400, String(time.now()));
  assert.deepEqual(said, ["typing"]);
});

test("a pointer that moves from the second look on is waited for", async () => {
  const driver = fakeDriver();
  const time = clock();
  let look = 0;
  // The first look can't tell movement; the next ones can.
  const lease = createLease({
    driver,
    activity: () => (look++ === 0 ? null : look < 10 ? "moving" : null),
    quiet: 400,
    poll: 50,
    ...time,
  });
  const said = [];
  await lease.acquire({
    purpose: "task",
    wait: true,
    onWait: (why) => said.push(why),
  });
  assert.ok(look > 10, String(look));
  assert.ok(time.now() >= 9 * 50 + 400, String(time.now()));
  assert.deepEqual(said, ["moving"]);
});

test("activity starting again restarts the quiet time", async () => {
  const driver = fakeDriver();
  const time = clock();
  const pattern = ["typing", null, null, "typing", null, null, null, null];
  let look = 0;
  const lease = createLease({
    driver,
    activity: () => (look < pattern.length ? pattern[look++] : null),
    quiet: 150,
    poll: 50,
    ...time,
  });
  await lease.acquire({ purpose: "task", wait: true });
  // Not granted between the two bursts.
  assert.ok(look >= 7, String(look));
});

test("without wait, the person's activity doesn't hold the grant up", async () => {
  const driver = fakeDriver();
  const lease = createLease({ driver, activity: () => "typing" });
  const input = await lease.acquire({ purpose: "task" });
  assert.equal(input.live(), true);
});

test("Stop during the wait ends it and grants nothing", async () => {
  const driver = fakeDriver();
  const time = clock();
  const controller = new AbortController();
  const lease = createLease({ driver, activity: () => "typing", ...time });
  const waiting = lease.acquire({
    purpose: "task",
    wait: true,
    signal: controller.signal,
  });
  await null;
  controller.abort();
  await assert.rejects(waiting, { code: "stopped" });
  assert.equal(lease.state().held, false);
  assert.equal(lease.state().waiting, false);
  // Someone else may ask now.
  assert.equal((await lease.acquire({ purpose: "next" })).live(), true);
  assert.deepEqual(driver.log, []);
});

test("an aborted signal is refused before any wait", async () => {
  const driver = fakeDriver();
  const lease = createLease({ driver });
  await assert.rejects(
    lease.acquire({ purpose: "task", signal: AbortSignal.abort() }),
    { code: "stopped" },
  );
  assert.equal(lease.state().held, false);
});

test("a wait that never gets quiet gives up and grants nothing", async () => {
  const driver = fakeDriver();
  const time = clock();
  const lease = createLease({
    driver,
    activity: () => "fullScreen",
    patience: 1000,
    ...time,
  });
  await assert.rejects(lease.acquire({ purpose: "task", wait: true }), {
    code: "busy",
    message: /^Paused · /,
  });
  assert.equal(lease.state().held, false);
  assert.equal(lease.state().waiting, false);
});

test("a check of the person's activity that throws stops the wait", async () => {
  const driver = fakeDriver();
  const lease = createLease({
    driver,
    activity: () => {
      throw Error("Shell unavailable");
    },
    ...clock(),
  });
  await assert.rejects(lease.acquire({ purpose: "task", wait: true }), {
    code: "busy",
  });
  assert.equal(lease.state().held, false);
});

test("run() and assert() refuse work after the lease ended", async () => {
  const driver = fakeDriver();
  const lease = createLease({ driver });
  const input = await lease.acquire({ purpose: "task" });
  assert.equal(
    input.run(() => 7),
    7,
  );
  lease.revoke("stop");
  let ran = false;
  assert.throws(() => input.run(() => (ran = true)), { code: "ended" });
  assert.equal(ran, false);
});

test("the lease lives in memory only and never survives a restart", async () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../app/lease.js"),
    "utf8",
  );
  // Pure: it loads nothing that could store or send a token.
  const requires = [...source.matchAll(/require\(\s*["']([^"']+)["']\s*\)/g)]
    .map((match) => match[1])
    .filter((name) => name !== "node:timers/promises");
  assert.deepEqual(requires, []);
  const driver = fakeDriver();
  const before = createLease({ driver });
  const held = await before.acquire({ purpose: "task" });
  // A new start is a new lease: nobody holds it, and the old token is
  // nothing to it.
  const after = createLease({ driver });
  assert.equal(after.state().held, false);
  assert.throws(() => after.view.click({ x: 0, y: 0 }), { code: "no-lease" });
  assert.equal(held.live(), true);
  assert.equal(JSON.stringify(held.token ?? null), "null");
});

// ClipCursor(NULL) frees whichever clip is set, a game's included, so a lease
// end frees the pointer only when the lease pinned it.
for (const why of ["stop", "epoch", "quit", "crash"])
  test(`a lease end with nothing pinned sends no unpin (${why})`, async () => {
    const driver = fakeDriver();
    const lease = createLease({ driver });
    const input = lease.tryAcquire({ purpose: "task" });
    input.move({ x: 1, y: 1 });
    lease.revoke(why);
    lease.revoke(why);
    assert.equal(driver.unpinned, 0);
    const next = lease.tryAcquire({ purpose: "next" });
    next.release("finished");
    assert.equal(driver.unpinned, 0);
  });

test("a pin is unpinned once: by its holder, or at the lease end", async () => {
  const driver = fakeDriver();
  const lease = createLease({ driver });
  const input = lease.tryAcquire({ purpose: "task" });
  input.pin({ x: 1, y: 1 });
  input.unpin();
  assert.equal(driver.unpinned, 1);
  input.release("finished");
  assert.equal(driver.unpinned, 1);
});

test("the emergency stop frees the pointer whether or not anything was pinned", () => {
  const driver = fakeDriver();
  const lease = createLease({ driver });
  lease.revoke("emergency");
  assert.equal(driver.unpinned, 1);
});

test("an ended holder's unpin can't reach the driver or free the next holder's pin", async () => {
  const driver = fakeDriver();
  const lease = createLease({ driver });
  const old = lease.tryAcquire({ purpose: "old" });
  old.pin({ x: 1, y: 1 });
  lease.revoke("stop");
  assert.equal(driver.unpinned, 1);
  const next = lease.tryAcquire({ purpose: "next" });
  next.pin({ x: 2, y: 2 });
  old.unpin();
  assert.equal(driver.unpinned, 1);
  assert.throws(() => lease.view.pin({ x: 3, y: 3 }), { code: "no-lease" });
  lease.view.unpin?.();
  assert.equal(driver.unpinned, 1);
  next.release("finished");
  assert.equal(driver.unpinned, 2);
});
