# Review · Phase 3C push-to-talk and 3D languages and voices

Reviewer: Claude/Fable, standing in for Codex, 2026-12-20. Commits `94d8e11..c59723f` on `claude/clever-bell-vd6zqr` (3C code is `7c9bf88`..`81f94cf`, 3D is `9167e6d`..`a9d8c33`), read against [05-phase-3.md](../prompts/05-phase-3.md), the [standing rules](../prompts/README.md), AGENTS.md, SECURITY.md and PRODUCT.md (VOICE-11 to 14, SPEAK-8, ASK). One round. No code was changed.

**Verdict.** The consent and isolation parts are sound. A press or the bar's `talk` message cannot approve, answer or type: `pressed()` returns `ignore` while a question is open, the `talk` channel carries no data (the preload drops every argument) and is sender-checked, the key has no default, clashes with the open and stop keys are refused in any modifier order, and `will-quit` lets go of every global shortcut. Voice choice adds no channel and only local voices are used. What is wrong is behaviour: the main push-to-talk path gives no spoken reply (finding 1), and the microphone does not close in two ordinary cases although VOICE-12 says it does (findings 2 and 3). Fix 1 and 2 before the laptop checks; LAPTOP.md row 14 will fail on 2 as written.

Counts: 0 critical, 2 high, 3 medium, 4 low.

Checked by running: nine test files for these subphases (165 pass), a probe against `test/fixtures/main-harness.js` for findings 1 and 3, and a probe against `app/speak.js` for finding 4. Results are quoted. `npm run check` and the smoke test were not re-run by the reviewer.

## High

### 1. A request sent with push-to-talk is never answered aloud in the default mode

- **Where:** `app/main.js:3988` (`talkSend()` sets `voice = false`), `app/main.js:364` (`sayReply()` returns `mode === "always" || (voice && !typedRequest)`).
- **What happens.** Press, speak, press again (or hold the pill and let go). `talkSend()` closes the session's `voice` flag before the reply exists, so when the reply arrives `sayReply()` is false and no `say` is sent. With `speak` at its default `voice`, the one flow Phase 3 exists for (ask by voice, hear the answer) is silent whenever push-to-talk is on. Probe: after start, speech active and a second press, a reply produced 0 `say` messages; the same reply with the session left open produced 1.
- **Why the tests miss it.** The only test that joins push-to-talk and speech, `test/talk-wiring.test.js:250`, sets `speak: "always"` (line 252).
- **Fix.** Remember how the request was made, apart from whether the microphone is open: set a `spokenRequest` flag where an utterance is submitted (and in `talkSend()`), clear it in the `command` handler and in `stop()`, and use it in `sayReply()` in place of `voice && !typedRequest`. Add a wiring test with the default `speak`: press, speak, press, reply, exactly one `say`. With the microphone closed there is no barge-in for that reply; Stop, Esc and typing still silence it. Say so in VOICE-12.

### 2. The microphone closes only on a second press or release: an utterance that ends on a pause leaves it open for the whole task

- **Where:** `app/main.js:3988` is the only place that closes it; `app/speech.js` `decide()` still ends an utterance after the 0.9 s pause and nothing on that path looks at `savedTalk()`.
- **What happens.** With push-to-talk on: tap the microphone button, or hold it, and pause for a second while thinking. The pause ends the utterance, the request runs and the microphone stays open. Letting go afterwards does nothing (`pressed()` gives `ignore`: listening, busy, nothing heard). Anything said in the room during the task is then a barge-in that cancels it and becomes a new request. VOICE-12 ("the microphone closes at once") and the plan ("the microphone closes when the utterance ends") are true only for the second-press path. A second effect: with the session still open after the task, one press of the global key gives `close`, which calls `stop()` (`app/main.js:3984`), and `stop()` cancels a task that is paused waiting for the person (`endTask("")`). That is a press that cancels, against VOICE-13. Read from the code, not run.
- **Fix.** When `savedTalk()` is set, close the microphone wherever a push-to-talk utterance is submitted, not only in `talkSend()`: the simplest place is the `prepare`/submit callback in `connect()` (`voice = false; ui("talk", "done")`). Make `close` end only the listening session, never `stop()` a paused task. Tests: pause-ended utterance with `talkKeys` set leaves `voice` false and sends `talk done`; a `close` press with a paused task leaves the task paused.

## Medium

### 3. Holding the pill and letting go without being heard leaves the microphone open

- **Where:** `app/main.js:3375-3378` (the `talk` handler acts only on `send`), `app/bar.js:693` (`holdEnd`).
- **What happens.** Hold, say nothing (or speak too quietly for the four loud blocks), let go. The decision is `close`, the handler ignores it, and the bar keeps listening with the indicator on until something is said or Stop is pressed. Probe: `voice` is still true after the release. The person let go, so they expect the microphone to be off. The global key in the same state does close it.
- **Fix.** In the `talk` handler, treat `close` as the key does once finding 2 has made `close` safe. Test: release with nothing heard gives `voice === false` and a stopped track.

