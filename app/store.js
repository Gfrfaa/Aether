const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { writeAtomic, readJson } = require("./atomic-file");

// One local store for what Aether remembers about its own work: task
// history, schedules, saved procedures, the device journal and suggestion
// history. One file under the user data folder, written whole or not at all.
//
// It holds only what a schema names. A record with any other key is
// refused, and so is anything that looks like a password, a token, typed
// text, a screenshot, a window title or a file path. Only main-process code
// requires this module: no window can write to it. It makes no network
// call and starts no program; nothing in it is ever sent anywhere.

const VERSION = 1;
const FILE = "store.json";
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const KEEP_ASIDE = 3;

const tool = { t: "str", max: 64, re: /^[a-z][a-z0-9_.:-]*$/ };
const key = { t: "str", max: 64, re: /^[A-Za-z0-9_.:-]+$/ };
const time = { t: "int", min: 0, max: 8.64e15 };
const count = { t: "int", min: 0, max: 100000 };
const yes = { t: "bool", required: true };
// What an offer can be (test/suggest.test.js holds this and `KINDS` in
// app/suggest.js equal), and the code for what one was about.
const offerKinds = [
  "battery",
  "disk",
  "missed",
  "back",
  "brief",
  "habit",
  "usual",
  "resume",
  "spot",
  "repeat",
];
const offerCode = {
  t: "str",
  max: 16,
  re: /^[0-9a-f]{16}$/,
  required: true,
};
// What a step's outcome was (app/task.js verdicts, and "interrupted").
const outcomes = ["verified", "failed", "unverified", "changed", "interrupted"];
// Kinds of control, as the recording helper names them (app/record/watch.js
// `roles`; test/record-compile.test.js holds the two equal).
const controlRoles = [
  "button",
  "link",
  "tab",
  "checkbox",
  "radio",
  "menuitem",
  "menu",
  "edit",
  "document",
  "combobox",
  "list",
  "listitem",
  "tree",
  "treeitem",
  "window",
  "toolbar",
  "other",
];

// A learned procedure's steps and blanks (Phase 8C, LEARN-17): per step only
// its tool, the control's kind, short name and developer id, the input it
// fills ("input1"), its expected outcome and whether it asks or is a last
// resort. Never typed text, a title, a path or a time.
const learnedPlan = {
  t: "rows",
  max: 40,
  of: {
    tool: { ...tool, required: true },
    role: { t: "enum", values: controlRoles, required: true },
    name: { t: "str", max: 96 },
    auto: { t: "str", max: 64, re: /^[A-Za-z0-9_.-]{1,64}$/ },
    field: { t: "str", max: 6, re: /^input[1-9]$/ },
    expect: { t: "enum", values: ["dialog", "window", "closed"] },
    ask: { t: "bool" },
    last: { t: "bool" },
  },
};
const learnedInputs = {
  t: "rows",
  max: 9,
  of: {
    key: { t: "str", max: 6, re: /^input[1-9]$/, required: true },
    role: {
      t: "enum",
      values: ["edit", "document", "combobox"],
      required: true,
    },
    name: { t: "str", max: 96 },
  },
};

