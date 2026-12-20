// The Device sheet (DM4, PRODUCT.md DEVICE-27 to DEVICE-31): the six facts,
// what SkyFall changed since it started (from the device journal, with Undo
// on the last change while Windows still shows the value SkyFall set), the
// journal's earlier history, and the playbooks (DM6).
//
// Facts are read only while the sheet says it is showing: the bar sends
// "dev-live" "on" when the sheet is open and the page visible, and "off"
// when it closes or is hidden. Stop (the emergency stop, hiding the bar,
// quitting) ends the reading at once. Nothing is read ahead of time.
//
// The view holds SkyFall's own labels, outcome words, times and the facts in
// plain words; never a journal value, a network or app name, a path or a
// helper's error. Undo and Run are handed back to main.js as the person's
// own request, which runs them with every review it always has; nothing here
// changes anything on the computer. Delete removes only the person's own
// playbook.

const { describeStep } = require("./playbooks");

const kinds = Object.freeze([
  "cpu",
  "memory",
  "gpu",
  "disks",
  "battery",
  "uptime",
]);
const kindLabels = {
  cpu: "Processor",
  memory: "Memory",
  gpu: "Graphics",
  disks: "Drives",
  battery: "Battery",
  uptime: "On for",
};
const screenActs = Object.freeze([
  "dev-open",
  "dev-live",
  "dev-close",
  "dev-undo",
  "play-show",
  "play-hide",
  "play-run",
  "play-delete",
]);
// The journal's tools in SkyFall's own words.
const toolLabels = {
  "sound.set_volume": "Volume",
  "sound.set_mute": "Sound mute",
  "sound.set_mic_mute": "Microphone mute",
  "display.set_brightness": "Brightness",
  "network.set_wifi": "Wi-Fi",
  "bluetooth.set_radio": "Bluetooth",
  "network.set_hotspot": "Mobile hotspot",
  "power.set_plan": "Power plan",
  "display.set_projection": "Screen layout",
  "display.set_resolution": "Resolution",
  "display.set_refresh": "Refresh rate",
  "network.connect_wifi": "Connect to a saved network",
  "session.lock": "Lock",
  "settings.open": "A Settings page",
  "changes.undo": "Undo",
  "apps.close": "Close an app",
  "process.end": "End a program",
  "recyclebin.empty": "Empty the Recycle Bin",
  "temp.clean": "Clean temporary files",
  "power.sleep": "Sleep",
  "power.restart": "Restart",
  "power.shutdown": "Shut down",
  "power.signout": "Sign out",
  "power.cancel": "Cancel a restart or shut down",
  "network.forget_wifi": "Forget a saved network",
};
const outcomeWords = {
  done: "Done",
  failed: "Didn’t happen",
  refused: "Not made",
  undone: "Put back",
  asked: "Asked you first",
  skipped: "Skipped",
  unknown: "Unknown: SkyFall stopped before it heard back",
};
const months = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const two = (n) => String(n).padStart(2, "0");
// A time today as 14:02; another day as 18 Dec.
function when(at, now) {
  const date = new Date(at);
  const today = new Date(now);
  return date.toDateString() === today.toDateString()
    ? two(date.getHours()) + ":" + two(date.getMinutes())
    : date.getDate() + " " + months[date.getMonth()];
}
const maxChanged = 20;
const maxHistory = 30;
const idPattern = /^(?:builtin-[a-z-]{1,40}|[0-9a-f-]{36})$/;

const screenWords =
  /^(?:open |show )?(?:my |the )?(?:device|playbooks)(?: screen| page| sheet)?$/i;
function deviceScreenCommand(input) {
  if (typeof input !== "string" || input.length > 60) return false;
  return screenWords.test(input.trim().replace(/[.!]+$/, ""));
}

