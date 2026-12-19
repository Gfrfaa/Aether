# Questions waiting for the owner

Each entry gives the options, a recommendation and the safe, reversible choice taken meanwhile.

## Q1 · How Claude gets the screenshot and returns steps

**Background.** The docs don't describe the stdin format of `claude -p --input-format stream-json`, or whether it accepts an image.

**Options.**

- (a) No tools: Claude returns JSON steps via `--json-schema`, and the image goes over stdin stream-json.
- (b) An MCP server run by SkyFall that exposes a `desktop` tool and a `screenshot` tool.

**Recommendation.** (a). It has the smallest surface and gives Claude no tools at all.

**Taken meanwhile.** (a), with a text-only fallback that says Claude could not see the screen. `scripts/claude-probe.js` on your laptop will confirm the image path.

## Q2 · `--bare` may become the default for `claude -p`

**Background.** The docs say it will, and bare mode ignores the subscription sign-in. No opt-out is documented.

**Taken meanwhile.** SkyFall never passes `--bare`, strips `CLAUDE_CODE_SIMPLE`, and stops with a plain message if a run isn't on the subscription. If the default changes, Claude requests will stop working rather than bill an API key. Nothing needs deciding now.

## Q3 · Should SkyFall's duplicate-prevention also stop other providers' steps?

**Background.** D5's task rule refuses every input step after an input step ends `unverified`. The verifier can't read field values yet, so typing often ends `unverified`. Enforced for every AI, it would stop each existing provider's "type, then press Enter" (test/windows-handover.test.js shows it).

**Options.**

- (a) Claude only. Other providers keep their existing guard rules; the record is only bookkeeping for them.
- (b) All providers, once the Windows helper can read field values, so typing is verifiable.
- (c) All providers now.

**Recommendation.** (b): enforce for every provider once the Windows helper can read the focused field's value.

**Taken meanwhile.** (a). It is one switch in `app/main.js` (`enforce`), so widening it later is a one-line change with its tests.

## Q4 · Spoken "stop" on the OpenAI Realtime voice path

**Background.** With an OpenAI Realtime key, audio goes straight to OpenAI and SkyFall gets no transcript, so it can't recognise a spoken "stop" locally. A fix was built: ask OpenAI for input transcription and hold each voice action until the transcript arrives.

**Why it was reverted** (`1cb23ee`, reverted). The transcription is billed extra, and every voice action waited up to 2 seconds.

**Options.**

- (a) Leave as is. Spoken "stop" on this path still interrupts the task, because speech onset already cancels, but the word also goes to the model. Esc, the Stop button and Ctrl+Alt+Shift+S always work.
- (b) Turn the fix on, with the cost and delay.
- (c) Run local Whisper beside Realtime just for stop words.

**Recommendation.** (a) for now. You use Claude, which handles spoken stop locally.

**Taken meanwhile.** (a).
