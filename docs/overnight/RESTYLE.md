# Restyle: what still looks like Opensky

For the implementation step of the liquid-glass design ([DESIGN.md](../../DESIGN.md), Liquid glass; decision D12). Everything below is in `app/` and was found on 2026-12-20. File and line, short. The design pictures and `design/prototype.html` already use the new look for the Windows pill, sheets, review and Settings. **Status (2026-12-20, Claude): steps 1 to 4 are done in `app/`.** See the checklist at the end.

Windows only (D11). Surfaces that only macOS or Linux show (`menu`, `setup`, Linux/GNOME) need the new look only if a Windows path still reaches them.

## Order of work

1. Replace the legacy colour tokens on every Windows surface with the `glass-*`, `iris` and `smoke-*` tokens, then delete the legacy tokens from `design/tokens.json` once nothing uses them (the contrast list in it still names `surface-top` and `surface-bottom`).
2. Port [design/glass.js](../../design/glass.js) to `app/` with its MIT notice ([THIRD-PARTY-NOTICES.md](../../THIRD-PARTY-NOTICES.md)). Read the tokens with `getComputedStyle`. Run its frame loop only while something moves.
3. Give `bar`, the reply and recovery sheets, `review` and `settings` the layers in DESIGN.md (frost, tint, rim, edge, thickness, specular, lens), the reactions, and the fallbacks for reduced motion and transparency.
4. Replace the mark. The new mark is the glass bead in `design/prototype.html` (`ICON`). Redraw `assets/icon.svg`, `assets/icon.png`, `assets/tray.png` and `docs/icon.svg` from it.

## Colour and surfaces that are Opensky blue

Each line uses `--color-sky`, `ice`, `indigo`, `accent`, `surface-top`, `surface-bottom`, `well`, `glow`, `key-face`, `key-side`, `daylight` or `on-light-2`, or the `--surface` gradient built from them.

| File                      | Lines                                                                                                     |
| ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `app/bar.css`             | 131 and 229 (`ice` for the mic and signal), 163 (`--surface`), 167, 192 (`ice` focus outline: use `iris`) |
| `app/ui.css`              | 8-15 (surface and well), 67, 90, 144-146 (`sky` in the primary glow), 288, 295, 373, 386, 511-525         |
| `app/controls/review.css` | 37, 54 (3 px `sky` frame)                                                                                 |
| `app/label.css`           | 20, 65-85, 104-105 (the blue pointer), 127                                                                |
| `app/menu.css`            | 38, 54                                                                                                    |
| `app/setup.css`           | 11-22, 162-186, 245-247 (`sky` gradient), 265, 328-365, 387-389, 426, 495-527                             |

`app/bar.css:163` is the smoke gradient Codex made for the Windows capsule. It has no rim, light, lens or reactions yet.

## Sky and cloud aesthetics

| File                                                   | What                                                           |
| ------------------------------------------------------ | -------------------------------------------------------------- |
| `app/setup.html:16`, `app/setup.css:9`                 | `<canvas id="sky">`, the setup background                      |
| `app/sky.js`                                           | The whole file draws the sky, clouds and altimeter for setup   |
| `app/setup.css:245-247, 387-389`                       | Blue sky gradients and the rail                                |
| `docs/skyline.svg`, `docs/index.html`, `docs/site.css` | The old site: clouds and sky                                   |
| `docs/wallpapers/`                                     | Sky wallpapers the prototype used for scenes                   |
| `demo/`                                                | The earlier look. `AGENTS.md` already says not to copy from it |

## Mark and names

| File                                                                                                              | What                                                                              |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `assets/icon.svg`, `assets/icon.png`, `assets/tray.png`                                                           | The Opensky paper-plane mark (blue square). Used by the bar, tray, setup and menu |
| `app/bar.html:17`, `app/helper.html:14`, `app/controls/review.html:22`, `app/menu.js:9`, `app/setup.js:182, 1046` | Each draws `assets/icon.svg`                                                      |
| `app/label.js`, `app/label.css:100`                                                                               | "Aether's own pointer": the old logo peak, drawn blue                             |
| `app/presence.js:110, 139`, `app/setup-window.js:284`                                                             | Tray and window icon files                                                        |

