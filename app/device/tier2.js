// Tier 2 device operations (DM3, PRODUCT.md DEVICE-16 to DEVICE-20): show
// first, then do. Each call becomes a frozen plan read fresh from the
// helper (app/controls/device-tier2.js) and shown in the approval window.
// It runs only with that plan's id after the window's own Allow (or, for the
// person's own words, the tool's "allow without asking" switch, which a
// noAllow tool can never have), once, within 60 seconds, and the helper
// checks every item again just before it acts (08-plan S2, S3). Pure apart
// from the helper and journal main hands it.

const { createHash, randomUUID } = require("node:crypto");
const { registry: builtinRegistry } = require("../tools/registry");
const {
  spoken,
  withoutCommandPrefix,
  hindi,
  hindiLanguage,
} = require("../commands");
const { fits } = require("../controls/device-tier2");

// How long a plan waits for its answer.
const planLife = 60_000;
// Windows' own countdown before a restart or shut down (`Shutdown` in the
// helper waits 60 seconds).
const powerWait = 60_000;

// Each Tier 2 tool, the helper kind it runs and where its frozen value comes
// from: the helper's own list of apps, its Recycle Bin counts, its own temp
// file plan, a fixed power choice or the network name as the person said it.
const tools = Object.freeze({
  "apps.close": { kind: "closeapp", from: "apps" },
  "process.end": { kind: "endprocess", from: "apps" },
  "recyclebin.empty": { kind: "emptybin", from: "bin" },
  "temp.clean": { kind: "cleantemp", from: "temp" },
  "power.sleep": { kind: "power", value: "sleep" },
  "power.restart": { kind: "power", value: "restart" },
  "power.shutdown": { kind: "power", value: "shutdown" },
  "power.signout": { kind: "power", value: "signout" },
  "power.cancel": { kind: "power", value: "cancel" },
  "network.forget_wifi": { kind: "forgetwifi", from: "name" },
});

// Whether a tool may ever be allowed without asking: a registered Tier 2
// tool that isn't noAllow. Checked again whenever the switch is read, so a
// hand-edited preferences file can't allow a restart.
function allowable(name) {
  if (typeof name !== "string" || !Object.hasOwn(tools, name)) return false;
  const tool = builtinRegistry.get(name);
  return !!tool && tool.tier === "2" && tool.noAllow !== true;
}

const identity = (text, values = {}) =>
  text.replace(/\{([a-z]+)\}/g, (token, key) =>
    Object.hasOwn(values, key) ? String(values[key]) : token,
  );
// Bytes as Windows Explorer says them, in decimal units.
function size(bytes) {
  const units = ["bytes", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit++;
  }
  const shown =
    unit === 0 || value >= 100
      ? Math.round(value)
      : Math.round(value * 10) / 10;
  return shown + " " + units[unit];
}

