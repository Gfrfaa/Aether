// Habits (Phase 9, PROACT-15): what is noted, when the same words count as a
// habit, and what is kept after a yes. A fake clock, a temporary folder and a
// stand-in for Windows' protection. Nothing real runs.
process.env.TZ = "America/New_York";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createHabits } = require("../app/habits");

const at = (...parts) => new Date(2026, 11, ...parts).getTime();
const DAY = 24 * 3600e3;
const usual = "Open Spotify and play my focus mix";

function setup(t, { ready = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aether-habits-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "offers.dat");
  const s = { dir, file, now: at(21, 9, 0), ready };
  // Not a cipher: enough to see that no word lies in the file as it is.
  const protect = {
    ready: () => s.ready,
    lock: (text) => Buffer.from(text).map((byte) => byte ^ 90),
    open: (bytes) => {
      const text = Buffer.from(bytes.map((byte) => byte ^ 90)).toString();
      if (!text.startsWith("{")) throw Error("Not ours");
      return text;
    },
  };
  s.make = (io) => createHabits({ file, protect, io, now: () => s.now });
  s.habits = s.make();
  s.ask = (when, words = usual, more) => {
    s.now = when;
    return s.habits.note(words, { at: when, ...more });
  };
  s.read = () => JSON.parse(protect.open(fs.readFileSync(file)));
  return s;
}

test("the same words on three of 14 days around the same time are spotted, never two", (t) => {
  const s = setup(t);
  s.ask(at(14, 8, 55));
  s.ask(at(14, 9, 20));
  s.ask(at(15, 9, 10), "  open spotify AND play  my focus mix. ");
  assert.deepEqual(s.habits.spotted(), []);
  s.ask(at(17, 9, 2));
  const [{ about, minute, times }, ...more] = s.habits.spotted();
  assert.deepEqual(more, []);
  assert.match(about, /^[0-9a-f]{16}$/);
  // The last time of each day counts, and the middle one of those.
  assert.equal(minute, 9 * 60 + 10);
  assert.deepEqual(times, [at(14, 9, 20), at(15, 9, 10), at(17, 9, 2)]);
  // The words are what was asked last, as it was asked.
  assert.deepEqual(s.habits.words(about), { words: usual, heard: false });
  // Too long ago, or other words.
  const old = setup(t);
  old.ask(at(1, 9, 0));
  old.ask(at(14, 9, 0));
  old.ask(at(16, 9, 0));
  assert.deepEqual(old.habits.spotted(), []);
  // Only near its own time: never at eight in the morning for an evening.
  s.now = at(17, 9, 55);
  assert.equal(s.habits.spotted().length, 1);
  s.now = at(17, 9, 56);
  assert.deepEqual(s.habits.spotted(), []);
  s.now = at(18, 8, 0);
  assert.deepEqual(s.habits.spotted(), []);
  // Nor when nothing was asked since: the days run out by themselves.
  s.now = at(28, 9, 0);
  assert.equal(s.habits.spotted().length, 1);
  s.now = at(29, 9, 30);
  assert.deepEqual(s.habits.spotted(), []);
});

test("44 minutes apart is the same time, 46 is not, and midnight is no border", (t) => {
  for (const [minutes, count] of [
    [44, 1],
    [46, 0],
  ]) {
    const s = setup(t);
    s.ask(at(14, 9, 0));
    s.ask(at(15, 9, minutes));
    s.ask(at(16, 9, 0));
    // The third day is measured from the last one.
    assert.equal(s.habits.spotted().length, count, String(minutes));
  }
  const s = setup(t);
  s.ask(at(14, 23, 50));
  s.ask(at(16, 0, 10));
  assert.deepEqual(s.habits.spotted(), []);
  // The same evening, on both sides of midnight, is one day.
  s.ask(at(16, 23, 58));
  s.ask(at(17, 0, 2));
  const [{ about, minute }] = s.habits.spotted();
  assert.equal(minute, 0);
  assert.equal(s.habits.keep(about), true);
  // Its evening: from midnight on, for 45 minutes, asked or not.
  s.now = at(18, 0, 20);
  assert.equal(s.habits.due().length, 1);
  s.now = at(18, 0, 46);
  assert.deepEqual(s.habits.due(), []);
});

