// The bar's client for Claude (Level 3). It speaks the same contract as the
// other clients in main.js: ask(), audio(), interrupt(), close(), fail().
// Claude only proposes. Every step it returns goes through the same act()
// callback as any other model's, so validation, the input guard, approvals
// and takeover checks all apply. Nothing it writes reaches a shell.
//
// Speech is turned into text on this computer, as with the local models, so
// sound never goes to Claude or anywhere else.
const { LocalCommands, validate } = require("../commands");
const { complete } = require("../complete");
const { Speech, noTranscript, onlySound } = require("../speech");
const { ready, transcribe } = require("../local-services");
const { errors, ProviderError } = require("./provider");
const { blindActions } = require("./claude-prompt");
const { Roles, RoleError, needsPlanner } = require("../roles");
const { chooseTier } = require("../model-choice");
const { looksPrivate, lookupCommand } = require("../lookup");
const { batchKey, createLookAhead, kindOf, whyNot } = require("../lookahead");

// What a look-ahead draft (D19) is told the current batch will have done.
// Only an assumption: the draft is thrown away unless it comes true.
const assumedWords =
  "Not yet observed: this assumes every step above does what it expects.";

// What Claude can do while it can't see the screen, in the person's words.
const blindNote =
  "Claude can’t see your screen yet. It can answer and open apps or folders, nothing else.";

// The cap on reasoning rounds for one request (DECISIONS.md D5).
const maxRounds = 20;

const image = (frame) =>
  typeof frame === "string" &&
  frame.startsWith("data:image/") &&
  frame.includes(",");

// When the limit resets.
function resetTime(value) {
  const at = new Date(value);
  if (!value || Number.isNaN(at.getTime())) return "";
  const today = new Date().toDateString() === at.toDateString();
  return today
    ? at.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" })
    : at.toLocaleString("en", {
        weekday: "short",
        hour: "numeric",
        minute: "2-digit",
      });
}

// Why a question wasn't looked up (D30, app/lookup.js).
const privateLookup =
  "Aether didn’t search the web. The question has something in it that looks private, such as a password, an email address or a long number. Ask again without it.";

// Each provider error, in plain words. Cancelled says nothing: whoever
// cancelled already knows.
function message(error, tr) {
  switch (error?.code) {
    case errors.cancelled:
      return "";
    case errors.notInstalled:
      return tr(
        "Claude Code isn’t installed on this computer. Install it, then choose Claude again. Quick commands still work.",
      );
    case errors.notSignedIn:
      return tr(
        "Claude Code isn’t signed in. Connect Claude in Settings. Quick commands still work.",
      );
    case errors.otherSignIn:
      return tr(
        "Claude Code is signed in another way, not with your Claude subscription, so Aether didn’t use it.",
      );
    case errors.limitReached: {
      const time = resetTime(error.detail?.resetsAt) || error.detail?.resets;
      return time
        ? tr(
            "You’ve reached your Claude plan’s limit until {time}. Quick commands still work.",
            { time },
          )
        : tr(
            "You’ve reached your Claude plan’s limit for now. Quick commands still work.",
          );
    }
    case errors.offline:
      return tr("Claude can’t be reached. Check your network connection.");
    case errors.timeout:
      return tr("Claude didn’t answer in time. Nothing was done.");
    case errors.crashed:
      // An option it doesn't know, such as --effort (D29).
      if (error.detail?.reason === "oldVersion")
        return tr(
          "This version of Claude Code is too old for Aether. Update Claude Code, then ask again. Nothing was done.",
        );
      return tr("Claude Code stopped unexpectedly. Nothing was done.");
    case errors.unavailable:
      if (error.detail?.reason === "slow")
        return tr(
          "Claude Code took too long to answer. This computer may be busy. Try again.",
        );
      if (error.detail?.reason === "start")
        return tr("Claude Code couldn’t start. Check Claude in Settings.");
      if (error.detail?.reason === "account")
        return tr(
          "Claude reports a problem with your account or its billing. Check it on claude.ai.",
        );
      return tr("Claude is busy or having a problem right now. Try later.");
    case errors.badReply:
      if (error.detail?.reason === "blind")
        return tr(
          "Claude can’t act on the screen until it can see it. It can answer and open apps or folders. Nothing was done.",
        );
      if (error.detail?.reason === "maxTurns")
        return tr(
          "Claude didn’t finish in the turns Aether allows. Nothing was done. Try a shorter question.",
        );
      return tr(
        "Claude’s answer couldn’t be used: {why}. Aether ignored that answer.",
        { why: refusalOf(error).why },
      );
    case errors.unsafe:
      return tr(
        "Claude Code started in a way Aether doesn’t allow, so Aether stopped it.",
      );
    case errors.disconnected:
      return tr("Aether isn’t using Claude. Connect it again in Settings.");
    case errors.badRequest:
      if (error.detail?.reason === "lookup") return tr(privateLookup);
      return tr(
        "That request is too long to send to Claude. Nothing was sent.",
      );
    default:
      return tr("Claude couldn’t answer. Nothing was done.");
  }
}

