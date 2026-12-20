# Phase 3 report · Real-time voice (lean form)

Built by Claude on 2026-12-20, branch `claude/clever-bell-vd6zqr`, against [05-phase-3.md](../prompts/05-phase-3.md). Windows 11 only (D11). Claude receives text only (D3); no dependency, cloud service, account, key or model download was added. Speech and voice never approve anything.

## What was built

| Part                     | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Commits                                                                         |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **3A** Spoken replies    | `app/speak.js`, the `say` and `spoke` channels, the `speaking` state. Windows' local voices only. Sentence by sentence, about 600 characters, then “The rest is on screen.”                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `44d99af`..`36d9451` (pure module `44d99af`, channels `f6c0f07`, bar `e8d7e26`) |
| **3B** Barge-in and Stop | Speaking over a reply silences it in the bar at once; Stop, the emergency stop, hiding, typing, a new request, an approval and quit all silence it. SPEAK-5 to SPEAK-7                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `86c5bcc`..`2e715b3`                                                            |
| **3A/3B review fixes**   | Two high findings (a deaf microphone after typing; a reply Windows never ends), three medium, wording fixes ([review](REVIEW-phase-3ab.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `18dd4a3`..`c199c3a`                                                            |
| **3C** Push-to-talk      | One global key (press to start, press to send) and hold on the pill or Space. `talkKeys`, VOICE-11 to 14                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `94d8e11`..`ef9db4f`                                                            |
| **3D** Languages         | The voice is chosen per sentence from its script: Devanagari needs a local Hindi voice, Hangul Korean, kana Japanese, Han Chinese; Latin text (and Hinglish in Latin letters) uses the chosen voice, else en-IN for Hindi or automatic, else the interface language's voice, else English. A sentence with no matching voice is left unsaid, never spoken by a different voice (SPEAK-8). Settings → Voice has a **Voice that speaks** list (local voices only, existing controls), a **Test voice** button and honest notes about missing voices. Korean and Chinese strings are in `app/i18n.js`. The sentence splitter now also breaks after the Hindi danda | `9167e6d`, `2db925d`                                                            |

Whisper needed no code change: `app/local-services.js` already sends `language=hi` (with a short Devanagari noun hint), `en` or `auto`, with `translate=false`, to the local server. A test now pins that. No model was downloaded.

## Tests

- New in 3D: `test/speak.test.js` (script detection, Hindi, Korean and Chinese voices, Latin and Hinglish choice, per-sentence voices, skipped sentences, missing-voice list), `test/languages.test.js` (Hindi, English and automatic Whisper requests), `test/i18n.test.js` (Korean and both Chinese scripts for every new string).
- `npm run check` (Prettier and the full suite): 1,815 passed, 0 failed, 6 skipped (before the final docs commit; the closing run is in the log below).
- `xvfb-run -a npm run smoke`: see the closing line of the log in [COORDINATION.md](../COORDINATION.md).
- All tests use fake voice lists, a fake `speechSynthesis` and fake requests. No real microphone, speaker or provider was used.

## Unverified, needs the owner's laptop

See [LAPTOP.md](LAPTOP.md#phase-3-voice-rows-11-to-18):

- **Rows 11 and 16:** a reply is heard; Settings → Voice lists the installed voices and whether a Hindi voice exists. The Hindi language pack with speech is added by the owner in Windows Settings.
- **Rows 12, 13, 17:** interrupting on speakers and headphones, real time to silence (trace span `speech.cancel`), whether SkyFall's own voice interrupts itself. This is the main risk of the phase; no number is claimed.
- **Row 14, 18:** push-to-talk keys and the microphone indicator.
- **Row 15:** Hindi, English and Hinglish requests with the language set to Hindi and to automatic. Whisper `base` quality for Hindi and Hinglish is **not measured**; with Hindi it tends to write Devanagari, with automatic it guesses one language per utterance, so mixed sentences may be wrong. Needs the owner's recordings.
- How natural the voices sound, and whether the Test voice button is audible next to an open microphone.

## Deferred (in [TASKS.md](../../TASKS.md))

A wake word (no local, dependency-light way keeps idle CPU under 1% without an account key); a true global hold-to-talk key (needs key-release events from the Windows keyboard helper); speaking Claude's reply as it streams; the CUDA Whisper build measured on the RTX 4060 and a larger Whisper model for Hindi and Hinglish; measuring Hindi and Hinglish recognition. The Whisper restart timeout stays open. The bar has no on-screen message when a sentence is skipped for want of a voice; Settings is where it says so.

## Usage cost

Not known. This session cannot read the owner's usage, so no figure is given. The work was done by Sonnet-class sessions under the 60% weekly budget rule; the owner's usage page is the only reliable number.

## Risks and next step

Echo on speakers and real stop latency are the open risks. Next: the owner runs LAPTOP.md rows 11 to 18 and sends back what was heard, then Phase 4.
