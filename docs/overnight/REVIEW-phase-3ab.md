# Review · Phase 3A spoken replies and 3B barge-in

Reviewer: Claude/Fable, standing in for Codex, 2026-12-20. Commits `44d99af..2e715b3` on `claude/clever-bell-vd6zqr`, read against [05-phase-3.md](../prompts/05-phase-3.md), the [standing rules](../prompts/README.md), AGENTS.md, SECURITY.md and PRODUCT.md (SPEAK-1 to 7, VOICE, ASK-5). One round. No code was changed.

**Verdict.** The consent and isolation parts are sound: nothing spoken or reported can approve, answer or start anything, `say` and `spoke` are narrow and checked, and Stop is never delayed. Two defects can leave the microphone on but deaf (findings 1 and 2), and two documents say "never" about something that holds only if Windows goes quiet within 100 ms (finding 3). Fix 1 and 2 before the laptop checks.

Counts: 0 critical, 2 high, 3 medium, 5 low.

Checked by running: the seven test files for this phase (134 pass), and two small probes against `app/speak.js` (results quoted in findings 2 and 3). `npm run check` and the smoke test were not re-run by the reviewer.

## High

### 1. Typing while a reply is spoken silences the bar but not main: the microphone stays deaf and the pill stays on "speaking"

- **Where:** `app/bar.js:501-502` (`input.oninput` calls `speaker.cancel()`), `app/speak.js:177-182` (`cancel()` reports nothing), `app/main.js:3345` (`if (speakingNow) return;`).
- **What happens.** A spoken request is answered, the bar reports `started`, main sets `speakingNow`. The person types one character in the text box. The bar cancels speech itself and sends nothing (`warm` does not silence). Chromium's late `end` or `error` is ignored because `current` is already 0. Main still believes SkyFall is speaking, so the interface state stays `speaking`, and every audio block the bar now passes on is dropped at `main.js:3345`. If the person deletes the character and speaks instead, nothing is heard until they press Stop or submit. This is the one stop path in decision 4 where the bar acts alone and main is never told.
- **Why the tests miss it.** `test/bar-preview.test.js` "a question, a new request, a cancel and typing all silence speech" checks only the fake synth. The first speech test even asserts that a cut-off reply "never reports an end of its own".
- **Fix.** In `createSpeaker.cancel()`, when `current` was set, call `report(id, "ended")` after clearing it. The preload already allows the word, main already ignores a stale number, and for the main-initiated paths the number has moved on so the report is dropped. Update the bar test that asserts no `ended`, and add a wiring test: `started`, then the bar's typing path, then main's state is not `speaking` and audio reaches the client.

### 2. No watchdog: if Windows never fires `start` or `end`, the bar drops microphone audio for ever

- **Where:** `app/speak.js:148-175` (`current = id` on `say`, cleared only by `onend`, `onerror` or `cancel`), `app/bar.js:625-631` (all audio dropped while `speaker.speaking`; barge-in only once `speaker.started`).
- **What happens.** `say()` sets `current` at once. If the first utterance never starts, or the last never ends, `speaker.speaking` stays true. Barge-in is off until `started`, so speaking cannot recover it. Main never got `started`, so the pill shows listening with the indicator on while every block is thrown away. Probe: a synth that fires no events leaves `speaking === true` indefinitely. Chromium has a history of swallowing `speak()` called straight after `cancel()`, which is exactly what `say()` does when a new reply replaces an old one. Whether Windows 11 does this is unverified, and that is the point: a silent, unbounded mute needs a bound.
- **Fix.** Bound it in the audio callback, which already ticks every 20 ms, so `speak.js` stays timer-free. Count blocks while `speaker.speaking && !speaker.started`; after about 150 (3 s) call `speaker.cancel()` (with fix 1 it reports `ended`). Also bound the whole reply, for example 60 s. Test both with the fake synth that fires nothing.

## Medium

### 3. "Its own voice is never taken for a request" holds only if Windows is silent within 100 ms of `cancel()`