function createDeviceScreen({
  read,
  say,
  journal,
  lastChange,
  playbooks,
  send,
  tr,
  platform = process.platform,
  startedAt = Date.now(),
  now = Date.now,
  interval = 10000,
  clock = { setInterval, clearInterval },
}) {
  let open = false;
  let live = false;
  let timer = null;
  let reading = false;
  // Each read belongs to one stretch of showing; a stop starts a new one.
  let epoch = 0;
  let showing = null;
  const facts = new Map();

  const journalRows = () => {
    let entries;
    try {
      entries = journal.list();
    } catch {
      return { error: true, changed: [], history: [], older: 0 };
    }
    const last = (() => {
      try {
        return lastChange();
      } catch {
        return null;
      }
    })();
    const rows = entries
      .filter(
        (e) =>
          e &&
          typeof e.tool === "string" &&
          e.outcome !== "intended" &&
          Object.hasOwn(outcomeWords, e.outcome) &&
          Number.isSafeInteger(e.createdAt),
      )
      .sort((a, b) => b.createdAt - a.createdAt);
    const changed = [];
    const history = [];
    let undoShown = false;
    for (const entry of rows) {
      const parts = [
        tr(outcomeWords[entry.outcome]),
        when(entry.createdAt, now()),
      ];
      if (
        entry.outcome === "done" &&
        entry.undoable === false &&
        entry.tier === 2
      )
        parts.push(tr("Can’t be undone"));
      const row = {
        label: tr(
          Object.hasOwn(toolLabels, entry.tool)
            ? toolLabels[entry.tool]
            : "A device change",
        ),
        detail: parts.join(" · "),
      };
      if (entry.createdAt >= startedAt) {
        // Undo is offered on the newest change of the tool SkyFall can still
        // put back, and only there.
        if (
          !undoShown &&
          last &&
          entry.tool === last &&
          entry.outcome === "done" &&
          entry.undoable === true
        ) {
          row.undo = true;
          undoShown = true;
        }
        if (changed.length < maxChanged) changed.push(row);
      } else history.push(row);
    }
    return {
      changed,
      history: history.slice(0, maxHistory),
      older: Math.max(0, history.length - maxHistory),
    };
  };

  const bookRows = () => {
    let list = [];
    try {
      list = playbooks.list();
    } catch {}
    return list.map((book) => {
      const row = {
        id: book.id,
        name: book.name,
        detail: book.builtin
          ? tr("Built in · {count} steps", { count: book.steps.length })
          : tr("Yours · {count} steps", { count: book.steps.length }),
        can: { run: platform === "win32", remove: !book.builtin },
      };
      if (showing === book.id)
        row.steps = book.steps.map(
          (step, i) => i + 1 + ". " + describeStep(step, tr),
        );
      return row;
    });
  };

  const view = (opening = false) => {
    const rows = journalRows();
    const result = {
      open: opening,
      facts:
        platform === "win32"
          ? kinds.map((kind) => ({
              kind,
              label: tr(kindLabels[kind]),
              words: facts.get(kind) ?? "",
            }))
          : [],
      changed: rows.changed,
      history: rows.history,
      older: rows.older,
      playbooks: bookRows(),
      hint:
        platform === "win32"
          ? rows.error
            ? tr("SkyFall couldn’t read its journal. Nothing was changed.")
            : ""
          : tr("SkyFall reads device facts on Windows only."),
    };
    return result;
  };
  const push = (opening = false) => {
    if (!open) return;
    try {
      send(view(opening));
    } catch {}
  };

  // One round of the six facts, one at a time, while still showing.
  const refresh = async () => {
    if (reading || !live || !open || platform !== "win32") return;
    reading = true;
    const mine = epoch;
    try {
      for (const kind of kinds) {
        if (!live || !open || mine !== epoch) return;
        let words;
        try {
          words = say(kind, await read(kind), tr);
        } catch {
          words = null;
        }
        if (mine !== epoch) return;
        facts.set(
          kind,
          typeof words === "string" && words
            ? words
            : tr(
                "SkyFall couldn’t read that from Windows. Try again in a moment.",
              ),
        );
      }
      push();
    } finally {
      reading = false;
    }
  };
  const setLive = (on) => {
    if (on && open && platform === "win32") {
      if (live) return;
      live = true;
      timer = clock.setInterval(() => void refresh(), interval);
      void refresh();
      return;
    }
    live = false;
    epoch++;
    if (timer) clock.clearInterval(timer);
    timer = null;
  };
  const stop = () => {
    setLive(false);
    open = false;
    showing = null;
  };

  return Object.freeze({
    // One of the sheet's buttons. Undo and Run come back as
    // { call, words } for main.js to run as the person's own request.
    action(act, id) {
      if (!screenActs.includes(act) || typeof id !== "string") return undefined;
      switch (act) {
        case "dev-open":
          open = true;
          push(true);
          return undefined;
        case "dev-live":
          setLive(id === "on");
          return undefined;
        case "dev-close":
          stop();
          return undefined;
        case "dev-undo": {
          if (!open || id !== "last") return undefined;
          const rows = journalRows();
          if (!rows.changed.some((row) => row.undo)) return undefined;
          return {
            call: { tool: "changes.undo", args: {} },
            words: tr("Undo the last change"),
          };
        }
      }
      if (!idPattern.test(id)) return undefined;
      const book = (() => {
        try {
          return playbooks.list().find((b) => b.id === id);
        } catch {
          return undefined;
        }
      })();
      if (!book) return undefined;
      if (act === "play-show") {
        showing = id;
        push();
      } else if (act === "play-hide") {
        if (showing === id) showing = null;
        push();
      } else if (act === "play-run") {
        if (platform !== "win32") return undefined;
        return {
          call: { playbook: book.id },
          words: tr("Run “{name}”", { name: book.name }),
        };
      } else if (act === "play-delete" && !book.builtin) {
        try {
          playbooks.remove(book.id, { origin: "owner" });
        } catch {}
        if (showing === id) showing = null;
        push();
      }
      return undefined;
    },
    // Draw it again if it is open (after a change, a save or a delete).
    refresh: () => push(),
    open: (opening = true) => {
      open = true;
      push(opening);
    },
    stop,
    showing: () => open,
  });
}

module.exports = {
  createDeviceScreen,
  deviceScreenCommand,
  screenActs,
  kinds,
  toolLabels,
  outcomeWords,
};