### 4. SPEAK-8 holds for five scripts only: other scripts are read by the English or chosen voice

- **Where:** `app/speak.js:97-113` (`scriptOf` counts Devanagari, Hangul, kana, Han and Latin; everything else falls to `latin`), `app/speak.js:147` (a chosen voice says any `latin` text).
- **What happens.** Probe with an en-US and a hi-IN voice: Arabic, Russian and Tamil sentences all give `latin` and the en-US voice; with the Hindi voice chosen, it is given English, Arabic and Russian text. The interface has right-to-left languages, so Arabic replies are real. PRODUCT.md SPEAK-8, SECURITY.md and the report say a sentence "is never said with a different voice". Also, a mostly Latin sentence with a few Devanagari words goes whole to the English voice (majority rule), and Japanese written only in Han goes to a Chinese voice; both are inherent to counting letters and need a line in PRODUCT.md, not code. No privacy effect: every voice is local.
- **Fix.** Give `scriptOf` an `other` result when letters outside the five scripts outnumber Latin ones, and say such a sentence only with a local voice whose language base equals the interface or language setting, else leave it unsaid. Let a chosen voice read Latin text only when its base is not `hi`, `ko`, `zh` or `ja`, or accept it as the person's choice and say so. Add tests for Arabic and Cyrillic, and reword SPEAK-8 to name the scripts it covers.

### 5. Keys another app took: the hold half-works and nothing on the bar says why

- **Where:** `app/main.js:3963` (`allowed` needs `talk.current`), `app/main.js:1174` and `3405` (automatic listening is off whenever keys are saved), `app/bar.js:679` (the bar holds whenever `prefs.talkKeys` is set).
- **What happens.** `talkKeys` is saved but lost at start. The global key is dead, opening the bar no longer listens, the pill still starts a hold, and letting go never sends because every decision is `ignore`. The only explanation is a warning row inside Settings. Read from the code, not run.
- **Fix.** Let the bar's `talk` message work from `savedTalk()` alone (it does not need the global key), and show the existing one-time notice the stop shortcut uses when the talk key is lost at start.

## Low

6. **Sliding off after the request already started is a Stop.** `app/bar.js:711`: `hold` is cleared only by `reset()` and `closeMic()`, so after a pause-ended utterance (finding 2) sliding off the button sends `stop` and cancels the running task. It is the person's own gesture, but PRODUCT.md describes sliding off as discarding what was said, not as stopping work. Fixing 2 clears `hold` through `closeMic()`.
7. **The Settings Test voice is outside every stop path.** `app/settings.js:267` speaks in the Settings window; main never learns of it, so Stop, the emergency stop and a new request do not silence it, and an open microphone may hear it as a request. One fixed sentence, and the report lists it as unverified. Cancel it on `pagehide` and when the page changes, and add a LAPTOP.md row.
8. **Dead or misleading code.** `speaker.skipped` (`app/speak.js`) has no reader: the bar never says a sentence was left out (the report admits this). The comment in `changeTalk()` about the stop stepping aside describes a case `refusal()` already makes unreachable. The `record` action receives a fourth argument that the handler ignores.
9. **Docs.** VOICE-12 and SECURITY.md line 29 need the corrections from findings 1 to 3. PHASE-3-REPORT.md's "left unsaid, never spoken by a different voice" needs the scope from finding 4. Nothing else in the docs claims a measurement that was not made; the laptop rows are marked open.

## Checked and found sound

- **Consent.** `test/talk-wiring.test.js:124` drives a real approval through the harness, presses twice, sends `talk` and asserts one approval, still unanswered. Not a source-text test. `pressed()` is pure and its table is tested per state.
- **The `talk` channel.** `app/preload.js` sends the word alone whatever the page passes (`test/preload.test.js`), the handler checks `fromBar` first and is covered by the count in `test/ipc-guard.test.js` (12 to 13, a real new handler, not a loosened check). A forged sender is tested.
- **Shortcut clashes and cleanup.** New keys register before old ones are released; a throw from `register` is a refusal; recording pauses the talk key and both `cancel` and closing Settings resume it; `will-quit` calls `unregisterAll()` in a `finally`.
- **Validation.** `talkKeys` is parsed before use and compared after `normalise`. `speechVoice` is a string of at most 200 characters, only ever compared with names Windows lists and drawn as text; a name that is not a local voice is ignored.
- **No leak.** Voice choice runs in the renderer on text already allowed through `say`; only `localService` voices are considered in both the bar and Settings.
- **Tests.** None deleted or weakened. The harness's `globalShortcut` became stricter (a real map instead of `isRegistered: () => true`).

## Suggested order

1 and 2 together (one Opus session: both are in `main.js` around the voice session and Stop), then 3 and 5 with them. 4, 6 to 9 in one Sonnet session. Then the owner's LAPTOP.md rows 11 to 18.