- **Where:** `app/speak.js:297-309` (`createHandover.push`), constants `guard: 5`, `confirm: 4`; claims in PRODUCT.md SPEAK-5 and the `say`/`spoke` paragraph of SECURITY.md.
- **What happens.** After speech ends, 100 ms is dropped, then anything with four loud blocks in a row is passed on, together with what was held. The handover cannot tell SkyFall's tail from a person. Probe: twelve blocks at RMS 3000 straight after `begin()` pass seven. So if the Windows voice keeps sounding for more than about 180 ms after `cancel()` (audio already buffered by the sound stack, a Bluetooth speaker, a reverberant room), its tail reaches Whisper as the start of a request. `test/speak.test.js` only covers echo that lasts exactly the guard.
- **Consent impact: low.** A question cannot appear while a reply plays (`sayReply` refuses, and `busy` silenced it a model round-trip earlier), ASK-5 needs the whole sentence, and ASK-6 actions need a click. The realistic harm is a garbled or unintended request, which still passes every approval.
- **Fix.** (a) Reword SPEAK-5 and SECURITY.md from "never" to what is built: dropped while speaking and for 0.1 s after, then passed only if sound continues; real tail length on Windows is unverified. (b) Cheap hardening: when speech was cut (not a natural end), raise the guard to about 300 ms, and require the confirming run to exceed the barge-in level learnt during the reply (`peak × margin`) instead of 380. (c) Add LAPTOP.md row: say nothing after pressing Stop mid-sentence and confirm no partial transcript appears.

### 4. The first reply after start is probably not spoken: voices are not loaded yet

- **Where:** `app/speak.js:150` (`pickVoice(synth?.getVoices?.(), …)`), `app/bar.js:540-553`. Nothing calls `getVoices()` earlier or listens for `voiceschanged`.
- **What happens.** In Chromium the first `getVoices()` in a page commonly returns an empty list and fills later. `say()` then returns false, nothing is said, nothing is reported, and the owner sees a reply with no voice on the very first try (LAPTOP row 11). Unverified in Electron on Windows 11, but cheap to rule out.
- **Fix.** Call `speechSynthesis.getVoices()` once when the bar loads and keep a `voiceschanged` listener that calls it again. Optionally, when the list is empty at `say`, wait for one `voiceschanged` (bounded by the watchdog in finding 2) before giving up.

### 5. The Settings row shipped without its drawing (AGENTS.md "Anything a person can see", step 3; the 3A file list)

- **Where:** `app/settings.js:487-506`. `design/prototype.html`, `design/SCREENS.md` and `design/FLOWS.md` have no "Speak replies" row; no file under `design/` changed in this range.
- **What happens.** The plan says the row is "drawn and shown to the owner first". It was built directly. Not a safety problem, but it is a standing rule and the COORDINATION log does not mention the skip.
- **Fix.** Draw the row in the prototype, run `npm run design` and `npm run design:screens`, show the owner, and note it in the log.

## Low

6. **A typed request can be spoken in a voice session.** `app/main.js:3229` clears `typedRequest` on any non-empty partial. With the microphone still open, a typed request followed by a stray partial (a cough transcribed as a word) makes `sayReply()` true at `main.js:357`, against SPEAK-2. Fix: record how the request began when `run()` starts (an epoch-stamped flag) instead of a flag any later partial flips.
7. **Quiet speakers cannot barge in, and soft speech raises the bar.** `app/speak.js:258-261` learns every block under the threshold, including the person's own voice. Someone speaking steadily at RMS 900 pushes the threshold to 1800. Stop still works, so this is a usability limit, not a safety one. Fix: say so in PRODUCT.md; consider learning only from blocks under the floor once the first 300 ms has passed, or from the maximum of a broken run.
8. **The acceptance measurement is not possible yet.** The plan requires the `speech.cancel` trace span for the laptop measurement. It was not added (the log says so honestly). `bargeIn.push` returns `after`, and `app/bar.js:628` throws it away. Fix: add the span, or report `after` to the trace, before LAPTOP row 12.
9. **The `spoke` "can't approve" test is a source regex** (`test/emergency.test.js`, last test). It passes for any handler body without those words and would not notice a helper that did more. The behavioural tests beside it are real, so this is a weak extra, not a gap. Fix: assert on effects instead: after `interrupted` during a pending question, the approval stub was not called and no `run` happened.
10. **Speaking aloud is a new way for a reply to leave the screen.** A reply that quotes something read from the screen is now audible to people nearby and to any call in progress. Nothing hidden is added: code, links and invisible characters are stripped and the spoken text is a subset of the shown text. Fix: one sentence under "Spoken replies" in PRODUCT.md, and consider staying silent while the screen is being shared.

