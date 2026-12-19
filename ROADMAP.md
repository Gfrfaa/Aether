# SkyFall roadmap

Windows 11 first. Safety, tests and measurement apply from Phase 0 onwards. Every phase ends with a report: summary, files changed, test results, performance, known issues and next steps. Working features are never removed silently. Opensky's own roadmap is kept at [docs/upstream/opensky-ROADMAP.md](docs/upstream/opensky-ROADMAP.md).

| Phase | Goal | Exit criteria |
| --- | --- | --- |
| **0 · Audit and baseline** ✅ (in review) | Understand the code, establish a baseline and write the docs | AUDIT, ARCHITECTURE, DECISIONS, TASKS and this file; tests green; smoke green; Windows CI result recorded |
| **1 · Claude and reliable control** | A direct Claude client, a router, metrics and the fork identity | `app/anthropic.js` with tests on a fake server; tier routing with manual override; per-request latency, tokens and cost; Windows idle benchmark; update feed and app ID moved to SkyFall; atomic preferences write; IPC sender checks |
| **2 · Floating pill UI** | Apple-inspired glass pill with the states idle, listening, thinking, executing, speaking, confirm, done and error | Drawn in `design/prototype.html` first; Segoe UI Variable; snapping and multi-monitor placement; reduced motion; 60 fps; first visual feedback within 100 ms; no idle animation loops |
| **3 · Real-time voice** | Streaming STT and TTS, barge-in, push-to-talk, optional wake word, English, Hindi and Hinglish | Interrupting a spoken reply stops audio within 150 ms; push-to-talk; the mic indicator is always visible; CUDA Whisper build measured on the RTX 4060 |
| **4 · Plan, verify, recover** | Task state; Understand → Plan → Execute → Observe → Verify → Recover | Structured state per task; checks that the expected state was reached; bounded replanning (D5); checkpoints; no claim of success without evidence |
| **5 · Memory** | Working, episodic, semantic and procedural memory, stored locally | A memory screen to view, edit, delete, export and disable memory, plus private sessions; secrets and sensitive screen content are never stored |
| **6 · Skills and MCP** | SKILL.md skills, custom tools, MCP | Permissions per skill; versioning; enable and disable; tool output treated as untrusted |
| **7 · Background work and multiple agents** | Task queue; at most one agent controls input | Pause, resume and cancel; app APIs preferred over input; no surprise takeover of the mouse, keyboard or active window |
| **8 · Learning by demonstration** | "Watch how I do this" becomes a reusable procedure | Opt-in recording; semantic targets; recording pauses around sensitive input; preview and approval before saving |
| **9 · Proactive suggestions** | Subtle suggestions the user can dismiss | Off by default; no continuous monitoring |
| **10 · Performance and packaging** | Targets met on the reference laptop; signed installer | Idle CPU below 1%, RAM below 300 MB, GPU near zero, measured separately from model workloads |
