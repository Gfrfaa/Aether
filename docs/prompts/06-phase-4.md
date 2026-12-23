# Phase 4 · Plan, verify, recover: the gaps only

Planned by Claude/Fable on 2026-12-20, standing in for Codex. Follow the [standing rules](README.md), [claims](../COORDINATION.md), [brief §5, §15 and §16](00-project-brief.md), [DECISIONS.md](../../DECISIONS.md) D3 and D5, and the ASK rules in [PRODUCT.md](../../PRODUCT.md). The brief wins. Windows 11 only (D11). UI design is paused by the owner: this phase adds words and data to what the pill already shows, and draws no new screen.

**What matters most: 4A.** It closes the one exit criterion that is not met today, "no claim of success without evidence". 4B is next. 4C and 4D are useful only once Claude can see the screen (LAPTOP.md, the image probe), so they wait for that result if the 60% weekly budget is tight. Fix the two high findings in [REVIEW-phase-3cd.md](../overnight/REVIEW-phase-3cd.md) first.

## What exists and what does not

- **Exists (Phase 1B and 1C):** one record per request with objective, current step, finished steps, expected and observed words, outcome per step, permissions and budgets ([task.js](../../app/task.js)); verdicts from facts SkyFall reads itself ([verify.js](../../app/verify.js)); the decision after each step, with 2 replans per step and 20 rounds per task ([recovery.js](../../app/recovery.js)); the duplicate-input lock (D5), enforced for batches Claude proposed (Q3); a report of each batch for Claude's next round (`batchReport` in [main.js](../../app/main.js)); "Step n of m" on the pill ([ui-state.js](../../app/ui-state.js)); Carry on after a pause.
- **Missing, against brief §5:**
  1. **Evidence at the end.** `finish()` moves every task that is not paused to `COMPLETED` and the pill says Done, even when its steps ended `changed` or were never checked. Only the guard's own doubt changes the wording.
  2. **A plan the person can see.** The state sent to the bar has a count, not the steps, what each should achieve, what was observed, or that SkyFall is now trying another way.
  3. **Completion criteria** for the task as a whole, and a plan in Claude's own words. The reply schema has `answer` and `steps` only; `expected` is one of five fixed sentences per action.
  4. **Checkpoints.** Carry on starts a new record and tells the model "part of it may already be done". What was done, and what was uncertain, is lost.
  5. **Enforcement for other providers** (Q3), waiting for the owner.
- **Not planned here:** "available tools" in the record (there is one tool until Phase 6), tasks saved to disk (a new stored value, Phase 5), a wall-clock budget. See the end.

## Decisions for this phase

1. **Evidence is SkyFall's, never the model's.** Claude saying "done" is an answer, not proof. Only verdicts from `app/verify.js` count. A model's words never raise a verdict.
2. **Nothing new can act or approve.** Plans, criteria and history are display data. They never reach a shell, never become steps without `checkReply`, permissions and approval, and no channel from the bar to main is added.
3. **The record keeps its privacy rule.** No typed text, keys, coordinates, window titles, file paths or screen text in the record, the state or a log. Words from Claude are bounded, stripped of control characters and marked as its words where shown.
4. **No replay** (D5). A checkpoint never re-runs a step. Resuming always begins with a fresh observation, and an uncertain input step keeps its lock across the resume.
5. **No new stored value, dependency, permission or destination.** Everything stays in memory and ends with the task.

## 4A · Say only what the evidence supports (most important)

**Builds:** Sonnet for `app/task.js`, `app/ui-state.js` and tests; Opus for the `finish()` and `judge()` hunks in `app/main.js` (they sit beside the unverified-input notice and the approval flow). **Cost:** small to medium, one session.

**Files:** `app/task.js`, `app/main.js` (`finish()`, `judge()`, `noteShown`), `app/ui-state.js`, `app/i18n.js` (Korean and Chinese), PRODUCT.md (a new TASK rule group), `test/task.test.js`, `test/ui-state-wiring.test.js`.

**Behaviour.**

- `Task#evidence()`, pure: `{ acted, verified, changed, unverified, failed, interrupted, level }`, where `level` is `none` (no step sent input or opened anything), `confirmed` (every such step is `verified`), `partial` (some `changed`, none uncertain or failed) or `unconfirmed`. It is part of `snapshot()`.
- A new terminal reason, not a new state: a task that ends with `level` other than `confirmed` or `none` completes with the reason "Finished, but SkyFall couldn't confirm the result." `finish()` shows that sentence in place of Done, as the existing `done` result kind, and never adds "Done". A costly step that was not verified already pauses and asks (recovery rule 5); that stays.
- A reply that is only an answer (`level: none`) is unchanged.
- Spoken replies (SPEAK rules) say the same sentence the pill shows, never a stronger one.

**Failing tests first.** A task whose only input step is `changed` ends with the unconfirmed sentence, not Done. All `verified` ends Done. An answer with no steps is unchanged. A person's own quick command (not enforced, unrecorded steps) is unchanged. `evidence()` for every mix of outcomes. No test may assert Done for a `changed` or `unverified` input step afterwards; find and correct those that do, and list each in the report.

**Acceptance.** With fake drivers, no path shows or speaks Done unless every input step of the task was `verified`. `npm run check` and `xvfb-run -a npm run smoke` pass.

## 4B · The plan, the check and the retry in the state