## What was checked and found right

- **Voice never approves (decision 3, SPEAK-3, ASK-5).** `spoke` reaches only `silence()` or the `speakingNow` fact (`app/main.js:3600-3615`). `sayReply()` refuses while a question is shown or pending. `ui("review", data)` calls `silence()` before the message is sent. Audio is dropped in main while `speakingNow`, before the answer listener.
- **Channels.** `say` is receive-only with an exact two-key shape, a safe positive integer and 1 to 1,000 characters, copied fresh (`app/preload.js`). `spoke` takes exactly a number and one of three words. Main checks `fromBar` first, then `isRequestId`, then the word, then the current number. The handler count in `test/ipc-guard.test.js` went from 11 to 12 for one new handler: correct, not loosened. The Settings window cannot send `spoke`.
- **Id mismatch.** `silence()` advances the number on every stop path and before every new `say`; late `started`, `ended` or `interrupted` for an old number change nothing (tested in `test/emergency.test.js` and `test/ui-state-wiring.test.js`). No race found between a new `say` and an old reply's late events in `createSpeaker`.
- **Stop is not delayed or lost.** The Stop button, Esc and submit cancel in the bar and then send; main's `stop()`, `cancel()`, hide, the emergency stop and quit silence synchronously through `ui("reset")` or `ui("cancel")` with no wait on the bar. The emergency stop's closing note is kind `note` and is not spoken. Dropping audio in the bar returns after the level meter and the 5 s microphone deadline are updated, so the deadline does not fire during a long reply.
- **Text only, local only (D3, SPEAK-1).** `app/speak.js` has no imports or network; only `localService === true` voices can be chosen; no reply text goes anywhere new. No new dependency, and the two stored values are validated in `app/options.js` and documented.
- **Tests.** The barge-in and handover tests drive real blocks on a fake clock and assert the 150 ms bound in both the module and the bar. No existing test was weakened or removed in this range.
- **Docs.** The COORDINATION log states the unverified items (echo cancellation, real time to silence, thresholds on hardware). TASKS.md leaves 3A and 3B unticked. Apart from finding 3, no claim goes beyond the tests.

## The `speak.bargeIn` constants

| Constant  | Value                            | View                                                                                                                                                                                                                         |
| --------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `learn`   | 15 blocks (300 ms)               | Reasonable. A voice that starts softly teaches a low peak, but blocks under the threshold keep teaching afterwards, so it recovers.                                                                                          |
| `floor`   | RMS 1000 (about −30 dBFS)        | Sensible and cautious: 2.6 times the ordinary speech level of 380. With Chromium's default gain control normal speech clears it. Quiet speakers will not (finding 7).                                                        |
| `margin`  | 2 (+6 dB)                        | Reasonable for a steady echo. Speech varies by far more than 6 dB between blocks, so on loud speakers without echo cancellation it will either self-interrupt or be impossible to talk over. Only the laptop can tell which. |
| `run`     | 5 blocks (fires at 80 ms)        | Good. It leaves 70 ms of the 150 ms budget for the worklet and for Windows to go quiet. Do not raise above 6.                                                                                                                |
| `decay`   | 0.99 per block (halves in 1.4 s) | Fine.                                                                                                                                                                                                                        |
| `guard`   | 5 blocks (100 ms)                | Too short to justify "never" (finding 3). 250 to 300 ms after a cut would be safer and costs little, since those words are already lost.                                                                                     |
| `confirm` | 4 blocks at 380                  | Too easy for a lingering voice to satisfy. Tie it to the learnt level, or raise to 6.                                                                                                                                        |
| `window`  | 25 blocks (500 ms)               | Fine. It bounds the hold, so the handover itself cannot stick.                                                                                                                                                               |
| `quiet`   | 380                              | Matches `speech.js`.                                                                                                                                                                                                         |

All of these are guesses until measured on the laptop with speakers and with headphones. The code and the log say so; PRODUCT.md should keep saying so.

## Not verified by this review

Real Windows voices, echo through laptop speakers, the real time from `cancel()` to silence, `voiceschanged` timing in Electron on Windows 11, and the full `npm run check` and smoke runs (the builders report 1,758 passing and a passing smoke test; the reviewer ran only the seven phase test files).
