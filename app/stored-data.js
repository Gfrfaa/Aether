const fs = require("node:fs");
const path = require("node:path");
const { writeAtomic } = require("./atomic-file");
const { names } = require("./store");

// The Stored data page (P5-screen, PRODUCT STORE-8 to STORE-12): what the
// local store keeps, shown back to the person, with delete and export. This
// is its main-process side. Only the Settings window's own page reaches it,
// through one invoke (main.js "store"), and only with the five acts below.
//
// It can read, delete and export. It can't add or change a record, so no
// window, page, file, screen text or model reply can write to the store
// through it (MEMORY-1). A list shows Aether's own words for the codes it
// stores, a time and an id; never a stored value it didn't choose words for.
// Delete asks first through the approval window, with Aether's own words;
// no, Stop, a timeout, a closed window or a question already open keeps
// everything. Export writes to a file the person picks in Windows's own save
// dialog: the page never names a path and never learns it.

const acts = Object.freeze(["summary", "list", "delete", "clear", "export"]);
const LIST_MAX = 100;
const recordId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const labels = {
  tasks: "Task history",
  schedules: "Schedules",
  procedures: "Saved procedures",
  // 8C: earlier versions of learned procedures.
  versions: "Procedure versions",
  journal: "Device changes",
  suggestions: "Suggestion history",
  offersOff: "Never offered again",
  // DM6: the person's own playbooks.
  playbooks: "Playbooks",
  // DM7: the apps a mode closes, and the mode on now.
  modes: "Modes",
  modeOn: "Mode on",
  notes: "Notes",
  about: "About me",
  refusals: "What you said no to",
  // Phase 6: skills the person added.
  skills: "Skills",
};
// The Offers page deletes its two lists together (PROACT-10).
const offerLists = Object.freeze(["suggestions", "offersOff"]);
// The fields a list reads, per collection. Each is a code or a count, except
// a procedure's name, which the person typed themselves (LEARN-12), and a
// schedule's procedure and a journal entry's tool, which are Aether's own
// tool names.
const shown = Object.freeze({
  tasks: ["status", "steps"],
  schedules: ["procedure", "repeat", "enabled"],
  procedures: ["name", "source", "steps"],
  versions: ["name", "rev", "steps"],
  journal: ["tool", "outcome"],
  suggestions: ["kind", "outcome"],
  offersOff: ["kind"],
  playbooks: ["name", "steps"],
  modes: ["mode"],
  modeOn: ["mode"],
  // The person's own words, as on the My notes page (MEMORY-2).
  notes: ["note", "private"],
  about: ["about"],
  // Only a code: there are no words to show.
  refusals: [],
  // A skill's plain name, its version and whether it is on.
  skills: ["name", "version", "enabled"],
});
const modeWords = {
  gaming: "Gaming",
  presentation: "Presentation",
  quiet: "Quiet",
};
const statusWords = {
  done: "Done",
  failed: "Failed",
  stopped: "Stopped",
  refused: "Refused",
  paused: "Paused",
  running: "Running",
  queued: "Waiting",
};
const repeatWords = {
  once: "Once",
  daily: "Every day",
  weekly: "Every week",
  "sign-in": "When you sign in",
  wake: "When the laptop wakes",
  charger: "When it is plugged in",
};
const journalWords = {
  intended: "Started",
  done: "Done",
  failed: "Failed",
  refused: "Refused",
  undone: "Put back",
  asked: "Asked you",
  skipped: "Skipped",
  unknown: "Can’t tell",
};
const kindWords = {
  hello: "The first question",
  battery: "Low battery",
  disk: "Full drive",
  missed: "Planned checks",
  back: "Claude is back",
  brief: "Today in short",
  habit: "Habits",
  spot: "A new habit",
  repeat: "Repeated steps",
  resume: "Paused tasks",
  usual: "Usual times",
  simpler: "A simpler way",
};
const outcomeWords = {
  shown: "Shown",
  accepted: "You chose it",
  dismissed: "Dismissed",
  snoozed: "Not now",
  never: "Never again",
};
const results = {
  kept: "Nothing deleted.",
  busy: "Aether is working. Try again when it’s done.",
  failed: "Couldn’t delete. Nothing changed.",
  missing: "That’s already gone.",
  together: "Device changes are deleted all together.",
  empty: "There’s nothing to delete.",
  cancelled: "Nothing exported.",
  refused: "Pick a file outside Aether’s own folder.",
  exportFailed: "Couldn’t export. Nothing was saved.",
};

