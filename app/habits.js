const fs = require("node:fs");
const path = require("node:path");
const { createHmac, randomBytes } = require("node:crypto");
const { writeAtomic } = require("./atomic-file");
const { takeOut } = require("./chat-secrets");

// Habits (Phase 9, PROACT-15, DECISIONS D83): what the person asks at about the
// same time on several days. Main process only, and only while offers are on.
// It offers, runs and sends nothing.
//
// Until the person says yes to one, its words are only in memory; the file has a
// code and a time for each request. The code is made with a random key that is
// in the same file, so nobody can check a guessed sentence against it. The file
// is protected with Windows (safeStorage). Without that there are no habits.

const DAY = 24 * 3600e3;
const MOST = Object.freeze({ codes: 300, kept: 10, words: 50 });
const DAYS = 14;
const TIMES = 3;
const WINDOW = 45;
const code = /^[0-9a-f]{16}$/;

const minuteOf = (time) => {
  const d = new Date(time);
  return d.getHours() * 60 + d.getMinutes();
};
const dayOf = (time, more = 0) => {
  const d = new Date(time);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + more).getTime();
};
const atMinute = (day, minute) => new Date(day).setHours(0, minute, 0, 0);
const isWeekday = (day) => ![0, 6].includes(new Date(day).getDay());
// `days` of a habit: "week", "weekend" or "all".
const daysOf = (days) =>
  days.every(isWeekday) ? "week" : days.some(isWeekday) ? "all" : "weekend";
// From one minute of the day to another, the short way round: -720 to 719.
const apart = (from, to) => ((((to - from + 720) % 1440) + 1440) % 1440) - 720;

// The same request, however it was typed.
const plain = (words) =>
  words
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[\s.!?…,;:]+$/, "")
    .toLowerCase();

// Words that mean something only at that moment, such as “scroll down”, “yes
// please”, “close this window” or “make it louder”, and any single word. As a
// habit they would only be in the way.
const single = /^\S+$/;
const momentary =
  /^(ok|okay|yes|no|thanks|thank|stop|cancel|wait|continue|resume|pause|unpause|mute|unmute|undo|redo|skip|next|previous|go back|scroll|zoom|click|press|select|louder|quieter|what time|minimi[sz]e|maximi[sz]e|close (the )?(window|tab))\b/;
const pointing =
  /\b(this|that|these|those|here)\b(?! (week|weekend|month|morning|afternoon|evening|year)\b)|^(?!(is|will|does|did|was)\b)\S+ it\b|\b(up|down)$/;
const passing = (same) =>
  single.test(same) || momentary.test(same) || pointing.test(same);

// When these requests are the same habit, or null: on three days around the
// time of the last one. `entries` are times, oldest first.
function pattern(entries) {
  const last = minuteOf(entries.at(-1));
  const days = new Map();
  for (const at of entries) {
    const off = apart(last, minuteOf(at));
    // 23:58 and 0:02 are the same evening: the day is that of the habit's time.
    if (Math.abs(off) <= WINDOW) days.set(dayOf(at - off * 60e3), { at, off });
  }
  if (days.size < TIMES) return null;
  const offs = [...days.values()].map(({ off }) => off).sort((a, b) => a - b);
  const middle = last + offs[Math.floor(offs.length / 2)];
  return {
    minute: (Math.round(middle / 5) * 5 + 1440) % 1440,
    days: daysOf([...days.keys()]),
    times: [...days.values()].slice(-TIMES).map(({ at }) => at),
  };
}

