# Overnight report: Phase 1 complete

Final update: 2026-12-19, about 23:00 UTC. Branch `claude/clever-bell-vd6zqr`, head `8e3a282`, PR #1 (draft). Phase 2 has not been started, as asked.

## 1. Finished

Phase 1 is done: the 1A review fixes, then 1B, then 1C. There are 118 commits since the Phase 1A report. Every change was built by an Opus agent and checked by a fresh Fable reviewer. Six full reviews found about 75 issues, and every one was fixed or is listed in TASKS.md.

### Phase 1A review fixes (your four items, plus the macOS CI failure)

| Item                                       | What changed                                                                                                     | Main commits                    |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| 1. Stop shortcut never fails silently      | A notice appears if the keys moved or none could be registered. The state is in settings data.                   | `6fc2f69`, `04b63e5`            |
| 2. Stop and open-bar shortcuts can't clash | The stop is registered first, synchronously, and avoids the bar's keys.                                          | `5471bf2`, `547a5a9`            |
| 3. Upstream publisher removed              | Updates need Aether's own repository and publisher. Signature checks are kept.                                   | `7d4838e`, `decc450`            |
| 4. Claude detection fails safe             | Covered by `scripts/claude-detect.js`.                                                                           | `ddda613`, `36b1f26`            |
| macOS CI                                   | The real cause was slow window start-up on hosted Macs. Diagnostics were added and the fix is based on evidence. | `3a0bb2b`, `f49a274`, `6bd0ee1` |

### Phase 1B

- **Claude through your signed-in Claude Code** (`e74829f` and others, then the review fixes).
  - It uses `claude -p` with no tools.
  - Claude only proposes steps. Aether checks every value, then runs the steps through its own approvals and guard.
  - Aether never touches credentials, never uses `--bare`, and passes no API-key variables to Claude Code.
  - Each round's text goes as one JSON object, so injected text can't pose as your request.
- **Settings** (`2611364`..`9b82910`): Claude can be chosen only once it is ready. Connect, Cancel sign-in, Install, Check again and Disconnect are available, built from existing components only.
- **Task record, verifier and bounded recovery, wired into the app** (`a7bd8c6`..`ba7a6c5`).
  - A step that may already have happened is never repeated.
  - At most 2 replans per step and 20 rounds per task.
  - Enforcement applies to Claude only (Q3), so nothing that worked before changed.
- **Level 1 commands** (`f02e784`, `0882521`): volume, media and window keys, plus Hindi and Hinglish phrases. A typed or spoken "stop" is handled locally.
- **Windows UI Automation**:
  - One long-lived helper serves every request. Measured in CI: snapshots went from 541 to 46 ms and matches from 665 to 10 ms.
  - It now sees text fields, combo boxes, lists and scrolling areas.
  - It gives the verifier read-only facts about the focused field. The value is read only when asked, never for password fields, and is kept only as a count, a length and a keyed hash.
  - A real-Windows CI test now runs against a synthetic form and passes.

### Phase 1C

- **Sensitive-app exclusions**:
  - Password managers, Windows Security, UAC and the sign-in prompt are covered by default.
  - It is checked before every capture and input, re-checked when a picture arrives, and covers pointing too.
  - Model requests are refused up front.
  - Four entries can't be removed.
  - The CLI has the same rules (`12fa9fd`).
- **Capture lifecycle**: the stream is released on every exit path, and nothing captures at idle.
- **Quit**: one registry ends every helper Aether starts.
- **Frame dedupe** through a shared helper for Codex and Gemini.
- **Multiple monitors** behind `multiDisplay`, which is off by default. With it off, the numbers are proved identical to before.
- **Interface state model and channel**, ready for Phase 2. The bar's look is unchanged.
- **Resource policy and a `lowResource` setting**.
- **Setup's sky animation rests when the window is idle**. Measured: setup CPU went from 13.0% to 4.0% over 90 s (AUDIT.md §10).

## 2. Test results as run

- **`npm run check` on a clean copy of `8e3a282`:** 1,647 tests. 1,641 pass, 0 fail, 6 skipped: 5 need real Windows, which CI runs, and 1 needs GNOME.
- **Linux smoke test** (real Electron, unprivileged user, sandbox on): passes.
- **CI at the final head `1eb4107`:** Ubuntu, macOS and Windows all pass, including the real-Windows UI Automation tests and packaging.
- **Not run anywhere:** your laptop, a real Claude Code request, or real multiple monitors.

## 3. Skipped or reverted

| What                                                                                             | Why                                                                                                              |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Reverted: frame dedupe for chat-completions providers (`a664ea6`)                                | Measured 141 bytes larger, not smaller.                                                                          |
| Reverted: spoken "stop" for OpenAI Realtime (`cf2659a`)                                          | It added billed transcription and up to 2 s of delay per voice action (Q4).                                      |
| Not done: enforcing duplicate prevention for non-Claude providers                                | It would have broken "type, then press Enter" (Q3).                                                              |
| Not done: screenshots to Claude                                                                  | Off until the laptop probe proves an image reaches it. Until then Claude answers and opens apps or folders only. |
| Not done: settings pages for the stop shortcut, sensitive apps, `lowResource` and `multiDisplay` | They need a Phase 2 design.                                                                                      |

Codex: its branch `codex/skyfall-local-verification` had no commits of its own when work resumed, and none arrived on our branch overnight, so there was nothing to merge.

## 4. Questions waiting for you

See [QUESTIONS.md](QUESTIONS.md):

- **Q1:** how screenshots reach Claude.
- **Q2:** `--bare` may become the default.
- **Q3:** enforce duplicate prevention for other providers?
- **Q4:** spoken stop on OpenAI Realtime.

## 5. To run on your laptop

See [LAPTOP.md](LAPTOP.md). The most useful, in order:

1. `node scripts/claude-detect.js`
2. `node scripts/claude-probe.js --yes-use-my-subscription`. This one shows whether Claude can see screenshots and whether the flags work.
3. `npm run check` and `npm run smoke`.
4. `npm run bench`.
5. The two-monitor check before turning on `multiDisplay`.

## 6. What I'd do next

1. Run the laptop scripts. If the probe says "Image seen: yes", turn on image input for Claude, which unlocks real screen actions.
2. Decide Q3 once Windows typing can be verified (it now can, from UI Automation). Then extend enforcement to all providers.
3. Start Phase 2, the floating glass pill, from `docs/prompts/00-project-brief.md` §13. Rewrite DESIGN.md first, as you asked.
