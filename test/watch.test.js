// The typed watch (app/commands.js watchCommand(), app/watch.js): what starts
// one, when its nine moments are taken, and the one picture made of them.
// A fake clock and synthetic pictures only.
const test = require("node:test");
const assert = require("node:assert/strict");
const { watchCommand } = require("../app/commands");
const { recordCommand } = require("../app/record/session");
const { createSheet, takeMoments } = require("../app/watch");

test("only “watch”, a number of seconds and an optional question is a watch", () => {
  for (const [input, seconds, question] of [
    ["watch 5s what happened?", 5, "what happened?"],
    ["Watch 5s", 5, ""],
    ["  watch  12 s  who won?  ", 12, "who won?"],
    ["watch 1 second", 1, ""],
    ["watch 3 seconds: what changed?", 3, "what changed?"],
    ["watch 15 secs, what is the score", 15, "what is the score"],
    ["watch 5s first line\nsecond line", 5, "first line\nsecond line"],
    // Punctuation after the seconds, or at the end.
    ["watch 5s.", 5, ""],
    ["Watch 5s?", 5, ""],
    ["watch 5s!", 5, ""],
    ["watch 5s...", 5, ""],
    ["watch 5s. What happened?", 5, "What happened?"],
    ["watch 5s(what)", 5, "what)"],
    ["watch 5s “what happened?", 5, "what happened?"],
    ["watch 5s; what changed?", 5, "what changed?"],
    ["watch 5 seconds - who won?", 5, "who won?"],
    ["watch 5s — who won?", 5, "who won?"],
    ["watch 5s，发生了什么？", 5, "发生了什么？"],
    ["watch 5s。", 5, ""],
    ["watch 5s .env changed?", 5, ".env changed?"],
  ])
    assert.deepEqual(watchCommand(input), { seconds, question }, input);
  for (const input of [
    "watch 0s",
    "watch 16s what happened?",
    "watch 90 s",
    "watch 1000s what happened?",
    "watch 5.5s",
    "watch 2,5 s what happened?",
    "watch 1,000s",
    "watch -1s",
    "watch 16s.",
  ])
    assert.deepEqual(watchCommand(input), { range: true }, input);
  for (const input of [
    "watch me",
    "watch how I do this",
    "watch 10 things I hate",
    "watch 10 songs",
    "watch 10 second videos on YouTube",
    "watch the video",
    "watch",
    "watch 5",
    "watch 1980s music",
    "watch 5s.mp4",
    "watch 5s.mp4 again",
    "watch 5s-long clips",
    "please watch 5s",
    "what is watch 5s",
    "",
    null,
  ])
    assert.equal(watchCommand(input), null, String(input));
});

test("a watch and a recording of the person are never the same words", () => {
  for (const input of ["watch how I do this", "watch me", "watch this"])
    assert.equal(watchCommand(input), null);
  for (const input of ["watch 5s", "watch 5s how I do this", "watch 0s"])
    assert.equal(recordCommand(input), null);
});

// A clock that moves only while something waits for it.
function fakeTime(limit = 60_000) {
  const time = { at: 1000 };
  time.now = () => time.at;
  time.wait = async (ms) => {
    time.at += ms;
    assert.ok(time.at < limit, "ran too long");
  };
  return time;
}

test("nine moments, spread evenly from the first picture to the last second", async () => {
  const time = fakeTime();
  const added = [];
  const shown = [];
  const times = await takeMoments({
    seconds: 4,
    // Opening the shared screen takes a while; the rest are quick.
    take: async () => {
      time.at += added.length ? 20 : 900;
      return "picture " + added.length;
    },
    add: (frame, i) => added.push([frame, i]),
    check: () => true,
    tick: (second) => shown.push(second),
    signal: new AbortController().signal,
    now: time.now,
    wait: time.wait,
  });
  assert.deepEqual(
    added,
    Array.from({ length: 9 }, (_, i) => ["picture " + i, i]),
  );
  // Each is the time its picture came back; the first one is zero.
  assert.deepEqual(times, [0, 0.52, 1.02, 1.52, 2.02, 2.52, 3.02, 3.52, 4.02]);
  assert.equal(shown[0], 0);
  assert.deepEqual([...shown].sort(), shown);
  assert.equal(new Set(shown).size, shown.length, "each second is shown once");
});

test("a slow capture makes later moments late, never out of order or doubled", async () => {
  const time = fakeTime();
  let taken = 0;
  const times = await takeMoments({
    seconds: 1,
    take: async () => {
      taken++;
      time.at += 300;
      return "x";
    },
    add() {},
    check: () => true,
    tick() {},
    signal: new AbortController().signal,
    now: time.now,
    wait: time.wait,
  });
  assert.equal(taken, 9);
  // The first is due at once; the others are 300 ms behind the one before.
  assert.deepEqual(
    times,
    [0, 0.425, 0.725, 1.025, 1.325, 1.625, 1.925, 2.225, 2.525],
  );
});

