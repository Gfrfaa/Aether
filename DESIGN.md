# Aether design

## The Windows 11 pill

Aether stays near the edge of the desktop. At rest it is a tiny glass orb. Click it, press Ctrl + Space or use push-to-talk and it opens into the pill: a small mark, a field labelled “Ask Aether”, Settings and a microphone button. Typing works with the microphone off. As a task progresses, the middle of the pill changes from a request to a short account of what is happening. Stop stays at the trailing end. The owner approved this look on 2026-12-22 ([D31](DECISIONS.md)); its pictures start with `orb-` and `set-`. The [chat window](PRODUCT.md#the-chat)’s start with `chat-` ([D61](DECISIONS.md)), [meeting help](PRODUCT.md#meeting-help)’s with `meet-` ([D100](DECISIONS.md)).

This is the Phase 2 design target from [the project brief, sections 13–15](docs/prompts/00-project-brief.md). The [screen catalogue](design/SCREENS.md) records the current prototype. Until each Windows screen is redrawn, use it for behavior and content. Preserve existing setup, provider choices, built-in commands, replies, recording and recovery. The [original Opensky guide](docs/upstream/DESIGN.md) documents inherited surfaces outside the Windows redesign. They keep the old look until the restyle in [RESTYLE.md](docs/overnight/RESTYLE.md) is built. The glass is ported from [glisse](THIRD-PARTY-NOTICES.md) (decision D12).

## Rules

Keep these numbers stable for reviews. The [product rules](PRODUCT.md) and [security boundaries](SECURITY.md) apply throughout.

1. **One primary action.** Give it a verb that explains the outcome. In a sheet it sits at the bottom right in English. Keep the safe exit visible.
2. **Keep a way back.** A refusal or failure explains what happened and preserves the request. Recovery requires a deliberate choice. Never replay an uncertain input.
3. **Start small.** Show one useful next step. Put advanced controls in a dedicated Settings window reachable from the pill and tray.
4. **Preserve consent.** The trusted review window names the action, destination and actual content. Only the review flow can authorize a single action. Silence, dismissal and timeout deny it. Preserve every ASK rule.
5. **Provide a keyboard path.** Every visible control has a name, focus indication and keyboard equivalent. Preserve the restrictions on voice approval.
6. **Keep Stop within reach.** While listening, working, reviewing, recording or speaking, use the same trailing white circle with a square glyph. Never move it to make room for another control. The strip that stands in for the pill has it too. Name the key that stops Aether where a control can’t be clicked, and only a key that is registered. Keep Escape and the configured emergency shortcut effective during transitions.
7. **Show what is active.** Identify microphone use and screen capture independently of task state. Name the recipient before anything leaves the computer. No transcript of text being injected, private field values or model rationale in status labels.
8. **Make the whole row work.** A settings row and its switch perform one action with one Tab stop. Keep separate actions separate.
9. **Fit the available space.** Grow for useful content, preserve the chosen edge and return to compact size. Transparent margins never catch clicks, except the 3 DIP round the resting orb (window 42, glass 36). The orb only takes clicks. The open bar’s bead is the drag handle, and the orb rests where the bar was left.
10. **Use tokens.** Colors, type sizes and corners come from [tokens.json](design/tokens.json). Generate [tokens.css](app/tokens.css). Reuse [UI builders](app/ui.js) and [shared styles](app/ui.css). Explain new tokens in their own commit.
11. **Keep text readable.** At least 13 CSS pixels and 4.5 to 1 contrast for words. Pair every color cue with text or a distinct shape.
12. **Respect Windows.** Use Segoe UI Variable, then Segoe UI and the system font. Use Windows terms and keys. Windows owns permission prompts. Never imitate a system dialog in the app.

## Shape and material

| Element | Windows specification |
| --- | --- |
| Compact pill | At rest: the orb, a 24 DIP bead in clear glass, 36 across. Open: 320 × 42, fully rounded ends, the same bead, a flexible middle and 30 DIP actions with consistent insets. A click, Ctrl + Space, the tray or push-to-talk opens it. Escape, Ctrl + Space or a click elsewhere returns it to the orb and gives the keyboard back. Any live state, unread answer or typed words keep it open. |
| Hidden orb | A second Escape within a second, or **Hide Aether** in the tray menu, hides the orb. It stays away in gaming mode and while the window in front fills its display. Ctrl + Space, push-to-talk, the tray or a live state brings Aether back. |
| Offer | One line in the open pill for 8 seconds, without the keyboard, then a still dot inside the orb’s glass. A click opens the card: what, why, **Never**, **Not now** and one button that does it. It never covers a live state, a problem or a question, and the line never holds the person’s own words or a name. A warning has the amber sign, and an amber dot with a mark. No sound and no Windows notification for it. |
| Expanded pill | Keep the 320 DIP width while typing and allow up to 400 DIP for status. Let long content wrap in a sheet. Never squeeze Stop, the editor or live indicators out of view. |
| Reply or recovery | Start at 352 DIP wide. Fit the work area. Keep the header and exit reachable and scroll the body. Save the reading position across streamed updates. |
| Approval | Use the separate review window with the same material and aligned edges. Put the real action and consequence first. Preserve the refusal button, timer, long-text reading guard and trusted input checks. |
| Chat | A normal window with the frame of Settings, 900 × 720 DIP and at least 440 × 560, larger if the person wants. The words keep one column of at most 760. The box, Send or Stop and the line that says what goes to Claude never scroll away. Under 640 wide the list folds into one button. |
| Settings | A separate, keyboard-accessible window, 440 × 640 DIP, with a clear title and back path. Its first page has at most six groups, each with its state in one line, and a search field. A setting has one home. Preserve edits, pending permissions and shortcut recording. Closing it must leave the task and chosen pill position intact. |

## Liquid glass

Aether is made of one material, liquid glass, in two kinds:

- **The open bar on Windows and the card under it are clear.** What is behind them shows through and bends at the edge. Over bright content the glass is light with dark words, over dark content it is dark with light words. Behind words it is only softened. It is never frosted. The owner approved this look on 2026-12-23 ([D40](DECISIONS.md)). When Aether may not look, the same bar is solid, light or dark, with the same rim.
- **Everything else is smoked**: the working strip, the question window, Settings and [meeting help](PRODUCT.md#meeting-help), which must not keep reading the picture of a call. The part that holds words is dark and nearly solid, so white text passes over a white desktop. The rim, a clear band inside it and the light make it read as glass.

It replaces the inherited Opensky look (sky blue, clouds, mountains, the blue paper-plane mark). Nothing in the Windows design may use those colours, pictures or names. The one accent is `iris`, a soft violet used for activity, listening level and focus. The mark is a glass bead.

The brief (section 13) wins over this file: minimal, soft transparency, subtle depth, natural springs, monochrome with a restrained accent. Do not add neon, big gradients or decorative animation.

### What glass is made of

In smoked glass words sit on a nearly solid body; a question’s body is solid. Round it runs a clear 4 px band, violet to teal, with a white rim and a dark hairline outside it, so the shape shows on black and on white. No outer shadow.

Build every smoked surface in this order. The bar has [its own layers](#real-glass-behind-the-open-bar). Names are in [tokens.json](design/tokens.json).

| Layer | How | Tokens |
| --- | --- | --- |
| Frost | Only the Settings and chat windows have real frost (Windows acrylic, Windows 11 22H2 and later, with dark Windows colours: the light blur is too bright for white words). Its tint, lit edge and dividers are drawn by Aether and stay when Windows stops the blur, which it does when the window isn’t in front. Without acrylic the window is `smoke-solid`: the frost tints alone are too thin for words | `frost-top`, `frost-bottom`, `divider`; `glass-frost-blur`, `glass-saturate`, `glass-frost-bright` for the pictures |
| Body | A top-to-bottom smoke gradient under the words, nearly solid. A question uses `smoke-solid` | `glass-body-top`, `glass-body-bottom` |
| Band | A clear 4 px ring round the body, violet at the top left and teal at the bottom right. No words sit on it | `glass-band`, `glass-band-a`, `glass-band-b` |
| Rim | A 1.5 px ring lit from the top left. Its reflection lights the bottom right. A patch of it follows the pointer. It never goes out between them | `glass-lit`, `glass-lit-soft`, `glass-lit` width |
| Hairline | A 1 px dark line outside the rim. It draws the shape on a white desktop, as the rim does on a dark one | `glass-hair` |
| Edge | A 1 px line between the body and the band, with a faint warm and cool fringe on opposite edges | `glass-edge`, `glass-chroma-a`, `glass-chroma-b` |
| Sheen | A faint lift across the upper half. No outer shadow: the window ends where the glass does | `glass-sheen` |
| Specular | A soft highlight that rests at the top left and follows the pointer | `glass-spec` |
| Orb | At rest there are no words and no picture, so nothing bends: a clear shell with a thick wall, the bar’s rim, and light that gathers at the far side | `orb-lamp`, `orb-glow`, `orb-inner`, `orb-wall`, `orb-outer` |
| Lens | A bezel that bends the content **inside the window** by Snell’s law: the level wave, switch thumbs, slider knobs and the selected segment | `glass-bezel`, `glass-refraction`, `glass-curvature`, `glass-chroma`, `glass-specular` |

### What glass cannot do

A filter bends only what its own window draws. A transparent Electron window **cannot refract the desktop behind it**. Aether may read what is behind a window to draw it into the glass **only for the open bar on Windows**, within the limits below ([D40](DECISIONS.md)). Nothing else may. So:

- The orb, the working strip, the question and Settings show tint, rim and light. They do not blur or bend the desktop. Do not promise or draw either. The same goes for the open bar whenever Aether may not look.
- Real refraction is used where the content is ours: the listening and speaking wave bends at the pill’s rim, and thumbs bend the track under them.
- Windows acrylic fills a whole window rectangle with Windows’ own 8 DIP corners. It cannot be shaped into a capsule. So only the Settings and chat windows ask for `backgroundMaterial: "acrylic"`, and it keeps today’s solid surface elsewhere. How bright the real blur is has not been measured: check it over a white window.
- Chromium supports `backdrop-filter: url(#filter)` with `feDisplacementMap`. Safari and Firefox do not matter here.

### Real glass behind the open bar

The owner asked for real glass on 2026-12-22. These limits are part of the look, not a detail of the code ([PRODUCT](PRODUCT.md#real-glass) GLASS-1 to GLASS-9):

- **Only the bar’s own rectangle, only while it is open.** The picture stays in this laptop’s memory. It is never saved, logged or sent, to Claude or anywhere else.
- **Never at rest**, in a game Aether notices ([which ones](PRODUCT.md#real-glass)), in full screen, on the lock screen, in gaming mode, or with an app to leave alone in front.
- **Questions stay solid.** While “Did Aether hear you right?” hangs under the bar, the bar and the card are both solid. When it closes, the bar stays solid until there is a new picture. The old one is never shown again.
- **Light or dark follows what is behind.** The mean brightness of the picture decides. The first picture decides at once. After that another app or page turns it within about a third of a second after Aether sees it, every time. After something that kept moving, such as a video, it takes half a second to a second, and longer each time that happens again soon, up to three seconds. So it doesn’t blink with a video or a page that scrolls. The words change colour in the frame in which the glass passes half way.
- **Words keep at least 4.5 to 1**, in every state and also while the glass turns. The shader holds the brightness of the glass where the words are: dark glass never above a luminance of 0.13, light glass never below 0.36. What already fits hardly changes. Yellow turns amber in dark glass, not olive.
- **Clear, not frosted.** Behind the bar’s words the picture is sharp and only fades a little towards its surroundings. The card softens it by 2.4 px, because its words lie on whole lines of text. If words are ever hard to read, soften or limit right behind them. Don’t frost the bar.
- **Over one flat colour the light makes the glass** ([D93](DECISIONS.md)). There is nothing to bend there, and clear glass looked like a plain pill. So its edge is lit: a bevel towards the lamp, and light that gathers along the lower inner edge and splits into colours in the corners. A little of the bead’s violet lies in the edge beside it. In dark glass a soft light also falls across the body from the upper left. White can’t get lighter, so light glass has a soft shade in its edge instead, and its body stays as it is. No sharp line crosses the body: it would cut through the words.
- **The more there is to see behind the bar, the less of that light.** It is full when 95% of what is behind is one colour and gone at 75%. A wallpaper or a busy page looks as if it weren’t there. It never moves by itself, and it comes and goes slowly, so a page that scrolls can’t make it flicker. The light in the edge ends 10.5 px in, before the words. The light on the body is part of the held brightness.
- **Violet marks, it doesn’t write.** Iris is too close to the glass for small words and icons. It is the rim while you type, the step ring, the level wave and the line under a link.
- **Opening from the orb it stays a clear shell** with only the bead in it until the first picture says whether it is light or dark. After 150 ms without one it is solid, in the tone it had last.
- **A card that grows while an answer is written stays clear.** The new part is read at once. Until then the last pixels of the old picture stand in for it.
- **Every failure ends in the solid look**, at once, never in a gap or an error. Draw and test both. It keeps the light or dark it had.
- **It bends 12.6 px at the edge of the bar and up to 24 px at the edge of the card**, like a round edge of real glass, with red furthest and blue least. It never folds back, so letters stay upright.
- No shadow: the window still ends where the glass does. A thin dark edge and the rim light draw the shape on white and on black.

The layers, from the back: the bent picture, the light on the body, the held brightness, a little shade along the wall, the rim light (brightest at the upper left, leaving again at the lower right), the light in the edge, the dark edge. All of them are one shader ([behind-page.js](app/behind-page.js)). The words’ colours are the `dark-glass-*` and `light-glass-*` tokens, the solid rim the `rim*` ones ([behind.css](app/behind.css)).

See `real-open`, `real-answer`, `real-dark`; `orb-open` and `orb-answer` are the solid look. In these pictures the browser’s own filters stand in for the shader, so the bend is softer than in the app, and the light over a flat colour is missing.

### How glass reacts

| Reaction | What happens | Stops |
| --- | --- | --- |
| Pointer light | The specular and the rim patch follow the pointer, updated at most once a frame | When the pointer leaves, the light settles at the top left |
| Press | The control grows 6 px along its longer side, a ring spreads from the touch point (`ripple`, 520 ms) and it springs back a little past rest. A press anywhere on the open bar makes what is in it grow by 6 px too: the words, the buttons and the picture in the glass. The outline holds still, because the window ends there and would cut it off. Not on the bead, which moves the window, and not on a button, which answers the press itself | After the spring settles |
| Drag | While dragged the pill stretches along its way, up to 6%, and trails the pointer a few pixels. On release it springs back | After the spring settles |
| Change of shape | The window jumps to its final size at once. The glass stretches along the move (up to 6%) and settles with a spring (stiffness 600, damping 46). Margins stay click-through | After the spring settles |
| `listening` | The glass fills like a liquid. The wave rises to the right of the label and its height is the real microphone level. A flat line means silence | When listening ends |
| `thinking` | A slow light crosses the glass inside it, one pass every 2.6 s, in iris | When thinking ends |
| `executing` | Steady. A ring round the bead shows the steps, see [State and transitions](#state-and-transitions). Without a known plan a quarter arc turns, one turn every 1.4 s | When the action ends |
| `error` and refusal | A warm tint and two small swings of 4 px, 360 ms. On clear glass the tint is darker on dark and lighter on light, so the words gain. The tint stays while the error does | After the swings |
| Hover and focus | Hover lights the specular; on the orb it lights only the rim. Focus draws the 2 DIP iris outline, 3 DIP away (1 on the orb, whose window ends there). In the open bar, focus turns the bar’s own rim iris: no box in the box | |

One frame loop serves all springs. It runs only while something moves, at 60 frames per second at most, and stops when the window is hidden. The orb at rest has no timer and no animation, so it costs no processor time. Animate only transform, opacity and the `scale` and `translate` properties. Never animate blur, filters or layout.

The one exception is the [real glass](#real-glass-behind-the-open-bar) of the open bar. It is drawn once for each new picture of what is behind it: 30 times a second at most, 15 with an answer open or on battery, and not at all while nothing changes, also while the ring turns and the light crosses. It is drawn again without a new picture only while the glass turns light or dark, while the bar changes shape, swings or is pressed, and twice after the window changed size. Never put a CSS filter or a mask on it: those are worked out again whenever anything in the bar moves.

### When glass steps back

- **Reduced motion** (Windows animations off): static glass. The orb becomes the pill at once and the quarter arc stands still. No springs, no ring, no swings, no shimmer. The wave shows the level as a still shape and the tint still marks an error.
- **Aether may not look, or Windows won’t say:** the open bar is solid, at once. The same without WebGL2, or when the graphics driver restarts.
- **Transparency off, more contrast or forced colors:** a solid `smoke-solid` surface with a 1 px outline. No blur, band, rim, light or lens. The bar and its card keep their solid look with transparency off; with more contrast they are black with a 2 px white outline, and with forced colors they use the person’s own.
- **Light and dark desktops:** check white, black and a busy picture, and keep text at 4.5 to 1 over all three. Smoked glass gives its main text 7 to 1.
- **Keyboard:** focus needs no hover. Press feedback also plays for Enter and Space, at least 120 ms.
- **200% text:** the capsule grows into a rounded sheet. The glass layers stay inside the corners.

Reduced motion, transparency and contrast are read from Windows at startup and when they change.

The existing Windows `pill` radius is 8 DIP, so the floating capsule uses its own `capsule` token (fully rounded ends on every system). Keep regular Windows sheets and buttons on their own radii. Use the existing 4 DIP spacing scale, `label` for status, `caption` for secondary detail and `heading` for sheets. Use tabular digits for changing counts. Draw crisp, rounded icons on the existing 24-unit grid.

## State and transitions

The main process supplies [presentation states](app/ui-state.js). Rendering a state never grants permission, starts a microphone, sends input or marks a task complete.

| State | Middle | Action and exit |
| --- | --- | --- |
| `idle` | At rest, the orb. Open, the mark and an editable prompt. No animation. | Open: Settings, and the microphone when available or Send for a typed request. |
| `listening` | Expand to a waveform driven by actual microphone levels. Make silence and missing access distinguishable. | Stop. Typing ends listening. |
| `thinking` | A short status and subtle activity indicator. | Stop. Replace stale completion text on the first new request. |
| `executing` | Describe the current action in plain language. Show “n of m” and one arc per step only when the whole plan is known before it starts, and never “1 of 1”. Done arcs are iris, the current one white; over 8 steps, one arc for the share done. A Claude task shows “Step n”, no total, and a turning quarter arc. For recording, keep the elapsed time and recording mark visible. | Stop. After a review closes, show work until execution really ends. |
| `speaking` | Show a waveform tied to playback. Until Phase 3, exercise this with a synthetic prototype fixture only. | Stop. Do not imply the microphone is active from playback alone. |
| `awaitingApproval` | “Waiting for you” while the separate review window is visible. | Stop in the pill. Review controls stay in their own window. |
| `paused` | Explain the interruption. | Offer Carry on when valid and keep Stop available. Resuming requires a fresh check of the target. |
| `completed` | A tick and short outcome. Preserve an answer in its reply sheet. | Clear a brief success after two seconds or immediately on a new request. Never dismiss an unread reply on that timer. |
| `error` | Explain the problem and what can still be done. Keep the draft. | Show only available recovery actions, including a safe exit. |

While the pill is parked for a task (out of a picture, or out from under a click) a **working indicator** stands where it hangs: a glass strip, left out of screen pictures, that steps aside before Aether’s own clicks. It names the step in Aether’s fixed words (`Looking at your screen`, `Opening Chrome`), or `Waiting for you` or `Paused`, with app names only from Aether’s own list, then the step’s number and the key that stops it. That is `Esc` while Esc is registered and isn’t the chat’s own, otherwise the registered stop keys, otherwise none. It ends with the same Stop circle as the pill (rule 6), which never takes the keyboard. While Aether waits for the window it works in, the pill itself is back, names the app and offers Carry on next to Stop. See `orb-parked`, `orb-rounds`, `orb-keys`, `orb-back` and PRODUCT.md WORK-1 to WORK-9.

For example, “Open my budget” can become “Finding your budget”, “Opening the spreadsheet” and “Opened”. If the target changes, show the reason and stop. Never fabricate progress to make a transition look smoother.

## Placement and motion

- Start 7 DIP below the top center of the primary work area. The orb sits where the open pill’s center was. After Aether starts at login the orb shows without taking the keyboard. Drag the open pill by its bead or another noninteractive surface. Keep text selection, controls and resize regions out of the drag region. Provide a keyboard-accessible way to restore the default position.
- Snap once on release within 16 DIP of a work-area edge. Leave 7 DIP where space permits. Near the top center, align to the center too. Drag away to release the anchor. Keep a free placement free.
- Recompute bounds on expansion, contraction, taskbar changes and monitor loss. Use the monitor containing the bar and account for negative origins. A fully disconnected placement returns to the primary work area. Moving the pill never chooses the screen to capture or control.
- Show review on the task’s display. Align it to the pill only if both occupy the same display. Otherwise use the target’s top center. Clamp to the work area, including near the bottom.
- The first visible response must appear within 100 ms of interaction. Aim for 60 frames per second. Start the new state immediately, then settle the shape with the glass spring. Let a new state interrupt motion. Never delay Stop, hide, focus restoration or revocation while waiting for animation.
- Honor reduced motion at startup and when it changes. Switch directly between shapes, show a static activity cue and represent voice level without traveling motion. Stop drawing when hidden, paused or idle. [Liquid glass](#liquid-glass) says what moves and what stops. Tear down active animation callbacks and listeners when their owner closes.

## Accessibility and language

Keep 30 DIP minimum pill targets, 42 DIP for the orb and 38 DIP settings targets. The orb never takes the keyboard while it rests; Ctrl + Space and the tray do the same as a click, and a screen reader hears a button called “Ask Aether”. Give focus a visible 2 DIP outline with a 3 DIP offset or an equally visible inset where the surface clips. Tab follows reading order. Enter submits the focused field. A review opens on the safe path. Route Escape through the existing cancellation rules. Preserve focus return to the original app before acting.

Use one polite live region for state changes. Announce an outcome once. Skip individual animation frames, samples and timer ticks. At 200% text size, allow wrapping and scrolling with controls reachable. Test keyboard-only operation, screen readers, high contrast, and names and typed text that read from right to left.

Use “Aether”, “this PC”, “tray” and “taskbar”. Use short, specific sentences and verbs. Aether’s own words are English only. Pass strings with gaps to fill in through `tr()` in [i18n.js](app/i18n.js). Isolate user text with automatic direction and render it as text.

## Change something

1. Find the current picture in [SCREENS.md](design/SCREENS.md), the path in [FLOWS.md](design/FLOWS.md) and the measurements in [COMPONENTS.md](design/COMPONENTS.md).
2. Draw new Windows screens in [prototype.html](design/prototype.html) first, including refusal, cancellation and failure. Add the catalogue entries and document flows and components. Use synthetic examples.
3. Run `npm run design` and `npm run design:screens -- <name>`. Inspect the pictures and show them to the owner before implementing those screens. Include the generated pictures in [PRODUCT.md](PRODUCT.md).
4. Build to the approved design rules, preserving the trusted review boundary. Extend tests for each transition and failure. Keep generated files generated and the [legacy counts](design/legacy.json) at or below their existing values.
5. Run [design checks](test/design.test.js), `npm run check` and `npm run smoke`. Record actual hardware, scale factors, interaction timing and open gaps. Keep simulated results separate from Windows 11 measurements.