**Builds:** Sonnet. The preload shape check is security-sensitive but small: one review round covers it. **Cost:** medium.

**Files:** `app/ui-state.js`, `app/preload.js` (`presentState`), `app/main.js` (`interfaceState()` only), `app/bar.js` (status text only), `app/i18n.js`, PRODUCT.md, `test/ui-state.test.js`, `test/preload.test.js`.

**Behaviour.**

- The `state` value gains `phase`: `planning`, `acting`, `checking` (task `VERIFYING`) or `retrying` (task `RECOVERING`, or a batch with `replanOf`), and `retry: { n, of }` from the replan budget.
- It gains `steps`: at most 20 entries, oldest first, each `{ n, action, expected, outcome, replaced }`. `action` is a known action name, `expected` one of the fixed sentences from `expectation()`, `outcome` a known verdict or absent while running, `replaced` true when a later step replanned it. Nothing else. This is the task's history of what was tried.
- The preload rejects the whole state when any entry has an unknown key, action or verdict, or text that is not one of the fixed sentences in the current language.
- **UI, minimal and with existing components only:** the pill's status line reads "Checking the result" while checking and "Trying another way · 1 of 2" while retrying, beside the existing Step n of m. The step list is delivered but not drawn. Drawing it needs a screen in `design/prototype.html` and the owner's yes (DESIGN.md), so it is deferred.

**Failing tests first.** `present()` for each phase; steps capped at 20; a replanned step is marked; typed text, coordinates and Claude's words never appear in the state (give the fake task a step with `text: "hunter2"` and assert the serialised state lacks it). The preload drops a state with an extra key or a free-text `expected`. The bar shows the two new status lines and nothing new otherwise.

**Acceptance.** The tests above; the state for a full run (plan, act, check, fail, retry, check, done) is asserted in one wiring test in order.

## 4C · Completion criteria and a plan in Claude's words

**Builds:** Opus (the Claude provider and its reply check). **Cost:** medium. **Wait for the laptop's image probe**: without a screenshot Claude may only open and wait, so a plan has little to say.

**Files:** `app/intelligence/claude-code.js` (`replySchema`, `checkReply`, `roundText`), `app/intelligence/claude-prompt.js`, `app/intelligence/claude-client.js`, `app/task.js`, SECURITY.md, PRODUCT.md.

**Behaviour.**

- Two optional reply fields: `plan` (up to 8 strings of up to 80 characters) and `doneWhen` (up to 200 characters). `checkReply` bounds them, strips control characters and refuses the reply if they have the wrong type. Absent is fine.
- The record keeps them as `plan` and `criteria`, replaced when a replan sends new ones. They go back to Claude only inside the existing untrusted `history`, never as instructions, and never to another provider or to disk.
- They change no verdict and no permission. `evidence()` (4A) still decides what the pill may say. Showing them waits for the same screen as the step list.

**Failing tests first.** Over-long, wrong-typed and control-character values; a `plan` that looks like JSON steps or a shell command stays text and produces no step; a reply without the fields behaves exactly as today; the prompt still passes the existing prompt-injection tests.

## 4D · Carry on from a checkpoint

**Builds:** Opus (it decides what input may follow an uncertain step). **Cost:** small to medium.

**Files:** `app/task.js`, `app/main.js` (the `next` handler's `carry`, `newTask`, `taskFor`), `app/recovery.js` only if `allow()` needs the parent, PRODUCT.md, `test/task.test.js`, `test/recovery.test.js`.

**Behaviour.** Carry on creates a task with `resumedFrom`: the paused task's finished steps (action, outcome, fingerprint; nothing else) and its spent rounds. The first round is always a fresh observation. `recovery.allow()` and `blocked()` refuse a step whose fingerprint matches an uncertain step of the parent, so pressing Carry on cannot make SkyFall repeat the click it could not confirm; the model must first look and may then propose a different step, which is reviewed as usual. Budgets carry over, so Carry on is not a way around 20 rounds. Retry (the person asking again in their own words) stays a new task.

**Failing tests first.** After an uncertain click and Carry on, the same click is refused and a different one is allowed only after an observation round. Rounds do not reset. A cancelled or finished parent cannot be resumed. Takeover during the resumed task stops it.

## 4E · Enforcement for every provider (owner's decision, Q3)

Not built until the owner answers [Q3](../overnight/QUESTIONS.md). The condition in its recommendation (the Windows helper reads the focused field) is now met in code and unverified on the laptop. When approved: Opus, one switch (`enforce` in `app/main.js`) and the tests in `test/windows-handover.test.js`, after LAPTOP.md shows typing is verified on real apps. Enabling it earlier would stop "type, then press Enter" for every other provider.

## Deferred to [TASKS.md](../../TASKS.md)

Drawing the step list, the plan and the criteria (needs a prototype screen and the owner); a wall-clock and input-step budget per task; tasks that survive a restart (Phase 5, a stored value); "available tools" in the record (Phase 6); checking `doneWhen` against the screen with a second model round; a verifier for clicks beyond "the screen changed".

## Checks for every subphase

```powershell
node scripts/check-lockfile.js
node --test test/task.test.js test/recovery.test.js test/verify.test.js test/ui-state.test.js test/ui-state-wiring.test.js test/preload.test.js test/approval.test.js test/emergency.test.js
npm run check
npm run smoke
```

One review round by the planner per subphase, against this file and the standing rules. No second round. Each report names what was run, what was not, and what only the laptop can show.
