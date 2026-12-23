const { digest } = require("./suggest");

// What there is to offer besides Aether's own history (Phase 9, PROACT-1,
// PROACT-2, DECISIONS D82): a low battery, a full drive, a planned check that
// didn't end well, Claude's limit that is over, and the day in short. Each says
// only what is true now; app/suggest.js decides whether and when it is shown.
//
// The facts come from Windows and from Aether's own lists. Nothing here reads the
// screen, a file's name, a message or a model's words, starts a program or sets a
// timer. What the person asked before Claude's limit isn't here either: only
// main.js has it.

const MINUTE = 60e3;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const GB = 2 ** 30;
const LOW = 20;
// With Energy saver already on there is nothing to press, only to plug in.
const LOW_SAVING = 10;
const CHARGED = 40;
const FULL = 10 * GB;
const ROOM = 15 * GB;
// This much less than at the last warning is worth another one.
const LESS = 2 * GB;
const DISK_EVERY = 6 * HOUR;
// On battery since before Aether started: a warning this recent was for the same
// time on battery.
const DISCHARGE = 12 * HOUR;
// The short brief of the day: from here at the earliest, and until 14:00.
const EARLIEST = 5 * 60;
const LATEST = 14 * 60;

const minuteOf = (time) => {
  const d = new Date(time);
  return d.getHours() * 60 + d.getMinutes();
};
const clock = (minute) =>
  Math.floor(minute / 60) + ":" + String(minute % 60).padStart(2, "0");
const dayOf = (time) => new Date(time).setHours(0, 0, 0, 0);
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const within = (text) => text[0].toLowerCase() + text.slice(1);

