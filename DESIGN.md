# Aether design

## The Windows 11 pill

Aether stays near the edge of the desktop. At rest, the pill holds a small mark, a field labelled “Ask Aether” and a microphone button. Press Ctrl + Space to bring it forward. Typing works with the microphone off. As a task progresses, the middle of the pill changes from a request to a short account of what is happening. Stop stays at the trailing end.

This is the Phase 2 design target from [the project brief, sections 13–15](docs/prompts/00-project-brief.md). The [screen catalogue](design/SCREENS.md) records the current prototype. Until each Windows screen is redrawn, use it for behavior and content. Preserve existing setup, provider choices, built-in commands, translations, replies, recording and recovery. The [original Opensky guide](docs/upstream/DESIGN.md) documents inherited surfaces outside the Windows redesign. They keep the old look until the restyle in [RESTYLE.md](docs/overnight/RESTYLE.md) is built. The glass is ported from [glisse](THIRD-PARTY-NOTICES.md) (decision D12).

## Rules

Keep these numbers stable for reviews. The [product rules](PRODUCT.md) and [security boundaries](SECURITY.md) apply throughout.

1. **One primary action.** Give it a verb that explains the outcome. In a sheet it sits at the bottom right in English. Keep the safe exit visible.
2. **Keep a way back.** A refusal or failure explains what happened and preserves the request. Recovery requires a deliberate choice. Never replay an uncertain input.
3. **Start small.** Show one useful next step. Put advanced controls in a dedicated Settings window reachable from the pill and tray.
4. **Preserve consent.** The trusted review window names the action, destination and actual content. Only the review flow can authorize a single action. Silence, dismissal and timeout deny it. Preserve every ASK rule.
5. **Provide a keyboard path.** Every visible control has a name, focus indication and keyboard equivalent. Preserve the restrictions on voice approval.
6. **Keep Stop within reach.** While listening, working, reviewing, recording or speaking, use the same trailing white circle with a square glyph. Never move it to make room for another control. Keep Escape and the configured emergency shortcut effective during transitions.
7. **Show what is active.** Identify microphone use and screen capture independently of task state. Name the recipient before anything leaves the computer. No transcript of text being injected, private field values or model rationale in status labels.
8. **Make the whole row work.** A settings row and its switch perform one action with one Tab stop. Keep separate actions separate.
9. **Fit the available space.** Grow for useful content, preserve the chosen edge and return to compact size. Transparent margins must never catch desktop clicks.
10. **Use tokens.** Colors, type sizes and corners come from [tokens.json](design/tokens.json). Generate [tokens.css](app/tokens.css). Reuse [UI builders](app/ui.js) and [shared styles](app/ui.css). Explain new tokens in their own commit.
11. **Keep text readable.** At least 13 CSS pixels and 4.5 to 1 contrast for words. Pair every color cue with text or a distinct shape.
12. **Respect Windows.** Use Segoe UI Variable, then Segoe UI and the system font. Use Windows terms and keys. Windows owns permission prompts. Never imitate a system dialog in the app.

## Shape and material

| Element | Windows specification |
| --- | --- |
| Compact pill | 240 × 42 device-independent pixels (DIP), fully rounded ends. A 28 DIP mark, flexible middle and 30 DIP action with consistent insets. |
| Expanded pill | Use the existing 320 DIP typing width and allow up to 400 DIP for status. Let long content wrap in a sheet. Never squeeze Stop, the editor or live indicators out of view. |
| Reply or recovery | Start at 352 DIP wide. Fit the work area. Keep the header and exit reachable and scroll the body. Save the reading position across streamed updates. |
| Approval | Use the separate review window with the same material and aligned edges. Put the real action and consequence first. Preserve the refusal button, timer, long-text reading guard and trusted input checks. |
| Settings | A separate, keyboard-accessible window with a clear title and back path. Preserve edits, pending permissions and shortcut recording. Closing it must leave the task and chosen pill position intact. |

## Liquid glass

Aether is made of one material: **smoked liquid glass**. It is dark enough that white text passes over a white desktop (7 to 1 for the main text) and clear enough that the rim, the light and the motion read as glass. It replaces the inherited Opensky look (sky blue, clouds, mountains, the blue paper-plane mark). Nothing in the Windows design may use those colours, pictures or names. The one accent is `iris`, a soft violet used for activity, listening level and focus. The mark is a glass bead.

The brief (section 13) wins over this file: minimal, soft transparency, subtle depth, natural springs, monochrome with a restrained accent. Do not add neon, big gradients or decorative animation.

### What glass is made of

Build every surface in this order. Names are in [tokens.json](design/tokens.json).