No visible string in `app/` says "Opensky" any more. These identifiers are not visible and need a deliberate rename with a migration, so leave them for a separate change:

- environment variables `OPENSKY_*` (`app/providers.js`, `app/headless/cli.js`, `app/local-services.js`, `app/main.js`, `app/realtime.js`, `app/wayland.js`) and the `opensky-cli` name;
- IPC channels `opensky:review`, `opensky:painted`, `opensky:read` (`app/controls/review.js`, `app/controls/review-preload.js`);
- `app/migrate.js:11` (`oldName = "Opensky"`, kept on purpose to move old data), `app/paste.js:6`, `app/codex.js:140`, `app/login.js:65, 159`, `app/gnome-portal.py:203, 351`, `app/headless/capture.js:250`.

`LICENSE` and the copyright notices stay as they are (MIT).

## Not yet redrawn in the prototype

`design/prototype.html` still draws the macOS and Linux setup, menu-bar, Dock and old bar screens (`welcome`, `mic`, `bar-*`, `menu-*`, `settings-*` and the rest) in the old blue look. Their text now says Aether. Redraw the ones a Windows person can reach, and delete the rest, as part of the restyle. The base `.glass` class (`design/prototype.html`, near `.glass {`) and `#coach`, `#menu` still use the blue gradient.

## Open questions for hardware

- Can acrylic (`backgroundMaterial`) be shaped to a capsule on Windows 11? If not, the capsule keeps the tint and the Settings and review windows may use acrylic with Windows' 8 DIP corners.
- The measured cost of the lens filter. The wave lens is redrawn when the pill resizes. Check GPU use while listening, and that idle use is near zero.
- Whether to draw the specular from the real pointer position when the pill is not focused. The prototype only does it on pointer movement over the glass.

## Done (2026-12-20)

- [x] 1. Legacy colour tokens are gone from every `app/` file; `design/tokens.json` no longer has `surface-*`, `accent`, `sky`, `ice`, `indigo`, `glow`, `key-*`, `daylight` or `on-light-2` and the prototype uses the glass tokens. `text-2`, `text-3`, `on-light`, `well` and `shadow` are violet-black instead of navy.
- [x] 2. [app/glass.js](../../app/glass.js) is the port (MIT notice in its header and in THIRD-PARTY-NOTICES.md). Tokens are read with `getComputedStyle`. The frame loop runs only while a spring moves; a hidden window snaps springs to rest. Measured in the real bar page under Xvfb: 0 animation frames in 2 s idle; a press runs springs and settles in under 1.8 s; thinking is a CSS animation with no JavaScript frames.
- [x] 3. Bar (pill, reply and recovery sheets), review and Settings have the layers, reactions (pointer specular, press with ring, squash on resize, level wave, thinking shimmer, error shake), and the reduced-motion and opaque fallbacks (`prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast`, `forced-colors`). Settings in its own window fills the window; it keeps an opaque smoke background because acrylic is unproven.
- [x] 4. The glass bead replaces the mark in `assets/icon.svg`, `icon.png`, `tray.png` and `docs/icon.svg`; `scripts/mark.js` draws the PNGs. The on-screen pointer is an arrowhead, no longer the logo peak.
- [x] Setup: the sky canvas, mountains, clouds and daylight step are gone; `app/sky.js` and `test/sky.test.js` are deleted and `wave.js` lost its mountain ridge.

Still open:

- `docs/index.html`, `docs/site.css`, `docs/skyline.svg`, `docs/wallpapers/` and `demo/` (the old site) are untouched, and `docs/social.png` still shows the old mark.
- `design/prototype.html` still draws the macOS and Linux setup, menu-bar and Dock screens (now in glass tokens but with their old pictures). The `design/screens/*.jpg` pictures were not regenerated after the colour tweak.
- Drag stretch, outer shadow and acrylic on the capsule (see PRODUCT.md, How the glass is built). GPU use of the lens while listening needs a Windows measurement.
- The visible hover and focus states of Settings rows, and 200% text, were checked in the real pages under Xvfb on Linux only.
