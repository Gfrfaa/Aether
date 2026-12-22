const { randomUUID } = require("node:crypto");
const {
  repeats,
  events,
  lateChoices,
  nextRun,
  latestDue,
  classify,
  approvalOf,
  needsReview,
  decide,
  powerOk,
  batteryLevel,
  EVENT_GAP,
  PROPOSAL_MS,
} = require("./schedule");

// Schedules (Phase 7D) over the local store: one timer to the next due time,
// the events main.js hears from Windows (wake, charger, Aether's own start
// at sign-in), and the person's own approvals. Only main.js holds this
// object, and only the person's typed request (shown back, then approved in
// Aether's own window) can add a schedule: no registry tool, model reply,
// screen, file or web text reaches propose() or approve().
//
// What it may start with nobody there is app/schedule.js classify(): only
// read-only, Tier 1 and named Tier 2 background tools. Everything else waits
// for the person's Run now, which hands the procedure back to main.js to run
// as the person's own request, with every review it always has.
//
// Where it is approved (Q28 b, slice A1): a schedule whose tools only read
// is approved with the task sheet's Schedule button (approve). Any other is
// approved only in the review window (confirm), apart from the bar: the
// task sheet is never offered it, approve() refuses it, and only exactly
// `true` from the window's own answer stores it. A time-out or a closed
// window is a no.

const timed = new Set(["once", "daily", "weekly"]);
const MAX_WAIT = 6 * 3600e3;