test("ending it stops it at once, even while a picture is on its way", async () => {
  const controller = new AbortController();
  const added = [];
  let asked = 0;
  const running = takeMoments({
    seconds: 1,
    take: () => {
      if (++asked === 1) return Promise.resolve("first");
      setImmediate(() => controller.abort());
      return new Promise(() => {});
    },
    add: (frame) => added.push(frame),
    check: () => true,
    tick() {},
    signal: controller.signal,
  });
  await assert.rejects(running);
  assert.deepEqual(added, ["first"]);
  // One that has already ended takes nothing.
  asked = 0;
  await assert.rejects(
    takeMoments({
      seconds: 1,
      take: () => asked++,
      add() {},
      check: () => true,
      tick() {},
      signal: controller.signal,
    }),
  );
  assert.equal(asked, 0);
});

test("between two pictures it checks at least every 60 ms or so, and a failed check takes no more", async () => {
  const controller = new AbortController();
  let checks = 0;
  let asked = 0;
  await assert.rejects(
    takeMoments({
      seconds: 8,
      take: async () => {
        asked++;
        return "x";
      },
      add() {},
      check: () => {
        if (asked === 1 && ++checks === 6) controller.abort();
      },
      tick() {},
      signal: controller.signal,
    }),
  );
  // Six checks fitted in the second between the first picture and the next.
  assert.equal(checks, 6);
  assert.equal(asked, 1);
});

// A picture of one colour, and what was made of the pixels.
function fakeImages(sizes) {
  const made = [];
  const image = (size, colour) => ({
    isEmpty: () => !size.width,
    getSize: () => size,
    resize: (to) => image(to, colour),
    toBitmap: () => Buffer.alloc(size.width * size.height * 4, colour),
    toJPEG: (quality) => {
      made.push({ size, quality });
      return Buffer.from("sheet");
    },
  });
  return {
    made,
    createFromDataURL: (url) => {
      const n = Number(url.split(",")[1]);
      return image(sizes[n] ?? sizes[0], n + 1);
    },
    createFromBitmap: (pixels, size) => {
      made.push({ pixels });
      return image(size, 0);
    },
  };
}

test("the sheet is one 1920 by 1080 JPEG, 3 by 3 in reading order", () => {
  const images = fakeImages([{ width: 1440, height: 810 }]);
  const sheet = createSheet(images);
  for (let i = 0; i < 9; i++) sheet.add("data:image/jpeg;base64," + i, i);
  assert.equal(
    sheet.picture(),
    "data:image/jpeg;base64," + Buffer.from("sheet").toString("base64"),
  );
  const [{ pixels }, { size, quality }] = images.made;
  assert.deepEqual(size, { width: 1920, height: 1080 });
  assert.equal(quality, 78);
  const at = (x, y) => pixels[(y * 1920 + x) * 4];
  for (let i = 0; i < 9; i++) {
    const left = (i % 3) * 640;
    const top = Math.floor(i / 3) * 360;
    for (const [x, y] of [
      [0, 0],
      [639, 0],
      [0, 359],
      [639, 359],
    ])
      assert.equal(at(left + x, top + y), i + 1, `moment ${i + 1}`);
  }
  // Released: the pixels are gone, and nothing can be added or made again.
  sheet.drop();
  assert.ok(pixels.every((byte) => byte === 0));
  sheet.drop();
  assert.throws(() => sheet.picture());
  assert.throws(() => sheet.add("data:image/jpeg;base64,1", 1));
});

test("a screen of another shape keeps its shape, on black", () => {
  const images = fakeImages([{ width: 1000, height: 1000 }]);
  const sheet = createSheet(images);
  for (let i = 0; i < 9; i++) sheet.add("data:image/jpeg;base64," + i, i);
  sheet.picture();
  const { pixels } = images.made[0];
  const at = (x, y) => [...pixels.subarray((y * 1920 + x) * 4).subarray(0, 4)];
  assert.deepEqual(at(0, 0), [0, 0, 0, 255]);
  assert.deepEqual(at(320, 180), [1, 1, 1, 1]);
  assert.deepEqual(at(639, 180), [0, 0, 0, 255]);
});

test("an empty or wrong picture is never part of a sheet", () => {
  const sheet = createSheet(fakeImages([{ width: 0, height: 0 }]));
  assert.throws(() => sheet.add("data:image/jpeg;base64,0", 0), /screen image/);
  for (const frame of ["", undefined, "https://example.com/a.jpg"])
    assert.throws(() => sheet.add(frame, 0), /screen image/);
});
