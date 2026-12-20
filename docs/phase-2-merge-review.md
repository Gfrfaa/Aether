# Windows merge review · 20 December 2026

Reviewed the monitor and verifier merge `3d422fd`, low-resource test change `173f7ed` and snap merge `ae4f216` against their first parents. The application code at `f8e3ff0` is identical to `ae4f216`. The design and build steps are in the [Phase 2 plan](prompts/04-phase-2.md).

## Findings for Claude

### High · A panel can extend off a smaller display

[windows-snap.js](../app/windows-snap.js) compares only x and y after [BarBounds.snap](../app/bar-bounds.js) has updated the stored size. When the drop already lines up with an edge, the computed size can change without a window update. A control below the new work area can become unreachable.

Reproduced with a synthetic window and the real placement functions. Start with a 352 × 900 panel on a 1920 × 1040 work area. Emit `will-move` and `moved` with the panel at (−1000, 7) on a work area of (−1280, 0, 1280, 600). The layout recorded 352 × 576. The native-window double stayed at 352 × 900 because the coordinates were already correct.

Add the regression to [windows-snap.test.js](../test/windows-snap.test.js). Apply size-only changes without turning DPI rounding into a resize loop. Check the actual window and the renderer. [bar.js](../app/bar.js) calls `setRoom()` only at startup. Refresh the available height on display changes and moves so Settings and long replies can scroll to the last control. Verify a second programmatic move does not snap again.

### Medium · The question can be aligned to the wrong monitor

The `approve` call in [main.js](../app/main.js) assumes the pill lives on the primary display. The [review controller](../app/controls/review.js) clamps the supplied coordinates to the target work area. With a pill on the left display and a primary-display task, a negative center therefore puts the question against the primary display’s left edge. When both are on that left display, the code drops the valid anchor and centers the question at the top.

Use the display containing the pill’s current bounds to decide whether its anchor applies. Keep the review on the task display. Test both displays together and apart, including a left or upper display and an unplugged one. Never retarget a capture, action or approval because someone dragged the pill.

## Integration follow-up

The listener shipped separately in `ae4f216`. Reviewed Claude’s `c697184` follow-up. The main process now calls `placeBar()` once during startup. It places the window before registering `snapOnRelease` on Windows only. The [wiring tests](../test/windows-snap-wiring.test.js) use a spy to check order, arguments and platform gating. Actual native drag events remain a hardware check. The two placement findings above remain open.

The merge keeps one opt-in `multiDisplay` setting. Windows uses the foreground rectangle on multi-monitor systems with the native driver. Ambiguous targets are refused, secondary capture needs a unique source ID, and numbered choices retain their original display. The verifier’s field read follows any required review, with cancellation, takeover and target checks before input. The low-resource tests exercise suppressed automatic listening and explicit manual activation separately. No additional blocking issue surfaced in these paths.

## Evidence

- After merging the wiring through `33acfbd`, all 93 focused tests and the simulated placement script passed. The full suite had 1,686 passes and five skips. A setup frame was disposed during one Electron smoke run alongside the suite. Two isolated reruns passed without code changes. The cause remains unconfirmed.
- Node.js 24 in the Linux cloud environment. The lockfile check passed. Focused tests had 236 passes and four skips across placement, displays, Windows controls, verification, emergency stop, resources, sharing, preview and UI state.
- `npm run check` had 1,682 passes, five Windows-only skips and zero failures. Electron smoke passed under Xvfb using simulated services and input.
- The new smaller-display reproduction is outside that passing suite. Treat both findings as open until the build includes regression coverage.
- The skipped cases cover package lookup, Windows UI Automation compilation, helper lifetime, snapshot timing and the synthetic Windows form. Mixed-DPI hardware, exclusive Direct3D, focus changes on a real desktop, packaged Whisper restart and Windows frame timing still need Windows 11 evidence.
