# Prompts

Each subphase of SkyFall is run from a written prompt, kept here. From 2026-12-20 (owner's choice): **Codex plans** and writes the prompt, **Claude builds**, and **Codex reviews** the diff against the prompt and these rules. Fable plans and reviews only when Codex is unavailable (owner, 2026-12-20). See `docs/COORDINATION.md`.

## Rules that do not change

1. **Claude only proposes actions.** SkyFall's own execution engine performs them, and every action passes SkyFall's permissions, approvals and verification.
2. **No credentials.** There are no API keys, no login inside SkyFall and no handling of Claude credentials. Sign-in belongs to Claude Code (`claude auth status` and `claude auth login`). SkyFall never:
   - reads, copies, parses or moves Claude Code's credential files, keychain entries or tokens;
   - runs its own OAuth flow against claude.ai;
   - embeds a webview of claude.ai or automates the Claude desktop app;
   - uses `--bare`;
   - passes `ANTHROPIC_API_KEY` to the child process;
   - uses a permission-bypass flag.
3. **Single-user, personal build.** The subscription is never proxied to another user, device or service. If SkyFall is ever distributed, this provider is replaced by bring-your-own-key (DECISIONS.md D3).
4. **Inert Claude process.** It runs with built-in tools disabled, and it starts on demand and ends with the request, on Stop or on quit. *(Revised by D18: when the routing work is built, one process may stay warm for up to 5 minutes between requests; nothing else about inertness changes.)* There is no idle inference. When Claude is unavailable, Level 1 and Level 2 commands keep working and the limitation is stated plainly.
5. **Evidence.** Never claim a result without it. Never fabricate test results or benchmarks. Never delete or weaken a test to get a pass.
6. **Releases.** Do not publish releases, merge to main or disable signature verification.
7. **Order.** Follow ROADMAP.md. No visual redesign before Phase 2.
8. **No replays.** Never automatically replay clicks, typing or other consequential actions (D5). Recovery starts from a fresh observation. Limits: 2 replans per step and 20 reasoning rounds per task.
9. **Repository rules.** AGENTS.md still applies: its code review rules, CommonJS, `node:test`, Prettier, fake drivers and synthetic inputs. DESIGN.md applies to anything a person sees. New UI strings need Korean and Chinese entries in `app/i18n.js`.
10. **Measure before optimising** (D6). Windows 11 comes first.

11. **The brief decides product design.** `00-project-brief.md` is the source of truth. Where DESIGN.md (the old Opensky design) disagrees with section 13 of the brief, the brief wins. DESIGN.md is rewritten to match it when Phase 2 starts, not before.

12. **Weekly usage budget.** Claude uses at most 60% of the owner’s weekly usage for SkyFall and pauses at that point until the weekly reset. Claude uses Sonnet by default and reserves Opus for security-sensitive code in `app/intelligence/*`, desktop-control batches and consent. Codex writes short plans in priority order and reviews each change once. Skip a second review round.

## Files

- `00-project-brief.md`: the owner's original project brief, word for word.
- `01-phase-1.md`: the owner's Phase 1 prompt, word for word.
- `02-phase-1b.md`: Phase 1B, written by the lead.
- `03-phase-1c.md`: Phase 1C, written by the lead.
- [04-phase-2.md](04-phase-2.md) covers the Windows floating pill, state transitions, Settings and verification.
- [05-phase-3.md](05-phase-3.md) covers spoken replies, barge-in, push-to-talk and languages on Windows.
- [06-phase-4.md](06-phase-4.md) covers the gaps in planning, verification and recovery: honest completion, the plan in the state, criteria and checkpoints.
- `07-phases-7-8-9-device.md`: the owner's prompt for Phases 7, 8, 9 and the Device Manager, as pasted.
- [08-plan-7-8-9-device.md](08-plan-7-8-9-device.md) is the master plan for Phases 7, 8, 9, the Device Manager and local limbs, with its security review.
- `09-addition-local-limbs.md`: the owner's addition, local limbs and Claude brain (D16), as pasted.
- `phase-1a-review-fixes.md`: four fixes from the Phase 1A review, plus the macOS CI failure.