// `helper` is createTier2Helper(); `journal` is createJournal() (writes
// ahead; a journal that can't take the first entry changes nothing);
// `allowed()` lists the tools the person allowed without asking.
function createTier2({
  helper,
  journal,
  allowed = () => [],
  tr = identity,
  now = Date.now,
  registry = builtinRegistry,
}) {
  // Plans waiting for an answer, by id: { tool, value, words, expires,
  // approved }.
  const plans = new Map();
  let countdown;
  const refuse = (text) => ({ text, outcome: "refused" });
  const sweep = () => {
    for (const [id, plan] of plans) if (plan.expires <= now()) plans.delete(id);
  };

  // The words and frozen value of one call, read fresh from the helper.
  async function freeze(name, args, signal) {
    const tool = tools[name];
    if (tool.from === "apps") {
      const found = await helper.read("apps", { signal });
      if (!found)
        return refuse(
          tr("Aether couldn’t read that from Windows. Try again in a moment."),
        );
      const wanted = args.app.toLowerCase();
      const matches = found.apps.filter(
        (app) => app.name.toLowerCase() === wanted,
      );
      if (!matches.length)
        return refuse(
          tr("Aether doesn’t see an app called that with a window open."),
        );
      if (matches.length > 8)
        return refuse(tr("That’s more windows than Aether closes at once."));
      const app =
        matches.length === 1
          ? matches[0].name
          : tr("{app} ({count} windows)", {
              app: matches[0].name,
              count: matches.length,
            });
      return {
        value: matches.map((match) => match.token),
        name: matches[0].name,
        words:
          name === "apps.close"
            ? {
                title: tr("Close {app}?", { app }),
                details: tr(
                  "Aether asks it to close, as its close button does. It may ask you to save first.",
                ),
              }
            : {
                title: tr("End {app}?", { app }),
                details: tr("Its unsaved work is lost. This can’t be undone."),
              },
      };
    }
    if (tool.from === "bin") {
      const found = await helper.read("bin", { signal });
      if (!found)
        return refuse(
          tr("Aether couldn’t read that from Windows. Try again in a moment."),
        );
      if (!found.items) return refuse(tr("The Recycle Bin is already empty."));
      return {
        value: { items: found.items, bytes: found.bytes },
        words: {
          title: tr("Empty the Recycle Bin?"),
          details: tr(
            "{items} items, {size}. They’re deleted for good. This can’t be undone.",
            { items: found.items, size: size(found.bytes) },
          ),
        },
      };
    }
    if (tool.from === "temp") {
      const found = await helper.read("temp", { signal });
      if (!found)
        return refuse(
          tr("Aether couldn’t read that from Windows. Try again in a moment."),
        );
      // Final review 1, findings 2 and 3: the helper refuses a folder that
      // isn't the account's own temp folder, and a drive whose Recycle Bin
      // would delete for good.
      if (found.refused === "folder")
        return refuse(
          tr(
            "Aether cleans only your own Windows temp folder, and it couldn’t confirm that folder safely, so it changed nothing.",
          ),
        );
      if (found.refused === "bin")
        return refuse(
          tr(
            "The Recycle Bin is off for that drive, so the files would be deleted for good. Aether changed nothing.",
          ),
        );
      if (!found.items)
        return refuse(
          tr("There are no temporary files older than a day to clean."),
        );
      return {
        value: found.plan,
        words: {
          title: tr("Clean temporary files?"),
          details:
            typeof found.folder === "string"
              ? tr(
                  "{items} files older than a day, {size}, in {folder}, go to the Recycle Bin. Files in use are left.",
                  {
                    items: found.items,
                    size: size(found.bytes),
                    folder: found.folder,
                  },
                )
              : tr(
                  "{items} files older than a day, {size}, go to the Recycle Bin. Files in use are left.",
                  { items: found.items, size: size(found.bytes) },
                ),
        },
      };
    }
    if (tool.from === "name")
      return {
        value: args.name,
        words: {
          title: tr("Forget the saved Wi-Fi network “{name}”?", {
            name: args.name,
          }),
          details: tr(
            "Windows forgets its password too, and you’d need it to connect again. This can’t be undone.",
          ),
        },
      };
    const words = {
      sleep: {
        title: tr("Put your computer to sleep?"),
        details: tr("Your apps stay open."),
      },
      restart: {
        title: tr("Restart your computer in 1 minute?"),
        details: tr(
          "Save your work first. Say “cancel the restart” to stop it.",
        ),
      },
      shutdown: {
        title: tr("Shut down your computer in 1 minute?"),
        details: tr(
          "Save your work first. Say “cancel the shutdown” to stop it.",
        ),
      },
      signout: {
        title: tr("Sign out now?"),
        details: tr("Your apps close and unsaved work may be lost."),
      },
      cancel: {
        title: tr("Cancel the restart or shut down?"),
        details: "",
      },
    }[tool.value];
    return { value: tool.value, words };
  }

  // What came of it, in plain words.
  function result(name, plan, answer) {
    if (!answer)
      return {
        text: tr("Windows didn’t make that change. Aether didn’t try again."),
        outcome: "failed",
      };
    const { state, done, skipped } = answer;
    if (state === "elevated")
      return refuse(
        tr(
          "Aether is running as administrator, so it changes nothing on this computer. Start it normally and ask again.",
        ),
      );
    const tool = tools[name];
    const app = plan.name;
    if (tool.from === "apps") {
      if (state === "changed" || state === "refused")
        return {
          text: tr("{app} changed since you saw it, so Aether left it.", {
            app,
          }),
          outcome: "skipped",
        };
      if (state === "gone")
        return {
          text: tr("{app} had already closed.", { app }),
          outcome: "skipped",
        };
    }
    if (tool.from === "temp" && state === "removed")
      return {
        text: tr(
          "Aether removed {done} files, but Windows didn’t put all of them in the Recycle Bin. Some may be deleted for good.",
          { done },
        ),
        outcome: "done",
      };
    if (tool.from === "temp" && (state === "done" || state === "partly"))
      return {
        text: skipped
          ? tr(
              "{done} files went to the Recycle Bin. Aether left {skipped} that were in use or had changed.",
              { done, skipped },
            )
          : tr("{done} files went to the Recycle Bin.", { done }),
        outcome: "done",
      };
    if (state === "changed")
      return {
        text: tr(
          "That changed since you saw it, so Aether left it. Ask again to see it as it is now.",
        ),
        outcome: "skipped",
      };
    if (state === "missing")
      return {
        text: tr("Windows has no saved network with exactly that name."),
        outcome: "failed",
      };
    if (state !== "done" && state !== "partly")
      return {
        text: tr("Windows didn’t make that change. Aether didn’t try again."),
        outcome: "failed",
      };
    const text = {
      "apps.close": () => tr("Asked {app} to close.", { app }),
      "process.end": () => tr("{app} ended.", { app }),
      "recyclebin.empty": () => tr("The Recycle Bin is empty."),
      "power.sleep": () => tr("Your computer is going to sleep."),
      "power.restart": () =>
        tr(
          "Your computer restarts in 1 minute. Say “cancel the restart” to stop it.",
        ),
      "power.shutdown": () =>
        tr(
          "Your computer shuts down in 1 minute. Say “cancel the shutdown” to stop it.",
        ),
      "power.signout": () => tr("Signing out."),
      "power.cancel": () => tr("Cancelled. Your computer stays on."),
      "network.forget_wifi": () => tr("Windows forgot that network."),
    }[name]();
    return { text, outcome: "done" };
  }

  return {
    // A frozen plan for one Tier 2 call, or { text, outcome } when there is
    // nothing to ask about. `source` is "owner" or "model"; only the
    // person's own words can use the allow switch.
    async prepare(call, { source, signal } = {}) {
      if (!call || typeof call !== "object")
        return refuse(tr("That is not a change Aether can make."));
      const checked = registry.check(call.tool, call.args ?? {});
      if (
        !checked.ok ||
        checked.tier !== "2" ||
        !Object.hasOwn(tools, checked.name)
      )
        return refuse(tr("That is not a change Aether can make."));
      if (
        checked.name === "network.forget_wifi" &&
        !fits("forgetwifi", checked.args.name)
      )
        return refuse(tr("That is not a change Aether can make."));
      const self = await helper.read("self", { signal });
      if (signal?.aborted) return { text: null, outcome: "refused" };
      if (!self)
        return {
          text: tr(
            "Aether couldn’t read that from Windows. Try again in a moment.",
          ),
          outcome: "failed",
        };
      if (self.elevated)
        return refuse(
          tr(
            "Aether is running as administrator, so it changes nothing on this computer. Start it normally and ask again.",
          ),
        );
      const frozen = await freeze(checked.name, checked.args, signal);
      if (signal?.aborted) return { text: null, outcome: "refused" };
      if (frozen.outcome) return frozen;
      if (!fits(tools[checked.name].kind, frozen.value))
        return refuse(tr("That is not a change Aether can make."));
      sweep();
      const issued = now();
      // The approval id is the plan's hash, so it names exactly what was
      // shown (S2).
      const id = createHash("sha256")
        .update(
          JSON.stringify({
            tool: checked.name,
            value: frozen.value,
            issued,
            nonce: randomUUID(),
          }),
        )
        .digest("hex")
        .slice(0, 32);
      plans.set(id, {
        tool: checked.name,
        value: frozen.value,
        name: frozen.name,
        expires: issued + planLife,
        approved: false,
      });
      let list = [];
      try {
        list = allowed();
      } catch {}
      return {
        plan: id,
        ask: {
          ...frozen.words,
          yes: tr("Allow"),
          no: tr("Don’t change"),
        },
        allowable:
          source === "owner" &&
          Array.isArray(list) &&
          list.includes(checked.name) &&
          allowable(checked.name),
      };
    },
    // What one plan waiting for its answer is, from its own record: the
    // registry tool it was made for, the app's display name (apps only,
    // else null) and how many windows it covers. Never the tokens, a
    // path or the question's words. Null for anything else (AUTO-10).
    planned(id) {
      sweep();
      const plan = typeof id === "string" ? plans.get(id) : undefined;
      if (!plan || plan.approved) return null;
      return Object.freeze({
        tool: plan.tool,
        name: typeof plan.name === "string" ? plan.name : null,
        count: Array.isArray(plan.value) ? plan.value.length : 1,
      });
    },
    // Marks one plan approved. Main calls it only after the approval
    // window's own Allow, or for an allowable plan of the person's own.
    approve(id) {
      const plan = typeof id === "string" ? plans.get(id) : undefined;
      if (!plan || plan.approved || plan.expires <= now()) return false;
      plan.approved = true;
      return true;
    },
    // Runs an approved plan once. Anything else is refused.
    async perform(id, { signal } = {}) {
      const plan = typeof id === "string" ? plans.get(id) : undefined;
      if (plan && plan.expires <= now()) {
        plans.delete(id);
        return refuse(
          tr("That question expired, so nothing changed. Ask again."),
        );
      }
      if (!plan || !plan.approved)
        return refuse(tr("Nothing changed: that wasn’t approved."));
      plans.delete(id);
      const tool = tools[plan.tool];
      if (signal?.aborted) return { text: null, outcome: "refused" };
      let intent;
      try {
        intent = journal.intend({ tool: plan.tool, tier: 2 });
      } catch {
        return {
          text: tr(
            "Aether couldn’t note this change in its journal, so it changed nothing.",
          ),
          outcome: "failed",
        };
      }
      const answer = await helper.change(tool.kind, plan.value, { signal });
      // Final review 1, finding 4: remember Aether's own countdown so the
      // emergency stop can cancel it.
      if (
        (plan.tool === "power.restart" || plan.tool === "power.shutdown") &&
        answer?.state === "done"
      )
        countdown = now() + powerWait;
      else if (plan.tool === "power.cancel" && answer?.state === "done")
        countdown = undefined;
      const done =
        signal?.aborted && !answer
          ? { text: null, outcome: "refused" }
          : result(plan.tool, plan, answer);
      try {
        journal.finish(intent, { outcome: done.outcome, undoable: false });
      } catch {}
      return done;
    },
    // The emergency stop: cancels a restart or shut down Aether started in
    // the last minute (no question: it only undoes Aether's own change),
    // then forgets every plan and ends the helper.
    async stop() {
      const pending = countdown !== undefined && countdown > now();
      countdown = undefined;
      plans.clear();
      if (pending) {
        try {
          await helper.change("power", "cancel", {});
        } catch {}
      }
      helper.close();
    },
    // Forgets every plan (quit) and ends the helper.
    close() {
      plans.clear();
      helper.close();
    },
  };
}

