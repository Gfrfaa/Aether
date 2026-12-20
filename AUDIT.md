# Phase 0 audit

Date: 2026-12-19. Subject: Aether at the import of Opensky 0.9.2 (`4c1b65e`), about 23.4k lines of app JS and 20.9k lines of tests.

Items marked **[E]** were read in code or measured. Items marked **[I]** are inference and still to be checked on Windows 11.

## 1. Baseline (measured)

| Check                                           | Environment                                                                                         | Result                                                                                                                                                                                                                                   |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci --ignore-scripts`                       | Linux, Node 22.23.5 (repo wants Node 24)                                                            | Clean install, 0 vulnerabilities                                                                                                                                                                                                         |
| `npm run check` (Prettier plus `node --test`)   | Same                                                                                                | Prettier clean. 850 tests: **846 pass, 0 fail, 4 skipped** (1 GNOME, 3 Windows-only). About 9.4 s                                                                                                                                        |
| `npm run smoke` (real Electron, Xvfb)           | Linux, unprivileged user (Electron refuses root without `--no-sandbox`, and we kept the sandbox on) | **Pass.** Typed submit to overlay DOM: median 5.3 ms, p95 7.0 ms (20 samples). Label dispatch within 8 ms                                                                                                                                |
| Idle app (`npm start`, first-run setup window)  | Linux, Xvfb, software rendering, sampled 40–60 s after launch                                       | **About 46% of one core and about 950 MB RSS** (summed over processes, so shared pages are counted twice). Not comparable to Windows with a GPU, but well beyond the 1% / 300 MB target. **This is the first performance lead to chase** |
| GitHub CI on PR #1                              | ubuntu-22.04, macos-latest                                                                          | Pass                                                                                                                                                                                                                                     |
| GitHub CI on PR #1                              | windows-latest                                                                                      | Still running when this was written. See TASKS.md                                                                                                                                                                                        |
| Real Windows 11 desktop (i7-13th gen, RTX 4060) | —                                                                                                   | **Not run.** No such machine was available in this session                                                                                                                                                                               |

## 2. Existing capabilities [E]

- **Input.** Voice and text. Local Whisper speech-to-text on Mac and Windows (CPU), energy-based voice detection, barge-in that cancels a running task, partial transcripts.
- **Built-in commands.** Local commands, numbered controls, "point at X" and saved workflows of up to 8 steps. These run without a model.
- **Twelve provider paths.** ChatGPT sign-in through the Codex CLI, OpenAI Realtime and Responses, Gemini Live, Chat Completions gateways and local vision models. One `desktop` tool of 14 actions, at most 8 steps per call and 20 rounds per request.
- **Windows input.** koffi FFI to `SendInput` (no shell), a shared pointer (Aether borrows the real one per click), VK_PACKET typing with a foreground check per character, and UIA `Invoke` for buttons that have been mapped.
- **Safety.** Cost classified locally, review modes, a separate approval window with anti-misclick rules, revalidation after approval, no retrying of input, takeover detection, many stop paths, safeStorage for keys, sandboxed renderers, an allow-list for `open`.
- **Tests and CI.** CI with pinned actions and no secrets. Lockfile and install-hook policing. A design-token lint. 72 test files with fake drivers.
- **Languages.** UI in en, ko and zh. Voice phrases in 67 locales, Hindi included.

## 3. Findings

### Retain (strong, well tested)

- **Safety layer.** `controls/guard.js` (98% covered), `controls/cost.js`, `input-guard.js`, the approval window's design, and the rule that clicks and typing are never retried.
- **Tool validation** (`commands.js validate`), the app allow-list, and the decision to give the model no shell.
- **Isolation.** Sandboxed renderers, preload allow-lists, and keys kept in main.
- **Clients.** The `ChatCompletions` `payload()`/`read()` override pattern. A Claude client fits it in about 200 lines.
- **Build hygiene.** The lockfile checker, SHA-pinned actions and read-only CI.
- **Test approach.** Fake drivers and `node:test`.
- **Local speech.** Whisper on loopback with a secret path.

### Improve

| #   | Area                                     | Finding                                                                                                                                                                                                                                                                                                                                                                    | Evidence                                  |
| --- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| I1  | Idle cost (corrected 2026-12-19, see §7) | The suspects are `backgroundThrottling: false` on the bar and overlay (`main.js:2270`) and the first-run setup window's animated sky. The 200 ms active-window poll is Windows-only, the waveform stops outside listening, and capture has explicit release paths, so none of these explains the Linux reading. Each state is now measured separately (`scripts/bench.js`) | `main.js:2270`, `sky.js`                  |
| I2  | Busy loops during tasks                  | A 10 ms Windows input counter, a 45 ms cursor poll and a 35 ms approval poll run at the same time                                                                                                                                                                                                                                                                          | `main.js:1394`, `1198`, `guard.js:470`    |
| I3  | UIA cost                                 | A new PowerShell process compiles C# with `Add-Type` for each snapshot, match or press: about 1–2 s cold [I], Defender scans [I], and it is blocked under CLM/WDAC [I]                                                                                                                                                                                                     | `controls/windows.js:329-465`             |
| I4  | Perception coverage                      | Primary display only. UIA covers clickable controls only (no Edit, Value, Text or Scroll). No window or process metadata reaches the model                                                                                                                                                                                                                                 | `share.js:7`, `windows.js:139-145`        |
| I5  | Verification                             | After an action the app only checks that pixels changed. It does not check that the expected state was reached                                                                                                                                                                                                                                                             | `guard.js:563-708`                        |
| I6  | Payload cost                             | A full-screen JPEG every round. Realtime never drops old images. No prompt caching                                                                                                                                                                                                                                                                                         | `realtime.js`, `chat-completions.js:227`  |
| I7  | Preferences write                        | `writeFileSync` is not atomic. A crash can corrupt settings, and startup then silently falls back to defaults                                                                                                                                                                                                                                                              | `main.js:549`, `2342`                     |
| I8  | IPC sender checks                        | The `result`, `audio`, `hide` and `settings` handlers don't call `ours()`                                                                                                                                                                                                                                                                                                  | `main.js:1227,1910,1906,1872`             |
| I9  | Test gaps                                | The approval window has 32% line coverage. `setup.js` and `settings.js` have no unit tests. main.js function coverage is 55%. No real-Windows end-to-end test                                                                                                                                                                                                              | coverage run                              |
| I10 | Local inference                          | Whisper and llama on Windows are CPU-only builds, so the RTX 4060 is unused                                                                                                                                                                                                                                                                                                | `scripts/native-build.js:27-46`           |
| I11 | Windows shortcuts                        | The defaults Ctrl+Space and Alt+Space clash with the IME and the window menu. The emergency stop (Escape) is registered only while busy                                                                                                                                                                                                                                    | `hotkey.js:92`, `main.js:1072`            |
| I12 | Headless CLI on Windows                  | Approval needs `/dev/tty`, and the Windows screen object has no `focus()`                                                                                                                                                                                                                                                                                                  | `headless/approve.js:156`, `target.js:70` |

### Replace

| #   | What                                                                                                                          | Why                                                                                                                        | With                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| R1  | Update feed `saadkamal/opensky`                                                                                               | A Aether build would offer **upstream Opensky releases**, and Windows rejects updates not signed by the upstream publisher | Our own release feed and publisher, or updates turned off until signing exists |
| R2  | Identity (`appId`, `productName`, `publisherName`, CODEOWNERS, issue and PR templates, `Opensky-` asset names, window titles) | It is the upstream identity: 1368 `saadkamal` lines in 111 files, mostly docs                                              | Aether identity. Migrate `userData` from the old "Opensky" folder              |
| R3  | AGENTS.md and copilot-instructions upstream announcement gate                                                                 | They tell every coding agent to stop and ask about the upstream maintainer's freeze. That doesn't apply to this fork       | Aether contributor rules, with the safety and review rules kept word for word  |
| R4  | Claude through gateways only                                                                                                  | It goes through a third party, so API features (prompt caching, computer use) are lost                                     | Direct Messages API client using `@anthropic-ai/sdk` (see DECISIONS D3)        |

### Remove (candidates; nothing removed in Phase 0)

- `minicpm.js`. The provider can no longer be chosen.
- Linux and Wayland-specific surface (`gnome*.js`, `wayland.js`, `hyprland`, `omarchy` packaging). This is **only if** we drop Linux. It is not a goal ("Windows 11 first" doesn't mean "Windows only"). Recommendation: keep it and leave it untouched.
- `demo/` (the earlier look) and the 40 MB of `docs/demo/*.mp4` once Aether has its own docs.

## 4. Pipeline notes for later phases

- **Voice output (Phase 3).** There is no text-to-speech at all. Gemini Live asks for audio and then discards it. Push-to-talk, wake word and spoken-reply interruption don't exist. Echo and noise handling come only from the browser.
- **Memory (Phase 5).** There is no persistent memory or history. Free-text "instructions" are added to every prompt.
- **Multi-agent work (Phase 7).** There is a single global `busy` state and one request at a time. Background work is excluded by design (PRODUCT.md:36-41).
- **Telemetry.** There is no latency, token or cost tracking. Gemini emits a `cost` callback that main.js never wires up.

## 5. Security notes

- The Gemini key travels in the WebSocket URL query string (`gemini-wire.js:17`).
- The ChatGPT path depends on the Codex CLI's experimental app-server API.
- Screenshots are never redacted. Only control names are filtered.
- `SendInput` into elevated windows is dropped silently under UIPI [I]. The error path won't fire.
- `ClipCursor` stays pinned if the process dies mid-click [I].
- macOS entitlements loosen library validation. This doesn't matter for Windows, but it should be reviewed.

## 6. Claude integration research (current Anthropic documentation, cached 2026-11)

- **SDK.** The official `@anthropic-ai/sdk` works from Node CommonJS. It needs `x-api-key` and `anthropic-version`, which is why `chat-completions.js:164` must stop hard-coding Bearer.
- **Models.** Prices are per million tokens, input / output.
  - Light: Claude Haiku 5.5 (`claude-haiku-5-5`), $0.10 / $0.50 (up to 100K-token prompts).
  - Standard: Claude Sonnet 5.5 (`claude-sonnet-5-5`), $2 / $10.
  - Advanced: Claude Opus 5.5 (`claude-opus-5-5`), $4 / $20.
  - All three have a 1M context window. Fable 5.2 ($8 / $40) is optional for the hardest planning.
- **Computer use.** Opus 5.5 and Sonnet 5.5 on the Claude API accept **only** `computer_toolset_20260801` (GA, no beta header). Screenshots must already fit the image limits: a long edge of 2576 px and 4784 visual tokens on 4.7+ models. An oversized screenshot is rejected, not resized.
- **Tool rules.** Forced `tool_choice` (`any` or `tool`) returns a 400 on Opus 5.5 and Sonnet 5.5. Use `auto` with `strict: true`. Thinking can't be turned off on Opus 5.5; use `effort` (`low` to `max`). Its default is `medium`.
- **Cost levers.** Prompt caching (a stable tools-and-system prefix), `count_tokens`, context editing to clear old screenshots, compaction for long sessions, and `usage` on every response for cost tracking.
- **Refusals.** `stop_reason: "refusal"` must be handled. Server-side `fallbacks` are available.
- **Subscriptions are not API access.** API use is billed in a Claude Console account, separate from claude.ai. Max, Ultra and Team plans include monthly API credits. Pro does not. Aether must ask for a Console sign-in or API key and must never assume a subscription covers it.

## 7. Corrections after the architectural review (2026-12-19)

The Phase 0 idle analysis blamed loops that the source shows can't be running in the measured state.

- **`watchActiveWindow` (200 ms).** It is started only when `process.platform === "win32"` (`main.js:2382`). It can't contribute to the Linux reading. On Windows it does run for the app's whole lifetime, and it is still measured there.
- **Waveform.** `wave.start()` runs only while listening, and `wave.stop()` cancels the animation frame (`bar.js:119`, `wave.js:69-80`). It is not an idle cost.
- **Display capture.** `releaseDisplay()` stops every track and clears `video.srcObject` (`bar.js:297-306`). It is called on `reset`, `release`, failure and version changes (`bar.js:470-510`, `633-638`). The stream is opened for a voice or task session, not at idle. Its lifecycle is now measured per state, not assumed.
- **Baseline conditions.** The 46% / 950 MB reading was taken on the **first-run setup window**, under **software rendering** (Xvfb, no GPU). Setup runs a canvas sky animation (`sky.js`, 30 fps). The reading is a setup-state number only. It is not "idle".

The Phase 1A benchmark (`scripts/bench.js`) now measures eight states separately: setup, normal idle, hidden, listening, capture active, executing, just after a task, and extended idle after several tasks.

## 8. Phase 1A measurements (2026-12-19)

**Windows CI (windows-latest, unchanged upstream code at `44e7f6b`).** These steps passed:

- `npm run check`
- the Electron smoke test **on the native Windows desktop**
- the Windows signature tests
- packaging

The packaged-speech step failed. `whisper-server.exe` started in 3595 ms and transcribed 11 s of audio in 3756 ms. After the check kills it, the next request didn't restart it within 30 s. That is a real Windows finding, tracked in TASKS.md.

**Benchmark (`npm run bench`, Linux 6.18, Xvfb with software rendering, Node 22, Electron 45.7.0, 15 s per state).** CPU is the sum over all processes, as a percentage of one core. Memory is the summed working set, which counts shared pages more than once. Linux reports no private bytes.

| State                        | CPU median                       | CPU p95                  | Working set median | Processes |
| ---------------------------- | -------------------------------- | ------------------------ | ------------------ | --------- |
| First-run setup              | 13.7%                            | 15.2%                    | 791 MB             | 6         |
| Normal idle                  | 0.5%                             | 0.8–1.3%                 | 611 MB             | 5         |
| Hidden                       | 0.5%                             | 14.5–17% (single spikes) | 611 MB             | 5         |
| Screen capture open (24 fps) | 12.0%                            | 13.0%                    | 814 MB             | 6         |
| Executing local commands     | invalid here (see below)         |                          |                    |           |
| Listening                    | not measured (no voice provider) |                          |                    |           |

- **Setup's cost is its own renderer** (7.5%) plus the GPU process (3.5%). That confirms the Phase 0 reading was a setup-state number.
- **"Executing" can't be measured on this machine.** There is no Linux input tool, so the first `scroll` opens setup to ask for access, and setup's animation is counted instead. The benchmark now flags this.
- **Timings from the same runs:**
  - start-up: app ready 166 ms, bar loaded 271 ms;
  - local command dispatch: 35.6 ms median, 36.5 ms p95. Almost all of that is the deliberate 35 ms wait for keys to be released in `run()`;
  - local command total: 40.4 ms median, 42.5 ms p95;
  - `stop()`: 1.4 ms median, 2.4 ms p95;
  - event-loop delay p95: under 1 ms in every state.
- **Targets on Windows (laptop):** idle CPU <1% and memory <300 MB _private_ still need measuring there with `npm run bench`. Electron's working set isn't the private figure the target names.

## 9. Windows UI Automation helper, measured in CI (2026-12-19)

Measured on windows-latest (GitHub runner) by the real-Windows tests in `test/windows-controls.test.js`, one run each. "Before" is commit `3d33dd4`, where a new PowerShell process compiled the C# for every call. "After" is commit `444cecd`, with one long-lived helper.

| Measure                                         | Before  | After                                              |
| ----------------------------------------------- | ------- | -------------------------------------------------- |
| First snapshot                                  | 1197 ms | 456 ms                                             |
| Second snapshot                                 | 541 ms  | 46 ms                                              |
| Match                                           | 665 ms  | 10 ms                                              |
| Compile test (PowerShell start plus `Add-Type`) | 6593 ms | 5443 ms (now also includes 11 request round trips) |
| Focus helper, first answer                      | 429 ms  | 275 ms (unchanged code; run-to-run variation)      |

These are single runs on a shared runner, so they show the size of the change, not exact figures. The helper is still stopped at the end of every task, so the first request of each task pays the start-up cost. Keeping it warm across tasks waits for laptop numbers (`03-phase-1c.md` section 03).

## 10. Phase 1C measurements (2026-12-19)

**Setup's sky animation** (commit `8b8c61d`). Measured with `npm run bench -- --setup` on Linux under Xvfb with software rendering, before and after on the same machine. Nothing provides input during the benchmark, so after the change the window goes quiet once the 30-second idle limit passes.

| Run  | Setup CPU median, before | After                                |
| ---- | ------------------------ | ------------------------------------ |
| 45 s | 12.8%                    | 10.5% (the first 30 s still animate) |
| 90 s | 13.0%                    | 4.0%                                 |

| Last sample of the 90 s run | Before | After |
| --------------------------- | ------ | ----- |
| Setup renderer              | 8.1%   | 0.3%  |
| GPU process                 | 3.4%   | 0.5%  |

**Frame deduplication.** The Codex and Gemini clients now use the shared helper (`app/frames.js`) with no change in behaviour. A dedupe for chat-completions providers was built, measured and reverted: the second request was 203,265 bytes without it and 203,406 with it, because those providers already send only the latest picture.
