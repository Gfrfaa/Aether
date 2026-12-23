# Components

Build new screens from these. Each entry names its selector in [prototype.html](prototype.html), so you can open the real thing and read its styles. Sizes are in px at 100%. Names like `label` and `well` are tokens from [tokens.json](tokens.json), available in the app as `var(--size-label)` and `var(--color-well)`.

Every component needs a hover, pressed, focused and disabled state, and works with the keyboard and Reduce Motion. Entries below only mention what’s special.

| In the bar | In setup | Shared | On the screen |
| --- | --- | --- | --- |
| [Bar](#bar) | [Setup window](#setup-window) | [Button](#button) | [Marks](#marks) |
| [Sheet](#sheet) | [Sky](#sky) | [Text link](#text-link) | [Cursor](#cursor) |
| [Voice shape](#voice-shape) | [Altimeter](#altimeter) | [Status circle](#status-circle) | [Highlight ring](#highlight-ring) |
| [Approval](#approval) | [AI choice](#ai-choice) | [Row](#row) | |
| [Notice](#notice) | [Microphone button](#microphone-button) | [Switch](#switch) | |
| [Reply](#reply) | [Card](#card) | [Segmented control](#segmented-control) | |
| [Settings page](#settings-page) | [Key or address field](#key-or-address-field) | [Choice list](#choice-list) | |
| [Menu](#menu) | [Key caps](#key-caps) | [Progress line](#progress-line) | |
| [Windows pill](#windows-pill) | [Permission helper](#permission-helper) | [Privacy line](#privacy-line) | |
| [Orb](#orb) | [Practice coach](#practice-coach) | | |
| [Step ring](#step-ring) | [Summary chips](#summary-chips) | | |
| [Settings window](#settings-window) | | | |
| [Chat window](#chat-window) | | | |
| [Meeting window](#meeting-window) | | | |

## Windows pill

`.pill` · `.pillhost` · `.psheet` · `.rv` · `.pset` · `.shim` · `.lgw` · `.th` · `.sld` · `.sg` · `.pmenu` · `.lg-rip` · `.ghost` · `.wk` · see `pill-idle`, `pill-executing`, `pill-reply`, `pill-waiting`, `pill-settings`, `pill-glass`, `pill-pointer`, `pill-press`, `pill-morph`, `pill-over-busy`, `pill-working`

The [Windows prototype](prototype.html#pill-idle) follows the [Aether design](../DESIGN.md). The original bar below remains the reference for inherited screens.

| Part | Behavior |
| --- | --- |
| Capsule | 320 × 42 DIP whenever it is open, 7 below the work area, and up to 400 for status at normal scale. At rest it is the [orb](#orb). Use the capsule radius and the liquid-glass layers in [DESIGN.md](../DESIGN.md#liquid-glass). |
| Glass | Every surface (`.glass`) has a nearly solid body, a clear 4 px band round it (a transparent border), a lit rim with a dark hairline outside it (`::before`), a specular that follows the pointer (`::after`) and an edge line with a warm and a cool fringe. A question’s body is solid. No outer shadow and no blur. The open bar and its card have their own look (Real glass, Solid bar). Use the `glass-body-*`, `glass-band*`, `glass-lit*` and `glass-hair` tokens. Under reduced transparency or more contrast it becomes `smoke-solid` with a 1 px outline and loses every layer. See `orb-parked`, `orb-ask`. |
| Real glass | The open bar and the answer card while Aether may look: `data-lens="bar"` or `"card"`, with `data-live` while there is a picture. One canvas behind both draws the bend, the rim light, the dark edge and, over one flat colour, light in the edge and on the body. `data-tone` on the window is `light` or `dark` and picks the `light-glass-*` or `dark-glass-*` tokens under the usual names, so every control follows; `data-turning` holds the words pure white or black while the glass turns. `data-waits` is the clear shell without words, while the bar opens and has no picture yet. In the prototype `.real` with `.behind` stands in with browser filters, and `.light` is the light tone. Never on a question, the orb, the strip or Settings. See `real-open`, `real-answer`, `real-dark`. |
| Solid bar | The same two pieces without `data-live`: a gradient from `*-glass-top` to `*-glass-bottom`, a 2.5 px rim (`glass-lit`, `rim`, `rim-low`, `rim-far`) and a dark edge. It keeps the tone it had, dark at first. The card’s corners are `radius-glass`, as round as the bar. See `orb-open`, `orb-answer`, `orb-solid`, `pill-over-busy`. |
| Light | `--lg-x` and `--lg-y` (percent) place the specular and the rim patch. They follow the pointer, one update a frame, and rest at the top left. See `pill-pointer`. |
| Press | Controls grow 6 px, ring out from the touch point (`.lg-rip`) and spring back past rest. A press on the open bar scales what is in it by the same 6 px (`--press`), never its outline and not from the bead. See `pill-press`. |
| Change of shape | The surface stretches up to 6% along a resize or drag and settles with a spring. `.ghost` marks where it was in the picture only. See `pill-morph`. |
| Level wave | `.lgw` is two filled waves behind the label. Height is the real microphone level, a flat line is silence. It runs along the whole bar until words are heard; then it is a short piece beside Stop, because its line would cross the words. Its rim is bent by a lens. See `pill-listening`, `pill-speaking`. |
| Shimmer | `.shim` is one slow band of iris light while thinking. Executing shows the [step ring](#step-ring). An error tints the glass and swings it twice. See `pill-thinking`, `pill-error`. |
| Lens parts | `.th` is the lens on a switch, a slider (`.sld`) and the selected segment of `.sg`. It bends the track under it. `.pmenu` selects with a glass blob. Buttons keep one white primary. See `pill-glass`. |
| Middle | Use Segoe UI Variable with Segoe UI and system fallbacks. The mark is 24 DIP in a 34 DIP place, and trailing actions are 30 DIP. Use a single polite status region. The field has no box of its own: with focus, the bar’s own rim turns iris (`orb-open`). |
| Trailing buttons | The chat, Settings, then the microphone or Send; Stop alone while live. The field takes the rest, with room for “Ask a follow-up” still. The chat button makes room together with Settings. |
| Activity | Sample microphone and playback levels have different labels and glyphs. With reduced motion, hold the levels and progress cue still. The idle pill parks the prototype’s animation loop. |
| Reply or recovery | The 352 DIP sheet has a fixed header and reachable actions. Its body scrolls and wraps as text grows. Preserve the draft on close. |
| Offer | The line is the capsule with a warning’s sign if it is one, the words and one trailing button (`#peek`, the chevron); a click anywhere on it opens the card. The card is the sheet with a title and ×, for a paused task, Try again and a habit the person’s own words in a well of two lines (`.quote`), what, for the day in short one row (`.ln`) for each thing, why (`.tip`), then `.two.ask`: **Never** and **Not now** (on the brief **Close**) as wide as their words, and one primary that takes the rest. A warning with nothing to do has **Never** and **OK**. Buttons take no answer in the first half second. See `offer-peek`, `offer-paused`, `offer-brief`. |
| Review | A separate window in the bar’s place, solid, with its own Stop in the bar’s spot. It shows the question, exactly what, a picture of the button when the name might mislead, the safe choice and Allow, then the keys. Only the separate question presents Allow. See `orb-ask`, `orb-ask-bright`, `ask-address`. |
| Settings | See [Settings window](#settings-window). |
| Working indicator | `.pill.wk`: its own 320 × 42 DIP window where the pill hangs (400 when it names the long keys), shown only while the pill is parked for a task (app/working.js, PRODUCT WORK-1 to WORK-9). Mark with its [step ring](#step-ring) while working, the status circle waiting (`.st`) or paused (`.st.no`), `label` with the step in fixed words, `caption` with its number, then `.esc`, a key cap, and the pill’s own Stop (`.rnd.stop`, 30 DIP, named “Stop”). The cap says Esc while Esc is registered, otherwise the registered stop keys, otherwise it isn’t drawn. Working has the shimmer. The window can’t take the keyboard; <kbd>Esc</kbd> does the same as Stop. Stop acts as the button goes down. On a Mac and on Linux the window ignores the mouse: no Stop, and “stops” after the cap. Reduced motion: no shimmer, the arc stands still. See `orb-parked`, `orb-rounds`, `orb-keys`, `pill-working`, `pill-working-waiting`, `pill-working-paused`, `pill-working-still`. |

## Orb

`.orb` · `.hit` · `.dot` · see `orb-rest`, `orb-rest-bright`, `orb-opening`, `orb-hide`, `offer-orb`, `offer-orb-warn`

Aether at rest: one button, and nothing else on the screen.

| Property | Value |
| --- | --- |
| Bead | 24, the mark |
| Glass | `glass-orb`, 36 across, band included. Clear all through (`orb-*`), because it holds no words |
| Window | 42 × 42. The 3 round the glass is the only margin in Aether that takes clicks |
| Place | Where the open bar’s center was, 7 below the work area at first |
| Dot | Something to offer: 10 across, 4 inside the glass, `iris-deep` with a white and a smoke ring. A warning is `warn` itself, not the glass’s colour for words, with a mark in it. Still. Its colours don’t follow the glass |

**Behavior.** Pointing at it lights the rim. A click opens the bar: the glass widens from the middle, the bead leads the left end, keys typed now already land in the field, and the microphone arrives last. It only takes clicks. To move it, open the bar and drag the bead. It has no timer and no animation at rest.

**Accessibility.** A button called “Ask Aether”. It never takes the keyboard while it rests; Ctrl + Space and the tray do the same. Reduced motion: it becomes the bar at once. Reduced transparency: solid. More contrast: black with a white outline.

## Step ring

`.bead` · see `orb-working`, `orb-parked`, `orb-rounds`, `orb-still`

The mark in a 34 place with a ring round it, `glass-ring` wide. It replaces the spinner in the bar.

| When | Ring | Words |
| --- | --- | --- |
| The whole plan is known before it starts | One arc per step: done in `iris`, now in `text`, still to come in `ring-rest`. Over 8 steps, one arc for the share done | “2 of 4”. Never “1 of 1” |
| Claude plans as it goes | A quarter arc that turns, 1.4 s a turn | “Step 3”, and no number while it looks. Never a total |

It is decorative: the words carry the same meaning. Reduced motion: the quarter arc stands still.

## Chat window

`.chat` · `.cside` · `.msgs` · `.me` · `.ccode` · `.chip` · `.openp` · `.cardx` · `.comp` · `.under` · `.old` · see `chat-new`, `chat-open`, `chat-code`, `chat-paste-open`, `chat-key`, `chat-small`, `chat-large`

The [Settings window](#settings-window)’s frame and frost, 900 × 720 at first and at least 440 × 560. In the app: `app/chat.html` and `app/chat.css`.

| Part | Value |
| --- | --- |
| List | 212 wide. Rows of 38 with up to two lines, the open one with an iris edge and a bin. Under 640 wide it folds into one button and then takes the whole width, with the times |
| Conversation | One column of at most 760 in the middle, `body`, just above the box. The person’s message is a tile on the right, an answer has no tile. It stays at the end until the person scrolls up |
| Script | A `smoke-solid` block. The row with the language and **Copy code** stays on top while the block scrolls by. Long lines scroll sideways inside it |
| Pasted text | One line with its number of lines. Open shows it: in the box it can be changed, in the conversation only read |
| Card | A question or a problem in the conversation, primary button on the right. A button that takes the place of another waits 0.4 seconds. “Remember this?” is the same card with the person’s words, or with a `.find` box while they change them. From another chat it stands above the box (`.later`) |
| Box | A dark well with an iris edge while it has the keyboard, up to 45% of the window. Under it the switch **Ask**, **Use my PC** (`segments()`, the chosen half as bright as Send), Effort, then Send or Stop in the same place, then one line that says what goes to Claude. For the PC the line is `warn` and can have **Leave it out** at its end. It turns `stop` when the text is too long |
| Marks | “You stopped this answer”, why an answer broke off, that a key was taken out, “This needed your PC” or “Used your PC”, in `caption` under the answer. An answer from the web says which sites, underlined in iris when they open, and the searched words. While it searches, a line with the `find` icon stands where the answer will. “Saved in My notes” crosses the column. The line “Claude no longer reads above this line” crosses the column |

**Accessibility.** The box has the keyboard at first. Enter sends, Shift + Enter makes a new line, Ctrl + N a new chat, Esc closes the menu or stops the answer. One polite region says that Claude thinks, writes, answered or was stopped, never the words as they come.

## Meeting window

`.mt` · `.pill` · `.now` · `.psheet` · `.q` · `.say` · `.foot2` · `.pts` · `.old` · see `meet-on`, `meet-answer`, `meet-start`, `meet-still`, `meet-over`

Meeting help’s own window, 360 wide. In the app: `app/meeting.html` and `app/meeting.css`.

| Part | Value |
| --- | --- |
| Strip | The capsule of 42: the bead (it moves the window), the microphone in `iris`, one word, the level, the time in `caption`, **Answer this**, then Stop where it always is. A trouble puts the amber sign and two or three words in place of the word and the level: `Microphone only`, `No answer`. The word is underlined in `iris` when a press on it brings the last answer back. With larger letters the level, the time and **Answer this** make room first; Stop never |
| Level | Six still bars, their height from the real sound, four times a second. Nothing travels: it is beside the camera |
| Card | `radius-glass`, 8 under the strip, or above it in the lower half of the screen. The strip doesn’t move |
| Answer | The question in `caption`, the sentence to say in `heading`, at most two lines in `body`, then “From Claude. It can be wrong.” and the links to the earlier and the newer one |
| Material | Smoked glass. Never the real one, which would keep reading the picture of the call |
| Buttons | They take no press in a card’s first half second. Stop works at once, as it goes down |

**Accessibility.** The cards before and after a meeting can have the keyboard, and Esc closes them, except the ones that wait for a choice about the words. During the meeting the window doesn’t take it, and Esc belongs to the call; the tray and “stop the meeting” do the same as Stop. Opening it again from the tray or by typing gives it the keyboard, never first on Stop, until Esc or a press. The live region says once that it listens, then Thinking, each trouble and all of an answer, and is empty when the card has gone.

## Settings window

`.six` · `.tbar` · `.srch` · `.hm` · `.foot1` · see `set-home`, `set-home-behind`, `set-search`, `set-none`, `set-privacy`, `set-keys`, `settings-ai-claude`

The Windows Settings window: 440 × 640, with Windows’ own corners, shadow and caption buttons over a page title bar of 38.

| Part | Behavior |
| --- | --- |
| First page | At most six groups (`.hm`): a 38 tile with an icon, a `body` title, and its state in one `caption` line. Something off says so in `warn`. The state is what Aether knows, never a guess. The version is plain text at the bottom |
| Search | `.srch` stays above the groups. Results are the settings themselves, with their value and group. A row is found by what its builder in `app/ui.js` was given, so use `opens`, `row`, `toggles` and `choices` for every setting. Enter or a click opens the page with that row in focus. The × or Escape clears it |
| A page | Back, the `heading` title, then rows under short `iris` labels. The body scrolls inside the window |
| Privacy line | Built from the real switches: “Claude can get: screen pictures, notes, web search”, with button names, video, instructions, skills or your voice added when they go. It may take two lines. “Nothing extra goes to Claude” only when true |
| Frost | Windows acrylic behind `frost-top` to `frost-bottom`, `divider` between rows. When another window is in front Windows stops the blur, and the tint, edge and lines stay. No acrylic, or light Windows colours: `smoke-solid` under the same tint |
| Switch | Off is a white knob on a dark, outlined track. It isn’t disabled |
| A long text (`.area.about`) | The label above it, how much of it is used below it. **Discard** and **Save** appear only while the text differs from what is kept; until then nothing waits. Off, a field is dimmed like a row that is off. See `set-notes-about-edit` |

## Bar

`.bar` · see `bar`, `bar-typing`, `bar-listening`, `bar-working`

Aether’s home. Everything in daily use grows out of it and returns to it.

```
[ logo 28 ] 9 [ words or voice shape ] 9 [ state ] [ round button 30 ]
```

| Property | Value |
| --- | --- |
| Height | 42 |
| Width | 240 idle, 320 pointed at or typing, otherwise fitted to its words, 400 at most |
| Corner | `sheet` |
| Fill | `surface-top` to `surface-bottom`, edge `line` |
| Text | `label`, cut with … only as a last resort |
| Place | Centered at the top of the work area, 7 below the menu bar. People can drag it, and it returns there |

| State | Middle | Right side |
| --- | --- | --- |
| Idle | “Ask Aether…” in `text-3` | Microphone |
| Pointed at or typing | Their words | Settings, microphone |
| Listening | Voice shape | Stop |
| Working | What it’s doing, such as “Reading your budget” | Spinner, stop |
| Typing while it works | Their words; the ring keeps the step | Send, stop |
| Waiting | “Waiting for you” | Small voice shape, stop |
| Recording | Red dot, “Recording, 0:04 of 0:10” | Stop |
| Paused | “Paused. You took over.” | **Carry on** |
| Done | What it did | Green tick, gone in 2 seconds |

**Behavior.** Width changes in `move` from the center, so the middle never jumps. On Windows it opens from the orb and is 320 wide whenever it is open, with the settings button always there; elsewhere that button has no size until it’s needed, but is always in the Tab order. The stop button replaces the microphone in the same spot, so a second click there always stops.

**Accessibility.** The field is labelled “Ask Aether”. State changes go to one polite live region.

**In the app.** `app/bar.html`, `app/bar.js`, `app/bar-bounds.js`. Resize the window before growing and after shrinking, so nothing is cut off during the animation. Transparent areas must let clicks through: on Windows `shape()` cuts the window to the glass once it has its size.

## Sheet

`.sheet` · see `bar-reply`, `settings`, `ask-send`

The bar, opened downward. The bar stays as its top row.

| Property | Value |
| --- | --- |
| Width | 352 |
| Corner | `sheet`, the same as the bar, so it looks like one object |
| Padding | 4 above, 16 at the sides and below |
| Height | Fits its content, up to the bottom of the screen less 24. Then the content scrolls and the bar stays |

Opens in `move`. Escape closes it. Only one is ever open. If it would leave the screen it shifts sideways, then returns.

## Voice shape

`canvas[data-wave]` · see `bar-listening`

A mountain ridge that rises with the voice. It proves the microphone works, so it must follow the real level. Never play a canned animation.

104 by 26 when listening, 56 wide while waiting for an answer. Three layers in white and `ice`. Quiet still shows a low ridge, so it’s never mistaken for broken. Reduce Motion: the ridge changes height in place. It’s decorative to a screen reader, which hears “Listening”.

## Approval

`.pic` is its picture · see `ask-send`, `ask-click`, `ask-pay`

A sheet that asks one question.

1. **The question**, `heading`. It names the action and what it touches: “Send this to Sam?”, “Pay $95.00?”
2. **Exactly what**, `label` in `text-2`. The real words, amount or place. Never a summary by the AI of its own plan.
3. **A picture**, 104 high, when Aether will click something whose name might mislead. It’s a crop of the real screen with the target ringed.
4. **Two buttons**, equal width. The way out is on the left and says what it does: “Don’t send”. **Allow** is on the right.
5. **What to say**, when voice is on: “Say ‘Allow’ or ‘Don’t send’”. Paying and deleting say “Click Allow to pay. Voice can’t approve this.”

**Behavior.** Focus starts on the way out, so a stray Return can’t approve anything. The buttons ignore clicks for the first 400 ms. Escape and 24 seconds of silence mean no. If what’s on the screen changes while it’s open, the question closes and Aether looks again.

**Security.** Text from a page or from the AI is shown as plain text, with line breaks and hidden characters made visible. It can’t change the question, the buttons or the size of the sheet. Long text scrolls, and Allow stays off until its end has been reached.

**Accessibility.** `alertdialog`, labelled by the question and described by the details.

**In the app.** `app/controls/review.html`, `review.js` and `question.js`. It’s a separate window that covers the bar, so nothing in the bar can answer. It never takes the keyboard from the app you’re using. Running a command and clicking something Aether can’t read need a hand too, like paying and deleting.

## Notice

`note()` in the script · see `off-offline`, `update-daily`, `update-ready`

The same sheet with a heading, one or two sentences and two buttons. For anything that went wrong or needs a decision that isn’t an approval. Left is the quiet choice, right is the way forward. No icon and no red. On Windows the title has the round close button of a [reply](#reply), which does what Escape does, and while the request is back in the field a `caption` line says “Your request is still in the field.”

## Reply

`.long` · see `bar-reply`, `bar-long`

`label` at 1.45 line height. Bold only for the answer itself. Lists and paragraphs are 10 apart. Grows to 262 high, then scrolls. If the answer is about something visible, ring it on the screen at the same time. Text can be selected and copied. Links open in the browser after showing where they go. Code between ``` marks keeps its lines and spaces in a `well` box (`pre`) that scrolls sideways; `short code` gets the same colour in the line. On Windows a short message of Aether’s own shows whole in the bar, up to 400 wide, and Settings steps aside for it; a longer one opens here.

## Settings page

`.ph2` is its header · see `settings-ai`, `settings-voice`

Settings inside the bar. Windows has its own [window](#settings-window) for it. A sheet whose first row is a 30 back button, a `heading` title and a 30 close button. The main page keeps the bar instead, and its settings button becomes the close button. A click anywhere else closes Settings too, in the bar or in another app. It stays open while that would lose something: unsaved instructions, a shortcut being recorded, or a permission someone is turning on in the system’s settings. Pages never nest more than three deep. Each is made of rows, choice lists and at most one pair of buttons.

## Menu

`#menu` · see `menu-mac`, `menu-tray`

| Property | Value |
| --- | --- |
| Width | 250 from the menu bar or tray, 216 from the Dock or taskbar |
| Item | 32 high, 10 padding, corner `control`, text `label` |
| Shortcut hint | `caption` in `text-3`, right aligned |
| Selected item | `accent` with white text |
| Top | Logo 32, “Aether”, and its state with a colored dot |

Order: the fix if something is off, Stop if busy, then Ask Aether, Start listening, a line, Settings, Check for updates, a line, Hide Aether (Windows, while the orb shows), Quit. Leave out what can’t be used now. Don’t gray it out.

**Behavior.** Opens next to its icon and stays 10 inside the screen. Closes on a click elsewhere, Escape or a choice. Up, Down, Home, End and the first letter move through it.

**In the app.** `app/presence.js` decides the items. `app/menu.html` and `menu.js` draw them in a small window that closes on blur. The system draws the Dock menu and the Linux tray menu from the same items.

## Setup window

`#win` · see `welcome`

| Property | Value |
| --- | --- |
| Size | 720 by 596, fixed. On a smaller screen it scales down, 80% at most |
| Corner | `window` |
| Heading | 72 from the left, 92 from the bottom. Screens with a card put it at the top, 56 down |
| Buttons | Back at the bottom left. Quiet link, then the main button, at the bottom right |

One thing to read, one thing to do. Content arrives in `arrive`, heading first. The window steps aside for practice and for System Settings, then returns.

**In the app.** `app/setup.html`, `app/setup.js` and `app/setup.css` draw it. `app/setup-window.js` owns the windows and listens only to them.

## Sky

`#scene` · see `welcome`, `ready`

Drawn in code, with no image files. Four rows of peaks, stars, mist and clouds, all from one height between 0 and 1. At 0 it’s night at the foot of the mountains. At 1 it’s daylight above the clouds. Each setup step has a height, and the view climbs to it in `climb`.

A gradient behind the words keeps contrast at 4.5:1 or better at every height. Draw at 30 frames a second while moving and stop drawing when still or hidden. Reduce Motion: jump to the height. If drawing fails, a plain gradient takes its place.

## Altimeter

`#rail` · see `mic`

Shows progress without “Step 3 of 7”. Ticks down the left edge, one tall tick per step, and a needle that climbs with the sky. Passed ticks are solid white. Decorative: a screen reader hears “Step 3 of 7” from the heading’s description.

## AI choice

`.way` · see `ai`

One large card with the recommendation, 1.12 times as wide as the three beside it. The large card has the brand gradient, “Best for most people” and a `title` heading. Small ones have a 26 icon, a `heading` and one `caption`. Clicking goes straight there. There’s no “select, then Continue”.

## Microphone button

`.micbig` · see `mic`, `off-mic`

112 round, brand gradient, with a ring that spreads out every 2.2 seconds until it’s pressed. Does the same as the main button below it. Off: gray with a line through it and no ring. Reduce Motion: a still ring.

## Card

`.card` · see `access`, `local`

Holds rows in setup. Corner `sheet`, 24 padding at the sides, translucent night blue over the sky. Never put a card in a card.

## Key or address field

`.keyw` holds `.key` · see `key`, `server`

52 high, corner `tile`, fill `well`, monospace 15. Keys are always hidden, with no way to reveal them. The result appears at the right end of the field: a status circle and the name of the service.

Recognition happens on the computer, from the start of the key. Nothing is sent until **Continue**. Focus shows a 2 px `ice` edge. Paste trims spaces and line breaks. The field never lands in logs, the clipboard history or an error message.

## Key caps

`.kc` in setup, `.caps` in Settings · see `shortcut`, `settings-shortcut`

Light keys with a side you can see. Labels match the keyboard: “control” and “space” on a Mac, “Ctrl” and “Space” on Windows. They move down 11 when the real key is pressed. In setup they can also be clicked.

## Permission helper

`.helper` with `.tile` · see `access-drag`

Floats below System Settings. Left: a 74 tile to drag. Right: the instruction, what it turns on, **Not now** and two dots for the two permissions. A faint copy of the tile flies toward the list every 2.8 seconds until it’s dragged.

**Behavior.** Aether checks the permission twice a second and moves on by itself. It should follow the System Settings window, and hide if that window closes. Return on the tile shows Aether in Finder as another way to add it.

**In the app.** `app/helper.html` and `drag` in `app/setup-window.js`, with `webContents.startDrag`. It stays at the bottom of the screen for now. A development copy shows up in the list as Electron, so test this with a packaged app.

## Practice coach

`#coach` · see `practice-1`, `practice-3`

A panel at the bottom of the real desktop, 70 from each side. `title` heading with the words to say, one line of support, three dots, back and **Skip**. After a task, Skip becomes **Continue**. It never covers the bar or the window being used.

## Summary chips

`.sum` · see `ready`, `off-ready`

One chip for each thing that’s on. Something that’s off is an amber button with “Turn on” in it. At most four.

## Button

`.btn` · `.btn.pri` is the main one, `.btn.sec` the quiet one

| | Setup | Sheet | In a row or the bar |
| --- | --- | --- | --- |
| Height | 42 | 36 | 30 to 34 |
| Text | `body` 600 | `label` 600 | `label` or `caption` 600 |
| Padding | 22 | 12 | 13 to 16 |

Corner `pill`, which becomes 8 on Windows. The main button is white with `on-light` text. In daylight it’s `accent` with white text. Pressed: 97% size. Disabled: `fill` with half-strength text, and the reason is visible nearby. While working, it keeps its width and changes its words.

## Text link

`.link`

For the quiet way out in setup: “Continue without voice”. `label` in `text-2` with a thin underline. Never the only way forward, and never next to another link.

## Status circle

`.st` · `.st.ok`, `.st.no`, `.st.go`

24 in setup, 20 in the bar. Empty outline: not yet. Spinner: working. `ok` with a tick: on. `warn` with a dash: needs you. The shape carries the meaning, so it works without color. Always has words beside it.

## Row

`.ln` · see `access`, `settings`, `settings-data-list`

A title, an optional second line in `caption`, and a value or control on the right. 15 above and below in setup, 9 in settings, with a `line` between rows. If it opens something, the whole row is a button with an arrow and shows its current value. If it has a switch, the whole row flips it. A row that has its own action, such as **Turn on** or **Delete** on Stored data, ends in one small secondary button and the rest of the row does nothing.

## Switch

`.sw`

36 by 21. On is `accent`, off is gray. The knob’s position shows the state without color. Applies at once. If it can’t, it flips back and says why. `role="switch"` with the row’s title as its name.

## Segmented control

`.where` · see `settings`

Two or three short words, for choices that are easy to compare. 26 high, set into `well`. For anything longer, use a choice list. Arrow keys move between segments.

## Choice list

`.md` · see `key-google`, `settings-ask`

One of several, with a circle at the left. A name, then one sentence on why you’d pick it. The first is the recommendation, marked “Suggested”. If one can’t be used, it’s dimmed and the sentence says why. Use `radiogroup` with arrow keys.

## Progress line

`.prog` in setup, `.up1` in the bar · see `local-getting`, `update-getting`

Real progress only, with numbers beside it: “1.6 of 3.3 GB”. If there’s no number, use the spinner. Never moves backward.

## Privacy line

`.safe` · see `key`, `server-done`

A small lock and one sentence that says who receives what. Green when it stays private. Amber, `.safe.warn`, when others could see it. It sits right below the field it’s about, and its name changes as soon as Aether knows the service.

## Marks

`.mk` · `.mk.pt` pointer, `.mk.bx` box, `.mk.li` underline, `.mk.nu` number · see `mark-label`, `mark-numbers`

Drawn over other apps, so they need to stand out on any background: `accent` with a white 2 px edge and a soft shadow.

| Mark | Size | Place |
| --- | --- | --- |
| Pointer | 40, with a `label` bubble | Outside the target, pointing in. Never covers it |
| Box | 3 px line, corner `control` | 10 outside the target. Label below, or above near the bottom of the screen |
| Underline | 4 px | Just under the words |
| Number | 27 square or wider | Beside the target when there’s room, otherwise on its edge |

They appear in 500 ms, take no clicks and are left out of Aether’s own screenshots. Labels stay on one line up to 280 wide, then wrap.

**In the app.** `app/overlay.html`, `app/overlay.js`, `app/label.css`, `app/controls/numbers.js`.

## Cursor

`#cur` · see `practice-1`, `bar-pointer`

The logo’s peak as a pointer, 34 across. Blue and slightly see-through with a glow, so nobody mistakes it for their own. It shows where Aether is about to act, glides there before the click, and dips as it presses.

People keep their own pointer and can use it while Aether works. Moving the mouse never stops anything. The pointer stays between steps and leaves just after the last one. It’s left out of screenshots. With Reduce Motion it appears in place.

A Mac and Windows have one real pointer. When a button can’t be pressed directly, Aether borrows it for a moment, clicks, and puts it back. On Linux it still drives the real one, so there’s no second pointer and moving the mouse pauses.

**In the app.** `app/pointer.js`, `app/overlay.js`, `app/label.css`.

## Highlight ring

`.ring` · see `bar-reply`, `practice-2`

A 3 px `sky` outline with a soft glow, 9 outside the target. For “look here” while a reply is open. Shrinks onto the target once, then stays still.