// The person's own words for a Tier 2 operation, whole sentences only.
const notApp =
  /^(?:the |this |that |my |a |all |every)|^(?:window|windows|tab|tabs|it|everything|apps?)$/;
function asSaid(input) {
  return withoutCommandPrefix(
    input
      .trim()
      .replace(/[.!?]+$/, "")
      .trim()
      .replace(/\s+/g, " "),
  ).replace(/,? please$/i, "");
}
const appWords = [
  [/^(?:close|quit|exit) (.+)$/i, "apps.close"],
  [
    /^(?:force (?:quit|close) |end (?:the )?(?:process |task )?|kill )(.+)$/i,
    "process.end",
  ],
];
const fixed = [
  [/^empty (?:the |my )?recycle bin$/, "recyclebin.empty"],
  [
    /^(?:clean|clear|delete) (?:up )?(?:my |the )?(?:old )?temp(?:orary)? files$/,
    "temp.clean",
  ],
  [
    /^restart (?:my |the |this )?(?:computer|pc|laptop)$|^reboot (?:my |the |this )?(?:computer|pc|laptop)$/,
    "power.restart",
  ],
  [
    /^(?:shut down|turn off|power off) (?:my |the |this )?(?:computer|pc|laptop)$/,
    "power.shutdown",
  ],
  [
    /^(?:put (?:my |the |this )?(?:computer|pc|laptop) to sleep|sleep (?:my |the |this )?(?:computer|pc|laptop))$/,
    "power.sleep",
  ],
  [/^(?:sign out|log out|log off)(?: of windows)?$/, "power.signout"],
  [/^cancel (?:the )?(?:restart|shutdown|shut down)$/, "power.cancel"],
];
const forgetWords =
  /^forget (?:the |my )?(?:wi-?fi|wireless)(?: network)? (.+)$/i;
