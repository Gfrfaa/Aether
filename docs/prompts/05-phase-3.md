# Phase 3 · Real-time voice on Windows 11

Planned by Claude/Fable on 2026-12-20, standing in for Codex. Follow the [standing rules](README.md), [claims](../COORDINATION.md), [brief §6 and §§13–16](00-project-brief.md) and the VOICE rules in [PRODUCT.md](../../PRODUCT.md#voice). The brief wins. Windows 11 only (D11).

**What matters most: 3A and 3B.** Together they are the small working version: SkyFall says its reply aloud and goes quiet the moment you speak or press Stop. 3C is next. 3D is checks and honesty about languages. If the 60% weekly budget runs short, finish the tested change in hand, log the next step and pause.

## What exists and what does not

- **Exists:** local Whisper speech-to-text ([whisper.js](../../app/whisper.js), model `ggml-base-q5_1`, multilingual), energy voice detection and partial transcripts ([speech.js](../../app/speech.js)), barge-in that cancels a running task (`cancel()` in [main.js](../../app/main.js)), a microphone opened with echo cancellation and noise suppression ([bar.js](../../app/bar.js)), a `speaking` interface state that is never true ([ui-state.js](../../app/ui-state.js)), and `voiceWithoutPushToTalk` in [resources.js](../../app/resources.js).
- **Missing:** any text-to-speech, a way to stop speech, push-to-talk and a wake word.

## Decisions for this phase

1. **Speech comes from Windows.** The bar renderer uses Chromium's `speechSynthesis`, and only voices with `localService === true`. No cloud voice, account, key, download or npm dependency. If no local voice exists, the reply stays on screen and nothing is spoken.
2. **Claude still gets text only** (D3). The text-to-speech path never touches a provider. No audio leaves the computer, and nothing spoken or heard is saved (VOICE-6).
3. **Voice never approves.** Speech output is not consent. Review text is not read aloud in this phase, and no spoken reply, timer or synthetic event answers a question. The existing local answer listener and its ASK rules stay as they are.
4. **Stop always wins.** Stop, the emergency shortcut, hiding the bar, typing, a new request, an approval appearing and quit all silence speech at once. Speech never restarts by itself afterwards.
5. **Streaming is by sentence.** Replies reach the bar whole today, so 3A speaks them sentence by sentence. Token streaming from Claude into speech is an extra (see [TASKS.md](../../TASKS.md)).
6. **New stored values** (document each in PRODUCT.md and SECURITY.md): `speak` (flag), `speechVoice` (a Windows voice name, or empty for automatic) and `talkKeys` (a shortcut, 3C). Nothing else.

## 3A · Spoken replies (most important)

**Builds:** Sonnet. **Cost:** medium, about one build session.

**Files:** new pure module `app/speak.js`; `app/bar.js`; `app/preload.js`; `app/main.js` (`end()` and settings); `app/options.js`; `app/ui-state.js` callers; `app/settings.js` and `app/i18n.js` (Korean and Chinese entries); PRODUCT.md (new SPEAK rules); `design/prototype.html` for the Settings row, drawn and shown to the owner first.

**Behaviour.**

- `app/speak.js` turns a reply into what is said: strip Markdown, code blocks, links and control characters, split into sentences and cap the total at about 600 characters, ending with “The rest is on screen.” It also picks a voice from a list by script and language (3D). It has no Electron imports.
- Main sends the cleaned text to the bar on one new receive-only channel, `say`, through a shape check in the preload (string, bounded length, a request number). Only a result of kind `reply` is spoken, and only when the request was spoken. Typed requests stay silent unless `speak` is set to “always”. “Done” stays a visual state.
- The bar reports `started` and `ended` on one narrow channel, `spoke`, with a sender check. Main uses it only for the `speaking` fact in the interface state. It carries no text and cannot change a task, a setting or an approval.
- A report for an old request number is ignored, so a late `ended` cannot clear new work.

**Failing tests first.** `test/speak.test.js`: cleaning, sentence split, the cap, empty and whitespace-only input, text that is only code, a voice list with no local voice. `test/preload.test.js`: `say` accepted only in the valid shape, `spoke` limited to two values. `test/ui-state-wiring.test.js`: reply by voice gives `speaking` then `completed`; a typed reply never gives `speaking`; approval pending beats `speaking`.

**Acceptance.** With a fake `speechSynthesis`, a spoken request that ends in a reply produces utterances in order and the `speaking` state. With no local voice, or `speak` off, nothing is queued and the reply is shown as before. No network request is made by the speech path. `npm run check` and `xvfb-run -a npm run smoke` pass.

## 3B · Barge-in and Stop (most important)

**Builds:** Opus for the stop and IPC paths in `main.js` and `preload.js` (Stop and consent are security-sensitive); Sonnet for the bar and tests. **Cost:** medium.

**Files:** `app/bar.js`, `app/speak.js`, `app/main.js` (`cancel()`, `stop()`, the emergency stop, hide, quit), `app/speech.js` only if the loudness check needs a second threshold, PRODUCT.md, `test/emergency.test.js`.

**Behaviour.**

- The microphone stays open while SkyFall speaks, with the indicator visible. The bar itself watches the level and calls `speechSynthesis.cancel()` in the renderer, with no round trip to main, then tells main. Main does not wait for the bar before treating speech as over.
- While speaking, the barge-in threshold is higher and needs several loud 20 ms blocks in a row, so the laptop's own speakers are less likely to interrupt it. Windows system speech may not pass through Chromium's echo canceller. **This is unverified** and is the main risk of the phase. Headphones avoid it.
- Words spoken over a reply start a new utterance in the normal way. The interrupted reply is not resumed or repeated.
- Every stop path in decision 4 clears the queue. An approval appearing silences speech before the review is shown.

**Failing tests first.** A loud run during speech cancels within one detection window and queues nothing more. One loud block, or SkyFall's own steady level in the fixture, does not cancel. Stop, emergency stop, hide, typing, a new `say`, an approval and quit each cancel. After a cancel, a late `started` or `ended` changes nothing. No test path lets a spoken or synthetic event approve.

**Acceptance.** In tests with a fake clock, the time from the first loud block to `cancel()` is at most 150 ms (ROADMAP exit criterion). The real time to silence is measured by ear and with the trace span `speech.cancel` on the laptop. It is reported as measured or left open, never assumed.

## 3C · Push-to-talk

**Builds:** Sonnet. **Cost:** small.

**Files:** `app/main.js` (shortcut registration next to the existing ones), `app/hotkey.js`, `app/shortcuts.js`, `app/options.js`, `app/bar.js`, `app/resources.js` callers, `app/settings.js`, `app/i18n.js`, the prototype for the Settings row, PRODUCT.md.

**Behaviour.**

- **Global key, press to talk and press again to send.** Electron's global shortcuts report no key release, so a true hold cannot be built without native code. The first press opens the bar and the microphone. The second ends the utterance at once, without the 0.9 second wait. Stop and Escape discard it.
- **Hold on the pill.** Holding the microphone button, or Space while the bar has focus and the text box is empty, listens until release. Release sends. Sliding off the button discards.
- With push-to-talk on, opening the bar never starts listening by itself, and the microphone closes when the utterance ends. VOICE-3, VOICE-5 and VOICE-8 stay true. `talkKeys` is validated like the other shortcuts, cannot equal the open or stop shortcut and has no default until the owner picks one.
- A true global hold needs the Windows keyboard helper. That is an extra in TASKS.md.

**Failing tests first.** Toggle on, toggle off sends once. Stop between presses sends nothing. A press during a task or a review does not approve, cancel or type anything. A clash with another shortcut is refused with a message. Gaming and low-resource modes still allow a press (`voiceWithoutPushToTalk` is false there). The microphone track is stopped after release.

**Acceptance.** The tests above, plus the smoke test with a synthetic key event and a fake microphone.

## 3D · Languages, checks and report

**Builds:** Sonnet. **Cost:** small. No real microphone, speaker or provider is used without the owner's consent.

**What can be built and tested here.**

- Voice choice in `app/speak.js`: text mostly in Devanagari uses a local `hi-IN` voice. Latin text uses the chosen voice, else a local `en-IN` voice when the language setting is Hindi or automatic, else the default English voice. With no matching voice, that sentence is not spoken, the text stays on screen and Settings says once which Windows voice to add. Tests use synthetic voice lists.
- Settings → Voice names what speaks (“Windows, on this computer”) beside who hears you (VOICE-1), with a voice picker and a Test button that says one fixed sentence.

**What cannot be verified off the laptop, stated plainly.**

- Whisper `base` quality for Hindi and for Hinglish. With the language set to Hindi it tends to write Devanagari. With automatic it guesses one language per utterance, so mixed sentences may come out wrong. No accuracy number exists yet and none may be claimed.
- Whether a Hindi voice is installed. It needs the Hindi language pack with speech, which the owner adds in Windows Settings.
- Echo from the speakers, the real stop latency and how natural the voices sound.

**Wake word: deferred.** A local wake word needs either an always-open microphone running Whisper, which breaks the idle CPU target and the no-idle-inference rule, or a keyword engine that brings a new dependency and often an account key. Neither is small or dependency-light. It goes to TASKS.md with the CUDA Whisper build, the larger Whisper model and the Whisper restart timeout.

**Report.** Changed files, tests run, the laptop results below, open risks and the next step. Update ROADMAP.md honestly: the CUDA measurement and the wake word stay open.

## Owner's laptop checklist

The steps are in [LAPTOP.md](../overnight/LAPTOP.md#phase-3-voice-rows-11-to-16). In short: hear a reply, interrupt it by speaking with speakers and with headphones, press Stop mid-sentence, try push-to-talk, try one Hindi, one English and one Hinglish request, and confirm the microphone indicator is visible the whole time.

## Checks for every subphase

```powershell
node scripts/check-lockfile.js
node --test test/speak.test.js test/preload.test.js test/ui-state.test.js test/ui-state-wiring.test.js test/emergency.test.js test/approval.test.js test/design.test.js
npm run check
npm run smoke
```

One review round by the planner per subphase, against this file and the standing rules. No second round.