function createScheduler({
  store,
  registry,
  resolve,
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  power = async () => null,
  battery = () => undefined,
  run,
  notify = () => {},
  changed = () => {},
}) {
  let proposal = null;
  let timer = null;
  let ticking = null;
  let stopped = true;
  // In memory only: why a schedule waits or skipped, and the last answer of
  // a check (its words are never stored).
  const reasons = new Map();
  const answers = new Map();
  const running = new Set();

  const list = () => store.list("schedules");
  const get = (id) =>
    typeof id === "string" ? store.get("schedules", id) : undefined;
  const plan = (procedure) => {
    try {
      return resolve(procedure) ?? null;
    } catch {
      return null;
    }
  };
  const safely = (fn) => {
    try {
      fn();
    } catch {
      // Telling the person is best effort; it never changes a decision.
    }
  };
  const tell = (kind, schedule) => safely(() => notify(kind, schedule));
  const update = (id, patch) => store.update("schedules", id, patch);

  function arm() {
    if (timer) clearTimer(timer);
    timer = null;
    if (stopped) return;
    let soonest = null;
    for (const s of list()) {
      if (!s.enabled || !timed.has(s.repeat)) continue;
      const next = nextRun(s, s.lastDueAt ?? s.at - 1);
      if (next != null && (soonest == null || next < soonest)) soonest = next;
    }
    if (soonest == null) return;
    const wait = Math.min(MAX_WAIT, Math.max(0, soonest - now()));
    timer = setTimer(() => {
      timer = null;
      return tick();
    }, wait);
    timer?.unref?.();
  }

  // One schedule whose time or event has come.
  async function handle(s, due) {
    if (running.has(s.id)) return;
    const current = plan(s.procedure);
    const at = now();
    const verdict = decide({
      schedule: s,
      due,
      now: at,
      plan: current,
      registry,
    });
    if (verdict.act === "none") return;
    const patch = { lastRunAt: at };
    if (due != null) patch.lastDueAt = due;
    if (s.repeat === "once") patch.enabled = false;
    reasons.delete(s.id);
    if (verdict.act === "wait" || verdict.act === "missed") {
      reasons.set(s.id, verdict.reason);
      patch.lastOutcome = verdict.act === "wait" ? "waiting" : "missed";
      update(s.id, patch);
      tell(verdict.act === "wait" ? "waiting" : "missed", s);
      return;
    }
    running.add(s.id);
    try {
      let reading = null;
      try {
        reading = await power();
      } catch {
        reading = null;
      }
      if (!powerOk(reading, batteryLevel(battery()))) {
        reasons.set(s.id, "battery");
        update(s.id, { ...patch, lastOutcome: "skipped" });
        return;
      }
      update(s.id, patch);
      const outcome = await perform(s, current, verdict.reason === "late");
      tell(outcome, s);
    } finally {
      running.delete(s.id);
    }
  }
  async function perform(s, current, late) {
    let result;
    try {
      result = await run(s, current, { late });
    } catch {
      result = { ok: false };
    }
    const outcome = result?.ok === true ? "done" : "failed";
    if (typeof result?.answer === "string")
      answers.set(s.id, result.answer.slice(0, 400));
    else answers.delete(s.id);
    update(s.id, { lastOutcome: outcome, lastRunAt: now() });
    return outcome;
  }

  // Every timed schedule whose time has come since it was last dealt with.
  function tick() {
    if (ticking) return ticking;
    let finish;
    ticking = new Promise((resolve) => (finish = resolve));
    void (async () => {
      // Begins after `ticking` is set, so a tick asked for meanwhile waits
      // for this one instead of starting a second.
      await null;
      try {
        for (const s of list()) {
          if (!s.enabled || !timed.has(s.repeat)) continue;
          const due = latestDue(s, s.lastDueAt ?? s.at - 1, now());
          if (due != null) await handle(s, due);
        }
      } catch {
        // A store that can't be read leaves every schedule as it was.
      } finally {
        const done = finish;
        ticking = null;
        arm();
        safely(changed);
        done();
      }
    })();
    return ticking;
  }
  async function event(name) {
    if (!events.includes(name)) return;
    for (const s of list()) {
      if (!s.enabled || s.repeat !== name) continue;
      if (Number.isFinite(s.lastRunAt) && now() - s.lastRunAt < EVENT_GAP)
        continue;
      await handle(s, null);
    }
    safely(changed);
  }

  function proposalNow() {
    if (proposal && now() > proposal.expires) {
      proposal = null;
      asking = null;
    }
    return proposal;
  }
  // The proposal shown in the review window right now, if any.
  let asking = null;
  // Stores what was shown, once its hash still matches the procedure now.
  function keep(shown) {
    const current = plan(shown.procedure);
    if (
      !current ||
      approvalOf(current, shown.allow, registry) !== shown.approval ||
      needsReview(current, registry) !== shown.review ||
      shown.allow.some((name) => {
        const named = registry.get(name);
        return named?.tier !== "2" || named.noAllow === true;
      })
    ) {
      safely(changed);
      return { ok: false, reason: "changed" };
    }
    const added = store.add("schedules", {
      procedure: shown.procedure,
      repeat: shown.repeat,
      at: shown.at,
      enabled: true,
      late: shown.late,
      approval: shown.approval,
      allow: [...shown.allow],
    });
    arm();
    safely(changed);
    return added.ok
      ? { ok: true, id: added.id }
      : { ok: false, reason: added.reason };
  }
  function shape(parsed) {
    return (
      parsed &&
      typeof parsed === "object" &&
      !parsed.error &&
      typeof parsed.procedure === "string" &&
      repeats.includes(parsed.repeat) &&
      Number.isSafeInteger(parsed.at) &&
      parsed.at >= 0 &&
      lateChoices.includes(parsed.late) &&
      Array.isArray(parsed.allow) &&
      parsed.allow.length <= 10 &&
      parsed.allow.every((name) => typeof name === "string")
    );
  }

  return {
    // The person's typed request, read by app/schedule.js parse(). Shows
    // it back; stores nothing.
    propose(parsed) {
      if (!shape(parsed)) return { ok: false, reason: "words" };
      const current = plan(parsed.procedure);
      if (!current) return { ok: false, reason: "gone" };
      if (current.fields?.length) return { ok: false, reason: "inputs" };
      const allow = [...new Set(parsed.allow)];
      for (const name of allow) {
        const named = registry.get(name);
        if (
          !current.tools.includes(name) ||
          named?.tier !== "2" ||
          named.noAllow
        )
          return { ok: false, reason: "allow" };
      }
      const { mode, reason } = classify(current, { registry, allow });
      if (reason === "unknown") return { ok: false, reason: "unknown" };
      proposal = Object.freeze({
        id: randomUUID(),
        procedure: parsed.procedure,
        repeat: parsed.repeat,
        at: parsed.at,
        late: parsed.late,
        allow: Object.freeze(allow),
        approval: approvalOf(current, allow, registry),
        review: needsReview(current, registry),
        mode,
        reason,
        expires: now() + PROPOSAL_MS,
      });
      asking = null;
      safely(changed);
      return { ok: true, proposal };
    },
    // What the task sheet shows: only a read-only proposal, the one its
    // Schedule button may approve.
    proposal() {
      const shown = proposalNow();
      return shown && !shown.review ? shown : null;
    },
    // The person's Schedule button on what was shown back in the task sheet.
    // Never for a proposal that needs the review window.
    approve(id) {
      const shown = proposalNow();
      if (!shown || typeof id !== "string" || shown.id !== id)
        return { ok: false, reason: proposal ? "other" : "expired" };
      if (shown.review) return { ok: false, reason: "review" };
      proposal = null;
      return keep(shown);
    },
    // A proposal that needs the review window: `review(proposal)` shows it
    // there and resolves to the person's answer. Only exactly true stores
    // it; anything else, a throw or a time-out forgets it. One at a time.
    async confirm(id, review) {
      const shown = proposalNow();
      if (!shown || typeof id !== "string" || shown.id !== id)
        return { ok: false, reason: proposal ? "other" : "expired" };
      if (!shown.review || asking || typeof review !== "function")
        return { ok: false, reason: "other" };
      asking = shown;
      let answer = false;
      try {
        answer = await review(shown);
      } catch {
        answer = false;
      }
      const still = proposalNow() === shown && asking === shown;
      if (asking === shown) asking = null;
      if (!still) return { ok: false, reason: proposal ? "other" : "expired" };
      proposal = null;
      if (answer !== true) {
        safely(changed);
        return { ok: false, reason: "no" };
      }
      return keep(shown);
    },
    decline(id) {
      if (!proposal || proposal.id !== id) return { ok: false };
      proposal = null;
      asking = null;
      safely(changed);
      return { ok: true };
    },
    pause(id) {
      if (!get(id)) return { ok: false };
      const result = update(id, { enabled: false });
      arm();
      return result;
    },
    // Runs missed while it was paused don't count.
    resume(id) {
      if (!get(id)) return { ok: false };
      const result = update(id, { enabled: true, lastDueAt: now() });
      reasons.delete(id);
      arm();
      return result;
    },
    remove(id) {
      if (!get(id)) return { ok: false };
      reasons.delete(id);
      answers.delete(id);
      const result = store.remove("schedules", id);
      arm();
      return result;
    },
    // The person's Run now. A check that may run with nobody there runs
    // here; anything else goes back to main.js as the person's own request.
    runNow(id) {
      const s = get(id);
      if (!s || running.has(id)) return { ok: false };
      const current = plan(s.procedure);
      if (!current) return { ok: false, reason: "gone" };
      reasons.delete(id);
      const { mode } = classify(current, { registry, allow: s.allow || [] });
      if (
        mode === "auto" &&
        s.approval === approvalOf(current, s.allow || [], registry)
      ) {
        running.add(id);
        const done = perform(s, current, false).finally(() => {
          running.delete(id);
          safely(changed);
        });
        return { ok: true, done };
      }
      update(id, { lastOutcome: "ran", lastRunAt: now() });
      return { ok: true, handoff: { procedure: s.procedure } };
    },
    tick,
    event,
    start({ signIn = false } = {}) {
      stopped = false;
      arm();
      return tick().then(() => (signIn ? event("sign-in") : undefined));
    },
    stop() {
      stopped = true;
      if (timer) clearTimer(timer);
      timer = null;
    },
    rows() {
      return list().map((s) => ({
        id: s.id,
        procedure: s.procedure,
        repeat: s.repeat,
        at: s.at,
        enabled: s.enabled,
        late: s.late ?? "skip",
        next:
          s.enabled && timed.has(s.repeat)
            ? nextRun(s, s.lastDueAt ?? s.at - 1)
            : null,
        lastOutcome: s.lastOutcome ?? null,
        lastRunAt: s.lastRunAt ?? null,
        lastDueAt: s.lastDueAt ?? null,
        waiting: s.lastOutcome === "waiting" || s.lastOutcome === "missed",
        reason: reasons.get(s.id) ?? null,
        answer: answers.get(s.id) ?? null,
        running: running.has(s.id),
      }));
    },
  };
}

module.exports = { createScheduler };