| Layer | How | Tokens |
| --- | --- | --- |
| Frost | Blur and saturate what is behind. In the app Windows acrylic does this for separate windows. The capsule uses a plain tint if acrylic cannot be shaped | `glass-blur`, `glass-saturate`, `glass-bright` |
| Tint | A top-to-bottom smoke gradient. Deeper at the bottom so the pill looks thick | `glass-top`, `glass-bottom` |
| Rim | A 1.25 px ring lit from the top left. Its reflection lights the bottom right. A patch of it follows the pointer | `glass-rim`, `glass-rim-soft`, `glass-rim` width |
| Edge | A 1 px line so glass is visible over black, and a faint warm and cool fringe on opposite edges | `glass-edge`, `glass-chroma-a`, `glass-chroma-b` |
| Thickness | A soft inner glow at the edge, a lighter lower edge, a long drop shadow and a tight contact shadow | `glass-sheen`, `glass-drop`, `glass-contact` |
| Specular | A soft highlight that rests at the top left and follows the pointer | `glass-spec` |
| Lens | A bezel that bends the content **inside the window** by Snell’s law: the level wave, switch thumbs, slider knobs and the selected segment | `glass-bezel`, `glass-refraction`, `glass-curvature`, `glass-chroma`, `glass-specular` |

### What glass cannot do

A filter bends only what its own window draws. A transparent Electron window **cannot refract the desktop behind it**, and Aether never captures the desktop to fake it. So:

- The capsule and sheets show frost, tint, rim, edge, thickness and light. They do not bend the desktop. Do not promise or draw refraction of the desktop.
- Real refraction is used where the content is ours: the listening and speaking wave bends at the pill’s rim, and thumbs bend the track under them.
- On Windows 11 the separate Settings and review windows may ask for `backgroundMaterial: "acrylic"`. It blurs the real desktop but fills the whole window rectangle with Windows’ own 8 DIP corners. It cannot be shaped into a capsule. Whether a capsule can use it is unproven: measure it on hardware. If not, the capsule uses the tint only and a higher tint.
- Chromium supports `backdrop-filter: url(#filter)` with `feDisplacementMap`. Safari and Firefox do not matter here.

### How glass reacts

| Reaction | What happens | Stops |
| --- | --- | --- |
| Pointer light | The specular and the rim patch follow the pointer, updated at most once a frame | When the pointer leaves, the light settles at the top left |
| Press | The control grows 6 px along its longer side, a ring spreads from the touch point (`ripple`, 520 ms) and it springs back a little past rest | After the spring settles |
| Drag | While dragged the pill stretches along its way, up to 6%, and trails the pointer a few pixels. On release it springs back | After the spring settles |
| Change of shape | The window jumps to its final size at once. The glass stretches along the move (up to 6%) and settles with a spring (stiffness 600, damping 46). Margins stay click-through | After the spring settles |
| `listening` | The glass fills like a liquid. The wave rises to the right of the label and its height is the real microphone level. A flat line means silence | When listening ends |
| `thinking` | A slow light crosses the glass inside it, one pass every 2.6 s, in iris | When thinking ends |
| `executing` | Steady. A faint iris glow at the edge and no motion | |
| `error` and refusal | A warm tint and two small swings of 4 px, 360 ms. The tint stays while the error does | After the swings |
| Hover and focus | Hover lights the specular. Focus draws the 2 DIP iris outline, 3 DIP away | |

One frame loop serves all springs. It runs only while something moves, at 60 frames per second at most, and stops when the window is hidden. At rest Aether draws nothing and uses almost no processor time. Animate only transform, opacity and the `scale` and `translate` properties. Never animate blur, filters or layout.

### When glass steps back

- **Reduced motion** (Windows animations off): static glass. No springs, no ring, no swings, no shimmer. The wave shows the level as a still shape and the tint still marks an error.
- **Transparency off, more contrast or forced colors:** a solid `smoke-solid` surface with a 1 px outline. No blur, rim, light or lens.
- **Light and dark desktops:** the tint is dark enough on both. Check white, black and a busy picture, and keep text at 4.5 to 1 (7 to 1 for the main text) over all three.
- **Keyboard:** focus needs no hover. Press feedback also plays for Enter and Space, at least 120 ms.
- **200% text:** the capsule grows into a rounded sheet. The glass layers stay inside the corners.

Reduced motion, transparency and contrast are read from Windows at startup and when they change.

The existing Windows `pill` radius is 8 DIP, so the floating capsule uses its own `capsule` token (fully rounded ends on every system). Keep regular Windows sheets and buttons on their own radii. Use the existing 4 DIP spacing scale, `label` for status, `caption` for secondary detail and `heading` for sheets. Use tabular digits for changing counts. Draw crisp, rounded icons on the existing 24-unit grid.

## State and transitions

The main process supplies [presentation states](app/ui-state.js). Rendering a state never grants permission, starts a microphone, sends input or marks a task complete.