const known = (name) => typeof name === "string" && names.includes(name);
// The words with their gaps filled in, when no tr() is passed.
const same = (text, values = {}) =>
  text.replace(/\{(\w+)\}/g, (gap, key) =>
    Object.hasOwn(values, key) ? String(values[key]) : gap,
  );

function createStoredData({
  store,
  dir,
  review,
  saveTo,
  busy = () => false,
  write = (file, text) => writeAtomic(file, text, { io: fs }),
  now = Date.now,
  // The kept chats (CHAT-4) are not in the store: count(), unread(), clear().
  chats = { count: () => 0, unread: () => false, clear: () => true },
  // Habits (PROACT-15) are in a file of their own too: count(), clear().
  habits = { count: () => 0, clear: () => true },
  tr = same,
} = {}) {
  const label = (name) => tr(name === "offers" ? "Offers" : labels[name]);
  const refuse = (reason, text = results[reason]) => ({
    ok: false,
    reason,
    text: tr(text),
  });

  function row(name, record) {
    const steps = (count) =>
      !Number.isSafeInteger(count)
        ? ""
        : count === 1
          ? tr("1 step")
          : tr("{count} steps", { count });
    const out = { id: record.id, at: record.createdAt, title: "", detail: "" };
    switch (name) {
      case "tasks":
        out.title = tr(statusWords[record.status] ?? "Task");
        out.detail = steps(record.steps);
        break;
      case "schedules":
        out.title = record.procedure.startsWith("workflow:")
          ? record.procedure.slice("workflow:".length)
          : record.procedure;
        out.detail = tr(repeatWords[record.repeat] ?? "Once");
        if (record.enabled === false) out.detail += " · " + tr("Off");
        break;
      case "procedures":
        out.title = record.name;
        out.detail = [
          tr(record.source === "learned" ? "Learned" : "Saved"),
          steps(record.steps),
        ]
          .filter(Boolean)
          .join(" · ");
        break;
      // The procedure's name and which version it was (8C).
      case "versions":
        out.title = record.name;
        out.detail = tr("Version {rev} · {count} steps", {
          rev: record.rev,
          count: record.steps ?? 0,
        });
        break;
      case "journal":
        out.title = record.tool;
        out.detail = tr(journalWords[record.outcome] ?? "Can’t tell");
        break;
      case "suggestions":
        out.title = tr(kindWords[record.kind] ?? "Suggestions");
        out.detail = tr(outcomeWords[record.outcome] ?? "Shown");
        break;
      case "offersOff":
        out.title = tr(kindWords[record.kind] ?? "Suggestions");
        break;
      // The name the person typed and how many steps (DM6).
      case "playbooks":
        out.title = record.name;
        out.detail = steps(
          Array.isArray(record.steps) ? record.steps.length : undefined,
        );
        break;
      // Which mode, in Aether's words (DM7).
      case "modes":
      case "modeOn":
        out.title = tr(modeWords[record.mode] ?? "Modes");
        break;
      case "notes":
        out.title = record.note;
        out.detail = tr(
          record.private === true
            ? "Private: only you see it"
            : "Claude can see it",
        );
        break;
      case "about":
        out.title = tr("About me");
        out.detail = record.about;
        break;
      case "refusals":
        out.title = tr("Something you said no to");
        break;
      // The skill's own plain name, its version and whether it is on.
      case "skills":
        out.title = record.name;
        out.detail = [
          tr("Version {version}", { version: record.version }),
          tr(record.enabled ? "On" : "Off"),
        ].join(" · ");
        break;
    }
    return out;
  }

  function summary() {
    const counts = store.counts();
    let total = chats.count() + habits.count();
    const collections = names.map((name) => {
      total += counts[name].records;
      return {
        name,
        label: label(name),
        records: counts[name].records,
        dropped: counts[name].dropped,
      };
    });
    return {
      ok: true,
      collections,
      chats: chats.count(),
      habits: habits.count(),
      total,
    };
  }

  function list(name) {
    if (!known(name)) return refuse("unknown", "Unknown.");
    const records = store.list(name);
    const counts = store.counts()[name];
    return {
      ok: true,
      name,
      label: label(name),
      total: records.length,
      dropped: counts.dropped,
      oneByOne: name !== "journal",
      rows: records
        .slice(-LIST_MAX)
        .reverse()
        .map((record) => row(name, record)),
    };
  }

  // Ask in the approval window. Anything but a clear yes is a no.
  async function ask(words) {
    try {
      return (await review(words)) === true;
    } catch {
      return false;
    }
  }

  async function removeOne(name, id) {
    if (!known(name) || typeof id !== "string" || !recordId.test(id))
      return refuse("unknown", "Unknown.");
    if (name === "journal") return refuse("together");
    if (busy()) return refuse("busy");
    const record = store.get(name, id);
    if (!record) return refuse("missing");
    const yes = await ask({
      title: tr("Delete this entry from {name}?", { name: label(name) }),
      details:
        (name === "notes" ? "“" + record.note + "” " : "") +
        tr("It’s deleted from this PC. This can’t be undone."),
      yes: tr("Delete"),
      no: tr("Keep it"),
    });
    if (!yes) return refuse("kept");
    // Asked again after the wait: a task may have started meanwhile.
    if (busy()) return refuse("busy");
    const done = store.remove(name, id);
    if (done.ok) return { ok: true, text: tr("Deleted.") };
    return refuse(done.reason === "not-found" ? "missing" : "failed");
  }

  async function clear(name) {
    const lists =
      name === "all" ? names : name === "offers" ? offerLists : [name];
    if (!lists.every(known)) return refuse("unknown", "Unknown.");
    if (busy()) return refuse("busy");
    const withHabits = name === "all" || name === "offers";
    const counts = store.counts();
    const count = lists.reduce(
      (sum, each) => sum + counts[each].records,
      (name === "all" ? chats.count() : 0) + (withHabits ? habits.count() : 0),
    );
    const chatsLeft = () =>
      refuse("failed", "Couldn’t delete every chat. The rest is gone.");
    if (!count)
      return name === "all" && chats.unread() ? chatsLeft() : refuse("empty");
    const yes = await ask(
      name === "all"
        ? {
            title: tr("Delete everything Aether keeps?"),
            details: tr(
              "{count} in task history, schedules, saved procedures and their earlier versions, playbooks, modes, device changes, suggestions, habits, notes, About me, what you said no to, skills and chats. This can’t be undone.",
              {
                count:
                  count === 1
                    ? tr("1 entry")
                    : tr("{count} entries", { count }),
              },
            ),
            yes: tr("Delete"),
            no: tr("Keep them"),
          }
        : {
            title: tr("Delete all {count} from {name}?", {
              count,
              name: label(name),
            }),
            details: tr("They’re deleted from this PC. This can’t be undone."),
            yes: tr("Delete"),
            no: tr("Keep them"),
          },
    );
    if (!yes) return refuse("kept");
    if (busy()) return refuse("busy");
    const done = { ok: true, removed: 0 };
    // First: the words the person asked are what matters most here.
    if (withHabits) {
      done.removed += habits.count();
      if (!habits.clear()) return refuse("failed");
    }
    for (const each of name === "all" ? ["all"] : lists) {
      const one = each === "all" ? store.clearAll() : store.clear(each);
      if (!one.ok) return refuse("failed");
      done.removed += one.removed;
    }
    if (name === "all") {
      done.removed += chats.count();
      if (!chats.clear()) return chatsLeft();
    }
    return { ok: true, text: tr("Deleted {count}.", { count: done.removed }) };
  }

  async function exportTo(name) {
    if (name !== "all" && !known(name)) return refuse("unknown", "Unknown.");
    const day = new Date(now()).toISOString().slice(0, 10);
    let file;
    try {
      file = await saveTo("aether-" + name + "-" + day + ".json");
    } catch {
      file = null;
    }
    if (file == null || file === "") return refuse("cancelled");
    if (typeof file !== "string" || !path.isAbsolute(file))
      return refuse("refused");
    const target = path.resolve(file);
    const own = path.resolve(dir);
    if (target === own || target.startsWith(own + path.sep))
      return refuse("refused");
    const out = store.exportJson(name === "all" ? undefined : name);
    if (!out.ok) return refuse("exportFailed", results.exportFailed);
    try {
      write(target, out.json + "\n");
    } catch {
      return { ok: false, reason: "failed", text: tr(results.exportFailed) };
    }
    return {
      ok: true,
      text: tr(
        name === "all"
          ? "Exported, without your chats and habits."
          : "Exported.",
      ),
    };
  }

  return {
    // The one way in: an act and its arguments, all checked here.
    async call(act, name, id) {
      if (typeof act !== "string" || !acts.includes(act))
        return refuse("unknown", "Unknown.");
      switch (act) {
        case "summary":
          return summary();
        case "list":
          return list(name);
        case "delete":
          return removeOne(name, id);
        case "clear":
          return clear(name);
        case "export":
          return exportTo(name);
      }
      return refuse("unknown", "Unknown.");
    },
  };
}

module.exports = {
  createStoredData,
  acts,
  shown,
  labels,
  kindWords,
  LIST_MAX,
};
