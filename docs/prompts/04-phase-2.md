# Phase 2 · Windows 11 floating pill

Codex owns the Windows UI for 2B through 2D. Claude owns main-process wiring, preload and IPC. Coordinate each change in the shared log. Follow [standing rules](README.md), [claims](../COORDINATION.md), [brief §§13–16](00-project-brief.md) and the revised [DESIGN.md](../../DESIGN.md). **Prioritize 2A and 2B.** If budget runs short, finish the current tested change, record the next step and pause at the limit. Keep existing behavior on other platforms.

## 2A · Keep controls reachable

Keep the Windows-only startup hook from `c697184`. Fix the two [review findings](../phase-2-merge-review.md) separately, with failing tests first.

- Drop a tall panel onto a shorter display at the same x and y as its snapped position. Check native height, scroll to the final control, then shrink to the pill. No repeated snap on resize.
- Place the pill and review on the same secondary display, then on different displays. Align only when they share a display. The task target must never follow the pill.

## 2B · Prototype first

Add Windows entries in [prototype.html](../../design/prototype.html) for all nine [states](../../app/ui-state.js), typing, recording, reply, Settings, refusal, timeout and failure. Start with the existing bar screens. Use a dedicated capsule radius token because Windows currently overrides `pill` to 8 DIP. Keep the trusted question separate. Use synthetic examples and audio.

Update flows, components and PRODUCT.md. Run `npm run design` and `npm run design:screens -- <name>`. Inspect and show the owner the pictures before implementing new surfaces. Verify Stop placement, light and dark backgrounds, opaque fallback, reduced motion, keyboard focus and 200% text.

## 2C · Render state, then style the pill

First connect the existing main-to-bar `state` channel. [preload.js](../../app/preload.js) filters it out today. Allow only receipt, validate the payload and retain existing `ui` effects for drafts, audio, capture, notices and replies. Next apply the prototype using shared tokens and components. Test the actual renderer with synthetic events.

| Exercise | Acceptance |
| --- | --- |
| Idle → listening → typing | Real level drives the waveform. Typing ends listening. Denied access still allows typing. |
| Thinking → executing → awaiting approval → executing | Show only known progress. Voice staying on cannot replace executing. Only the trusted window can approve. |
| Refusal, timeout, Stop or target change | No pending input. Preserve every BAR and ASK rule. |
| Paused, error and recovery | Keep the request. Offer valid choices. No automatic replay. |
| Completed → new request within two seconds | Replace success immediately. Stale timers cannot clear new work. Preserve unread replies and scroll position. |
| Recording and speaking | Keep Stop and the recording timer. Use a playback fixture for speaking until Phase 3. |

## 2D · Separate advanced Settings

Reuse existing pages and validation in a dedicated window. Scope IPC to the intended frame. Test repeated opening, unsaved edits, shortcut capture, focus return, monitor loss and quit. Confirm no unintended listening, task changes or approvals.

## 2E · Verify and report

Run these checks with Node.js 24 and reviewed dependencies. Add regression tests for each change.

```powershell
node scripts/check-lockfile.js
node --test test/design.test.js test/bar-bounds.test.js test/windows-snap.test.js test/windows-snap-wiring.test.js test/ui-state-wiring.test.js test/preload.test.js test/approval.test.js test/emergency.test.js
node scripts/start.js scripts/check-windows-snap.js
npm run check
npm run smoke
```

Test Korean, Chinese, RTL, keyboard-only use and screen-reader announcements. On Windows verify real drags at 100–200% scaling, a smaller screen left and above, taskbar changes and removal during review. Follow [consent rules](../../AGENTS.md). The hidden-window check simulates drag events.

Report changed files, pictures, tests, hardware, open issues and next steps. Trace input to first presented feedback against 100 ms, including cold and warm sample counts, p95 and maximum. Check delivered frames against 60 fps and verify no idle or hidden animation loops. Separate optional model workloads and virtual results from native Windows measurements. Leave unmeasured targets open.