// `cap` is the most records kept. `full` says what happens at the cap: the
// oldest are dropped and counted, or the new record is refused (for what the
// person made on purpose: dropping a schedule would be silent loss).
const collections = {
  tasks: {
    cap: 500,
    full: "drop",
    fields: {
      // "running" is a checkpoint written while the task runs and "queued" a
      // task waiting its turn; at start-up both become "paused"
      // (app/checkpoint.js recover()). "done", "failed" and "stopped" are
      // history. "refused" also
      // keeps aside a checkpoint whose parts don't agree.
      status: {
        t: "enum",
        values: [
          "done",
          "failed",
          "stopped",
          "refused",
          "paused",
          "running",
          "queued",
        ],
        required: true,
      },
      // The queue (Phase 7A): the task's lane, priority 0 to 9, when it may
      // start, the task it came from and when it ended (a history entry's
      // duration is endedAt - startedAt). Never the request's words.
      lane: { t: "enum", values: ["foreground", "background"] },
      priority: { t: "int", min: 0, max: 9 },
      scheduledAt: time,
      parent: key,
      rung: { t: "int", min: 0, max: 7 },
      tools: { t: "list", max: 40, of: tool },
      steps: count,
      startedAt: { ...time, required: true },
      endedAt: time,
      // A checkpoint (P4b, app/checkpoint.js): why it paused, when, which
      // step comes next, the budgets spent, the program in front as a bare
      // file name ("notepad.exe", never a path or a window title) and, per
      // finished step, its tool and outcome codes. Never the request, typed
      // text, positions, a screenshot or a model's words.
      cause: {
        t: "enum",
        values: ["paused", "takeover", "stop", "lease", "restart", "ask"],
      },
      pausedAt: time,
      next: count,
      roundsUsed: count,
      replansUsed: count,
      app: { t: "str", max: 64, re: /^[a-z0-9][a-z0-9_.-]{0,63}$/ },
      done: {
        t: "rows",
        max: 40,
        of: {
          tool: { ...tool, required: true },
          outcome: { t: "enum", values: outcomes, required: true },
          uncertain: yes,
          costly: yes,
          expected: {
            t: "enum",
            values: ["opened", "clicked", "typed", "keys", "scrolled", "none"],
            required: true,
          },
          observed: {
            t: "enum",
            values: [
              "result-seen",
              "result-missing",
              "screen-changed",
              "not-checked",
              "interrupted",
            ],
            required: true,
          },
        },
      },
    },
  },
  // Phase 7D (app/scheduler.js, PRODUCT SCHED-1 to SCHED-9): what runs
  // ("device.battery" or "workflow:<name>"), when, what a missed run does,
  // the hash of what the person approved, the Tier 2 tools they named, and
  // the last result as a code. Never a result's words or numbers.
  schedules: {
    cap: 100,
    full: "refuse",
    fields: {
      procedure: { ...key, required: true },
      repeat: {
        t: "enum",
        values: ["once", "daily", "weekly", "sign-in", "wake", "charger"],
        required: true,
      },
      at: { ...time, required: true },
      enabled: { t: "bool", required: true },
      late: { t: "enum", values: ["once", "skip"] },
      approval: { t: "str", max: 64, re: /^[0-9a-f]{64}$/ },
      allow: { t: "list", max: 10, of: tool },
      // When it last ran or was dealt with, and the latest due time dealt
      // with (nothing at or before it runs again).
      lastRunAt: time,
      lastDueAt: time,
      lastOutcome: {
        t: "enum",
        values: ["done", "failed", "skipped", "missed", "waiting", "ran"],
      },
    },
  },
  procedures: {
    cap: 200,
    full: "refuse",
    fields: {
      name: { t: "str", max: 80, plain: true, required: true },
      source: { t: "enum", values: ["saved", "learned"], required: true },
      tools: { t: "list", max: 40, of: tool },
      steps: count,
      approved: { t: "bool", required: true },
      // A learned procedure (Phase 8C, app/record/procedures.js, LEARN-17):
      // version 2 steps, the program's bare file name and the tier. Per step
      // only its tool, the control's kind, short name and developer id, the
      // input it fills ("input1"), its expected outcome and whether it asks
      // or is a last resort. Never typed text, a title, a path or a time.
      v: { t: "int", min: 1, max: 2 },
      app: { t: "str", max: 64, re: /^[a-z0-9][a-z0-9_.-]{0,63}$/ },
      tier: { t: "enum", values: ["read", "1", "2", "3"] },
      plan: learnedPlan,
      inputs: learnedInputs,
      // Its version number, from the second on (8C editor, LEARN-23). A
      // run started on an older one stops before its next step.
      rev: { t: "int", min: 1, max: 100000 },
    },
  },
  // Earlier versions of a learned procedure (8C, LEARN-23): what it was
  // before an edit or a restore, at most ten per procedure. The same allow-
  // list as the procedure itself; deleted with it.
  versions: {
    cap: 2000,
    full: "drop",
    fields: {
      procedure: { ...key, required: true },
      rev: { t: "int", min: 1, max: 100000, required: true },
      name: { t: "str", max: 80, plain: true, required: true },
      tier: { t: "enum", values: ["read", "1", "2", "3"] },
      steps: count,
      plan: { ...learnedPlan, required: true },
      inputs: learnedInputs,
    },
  },
  // The device journal (app/device/journal.js): which tool, its tier, what
  // came of it and whether it can be undone. Never a value, a name or a path.
  // Append-only: an entry is never edited (08-plan S5). A change is written
  // ahead as "intended"; its outcome is a second entry that names it.
  journal: {
    cap: 5000,
    full: "drop",
    appendOnly: true,
    fields: {
      tool: { ...tool, required: true },
      tier: { t: "int", min: 0, max: 3, required: true },
      outcome: {
        t: "enum",
        values: [
          "intended",
          "done",
          "failed",
          "refused",
          "undone",
          "asked",
          "skipped",
          "unknown",
        ],
        required: true,
      },
      undoable: { t: "bool" },
      intent: { t: "str", max: 36, re: /^[0-9a-f-]{36}$/ },
    },
  },
  // Phase 9 (app/suggest.js, PRODUCT PROACT-1 to PROACT-13): which kind,
  // a 16-hex code for what it was about (a hash, never the steps or a
  // name), and what happened: shown, or the person's choice ("snoozed" is
  // Not now). Never words. "hello" is the first question. "simpler" is no
  // longer offered, but older files still hold it.
  suggestions: {
    cap: 1000,
    full: "drop",
    fields: {
      kind: {
        t: "enum",
        values: [...offerKinds, "hello", "simpler"],
        required: true,
      },
      about: offerCode,
      outcome: {
        t: "enum",
        values: ["shown", "accepted", "dismissed", "snoozed", "never"],
        required: true,
      },
    },
  },
  // What the person never wants offered again (PROACT-7), by the same code.
  // Apart from the history above, which drops its oldest. This list doesn't.
  offersOff: {
    cap: 300,
    full: "refuse",
    fields: {
      kind: { t: "enum", values: offerKinds, required: true },
      about: offerCode,
    },
  },
  // DM6 (app/device/playbooks.js, PRODUCT DEVICE-21 to DEVICE-26): the
  // person's own playbooks, made only from their typed words. A plain name
  // and up to 12 steps, each a registry tool name and at most one typed
  // value: a whole number, on or off, or a power plan. Never a network or
  // app name, a path, a page or anything a model, a screen or a file wrote.
  playbooks: {
    cap: 50,
    full: "refuse",
    fields: {
      name: {
        t: "str",
        max: 40,
        re: /^[\p{L}\p{N}][\p{L}\p{N} '-]{0,39}$/u,
        required: true,
      },
      steps: {
        t: "rows",
        max: 12,
        of: {
          tool: {
            t: "str",
            max: 64,
            re: /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/,
            required: true,
          },
          level: { t: "int", min: 0, max: 100 },
          on: { t: "bool" },
          plan: { t: "enum", values: ["balanced", "performance", "saver"] },
        },
        required: true,
      },
    },
  },
  // DM7 (app/device/modes.js, PRODUCT DEVICE-32 to DEVICE-38): the apps a
  // mode closes, as the person typed them at set-up (plain app names, never
  // a path), and the mode on now with the values Windows reported before
  // and the mode's own value for each change it made, so "leave mode" and a
  // start after a crash can put them back. Never a model's or a screen's
  // words.
  modes: {
    cap: 10,
    full: "refuse",
    fields: {
      mode: {
        t: "enum",
        values: ["gaming", "presentation", "quiet"],
        required: true,
      },
      apps: {
        t: "list",
        max: 8,
        of: { t: "str", max: 40, re: /^[\p{L}\p{N}][\p{L}\p{N} ._+-]{0,39}$/u },
      },
    },
  },
  modeOn: {
    cap: 1,
    full: "refuse",
    fields: {
      mode: {
        t: "enum",
        values: ["gaming", "presentation", "quiet"],
        required: true,
      },
      changes: {
        t: "rows",
        max: 8,
        of: {
          tool: {
            t: "str",
            max: 64,
            re: /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/,
            required: true,
          },
          before: {
            t: "str",
            max: 12,
            re: /^(?:\d{1,3}|true|false|balanced|performance|saver)$/,
            required: true,
          },
          after: {
            t: "str",
            max: 12,
            re: /^(?:\d{1,3}|true|false|balanced|performance|saver)$/,
            required: true,
          },
        },
      },
    },
  },
  // Phase 5 memory (app/memory.js, PRODUCT MEMORY-4 to MEMORY-9): a short note
  // the person chose to keep, as a preference or a fact, for one app or for
  // all. Words the person typed themselves, like a procedure's name; written
  // only through memory.add() on their own action. A full list refuses a new
  // note rather than dropping one. `private` notes are never given to a model.
  notes: {
    cap: 200,
    full: "refuse",
    fields: {
      note: { t: "str", max: 200, re: /^[^\n\r]+$/, required: true },
      kind: { t: "enum", values: ["preference", "fact"], required: true },
      app: { t: "str", max: 40, re: /^[a-z0-9][a-z0-9._-]{0,39}$/ },
      private: { t: "bool" },
    },
  },
  // About me (app/memory.js, PRODUCT MEMORY-11): one paragraph the person wrote
  // about themselves on the My notes page. Never more than one record.
  about: {
    cap: 1,
    full: "refuse",
    fields: { about: { t: "str", max: 600, re: /\S/, required: true } },
  },
  // What the person said no to remembering (app/memory.js, PRODUCT MEMORY-16):
  // never the words, only their hash with a random value of its own. A full
  // list drops nothing: then nothing is suggested any more.
  refusals: {
    cap: 500,
    full: "refuse",
    fields: {
      salt: { t: "str", max: 32, re: /^[0-9a-f]{32}$/, required: true },
      code: { t: "str", max: 64, re: /^[0-9a-f]{64}$/, required: true },
    },
  },
  // Phase 6 skills (app/skills/library.js, PRODUCT SKILL-1 to SKILL-14): one
  // record per skill the person added and approved: its plain name, version,
  // whether it is on, the registry tools it lists, the apps it is for and the
  // SHA-256 of the exact file approved. Its words stay in Aether's own copy
  // under the user data folder (skills/<id>.md), never in this store. A full
  // list refuses a new one.
  skills: {
    cap: 50,
    full: "refuse",
    fields: {
      name: {
        t: "str",
        max: 40,
        re: /^[\p{L}\p{N}][\p{L}\p{N} '-]{0,39}$/u,
        required: true,
      },
      version: {
        t: "str",
        max: 20,
        re: /^\d{1,4}\.\d{1,4}\.\d{1,4}$/,
        required: true,
      },
      enabled: { t: "bool", required: true },
      tools: { t: "list", max: 20, of: tool },
      apps: {
        t: "list",
        max: 10,
        of: { t: "str", max: 40, re: /^[a-z0-9][a-z0-9._-]{0,39}$/ },
      },
      hash: { t: "str", max: 64, re: /^[0-9a-f]{64}$/, required: true },
    },
  },
};
const names = Object.freeze(Object.keys(collections));
// Collections added after stores were first written. A file from before one
// of them gains it empty, with every other record kept; any other missing
// collection is still a damaged file.
const addedLater = Object.freeze([
  "offersOff",
  "versions",
  "playbooks",
  "notes",
  "about",
  "refusals",
  "modes",
  "modeOn",
  "skills",
]);

// Names that must never be a field, whatever a schema says, compared with
// case and punctuation removed.
const forbiddenKey =
  /pass(word|wd|phrase)|token|secret|apikey|credential|cookie|authoriz|bearer|privatekey|screenshot|image|pixel|buffer|bitmap|frame|typed|text|keystroke|clipboard|windowtitle|title|path|filename|url|prompt|request|transcript|content|body|message/;
// Values that look like a secret or a picture, wherever they sit.
const secretValue =
  /(^|[^a-z])(sk-[a-z0-9_-]{8,}|ghp_[A-Za-z0-9]{8,}|gho_[A-Za-z0-9]{8,}|xox[abp]-[A-Za-z0-9-]{8,}|AKIA[0-9A-Z]{12,})|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}|bearer\s+\S{8,}|^data:|[A-Za-z0-9+/]{120,}={0,2}/i;
const controlChars = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

function normalizeKey(name) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function isBinary(value) {
  return (
    Buffer.isBuffer(value) ||
    ArrayBuffer.isView(value) ||
    value instanceof ArrayBuffer ||
    (typeof SharedArrayBuffer !== "undefined" &&
      value instanceof SharedArrayBuffer)
  );
}

function checkString(spec, value) {
  if (typeof value !== "string") return "type";
  if (value.length > spec.max) return "too-long";
  if (controlChars.test(value)) return "control";
  if (secretValue.test(value)) return "secret-shaped";
  if (spec.re && !spec.re.test(value)) return "format";
  return null;
}

// One flat record inside a "rows" field: the same rules as a stored record
// (no other key, no forbidden name, required fields present), one level only.
function checkRow(fields, row) {
  if (
    row === null ||
    typeof row !== "object" ||
    Array.isArray(row) ||
    isBinary(row) ||
    (Object.getPrototypeOf(row) !== Object.prototype &&
      Object.getPrototypeOf(row) !== null)
  )
    return "not-a-row";
  const keys = Object.getOwnPropertyNames(row);
  for (const name of keys) {
    if (forbiddenKey.test(normalizeKey(name))) return "forbidden-field";
    if (!Object.hasOwn(fields, name)) return "unknown-field";
    const descriptor = Object.getOwnPropertyDescriptor(row, name);
    if (!("value" in descriptor)) return "accessor";
    if (fields[name].t === "rows") return "nested";
    const problem = checkValue(fields[name], descriptor.value);
    if (problem) return problem;
  }
  for (const [name, spec] of Object.entries(fields))
    if (spec.required && !keys.includes(name)) return "missing";
  return null;
}

function checkValue(spec, value) {
  if (isBinary(value)) return "binary";
  switch (spec.t) {
    case "str":
      return checkString(spec, value);
    case "int":
      return Number.isSafeInteger(value) &&
        value >= spec.min &&
        value <= spec.max
        ? null
        : "range";
    case "bool":
      return typeof value === "boolean" ? null : "type";
    case "enum":
      return typeof value === "string" && spec.values.includes(value)
        ? null
        : "enum";
    case "list": {
      if (!Array.isArray(value)) return "type";
      if (value.length > spec.max) return "too-long";
      for (const item of value) {
        const problem = checkString(spec.of, item);
        if (problem) return problem;
      }
      return null;
    }
    case "rows": {
      if (!Array.isArray(value)) return "type";
      if (value.length > spec.max) return "too-long";
      for (const row of value) {
        const problem = checkRow(spec.of, row);
        if (problem) return problem;
      }
      return null;
    }
  }
  return "type";
}

// Check one record against its collection's schema. Returns null when it may
// be stored, or a short reason. Extra keys, forbidden names and unsafe
// values are all refused, never quietly removed.
function validate(collection, record) {
  const schema = Object.hasOwn(collections, collection)
    ? collections[collection]
    : null;
  if (!schema) return "unknown-collection";
  if (
    record === null ||
    typeof record !== "object" ||
    Array.isArray(record) ||
    isBinary(record) ||
    (Object.getPrototypeOf(record) !== Object.prototype &&
      Object.getPrototypeOf(record) !== null)
  )
    return "not-a-record";
  const keys = Object.getOwnPropertyNames(record);
  for (const name of keys) {
    if (forbiddenKey.test(normalizeKey(name))) return "forbidden-field:" + name;
  }
  for (const name of keys) {
    if (!Object.hasOwn(schema.fields, name)) return "unknown-field:" + name;
    const descriptor = Object.getOwnPropertyDescriptor(record, name);
    if (!("value" in descriptor)) return "invalid:" + name + ":accessor";
    const problem = checkValue(schema.fields[name], descriptor.value);
    if (problem) return "invalid:" + name + ":" + problem;
  }
  for (const [name, spec] of Object.entries(schema.fields)) {
    if (spec.required && !keys.includes(name)) return "missing:" + name;
  }
  return null;
}

// What the store adds itself. A caller can't set either.
function checkStored(collection, record) {
  const { id, createdAt, ...rest } = record ?? {};
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id))
    return "invalid:id";
  if (!Number.isSafeInteger(createdAt) || createdAt < 0)
    return "invalid:createdAt";
  return validate(collection, rest);
}

