# Aether

Aether is a personal desktop assistant for Windows 11. You talk to it or type to it, and it can look at your screen and, only when you approve, click and type for you. Claude, through your own signed-in Claude Code, is the brain. Aether is the hands and the guard.

It is a single-user build for its owner, not a product for sale. It is not yet tested on real Windows hardware. Everything below describes what the code is built to do, not something measured on a laptop.

## Status

- **Built:** Phases 0 to 3 (audit, Claude through Claude Code with reliable control, the floating pill, real-time voice) plus slices of Phases 4 to 6 and the device manager. See [ROADMAP.md](ROADMAP.md) for each phase and what remains.
- **Not done:** the rest of Phases 4 to 10 (plan and recover, memory, skills and MCP, background agents, learning by demonstration, proactive help, packaging and performance targets), and everything that needs a real laptop to check.
- **Not tested on real Windows hardware yet.** CI runs on `windows-latest` with fake drivers. Start with [docs/FIRST-HOUR.md](docs/FIRST-HOUR.md), a 30-minute checklist that writes one results file.
- A feature-by-feature table of what is built and what has been checked is in [docs/overnight/FEATURE-TABLE.md](docs/overnight/FEATURE-TABLE.md).

## Install

[docs/INSTALL-WINDOWS.md](docs/INSTALL-WINDOWS.md) covers the unsigned installer from CI and running from a clone. Windows will warn about an unsigned build, because it is one.

## Safety rules

- **No API keys and no Claude login inside the app.** Aether never reads, stores or sends a Claude credential. It asks your own Claude Code whether you are signed in and nothing more ([DECISIONS.md](DECISIONS.md) D3).
- **Approvals.** Real clicks and keystrokes need your approval. No timer, model reply or synthetic event can approve for you.
- **Emergency stop.** A global shortcut (default Ctrl+Alt+Shift+S) stops everything. On Windows, Aether waits while you type or use another window and goes on by itself when you're done; Stop and Esc end the task.
- **Journal.** Each change Aether makes to your device is noted in a local journal before it starts and again with the outcome, so you can look back at it.
- **Nothing is sent without a click.** Local data does not go to a cloud provider unless you chose it and approved the send.

The full rules are in [SECURITY.md](SECURITY.md) and [PRODUCT.md](PRODUCT.md).

## Local models

Small local models can find buttons and check results on your own machine, so less leaves your computer. Claude still does all the understanding and planning. See [docs/overnight/LOCAL-MODELS.md](docs/overnight/LOCAL-MODELS.md).

## Documents

| Document                           | What it holds                        |
| ---------------------------------- | ------------------------------------ |
| [PRODUCT.md](PRODUCT.md)           | Every feature and its rules          |
| [SECURITY.md](SECURITY.md)         | Threats, boundaries and review rules |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the code fits together           |
| [DECISIONS.md](DECISIONS.md)       | Why things are the way they are      |
| [ROADMAP.md](ROADMAP.md)           | Phases and what is next              |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to change the code               |

## Credit

Aether started from Opensky 0.9.2 by Saad Kamal (MIT); see [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). Aether was called SkyFall until [DECISIONS](DECISIONS.md) D23.
