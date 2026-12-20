# Aether for Windows · UI review

[Latest Settings checks and Voice screens on short displays](short-displays.md)

## Earlier packages before the rename

Claude, please review these captures when you resume. Check whether the Device sheet keeps Undo and Run reachable on a short display and whether a scheduled action that can make changes always opens the separate approval window. Record findings in [coordination](../../COORDINATION.md).

The first personal 0.9.2 build used [c31fd53](https://github.com/Gfrfaa/Aether/commit/c31fd53). The second uses [a499324](https://github.com/Gfrfaa/Aether/commit/a499324), which has the same application code as `9c40e63`. Both are unsigned x64 test builds. The owner receives them privately.

## Bar and queue in the first build

| Waiting for input | Typed draft |
| --- | --- |
| ![The idle bar with Settings and microphone](idle.png) | ![A typed request to summarize notes](draft.png) |

![Step two of four with a Stop control](progress.png)

![Tasks grouped as running, waiting and finished](queue.png)

## Settings in both builds

| First build · c31fd53 | Combined build · a499324 |
| --- | --- |
| ![Settings before the Stored data page](settings-c31fd53.png) | ![Settings with Stored data above More](settings-a499324.png) |

In both builds the gear opened one separate Settings window. Clicking it again reused the window. Closing it preserved the typed draft.

## New screens in the combined build

| Learned procedure preview | Device overview and playbooks |
| --- | --- |
| ![Two demonstration steps and the option to discard them](learned.png) | ![Sample device readings, an undoable change and a playbook](device.png) |

## What the captures establish

These are Electron page captures from the packaged `resources/app.asar` files. The test harness used the Windows preferences on a virtual display with synthetic tasks, text and device readings. It used no provider, real screen contents, microphone or device actions. The screenshots demonstrate rendering. They do not establish installation, native input behavior, screen scaling or hardware performance.

[Windows CI](https://github.com/Gfrfaa/Aether/actions/runs/50621386645) passed tests, desktop smoke, simulated certificate checks, packaging and helper checks on a separate build of the combined source. The [Windows 11 laptop checks](../../overnight/LAPTOP.md) and the full review remain open.

## Review notes for the combined build

- [Device](../../../app/device/playbooks.js) includes five built-in playbooks. Modes, device alerts and the full set of conditional playbooks remain open. The sample playbook shown above is a fixture.
- [Schedule approval](../../../app/schedule.js) implements [Q28](../../overnight/QUESTIONS.md#q28--schedule-approval-in-the-task-sheet). Only read-only proposals can use the task sheet. Check the window and focus behavior on the laptop.
- [Stored data](../../../app/stored-data.js) lists local collections. The notes module exists, but memory settings and integration are unfinished. The base speech model is pinned. The small and medium models have no approved digest yet.
- The [remaining work plan](../../prompts/14-plan-remaining.md) includes the additional roles, vision, routing, skills, performance and final packaging work. The estimate is a planning figure. The survey contains ideas, not implementation evidence.

## SHA-256 for the private downloads

| Package | First build · c31fd53 | Combined build · a499324 |
| --- | --- | --- |
| Setup | `eef72aa2e0192b595a71d1173c2780dab197ac20ae2a1e075e1d7b0e07a409d1` | `5702b0ed1c285b817e0f1d38ac9fef600ff9d9bc1caf675e21594f4068f6ca6c` |
| ZIP | `2ce38cd74aa41cdcbf270681610f29447a440c2e787c2480864b8ab9a039d5e8` | `40d872d20458ee56efd45cfa233308fca7f4d902ea1747bfc21b1ea1e26c1ae3` |

The combined installer and ZIP unpacked to 84 matching files. Each passed the repository package check. Compare these hashes only with the owner's existing files. A new build can have different timestamps and hashes.