function emptyData() {
  const data = { version: VERSION, collections: {} };
  for (const name of names)
    data.collections[name] = { records: [], dropped: 0 };
  return data;
}

// Is parsed file content exactly the shape this version writes?
function checkData(data) {
  if (data === null || typeof data !== "object" || Array.isArray(data))
    return "not-an-object";
  const top = Object.keys(data);
  if (
    top.length !== 2 ||
    !top.includes("version") ||
    !top.includes("collections")
  )
    return "top-level-keys";
  const group = data.collections;
  if (group === null || typeof group !== "object" || Array.isArray(group))
    return "collections";
  const found = Object.keys(group);
  if (found.length !== names.length || !names.every((n) => found.includes(n)))
    return "collection-names";
  for (const name of names) {
    const entry = group[name];
    if (
      entry === null ||
      typeof entry !== "object" ||
      Object.keys(entry).sort().join() !== "dropped,records" ||
      !Array.isArray(entry.records) ||
      !Number.isSafeInteger(entry.dropped) ||
      entry.dropped < 0 ||
      entry.records.length > collections[name].cap
    )
      return "collection:" + name;
    for (const record of entry.records) {
      const problem = checkStored(name, record);
      if (problem) return name + ":" + problem;
    }
  }
  return null;
}

// The Nevers in a file from before they had their own list, each once. One
// about a paused task stays in the history (app/suggest.js).
function earlierNevers(group) {
  const records = group.suggestions?.records;
  const found = new Map();
  for (const record of Array.isArray(records) ? records : [])
    if (
      record?.outcome === "never" &&
      record.kind !== "resume" &&
      offerKinds.includes(record.kind)
    ) {
      const { outcome, ...never } = record;
      found.set(never.about, never);
    }
  return [...found.values()].slice(-collections.offersOff.cap);
}