// `power()`: { onBattery, percent, saving } or null. `disk()`: { free, total } of the
// Windows drive in bytes. `checks()`: the scheduler's rows; `name(procedure)`
// their names. `paused()`: until when each paused task can be carried on.
// `quiet()`: the quiet hours. `claude()`: whether the chat can be used.
function createSources({
  now = Date.now,
  power = () => null,
  disk = () => null,
  drive = "C:",
  checks = () => [],
  name = (procedure) => procedure,
  paused = () => [],
  quiet = () => [0, 0],
  claude = () => false,
  tr = (text, values = {}) =>
    text.replace(/\{(\w+)\}/g, (gap, key) => values[key] ?? gap),
}) {
  // When this time on battery began: the last time the charger was in, or there
  // was enough in it.
  let since = null;
  let space = null;
  let low = false;
  // How much was free when the drive last got this full, and since when. The
  // first time in a run of Aether nobody knows since when.
  let least = null;
  let limit = null;

  const tryTo = (fn) => {
    try {
      return fn();
    } catch {
      return null;
    }
  };
  function battery() {
    const read = tryTo(power);
    if (!read) return null;
    // Never later than now: the clock can be put back.
    since = Math.min(since ?? now() - DISCHARGE, now());
    if (read.onBattery !== true || read.percent >= CHARGED) since = now();
    return read;
  }
  function drives(fresh) {
    if (fresh || !space || Math.abs(now() - space.at) >= DISK_EVERY) {
      const read = tryTo(disk);
      space = {
        at: now(),
        ...(read?.total > 0 && read.free >= 0 ? read : null),
      };
      low = space.free < FULL || (low && space.free < ROOM);
      if (!low) least = null;
      else if (!least) least = { free: space.free };
      else if (space.free <= least.free - LESS)
        least = { free: space.free, since: now() };
    }
    return space.total ? space : null;
  }
  const dated = (time) =>
    new Date(time).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
    });
  // “at 18:00”, “yesterday at 18:00”, “on 19 December at 18:00”.
  function when(time) {
    const values = { time: clock(minuteOf(time)) };
    const today = dayOf(now());
    if (time >= today) return tr("at {time}", values);
    if (time >= dayOf(today - HOUR)) return tr("yesterday at {time}", values);
    return tr("on {day} at {time}", { ...values, day: dated(time) });
  }
  const recent = (time) => time <= now() && now() - time < DAY;
  // A check for once is off after its time. Any other that is off was paused.
  // Resumed, its due time is that moment (app/scheduler.js), later than its last
  // run: the person has dealt with it.
  const troubled = () =>
    (tryTo(checks) ?? []).filter(
      (row) =>
        ["missed", "failed", "waiting"].includes(row.lastOutcome) &&
        (row.enabled || row.repeat === "once") &&
        !row.running &&
        row.reason !== "gone" &&
        !(row.lastDueAt > row.lastRunAt) &&
        recent(row.lastRunAt),
    );
  function missed(row) {
    const due = row.lastDueAt != null && when(row.lastDueAt);
    const body = {
      missed: due && tr("It should have run {when} and didn’t.", { when: due }),
      failed: tr("It ran {when} and failed.", { when: when(row.lastRunAt) }),
      waiting: due && tr("It was due {when} and waits for you.", { when: due }),
    }[row.lastOutcome];
    return {
      kind: "missed",
      about: digest("missed", row.id),
      ref: row.id,
      since: row.lastRunAt,
      values: {
        name: within(name(row.procedure)),
        body: body || tr("It waits for you."),
        why:
          row.lastOutcome === "missed"
            ? tr("Why: the laptop or Aether was off then.")
            : tr("Why: you planned this check."),
      },
    };
  }
  function brief() {
    const minute = minuteOf(now());
    const [from, to] = quiet();
    const first = from === to ? EARLIEST : Math.max(EARLIEST, to);
    if (minute < first || minute >= LATEST) return null;
    const tomorrow = dayOf(dayOf(now()) + DAY + 2 * HOUR);
    const until = (tryTo(paused) ?? []).find((time) => time > now());
    const late = until && { time: clock(minuteOf(until)), day: dated(until) };
    const failed = troubled().find((row) => row.lastOutcome !== "waiting");
    const planned = (tryTo(checks) ?? [])
      .filter((row) => row.next > now() && row.next < tomorrow)
      // Two of them have a row, and what is only for today comes first.
      .sort(
        (a, b) =>
          (b.repeat === "once") - (a.repeat === "once") || a.next - b.next,
      );
    // A check that runs every day and went well is no news. It only comes along.
    if (!until && !failed && planned[0]?.repeat !== "once") return null;
    const rows = [
      until && [
        tr("1 paused task"),
        tr(
          until < tomorrow
            ? "Can be carried on until {time}"
            : "Can be carried on until {day} at {time}",
          late,
        ),
      ],
      ...planned.slice(0, 2).map((row) => [
        tr("{name} at {time}", {
          name: name(row.procedure),
          time: clock(minuteOf(row.next)),
        }),
        tr("Planned by you"),
      ]),
      failed && [
        tr(
          failed.lastOutcome === "failed"
            ? "The {name} failed"
            : "The {name} didn’t run",
          { name: within(name(failed.procedure)) },
        ),
        capital(
          when(
            failed.lastOutcome === "failed"
              ? failed.lastRunAt
              : (failed.lastDueAt ?? failed.lastRunAt),
          ),
        ),
      ],
    ].filter(Boolean);
    const plan = [
      tr("Help me plan today. Aether has this for today:"),
      ...rows.map(
        ([title, detail]) =>
          "- " +
          title +
          (detail && detail !== tr("Planned by you") ? ". " + detail : ""),
      ),
    ].join("\n");
    const charge = battery();
    const { free } = drives() ?? {};
    const facts = [
      charge?.percent != null &&
        tr("Battery {percent}%", { percent: charge.percent }),
      free != null &&
        tr("{free} GB free on {drive}", {
          free: Math.floor(free / GB),
          drive,
        }),
    ].filter(Boolean);
    if (facts.length) rows.push([facts.join(", "), ""]);
    return {
      kind: "brief",
      about: digest("brief", ""),
      values: {
        title: tr(
          minute < 12 * 60 ? "Good morning. Today in short" : "Today in short",
        ),
        rows,
        plan,
        claude: tryTo(claude) === true,
      },
    };
  }

  return {
    // `fresh`: the person clicked, so the drive itself is asked.
    list(fresh = false) {
      const out = [];
      const charge = battery();
      if (
        charge?.onBattery === true &&
        charge.percent != null &&
        charge.percent <= (charge.saving ? LOW_SAVING : LOW)
      )
        out.push({
          kind: "battery",
          about: digest("battery", ""),
          since,
          values: {
            percent: charge.percent,
            ...(charge.saving && { saving: true }),
          },
        });
      const room = drives(fresh);
      if (low && room)
        out.push({
          kind: "disk",
          about: digest("disk", ""),
          since: least.since,
          values: {
            drive,
            free: Math.floor(room.free / GB),
            total: Math.floor(room.total / GB),
          },
        });
      out.push(...troubled().map(missed));
      if (limit && now() >= limit.until && tryTo(limit.still) === true)
        out.push({
          kind: "back",
          about: digest("back", ""),
          values: { when: when(limit.at) },
        });
      const today = brief();
      if (today) out.push(today);
      return out;
    },
    // Claude's plan has reached its limit. `until`: when it is over, as an ISO
    // time; words for it can't set a timer. `still()`: nothing newer was asked.
    limited({ until, still }) {
      const time = /^\d{4}-\d\d-\d\dT/.test(until) ? Date.parse(until) : NaN;
      limit = Number.isFinite(time)
        ? { at: now(), until: time + MINUTE, still }
        : null;
    },
    forget: () => (limit = null),
    // The one time that is known beforehand, or null.
    next: () => (limit && limit.until > now() ? limit.until : null),
  };
}

module.exports = { createSources, clock };
