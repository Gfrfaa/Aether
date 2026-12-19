# Decisions

Each decision has a status: **Accepted** (in effect) or **Proposed** (waiting for architectural review). Newest last.

## D1 · Fork Opensky 0.9.2 as the base · Accepted · 2026-12-19

**Context.** The brief names saadkamal/opensky as the starting repository. It is MIT licensed and has a working Electron desktop agent with strong safety and test infrastructure.

**Decision.** The full tree was imported at `4c1b65e`. `LICENSE` and its copyright notice are kept. README.md names the source.

**Trade-off.** We inherit a codebase and its design choices. Some of them conflict with the brief:

- primary display only;
- no background work;
- no retrying of input.

These are recorded as gaps, not changed silently.

## D2 · Upstream roadmap moved, not deleted · Accepted · 2026-12-19

`ROADMAP.md` now belongs to SkyFall. Opensky's roadmap lives at `docs/upstream/opensky-ROADMAP.md`.

## D3 · Claude through the official SDK and the existing client contract · Proposed

**Options considered.**

1. **Anthropic Messages API through `@anthropic-ai/sdk`, as a new client in `app/anthropic.js`.** It reuses `WhisperGateway` and `ChatCompletions` (local STT, 20-round cap, abort, history) and keeps the current single `desktop` tool. *Recommended.*
2. **Claude's computer-use toolset in place of the `desktop` tool.** It is purpose-built, but it bypasses `commands.js validate`, the `effect` labels and the cost classifier's assumptions. It would need a new adapter that maps each toolset action onto `execute()` with the same checks. *Evaluate in Phase 1b behind a setting. Don't make it the default.*
3. **Claude Agent SDK.** It brings built-in file and bash tools, which SkyFall deliberately refuses ("no shell"). *Rejected for the desktop loop.* It could be reconsidered later for a sandboxed coding agent.
4. **Managed Agents.** The loop and the sandbox run in Anthropic's cloud, but our tools act on the user's own desktop and need local approval. *Rejected for desktop control.* It may suit background research tasks later.
5. **Keep reaching Claude through OpenRouter or Vercel.** It already works, but loses prompt caching, computer use and accurate usage figures, and adds a third party. *Keep as an option. Not primary.*

**Reasoning.** Option 1 is the smallest reviewable change, keeps every safety check in the path and gets prompt caching and token usage. It is about 200 lines plus tests, following the `openai.js` override pattern.

## D4 · Model routing by tier, measured before it is trusted · Proposed

Tiers:

- **Light:** Haiku 5.5. Classification, short replies, launching apps when the local fast path misses.
- **Standard:** Sonnet 5.5. Screen tasks, documents, the browser.
- **Advanced:** Opus 5.5. Planning, coding, recovery after failure.

Manual override is always available. The local fast paths (built-in commands, numbers, workflows) stay ahead of every model, at zero cost.

**Caveat from the documentation.** A lower effort on one stronger model can beat a cascade, and caches don't carry across models. The router is built behind a metrics module. Each tier's default is chosen from measured cost per completed task, not by assumption.

## D5 · No automatic retry of input stays · Proposed

The brief asks for "bounded retries". The inherited rule is that a click or a keystroke is never replayed automatically. The proposal is to keep that rule. A retry means a *new* plan from fresh observation, which goes through review again, with a budget of at most 2 replans per step and 20 rounds per task.

This meets "bounded retries" and "stop repeated unsuccessful behaviour" without re-sending uncertain input.

## D6 · Measure on the target laptop before optimising · Proposed

The Linux and Xvfb idle reading (46% of a core, about 950 MB) can't be compared with Windows and an RTX 4060. Phase 1 first adds a resource sampler and an idle benchmark script, and records Windows numbers. The fixes for I1 and I2 in AUDIT.md come after that, one at a time, each with a before and after measurement.

## D7 · Credentials · Proposed

A Claude key or Console sign-in is stored through the existing `safeStorage` slots. SkyFall never treats a claude.ai subscription as API access. It shows clearly that API use is billed separately.