test("what isn't noted: too short, too long, no letter, a key in the words, no protection", (t) => {
  const s = setup(t);
  for (const words of [
    "a",
    "x".repeat(81),
    "12",
    "use sk-abcdefghijklmnop1234 now",
    "",
    null,
  ])
    for (const day of [14, 15, 16]) s.ask(at(day, 9, 0), words);
  assert.deepEqual(s.habits.spotted(), []);
  assert.equal(fs.existsSync(s.file), false);
  for (const day of [14, 15, 16]) s.ask(at(day, 9, 0), "x " + "y".repeat(78));
  assert.equal(s.habits.spotted().length, 1);
  const bare = setup(t, { ready: false });
  for (const day of [14, 15, 16]) bare.ask(at(day, 9, 0));
  assert.deepEqual(bare.habits.spotted(), []);
  assert.equal(fs.existsSync(bare.file), false);
});

test("words that mean nothing at another moment are never noted", (t) => {
  const s = setup(t);
  for (const words of [
    "scroll down",
    "volume up",
    "turn the brightness down",
    "Mute",
    "pause the music",
    "next song",
    "OK",
    "yes please",
    "undo that",
    "close this window",
    "close the tab",
    "make it louder",
    "press enter",
    "what time is it?",
    "Spotify",
  ])
    for (const day of [14, 15, 16]) s.ask(at(day, 9, 0), words);
  assert.equal(fs.existsSync(s.file), false);
  for (const words of [
    "Open Spotify",
    "set volume to 30",
    "Will it rain today?",
    "Show my plans for this week",
    "play my focus mix again",
    "back up my project",
  ]) {
    for (const day of [14, 15, 16]) s.ask(at(day, 9, 0), words);
    assert.equal(s.habits.spotted().length, 1, words);
    s.habits.remove(s.habits.spotted()[0].about);
  }
});

test("before a yes the file holds only codes and times, made with its own random key", (t) => {
  const s = setup(t);
  for (const day of [14, 15, 16]) s.ask(at(day, 9, 0));
  const { key, codes, kept } = s.read();
  assert.equal(Buffer.from(key, "base64").length, 32);
  assert.deepEqual(kept, []);
  assert.deepEqual(Object.keys(codes[0]).sort(), ["about", "at"]);
  assert.doesNotMatch(JSON.stringify(s.read()), /spotify/i);
  assert.doesNotMatch(fs.readFileSync(s.file, "latin1"), /about|codes/);
  // The same words give another code elsewhere.
  const other = setup(t);
  other.ask(at(14, 9, 0));
  assert.notEqual(other.read().codes[0].about, codes[0].about);
  // The words were only in memory: after a restart nothing is spotted until
  // the person asks again.
  s.habits = s.make();
  assert.deepEqual(s.habits.spotted(), []);
  s.ask(at(17, 9, 0));
  assert.equal(s.habits.spotted().length, 1);
  // At most 300 of them, and none older than 14 days.
  for (let i = 0; i < 310; i++) s.ask(at(18, 9, 0) + i * 1000, "ask " + i);
  assert.equal(s.read().codes.length, 300);
  s.ask(at(18, 9, 0) + 15 * DAY);
  assert.equal(s.read().codes.length, 1);
});

test("after a yes it is due at its time, on its days, and not when it was asked already", (t) => {
  const s = setup(t);
  // Monday to Wednesday, spoken.
  for (const day of [14, 15, 16])
    s.ask(at(day, 9, 0), usual, { heard: day === 16 });
  const [{ about }] = s.habits.spotted();
  assert.equal(s.habits.keep(about), true);
  assert.deepEqual(s.habits.spotted(), []);
  assert.deepEqual(s.habits.list(), [
    { id: about, words: usual, minute: 540, days: "week" },
  ]);
  // Also after a restart, and spoken words stay spoken.
  s.habits = s.make();
  assert.deepEqual(s.habits.words(about), { words: usual, heard: true });
  assert.deepEqual(s.habits.due(), [], "asked today");
  s.now = at(17, 8, 59);
  assert.deepEqual(s.habits.due(), []);
  assert.equal(s.habits.next(), at(17, 9, 0));
  s.now = at(17, 9, 44);
  assert.deepEqual(s.habits.due(), [
    { about, minute: 540, since: at(17, 9, 0), until: at(17, 9, 45) },
  ]);
  s.now = at(17, 9, 45);
  assert.deepEqual(s.habits.due(), []);
  // Friday it is asked early. Saturday and Sunday it rests.
  s.ask(at(18, 7, 30));
  s.now = at(18, 9, 5);
  assert.deepEqual(s.habits.due(), []);
  s.now = at(19, 9, 5);
  assert.deepEqual(s.habits.due(), []);
  assert.equal(s.habits.next(), at(21, 9, 0));
  // Only at weekends.
  const free = setup(t);
  for (const day of [12, 13, 19]) free.ask(at(day, 9, 0));
  assert.equal(free.habits.spotted()[0].days, "weekend");
  free.habits.keep(free.habits.spotted()[0].about);
  assert.equal(free.habits.next(), at(20, 9, 0));
  free.now = at(21, 9, 5);
  assert.deepEqual(free.habits.due(), []);
  assert.equal(free.habits.next(), at(26, 9, 0));
  // Days of both kinds: every day.
  const daily = setup(t);
  for (const day of [18, 19, 20]) daily.ask(at(day, 9, 0));
  daily.habits.keep(daily.habits.spotted()[0].about);
  assert.equal(daily.habits.list()[0].days, "all");
  assert.equal(daily.habits.next(), at(21, 9, 0));
  assert.equal(setup(t).habits.next(), null);
});