// Why Aether refused a reply, in fixed words: `tell` for Claude, `why` for the
// person. Never anything the reply said.
const refusals = [
  [
    /^Unsupported app$/,
    "Aether found no app with exactly that name. Say so in answer and ask for its full name, with no steps. For a website, open a browser from the list, press primary+l, type the address and press enter",
    "it tried to open an app Aether couldn’t find by that name",
  ],
  [
    /^Unsupported shortcut$/,
    "that key isn't supported. press takes one key or one shortcut, such as enter, tab, escape, space, pagedown, an arrow or primary+l",
    "it used a key Aether can’t press",
  ],
  [
    /position or a target, not both/,
    "a click has either x and y or a target, never both",
    "a click had two different targets",
  ],
  [
    /^A plan over|^Expected 1/,
    "send at most 8 steps, or describe every step as the instructions say",
    "it had too many steps at once",
  ],
  [
    /scroll amount|^Invalid dy$/,
    "scroll needs dy, a whole number from -3000 to 3000",
    "a scroll had no usable distance",
  ],
  [
    /effect$/,
    "every step needs an effect from the schema",
    "a step didn’t say what it would cause",
  ],
  [
    /^(?:Device|Server) (?:and steps|change|call)$/,
    "a device change or a server tool comes alone, with no steps",
    "it mixed two kinds of action",
  ],
  [
    /^Lookup refused$/,
    "lookup can't be used for this request. Answer from what you know, and say what you aren't sure of",
    "it asked for a web search that isn’t allowed here",
  ],
  [
    /^Lookup/,
    "lookup is one short question of at most 200 characters and comes alone, with no steps, device or mcp",
    "it asked for a web search in the wrong way",
  ],
  [/^empty$/, "it had no answer and no steps", "it was empty"],
];
function refusalOf(error) {
  const reason = String(error?.detail?.reason ?? "");
  const [, tell, why] = refusals.find(([pattern]) => pattern.test(reason)) ?? [
    null,
    "it didn't fit the schema. Use only its fields, with values in range",
    "it wasn’t in the form Aether needs",
  ];
  const step = error?.detail?.step;
  return { tell: (Number.isInteger(step) ? `Step ${step}: ` : "") + tell, why };
}
// How often in one request Claude is told why a reply was refused and asked
// again (AI-16). Nothing in a refused reply ever ran, so nothing is repeated.
const maxCorrections = 2;