// `migrations[n]` turns a version-n file into a version n+1 file. A file from
// a newer Aether is never rewritten: it is kept aside and the store starts
// empty, so going back to an older build can't damage it.
function createStore({
  dir,
  io = fs,
  now = Date.now,
  id = randomUUID,
  version = VERSION,
  migrations = {},
  onProblem = () => {},
} = {}) {
  if (typeof dir !== "string" || !dir)
    throw new Error("A store needs a folder.");
  const file = path.join(dir, FILE);
  let data = emptyData();
  let loaded = false;

  function keepAside(reason) {
    onProblem(reason);
    const kept = file + ".corrupt-" + now();
    try {
      io.renameSync(file, kept);
    } catch {
      // Left in place; the next write replaces it only after this one is aside.
      try {
        io.copyFileSync(file, kept);
      } catch {
        // Nothing more can be done; the store still starts empty.
      }
    }
    pruneAside();
  }

  function asideFiles() {
    try {
      return io
        .readdirSync(dir)
        .filter((name) => name.startsWith(FILE + ".corrupt-"))
        .sort(
          (a, b) =>
            Number(b.slice(b.lastIndexOf("-") + 1)) -
            Number(a.slice(a.lastIndexOf("-") + 1)),
        );
    } catch {
      return [];
    }
  }

  function pruneAside() {
    for (const name of asideFiles().slice(KEEP_ASIDE))
      io.rmSync(path.join(dir, name), { force: true });
  }

  function load() {
    if (loaded) return;
    loaded = true;
    // A crash between writing and renaming leaves a temporary file behind.
    try {
      for (const name of io.readdirSync(dir)) {
        if (name.startsWith(FILE + ".") && name.endsWith(".tmp"))
          io.rmSync(path.join(dir, name), { force: true });
      }
    } catch {
      // No folder yet: nothing to clean.
    }
    let size = 0;
    try {
      size = io.statSync(file).size;
    } catch {
      return;
    }
    if (size > MAX_FILE_BYTES) {
      keepAside("too-large");
      return;
    }
    const read = readJson(file, { io, now });
    if (read.kept) {
      onProblem("unreadable");
      pruneAside();
    }
    if (read.error) return;
    let parsed = read.value;
    if (parsed === undefined) return;
    const found = parsed && typeof parsed === "object" ? parsed.version : null;
    if (!Number.isSafeInteger(found) || found < 1 || found > version) {
      keepAside("version");
      return;
    }
    try {
      for (let v = found; v < version; v++) {
        if (typeof migrations[v] !== "function") throw new Error("no step");
        parsed = migrations[v](parsed);
        parsed.version = v + 1;
      }
    } catch {
      keepAside("migration");
      return;
    }
    const group = parsed?.collections;
    if (group && typeof group === "object" && !Array.isArray(group))
      for (const name of addedLater)
        if (!Object.hasOwn(group, name))
          group[name] = {
            records: name === "offersOff" ? earlierNevers(group) : [],
            dropped: 0,
          };
    const problem = checkData(parsed);
    if (problem) {
      keepAside("invalid:" + problem);
      return;
    }
    data = parsed;
    if (found < version) save(data);
  }

  function save(next) {
    try {
      io.mkdirSync(dir, { recursive: true, mode: 0o700 });
      writeAtomic(file, JSON.stringify(next), { io });
      return true;
    } catch {
      return false;
    }
  }

  // Run a change on a copy, write it, and only then keep it.
  function commit(change) {
    load();
    const next = structuredClone(data);
    const result = change(next);
    if (result.ok === false) return result;
    if (!save(next)) return { ok: false, reason: "write-failed" };
    data = next;
    return result;
  }

  function known(collection) {
    return Object.hasOwn(collections, collection);
  }

  return {
    names,

    // Add a record. The store gives it an id and a time; a caller who sets
    // either is refused like any other extra key.
    add(collection, record) {
      const problem = validate(collection, record);
      if (problem) return { ok: false, reason: problem };
      return commit((next) => {
        const bucket = next.collections[collection];
        const schema = collections[collection];
        if (bucket.records.length >= schema.cap) {
          if (schema.full === "refuse") return { ok: false, reason: "full" };
          const extra = bucket.records.length - schema.cap + 1;
          bucket.records.splice(0, extra);
          bucket.dropped += extra;
        }
        const stored = { id: id(), createdAt: now(), ...record };
        bucket.records.push(stored);
        return { ok: true, id: stored.id };
      });
    },

    list(collection) {
      load();
      return known(collection)
        ? structuredClone(data.collections[collection].records)
        : [];
    },

    get(collection, recordId) {
      load();
      if (!known(collection)) return undefined;
      const found = data.collections[collection].records.find(
        (r) => r.id === recordId,
      );
      return found ? structuredClone(found) : undefined;
    },

    // Change fields of a stored record. The result is checked as a whole.
    update(collection, recordId, changes) {
      if (!known(collection))
        return { ok: false, reason: "unknown-collection" };
      if (collections[collection].appendOnly)
        return { ok: false, reason: "append-only" };
      return commit((next) => {
        const records = next.collections[collection].records;
        const index = records.findIndex((r) => r.id === recordId);
        if (index < 0) return { ok: false, reason: "not-found" };
        const { id: keep, createdAt, ...body } = records[index];
        const merged = { ...body, ...changes };
        const problem = validate(collection, merged);
        if (problem) return { ok: false, reason: problem };
        records[index] = { id: keep, createdAt, ...merged };
        return { ok: true };
      });
    },

    remove(collection, recordId) {
      if (!known(collection))
        return { ok: false, reason: "unknown-collection" };
      return commit((next) => {
        const records = next.collections[collection].records;
        const index = records.findIndex((r) => r.id === recordId);
        if (index < 0) return { ok: false, reason: "not-found" };
        records.splice(index, 1);
        return { ok: true, removed: 1 };
      });
    },

    // Delete everything in one collection, and its dropped count.
    clear(collection) {
      if (!known(collection))
        return { ok: false, reason: "unknown-collection" };
      return commit((next) => {
        const bucket = next.collections[collection];
        const removed = bucket.records.length;
        bucket.records = [];
        bucket.dropped = 0;
        return { ok: true, removed };
      });
    },

    // Delete everything, including copies kept aside after a damaged file.
    clearAll() {
      load();
      let removed = 0;
      for (const name of names)
        removed += data.collections[name].records.length;
      const next = emptyData();
      if (!save(next)) return { ok: false, reason: "write-failed" };
      data = next;
      for (const name of asideFiles())
        io.rmSync(path.join(dir, name), { force: true });
      return { ok: true, removed };
    },

    // The newest copy kept aside after a damaged file, or null (PROACT-10).
    aside() {
      load();
      const [name] = asideFiles();
      return name ? { name, at: Number(name.split("-").at(-1)) } : null;
    },

    counts() {
      load();
      const out = {};
      for (const name of names) {
        const bucket = data.collections[name];
        out[name] = { records: bucket.records.length, dropped: bucket.dropped };
      }
      return out;
    },

    // Exactly what is stored, as text, for one collection or all of them.
    exportJson(collection) {
      load();
      if (collection !== undefined && !known(collection))
        return { ok: false, reason: "unknown-collection" };
      const picked = collection === undefined ? names : [collection];
      const out = { version, exportedAt: now(), collections: {} };
      for (const name of picked)
        out.collections[name] = structuredClone(data.collections[name]);
      return { ok: true, json: JSON.stringify(out, null, 2) };
    },
  };
}

module.exports = {
  createStore,
  validate,
  collections,
  names,
  secretValue,
  VERSION,
  FILE,
  MAX_FILE_BYTES,
};