// `protect`: { ready(), lock(text) => Buffer, open(buffer) => text }.
function createHabits({ file, protect, io = fs, now = Date.now }) {
  // What the file holds, once it was read: { key, codes, kept }.
  let state = null;
  // The last words for a code, as they were asked. Never written before a yes.
  const said = new Map();

  function read() {
    if (state) return state;
    if (!protect.ready()) return null;
    let bytes;
    try {
      bytes = io.readFileSync(file);
    } catch (error) {
      if (error.code !== "ENOENT") return null;
      return (state = { key: null, codes: [], kept: [] });
    }
    try {
      const { key, codes, kept } = JSON.parse(protect.open(bytes));
      if (Buffer.from(key, "base64").length !== 32) throw Error("key");
      return (state = {
        key,
        codes: codes.filter((e) => code.test(e.about) && Number.isFinite(e.at)),
        kept: kept.filter(
          (e) =>
            code.test(e.about) &&
            typeof e.words === "string" &&
            Number.isInteger(e.minute),
        ),
      });
    } catch {
      // It stays beside the new one, as every file of Aether's does.
      try {
        io.renameSync(file, file + ".corrupt-" + now());
      } catch {
        return null;
      }
      return (state = { key: null, codes: [], kept: [] });
    }
  }
  function write(next) {
    try {
      writeAtomic(file, protect.lock(JSON.stringify(next)), { io });
    } catch {
      return false;
    }
    state = next;
    return true;
  }
  // The file's own copies: one that was damaged, or a write that never ended.
  // Null when the folder can't be read.
  function copies() {
    try {
      return io
        .readdirSync(path.dirname(file))
        .filter((each) => each.startsWith(path.basename(file) + "."));
    } catch (error) {
      return error.code === "ENOENT" ? [] : null;
    }
  }
  function drop(all) {
    const found = copies();
    let done = !!found;
    for (const each of [
      ...(found ?? []),
      ...(all ? [path.basename(file)] : []),
    ])
      try {
        io.rmSync(path.join(path.dirname(file), each), { force: true });
      } catch {
        done = false;
      }
    return done;
  }

  const fresh = (time) => (e) => time - e.at <= DAYS * DAY;
  const keptOne = (about) => read()?.kept.find((e) => e.about === about);
  // A kept habit's next start after `from`, on one of its days.
  const starts = ({ minute, days }, from, ahead) =>
    ahead
      .map((more) => dayOf(from, more))
      .filter((day) => days === "all" || isWeekday(day) === (days === "week"))
      .map((day) => atMinute(day, minute));

  return {
    // One request of the person's own that ended well. `never(about)`: they said
    // Never to it, so nothing of it is kept.
    note(words, { at = now(), heard = false, never = () => false } = {}) {
      if (typeof words !== "string") return;
      const exact = words.trim();
      const same = plain(words);
      if (
        exact.length < 2 ||
        exact.length > 80 ||
        !/\p{L}/u.test(same) ||
        passing(same) ||
        takeOut(exact).found ||
        !read()
      )
        return;
      const key = state.key ?? randomBytes(32).toString("base64");
      const about = createHmac("sha256", Buffer.from(key, "base64"))
        .update(same)
        .digest("hex")
        .slice(0, 16);
      if (never(about)) return;
      said.delete(about);
      said.set(about, { words: exact, heard: heard === true });
      if (said.size > MOST.words) said.delete(said.keys().next().value);
      const next = {
        ...state,
        key,
        codes: [...state.codes, { about, at }]
          .filter(fresh(at))
          .slice(-MOST.codes),
      };
      // Not written: it still counts until Aether ends.
      if (!write(next)) state = next;
    },
    // What was asked often enough and can be asked about: its words are here,
    // and it is about its time. At another one the question means nothing.
    spotted() {
      if (!read() || state.kept.length >= MOST.kept) return [];
      const minute = minuteOf(now());
      return [...said.keys()].flatMap((about) => {
        const times = state.codes
          .filter(fresh(now()))
          .filter((e) => e.about === about);
        const found =
          !keptOne(about) && times.length && pattern(times.map((e) => e.at));
        const past = found && apart(found.minute, minute);
        return found && Math.abs(past) <= WINDOW
          ? [{ about, ...found, until: now() + (WINDOW + 1 - past) * 60e3 }]
          : [];
      });
    },
    // The person's yes to exactly these words.
    keep(about) {
      const found = this.spotted().find((each) => each.about === about);
      if (!found) return false;
      const { minute, days } = found;
      return write({
        ...state,
        kept: [
          ...state.kept,
          { about, ...said.get(about), minute, days, since: now() },
        ],
      });
    },
    // The kept ones whose time it is, and that weren't asked for it already.
    due() {
      const time = now();
      return (read()?.kept ?? []).flatMap((each) => {
        const { about, minute } = each;
        const start = starts(each, time, [-1, 0]).find(
          (from) => from <= time && time < from + WINDOW * 60e3,
        );
        if (start === undefined) return [];
        const from = Math.min(dayOf(start), start - WINDOW * 60e3);
        const asked = state.codes.some(
          (e) => e.about === about && e.at >= from && e.at <= time,
        );
        return asked
          ? []
          : [{ about, minute, since: start, until: start + WINDOW * 60e3 }];
      });
    },
    // When the next one's time comes, or null.
    next() {
      const time = now();
      const all = (read()?.kept ?? []).flatMap((each) =>
        starts(each, time, [0, 1, 2, 3, 4, 5, 6, 7]).filter((at) => at > time),
      );
      return all.length ? Math.min(...all) : null;
    },
    words(about) {
      const found = keptOne(about) ?? said.get(about);
      return found ? { words: found.words, heard: found.heard === true } : null;
    },
    // For the Offers page.
    list: () =>
      (read()?.kept ?? []).map(({ about, words, minute, days }) => ({
        id: about,
        words,
        minute,
        days,
      })),
    // Since when a kept one has been offered.
    since: (about) => keptOne(about)?.since ?? null,
    // Whether the person asked it since then, by Do it or themselves.
    used(about) {
      const since = keptOne(about)?.since;
      return state.codes.some((e) => e.about === about && e.at > since);
    },
    count: () =>
      (read() ? state.codes.length + state.kept.length : 0) +
      (copies()?.length ?? 0),
    // Never, Remove, or nobody ever says yes to it: words and codes go.
    remove(about) {
      if (!read()) return false;
      said.delete(about);
      const others = (e) => e.about !== about;
      return write({
        ...state,
        codes: state.codes.filter(others),
        kept: state.kept.filter(others),
      });
    },
    // Offers are switched off: only the key stays, so that a Never still fits.
    empty() {
      said.clear();
      // Read first: that puts a damaged file aside, and the copy goes as well.
      read();
      const gone = drop(false);
      // A file nobody can read could hold words: then the key goes as well.
      if (!state) return this.clear();
      if (!state.key) return gone;
      return write({ key: state.key, codes: [], kept: [] }) && gone;
    },
    // The person deletes everything.
    clear() {
      said.clear();
      state = null;
      return drop(true);
    },
  };
}

module.exports = { createHabits, WINDOW };
