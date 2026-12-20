# Aether Settings on short displays

[The combined source](https://github.com/Gfrfaa/Aether/commit/fe9c92f) includes the window fix and Claude’s Voice update. These are Electron captures from source using synthetic Windows preferences on a virtual Linux display. No microphone or provider was used.

## Scrolling through Settings

The simulated work area shrank to 640 × 360 device-independent pixels. Settings adjusted to 440 × 360. Its title stayed in view and the last row was reachable after scrolling 310 pixels.

| Top | Bottom |
| --- | --- |
| ![Settings with Voice and Shortcut visible](short.png) | ![The same window scrolled down to Set up, Stored data and More](bottom.png) |

## Opening the new Voice pages

Word hints, Speech model and Pause before sending opened without horizontal overflow. Back returned to Voice on all three pages.

| Word hints | Pause before sending |
| --- | --- |
| ![Empty word hints field with Add available](speechwords.png) | ![The pause at its upper limit with Longer disabled](speechpause.png) |

## Focus and display changes

Opening Settings from the tray and then the bar reused the same window. Closing it returned focus to the bar with the draft intact. After simulated monitor removal, the window moved to the center of a 700 × 600 primary work area. Unit tests also cover a secondary display to the left of the primary.

The [Windows laptop checks](../../overnight/LAPTOP.md) still need physical monitors with different scaling. Check focus, scrolling, and monitor removal with actual Windows title bars and taskbars.