test("at most ten are kept", (t) => {
  const s = setup(t);
  for (let i = 0; i < 11; i++) {
    for (const day of [14, 15, 16]) s.ask(at(day, 9, 0), "ask " + i);
    const [found] = s.habits.spotted();
    assert.equal(!!found, i < 10, String(i));
    if (found) assert.equal(s.habits.keep(found.about), true);
  }
  assert.equal(s.habits.list().length, 10);
  assert.equal(s.habits.keep("0123456789abcdef"), false);
});

test("Remove takes the words and the codes, a switch-off all but the key, Delete everything the file", (t) => {
  const s = setup(t);
  for (const day of [14, 15, 16]) s.ask(at(day, 9, 0));
  const [{ about }] = s.habits.spotted();
  s.habits.keep(about);
  const { key } = s.read();
  s.ask(at(16, 9, 30), "something else");
  assert.equal(s.habits.count(), 5);
  assert.equal(s.habits.remove(about), true);
  assert.equal(s.habits.words(about), null);
  assert.equal(s.read().codes.length, 1);
  assert.equal(s.habits.empty(), true);
  assert.deepEqual(s.read(), { key, codes: [], kept: [] });
  assert.equal(s.habits.count(), 0);
  fs.writeFileSync(s.file + ".corrupt-5", "old");
  assert.equal(s.habits.clear(), true);
  assert.deepEqual(fs.readdirSync(s.dir), []);
  // A switch-off with nothing kept makes no file.
  assert.equal(s.habits.empty(), true);
  assert.deepEqual(fs.readdirSync(s.dir), []);
});

test("a file that can't be read is put aside; without Windows' protection it is left alone", (t) => {
  const s = setup(t);
  fs.writeFileSync(s.file, "damaged");
  s.ready = false;
  assert.deepEqual(s.habits.list(), []);
  assert.deepEqual(fs.readdirSync(s.dir), ["offers.dat"]);
  s.ready = true;
  assert.deepEqual(s.habits.list(), []);
  assert.match(fs.readdirSync(s.dir).join(), /^offers\.dat\.corrupt-\d+$/);
  assert.equal(s.habits.count(), 1, "the copy counts: it can be deleted");
  // A switch-off takes the copy too: it can hold words.
  assert.equal(s.habits.empty(), true);
  assert.deepEqual(fs.readdirSync(s.dir), []);
  // Also when the switch-off is what finds the damage.
  fs.writeFileSync(s.file, "damaged");
  s.habits = s.make();
  assert.equal(s.habits.empty(), true);
  assert.deepEqual(fs.readdirSync(s.dir), []);
});

test("what can't be written isn't kept, and what can't be deleted is said", (t) => {
  const s = setup(t);
  for (const day of [14, 15, 16]) s.ask(at(day, 9, 0));
  let fails = true;
  const io = new Proxy(fs, {
    get: (all, name) =>
      name === "renameSync" && fails
        ? () => {
            throw Error("full");
          }
        : all[name],
  });
  s.habits = s.make(io);
  s.ask(at(17, 9, 0));
  const [{ about }] = s.habits.spotted();
  assert.equal(s.habits.keep(about), false);
  assert.deepEqual(s.habits.list(), []);
  fails = false;
  assert.equal(s.habits.keep(about), true);
  fails = true;
  assert.equal(s.habits.remove(about), false);
  assert.equal(s.habits.list().length, 1);
});