const hindiFixed = [
  [
    /^(?:computer|laptop|pc|कंप्यूटर|लैपटॉप) (?:restart karo|restart kar do|रीस्टार्ट करो|रीस्टार्ट कर दो)$/u,
    "power.restart",
  ],
  [
    /^(?:computer|laptop|pc|कंप्यूटर|लैपटॉप) (?:band karo|band kar do|shut down karo|बंद करो|बंद कर दो)$/u,
    "power.shutdown",
  ],
  [/^(?:recycle bin khali karo|रीसायकल बिन खाली करो)$/u, "recyclebin.empty"],
];
function tier2Words(input, language = "auto") {
  if (typeof input !== "string" || input.length > 200) return;
  const text = spoken(input.replaceAll("’", "'"));
  for (const [pattern, tool] of fixed)
    if (pattern.test(text)) return { tool, args: {} };
  const said = asSaid(input);
  let match;
  if ((match = forgetWords.exec(said)))
    return fits("forgetwifi", match[1])
      ? { tool: "network.forget_wifi", args: { name: match[1] } }
      : undefined;
  for (const [pattern, tool] of appWords)
    if ((match = pattern.exec(said))) {
      const app = match[1].trim();
      if (
        app.length > 64 ||
        notApp.test(app.toLowerCase()) ||
        /\band\b|[,;]/i.test(app) ||
        !/^[^\p{C}\p{Zl}\p{Zp}\\/:]+$/u.test(app)
      )
        return;
      return { tool, args: { app } };
    }
  if (hindiLanguage(language)) {
    const words = hindi(input);
    for (const [pattern, tool] of hindiFixed)
      if (pattern.test(words)) return { tool, args: {} };
  }
}

module.exports = { allowable, createTier2, planLife, size, tier2Words, tools };
