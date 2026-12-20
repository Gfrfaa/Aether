# Phase 2 · Windows floating pill

Claude builds the Windows 11 interface in reviewable changes. Codex reviews each change against this plan. Read [coordination](../COORDINATION.md), the [standing rules](README.md), [brief §§13–16](00-project-brief.md), [Windows design](../../DESIGN.md), [product rules](../../PRODUCT.md) and [merge review](../phase-2-merge-review.md). Claim files before editing. Keep existing behavior on other platforms. Leave voice synthesis, new providers, credentials, distribution and release work outside this phase.

## 2A · Resolve placement and draw the interface

1. Finish the already claimed Windows integration. Wire `snapOnRelease(bar, screen, layout)` once during bar creation. Cover the real setup path with the fake Electron harness. Resolve the two placement findings in the merge review, with a failing regression test first. A manual move can snap. A programmatic resize cannot initiate another snap. Do not infer the task’s target from the bar.
2. Use the revised DESIGN.md as the spec. Start with `bar`, `bar-listening`, `bar-working`, `bar-paused`, `bar-reply` and `ask-send` in the [catalogue](../../design/SCREENS.md). In [the prototype](../../design/prototype.html), add Windows entries for every state below, plus typing, a long reply, recording and the advanced Settings window. Show the review card in its own window. Include refusal, timeout, lost microphone access, a failed request and a usable recovery path. Use synthetic data only.
3. Document each entry in FLOWS.md, COMPONENTS.md and PRODUCT.md. Generate tokens and screenshots with `npm run design` and `npm run design:screens -- <name>`. Inspect and show the owner the pictures before building new surfaces in the app. Keep token changes isolated. Do not edit generated files or raise legacy limits.
4. Supply a short comparison over a bright and dark desktop, including opaque and reduced-motion variants. Verify readable text, focus rings, and consistent Stop placement. Use local materials with an opaque fallback. Never capture desktop pixels to fake blur.

**Exit.** Snapping passes its integration tests. A reviewer can navigate every prototype state and failure path. No production renderer redesign precedes its prototype.

## 2B · Connect state without changing control

[main.js](../../app/main.js) already publishes `state` from [ui-state.js](../../app/ui-state.js). [preload.js](../../app/preload.js) currently filters it out. Add only the required receive path to the bar. Test that the renderer cannot send that channel, supply an approval, or read events meant for another window. Preserve context isolation, sandboxing and the sender checks. Handle first load, reload and shutdown without duplicate listeners.

Use the presentation state to select the visual mode. Preserve existing `ui` effects for drafts, microphone and capture lifecycle, settings, replies, notices, release and cancellation. Keep the existing renderer as a fallback until the first valid snapshot. Validate incoming values, use text nodes, and preserve the last safe controls on an invalid payload. State messages must never trigger execution or authorize actions.

| Exercise | Expected result |
| --- | --- |
| Idle → listening → typing → Stop | Actual audio drives the level. Typing ends listening. Stop remains reachable. Denied access offers typing. Suppressed automatic listening stays idle. |
| Thinking → executing → waiting → executing | Show current status, then the action. Show progress only for a known total. After review closes, show executing even if voice remains on. Never restart the microphone to change the visual state. |
| Waiting → decline, timeout, Escape or target change | The trusted window closes. No pending or stale action runs. Preserve the draft and show the existing explanation. |
| Executing → paused → Carry on or Stop | Pause on takeover. Resume only on an explicit valid choice after checking the target. Stop clears pending work. |
| Executing → completed → new request within two seconds | Replace the success immediately. A stale success timer cannot erase the new request. Preserve streamed replies and scroll position. |
| Failure → recover or dismiss | Render the main process’s available recovery choices. A retry must never replay a click, keystroke or uncertain action automatically. |
| Recording, speaking and hidden states | Keep the recording timer and Stop. Use a fixture for speaking until Phase 3. Hidden and idle surfaces have no continuing animation callbacks. |

**Exit.** Exercise the real renderer with synthetic messages in addition to testing the state model. Test both transition orders where legacy UI messages and state snapshots arrive separately. Retain all existing coverage, including tests that describe the old renderer’s two known divergences.

## 2C · Build the pill and review surface

- Use [shared styles](../../app/ui.css), [builders](../../app/ui.js) and generated tokens. Scope changes to Windows. Keep the 240 × 42 DIP idle footprint, Segoe UI Variable, a persistent editor, real microphone data and one polite live region. Preserve IME composition, keyboard selection, draft text and focus through updates.
- Animate only visible changes. Cancel previous transitions on new state, Stop, hide or teardown. Keep the native bounds large enough during growth and shrink them when the content settles. Handle interrupted and zero-duration transitions without leaving invisible click targets.
- Keep the [review controller](../../app/controls/review.js) separate. Preserve actual proposal text, the 400 ms accidental-click guard, long-text scrolling, mandatory human checks and the 24-second denial timeout. Preserve every ASK rule and the pre-input target check. Match the card visually. The pill can only wait or stop.
- Keep light, dark and high-contrast desktops legible. Verify 100% and 200% text, keyboard-only use, screen-reader announcements, Korean, Chinese, RTL and long labels. Keep capture and microphone indicators truthful even when the task state changes.

**Exit.** The transition table passes through the live renderer with fake drivers. A hidden bar stays hidden, a parked bar returns correctly, and the configured emergency stop works throughout. Log no prompts, screenshots or private field values.

## 2D · Separate advanced Settings

Move advanced controls into one dedicated window opened from the pill and tray. Reuse the existing settings behavior and validation. Inventory the current pages and preserve access to them, including provider setup, permissions, languages, shortcuts, exclusions, low-resource behavior and monitor selection where supported. Do not expand privileges to share a preload. Scope each IPC method to the intended frame and validate inputs in the main process.

Opening twice focuses the existing window. Closing or cancelling preserves unsaved-work protections, restores appropriate focus and never starts listening or approves a task. Test close during shortcut capture, permission setup, an active task and shutdown. Confirm the window remains reachable after monitor loss.

## 2E · Verify and report

Run these checks in a reviewed checkout with Node.js 24 and the repository dependencies.

```powershell
node scripts/check-lockfile.js
node --test test/design.test.js test/bar-bounds.test.js test/windows-snap.test.js test/ui-state.test.js test/ui-state-wiring.test.js test/preload.test.js test/approval.test.js test/keyboard-approval.test.js test/emergency.test.js
node scripts/start.js scripts/check-windows-snap.js
npm run check
npm run smoke
```

Add tests for the new wiring, renderer and Settings. Use fake inputs, a synthetic waveform and local fixtures. The hidden-window script simulates drag events. On Windows 11 verify real dragging at 100%, 125%, 150%, 175% and 200%, including a smaller monitor left of and above the primary. Open and close a tall sheet, change taskbar geometry, drag away from a snap, remove a display during review and verify approval placement with the pill and target on different monitors. Keep live provider, microphone, capture and desktop input tests subject to [repository consent rules](../../AGENTS.md).

Measure first visible feedback from the input event to the first presented frame that reflects it. Use a frame trace, separate warm and cold runs and report sample count, median, p95, maximum and any response above 100 ms. During expansion, listening and cancellation, report delivered frame cadence and missed frames against the 60 fps target. Verify idle and hidden windows have no animation loop. Report idle CPU, memory and GPU separately from optional speech and model processes. Record OS, hardware, scale, refresh rate, power mode and whether rendering is virtual or hardware accelerated.

Finish with a Phase 2 report listing commits, files, screenshots, test results, measurements, unresolved defects and untested hardware. Leave any unmeasured target open. Update the shared log and release claims. Do not publish or merge to main.