| State | Middle | Action and exit |
| --- | --- | --- |
| `idle` | Quiet mark and editable prompt. No animation. | Microphone when available or Send for a typed request. Settings remains keyboard accessible. |
| `listening` | Expand to a waveform driven by actual microphone levels. Make silence and missing access distinguishable. | Stop. Typing ends listening. |
| `thinking` | A short status and subtle activity indicator. | Stop. Replace stale completion text on the first new request. |
| `executing` | Describe the current action in plain language. Show a step count only when supplied. For recording, keep the elapsed time and recording mark visible. | Stop. After a review closes, show work until execution really ends. |
| `speaking` | Show a waveform tied to playback. Until Phase 3, exercise this with a synthetic prototype fixture only. | Stop. Do not imply the microphone is active from playback alone. |
| `awaitingApproval` | “Waiting for you” while the separate review window is visible. | Stop in the pill. Review controls stay in their own window. |
| `paused` | Explain the interruption. | Offer Carry on when valid and keep Stop available. Resuming requires a fresh check of the target. |
| `completed` | A tick and short outcome. Preserve an answer in its reply sheet. | Clear a brief success after two seconds or immediately on a new request. Never dismiss an unread reply on that timer. |
| `error` | Explain the problem and what can still be done. Keep the draft. | Show only available recovery actions, including a safe exit. |

While the pill is parked for a task (out of a picture, or out from under a click) a **working indicator** stands where it hangs: a click-through glass strip, left out of screen pictures, with the state in fixed words (`Working`, `Waiting for you`, `Paused`), the step count when supplied and the emergency stop keys. It is not a control, so it draws no Stop circle; Stop stays on the pill, Esc and the named keys (rule 6). See `pill-working` and PRODUCT.md WORK-1 to WORK-8.

For example, “Open my budget” can become “Finding your budget”, “Opening the spreadsheet” and “Opened”. If the target changes, show the reason and stop. Never fabricate progress to make a transition look smoother.

## Placement and motion

- Start 7 DIP below the top center of the primary work area. Drag from the noninteractive surface. Keep text selection, controls and resize regions out of the drag region. Provide a keyboard-accessible way to restore the default position.
- Snap once on release within 16 DIP of a work-area edge. Leave 7 DIP where space permits. Near the top center, align to the center too. Drag away to release the anchor. Keep a free placement free.
- Recompute bounds on expansion, contraction, taskbar changes and monitor loss. Use the monitor containing the bar and account for negative origins. A fully disconnected placement returns to the primary work area. Moving the pill never chooses the screen to capture or control.
- Show review on the task’s display. Align it to the pill only if both occupy the same display. Otherwise use the target’s top center. Clamp to the work area, including near the bottom.
- The first visible response must appear within 100 ms of interaction. Aim for 60 frames per second. Start the new state immediately, then settle the shape with the glass spring. Let a new state interrupt motion. Never delay Stop, hide, focus restoration or revocation while waiting for animation.
- Honor reduced motion at startup and when it changes. Switch directly between shapes, show a static activity cue and represent voice level without traveling motion. Stop drawing when hidden, paused or idle. [Liquid glass](#liquid-glass) says what moves and what stops. Tear down active animation callbacks and listeners when their owner closes.

## Accessibility and language

Keep 30 DIP minimum pill targets and 38 DIP settings targets. Give focus a visible 2 DIP outline with a 3 DIP offset or an equally visible inset where the surface clips. Tab follows reading order. Enter submits the focused field. A review opens on the safe path. Route Escape through the existing cancellation rules. Preserve focus return to the original app before acting.

Use one polite live region for state changes. Announce an outcome once. Skip individual animation frames, samples and timer ticks. At 200% text size, allow wrapping and scrolling with controls reachable. Test keyboard-only operation, screen readers, high contrast, right-to-left layout and longer translations.

Use “Aether”, “this PC”, “tray” and “taskbar”. Use short, specific sentences and verbs. Route strings through `tr()` and include Korean and Chinese translations in [i18n.js](app/i18n.js). Allow at least 40% text expansion. Isolate user text with automatic direction and render it as text.

## Change something

1. Find the current picture in [SCREENS.md](design/SCREENS.md), the path in [FLOWS.md](design/FLOWS.md) and the measurements in [COMPONENTS.md](design/COMPONENTS.md).
2. Draw new Windows screens in [prototype.html](design/prototype.html) first, including refusal, cancellation and failure. Add the catalogue entries and document flows and components. Use synthetic examples.
3. Run `npm run design` and `npm run design:screens -- <name>`. Inspect the pictures and show them to the owner before implementing those screens. Include the generated pictures in [PRODUCT.md](PRODUCT.md).
4. Build to the approved design rules, preserving the trusted review boundary. Extend tests for each transition and failure. Keep generated files generated and the [legacy counts](design/legacy.json) at or below their existing values.
5. Run [design checks](test/design.test.js), `npm run check` and `npm run smoke`. Record actual hardware, scale factors, interaction timing and open gaps. Keep simulated results separate from Windows 11 measurements.