class ClaudeClient {
  // callbacks are main.js's, plus `claude`: the ClaudeCode provider.
  constructor(_, callbacks, request = fetch) {
    Object.assign(this, callbacks);
    this.tr ??= (text, values) =>
      text.replace(/\{(\w+)\}/g, (gap, name) => values?.[name] ?? gap);
    this.shortcuts ??= new LocalCommands();
    // Per kind of task, how often look-ahead drafts were used (D19). main.js
    // passes one for the whole session; counts only.
    this.lookahead ??= createLookAhead();
    // Raised by every interrupt, so a draft from before one is never used.
    this.turn = 0;
    this.request = request;
    this.rate = 16000;
    this.speech = new Speech(
      // Only words get here (VOICE-18), so a sound doesn't end a request at
      // work (D32). Words are “stop” or a new request, which takes its place
      // and may use the spare (D18).
      () => {
        this.interrupt({ next: true });
        this.status("Listening…");
      },
      (audio, pending) => {
        // The utterance is over: push-to-talk closes the microphone now.
        this.ended?.();
        return this.ask(null, audio, pending);
      },
      this.prepare,
      this.rate,
    );
    this.speech.useLocalTranscription(
      (audio, signal, enough) =>
        transcribe(audio, this.request, signal, this.tr, enough),
      this.partial && ((text) => this.round || this.partial(text)),
      (text) => complete(text, this.shortcuts),
      // With a request at work, a Whisper that failed ends nothing either.
      (error) => !(error && this.round) && onlySound(this, error),
    );
  }
  voiceReady() {
    return ready("whisper", this.request);
  }
  audio(bytes) {
    if (this.closed) return;
    this.speech.push(bytes);
  }
  // What was heard can still be a local command. Only the rest goes on.
  async heard(audio, signal, pending) {
    this.arm();
    this.status("Transcribing locally…");
    const text = await this.speech.transcript(audio, signal, pending);
    if (signal.aborted) return { handled: true };
    if (!text) {
      noTranscript(this);
      return { handled: true };
    }
    this.partial?.(text);
    const workflow = this.workflow?.(text);
    if (workflow) {
      const result = await workflow;
      if (!signal.aborted) this.done(result);
      return { handled: true };
    }
    const numbered = this.numbers?.(text);
    if (numbered) {
      const result = await numbered;
      if (!signal.aborted) this.done(result);
      return { handled: true };
    }
    const step = this.shortcuts.match(text);
    if (step) {
      const result = await this.act(validate([step]), true);
      if (signal.aborted) return { handled: true };
      this.shortcuts.completed(step);
      this.done(result || "Done · " + text);
      return { handled: true };
    }
    if (this.point && (await this.point(text))) {
      if (!signal.aborted) this.done("Marked");
      return { handled: true };
    }
    return { text };
  }
  // `newest` is only what the person said last, when `text` brings along what
  // it was joined to (SORT-2): how big the new request is.
  async ask(text, audio, pending, newest) {
    if (this.closed) return;
    this.round?.abort();
    const round = (this.round = pending?.controller ?? new AbortController());
    const { signal } = round;
    // Whether steps of this request were handed out, so that an error never says
    // nothing was done, and the way on is Carry on instead of the whole again.
    let ran = false;
    const said = (error) => {
      const words = message(error, this.tr);
      return ran && words
        ? "Paused · " +
            words.replace(" Nothing was done.", "") +
            " " +
            this.tr("Some steps were already done.")
        : words;
    };
    // This request's look-ahead draft (D19), if one is out.
    let draft = null;
    const throwAway = async () => {
      const held = draft;
      draft = null;
      if (!held) return;
      held.controller.abort();
      this.lookahead.record(held.kind, false);
      // Its request has ended before anything else is asked.
      await held.promise.catch(() => {});
    };
    try {
      if (audio) {
        const heard = await this.heard(audio, signal, pending);
        if (heard.handled || signal.aborted) return;
        text = heard.text;
      }
      let sees = await this.maySee(signal);
      if (signal.aborted) return;
      const history = [];
      // The reply rule and the person's saved instructions, the same text the
      // other providers put in their system prompt.
      const preferences =
        typeof this.preferences === "string" && this.preferences.trim()
          ? this.preferences
          : undefined;
      // Skills the person added that fit this request (K2, SKILL-10), read
      // once for the whole request. Their words are untrusted data in their
      // own field; a lookup that fails sends none.
      let skills;
      try {
        const found = this.skills?.(text);
        if (Array.isArray(found) && found.length) skills = found;
      } catch {
        skills = undefined;
      }
      // The person's own notes that fit this request (M2, MEMORY-8), read
      // once: at most 5, never a private one, none while notes are off.
      // Untrusted data in their own field; a lookup that fails sends none.
      let notes;
      try {
        // Without Aether's own report of the steps before a pause.
        const found = this.notes?.(this.personWords?.(text) ?? text);
        if (
          Array.isArray(found) &&
          found.length &&
          found.every((note) => typeof note === "string")
        )
          notes = found.slice();
      } catch {
        notes = undefined;
      }
      // What the person wrote about themselves (MEMORY-11), the same way.
      let about;
      try {
        about = this.about?.() || undefined;
      } catch {
        about = undefined;
      }
      // What a message of the chat window brings along (CHAT-11): pasted text
      // and Claude's last answer there, or null. Untrusted data in their own
      // fields, so the task has read outside text from its first round.
      const brought = this.brought?.() ?? null;
      // Roles (Phase 7C, app/roles.js): separate requests inside this one,
      // one at a time, under the task's budgets. Only a provider that can
      // ask them gets them.
      const roles =
        this.claude.roles === true
          ? new Roles({
              provider: this.claude,
              charge: () => (this.charge ? this.charge() : true),
              onRole: (name) => this.roleWorking?.(name),
              cache: (this.roleCache ??= new Map()),
            })
          : null;
      // The person asked for a search in so many words (D30): the usual round
      // is skipped, and nothing is captured.
      const wanted =
        roles && this.lookUp?.(true) === true ? lookupCommand(text) : null;
      const search = (question) =>
        this.search(question, { roles, objective: text, preferences, signal });
      if (wanted) return await search(wanted);
      let outline = null;
      // A pasted request gets no outline: the planner reads it as typed words.
      if (roles && !brought?.requestPasted && needsPlanner(newest ?? text)) {
        this.status(this.tr("Planning…"));
        try {
          outline = await roles.plan(
            { objective: text, preferences },
            {
              signal,
              tier: chooseTier({ choice: this.brainTier }),
            },
          );
        } catch (error) {
          if (signal.aborted) return;
          // An outline is only a help: one that can't be used is dropped.
          const unusable =
            (error instanceof ProviderError &&
              error.code === errors.badReply) ||
            (error instanceof RoleError && error.code === "reply");
          if (!unusable) throw error;
        }
        if (signal.aborted) return;
      }
      const ask = (input, options) =>
        roles
          ? roles.ask("doer", input, options)
          : this.claude.request(input, options);
      // The step Claude's next batch replaces, after recovery asked for a
      // different approach (DECISIONS.md D5).
      let replanOf = null;
      // Plans of this task that needed a replan: after two, Smart answers
      // whatever the mode (D17, D29).
      let failedPlans = 0;
      const tierNow = () => chooseTier({ choice: this.brainTier, failedPlans });
      // A look-ahead draft's reply that came true, used as this round's
      // reply. It still goes through every check below like any other.
      let carried = null;
      let batchEnded = null;
      let corrections = 0;
      for (let i = 0; i < maxRounds; i++) {
        this.arm();
        // Turned off since: words only for the rest of this request.
        if (sees) sees = await this.maySee(signal);
        if (signal.aborted) return;
        let screenshot, hints;
        let lookup = false;
        let reply;
        const prepaid = carried !== null;
        if (carried) {
          reply = carried;
          carried = null;
        } else {
          if (sees) {
            // The brain gets ready while the window is captured (D19).
            this.claude.warm?.({ tier: tierNow() })?.catch?.(() => {});
            this.status("Looking…");
            const frame = await this.frame();
            if (signal.aborted) return;
            if (!image(frame)) throw Error(this.tr("Missing screen image."));
            // Names of controls only under shareControls, decided by observe.
            hints = (this.observe && (await this.observe(frame))) || "";
            if (signal.aborted) return;
            screenshot = frame;
            // Turned off while it was taken: it stays here, uncounted, and
            // so do the names read from it.
            sees = await this.maySee(signal);
            if (signal.aborted) return;
            if (!sees) screenshot = hints = undefined;
            this.status("Thinking…");
          } else {
            // Nothing is captured, so the bar stays in view with Stop.
            this.status(i ? "Thinking…" : this.tr(blindNote));
          }
          // Counted on the task as it goes (LV2), whatever Claude answers.
          if (screenshot) this.screenshotSent?.();
          let streamed = "";
          const mcpTools = this.mcpTools?.();
          // D30: whether this reply may ask for one web search. Never with
          // words in it from a skill or a program someone else wrote.
          lookup =
            !!roles && !skills && !mcpTools?.length && this.lookUp?.() === true;
          try {
            reply = await ask(
              {
                objective: text,
                // Only steps and what came of them. Never an earlier screenshot.
                history: history.slice(),
                hints: hints || undefined,
                preferences,
                ...(outline ? { outline } : {}),
                ...(skills ? { skills } : {}),
                ...(notes ? { notes } : {}),
                ...(about ? { about } : {}),
                ...brought,
                // Phase 6: the tools of programs the person added, if any.
                ...(mcpTools ? { mcpTools } : {}),
                lookup,
                screenshot,
              },
              {
                signal,
                tier: tierNow(),
                onText: (delta) => {
                  if (signal.aborted || typeof delta !== "string") return;
                  streamed += delta;
                  this.status(streamed);
                },
              },
            );
          } catch (error) {
            // Refused as a whole, so nothing in it ran: Claude hears why, in
            // Aether's fixed words, and plans again from a new look.
            const again =
              error instanceof ProviderError &&
              error.code === errors.badReply &&
              error.detail?.reason !== "blind" &&
              corrections < maxCorrections;
            if (signal.aborted || !again) throw error;
            corrections++;
            history.push({
              steps: [],
              observed:
                "Aether refused your last reply and did nothing in it. " +
                refusalOf(error).tell +
                ". Reply again.",
            });
            if (this.charge && this.charge() === false) break;
            continue;
          }
          screenshot = undefined;
        }
        if (signal.aborted) return;
        const { answer = "", steps = [] } = reply || {};
        // D30: one web search, whose answer ends this request. The switch is
        // asked again: it may have changed since.
        if (reply?.lookup) {
          if (steps.length || !lookup || this.lookUp?.() !== true)
            throw new ProviderError(errors.badReply, "Lookup", {
              reason: "Lookup refused",
            });
          return await search(reply.lookup);
        }
        const blind = reply?.sawScreen !== true;
        // DM2b: one device change, checked by the provider and again by
        // Aether's device code, which asks per QUESTIONS.md Q8. The task
        // has read outside text once Claude saw the screen, controls or an
        // earlier round's results. Only Aether's own words are shown.
        const device = Array.isArray(reply?.device) ? reply.device : [];
        if (device.length) {
          if (steps.length || device.length > 1 || !this.device)
            throw new ProviderError(errors.badReply, "Device change");
          const said = await this.device(device[0], {
            tainted: !blind || history.length > 0 || !!hints || !!brought,
          });
          if (signal.aborted) return;
          this.done(typeof said === "string" ? said : this.tr("Stopped."));
          return;
        }
        // Phase 6 (K5): one call of a server tool, checked by the provider
        // and again by app/mcp, which asks the person first. What the tool
        // answers is shown with Aether's own words and goes nowhere else:
        // not to Claude, the bar's words or any approval.
        const mcp = Array.isArray(reply?.mcp) ? reply.mcp : [];
        if (mcp.length) {
          if (steps.length || device.length || mcp.length > 1 || !this.mcp)
            throw new ProviderError(errors.badReply, "Server call");
          const said = await this.mcp(mcp[0]);
          if (signal.aborted) return;
          this.done(typeof said === "string" ? said : this.tr("Stopped."));
          return;
        }
        if (!Array.isArray(steps) || !steps.length) {
          if (typeof answer !== "string" || !answer.trim())
            throw new ProviderError(errors.badReply, "Empty answer");
          // The first time, the person is told plainly what Claude can't
          // do yet, after Claude's own words.
          if (blind && !this.toldBlind) {
            this.toldBlind = true;
            this.done(answer.trim() + "\n\n" + this.tr(blindNote), {
              answer: true,
            });
            return;
          }
          this.done(answer.trim(), { answer: true });
          return;
        }
        // Checked again here: without the screen only open and wait.
        if (blind && steps.some((step) => !blindActions.includes(step?.action)))
          throw new ProviderError(errors.badReply, "Blind steps", {
            reason: "blind",
          });
        // The provider checked them already. Checked again here, because
        // only checked steps ever reach act().
        let checked;
        try {
          // A plan of up to 20 described steps (LV2, Q23).
          checked = validate(steps, { plan: true });
        } catch {
          throw new ProviderError(errors.badReply, "Steps failed validate()");
        }
        // While the hands run, at most one draft of the next batch (D19).
        // Without one, the next round's process starts meanwhile (D18).
        draft = this.startDraft({
          ask,
          sees,
          signal,
          checked,
          tier: tierNow(),
          input: {
            objective: text,
            history: [
              ...history,
              { steps: checked, observed: assumedWords },
            ].slice(),
            preferences,
            ...(outline ? { outline } : {}),
            ...(skills ? { skills } : {}),
            ...(notes ? { notes } : {}),
            ...(about ? { about } : {}),
            ...brought,
          },
        });
        if (!draft) this.claude.warm?.({ tier: tierNow() })?.catch?.(() => {});
        if (batchEnded !== null)
          this.measure?.(
            prepaid ? "lookahead.gap.draft" : "lookahead.gap.fresh",
            Date.now() - batchEnded,
          );
        const result = await this.act(checked, false, {
          plan: true,
          ...(replanOf != null ? { replanOf } : {}),
        });
        batchEnded = Date.now();
        ran ||= checked.some(
          ({ action }) => !["wait", "label", "box", "line"].includes(action),
        );
        if (signal.aborted) return;
        // What recovery (app/recovery.js) says about the batch's last step.
        // Without a judge, every batch goes on to the next round.
        const decision = (this.judge && (await this.judge())) || {
          action: "continue",
        };
        if (signal.aborted) return;
        // The window in front once the batch was judged: the state a draft
        // assumed (a handle from main.js, never text from the screen).
        const stateAtJudge = draft ? this.stateKey?.() : undefined;
        replanOf = null;
        // What happened to each step, in Aether's own words (main.js):
        // which ran, which didn't, and which couldn't be checked. Without
        // it, as before.
        const report =
          typeof decision.report === "string" ? decision.report.trim() : "";
        const said = typeof result === "string" ? result.trim() : "";
        let observed = report
          ? [said, report].filter(Boolean).join(" ")
          : said
            ? result
            : "Performed. Aether saw no problem.";
        // Every step of the plan ran and Aether itself confirmed each one
        // (main.js judge()): Claude's answer stands, with no second round.
        if (
          decision.verified === true &&
          decision.action === "done" &&
          typeof answer === "string" &&
          answer.trim()
        ) {
          this.done(answer.trim(), { answer: true });
          return;
        }
        switch (decision.action) {
          // A step that may have had consequences, or input nobody could
          // confirm: Claude isn't asked for another round on a screen nobody
          // understands. main.js's finish() shows the "Did that work?"
          // notice instead of these words.
          case "ask": {
            const words = typeof answer === "string" && answer.trim();
            this.done(
              words || (typeof result === "string" && result.trim()) || "Done",
              words ? { answer: true } : undefined,
            );
            return;
          }
          case "stop":
            this.done(this.tr("Stopped."));
            return;
          case "fail":
            throw Error(this.tr("Aether tried other ways and stopped."));
          case "replan":
            failedPlans++;
            replanOf = decision.replanOf ?? null;
            observed +=
              " The last step did not do what was expected" +
              (decision.reason ? ` (${decision.reason})` : "") +
              ". Aether will not repeat it. Choose a different approach: do not send the same input again.";
            break;
        }
        history.push({ steps: checked, observed });
        // The draft is used only if it came true; otherwise it is thrown
        // away and Claude plans from a fresh observation.
        // Checked when the batch is judged and again once the draft has
        // arrived: a change while waiting for it throws it away too.
        const cameTrue = (held) =>
          !signal.aborted &&
          !whyNot(held, {
            key: batchKey(checked),
            generation: this.turn,
            decision,
            stateAtJudge,
            stateNow: this.stateKey?.(),
          });
        if (draft && !cameTrue(draft)) await throwAway();
        else if (draft) {
          const held = draft;
          const drafted = await held.promise.catch(() => null);
          if (signal.aborted) return;
          if (drafted && cameTrue(held)) {
            draft = null;
            this.lookahead.record(held.kind, true);
            carried = drafted;
          } else await throwAway();
        }
        // One reasoning round spent on the task (20 at most). A used draft
        // spent its round when it was asked.
        if (!prepaid && this.charge && this.charge() === false) break;
      }
      throw Error(
        this.tr(
          "Paused · Claude took 20 rounds without finishing. Ask to carry on.",
        ),
      );
    } catch (error) {
      if (signal.aborted) return;
      // A role budget ran out: the task stops with Aether's own words.
      if (error instanceof RoleError) return this.fail(this.tr(error.message));
      if (error instanceof ProviderError) {
        if (error.code === errors.cancelled) return;
        if (error.code === errors.limitReached)
          this.limited?.(error.detail?.resetsAt);
        return this.fail(said(error));
      }
      this.fail(error?.message || said(null));
    } finally {
      // A draft never outlives its task's request.
      await throwAway();
      if (this.round === round) this.round = null;
    }
  }
  // One web search (D30, SEARCH-1 to SEARCH-12). Its answer is shown and goes
  // nowhere else: not to a later round, a step, a note or an approval.
  async search(question, { roles, objective, preferences, signal }) {
    // Without what Aether adds to a request that is carried on.
    objective = this.personWords?.(objective) ?? objective;
    // The search gets the whole request, so that is checked as well.
    if (looksPrivate(question) || looksPrivate(objective))
      return this.done(this.tr(privateLookup));
    this.status(this.tr("Searching the web…"));
    const { answer, sources, searched } = await roles.ask(
      "researcher",
      { objective, lookup: question, preferences },
      { signal, tier: chooseTier({ choice: this.brainTier }) },
    );
    if (signal.aborted) return;
    this.done(
      searched && sources.length
        ? answer +
            "\n\n" +
            this.tr("Sources: {names}", { names: sources.join(", ") })
        : answer,
      {
        note: this.tr(
          searched
            ? "From a web search."
            : "Claude answered without searching the web.",
        ),
        // The chat keeps an answer from the web out of later tasks.
        web: searched,
      },
    );
  }
  // One look-ahead draft (D19), or null. Only when look-ahead is on, this
  // kind of task still keeps more than half its drafts, and the task has a
  // round to spend: a draft costs a request like any other. No screenshot
  // and no controls go with it.
  // While screenshots go to Claude there is none: a draft can't see the
  // screen its batch will leave, and Claude plans from a fresh one.
  startDraft({ ask, sees, signal, checked, tier, input }) {
    if (this.lookAhead !== true || sees || signal.aborted) return null;
    const kind = kindOf(checked);
    if (!this.lookahead.allowed(kind)) return null;
    if (this.charge && this.charge() === false) return null;
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener("abort", abort, { once: true });
    const promise = ask(input, { signal: controller.signal, tier }).finally(
      () => signal.removeEventListener("abort", abort),
    );
    promise.catch(() => {});
    return {
      controller,
      promise,
      kind,
      key: batchKey(checked),
      generation: this.turn,
    };
  }
  // Only once the owner's probe has shown that an image reaches Claude is a
  // screenshot taken at all. Until then nothing is captured. The sign-in
  // check answers it, and request() reuses that check's answer.
  async maySee(signal) {
    await this.claude.requireReady?.({ signal });
    return this.claude.imageVerified === true;
  }
  // Stop and takeover, which end the waiting spare too, unless the caller
  // says a new request is next: that one keeps the spare to use it.
  interrupt({ next = false } = {}) {
    this.turn++;
    this.round?.abort();
    this.speech.reset();
    this.claude.cancel({ keepSpare: next === true });
    this.cancel?.();
  }
  close() {
    this.closed = true;
    this.round?.abort();
    this.speech.reset();
    this.claude.cancel();
  }
  fail(message) {
    if (this.closed) return;
    this.close();
    this.error(message);
  }
}

module.exports = {
  ClaudeClient,
  message,
  maxRounds,
  resetTime,
};
