# Tasks

Status markers: `[x]` done, `[ ]` pending, `[~]` in progress. The IDs (I1, R1 and so on) refer to [AUDIT.md](AUDIT.md).

## Phase 0 · Audit and baseline

- [x] Import Opensky 0.9.2, keeping the MIT license and attribution (PR #1)
- [x] Read the structure, AGENTS.md, CLAUDE.md, SECURITY.md, PRODUCT.md and DESIGN.md
- [x] Trace voice/text → model → action
- [x] Audit capture, input, safety, UI, build, CI and tests
- [x] Baseline: `npm run check` (846 of 850 pass, 0 fail) and `npm run smoke` pass on Linux
- [x] Rough idle reading on Linux/Xvfb (46% of a core, about 950 MB)
- [x] Research Claude integration options (DECISIONS D3)
- [x] Write ARCHITECTURE, AUDIT, ROADMAP, TASKS and DECISIONS
- [~] Windows CI (`windows-latest`) result on PR #1
- [ ] Baseline on the real target laptop (Windows 11, i7-13th gen, RTX 4060): `npm run check`, `npm run smoke`, idle CPU/RAM/GPU over 5 minutes. **Needs the user's machine**
- [ ] Architectural review of D3–D7

## Phase 1 · Proposed backlog (not started)

- [ ] Write the client interface down (`app/client.d.ts` or a JSDoc contract) and test it
- [ ] Make the auth header in `chat-completions.js` overridable, and map 529 errors
- [ ] `app/anthropic.js`: Messages API, streaming, image blocks, `tool_use`/`tool_result`, prompt caching, refusal handling. Tests on a fake server
- [ ] Register the provider in `providers.js`, `ai.js`, `connections.js`, setup, settings and i18n. Update SECURITY.md and PRODUCT.md for the new destination
- [ ] Metrics module: latency per stage, `usage` tokens, estimated cost, CPU/RAM sampler
- [ ] Router: light/standard/advanced with manual override
- [ ] R1/R2: SkyFall update feed, app ID and identity, migrating userData from "Opensky"
- [ ] R3: rewrite AGENTS.md and copilot-instructions for SkyFall, keeping the safety rules
- [ ] I7: atomic preferences write, with a test for a corrupted file
- [ ] I8: sender checks on all IPC handlers, with tests
- [ ] I9: direct tests for `controls/review.js`
- [ ] I11: change the Windows default shortcut and add a global emergency stop that is always registered
