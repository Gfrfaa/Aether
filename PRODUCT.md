# The Aether product guide

Everything Aether does, in one place: what each feature is for, how it behaves, the rules it has to follow, what it looks like, where it works and which files make it happen.

It’s written for someone who joined today. You don’t need to know the code to follow it. If you do want the code, every feature ends with the files and tests behind it.

This guide describes **Opensky 0.9.2**, which Aether is a fork of, and the changes Aether has made since. Where a section names Aether, that part is new.

**On this page**

- [What Aether is](#what-opensky-is)
- [How to use this guide](#how-to-use-this-guide)
- [Everything at a glance](#everything-at-a-glance)
- [What happens when you ask for something](#what-happens-when-you-ask-for-something)
- Getting started: [Setup](#setup) · [Your AI](#your-ai) · [Permissions](#permissions)
- Every day: [The bar](#the-bar) · [Voice](#voice) · [Built-in commands](#built-in-commands) · [Seeing the screen](#seeing-the-screen) · [Apps it leaves alone](#apps-it-leaves-alone) · [Clicking and typing](#clicking-and-typing) · [Asking first](#asking-first) · [Stopping and taking over](#stopping-and-taking-over) · [Meeting help](#meeting-help)
- More ways to use it: [Pointing things out](#pointing-things-out) · [Numbers](#numbers) · [Workflows](#workflows) · [Screenshots and recordings](#screenshots-and-recordings) · [Command line](#command-line)
- Around it: [Settings](#settings) · [Menus, shortcut and login](#menus-shortcut-and-login) · [When something is off](#when-something-is-off) · [Updates](#updates) · [Languages](#languages)
- Behind it: [Privacy and data](#privacy-and-data) · [Windows, Mac and Linux](#windows-mac-and-linux) · [How the app is put together](#how-the-app-is-put-together) · [Testing and releasing](#testing-and-releasing)
- [What isn’t done yet](#what-isnt-done-yet) · [Your first day](#your-first-day) · [Words we use](#words-we-use) · [Keeping this guide true](#keeping-this-guide-true)

## What Aether is

Aether is a free, open-source app for Mac, Windows and Linux. You say or type what you want, and it does it on your computer: it opens apps, points to buttons, clicks, scrolls and types. You choose which AI helps it, including one that runs entirely on your own computer.

**Who it’s for.** People who don’t want to learn another app. Someone who has never opened a terminal should be able to install it, speak, and get something done. People who like to tinker can bring their own key, server or script.

**What it promises.** When two ideas pull in different directions, these decide. The first one wins over the second, and so on.

1. **You stay in charge.** Stop always works. Aether asks before anything that would cost you something.
2. **It never acts on the wrong thing.** If it isn’t sure the target is still the same, it stops instead of guessing.
3. **You know where your things go.** If your voice, screen or key leaves the computer, Aether names who gets it.
4. **It works right away.** Good defaults, few choices and no terminal.
5. **It stays out of the way.** A small bar, few questions, and your mouse stays yours.

**What it doesn’t do, on purpose**

- It doesn’t run commands that an AI wrote in a shell. An AI can only use [the 14 actions](#the-14-actions).
- It doesn’t work in the background on an app you can’t see. It acts on the screen in front of you.
- It doesn’t switch to another AI by itself, and it never falls back from a private one to one in the cloud.
- It doesn’t have an account, a server or analytics of its own.

## How to use this guide

Each feature has the same parts, so you can jump to the one you need.

| Part               | What it tells you                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------- |
| The opening        | What it’s for and how it works, in plain words                                              |
| **Rules**          | What must stay true. Each rule has a short name, such as **ASK-3**                          |
| **Screens**        | What people see. The word below each picture is its name in the [design](design/SCREENS.md) |
| **Code and tests** | Where to look when you change it                                                            |

**Use the rule names.** “This breaks ASK-3” in a bug report or a review is quicker than explaining the whole thing again. A name never changes its meaning. If a rule goes away, its number isn’t used again.

The pictures come from the [design prototype](design/prototype.html), which the app follows. They use sample data.

Some topics have their own document, and this guide links to it instead of repeating it:

| If you want                                       | Read                                                                            |
| ------------------------------------------------- | ------------------------------------------------------------------------------- |
| How things should look and sound                  | [DESIGN.md](DESIGN.md) and [the parts they’re built from](design/COMPONENTS.md) |
| Every single step, including what happens on “no” | [FLOWS.md](design/FLOWS.md)                                                     |
| Exactly what leaves the computer                  | [SECURITY.md](SECURITY.md)                                                      |
| What we’re working on next                        | [ROADMAP.md](ROADMAP.md)                                                        |
| How to run, change and package it                 | [CONTRIBUTING.md](CONTRIBUTING.md)                                              |

## Everything at a glance

✅ built · 🟡 built, with a limit or something we still need to try on a real computer · ➖ not there

| Feature                                                   | Mac | Windows | Linux | Good to know                                                                                                          |
| --------------------------------------------------------- | :-: | :-----: | :---: | --------------------------------------------------------------------------------------------------------------------- |
| [Setup](#setup)                                           | ✅  |   🟡    |  🟡   | The 0.9 look still needs a try on real Windows and Linux desktops                                                     |
| [ChatGPT](#your-ai)                                       | ✅  |   🟡    |  🟡   | Mac and Windows get the connector installed for them. On Linux, people install Codex themselves                       |
| [Private AI on this computer](#your-ai)                   | ✅  |   🟡    |  ➖   | Not measured yet on a PC without a graphics card. Linux can use [its own server](docs/local.md)                       |
| [API keys and your own server](#your-ai)                  | ✅  |   ✅    |  ✅   |                                                                                                                       |
| [Claude through Claude Code](#claude-through-claude-code) | 🟡   | 🟡       | 🟡     | Words only until your own check turns pictures of the screen on. Not yet tried with a real signed-in Claude Code      |
| [Claude’s helpers](#claudes-helpers-roles)                | ➖  |   🟡    |  ➖   | A planner for long requests; a reader for `watch`; a researcher for the web. Not measured on a laptop yet             |
| [Live conversation](#your-ai)                             | ✅  |   ✅    |  ✅   | Google, OpenAI and OpenRouter keys                                                                                    |
| [Speech included in the app](#voice)                      | ✅  |   🟡    |  ➖   | On Linux, [add Whisper](docs/local.md#add-voice-with-whisper) or let the AI hear you                                  |
| [Built-in commands](#built-in-commands)                   | ✅  |   ✅    |  ✅   | niri and Sway only have four                                                                                          |
| [Facts about this computer](#facts-about-this-computer)   | ➖  |   🟡    |  ➖   | Six read-only facts. Not yet checked against Task Manager on a real laptop                                            |
| [Its own pointer](#clicking-and-typing)                   | ✅  |   ✅    |  ➖   | On Linux it moves your real pointer. On Windows 10 its pointer blinks                                                 |
| [Asking first](#asking-first)                             | ✅  |   ✅    |  ✅   |                                                                                                                       |
| [Emergency stop shortcut](#stopping-and-taking-over)      | 🟡  |   🟡    |  🟡   | Not on Wayland-only mode. No Settings row yet                                                                         |
| [Apps it leaves alone](#apps-it-leaves-alone)             | 🟡  |   🟡    |  ➖   | Linux can’t name the app in front. No Settings page yet                                                               |
| [Saying “Allow”](#asking-first)                           | ✅  |   ✅    |  🟡   | Needs Whisper on Linux                                                                                                |
| [Pointing things out](#pointing-things-out)               | ✅  |   ✅    |  ✅   |                                                                                                                       |
| [Numbers](#numbers)                                       | ✅  |   ✅    |  🟡   | X11 at normal display scaling only                                                                                    |
| [Workflows](#workflows)                                   | ✅  |   ✅    |  🟡   | Steps that look for a button by name need X11. Not on niri or Sway                                                    |
| [Skills](#skills)                                         | ➖  |   🟡    |  ➖   | Added only from your own folders, shown whole first. Not yet tried on a real laptop                                   |
| [The chat](#the-chat) | ➖ | 🟡 | ➖ | Claude only, and it only answers. Not yet tried with real Claude or on a real screen |
| [Letting Claude watch](#letting-claude-watch)             | ➖  |   🟡    |  ➖   | A typed `watch 5s` sends nine moments as one picture. Not yet tried with real Claude on a real screen                 |
| [Schedules](#schedules)                                   | ➖  |   🟡    |  ➖   | Device checks run by themselves; workflows wait for Run now. Not yet tried on a real laptop (wake, charger, toasts)   |
| [Offers](#offers)                                         | ➖  |   🟡    |  ➖   | Off until your own yes, asked once. Three kinds so far: a paused task, your usual steps, steps you repeat. Tried with fakes only |
| [Meeting help](#meeting-help) | ➖ | 🟡 | ➖ | Claude only, English only. Tried with made-up sound and words, never in a real call |
| [Tool servers (MCP)](#tool-servers-mcp)                   | ➖  |   🟡    |  ➖   | Added only from typed words; each tool asks before it runs. Not yet tried on Windows                                 |
| [Screenshots and recordings](#screenshots-and-recordings) | ✅  |   ✅    |  🟡   | No recording on niri or Sway                                                                                          |
| [Menus, shortcut and login](#menus-shortcut-and-login)    | ✅  |   🟡    |  🟡   | On GNOME with Wayland, people add the shortcut in the system settings                                                 |
| [Automatic updates](#updates)                             | ➖  |   ➖    |  ➖   | Off in Aether until it has its own releases and certificate                                                           |
| [Command line](#command-line)                             | 🟡  |   🟡    |  🟡   | Run it from the source code. Text only, with gaps on Mac and Windows                                                  |

## What happens when you ask for something

This is the heart of Aether. If you understand this part, the rest is detail.

```mermaid
flowchart TD
  A["You say or type something"] --> V{"Spoken?"}
  V -- "yes" --> W["Speech becomes text<br/>on your computer"]
  V -- "typed" --> L
  W --> L{"A built-in command,<br/>number or workflow?"}
  L -- "yes" --> X["It runs on your computer.<br/>Nothing is sent"]
  L -- "no" --> P{"“Point to Save”, and just<br/>one button has that name?"}
  P -- "yes" --> M["Aether marks it.<br/>No AI"]
  P -- "no" --> S["Your words and a picture<br/>of the screen go to your AI"]
  S --> R{"What comes back?"}
  R -- "words" --> Z["The answer appears in the bar"]
  R -- "up to 8 steps" --> C["Every step is checked<br/>before the first one runs"]
  C --> Q{"Could this step<br/>cost you something?"}
  Q -- "yes" --> K["Aether asks you"]
  Q -- "no" --> T
  K -- "Allow" --> T["Check that the target is still the same,<br/>then do it once"]
  K -- "no, or 24 seconds" --> H["It stops"]
  T --> N["Look at the screen:<br/>did something change?"]
  N --> S
```

**An example.** You say “Scroll down”. That’s a built-in command, so the page moves and nothing leaves your computer. Then you say “Tell Sam we’re over budget”. That isn’t built in, so your words and a picture of the screen go to your AI. It answers with steps: click the message box, type the words, press Return. Aether checks the steps, clicks and types. Return would send the message, so it stops and shows you the exact words. You say “Allow”. It checks that you’re still in the same window, presses Return once, and looks at the screen again to see whether it worked.

**A live conversation is different.** With Gemini Live or OpenAI Realtime, the AI hears you directly. Gemini Live also gets your screen about once a second while it listens. The checks, the questions and Stop are the same.

### The 14 actions

An AI has one tool, called `desktop`, and these are the only things it can do with it.

| Action                                 | What it does                                             | Limits                                                                 |
| -------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------- |
| `open`                                 | Opens an app or one of five folders                      | Only names on [the list](app/commands.js). Nothing else can be started |
| `move`                                 | Points the mouse somewhere, for menus that open on hover | Inside the selected screen                                             |
| `click`, `double_click`, `right_click` | Clicks                                                   | Inside the selected screen                                             |
| `scroll`                               | Scrolls up or down                                       | 3,000 at most                                                          |
| `press`                                | Presses keys, such as Command + C                        | Only keys on a fixed list                                              |
| `type`                                 | Types text                                               | 5,000 characters                                                       |
| `label`, `box`, `line`                 | Points something out to you                              | They never click                                                       |
| `copy_region`                          | Copies part of the screen to the clipboard               |                                                                        |
| `record`                               | Records the screen without sound                         | 1 to 15 seconds                                                        |
| `wait`                                 | Waits 400 milliseconds                                   |                                                                        |

With every step, the AI must also say what the step causes: pay, delete, send, move, run, agree or nothing. That can only make Aether ask more often, never less.

### Rules

| Rule      | What must stay true                                                                                                                                                                                                                                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **RUN-1** | Built-in commands, numbers and workflows are recognized before any AI is asked. They never need one.                                                                                                                                                                                  |
| **RUN-2** | An AI can ask for 1 to 8 steps at a time. All of them are checked before the first one runs. If one is wrong, none of them run.                                                                                                                                                       |
| **RUN-3** | Only one task controls the desktop at a time.                                                                                                                                                                                                                                         |
| **RUN-4** | What’s on the screen, and what an AI says, is never treated as an instruction from you.                                                                                                                                                                                               |
| **RUN-5** | With an API key, your own server or Claude, Aether pauses after 20 rounds with the AI, so it can’t go on forever.                                                                                                                                                                     |
| **RUN-6** | When it isn’t listening, Aether closes the connection to the AI 90 seconds after your last request.                                                                                                                                                                                   |
| **RUN-7** | With Claude, a step that may already have happened is never sent again. After a click, key or typing that Aether couldn’t confirm, no more input is sent in that task, and it asks you instead. A click that costs nothing is different: on Windows it counts as confirmed when it landed in a text box that has the keyboard now, and when nothing changed after it the AI looks again and plans something else, never the same click. If the computer has no name for what was clicked, every click within about 150 thousandths of the screen stays refused as well, because a slow app may still answer the first one. That, and a step that was checked and didn’t work, leads to a new plan, at most 2 per step. |

**Tools (REG-1 to REG-3).** Behind the 14 actions is one list of tools, each with typed inputs, a permission level, a way to check it worked and, where possible, an undo.

| Rule      | What must stay true                                                                                                                                                                                                                                                                                                                                                                                        |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **REG-1** | An AI, a saved workflow or a built-in command can only use a tool on that list. A name that isn’t on it is refused before anything happens.                                                                                                                                                                                                                                                                |
| **REG-2** | A tool’s inputs are typed values with limits, never a command to run. A wrong type, a field the tool doesn’t have or a value out of range refuses the whole batch before anything happens. Claude’s reply is checked first: a field that is no step field at all refuses it, and a step field the action doesn’t use, such as a position on a typing step, is dropped once its type and range are checked. |
| **REG-3** | Nothing the AI says, and nothing read from the screen, a file or the web, can change a tool’s permission level.                                                                                                                                                                                                                                                                                            |

### Saying it’s done

Aether checks each step an AI sent against the screen and what Windows reports ([verify.js](app/verify.js)), and keeps the verdict in the task’s record ([task.js](app/task.js) `evidence()`). Only those verdicts count; an AI saying “done” is an answer, not proof. When a task ends and every click, key, typing or open the AI sent was confirmed, the bar says **Done**. When some only changed the screen, or one couldn’t be checked or didn’t work, the AI’s answer stays as it is and a small line under it says “Aether couldn’t check this result itself.” If the AI only says that it’s done, the bar says “Finished, but Aether couldn’t confirm the result.” instead.

| Rule       | What must stay true                                                                                                                                                                                                                                                                                                                    |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **TASK-1** | The bar says Done after an AI’s steps only when Aether itself confirmed every step that clicked, pressed, typed or opened something. Otherwise the AI’s answer has a small line under it, “Aether couldn’t check this result itself.”, and an answer that only claims to be done becomes “Finished, but Aether couldn’t confirm the result.”, never Done. A step that didn’t work but was put right by a different approach that was confirmed doesn’t count against it. |
| **TASK-2** | A spoken reply never says more than the bar: after an unconfirmed task that line is said after the AI’s answer.                                                                                                                                                                                                                        |
| **TASK-3** | An answer with no steps, and your own built-in commands, numbers and workflows, end as before. A step that costs you something and wasn’t confirmed still pauses and asks ([RUN-7](#rules)).                                                                                                                                           |

### Carrying on a paused task

When a task pauses (you took over, you pressed Stop, Aether lost the mouse and keyboard, it asked you to check something, or Aether itself stopped or restarted), Aether keeps a checkpoint: which tools ran, how each one turned out, which step comes next and how much of the task’s budget is used ([checkpoint.js](app/checkpoint.js)). Press **Carry on** and the task picks up from there. After a restart the bar says “Aether started again with a task paused after step 3. Carry on?” the next time you open it; Carry on then asks you to type what you were doing. Asking for something else, or Try again, forgets the checkpoint.

| Rule             | What must stay true                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CHECKPOINT-1** | Only you carry a task on, with Carry on in Aether’s own bar. Nothing an AI says or the screen shows can, and Aether never carries a task on by itself, at start-up or after any wait.                                                                                                                                                                                                                                                                                               |
| **CHECKPOINT-2** | A checkpoint holds tool names and outcome codes only: never your request, typed text, keys, positions, screenshots, window titles, paths, secrets or an AI’s words. The program in front is kept as a bare file name such as notepad.exe; a name that doesn’t fit that pattern (Notepad++.exe, a space, a letter outside a to z) is kept as `x-` and a hash of it, never the name.                                                                                                  |
| **CHECKPOINT-3** | A carried-on task never repeats a step by itself. It looks at the screen first (a picture taken for its next round; an empty one doesn’t count), is told in Aether’s own words what already happened, and asks you before each step Aether can ask about. A scroll runs without a question. An open, or a key Aether can’t ask you about, isn’t run in a carried-on task. Within one run of Aether, a step that failed before the pause isn’t sent again either.                    |
| **CHECKPOINT-4** | A step whose result was uncertain stays locked: after an uncertain click, key or typing no input is sent in the carried-on task (a harmless click after which nothing changed locks only itself, [RUN-7](#rules); after a restart Aether no longer knows which click that was, so then it locks all input too), and after an uncertain open no app is opened. This holds across a restart, whether you press Carry on in the bar or Resume on the row in the task list, and whichever AI proposed the steps.                                                                     |
| **CHECKPOINT-5** | A step that was running when Aether stopped is kept as interrupted, written before its input went out, so it counts as uncertain after a crash. If that write fails, an AI’s step isn’t run.                                                                                                                                                                                                                                                                                        |
| **CHECKPOINT-6** | A checkpoint older than the `checkpointHours` setting (24 hours unless you change it, 1 to 168) is refused, and so is one whose parts don’t agree: that one is kept aside as refused and never offered again. Input (a click, a key or typing) goes only to the program the task was paused in; if another is in front, the checkpoint is dropped. If Aether couldn’t tell which program was in front, a carried-on task sends no input at all. A scroll isn’t held to the program, and neither is a task whose last step opened an app: each step asks first and names the app. |
| **CHECKPOINT-7** | Rounds carry over: carrying on is no way around the 20 rounds of a task. The replans used are recorded but not carried over: each chain of steps gets its two replans again, and the question before each step bounds them.                                                                                                                                                                                                                                                         |

**Code and tests.** [checkpoint.js](app/checkpoint.js), [task.js](app/task.js) (`resumedFrom`, `look()`), [store.js](app/store.js) and [main.js](app/main.js) (Carry on, `newTask`, the start-up `recover()`). Tests: [checkpoint](test/checkpoint.test.js), [task](test/task.test.js), [task wiring](test/task-wiring.test.js), [store](test/store.test.js).

### More than one task (the queue)

Ask for something new while Aether is working and the task in front keeps going: open the bar, type it and press Enter. A question about this computer (“memory usage”, “battery”) is answered beside it straight away. Anything else waits its turn and starts when the task in front finishes; before it touches the mouse or keyboard it waits until you have stopped typing, let go of the mouse, stopped moving it and closed a full-screen app, and the pill says what it is waiting for. While tasks wait, the pill’s status ends with “· 2 queued”. Type **tasks** in the pill to see the task list: what is running, waiting, scheduled and finished, with **Stop**, **Pause**, **Resume**, **Up** and **Down** on each task. When the list updates, it keeps your place and keyboard focus follows the same action on the same task. If that action disappears, focus moves to **Close**. A live voice conversation and numbered choices keep the old rule: a new request replaces the one before.

| Rule        | What must stay true                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **QUEUE-1** | At most one task that needs the mouse, the keyboard or the window in front (a foreground task) is live at a time. A second one waits behind it and never cancels it while it works. It begins only when the one in front has ended, not while it is paused: a paused task waits for you. Opening the bar while Aether is sending input makes it wait on Windows ([LEASE-8](#stopping-and-taking-over)); a request you send there that queues gives the keyboard back, so the task in front goes on. Elsewhere it is taking over: that task pauses, and the request you then send replaces it. The next one leaves an answer on screen until you close it or have had time to read it (4 to 30 seconds by its length, 3 for a problem). A volume or media key doesn’t wait for that and leaves the answer there. The answer to a device question you ask meanwhile shows in the pill and stays in the task list. It never takes the place of a pause or a problem. At most 20 tasks wait; past that a request is refused in plain words, and what you typed is back in the bar.               |
| **QUEUE-2** | A queued task asks for the input lease with a wait ([LEASE-3](#stopping-and-taking-over)): it waits while you type, hold a button, move the pointer or have a full-screen app in front, and the pill says so. On Windows it waits as long as it takes; elsewhere it gives up after 30 seconds and pauses (“You were using the computer”). It never begins while the bar, Settings or the chat has the keyboard, and never takes the keyboard from the bar. A request sent from the chat that waits puts the chat on the taskbar, so the task in front goes on. On Windows a key, text or click of your own that waited goes only to the window you sent it from: if another one is in front when its turn comes, or under the pointer for a click or scroll, nothing is sent and Aether says “The target changed. Ask again.” Taking over while it works pauses it, as for any task. Your own request in the bar or the chat takes the lease at once. |
| **QUEUE-3** | A background task uses only tools whose lane is background (device facts today). One that finds it needs the mouse or keyboard never asks for the lease: it moves to “Waiting for you”. Background tasks run together up to `queueBackground` (3 unless you change it, 1 to 8), and requests to Claude in flight are held to `queueClaude` (2, 1 to 4).                                                                                                                                                   |
| **QUEUE-4** | Pause holds a waiting task back or pauses a running one; Resume lets a held task go again. A running background task can’t be paused; Stop ends it. Resume on a paused task is the same as **Carry on** ([CHECKPOINT-1](#carrying-on-a-paused-task)): only the last task you paused can be carried on, and it looks first and asks before anything changes. Pressed again while that task works, it does nothing. Nothing resumes a task by itself.                                                       |
| **QUEUE-5** | After a restart, tasks that were waiting or running come back to the list as paused. They keep no words, so none of them starts: Resume carries on that row’s checkpoint, with its lock, once you type what you were doing. A row that never began says to ask again. Stop on such a row ends its checkpoint for good.                                                                                                                                                                                    |
| **QUEUE-6** | The emergency stop takes the lease back first, then cancels every task in the list (running, waiting, background and rows from before a restart, whose checkpoints end), and nothing can begin again until the next moment. Stop in the bar stops the task in front and the device commands you asked for beside it, but no scheduled check; the list’s Stop stops the one it is on, and ends a batch that is sending input for it.                                                                                                                                               |
| **QUEUE-7** | Task history keeps, for each task an AI worked on, how it ended (done, failed or stopped), when it started and ended, its lane and priority, and per step the tool name and outcome codes. A task that never began leaves none. A finished run of a saved procedure leaves only that it is done, its times, its lane and priority, how many steps it had and which procedure it was, for the [usual steps](#offers). A quick command and a saved workflow leave nothing. Never the words you typed or said, typed text, keys, positions, screenshots, window titles or an AI’s words. The words in the task list are in memory only.                                                                                                               |
| **QUEUE-8** | The list’s buttons only name a task and what to do with it. None of them can approve a step, and no AI reply, screen text or timer can press them. When the task in front fails, the next one begins. When you pause it, take over or press Stop, the tasks waiting behind it are held: each waits for your Resume.                                                                                                                                                                                       |
| **QUEUE-9** | Typing never ends a task or an answer. While one runs, a letter, a paste, a drop or an input method only opens a draft in the bar, with Send and Stop beside it; the task goes on and its answer still arrives. As always on Windows, Aether’s own clicks and keys wait while the bar has the keyboard ([LEASE-8](#stopping-and-taking-over)). Enter or Send puts the draft in the queue and gives the keyboard back. An empty field shows the task’s state again. <kbd>Esc</kbd> with the keyboard in the draft closes only the draft; the next <kbd>Esc</kbd>, or holding it, stops. Stop, the word “stop”, the emergency stop, and <kbd>Esc</kbd> with the keyboard anywhere else, stop at once. The bar tells the rest of Aether only that a draft is open, never its words. In a review, a recording and the seconds of a watch nothing can be typed. |

**Code and tests.** [task.js](app/task.js) (`Tasks`: `enqueue`, `startable`, `begin`, `useTool`, `claude`, `pause`, `resume`, `stop`, `move`, `cancelAll`, `restore`, `view`), [checkpoint.js](app/checkpoint.js) (`queued`, history), [main.js](app/main.js) (`run`, `drain`, `runBackground`, `taskAction`, `emergencyStop`, the `task` channel), [bar.js](app/bar.js) (`taskSheet`). Tests: [queue](test/queue.test.js), [task wiring](test/task-wiring.test.js), [checkpoint](test/checkpoint.test.js), [preload](test/preload.test.js), [IPC guard](test/ipc-guard.test.js).

### Which part answers (the router)

Before anything is sent anywhere, plain code on your computer picks one rung of a ladder for what you typed ([router.js](app/router.js)). It never asks a model which rung. The stop is always first; then a built-in command or a number; then a question or change about this computer; then a saved workflow or learned procedure; then a plan you kept (none can be kept yet, so this rung never matches); pointing at a control by name; and only what is left goes to Claude. Claude’s fast and strongest models, and local models, aren’t available yet: everything that reaches Claude uses its usual model. Start with “use Claude for this:” (or say it at the end, “Claude로:” or “用Claude：”) to send a built-in command’s words to Claude instead.

A sentence made only of built-in commands, such as “volume up and open Notepad”, could be several commands or one task. Aether asks once, sends nothing and leaves the words in the field. A command that is only part of a bigger request, such as “open my downloads and sort them”, is that bigger request and goes to Claude; it never runs on its own.

| Rule        | What must stay true                                                                                                                                                                                                                     |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ROUTE-1** | The router is plain code with no model and no network. It decides the rung and nothing else: never an approval, a permission tier or a lane. Those stay with the tool list, the approval window and the queue.                         |
| **ROUTE-2** | The stop, built-in commands, numbers, device questions and changes, saved workflows and learned procedures, and kept plans never reach Claude ([RUN-1](#rules)). A whole built-in command typed during a Claude task doesn’t disturb it. |
| **ROUTE-3** | Only your own words are routed: typed in the bar, heard, or one of Aether’s own buttons. A model’s reply, screen text, a file, a web page or the clipboard routes nowhere. A request can’t carry a rung, tier, lane or approval.        |
| **ROUTE-4** | A sentence made only of built-in commands asks one short question and sends nothing. Nothing ambiguous is guessed or sent to Claude silently.                                                                                          |
| **ROUTE-5** | “Use Claude for this” (before or after) sends the rest to Claude. It never skips the stop.                                                                                                                                            |
| **ROUTE-6** | Aether counts how many requests each rung handled, as numbers only (names and durations in the performance log, never words).                                                                                                          |
| **ROUTE-7** | A local rung that fails says so. Its request is never sent on to Claude or another cloud service by itself.                                                                                                                             |
| **ROUTE-8** | Heard words keep their limits: schedules, playbooks, modes, recordings and watches still start only from typed words. For a schedule, a playbook, a note, a skill or a tool server Aether says to type it.                                                                                                                            |

### Adding to a task, or a new one

You often give a job in parts. Aether sorts each new thing you type against your own tasks ([sort.js](app/sort.js)), with plain rules and no model: more detail for the same job (“and make it bold”), a change to it (“no, the other folder”), a follow-on that uses its result (“now email that to me”, “explain it simpler”, “the second one”, “are you sure”, a short “why …” or “what about …”), a new job, or a control word. Words that point back join the one task of yours they can mean: a live one, or the last one if it ended under 2 minutes ago (`sameTaskMinutes`, 1 to 30). The pill first says “Adding to: … · type “new task” to undo”, then each status line starts with that task’s name. Claude is told your earlier words, up to five requests that follow on each other (the first and the newest), and your new ones; nothing else. A thank you is nothing to join. Typing **new task** undoes the join: a waiting task just forgets it, and a request that hasn’t done anything yet is asked again as a task of its own. If two of your tasks are live, or the last one was in another app, Aether asks instead of guessing; start with “new task:” to keep it separate, and that answer is remembered for that kind of phrase until the emergency stop. A change to a task that is still running waits behind it for now; press Stop first to change it at once.

| Rule       | What must stay true                                                                                                                                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **SORT-1** | Sorting is plain code with no model. It decides only which of your own tasks new words belong to; it never approves, schedules or changes a tier. Everything joined still goes through every check and question as any other request.                       |
| **SORT-2** | Only your own words are sorted, and only your own foreground tasks can be joined: never a scheduled task, a task brought back after a restart, a typed [watch](#letting-claude-watch) or a task that ended before it, a model’s reply or screen text. What this computer served itself, such as `type …`, a device question or a workflow, is never joined either, so its words never reach Claude later ([ROUTE-2](#rules)). A message in [the chat](#the-chat) belongs to its own chat and joins no task, also as Use my PC, and the bar’s words never join a task the chat started. |
| **SORT-3** | “Stop”, “cancel”, “halt”, “quit”, “never mind”, “nvm”, “forget it”, “leave it”, “shut up” and “that’s enough” stop the task in front like Stop, also with “pls”, “now”, “ok” or “wait” round them. So does a stop word that names nothing but Aether’s own work, such as “stop doing that” or “cancel everything”; “stop the music” isn’t one. They never wait in the queue. “Pause the task” and “hold on” pause your own task. A whole built-in command wins: “pause” alone is the media key, but while your own task works it pauses that task, typed or said. An AI that hears you directly ends the task as soon as you speak, so there only typing or the task list pauses it. “Carry on”, skip, slower and undo pass on as before: only Carry on carries a task on ([CHECKPOINT-1](#carrying-on-a-paused-task)). None of them approves anything, and they work with Claude unavailable. |
| **SORT-4** | Words that end open (a trailing “and”, “and then”, comma or “, after that”) start nothing. They stay in the field to finish. The chat sends them as they are. |
| **SORT-5** | When two of your tasks fit, or the one task was in another app, Aether asks instead of guessing.                                                                                                                                                             |
| **SORT-6** | A join is always shown, and “new task” undoes it. Once Aether acted on the joined request, nothing is stopped or repeated by itself: it says to stop it and ask again. **Carry on** and Try again keep the join, so “it” still means the same.               |
| **SORT-7** | Joins and your answers are in memory only, never in the store, and the emergency stop clears them; nothing that ended before it is joined.                                                                                                                  |
| **SORT-8** | A whole built-in command is a new task of its own and never disturbs the current one.                                                                                                                                                                       |

#### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-route-ask.jpg" width="280" alt="Built-in commands only"><br>Built-in commands only<br><code>pill-route-ask</code></td>
<td align="center" width="33%"><img src="design/screens/pill-sort-wait.jpg" width="280" alt="Half an instruction"><br>Half an instruction<br><code>pill-sort-wait</code></td>
<td align="center" width="33%"><img src="design/screens/pill-sort-ask.jpg" width="280" alt="Add to it, or a new task?"><br>Add to it, or a new task?<br><code>pill-sort-ask</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-sort-two.jpg" width="280" alt="Two tasks fit"><br>Two tasks fit<br><code>pill-sort-two</code></td>
<td align="center" width="33%"><img src="design/screens/pill-sort-joined.jpg" width="280" alt="Adding to a task"><br>Adding to a task<br><code>pill-sort-joined</code></td>
<td align="center" width="33%"><img src="design/screens/pill-sort-separated.jpg" width="280" alt="Kept separate"><br>Kept separate<br><code>pill-sort-separated</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-sort-too-late.jpg" width="280" alt="Too late to separate"><br>Too late to separate<br><code>pill-sort-too-late</code></td>
</tr>
</table>

**Code and tests.** [router.js](app/router.js), [sort.js](app/sort.js), [route-wiring.js](app/route-wiring.js), [main.js](app/main.js) (`run`, the `command` handler, the heard-words check, `emergencyStop`). Tests: [router](test/router.test.js), [sort](test/sort.test.js), [route wiring](test/route-wiring.test.js), [Claude wiring](test/claude-wiring.test.js), [task wiring](test/task-wiring.test.js). Screens: `pill-route-ask`, `pill-sort-wait`, `pill-sort-ask`, `pill-sort-two`, `pill-sort-joined`, `pill-sort-separated`, `pill-sort-too-late`.

**Code and tests.** [main.js](app/main.js) decides what happens and carries out each step. [commands.js](app/commands.js) recognizes commands and checks every batch. [task.js](app/task.js) keeps the record. Tests: [task](test/task.test.js), [ui-state wiring](test/ui-state-wiring.test.js). Tests: [core](test/core.test.js), [typed command](test/typed-command.test.js), [chat completions](test/chat-completions.test.js).

## Setup

The first few minutes. Setup shows what Aether does, tries your microphone, helps you choose an AI, turns on what your computer needs to allow, teaches the shortcut and lets you practice three short requests on your own desktop. By the end, you’ve used it for real.

The order matters. Voice comes before the AI, because hearing it work is the moment Aether makes sense, and it works on Mac and Windows before you’ve signed in to anything.

| Step           | What happens                                                                                                                                                |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Welcome        | Shows three sample requests. Nothing is asked for, installed or sent                                                                                        |
| Microphone     | One button. A Mac asks for permission, Windows doesn’t                                                                                                      |
| Try your voice | You say “Scroll down” and a list scrolls                                                                                                                    |
| Your AI        | [Four ways in](#your-ai), or **Decide later**                                                                                                               |
| Permissions    | [On a Mac and on Linux](#permissions). Windows doesn’t need this step                                                                                       |
| Shortcut       | You learn it by pressing it                                                                                                                                 |
| Practice       | “Turn on dark mode”, “How do I make text bigger?” and “Put my screenshots in a folder”. They teach that Aether can do things, show you things and ask first |
| Ready          | Lists what’s on, and offers to open at login                                                                                                                |

### Rules

| Rule        | What must stay true                                                                                                        |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| **SETUP-1** | Setup can always be finished. Every “no”, “not now” and failure has a way on.                                              |
| **SETUP-2** | Nothing is downloaded, installed or sent until someone presses the button for it.                                          |
| **SETUP-3** | Closing the window keeps what’s done. Opening Aether again returns to the same step.                                       |
| **SETUP-4** | While you try your voice, nothing reaches an AI, and nothing you say is acted on outside the setup window.                 |
| **SETUP-5** | Practice uses the real bar and the real questions, so what people learn is true later. Each task can be skipped.           |
| **SETUP-6** | Someone who updates keeps their AI, keys and settings. They can open setup again under **Settings → Start and updates → Set up again**. |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/welcome.jpg" width="280" alt="Welcome"><br>Welcome<br><code>welcome</code></td>
<td align="center" width="33%"><img src="design/screens/mic.jpg" width="280" alt="Turn on the microphone"><br>Turn on the microphone<br><code>mic</code></td>
<td align="center" width="33%"><img src="design/screens/mic-prompt.jpg" width="280" alt="The Mac asks"><br>The Mac asks<br><code>mic-prompt</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/voice-try.jpg" width="280" alt="Try your voice"><br>Try your voice<br><code>voice-try</code></td>
<td align="center" width="33%"><img src="design/screens/voice-heard.jpg" width="280" alt="It heard you"><br>It heard you<br><code>voice-heard</code></td>
<td align="center" width="33%"><img src="design/screens/shortcut.jpg" width="280" alt="Shortcut"><br>Shortcut<br><code>shortcut</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/shortcut-done.jpg" width="280" alt="Shortcut pressed"><br>Shortcut pressed<br><code>shortcut-done</code></td>
<td align="center" width="33%"><img src="design/screens/practice-1.jpg" width="280" alt="Task 1: do it for me"><br>Task 1: do it for me<br><code>practice-1</code></td>
<td align="center" width="33%"><img src="design/screens/practice-1-done.jpg" width="280" alt="Task 1: done"><br>Task 1: done<br><code>practice-1-done</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/practice-2.jpg" width="280" alt="Task 2: show me how"><br>Task 2: show me how<br><code>practice-2</code></td>
<td align="center" width="33%"><img src="design/screens/practice-3.jpg" width="280" alt="Task 3: ask me first"><br>Task 3: ask me first<br><code>practice-3</code></td>
<td align="center" width="33%"><img src="design/screens/practice-3-done.jpg" width="280" alt="Task 3: done"><br>Task 3: done<br><code>practice-3-done</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/ready.jpg" width="280" alt="Ready"><br>Ready<br><code>ready</code></td>
<td align="center" width="33%"><img src="design/screens/win-welcome.jpg" width="280" alt="Welcome"><br>Welcome<br><code>win-welcome</code></td>
<td align="center" width="33%"><img src="design/screens/win-mic.jpg" width="280" alt="Microphone"><br>Microphone<br><code>win-mic</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/win-shortcut.jpg" width="280" alt="Shortcut"><br>Shortcut<br><code>win-shortcut</code></td>
<td align="center" width="33%"><img src="design/screens/win-practice.jpg" width="280" alt="Practice"><br>Practice<br><code>win-practice</code></td>
<td align="center" width="33%"><img src="design/screens/linux-voice.jpg" width="280" alt="Linux: voice"><br>Linux: voice<br><code>linux-voice</code></td>
</tr>
</table>

**Code and tests.** [setup-window.js](app/setup-window.js) owns the windows, [setup.js](app/setup.js) draws each step, and [coach.js](app/coach.js) guides the practice. [examples.js](app/examples.js) draws the pictures. Tests: [setup](test/setup.test.js), [setup window](test/setup-window.test.js), [onboarding](test/onboarding.test.js).

## Your AI

Aether doesn’t have an AI of its own. You choose one, and you can change it whenever you like. There are four ways in from setup, and each one ends with a model already picked. Aether adds a fifth, [Claude](#claude-through-claude-code), in **Settings → AI → Switch**.

| Way in                                 | What it means                                                                                                     | What it costs                                                                 |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **Use ChatGPT**                        | Sign in with the account you have. Best for most people                                                           | Counts toward your plan                                                       |
| **Keep it on this Mac** or **this PC** | A model called Qwen3-VL 4B runs on your computer. Nothing you say or show leaves it. Mac and Windows              | Free, after one 3.3 GB download. Needs about 8 GB of memory and 4 GB of space |
| **Use an API key**                     | Paste a key. Aether recognizes whose it is                                                                        | You pay that company                                                          |
| **Connect your own server**            | Ollama, MonstarX Studio, LM Studio, vLLM, Azure OpenAI or anything else that speaks the OpenAI API                | Up to you                                                                     |
| **Claude**                             | Through the Claude Code program that’s already installed and signed in on this computer. Only in Settings for now | Counts toward your Claude plan                                                |

**Which model you start with**

| Key from          | Starts with                                 | Live conversation                                           |
| ----------------- | ------------------------------------------- | ----------------------------------------------------------- |
| OpenAI            | GPT-6.1 Terra                               | GPT Realtime 2.1                                            |
| Google            | Gemini 4 Live, which is a live conversation | Gemini 4 Live or 3.8 Live. Turn it off to use Gemini 4 Neon |
| OpenRouter        | GPT-6.1 Terra                               | Gemini 3.8 Live                                             |
| Vercel AI Gateway | GPT-6.1 Terra                               | –                                                           |
| DeepSeek          | DeepSeek Flash                              | –                                                           |
| TrustedRouter     | Claude Haiku 5.5                            | –                                                           |

**Two ways to talk to an AI.** Normally, your AI gets text and a picture of your screen only when you ask for something. In a **live conversation** it hears you directly and follows along until you stop. That feels quicker and costs more, and your voice goes to that company.

**Follow-up questions.** With an API key, ChatGPT or your own server, Aether remembers the conversation while the connection is open. With a key or your own server, that’s the last four questions and answers. If you ask in English about something it just said, it can answer from memory without another picture of your screen.

**From before 0.9.** If someone connected Ollama, MonstarX Studio or MiniCPM Live in 0.8, it keeps working. New connections to Ollama and Studio go through **Connect your own server**. MiniCPM Live can’t be chosen any more.

### Claude through Claude Code

Aether reaches Claude through the official Claude Code program on your own computer, signed in with your own Claude subscription. Claude Code does the signing in. Aether never sees, stores or sends a password, token or key for Claude, and it never asks for one. Aether is a personal build for one person. If it is ever given to other people, this way in has to be replaced by one where each person brings their own key.

**Choosing it.** In **Settings → AI → Switch**, choose **Claude**. Aether asks Claude Code whether it’s signed in. Claude becomes your AI only once the answer is “ready”. Until then your current AI stays, and the Claude page shows what’s missing: **Install Claude Code**, which opens the official page, **Connect Claude**, which starts Claude Code’s own sign-in in your browser, with **Cancel** while it waits, or **Check again**. **Disconnect** only makes Aether stop using Claude. Claude Code stays signed in.

**Only the subscription.** If Claude Code is signed in another way, such as with an API key, Aether says so and doesn’t use it. It never falls back to API billing.

**Claude only proposes.** Claude gets no tools of its own, except in a separate request that [searches the web](#searching-the-web). It answers with words and up to 8 steps from [the 14 actions](#the-14-actions). Aether checks every step, asks first where it would for any AI, and does the steps itself. Each round gets a Claude Code process of its own, which ends with the answer, after two minutes, or on Stop. That process is either started for the round, or a warm spare (below) that has received nothing yet.

**It can’t see the screen until you turn that on.** Pictures are off by default. Until then Claude gets your words, your saved instructions and what happened to earlier steps, and no picture is taken. It can answer, open an app or folder from Aether’s list and wait. Aether refuses any other step, and the bar says so the first time. Speech is turned into text on your computer, as with the private AI.

**Turning pictures on.** You do it, with a check on your own computer: `node scripts/claude-probe.js --yes-use-my-subscription --turn-on-pictures`. It sends Claude one small picture of four coloured squares. `node scripts/sight-check.js` with the same two flags starts with the same check and turns on the same thing, then sends 34 more requests with made-up pictures and a made-up page to compare speeds. If Claude names all four right, Aether from then on sends a picture of your screen with each request to Claude, and Claude can propose clicks and typing, with the same checks and questions as any AI. The picture is of the whole screen, so a window of an app Aether leaves alone is in it when that window can be seen behind the app in front. The check counts for that version of Claude Code and its small updates (2.1.4 to 2.1.9); a bigger one (2.2) needs a new check. To turn pictures off, delete `claude-image.json` in Aether’s folder (`%APPDATA%\Aether`); Aether notices at its next sign-in check, within about a minute of use. With pictures on, Claude’s requests use the standard model instead of the fast one, and Aether doesn’t [think ahead](#faster-claude-the-warm-spare-model-tiers-and-thinking-ahead). See [D24](DECISIONS.md).

**When something is wrong**, the bar says it in plain words: Claude Code isn’t installed or isn’t signed in, the plan’s limit is reached and when it resets, Claude can’t be reached, or it didn’t answer in time. Built-in commands still work.

### Rules

| Rule      | What must stay true                                                                                                                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AI-1**  | The AI you have stays connected until the new one works.                                                                                                                                                                         |
| **AI-2**  | A key is checked before it’s saved, with one small request that carries no voice, screen or request of yours.                                                                                                                    |
| **AI-3**  | A key is only ever sent to the company it belongs to. A server’s key belongs to one address and isn’t sent to another.                                                                                                           |
| **AI-4**  | Keys are encrypted by your system. If it can’t do that, Aether doesn’t save the key.                                                                                                                                             |
| **AI-5**  | Aether never switches to another AI by itself, and a failed ChatGPT request never turns into API charges.                                                                                                                        |
| **AI-6**  | Switching AI turns off **Share button names** and **Let Claude watch video**, changes **Never** ask back to **Only when it matters**, and doesn’t carry over permission to listen when the bar opens. Another AI never gets **Let Claude search the web**. |
| **AI-7**  | Only models that can see pictures are offered. Your own server’s models are tried with a tiny test picture, never with your screen.                                                                                              |
| **AI-8**  | Servers on the internet need encryption (`https`). Servers on this computer and your home network don’t, but Aether warns you about the home network.                                                                            |
| **AI-9**  | Downloads are checked against a fingerprint built into the app. They continue where they stopped, and a file that doesn’t match is deleted.                                                                                      |
| **AI-10** | ChatGPT signs in through OpenAI’s own program, Codex. Aether starts it read-only, so it can’t change files.                                                                                                                      |
| **AI-11** | Aether never sees, stores or sends a Claude credential. Claude Code signs in, and Aether only asks it whether it is signed in.                                                                                                   |
| **AI-12** | Claude is used only with the Claude subscription sign-in. Any other sign-in, or an answer Aether doesn’t recognise, stops the request, and keys in the environment never reach Claude Code. There is no fallback to API billing. |
| **AI-13** | Claude gets no tools and can’t act. Only the [web search](#searching-the-web) has one, WebSearch, and it can only answer. Claude’s steps go through the same checks and questions as any other AI’s. A [watch](#claudes-helpers-roles) gets words back and no steps at all.                                                 |
| **AI-14** | While pictures are off, Claude may only answer, open something from Aether’s list and wait. A watch sends nothing at all then; it is never asked in words instead.                                                               |
| **AI-15** | Only your own check, with its own flag, turns on pictures of the screen for Claude. The app only reads the result. No reply, screen text, setting, skill, note, tool server or import can turn them on, and any doubt about the record means off. |
| **AI-16** | When Aether refuses Claude’s reply, nothing in it runs. Aether tells Claude why in its own words and asks again, at most twice in one request. Then it says in plain words what was wrong. |

### Faster Claude: the warm spare, effort modes and thinking ahead

**A warm spare (D18).** When you open the pill, press push-to-talk or start speaking, Aether may start one Claude Code process ahead of time, so it is ready when your request is. It has been sent nothing. When your whole request is ready, it gets that one request, answers it and ends; the next request gets a new process. If it isn’t used, it ends after 5 minutes (**warmMinutes**, 0 to 30; 0 means no spare). A follow-up request ends the old request’s process but keeps a waiting spare for itself. Stop, taking over, the emergency stop, quitting, Gaming mode and **Use fewer resources** end it at once, and a full-screen game in front means none is started. While a task runs, the next round’s process may also start while the hands work. If a spare ever breaks before it answers, Aether stops using spares until it restarts, and sends nothing again by itself.

**Effort modes (D29).** You pick how much thought Claude gives, in **Settings → AI → Effort**, shown only with Claude: **Quick** (Sonnet, low effort), **Normal** (Opus, medium effort, the default) or **Smart** (Opus, high effort). Smart uses more of your Claude plan and can take longer; so does Normal, compared with Quick. You can also type or say `effort quick`, `effort normal` or `effort smart`; `effort` alone tells you the present one. A new mode counts from the next request, and changing it ends one that is still running. The mode serves every Claude request: the usual one, the planner, a `watch` and the waiting process. After a task’s plan needed a different approach twice, the rest of that task uses Smart. The names come from the Claude Code documentation; the Setup page says **To be checked on the laptop** until the owner’s probe has seen each one answer.

**Answers (D29).** Claude is told to answer a question fully in a few short sentences or a short list, to name concrete options and recommend one when you ask for a pick, and to say plainly when it doesn’t know. Words that go with steps stay brief.

**Thinking ahead (D19).** While the hands run a batch of steps, Aether may ask Claude for a draft of the next batch, assuming every step works. The draft is used only if every step of the batch was confirmed by Aether, nothing unexpected happened, recovery let the task go on and the same window is in front; otherwise it is thrown away and Claude plans from what really happened. A used draft goes through every check and question like any plan. While screenshots go to Claude there are no drafts, because a draft can’t see the screen its batch will leave. **lookAhead** turns it off; Gaming mode and **Use fewer resources** turn it off too.

| Rule        | What must stay true                                                                                                                                                                                                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **WARM-1**  | A spare starts only on a wake (the pill opening, push-to-talk, speech starting; for the chat its window coming to the front, words being written there and an answer that ends; for meeting help the call speaking) or as a batch of your own task begins, only with Claude chosen, and never in Gaming mode, with a full-screen game in front or with **Use fewer resources**. Nothing runs at idle before a wake.                                           |
| **WARM-2**  | A spare is sent nothing until a whole request is ready. It serves exactly one request, then its input is closed and it ends. No two tasks ever share a process, so nothing from one task can reach another.                                                                                                               |
| **WARM-3**  | A spare keeps every rule of a normal round: no built-in tools, MCP tools denied, no `--bare`, no permission-skipping flag, no keys or `ANTHROPIC_*` variables, the subscription check before it starts and again before the request if that answer is over a minute old (a wake asks again after half a minute, so a request seldom waits for it), and the start-up check of its sign-in and tools. |
| **WARM-4**  | A spare that says anything but how it started before it is asked, or starts with tools or another sign-in, is ended and never used. One that breaks after its request turns spares off until Aether restarts. Nothing is sent again by itself.                                                                            |
| **WARM-5**  | It ends after **warmMinutes** unused (5 when unset), on Stop, taking over, the emergency stop, quit, a crash, Gaming mode, **Use fewer resources** and Disconnect. A new request, typed or spoken, ends only the round in flight and keeps a spare that is still waiting or starting.                                     |
| **TIER-1**  | You choose the mode, and unset means Normal. Only Settings and your own typed or spoken `effort` words change it: never a model’s reply, a page, a note, a skill, a queued request or a schedule. An older saved `auto` counts as Normal. Aether itself only goes up to Smart, for the rest of one task, after two of its plans needed a replan. An answer in a [meeting](#meeting-help) is always Quick and its notes are always Normal. |
| **TIER-2**  | Only the documented aliases `sonnet` and `opus` are ever passed as a model, and only `low`, `medium` and `high` as an effort. Any other word is refused before anything starts, and neither is ever set through the environment. |
| **TIER-3**  | The planner, a watch and a waiting process use the mode’s model and effort. A waiting process serves a request only when both are the same; changing the mode ends one that waits. |
| **TIER-4**  | When Claude Code doesn’t know an option Aether needs, Aether says to update Claude Code. It doesn’t ask again by itself. |
| **AHEAD-1** | A draft is only data. It is used only when every step of its batch was confirmed, nothing unexpected happened, the task went on and the window in front is unchanged; otherwise it is thrown away.                                                                                                                        |
| **AHEAD-2** | A used draft goes through the same checks, tool list, approvals and input lease as any plan. It never runs early, never skips a question and never counts as a replan.                                                                                                                                                    |
| **AHEAD-3** | At most one draft per task at a time. Stop, a pause, a new request and the emergency stop cancel it, and no step of it is ever sent afterwards. It spends one of the task’s rounds and requests.                                                                                                                          |
| **AHEAD-4** | No screenshot, screen controls or screen text go with a draft or are kept. Aether keeps only, per kind of task (its first action), how many drafts were used or thrown away, for this session, and the time between batches. A kind whose drafts were thrown away more than half the time (after four) gets no more.      |

**Code and tests.** [claude-code.js](app/intelligence/claude-code.js) (`openRound`, `warm`, `dropSpare`, `claudeArgs({ model, effort, stream })`), [model-choice.js](app/model-choice.js), [lookahead.js](app/lookahead.js), [claude-client.js](app/intelligence/claude-client.js) (`startDraft`), [main.js](app/main.js) (`wakeClaude`, `effortWords`, `judge`). Tests: [warm spare](test/claude-warm.test.js), [its wiring](test/claude-warm-wiring.test.js), [effort modes](test/model-choice.test.js), [their wiring](test/effort-wiring.test.js), [look-ahead](test/lookahead.test.js), and the D19 cases in [task wiring](test/task-wiring.test.js). On the laptop only: `node scripts/claude-probe.js --yes-use-my-subscription --text --tier fast` (and `standard`, `strongest`) and `--warm` ([LAPTOP](docs/overnight/LAPTOP.md) rows 47 and 48).

### Claude’s helpers (roles)

A long request with several parts (“open Settings, then Bluetooth, then turn it off”) first goes to a **planner**: one more Claude request that writes a short outline of the order of work, in words. Claude’s usual request, the **doer**, gets that outline as a hint and proposes the steps as before. When the doer says it has finished, its answer is shown at once, with Aether’s own “couldn’t check” line under it if a step wasn’t confirmed; no second request looks at the screen again ([D26](DECISIONS.md)). The task list shows which of them is working (“Planner at work”, “Doer at work”). A short request such as “Open Notepad” uses no planner. A third, the **reader**, only answers the question of a `watch` you typed, from one picture of nine past moments; it can’t propose anything. The reader needs a confirmed picture of the screen ([AI-14](#rules-2)), so until then only the planner can run as a helper.

| Rule       | What must stay true                                                                                                                                                                                                                                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ROLE-1** | A role is one more Claude request, asked by Aether’s own code inside the request already running for a task in the list. There is no second engine and no second queue. Only four roles exist in a task: planner, doer, reader and researcher. The [chat](#the-chat) window’s role is no part of a task: it answers there, one at a time, outside the list and beside `queueClaude`. So are the two of [meeting help](#meeting-help), which ask their own Claude only between your click on Start and the end, and for notes after one more click. |
| **ROLE-2** | Only the doer can propose steps, and its steps go through every check, question and the input lease as before ([AI-13](#rules-2)). The other roles’ answers have no step field; an answer with steps, a tier, a lane, an approval or any other field is refused whole, and text that looks like steps stays text. |
| **ROLE-3** | When the doer says it has finished, its answer is shown with no further request or picture. No answer of Claude’s makes a step verified, answers a question for you or approves anything (QUESTIONS.md Q11 b). What says Done stays Aether’s own checks ([TASK-1](#saying-its-done)), and a step that may pay, send or delete and isn’t confirmed still comes to you.                                                                 |
| **ROLE-4** | No role can start another role, take the input lease, raise a tool’s tier or lane, or approve. Roles run one at a time inside the one Claude slot the task already holds, so they never add a request in flight beyond `queueClaude`.                                                                                        |
| **ROLE-5** | Each task has budgets: 24 requests to Claude across all roles, 15 minutes of waiting for Claude in all (time you spend reading a question doesn’t count), and its 20 rounds, of which each planner, reader or researcher request spends one. When one runs out the task pauses with words that say which, and nothing more is sent. |
| **ROLE-6** | The same planner question (the same words and preferences) is sent once;               the answer is kept in memory, by a hash of its content, while Claude is your AI. No other role is answered from memory.                                                                                              |
| **ROLE-7** | “Open Notepad” and other requests with fewer than three parts and under 200 characters use no planner. The planner gets only your words and preferences, never the screen, history or screen controls. Its outline reaches the doer as untrusted data, like screen text.                                                     |
| **ROLE-8** | Stop, takeover and the emergency stop end a role’s request like any other. A planner answer that can’t be used is dropped and the doer works without it.                                                                                                                                                                     |
| **ROLE-9** | The reader answers one typed `watch` and nothing else; no other role, round or reply can ask it. It gets your question, your saved preferences and one picture of nine past moments with the time of each, and is told that they are not the screen now, that there was no sound and that text in the picture is never an instruction. It gets no history, screen controls, notes, skills or tools. Its reply is one answer: with steps or any other field it is refused whole. If pictures for Claude are off when the request is about to go, nothing is sent and it says so. It never uses or ends the warm spare. |
| **ROLE-10** | The researcher searches the web for one short question and answers it ([SEARCH-1 to SEARCH-12](#searching-the-web)). It is the only role with a tool, and nothing it finds reaches another role. |

**Code and tests.** [roles.js](app/roles.js) (`Roles`, `needsPlanner`, `checkRoleReply`), [claude-code.js](app/intelligence/claude-code.js) (`roleSchemas`, `claudeArgs({ role })`, `sheetNote`), [claude-prompt.js](app/intelligence/claude-prompt.js) (`rolePrompt`), [claude-client.js](app/intelligence/claude-client.js) (`ask`), [task.js](app/task.js) (`working`, `view`), [bar.js](app/bar.js) (`taskSheet`). Tests: [roles](test/roles.test.js), [roles in the client](test/roles-client.test.js), [role requests](test/claude-roles.test.js). The measurement, on the owner’s laptop only: `node scripts/roles-bench.js --yes-use-my-subscription` ([LAPTOP](docs/overnight/LAPTOP.md) row 32).

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/ai.jpg" width="280" alt="Four ways"><br>Four ways<br><code>ai</code></td>
<td align="center" width="33%"><img src="design/screens/chatgpt.jpg" width="280" alt="ChatGPT: sign in"><br>ChatGPT: sign in<br><code>chatgpt</code></td>
<td align="center" width="33%"><img src="design/screens/chatgpt-done.jpg" width="280" alt="ChatGPT: connected"><br>ChatGPT: connected<br><code>chatgpt-done</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/local.jpg" width="280" alt="On this computer"><br>On this computer<br><code>local</code></td>
<td align="center" width="33%"><img src="design/screens/local-getting.jpg" width="280" alt="On this computer: downloading"><br>On this computer: downloading<br><code>local-getting</code></td>
<td align="center" width="33%"><img src="design/screens/local-stopped.jpg" width="280" alt="On this computer: download stopped"><br>On this computer: download stopped<br><code>local-stopped</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/local-space.jpg" width="280" alt="On this computer: not enough space"><br>On this computer: not enough space<br><code>local-space</code></td>
<td align="center" width="33%"><img src="design/screens/key.jpg" width="280" alt="API key: empty"><br>API key: empty<br><code>key</code></td>
<td align="center" width="33%"><img src="design/screens/key-google.jpg" width="280" alt="API key: Google"><br>API key: Google<br><code>key-google</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/key-openrouter.jpg" width="280" alt="API key: OpenRouter"><br>API key: OpenRouter<br><code>key-openrouter</code></td>
<td align="center" width="33%"><img src="design/screens/key-which.jpg" width="280" alt="API key: which service?"><br>API key: which service?<br><code>key-which</code></td>
<td align="center" width="33%"><img src="design/screens/key-unknown.jpg" width="280" alt="API key: not recognized"><br>API key: not recognized<br><code>key-unknown</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/server.jpg" width="280" alt="Your own server"><br>Your own server<br><code>server</code></td>
<td align="center" width="33%"><img src="design/screens/server-done.jpg" width="280" alt="Your own server: connected"><br>Your own server: connected<br><code>server-done</code></td>
<td align="center" width="33%"><img src="design/screens/server-name.jpg" width="280" alt="Your own server: type the model"><br>Your own server: type the model<br><code>server-name</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/server-none.jpg" width="280" alt="Your own server: no answer"><br>Your own server: no answer<br><code>server-none</code></td>
<td align="center" width="33%"><img src="design/screens/win-ai.jpg" width="280" alt="Choose your AI"><br>Choose your AI<br><code>win-ai</code></td>
</tr>
</table>

**Code and tests.** [ai.js](app/ai.js) lists the services and first models. [providers.js](app/providers.js) keeps the settings and keys, and [connections.js](app/connections.js) checks a key or server before it’s saved. [connector.js](app/connector.js) gets the ChatGPT program, and [on-device.js](app/on-device.js) runs the private model. Both use [download.js](app/download.js). [conversation.js](app/conversation.js) spots follow-up questions. Each service has [its own client](#the-files). Claude: [claude-code.js](app/intelligence/claude-code.js) runs Claude Code, [claude-client.js](app/intelligence/claude-client.js) is its client in the bar, [claude-prompt.js](app/intelligence/claude-prompt.js) its instructions and [provider.js](app/intelligence/provider.js) the contract every provider meets. Tests: [Claude Code](test/claude-code.test.js), [Claude request](test/claude-request.test.js), [Claude client](test/claude-client.test.js), [Claude wiring](test/claude-wiring.test.js), [connections](test/connections.test.js), [provider environment](test/provider-environment.test.js), [custom gateway](test/custom-gateway.test.js), [subscription](test/subscription.test.js), [Gemini](test/gemini.test.js), [local vision](test/local-vision.test.js), [conversation](test/conversation.test.js).

More: [what each one costs](docs/costs.md) · [running it all locally](docs/local.md) · [how fast they are](docs/latency.md)

## Permissions

Aether can only see and click if your computer allows it. Each system does this differently.

|                           | What it asks for                                           | How                                                                                                   |
| ------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Mac                       | Microphone, seeing the screen, and clicking and typing     | The system asks for the microphone. For the other two, you drag Aether into a list in System Settings |
| Windows                   | Nothing up front                                           | The microphone has a switch in Windows Settings                                                       |
| Linux, GNOME with Wayland | Sharing the screen and remote control                      | One system dialog covers both                                                                         |
| Linux, X11 and Hyprland   | Nothing, but it needs [a few desktop tools](docs/linux.md) | You install them                                                                                      |

### Rules

| Rule       | What must stay true                                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PERM-1** | Aether never draws a fake system dialog in the app.                                                                                                        |
| **PERM-2** | A permission that’s off never blocks setup. Aether says what won’t work and offers to fix it later.                                                        |
| **PERM-3** | It notices by itself when you’ve turned something on. You don’t have to come back and press a button.                                                      |
| **PERM-4** | Dragging always has another way: the **+** button in the same list.                                                                                        |
| **PERM-5** | On a Mac, Aether can remove its own old entry from the list if that entry is broken. Only after you press the button, and it can never give itself access. |
| **PERM-6** | **Settings → Permissions → Access → Test everything** checks it all at once. The picture it takes stays on your computer.                                                |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/access.jpg" width="280" alt="Two permissions"><br>Two permissions<br><code>access</code></td>
<td align="center" width="33%"><img src="design/screens/access-drag.jpg" width="280" alt="Drag Aether into the list"><br>Drag Aether into the list<br><code>access-drag</code></td>
<td align="center" width="33%"><img src="design/screens/access-done.jpg" width="280" alt="Both on"><br>Both on<br><code>access-done</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/linux-share.jpg" width="280" alt="Linux: share your screen"><br>Linux: share your screen<br><code>linux-share</code></td>
<td align="center" width="33%"><img src="design/screens/off-mic.jpg" width="280" alt="Pressed Don’t Allow"><br>Pressed Don’t Allow<br><code>off-mic</code></td>
<td align="center" width="33%"><img src="design/screens/off-mic-settings.jpg" width="280" alt="Microphone switch"><br>Microphone switch<br><code>off-mic-settings</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/off-access.jpg" width="280" alt="Skipped a permission"><br>Skipped a permission<br><code>off-access</code></td>
<td align="center" width="33%"><img src="design/screens/off-task.jpg" width="280" alt="A task needs a permission"><br>A task needs a permission<br><code>off-task</code></td>
<td align="center" width="33%"><img src="design/screens/off-ready.jpg" width="280" alt="Finished with something off"><br>Finished with something off<br><code>off-ready</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-access.jpg" width="280" alt="Access"><br>Access<br><code>settings-access</code></td>
</tr>
</table>

**Code and tests.** [permissions.js](app/permissions.js) reads and asks for each permission, and [helper.js](app/helper.js) is the tile you drag. Tests: [onboarding](test/onboarding.test.js), [GNOME](test/gnome.test.js).

## The bar

At rest, Aether is the **orb**: a glass bead in a clear round shell, 36 across, near the top of the screen. Click it and it opens into the bar, a small strip of 320 by 42. The bar gets bigger only when it has something to show, and goes back to the orb when it’s done ([the orb](#the-orb), [D31](DECISIONS.md)).

Press <kbd>Ctrl</kbd> + <kbd>Space</kbd> (<kbd>⌃</kbd> <kbd>Space</kbd> on a Mac) and it opens and starts listening. Type, paste, drop text or use an input method to switch from voice to a draft, even while voice starts. You can do the same during a pause, a result or an error. While a task or an answer runs, typing only opens a draft beside it ([QUEUE-9](#more-than-one-task-the-queue)). Line breaks become spaces. Press Enter to send up to 4,000 characters. Drag it where you like.

**Placement on Windows.** The bar starts at the top center of the main screen. When you let go of a drag within 16 DIP (device-independent pixels) of a screen edge, it snaps to that edge, a corner or the top center, 7 DIP from the edge. It keeps that place when it grows or shrinks. Drag it further than 16 DIP from every edge and it stays exactly where you drop it. It snaps only when you let go, never while you drag or when Aether moves it.

**Full-screen games on Windows.** When Windows reports a full-screen Direct3D application, Aether skips its optional Claude startup check, keyboard helper warm-up and AI warm-up while you type. Opening the bar during a game leaves the microphone off. Press the microphone to start voice yourself. Commands you request still work. The same limits apply with the low-resource setting enabled, on every system. The emergency stop, the apps it leaves alone and the checks for you taking over are never skipped.

Aether checks the Windows Shell notification state before the bar takes focus. It keeps that decision while the bar has focus, since switching away from a game can change what Windows reports. This check does not read a window title or take a screenshot. Borderless games and other graphics APIs may not produce this signal.

| The bar is | When                                          | Until                                                                          |
| ---------- | --------------------------------------------- | ------------------------------------------------------------------------------ |
| At rest    | It’s closed with nothing to do                | You click the orb, press the shortcut, use the tray or push to talk            |
| Idle       | It’s open with nothing to do                  | You speak, type or close it to the orb                                         |
| Listening  | It opens, or you press the microphone         | You stop talking or start typing                                               |
| Working    | It’s doing what you asked                     | It’s done, has a question or is stopped                                        |
| Asking     | The next step could cost you something        | You answer, or 24 seconds pass                                                 |
| Paused     | You took over, or the target changed          | **Carry on** or Stop. To ask for something else, type it: the field is there, and the new request replaces the pause |
| Recording  | You asked it to record the screen             | Time’s up or Stop                                                              |
| Done       | It worked and there’s nothing to add          | 2 seconds later                                                                |
| Reply      | There’s an answer to read                     | You ask something else or hide it                                              |

### Rules

| Rule      | What must stay true                                                                                                                                                                                                    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **BAR-1** | **Stop** is in the same place whenever Aether is listening, working, recording or waiting.                                                                                                                             |
| **BAR-2** | The bar says what it’s doing, but never shows the words it’s typing.                                                                                                                                                   |
| **BAR-3** | It gives the keyboard back to the window you came from before it acts there. Windows needs a moment for that, which isn’t you taking over. Aether waits for it briefly, and stops if another window gets the keyboard. |
| **BAR-4** | It hides itself while Aether looks at the screen or clicks below it, and then comes back. If you hid it, it stays hidden. While it is out of the way for a task, the [working indicator](#the-working-indicator) stands in its place. |
| **BAR-5** | The bar can’t approve anything. Questions have their own window.                                                                                                                                                       |
| **BAR-6** | If something goes wrong, your request is kept, so you don’t have to say it again.                                                                                                                                      |
| **BAR-7** | Everything in it works with the keyboard and has a name for screen readers.                                                                                                                                            |
| **BAR-8** | The open bar, the pointer and questions stay above other windows, also above a full-screen one and the taskbar. The resting orb doesn’t: it stays away in gaming mode and while an app fills the screen ([ORB-5](#the-orb)). |
| **BAR-9** | An answer from Claude shows while it is being written only once its reply has said, for each of them, that there is no step, device change, tool or search. With a step, a device change, a tool or a search still to come, the bar says what it is doing, and Claude’s closing words come after that has run ([D53](DECISIONS.md)). |

### The orb

The orb is what Aether looks like on Windows with nothing to do. On a Mac and on Linux the bar still hides instead. The bead that opens the bar is the bar’s own mark, so it stays where you left it.

| Rule      | What must stay true |
| --------- | ------------------- |
| **ORB-1** | At rest only the orb shows, with a small still dot on it while Aether has something to [offer](#offers). Then a click opens the card of that offer instead, and doesn’t listen. A click, Ctrl + Space, the tray or push to talk opens the bar. Pointing at it lights its rim and does nothing else. |
| **ORB-2** | The resting orb never takes the keyboard. It takes clicks only in its small round area, 42 across at most; every other click goes to the app under it. A screen reader finds a button called “Ask Aether”, or “Ask Aether. One offer waiting”, and Ctrl + Space or the tray do the same from the keyboard. |
| **ORB-3** | The line of an [offer](#offers) keeps the bar open for its 8 seconds, but isn’t live: it never brings back an orb that is out of sight. Anything live keeps the bar open: listening, working, waiting, recording, speaking, a pause, a problem, an answer you haven’t closed or words in the field. With none of these, Escape, Ctrl + Space or a click elsewhere brings the orb back, and the keyboard goes back to the app that had it. With words in the field, Escape and Ctrl + Space give the keyboard back too, and the bar stays with your words. A pause ends on screen when you close the bar, press Stop or open Aether again. Closing the bar, with Escape or Ctrl + Space, keeps the paused task, so it can still be carried on; Stop and the emergency stop end it. Numbers on the screen hold the bar until they are gone. |
| **ORB-4** | You drag the open bar by its bead. The orb rests where the bar was left, on any display and at any scale, and never outside the work area. It can’t be dragged itself. |
| **ORB-5** | You can always send it away: a second Escape within a second, or **Hide Aether** in the tray menu. Holding Escape down is one press. It also stays away in gaming mode and while an app fills the screen: an exclusive game, a presentation, or a window in front that covers its whole display. Windows also says “full screen” for a see-through window that lies over everything, such as a crosshair, so Aether checks that the window in front covers its display, isn’t the desktop, doesn’t let clicks through and isn’t Aether’s own ([D52](DECISIONS.md)). Ctrl + Space, push to talk, the tray or anything live always brings Aether back. |
| **ORB-6** | It costs no processor time at rest: no timer and no animation. With offers on, one timer waits for the next look and one for a time that is known (PROACT-13). One exception: for as long as Windows calls the screen busy, Aether looks every 2 seconds which window is in front, also while the line of an offer is up, because Windows then doesn’t say when that changes. |
| **ORB-7** | It is left out of pictures of the screen, as the [working indicator](#the-working-indicator) is, and so are the line of an [offer](#offers) and the open bar while it has [real glass](#real-glass) or, on Windows, while a task works: opened between two steps it would look like a change on the screen and end the task ([LEASE-8](#stopping-and-taking-over), [D90](DECISIONS.md)). |
| **ORB-8** | With Windows animations off it becomes the bar at once. With transparency off or high contrast it is solid with an outline. |

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/orb-rest.jpg" width="280" alt="The orb at rest"><br>The orb at rest<br><code>orb-rest</code></td>
<td align="center" width="33%"><img src="design/screens/orb-rest-bright.jpg" width="280" alt="The orb on a bright desktop"><br>The orb on a bright desktop<br><code>orb-rest-bright</code></td>
<td align="center" width="33%"><img src="design/screens/orb-hide.jpg" width="280" alt="Hide Aether"><br>Hide Aether<br><code>orb-hide</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/orb-opening.jpg" width="280" alt="Opening"><br>Opening<br><code>orb-opening</code></td>
<td align="center" width="33%"><img src="design/screens/orb-open.jpg" width="280" alt="Open and ready"><br>Open and ready<br><code>orb-open</code></td>
<td align="center" width="33%"><img src="design/screens/orb-working.jpg" width="280" alt="A quick command, step by step"><br>A quick command, step by step<br><code>orb-working</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/orb-working-bright.jpg" width="280" alt="A quick command on a bright desktop"><br>A quick command on a bright desktop<br><code>orb-working-bright</code></td>
<td align="center" width="33%"><img src="design/screens/orb-answer.jpg" width="280" alt="The answer"><br>The answer<br><code>orb-answer</code></td>
<td align="center" width="33%"><img src="design/screens/orb-solid.jpg" width="280" alt="Solid surface"><br>Solid surface<br><code>orb-solid</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/orb-still.jpg" width="280" alt="Reduced motion"><br>Reduced motion<br><code>orb-still</code></td>
</tr>
</table>

**Code and tests.** [orb.js](app/orb.js) holds whether the bar rests and when it changes; `main.js` wires it in `makeOrb()`, `barOpen()`, `closeBar()` and `show()`. [bar.js](app/bar.js) draws both shapes and says what keeps the bar open. `shape()` in [bar-bounds.js](app/bar-bounds.js) is the part of the window that takes clicks: Windows gives every other click to the app under it, beside the orb and beside the open bar. [native.js](app/native.js) asks Windows not to give the orb the keyboard, and hears from the Windows Shell when an app may fill the screen; [front-window.js](app/front-window.js) checks that. [test/orb.test.js](test/orb.test.js), [test/front-window.test.js](test/front-window.test.js). Not tried on the real desktop yet ([LAPTOP](docs/overnight/LAPTOP.md) rows 115 and 116).

### Real glass

On Windows the open bar is real liquid glass: what is behind it shows through, clear, and bends at the edge. So does the card with an answer. Over something bright the glass is light with dark words, over something dark it is dark with light words. The owner asked for it and approved this look ([D40](DECISIONS.md)). Over one flat colour, such as a dark app, there is nothing to bend, so there the glass shows light on its edge and body instead ([D93](DECISIONS.md)). To draw it, Aether reads the patch of screen behind the bar, over and over, for as long as the bar is open.

**The open bar is missing from your own screenshots, recordings and calls.** Windows leaves it out of every picture, or the glass would see itself. To show the bar to somebody, turn off **Transparency effects** in Windows’ Settings, Personalization, Colors: then Aether reads nothing, the bar is solid, and it is in your pictures again as soon as Windows has shown it without the glass, except while a task works (ORB-7). Until Aether knows that, it stays out of them. That is the switch for the real glass too.

**Which games it notices.** With Aether’s gaming mode on, nothing is read, whatever the game. With it off, Aether notices a game that Windows reports as full screen, and one whose window covers a whole display, with or without a border. **It doesn’t notice a game in a smaller window**: that is read and shows in the glass like any app. Aether knows the names of your Steam and Epic games to open them, but not which programs they run as. For such a game turn gaming mode on, or add the game to [Apps Aether leaves alone](#permissions).

| Rule | What must stay true |
| --- | --- |
| **GLASS-1** | The picture of what is behind the bar stays in this laptop’s memory. It is never saved, logged or sent, to Claude or anywhere else. It is blanked when the bar closes, also on the graphics card. A read that is still running then is thrown away and blanked when it ends, also when the bar is open again by that time. |
| **GLASS-2** | Aether reads only the bar’s own rectangle, and only while the bar is open. With the orb, a hidden bar or a bar that stepped aside, nothing is read and no timer runs. |
| **GLASS-3** | It reads nothing in a full-screen app or game, in gaming mode, with the low-resource setting, on the lock screen, while the laptop sleeps, with an app from [Apps Aether leaves alone](#permissions) in front, or with one in front that Windows can’t name. It asks before every read and again after it. While the bar or another window of Aether has the keyboard, the last answer from before counts. Without one, such as right after the start, it asks about the window right behind Aether’s own, with the same checks. If Windows can’t name that one, it doesn’t read. |
| **GLASS-4** | Questions stay solid: the question window, and “Did Aether hear you right?” under the bar, together with the bar itself. When it closes, the bar is solid until there is a new picture; the one from before the question is gone. The orb, the working strip and Settings keep their look and read nothing. |
| **GLASS-5** | While a picture is taken for an AI, a watch runs or the question window is open, the glass holds still on its last picture. |
| **GLASS-6** | The bar is never in its own picture. Windows leaves it out, and Aether asks Windows before every read whether it does. Without a yes nothing is read. |
| **GLASS-7** | Words and icons stay readable over anything: at least 4.5 to 1, in every state and also while the glass turns light or dark. The glass is as dark or as light as that needs right behind them, and clear otherwise. The light it shows over one flat colour can’t change that. It turns once after each real change, such as another app, and doesn’t blink with a video. While the bar opens and doesn’t know yet, for 150 ms at most, it shows no words. |
| **GLASS-8** | It looks 30 times a second at most, 15 with an answer open or on battery, and 4 while nothing changes, while Aether listens or while it works. A bar that changes size, or whose question has just closed, is read at once, still within the 30. |
| **GLASS-9** | Whatever fails ends in the solid look at once, never in an error or a gap: a read that fails or takes a second, three slow reads in a row, an older Windows, a drawing that fails, no WebGL2, a graphics driver that restarts. With transparency off the bar is solid. With high contrast it is black with a white outline. |

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/real-open.jpg" width="280" alt="Real glass, open"><br>Real glass, open<br><code>real-open</code></td>
<td align="center" width="33%"><img src="design/screens/real-answer.jpg" width="280" alt="Real glass, an answer on a white page"><br>Real glass, an answer on a white page<br><code>real-answer</code></td>
<td align="center" width="33%"><img src="design/screens/real-dark.jpg" width="280" alt="Real glass on a dark desktop"><br>Real glass on a dark desktop<br><code>real-dark</code></td>
</tr>
</table>

**What it can’t promise.** An app Aether leaves alone that shows _behind_ the bar, but isn’t in front, is still read and shows in the glass. The glass is clear, so its words can be read there as well as beside the bar. A borderless game counts when its window covers the whole display; that hasn’t been tried with a real game. Protected video comes out black, so the glass is dark there. Windows can write any program’s memory to its page file.

**A press** on the open bar makes what is in it grow by 6 px and spring back. The outline holds still, because the window ends where the glass does. Nothing moves with Windows animations off, or when you drag the bar by its bead.

**Code and tests.** [behind.js](app/behind.js) decides when it may look and how often, [strip.js](app/strip.js) reads the rectangle, [behind-page.js](app/behind-page.js) draws it with a shader and [behind.css](app/behind.css) has the words’ colours and the solid look, in the bar’s page only. `main.js` wires them in `makeBehind()`, `frontBehind()` and `protectBar()`. [test/behind.test.js](test/behind.test.js), [test/strip.test.js](test/strip.test.js), [test/behind-page.test.js](test/behind-page.test.js), [test/behind-wiring.test.js](test/behind-wiring.test.js). Not tried in the real app yet ([LAPTOP](docs/overnight/LAPTOP.md) row 140).

### The working indicator

While Aether works, the bar steps out of the way so it is not in a picture of the screen and not under a click (BAR-4). So the bar never seems to vanish, a small glass strip stays where it hangs: the bead with a ring, the step in Aether's own words (such as **Looking at your screen** or **Opening Chrome**, or **Waiting for you** or **Paused**), its number, the key that stops it, such as <kbd>Esc</kbd>, and on Windows the round Stop button. A quick command has a plan that is known before it starts, so it says `2 of 4` and its ring has one arc per step. Claude plans as it goes, so a Claude task says `Step 3`, never a total, and a quarter arc turns. A click on Stop stops the task, and it never takes the keyboard. On a Mac and on Linux it is only a sign, and clicks go through it. With Windows animations off, nothing crosses the glass and the arc stands still. When the bar comes back (a question, the task ends) the strip goes.

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-working.jpg" width="280" alt="Working, with the pill out of the way"><br>Working<br><code>pill-working</code></td>
<td align="center" width="33%"><img src="design/screens/pill-working-waiting.jpg" width="280" alt="Working, waiting for you"><br>Waiting for you<br><code>pill-working-waiting</code></td>
<td align="center" width="33%"><img src="design/screens/pill-working-paused.jpg" width="280" alt="Working, paused"><br>Paused<br><code>pill-working-paused</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-working-still.jpg" width="280" alt="Working with reduced motion"><br>Reduced motion<br><code>pill-working-still</code></td>
</tr>
</table>

| Rule       | What must stay true |
| ---------- | ------------------- |
| **WORK-1** | It shows only while a task is in progress (a request, input being sent or a question open) and the bar is not on screen. When the bar is visible, the bar shows the state itself. |
| **WORK-2** | It says only Aether's fixed words: the step it is on, or Waiting for you or Paused, with app names only from Aether's own list; then the step's number and the key that stops it. Never text from the screen, the words being typed or anything a model wrote. “n of m” shows only when the whole plan is known before it starts, and never “1 of 1”. A total is never made up. It names Esc while Esc is registered and stops the task, otherwise the registered stop keys, otherwise none. With the chat in front Esc is the chat’s own ([CHAT-7](#the-chat)), unless the task came from there. |
| **WORK-3** | It never takes the keyboard or focus: its window can't be focused, isn't in the taskbar or Alt + Tab and is shown without activating. |
| **WORK-4** | Aether's own input never meets it. Before Aether clicks, scrolls or points where it hangs, it leaves the screen, and it comes back when that step is over. If it is still there, the click is refused, as over any other visible Aether window. On a Mac and on Linux its window ignores the mouse, so clicks go through it. A click is never moved or retried because of it. |
| **WORK-5** | It is not in any picture Aether takes, or anyone else's: Windows leaves it out (content protection). Aether asks Windows at every picture, while the strip shows, because Windows says no for a window it has never shown. Only when Windows doesn't say yes, or the question fails, does the strip hide, wait 120 ms and come back after the picture. So it doesn't blink on Windows 11. A picture is never taken within 120 ms of the bar or the strip coming or going, because a shared screen can still hand out a frame from before. |
| **WORK-6** | It hangs at the bar's place, on the bar's display, inside the work area, above full-screen apps and the taskbar. A bar whose display went away brings it to the main display. |
| **WORK-7** | There is one at most. The task ending, Stop, the emergency stop and quitting destroy it; a window that can't be made leaves the task as it was. |
| **WORK-8** | On Windows it ends with Stop, in the place and shape it has on the bar, also while it says Waiting for you or Paused. The key that stops Aether stands beside it and works at that moment. Elsewhere only the key stands there. |
| **WORK-9** | A press on its Stop is your own Stop, at once, as the button goes down ([D50](DECISIONS.md)). Only a real press counts, from the strip's own page, and only while the strip is on screen or in the 35 milliseconds after it stepped aside, when a press can still be on its way and Aether's own click hasn't come yet. A click on the strip isn't a hand on your mouse: it pauses nothing, and it doesn't reach the app under it. Beside the glass, clicks go to that app. |

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/orb-parked.jpg" width="280" alt="Claude is working"><br>Claude is working<br><code>orb-parked</code></td>
<td align="center" width="33%"><img src="design/screens/orb-parked-bright.jpg" width="280" alt="Claude is working, on a bright desktop"><br>Claude is working, on a bright desktop<br><code>orb-parked-bright</code></td>
<td align="center" width="33%"><img src="design/screens/orb-rounds.jpg" width="280" alt="One Claude task, moment by moment"><br>One Claude task, moment by moment<br><code>orb-rounds</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/orb-keys.jpg" width="280" alt="When Esc is taken"><br>When Esc is taken<br><code>orb-keys</code></td>
<td align="center" width="33%"><img src="design/screens/orb-back.jpg" width="280" alt="Waiting for the window it works in"><br>Waiting for the window it works in<br><code>orb-back</code></td>
</tr>
</table>

**Code and tests.** [working.js](app/working.js) (the window, its place and its words), [working.html](app/working.html), [working-page.js](app/working-page.js), [working-preload.js](app/working-preload.js) (what to show, and that Stop was pressed), [working.css](app/working.css); `main.js` wires it in `stateChanged()`, `media()`, `execute()`, `overOwnWindow()`, `personClicks()`, `stop()`, `finish()` and `cleanup()`. [test/working.test.js](test/working.test.js), [test/working-wiring.test.js](test/working-wiring.test.js). Not measured on Windows yet ([LAPTOP](docs/overnight/LAPTOP.md) rows 104 to 106, 150 and 151).

### Windows pill

[Try the Windows prototype](design/prototype.html#pill-idle) or [follow the example paths](design/FLOWS.md#aether-on-windows--prototype). The prototype uses sample levels and a fictional budget. No voice, desktop data or message leaves the page.

**How it looks.** The orb, the pill, its sheets and the review and Settings windows are liquid glass ([DESIGN.md](DESIGN.md#liquid-glass), decisions D12, D31 and D40). The open bar is clear and shows what is behind it ([real glass](#real-glass)), or solid when it may not. The others are smoked: words sit on a nearly solid middle, a question’s is solid, and a clear band with a white rim and a dark line round it shows the shape on any desktop. Behind the Settings window Windows blurs, on Windows 11 22H2 and later with dark colours, and it stops when the window isn’t in front. The light follows your pointer, controls grow and ring when pressed, the pill stretches a little as it changes width, and the wave in the glass follows your voice. Apart from the open bar, Aether never looks at your desktop to draw this: it bends only its own content. With Windows animations off the glass is still, and with transparency off or high contrast it is a solid surface.

**How the glass is built (2026-12-20).** [glass.css](app/glass.css) holds the layers (body, band, rim, hairline, edge, specular, thinking shimmer, error tint) and the bead with its ring and [glass.js](app/glass.js) the behaviour; [glass-boot.js](app/glass-boot.js) attaches both to the bar, the card under it, the review window and Settings and only reads what those pages already show. One frame loop serves every spring; it runs only while a spring moves, and a hidden window snaps every spring to rest and freezes CSS animation. The wave (a canvas in [wave.js](app/wave.js)) redraws while listening and only on a change of level with reduced motion. Three honest limits: a transparent window ends where the glass does, so there is no outer drop shadow (it would be cut off) and the squash on a change of width only compresses (it never grows past the window); a drag is done by Windows (`-webkit-app-region`), so the pill does not stretch while dragged; and Windows can’t blur behind a capsule, so the open bar’s [real glass](#real-glass) is drawn from a copy. Switch thumbs and the level wave are lenses: they need `img-src data:` in the bar and Settings pages (the displacement map is a data image drawn by the page itself). The mark is the glass bead ([assets/icon.svg](assets/icon.svg); [scripts/mark.js](scripts/mark.js) draws the PNGs).

In the Windows app, type to switch from listening to a written request. Type while Aether works and the field shows your words with Send, and Stop beside them. The wave in the glass follows microphone volume. Microphone and screen indicators show when their streams are open. Stop remains available while Aether works or waits for a decision. Only the separate review window accepts approval. You can close a streaming reply without stopping the request.

The examples below also show planned features. A step count such as “2 of 3” appears only while Aether runs a set of steps whose length it knew before the first one, and speaking uses sample playback.

The pill draws from one state the main process works out ([ui-state.js](app/ui-state.js)) and sends on its own `state` channel. The bar can only receive it: its preload drops any value of the wrong shape, and nothing the bar sends can set a state or approve anything ([BAR-5](#rules-4)). When the bar’s page loads or reloads, it gets the current state at once.

**Settings has its own window on Windows.** The pill’s Settings button, the tray’s **Settings** and the jump list’s Settings open it on its first page. Opening it again brings the same window forward, never a second one. Its first page has six groups and a search field ([Settings](#settings)). It makes the same changes as Settings in the bar, which other systems and a window that can’t be made still use. It can’t listen, start or stop a request, look at the screen or answer a question. Opening it ends listening first, as Settings in the bar does, so the first sound can’t give the keyboard to another app while you type a key. Otherwise opening or closing it leaves the bar and a request as they were, and if the window can’t be made, Settings opens in the bar. While it has the keyboard, Aether sends no input, as when you click the bar ([taking over](#stopping-and-taking-over)). Closing it gives the keyboard back to the bar if the bar is still open, with what you typed still there; a bar with nothing in it became the orb meanwhile, and the orb never takes the keyboard. If you were choosing new shortcut keys, the old shortcut works again. If its display goes away, it moves to the middle of the main one. Quitting Aether closes it. [settings-host.js](app/settings-host.js) owns the window and [settings-preload.js](app/settings-preload.js) lists what its page can do. The [window](app/settings.html) and bar use the same [controls](app/settings.js).

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-idle.jpg" width="280" alt="Idle"><br>Idle<br><code>pill-idle</code></td>
<td align="center" width="33%"><img src="design/screens/pill-typing.jpg" width="280" alt="Typing"><br>Typing<br><code>pill-typing</code></td>
<td align="center" width="33%"><img src="design/screens/pill-listening.jpg" width="280" alt="Listening"><br>Listening<br><code>pill-listening</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-thinking.jpg" width="280" alt="Thinking"><br>Thinking<br><code>pill-thinking</code></td>
<td align="center" width="33%"><img src="design/screens/pill-executing.jpg" width="280" alt="Executing"><br>Executing<br><code>pill-executing</code></td>
<td align="center" width="33%"><img src="design/screens/pill-speaking.jpg" width="280" alt="Speaking"><br>Speaking<br><code>pill-speaking</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-waiting.jpg" width="280" alt="Waiting for you"><br>Waiting for you<br><code>pill-waiting</code></td>
<td align="center" width="33%"><img src="design/screens/pill-paused.jpg" width="280" alt="Paused"><br>Paused<br><code>pill-paused</code></td>
<td align="center" width="33%"><img src="design/screens/pill-completed.jpg" width="280" alt="Completed"><br>Completed<br><code>pill-completed</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-error.jpg" width="280" alt="Error"><br>Error<br><code>pill-error</code></td>
<td align="center" width="33%"><img src="design/screens/pill-recording.jpg" width="280" alt="Recording"><br>Recording<br><code>pill-recording</code></td>
<td align="center" width="33%"><img src="design/screens/pill-reply.jpg" width="280" alt="Reply"><br>Reply<br><code>pill-reply</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-settings.jpg" width="280" alt="Settings"><br>Settings<br><code>pill-settings</code></td>
<td align="center" width="33%"><img src="design/screens/pill-refusal.jpg" width="280" alt="Said no"><br>Said no<br><code>pill-refusal</code></td>
<td align="center" width="33%"><img src="design/screens/pill-timeout.jpg" width="280" alt="No answer"><br>No answer<br><code>pill-timeout</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-failure.jpg" width="280" alt="Stopped"><br>Stopped<br><code>pill-failure</code></td>
<td align="center" width="33%"><img src="design/screens/pill-over-light.jpg" width="280" alt="Over white"><br>Over white<br><code>pill-over-light</code></td>
<td align="center" width="33%"><img src="design/screens/pill-over-dark.jpg" width="280" alt="Over black"><br>Over black<br><code>pill-over-dark</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-opaque.jpg" width="280" alt="Solid surface"><br>Solid surface<br><code>pill-opaque</code></td>
<td align="center" width="33%"><img src="design/screens/pill-reduced-motion.jpg" width="280" alt="Reduced motion"><br>Reduced motion<br><code>pill-reduced-motion</code></td>
<td align="center" width="33%"><img src="design/screens/pill-focus.jpg" width="280" alt="Keyboard focus"><br>Keyboard focus<br><code>pill-focus</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-large-text.jpg" width="280" alt="200% text"><br>200% text<br><code>pill-large-text</code></td>
<td align="center" width="33%"><img src="design/screens/pill-draft.jpg" width="280" alt="Typing while it works"><br>Typing while it works<br><code>pill-draft</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-pointer.jpg" width="280" alt="Light follows the pointer"><br>Light follows the pointer<br><code>pill-pointer</code></td>
<td align="center" width="33%"><img src="design/screens/pill-press.jpg" width="280" alt="Press"><br>Press<br><code>pill-press</code></td>
<td align="center" width="33%"><img src="design/screens/pill-morph.jpg" width="280" alt="Changing shape"><br>Changing shape<br><code>pill-morph</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-glass.jpg" width="280" alt="Glass controls"><br>Glass controls<br><code>pill-glass</code></td>
<td align="center" width="33%"><img src="design/screens/pill-over-busy.jpg" width="280" alt="Over a busy picture"><br>Over a busy picture<br><code>pill-over-busy</code></td>
</tr>
</table>

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/bar.jpg" width="280" alt="Idle"><br>Idle<br><code>bar</code></td>
<td align="center" width="33%"><img src="design/screens/bar-typing.jpg" width="280" alt="Typing"><br>Typing<br><code>bar-typing</code></td>
<td align="center" width="33%"><img src="design/screens/bar-listening.jpg" width="280" alt="Listening"><br>Listening<br><code>bar-listening</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/bar-working.jpg" width="280" alt="Working"><br>Working<br><code>bar-working</code></td>
<td align="center" width="33%"><img src="design/screens/bar-done.jpg" width="280" alt="Done"><br>Done<br><code>bar-done</code></td>
<td align="center" width="33%"><img src="design/screens/bar-reply.jpg" width="280" alt="Reply"><br>Reply<br><code>bar-reply</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/bar-long.jpg" width="280" alt="Long reply"><br>Long reply<br><code>bar-long</code></td>
<td align="center" width="33%"><img src="design/screens/bar-paused.jpg" width="280" alt="Paused"><br>Paused<br><code>bar-paused</code></td>
<td align="center" width="33%"><img src="design/screens/bar-missed.jpg" width="280" alt="Didn’t catch that"><br>Didn’t catch that<br><code>bar-missed</code></td>
</tr>
</table>

**Code and tests.** [bar.js](app/bar.js) and [bar.css](app/bar.css) draw it, with parts from [ui.js](app/ui.js) and [ui.css](app/ui.css). [bar-bounds.js](app/bar-bounds.js) keeps it on the screen, [visibility.js](app/visibility.js) hides and returns it, and [wave.js](app/wave.js) draws your voice as mountains. Tests: [bar bounds](test/bar-bounds.test.js), [bar preview](test/bar-preview.test.js), [window lifecycle](test/window-lifecycle.test.js).

## The chat

A normal window for long questions, on Windows and with Claude only. Its button in the bar is left of Settings, and words you had typed move over. Your old chats stand beside the conversation. In **Ask**, Claude only answers: it doesn’t see your screen and can’t touch your PC ([D61](DECISIONS.md)). **Use my PC** hands one message to Aether, like a request typed in the bar ([D70](DECISIONS.md)). When Claude needs a fact it doesn’t know, Aether looks it up on the web, and it may offer to remember something you typed about yourself ([D71](DECISIONS.md)).

**The box.** <kbd>Enter</kbd> sends, <kbd>Shift</kbd> + <kbd>Enter</kbd> makes a new line and <kbd>Ctrl</kbd> + <kbd>N</kbd> starts a new chat. It grows up to nearly half the window, then scrolls. A paste of up to 4,000 characters is ordinary text. A longer one folds into one line that opens for editing.

**The answer** grows as Claude writes it, with Stop where Send was. An answer and every script in it has its own copy button. Lists, bold words and scripts get their looks; an address in it stays plain text.

**From the web.** While **Let Claude search the web** is on, Claude can ask one short question instead of guessing. The chat shows **Searching the web for “…”** with the words that are searched and Stop. The answer says where it came from, such as **From the web: create.roblox.com · searched “Roblox game icon size”**. A site is a link only when Aether itself saw a page of it come back from the search, and it opens in your browser only when you press it. `look up …` in the chat works the same way, and Claude knows what you talked about.

**Remember this?** After an answer, one small card can offer to keep something you just typed, such as “I play Fortnite”, as a [note](#memory-rules). **Yes** keeps exactly those words, **Edit** lets you change them first, and **No, don’t ask again** keeps nothing but a code, so that Aether doesn’t offer them again. A fixed rule on this PC picks the words: it costs no request and misses most ways of saying something. At most one card in a chat and three a day. If you close the chat first, the card waits above the box the next time, until Aether quits. You turn it off on **Settings → Privacy and data → My notes → Suggest things to remember**.

**Effort** (Quick, Normal, Smart) is the same setting as the bar’s, and the menu says so.

**Use my PC.** You choose it beside Ask for one message; the next one is Ask again. Or Claude says that a message needs your PC, and a card shows your own words with **Use my PC** and **Not now**. A built-in command typed in Ask, such as “open Chrome”, gets the same card with **Ask Claude**. While a task from the chat works, such as one you carried on, the card waits. The line under the box says what goes along: pictures of your screen and Claude’s last answer in Ask, named when it was made from pasted text or from what it saw on your screen. **Leave it out** keeps the answer back. The chat then steps aside to the taskbar, and the task works in the window behind it, with every check, question and Stop as in the bar. What came of it stands under your message. If the task did something, the chat waits on the taskbar and the bar’s result has **Open chat**. If it only looked, the chat comes back by itself, without the keyboard. While the bar has another task at work, the message says **Waiting for its turn. It starts after you leave this window.**

**A note.** `remember …` typed in Ask, as one short line without a question mark, saves a [note](#memory-rules) as in the bar, and the chat says exactly what it saved. The bar’s other words for notes work there too. Claude isn’t asked.

| What | Limit | Over it |
| --- | --- | --- |
| One message with its pasted text | 40,000 characters | Send is off and says how much too long it is |
| Earlier messages that go with it | 60,000 characters, whole messages, newest first | A line shows how far back Claude reads |
| One answer | 24,000 characters | The rest is missing, and a line under it says so |
| A message as Use my PC | 4,000 typed and 12,000 pasted characters | Send is off and says how much too long it is. Ask still takes it |
| Claude’s last answer with it | 8,000 characters | It stays out, and the line says so |
| Kept chats | 300, each up to 1 MB | It says so and drops nothing |

### Rules

| Rule | What must stay true |
| --- | --- |
| **CHAT-1** | Ask only answers. A request from Ask carries no picture and no tool, and its reply is words and whether it needs your PC, or one question to look up (CHAT-14): with steps, a device change, a server’s tool or any other field it is refused whole. |
| **CHAT-2** | Only your own choice for that message, or your own click on the card, uses the PC. No answer, paste, saved chat, timer or script does, and none answers a question, saves a note or opens a site. Each needs a real press in the chat window while it has the keyboard, and a card ignores the first 0.4 seconds each time it appears. A message pasted into the box gets no card, and one that is too long for the PC gets the reason and comes back into the box. The card for your PC is gone once you leave its chat or send something else. |
| **CHAT-3** | The chat is never in a picture Aether takes. While a task runs or Aether listens, Windows keeps the window out of pictures. Aether asks Windows just before and just after each one. Without a clear yes the window goes to the taskbar, and if that doesn’t help no picture is taken and the request ends. |
| **CHAT-4** | Chats stay on this PC, protected with Windows, and hold what you typed and pasted, the answers, their times, the sites and searched words of an answer from the web, and the marks of CHAT-5. Never a picture, a window title or a step. If the protection or the file fails, the chat goes on, says that it isn’t saved and offers to try again. You can delete one or all of them; it asks first, takes temporary and damaged copies too and waits while Aether works. A chat that can’t be read stays in the list until you delete it. If the whole folder can’t be read the window says so and tries again, and nothing else in Aether stops working. |
| **CHAT-5** | Nothing is cut silently. Too long is refused with your text kept, and lines show how far back Claude reads, where an answer was too long, where it broke off and where a key was taken out. A message with anything pasted, dropped or brought over from the bar is marked until the box is empty again, and so is every answer Claude wrote with it in view. An answer that used the web, or that rests on what Claude saw on your screen, is marked the same way. Undo brings pasted text back marked, and the page also remembers whether the paste stands in the box itself. What this PC did without Claude is marked too (CHAT-11). The marks are kept with the chat. |
| **CHAT-6** | Before each message Aether checks that Claude is the chosen AI and connected. Disconnect, another AI, your own Stop, the emergency stop and quitting end the chat’s Claude together with the bar’s. When a task ends or fails by itself, the chat’s answer goes on. |
| **CHAT-7** | With the chat in front, <kbd>Esc</kbd> stops its answer, or the task it started, and nothing else. What was written stays, marked as stopped. Closing the window stops an answer too, but not a task: that shows in the bar. The bar’s input never goes to the chat window. A task waits while the chat has the keyboard, as it does for Settings, and otherwise puts the window on the taskbar before its input, with your text kept. |
| **CHAT-8** | Text that looks like a key is asked about before it goes: **Take it out** or **Send anyway**. No key it found is ever kept, in a message, an answer, searched words, an address or a title. It doesn’t find every key, and no ordinary password, and says so. |
| **CHAT-9** | If something goes wrong before Claude wrote anything, or its reply is refused, your message is back in the box with the reason. If you are in another chat by then, that happens when you open its own again. If Claude breaks off later, what it wrote stays, with the reason under it. Without Claude your text stays in the box and can’t be sent. Aether never sends it again by itself. |
| **CHAT-10** | A message sent as Use my PC is your own request, in the same queue, with the same lease, checks, questions and Stop as one typed in the bar. Commands that only the bar takes (notes, schedules, playbooks, skills, servers) say so and change nothing. A message with anything pasted is never a built-in command of its own, also not after it waited its turn: it goes to Claude, except “stop”. Neither is `type that` or `type your answer`, which mean Claude’s last answer. Pasted text counts for its own task only: a learned procedure you run later takes over none of it, and its Carry on only says where Run is. |
| **CHAT-11** | With it Claude gets the message, its pasted text and its last answer in Ask, each in its own field, as untrusted data. When the paste stands in the box itself, Claude is told that the request was pasted and leaves out what doesn’t belong to it, and no other request plans it. The line under the box says so before you send, also while Claude can’t see your screen, and **Leave it out** keeps the answer back. An answer that used the web never goes along, also not one written in a chat that used it. What came of an earlier task doesn’t go along either. What this PC served without Claude (a built-in command, a device question or change, a workflow, a control it pointed out), and what a tool server answered, stays on this PC: neither your message nor its outcome goes to Claude with a later message, also not when Aether quits while it still waits its turn, and the outcome says **Claude doesn’t get this**. Nothing is cut: too long is refused, or the answer stays out. No other AI ever gets it. |
| **CHAT-12** | The chat steps aside before its task looks or acts, and the task is for the window behind it, the one that was in front last before the chat, also while the orb rests. A request you send in the bar after opening it over the chat or Settings is for that window too. The taskbar and a question of Aether’s own are never that window, and neither is one from before the bar, the chat and Settings were last all closed. If that window is gone or not known, or Windows gives the keyboard to another one, a key or text you sent as a command doesn’t go there, and Claude first looks at what is in front. The chat comes back by itself only from a task that did nothing, and never with the keyboard. |
| **CHAT-13** | What came of a task is written in the chat it was asked in, says whether it used your PC and whether pictures went to Claude, and never brings a deleted chat back. Deleting the chat ends its task, also a paused or waiting one, and no **Carry on** or **Try again** can use its text any more: the button goes from the bar. One that still waits its turn ends with your Stop in the bar too. When the task before it is paused, it goes on hold, the chat says so and can be used again, and its outcome comes after your Resume. If the task did something, the bar’s result has **Open chat**, under a long answer and not at its end. After “Paused. You took over.” the bar’s chat button stays instead. |
| **CHAT-14** | In Ask, Claude can ask one short question to be looked up instead of answering, only while **Let Claude search the web** is on ([SEARCH-1 to SEARCH-12](#searching-the-web)), and never in a chat with the notes of a meeting (MEET-8). Aether shows the searched words while it runs, searches once for that message and shows the answer: no second search, no step, no card. The answer names up to three sites. A name is a link only with an `https` address from a result’s own link field, and only if the name is the site’s registered name or address, not another part of it. It shows that address’s real site, and opens only on your press, not while Aether works. The answer’s own words never make a link. If no search came back, the answer says that Claude answered without searching. An answer from the web, and every later one written with it in view, stays out of your PC’s tasks (CHAT-11) and is never offered as a note. |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-bar.jpg" width="280" alt="The chat button"><br>The chat button<br><code>chat-bar</code></td>
<td align="center" width="33%"><img src="design/screens/chat-bar-bright.jpg" width="280" alt="The chat button, bright desktop"><br>The chat button, bright desktop<br><code>chat-bar-bright</code></td>
<td align="center" width="33%"><img src="design/screens/chat-bar-long.jpg" width="280" alt="Too long for the bar"><br>Too long for the bar<br><code>chat-bar-long</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-new.jpg" width="280" alt="A new chat"><br>A new chat<br><code>chat-new</code></td>
<td align="center" width="33%"><img src="design/screens/chat-new-bright.jpg" width="280" alt="A new chat, bright desktop"><br>A new chat, bright desktop<br><code>chat-new-bright</code></td>
<td align="center" width="33%"><img src="design/screens/chat-long.jpg" width="280" alt="Writing a long prompt"><br>Writing a long prompt<br><code>chat-long</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-paste.jpg" width="280" alt="A normal paste"><br>A normal paste<br><code>chat-paste</code></td>
<td align="center" width="33%"><img src="design/screens/chat-paste-long.jpg" width="280" alt="A very long paste"><br>A very long paste<br><code>chat-paste-long</code></td>
<td align="center" width="33%"><img src="design/screens/chat-paste-open.jpg" width="280" alt="Too long, and opened"><br>Too long, and opened<br><code>chat-paste-open</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-key.jpg" width="280" alt="It looks like a key"><br>It looks like a key<br><code>chat-key</code></td>
<td align="center" width="33%"><img src="design/screens/chat-effort.jpg" width="280" alt="Effort"><br>Effort<br><code>chat-effort</code></td>
<td align="center" width="33%"><img src="design/screens/chat-open.jpg" width="280" alt="A conversation"><br>A conversation<br><code>chat-open</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-game.jpg" width="280" alt="A chat about a game"><br>A chat about a game<br><code>chat-game</code></td>
<td align="center" width="33%"><img src="design/screens/chat-thinking.jpg" width="280" alt="Just sent"><br>Just sent<br><code>chat-thinking</code></td>
<td align="center" width="33%"><img src="design/screens/chat-answering.jpg" width="280" alt="Answering"><br>Answering<br><code>chat-answering</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-code.jpg" width="280" alt="A long script"><br>A long script<br><code>chat-code</code></td>
<td align="center" width="33%"><img src="design/screens/chat-code-small.jpg" width="280" alt="The script, small window"><br>The script, small window<br><code>chat-code-small</code></td>
<td align="center" width="33%"><img src="design/screens/chat-stopped.jpg" width="280" alt="A stopped answer"><br>A stopped answer<br><code>chat-stopped</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-broken.jpg" width="280" alt="An answer that broke off"><br>An answer that broke off<br><code>chat-broken</code></td>
<td align="center" width="33%"><img src="design/screens/chat-older.jpg" width="280" alt="A long chat"><br>A long chat<br><code>chat-older</code></td>
<td align="center" width="33%"><img src="design/screens/chat-small.jpg" width="280" alt="A small window"><br>A small window<br><code>chat-small</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-list.jpg" width="280" alt="The list of chats"><br>The list of chats<br><code>chat-list</code></td>
<td align="center" width="33%"><img src="design/screens/chat-large.jpg" width="280" alt="A large window"><br>A large window<br><code>chat-large</code></td>
<td align="center" width="33%"><img src="design/screens/chat-large-new.jpg" width="280" alt="A large new chat"><br>A large new chat<br><code>chat-large-new</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-delete-one.jpg" width="280" alt="Delete one chat"><br>Delete one chat<br><code>chat-delete-one</code></td>
<td align="center" width="33%"><img src="design/screens/chat-delete.jpg" width="280" alt="Delete all chats"><br>Delete all chats<br><code>chat-delete</code></td>
<td align="center" width="33%"><img src="design/screens/chat-trouble.jpg" width="280" alt="When it goes wrong"><br>When it goes wrong<br><code>chat-trouble</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-not-saved.jpg" width="280" alt="The chat can’t be saved"><br>The chat can’t be saved<br><code>chat-not-saved</code></td>
<td align="center" width="33%"><img src="design/screens/chat-full.jpg" width="280" alt="No room for more chats"><br>No room for more chats<br><code>chat-full</code></td>
<td align="center" width="33%"><img src="design/screens/chat-no-claude.jpg" width="280" alt="Another AI is chosen"><br>Another AI is chosen<br><code>chat-no-claude</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-use-pc.jpg" width="280" alt="Use my PC"><br>Use my PC<br><code>chat-use-pc</code></td>
<td align="center" width="33%"><img src="design/screens/chat-pc-pasted.jpg" width="280" alt="Use my PC after a paste"><br>Use my PC after a paste<br><code>chat-pc-pasted</code></td>
<td align="center" width="33%"><img src="design/screens/chat-pc-long.jpg" width="280" alt="Too long for your PC"><br>Too long for your PC<br><code>chat-pc-long</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-needs-pc.jpg" width="280" alt="It needs your PC"><br>It needs your PC<br><code>chat-needs-pc</code></td>
<td align="center" width="33%"><img src="design/screens/chat-command.jpg" width="280" alt="A built-in command in Ask"><br>A built-in command in Ask<br><code>chat-command</code></td>
<td align="center" width="33%"><img src="design/screens/chat-parked.jpg" width="280" alt="Working on your PC"><br>Working on your PC<br><code>chat-parked</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-working.jpg" width="280" alt="Opened again while it works"><br>Opened again while it works<br><code>chat-working</code></td>
<td align="center" width="33%"><img src="design/screens/chat-waiting.jpg" width="280" alt="Behind another task"><br>Behind another task<br><code>chat-waiting</code></td>
<td align="center" width="33%"><img src="design/screens/chat-result.jpg" width="280" alt="The result, and the way back"><br>The result, and the way back<br><code>chat-result</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-result-failed.jpg" width="280" alt="When its task failed"><br>When its task failed<br><code>chat-result-failed</code></td>
<td align="center" width="33%"><img src="design/screens/chat-back.jpg" width="280" alt="Back in the chat"><br>Back in the chat<br><code>chat-back</code></td>
<td align="center" width="33%"><img src="design/screens/chat-searching.jpg" width="280" alt="Searching the web"><br>Searching the web<br><code>chat-searching</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-search.jpg" width="280" alt="From a web search"><br>From a web search<br><code>chat-search</code></td>
<td align="center" width="33%"><img src="design/screens/chat-search-none.jpg" width="280" alt="It didn’t search after all"><br>It didn’t search after all<br><code>chat-search-none</code></td>
<td align="center" width="33%"><img src="design/screens/chat-pc-web.jpg" width="280" alt="Use my PC after a web search"><br>Use my PC after a web search<br><code>chat-pc-web</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-remember.jpg" width="280" alt="May I remember this?"><br>May I remember this?<br><code>chat-remember</code></td>
<td align="center" width="33%"><img src="design/screens/chat-remember-edit.jpg" width="280" alt="Change it first"><br>Change it first<br><code>chat-remember-edit</code></td>
<td align="center" width="33%"><img src="design/screens/chat-remember-yes.jpg" width="280" alt="After Yes"><br>After Yes<br><code>chat-remember-yes</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/chat-remember-no.jpg" width="280" alt="After No"><br>After No<br><code>chat-remember-no</code></td>
<td align="center" width="33%"><img src="design/screens/chat-note.jpg" width="280" alt="A note you type in the chat"><br>A note you type in the chat<br><code>chat-note</code></td>
<td align="center" width="33%"><img src="design/screens/chat-remember-later.jpg" width="280" alt="Asked next time"><br>Asked next time<br><code>chat-remember-later</code></td>
</tr>
</table>

**Code and tests.** [chat-host.js](app/chat-host.js) owns the window and the request, [chats.js](app/chats.js) the files, [chat-secrets.js](app/chat-secrets.js) the key check, [lookup.js](app/lookup.js) where a site’s address comes from, [remember.js](app/remember.js) what Aether may offer to remember, [chat.js](app/chat.js) the page and [chat-preload.js](app/chat-preload.js) the bridge. Tests: [window](test/chat-host.test.js), [files](test/chats.test.js), [keys](test/chat-secrets.test.js), [page](test/chat-page.test.js), [Claude](test/chat-claude.test.js), [wiring](test/chat-wiring.test.js).

## Voice

On a Mac and on Windows, voice works as soon as you install Aether. A speech program called Whisper is inside the app and turns what you say into text on your computer. It’s free and works offline, and your AI only gets the text.

| Who hears you      | When                                                                                                                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Only your computer | The normal way on a Mac and on Windows, with ChatGPT, any key or your own server                                                                                              |
| The AI             | In a live conversation. Also with ChatGPT if you turn off **Turn speech into text on this computer**, and on Linux with ChatGPT or OpenRouter if the model understands speech |

**Why it feels quick.** Aether starts turning your words into text during the short pause at the end of your sentence. If you keep talking, it throws that away and waits. A built-in command such as “Scroll down” can run in [about a quarter of a second](docs/fast-voice.md).

**When it thinks you’re done.** If your words are already a whole built-in command, Aether runs it right away. Otherwise it gives you 0.9 seconds to go on, because you may be looking for the right word. You can make that pause shorter in **Settings → Voice → Pause before sending** (`speechPause`: 500 to 900 milliseconds in steps of 20, with Shorter and Longer; 900 when unset): shorter answers sooner but can cut you off mid-sentence, and the page says so. The default stays 0.9 seconds until the laptop numbers (LAPTOP row 98) say otherwise. If the AI gets a voice clip instead, Aether can’t tell, so it waits a fixed 0.36 seconds, or 0.26 with **Fast**.

### Rules

| Rule         | What must stay true                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **VOICE-1**  | **Settings → Voice** always says who hears you. If it isn’t only your computer, Aether names the company.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **VOICE-2**  | If speech is turned into text here and that fails, voice stops. Your sound is never sent to an AI instead.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **VOICE-3** | Opening the bar can start listening if enabled and no push-to-talk key is chosen ([VOICE-11](#voice)). With the low-resource setting on, or a full-screen Direct3D game in front on Windows, it doesn’t. Hiding the bar stops listening. Clicking Stop while listening gives the keyboard back to the field if the bar still has focus on Windows. Starting Aether shows the bar and doesn’t listen. |
| **VOICE-4**  | When an AI hears you directly, opening the bar doesn’t start listening, unless you turned that on yourself.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **VOICE-5**  | Opening at login never turns on the microphone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **VOICE-6**  | Aether never saves your voice.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **VOICE-7**  | If it didn’t catch what you said, it lets you try again. It doesn’t guess.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **VOICE-8**  | If the microphone delivers nothing for 5 seconds, for example because it was unplugged, listening ends. A quiet room is fine.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **VOICE-9**  | Voice is never the only way. Anything you can say, you can type.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **VOICE-10** | While you pause in the middle of a request, the bar keeps listening and Stop stays in reach. Nothing goes to an AI until the pause is over. A live voice connection hears you the whole time, and decides by itself when you’re done.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **VOICE-11** | With a push-to-talk key chosen, opening the bar never starts listening by itself. Only the key, the microphone button or Space on the bar do, and each is your own request, so a game in front or the low-resource setting doesn’t block them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **VOICE-12** | When a push-to-talk utterance ends, by a second press, a release or a pause, the microphone closes at once, and the request goes on without it. The reply to a spoken request is still said aloud, with no barge-in while the microphone is closed: Stop, Esc and typing silence it. Letting go with nothing heard closes the microphone too. Stop and Esc discard what was said: nothing is sent.                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **VOICE-13** | A push-to-talk press never answers a question, approves, cancels or types. While a question is open or a task is running, it does nothing at all. A press that closes the microphone leaves a task paused for you paused.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **VOICE-14** | The push-to-talk key can’t be the key that opens Aether or the emergency stop, and has no default. A clash, with those or with another app, is refused with a message, and the old keys keep working.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **VOICE-15** | The speech model is chosen by name from a table in `app/whisper.js` in which each model is pinned by the SHA-256 of its file. Only `base` has a digest and is the default; `small` and `medium` are held places with a `null` digest, and a `null`-digest model is refused by the Setting, by the server and by a hand-edited preferences file (which falls back to `base` with a console warning). Nothing is downloaded and no new address is used. **Settings → Voice → Speech model** lists all three: `base` is chosen and marked In use, and `small` and `medium` are greyed out and say **Not available yet**, with one button that opens the fixed Whisper download page from the Set up list ([setup-items.js](app/setup-items.js)); no address is built from anything typed. A larger model is enabled only by adding its real digest in a reviewed change, after `scripts/voice-measure.js` has shown better numbers on the owner's own recordings and the speed is acceptable on the laptop.                                                                                                                                                                |
| **VOICE-16** | A hint for Whisper is made only from the words you added yourself (`speechWords`, up to 50, each short and plain) and Aether’s own list of app names. Nothing read from the screen, a file, your history or a reply ever goes into it, and a word with a symbol that could read as a command, a link or markup is refused. It is off until you add a word (app names alone never turn it on), it is cut to about 300 characters with your words first, and it goes only to the local Whisper already used for your voice: no new address. A transcript that only repeats the hint is thrown away. **Settings → Voice → Word hints** shows the list back, one word per row with Remove, and adds one at a time (a word that is too long, has a symbol or is already there is refused on the page with a short message, and the list stays as it was; at 50 the field turns off and says so). **Set up → Word hints** opens the same page. **No accuracy gain is claimed**: compare with and without it on your own recordings (LAPTOP row 27) before relying on it. |
| **VOICE-18** | A sound without words is no request. Whisper on this computer finds the words first. Until it does, nothing is sent, no picture is taken for an AI, a task at work goes on, the bar stays “Listening” and keeps the keyboard. Text that only names a sound, such as `[BLANK_AUDIO]`, “Hmm” or the “Thank you” Whisper writes under silence, isn’t words. The bundled Whisper reads a clip of up to 7 seconds twice, and a sentence of three words or more counts only when both looks agree. A whole built-in command that only scrolls, opens something, copies the screen or presses a harmless, volume, media or window key counts after one look: its words have to match exactly, and waiting would make it slow. One or two words, such as “stop” or “yes”, and every way to say stop count as they are. Of two spoken requests the newer one stands, also when the older one took longer to read. If words were already on the bar and turn out to be none, it says so (VOICE-7). A person, a video or a song in the room can still be heard as a request. An AI that hears you directly decides this by itself. |

### Measuring your voice

`node scripts/voice-measure.js <folder>` ([DECISIONS D22](DECISIONS.md), step 1) runs the bundled local Whisper on your own short recordings and prints the word error rate (WER) and time per clip for each group and model. Recordings and the text you said stay in a local folder (`voice-samples/` is ignored by Git); nothing is uploaded, written or committed, and the only server it talks to is the private loopback Whisper. A `.wav` must be 16 kHz, mono, 16-bit, with a `.txt` of the words you said beside it, in a subfolder per group, such as `quiet` and `noisy`. Before comparing, both texts are lower-cased and stripped of punctuation and zero-width joiners. The table is numbers only; **no accuracy is claimed** until you have run it.

### Timing your voice

Aether keeps how long each spoken request took, as numbers only ([voice-timing.js](app/voice-timing.js)): the pause it waited for after your last word, end of speech to text, end of speech to the first spoken word, how long the local Whisper took to get ready and to run, and how often the early transcript was used. No audio, words or app names are kept. With `AETHER_PERF=1` they go into the same `diagnostics/perf-<time>.json` file as the other timings when Aether quits, and `node scripts/voice-timing.js` prints them (LAPTOP row 98). **The speech model now loads as soon as the microphone opens**, while you start to talk, instead of on your first words; before, the first request after starting Aether also waited for the model to load (TASKS.md measures that first start at 3.6 s on Windows CI; the laptop is not measured). **A built-in command is read faster.** While you pause, the packaged Whisper first reads a clip of up to 7 seconds with a shorter window. If those words are already a whole built-in command, they are used; otherwise the clip is read again in full, as before. On the owner's laptop, with 28 computer-voice clips, Whisper's time for a command fell from about 650 ms to 210 ms with the same commands understood, also with added noise. A request that goes to an AI waits about 0.1 seconds longer. The live preview uses the shorter window too. A Whisper server you run yourself is asked once, as before. Not measured with a person's voice (LAPTOP row 98). Nothing else changed by default: the 0.9 seconds Aether waits after a sentence that isn't a built-in command (unless you set `speechPause`), the model is the same, and **no other speed or accuracy gain is claimed** until the laptop numbers are in.

### Push to talk

**Settings → Shortcuts and skills → Push to talk** picks one global key ([talk.js](app/talk.js), [Phase 3C](docs/prompts/05-phase-3.md)); there is none until you pick it. It is the same key recorder as **Shortcut**, with the same messages when the keys are taken. **Press once to start talking and press again to send.** The second press ends the request at once, without the pause Aether normally waits for, and closes the microphone. A press with nothing said closes the microphone and sends nothing. **It can’t be a true hold:** Windows tells an app when global keys go down and never when they come up, so a held global key needs a native keyboard helper (an extra in [TASKS.md](TASKS.md)). **On the bar a hold works:** hold the microphone button, or <kbd>Space</kbd> on an empty text box, and let go to send; slide off the button to discard. A tap shorter than 0.4 seconds only starts listening, as the button always did. A second press sends the words only when Aether itself waits for the pause (speech turned into text here, or a chat AI that takes recordings); a live voice connection decides by itself when you’re done, so there a second press closes the microphone and Stop discards. While you record new keys the old ones are let go of. Stored value: `talkKeys` (a shortcut such as `Control+Alt+T`, checked like the others; empty or missing means push-to-talk is off). It holds no audio and no text.

### Spoken replies

Aether can say its reply aloud with the voices that come with Windows ([speak.js](app/speak.js), [Phase 3A](docs/prompts/05-phase-3.md)). **Settings → Voice → Speak replies** has three choices: **When I spoke the request** (the default), **Always** and **Off**. It says the reply sentence by sentence, strips Markdown, links and code first, and stops at about 600 characters with “The rest is on screen.” Aether asks Windows for its voices as soon as the bar opens; if the first reply arrives before they are listed, it waits for them (while the microphone is on, for at most 3 seconds). If Windows has no voice on this computer, nothing is said and the reply stays on screen. **A spoken reply can be heard by anyone nearby and by a call you are on.** If it quotes something read from your screen, that is now out loud; only text already shown is said, with code, links and hidden characters left out. Choose **Off** where that matters. Stored values: `speak` (`off`, `voice` or `always`) and `speechVoice` (a Windows voice name, empty to pick one automatically; **Settings → Voice → Voice that speaks** lists the local voices and has a **Test voice** button that says one fixed sentence).

**Interrupting by speaking** ([Phase 3B](docs/prompts/05-phase-3.md)). While Aether speaks and the microphone is on, the bar watches how loud it is. It first learns how loud Aether’s own voice sounds for 0.3 seconds. After that, a tenth of a second of sound at least twice as loud as Aether’s loudest moment (and above a floor well over ordinary speech) silences the reply in the bar itself, without asking the main process. In tests that takes 80 milliseconds from the first loud moment; on a real computer the time is kept in the local trace as `speech.cancel` (the time until the voice actually goes quiet is still checked by ear). Keep talking: once Aether is quiet, your words go on as a new request in the usual way, and the reply isn’t resumed or repeated. The words you said over Aether aren’t used, so the very start of your request can be cut off; if it didn’t catch you, say it again (VOICE-7). **On laptop speakers Aether can interrupt itself**: Windows’ voices may not pass through the browser’s echo canceller, and that is unverified. Headphones avoid it. If it happens, the reply just stops, and its own voice is unlikely to become a request (SPEAK-5). **Quiet voices may not be able to interrupt**: the level must clear a floor well above ordinary speech, and soft speech heard while Aether talks is counted as Aether's own voice, which raises the level needed. Stop always works. No new stored value.

**Which voice.** Only the English voices Windows has on this computer are listed and used: the one you chose, else an Indian English voice, else any English one. Text in another script stays on screen (SPEAK-8). The Test voice button says a fixed sentence and speaks only through a local voice. Speech to text is English too: the local Whisper is always told to expect English, and nothing is translated. **Which Whisper model hears you** is a Setting, `speechModel` (VOICE-15). Today the only choice is the bundled `base` model; larger models are not offered until your own numbers say so (see below).

| Rule        | What must stay true                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **SPEAK-1** | Only a local Windows voice speaks. No cloud voice, account, key or download, and no text goes anywhere to be spoken. The AI still gets text only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **SPEAK-2** | Only a reply is said, and only when you spoke the request (or chose Always). Typed requests stay silent otherwise. “Done”, problems and hints stay on screen.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **SPEAK-3** | Speech is never consent. A question waiting for you is not read aloud, and nothing said or heard approves, declines or answers one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **SPEAK-4** | Stop, the emergency stop, hiding the bar, typing, a new request, a question appearing, turning speech off and quitting all end speech at once. It never starts again by itself.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **VOICE-17** | **Read it back** (**Settings → Voice**, `readBack`, off by default) shows what was heard before it is used. After speech has been turned into text on this computer, the bar comes back if it had stepped aside and opens a sheet with the words in a field. You fix them by typing, then press **Send** (a real click or Enter in the field), or **Cancel**. **Heard words never approve anything**: the sheet is only a way to correct a request, and Send hands the words on as heard words, never as a typed command, so it can’t start autonomous mode, a recording, a schedule or a procedure. **A timeout never sends**: there is no timer, so with no answer the sheet stays until Cancel, Stop, the emergency stop or hiding the bar, any of which sends nothing and says “Cancelled. Nothing was sent.” An empty field or one over 4,000 characters turns Send off and says why. A new sentence asks again and drops the old question. “Stop” said aloud and a whole built-in command (“scroll down”) still run at once, as before. It does nothing when an AI hears you directly, and it is not used on the first-run voice try. Nothing is stored or sent anywhere by it. |
| **SPEAK-5** | While Aether speaks, microphone audio is not passed on. After speech ends by itself, the next 0.1 seconds are dropped; after it is cut off, the next 0.3 seconds, and what follows must also be louder than Aether's own voice was. Then audio is passed on only once someone is clearly still talking. This makes its own voice unlikely to be taken for a request, but it is not a guarantee: if Windows keeps sounding for longer (sound it had already buffered, a Bluetooth speaker, a room with echo), the tail can start a request. How long that tail is on Windows is not yet measured. A request started that way still asks every question it would ask anyway. If Windows hasn't started saying a reply 3 seconds after it was sent, or a reply has gone on for 60 seconds, the bar ends it, so the microphone is never held back for good. |
| **SPEAK-6** | Nothing spoken is saved. The bar tells the main process only that speech started, ended or was interrupted.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **SPEAK-7** | Speaking over a reply silences it in the bar at once and starts a new request the usual way. Stop and the bar’s own stops silence it in the bar before the main process answers, and the main process silences it without waiting for the bar. Interrupting never approves, declines or answers anything.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **SPEAK-8** | A sentence is said only by a local English voice. One that is mostly in another script than Latin is left unsaid and stays on screen, because an English voice can't read it; a few such words in an English sentence don't stop it. A saved voice for another language is never used. With no English voice nothing is said, and Settings says so. Choosing or testing a voice approves nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-voice.jpg" width="280" alt="Voice"><br>Voice<br><code>settings-voice</code></td>
<td align="center" width="33%"><img src="design/screens/settings-voice-chatgpt.jpg" width="280" alt="Voice heard by ChatGPT"><br>Voice heard by ChatGPT<br><code>settings-voice-chatgpt</code></td>
<td align="center" width="33%"><img src="design/screens/settings-voice-google.jpg" width="280" alt="Voice with a live conversation"><br>Voice with a live conversation<br><code>settings-voice-google</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-voice-words.jpg" width="280" alt="Voice: word hints"><br>Voice: word hints<br><code>settings-voice-words</code></td>
<td align="center" width="33%"><img src="design/screens/settings-voice-words-empty.jpg" width="280" alt="Voice: no word hints"><br>Voice: no word hints<br><code>settings-voice-words-empty</code></td>
<td align="center" width="33%"><img src="design/screens/settings-voice-words-error.jpg" width="280" alt="Voice: a word that can’t be used"><br>Voice: a word that can’t be used<br><code>settings-voice-words-error</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-voice-words-full.jpg" width="280" alt="Voice: fifty words"><br>Voice: fifty words<br><code>settings-voice-words-full</code></td>
<td align="center" width="33%"><img src="design/screens/settings-voice-model.jpg" width="280" alt="Voice: speech model"><br>Voice: speech model<br><code>settings-voice-model</code></td>
<td align="center" width="33%"><img src="design/screens/settings-voice-pause.jpg" width="280" alt="Voice: pause before sending"><br>Voice: pause before sending<br><code>settings-voice-pause</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-readback.jpg" width="280" alt="Read it back"><br>Read it back<br><code>pill-readback</code></td>
<td align="center" width="33%"><img src="design/screens/pill-readback-empty.jpg" width="280" alt="Read it back: nothing left"><br>Read it back: nothing left<br><code>pill-readback-empty</code></td>
<td align="center" width="33%"><img src="design/screens/pill-readback-long.jpg" width="280" alt="Read it back: too long"><br>Read it back: too long<br><code>pill-readback-long</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-readback-cancelled.jpg" width="280" alt="Read it back: cancelled"><br>Read it back: cancelled<br><code>pill-readback-cancelled</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/off-mic-later.jpg" width="280" alt="Microphone turned off later"><br>Microphone turned off later<br><code>off-mic-later</code></td>
</tr>
</table>

**Code and tests.** [audio.js](app/audio.js) reads the microphone, [speech.js](app/speech.js) notices where a sentence starts and ends, and [whisper.js](app/whisper.js) runs the speech program. [local-services.js](app/local-services.js) talks to it. Tests: [whisper](test/whisper.test.js), [early transcription](test/early-transcription.test.js), [local services](test/local-services.test.js). [Read it back](app/readback.js) has its own tests: [readback](test/readback.test.js), [speech-settings](test/speech-settings.test.js). Noise and heard commands: [fix-voice](test/fix-voice.test.js).

## Built-in commands

Aether understands many short requests by itself. They run at once, don’t need an AI and don’t send a picture of your screen. They work even if you haven’t chosen an AI.

| For               | Try                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Apps and folders  | `open calculator`, `open browser`, `open downloads`                                                                          |
| Moving around     | `scroll down`, `a little more`, `scroll to the top`, `switch apps`                                                           |
| Browsers          | `new tab`, `next tab`, `find on page`, `zoom in`, `go back`                                                                  |
| Text              | `select all`, `copy selection`, `bold the selection`, `type Hello`                                                           |
| Clicking          | `click`, `double click`, `right click`, where your mouse is                                                                  |
| Sound and windows | `volume up`, `mute`, `next track`, `pause the music`, `minimise`, `maximise the window`, `restore the window`, `next window` |
| Stopping          | `stop`, `cancel`, `stop everything`                                                                                          |
| Your tasks        | `tasks`, `show tasks`, `task list`: the [task list](#more-than-one-task-the-queue)                                   |
| The screen        | `screenshot`, `record 3`, `label Look here`                                                                                  |
| Finding things    | `point to the Search button`, `show numbers`                                                                                 |
| Workflows         | `save workflow …`, `run workflow …`                                                                                          |

[All the commands and exactly what they do](docs/commands.md)

**Volume, media and window keys** go to the system, not to a model. On Windows they use the system’s own volume and media keys, and the window commands act on the window in front. On a Mac, `minimise` and `maximise` work, and volume, media and restore say they aren’t available yet. On Linux they use the desktop’s media keys, and the window commands work on GNOME. Only steps made from your own words can press these keys. An AI can’t ask for them.

**“Stop” stops on your computer.** Typing or saying `stop`, `stop now`, `stop pls`, `cancel`, `never mind`, `nvm` or `stop everything` does what the Stop button does. When it’s typed, or said while speech is turned into text on your computer, no AI gets it. In a live conversation the AI hears your voice anyway.

### Rules

| Rule      | What must stay true                                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CMD-1** | The whole sentence has to match. “Scroll down and then send it” isn’t a built-in command, so it goes to your AI in one piece.                                       |
| **CMD-2** | “Hey Aether”, “can you” and “please” are fine, also as “can u”, “pls” and “plz”, but not needed. “Opne” counts as “open”. So are “hey”, “for me” and “now” around opening an app. “Hey Aether” doesn’t turn on the microphone.                                                         |
| **CMD-3** | Built-in commands that you say or type run without a question, because you asked for exactly that. What you said still asks what [your question setting](#asking-first) says before a click, typing or a key that isn’t harmless, also after Carry on or Try again.                                                                  |
| **CMD-4** | What comes after `type` is typed as it is, even if it looks like a command. Words that end with “in” or “into” and an app to write in (Notepad, WordPad, Word, OneNote, Sticky Notes or “the notes app”), such as `type hello in notepad pls`, are a request for your AI, because they ask for two things. The last “in” counts, so `type meet me in Paris in Notepad` is one too. Any other app’s name is part of the text: `type add me on discord` types all of it. |
| **CMD-5** | “A little more” only works within 15 seconds of scrolling, and it scrolls the same way.                                                                             |
| **CMD-6** | `open` only starts apps on a fixed list, plus on Windows any app in the Start menu and any installed Epic game (owner's choice 2026-12-22). “Launch”, “start”, “run”, “fire up”, “turn on” and “play” work like “open” for them. The name must match the app's own, or its short form when only one app has it (“Epic” for Epic Games Launcher). A misheard name still counts when at least four of its consonants match exactly one app (“fortnight” opens Fortnite); an AI's step must use the exact name. The list is read with one fixed command when the pill opens, at most every ten minutes. Apps start through `explorer.exe` by their Start-menu ID, Steam and Epic games through their own launchers, never through a shell. Other web-link entries are left out. A shortcut whose program was deleted says so instead of opening. Aether never searches the disk or PATH for a program by a name it was given.                                                                |
| **CMD-7** | “Stop” and “cancel”, typed or turned into text on this computer, stop like the Stop button. They aren’t sent to an AI and never become a step.                      |
| **CMD-8** | Volume, media and window keys can only come from your own words. A step from an AI, or a copy of one of yours, can’t press them.                                    |
| **CMD-9** | A command or workflow that already clicked, typed or pressed something is never run again by Carry on, Look again or Try again. Aether says that part of it may be done and puts your words back in the field. One that sent nothing yet runs again. A run of a saved procedure counts as one: it begins again as Run does, and is never sent to an AI. |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-commands.jpg" width="280" alt="What you can say"><br>What you can say<br><code>settings-commands</code></td>
</tr>
</table>

**Code and tests.** [commands.js](app/commands.js), [shortcuts.js](app/shortcuts.js) for the phrases, and [windows-apps.js](app/windows-apps.js) for apps on Windows. Tests: [shortcuts](test/shortcuts.test.js), [Level 1 commands](test/level1-commands.test.js), [core](test/core.test.js), [Windows apps](test/windows-apps.test.js), [Windows system keys](test/windows-system-keys.test.js).

## Facts about this computer

Ask Aether how your computer is doing and it answers by itself, on Windows, without an AI and without looking at the screen: `what's using my memory?`, `cpu usage`, `gpu usage`, `how much disk space do I have?`, `battery`, `how long has my computer been on?`.

The answer comes in plain words first, then the numbers: “Chrome is using most of your memory, 4.1 GB. 8.0 GB of 16 GB is in use (50%).” Sizes are counted the way Task Manager counts them. When Windows doesn’t report something, such as battery health without administrator rights or a graphics counter a driver lacks, Aether says so instead of guessing. If Windows doesn’t answer within 10 seconds, it says it couldn’t read it.

It reads six things, and only when you ask: how busy the processor is and the five programs using it most; memory in use and the five programs using most; how busy the graphics processor is and its memory in use; the size and free space of each local drive, by letter; the battery’s level, whether it is charging, the time left and its health; and how long Windows has been running.

**Small changes, in your own words.** On Windows, Aether can also change a few settings for you, with no AI and no question, because you asked for exactly that: `set volume to 40`, `unmute`, `mute my mic`, `unmute my microphone`, `brightness 70` (the laptop’s own screen), `lock my computer`. It says what it did and what it was before: “The volume is now 40%. It was 70%.” `undo that change` or `put it back` returns the last change, but only if nobody changed it again since; otherwise Aether leaves it and says so. `mute` and `volume up` still press the keys, as before.

Night light, dark mode, Do not disturb, focus, display scaling, airplane mode, default apps, energy saver and the default sound device have no supported way for a program to change them. For these Aether opens the right Settings page and tells you to switch it there: `turn on night light`, `turn on dark mode`, `change my default browser`. You can also ask for a page by name, such as `open bluetooth settings`.

**More settings (DM2b).** Also in your own words, with no question: `turn off wifi`, `turn bluetooth on`, `turn on mobile hotspot`, `switch to the balanced power plan` (or high performance, power saver), `extend my display`, `duplicate my screen`, `pc screen only`, `second screen only`, `set resolution to 1920 by 1080`, `refresh rate 60`, `connect to wifi Home Net`. Where Windows doesn’t let a program switch Wi-Fi, Bluetooth, the hotspot or the power plan, Aether opens its Settings page instead and says so. A network connect uses only a network Windows already has saved, by exactly the name you say (capitals count); the name is compared inside the helper and never kept. Connecting a Bluetooth device, unpairing one, start-up apps, the time zone and the region open their Settings pages.

**Keep or put back.** A new resolution, refresh rate or screen layout asks in the approval window: “Keep this display setting?” with **Keep** and **Put back**. Unless you click Keep or press the keys within 15 seconds, Aether puts back what Windows had before, because a screen that went dark can’t be clicked. Stop puts it back too. Voice can’t keep it. Only a kept resolution or refresh rate is saved for after a restart. If Windows won’t put it back, Aether opens Settings › System › Display.

**When your AI asks for a change.** Claude may propose one setting change in its reply, by its registry name with typed values; it can’t propose anything else on this list, and never together with steps on the screen. Aether checks it like a step. If the task saw the screen, controls or earlier results, or that isn’t known, the approval window asks first in Aether’s own words (“Turn off Wi-Fi?”); a connect to a network always asks. Claude’s own words about it are never shown, only what Aether did.

**Show first, then do (DM3).** Some things are shown first in the approval window and done only after you click Allow, once, within 60 seconds: `close spotify`, `quit microsoft word` (asks the app to close, as its close button does), `force quit chrome` (ends it; unsaved work is lost), `empty the recycle bin` (says how many items and how much first), `clean temporary files` (files older than a day in your own temp folder go to the Recycle Bin), `put the computer to sleep`, `restart my computer` and `shut down the pc` (in one minute; `cancel the restart` stops it), `sign out`, `forget wifi Home Net`. Just before acting, Aether checks again that each app, file or count is the one you saw; anything that changed is left and said. Aether’s own windows, other people’s sessions, Windows’ own programs and security products are never closed or ended. The `deviceAllow` setting, empty by default and not in Settings yet, lists tools that run from your own words without asking, such as `apps.close`; it can never hold emptying the bin, cleaning temp files, restart, shut down or sign out, and an AI’s request always asks. winget installs, moving, archiving and deleting files, ejecting a drive, and starting Windows Update or a virus scan aren’t built yet.

**The device journal.** Each change and operation is noted in Aether’s local store before it starts and again with what came of it: the tool, its tier, the outcome and whether it can be undone. Never a value, a name or a path. An entry is never edited. If Aether stopped between the two notes, the first one is marked “unknown” the next time the journal is used.

**The Device sheet (DM4).** Type `device` (or `playbooks`) in the bar. The sheet shows the six facts in plain words, read when it opens and every 10 seconds while it stays open and visible; closing it, hiding the bar, the emergency stop and quitting stop the reading. **What Aether changed** lists the journal’s entries since Aether started, newest first, as a name, an outcome and a time (“Volume · Done · 14:02”), with **Undo** on the last change while Windows still shows the value Aether set; Undo runs as your own `undo that change`. **History** lists earlier entries the same way, up to 30, and says how many more there are. No value, network or app name or path is shown, because the journal never holds one.

**Playbooks (DM6).** A playbook is a named, fixed list of steps. Five come with Aether: **Free up space** (check disk space, clean temporary files, empty the Recycle Bin, check again), **Quiet mode** (sound and microphone mute on), **Sound back on**, **Save battery** (check the battery, Power saver plan, brightness 40%) and **Quick check** (processor, memory, disk space, battery). Make your own by typing `new playbook Quiet time: mute, mic off, volume 20`; change one with `edit playbook Quiet time: unmute, volume 50`; delete one with its **Delete** button or `delete playbook Quiet time`. Steps can be: volume, sound mute, microphone mute, brightness, Wi-Fi, Bluetooth, the mobile hotspot, the power plan, lock (last only), clean temporary files, empty the Recycle Bin and the six checks; at most 12. Only typed words make or change one: said aloud, Aether asks you to type it. **Show** lists every step in Aether’s own words. **Run** (or `run playbook Quiet mode`) shows the whole list in the approval window; only its Allow starts it, by click or keys, never by voice. Each step then goes through the registry: checks read, settings change as your own words, and cleaning or emptying shows what and how much and asks again. A step Windows doesn’t make, a no or Stop ends the run, says which step and runs nothing after it; nothing is tried again.

### Rules

| Rule          | What must stay true                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **DEVICE-1**  | Reading a fact changes nothing on the computer. Each one is a registry tool of tier `read` and lane `background` that takes no input at all. It needs no question and no input lease, and sends no input.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **DEVICE-2**  | A device question is answered on this computer. No AI request is made, no picture of the screen is taken, and it works with no AI chosen. The facts stay on the computer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **DEVICE-3**  | Plain words first, numbers second. A value Windows doesn’t report is said to be missing, never guessed, and a reading that fails or takes over 10 seconds ends with “Aether couldn’t read that from Windows.”                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **DEVICE-4**  | The whole question has to match, as in CMD-1. “What’s using my memory and close it” is not a device question and goes to your AI in one piece.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **DEVICE-5**  | Nothing is watched while Aether is idle. The helper that reads the facts starts on the first question, never ahead of time, and leaves after a minute without one, on the emergency stop and when Aether quits.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **DEVICE-6**  | The helper runs a fixed script and accepts only the six fixed kinds of question. Nothing a person, a screen, a file or an AI wrote is ever put into what it runs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **DEVICE-7**  | Serial numbers, volume labels, MAC and IP addresses, account names, program paths and command lines are never read. Network names and temporary-file paths are compared or checked only inside the helpers that act on them (DEVICE-8, DEVICE-18) and never leave them. Should a fact ever go to an AI, only numbers, drive letters, a fixed charging word and plain program names go; a name that looks like a file of yours, an address or your account name is dropped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **DEVICE-8**  | A change is a registry tool of tier `1`: `sound.set_volume`, `sound.set_mute`, `sound.set_mic_mute`, `display.set_brightness`, `network.set_wifi`, `bluetooth.set_radio`, `network.set_hotspot`, `power.set_plan`, `display.set_projection`, `display.set_resolution`, `display.set_refresh`, `network.connect_wifi`, `session.lock`, `settings.open` and `changes.undo`. Each takes typed values only (a whole number in a range, on or off, a choice from a fixed list, a width and height, or a saved network’s name of up to 32 characters with no control characters). It never runs a command line, writes the registry or touches the sign-in screen, Windows Security or a UAC prompt. Locking never runs beside another task.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **DEVICE-9**  | Your own typed words make a Tier 1 change with no question. Heard ones do so only for the volume, mute, the microphone, the brightness and opening a Settings page, because a video or another person can say them too (VOICE-18); every other one asks in the approval window first, never by voice. A change an AI proposes goes through the registry and asks first in the approval window, in Aether’s own words and never by voice, when the task has read anything from outside (a page, a file, the screen, an earlier round’s results) or when that isn’t known; a network connect always asks. An AI can propose only Tier 1 changes, one at a time and never with screen steps, and its own words about a change are never shown.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **DEVICE-10** | The values said, kept and put back come from Windows: read before the change and read back after it. A switch or choice Windows reports as other than asked is said not to have happened. A change Windows doesn’t make is said plainly and is not tried again. A setting already as asked is left alone. A display mode Windows doesn’t list for the screen is never applied.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **DEVICE-11** | Each change is noted in the device journal before it starts (“intended”) and again with its tool, tier, outcome and whether it can be undone, never its values, names or paths. A journal that can’t take the first note changes nothing. An entry is never edited; an intended change with no outcome, such as one you stopped in the middle, is marked “unknown” the next time the journal is used. The values for undo stay in memory, for the last change only, and are forgotten on the emergency stop and when Aether quits.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **DEVICE-12** | Settings with no supported way to change, or none Aether may use here, open their Settings page from a fixed list of pages, and Aether says to change it there. It never changes them some other way. No security, account, sign-in, privacy or update page is on the list.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **DEVICE-13** | Undo puts back the last change only while Windows still reports the value Aether set. If you or anything else changed it since, Aether leaves it and says so. Locking and opening a page have no undo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **DEVICE-14** | When Aether runs as administrator it changes nothing and says to start it normally, or, when that is because Windows User Account Control is off, says so and how to turn it on. When closing an app, if Windows still runs with User Account Control off but the saved setting is on, Aether asks only for a restart. Aether never changes that setting; a helper that can’t tell counts as elevated. The helpers that make changes start on the first one, never ahead of time, and leave after a minute without one, on the emergency stop and when Aether quits. |
| **DEVICE-15** | A new resolution, refresh rate or screen layout is put back unless the person clicks Keep or presses the keys in the approval window within 15 seconds. Silence, Put back, Stop, a closed window or a question that can’t be shown all put it back; voice can’t keep it. Only a kept resolution or refresh rate is saved for after a restart. If Windows won’t put it back, Settings › System › Display opens.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **DEVICE-16** | A Tier 2 operation is a registry tool of tier `2` (`apps.close`, `process.end`, `recyclebin.empty`, `temp.clean`, `power.sleep`, `power.restart`, `power.shutdown`, `power.signout`, `power.cancel`, `network.forget_wifi`). It is read fresh into a frozen plan, shown in the approval window with what and how much, and runs only with that plan’s id after the window’s own Allow, once, within 60 seconds. An app is closed by the exact name Windows gives its window, or by one of a few fixed names people use for it (`chrome`, `edge`, `word`, `excel`, `vs code`, `roblox`, `whatsapp`); the question always shows Windows’ own.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **DEVICE-17** | “Allow without asking” (`deviceAllow`) is off for every tool until the person sets it, works only for their own typed words, and can never hold `recyclebin.empty`, `temp.clean`, `power.restart`, `power.shutdown` or `power.signout`, even from a hand-edited file.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **DEVICE-18** | Just before acting, the helper checks each item against the plan: an app by its process id, start time and program; temporary files by size, time and file id, never through a link and only inside the account’s own temp folder (Windows’ known `LocalAppData\Temp`, never `TEMP` or `TMP` as Aether inherited them; refused when that folder is missing, a link, a network path, or the profile or a folder above it, and named in the question); the Recycle Bin by its counts. Anything that changed is skipped and said, never looked up again. Aether’s own processes, other sessions, Windows’ own programs, security products and the sign-in and consent screens are refused. Files are sent to the Recycle Bin with Windows’ warning on for any it would delete for good, and a drive with no Recycle Bin is refused before asking. After it, the drive’s bin must have grown by as many items as left the folder; otherwise Aether says it removed them and that some may be deleted for good. No Tier 2 question opens while a batch is sending input. **Proven by:** the Node tests prove the plan, the question, the refusals and the honest answer with a fake helper; the Windows CI test (`test/device-tier2-helper.test.js`, windows-latest) compiles the helper and runs its read-only paths, including a planted `TEMP`. Recycling, the nuke warning and the bin count after it are true by reading only until the Windows 11 checklist in `docs/overnight/LAPTOP.md` is run. |
| **DEVICE-19** | Restart and shut down wait one minute and `cancel the restart` stops them; neither forces apps closed. The emergency stop also cancels a restart or shut down Aether started in that minute, with no question, since it only undoes Aether’s own change. Sleep and sign out are said plainly before they’re allowed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **DEVICE-20** | No Tier 2 operation installs or uninstalls apps, moves, archives or deletes your files (beyond emptying the Recycle Bin when asked), ejects a drive, starts Windows Update or a scan, or changes a service yet. Those stay unbuilt until each has its own reviewed plan.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **DEVICE-21** | A playbook is a name and 1 to 12 steps. Each step is a registry tool from a fixed list: the six reads; `sound.set_volume`, `sound.set_mute`, `sound.set_mic_mute`, `display.set_brightness`, `network.set_wifi`, `bluetooth.set_radio`, `network.set_hotspot`, `power.set_plan` and `session.lock` (last step only) with one typed value; and `temp.clean` and `recyclebin.empty`. No step carries a network, app or device name, a path, a Settings page or free text, and none is a display mode, power, sign-out, undo, Tier 3 or never tool.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **DEVICE-22** | Only the person makes, changes or deletes a playbook: making and changing only from the bar’s typed words, deleting from those or the Device sheet’s Delete. Nothing a model, a screen, a file or a voice transcript says reaches that path, and there is no registry tool for it. Built-in playbooks ship with Aether and can’t be changed or deleted.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **DEVICE-23** | A run always shows the whole list first in the approval window, in Aether’s own words, and starts only on its own Allow, by click or keys. A no, silence, Stop or a window that can’t be shown runs nothing. Your click on **Free up space** on the card of an [offer](#offers) is the same press as Run on the Device sheet. No timer, schedule, offer by itself or model reply starts a playbook, and it never runs beside another task.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **DEVICE-24** | Each step is checked by the registry again when it runs and goes through its own tier: a read through the same path as a question, a Tier 1 change as the person’s own words, a Tier 2 operation with its own frozen plan and its own Allow (DEVICE-16 to DEVICE-18). Every change is journalled as any other (DEVICE-11).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **DEVICE-25** | A step that doesn’t happen, a no to a step’s own question or Stop ends the run, says which step and how many didn’t run, and runs nothing after it. No step is tried again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **DEVICE-26** | A stored playbook that no longer checks out is not offered. The store keeps a playbook’s name and, per step, only its tool and one typed value.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **DEVICE-27** | The Device sheet opens only from the person’s typed `device` or `playbooks`. Its buttons only name an act and `last` or a playbook’s id, and only a real click or key sends them; main checks each again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **DEVICE-28** | Facts are read only while the sheet is open and the bar visible: when it opens and every 10 seconds after. Closing it, hiding the page or the bar, the emergency stop and quitting stop the reading at once. Each fact is read through the same path as a question (DEVICE-1 to DEVICE-6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **DEVICE-29** | What Aether changed and History show the journal only: a tool’s name in Aether’s words, the outcome and the time. Never a value, a name or a path, and never a helper’s error.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **DEVICE-30** | Undo shows only on the newest change of the tool Aether can still put back (DEVICE-13), and runs as the person’s own `undo that change`. Run and Undo start nothing while another task is at work.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **DEVICE-31** | Off Windows the sheet says Aether reads device facts on Windows only, reads nothing and offers no Run.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **DEVICE-32** | Modes (DM7, `app/device/modes.js`): Gaming, Presentation and Quiet. Each is a fixed set of Tier 1 changes Aether can make through a supported interface (Gaming: High performance power plan; Presentation: brightness 100%; Quiet: sound mute), plus holds. A setting with no supported way (Focus, screen timeout) is a “Not changed by Aether” line naming its Settings page (Q7 a).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **DEVICE-33** | A mode starts and ends only from the person’s typed words (“gaming mode”, “leave mode”). The approval window shows every change, hold and app close first, and only its own Allow starts it. No model reply, page, file, schedule, suggestion or voice creates, edits, starts or leaves a mode; there is no registry tool for modes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **DEVICE-34** | Before the first change the mode on and, per change, Windows’ value before and the mode’s value are stored (`modeOn`). “Leave mode” puts back each value only while Windows still reports the mode’s value; a setting the person changed since stays and the reply says how many. Leaving when no mode is on changes nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **DEVICE-35** | One mode at a time. A mode still on when Aether starts (it stopped mid-mode) is offered for leaving once, in the approval window; Keep it on changes nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **DEVICE-36** | While a mode is on, suggestions (PROACT) and Aether’s notifications wait; Gaming also counts as the low-resource setting. Leaving ends the holds.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **DEVICE-37** | A mode holds no Tier 2 tool other than asking named apps to close. The apps are set only by the person’s typed “<mode> mode closes …” (at most 8 plain app names, no paths), are remembered for that mode only and are not a general allow: any other app is refused. Each close still goes through the Tier 2 plan, which finds the app’s windows again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **DEVICE-38** | Each change goes through the registry and Tier 1 as the person’s own words and is journalled (DEVICE-11). Off Windows a mode says Aether changes device settings on Windows only and changes nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-device.jpg" width="280" alt="A device change your AI asked for"><br>A device change your AI asked for<br><code>ask-device</code></td>
<td align="center" width="33%"><img src="design/screens/ask-keep-display.jpg" width="280" alt="Keep a display setting"><br>Keep a display setting<br><code>ask-keep-display</code></td>
<td align="center" width="33%"><img src="design/screens/ask-keep-display-back.jpg" width="280" alt="Display put back"><br>Display put back<br><code>ask-keep-display-back</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-keep-display-failed.jpg" width="280" alt="Display not put back"><br>Display not put back<br><code>ask-keep-display-failed</code></td>
<td align="center" width="33%"><img src="design/screens/pill-device.jpg" width="280" alt="Device"><br>Device<br><code>pill-device</code></td>
<td align="center" width="33%"><img src="design/screens/pill-device-failed.jpg" width="280" alt="Device, nothing read"><br>Device, nothing read<br><code>pill-device-failed</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-playbook.jpg" width="280" alt="A playbook, shown whole"><br>A playbook, shown whole<br><code>pill-playbook</code></td>
<td align="center" width="33%"><img src="design/screens/pill-playbook-saved.jpg" width="280" alt="A playbook saved"><br>A playbook saved<br><code>pill-playbook-saved</code></td>
<td align="center" width="33%"><img src="design/screens/pill-playbook-refused.jpg" width="280" alt="A playbook not saved"><br>A playbook not saved<br><code>pill-playbook-refused</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-playbook.jpg" width="280" alt="Run a playbook"><br>Run a playbook<br><code>ask-playbook</code></td>
<td align="center" width="33%"><img src="design/screens/ask-playbook-no.jpg" width="280" alt="Playbook not run"><br>Playbook not run<br><code>ask-playbook-no</code></td>
<td align="center" width="33%"><img src="design/screens/ask-playbook-stopped.jpg" width="280" alt="Playbook stopped"><br>Playbook stopped<br><code>ask-playbook-stopped</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-mode.jpg" width="280" alt="Start a mode"><br>Start a mode<br><code>ask-mode</code></td>
<td align="center" width="33%"><img src="design/screens/ask-mode-off.jpg" width="280" alt="Mode left"><br>Mode left<br><code>ask-mode-off</code></td>
<td align="center" width="33%"><img src="design/screens/ask-mode-crash.jpg" width="280" alt="Mode still on at start"><br>Mode still on at start<br><code>ask-mode-crash</code></td>
</tr>
</table>

**Code and tests.** [controls/device.js](app/controls/device.js) for the helper, [device/facts.js](app/device/facts.js) for the words, [commands.js](app/commands.js) `deviceQuestion()` for the phrases, [tools/builtin.js](app/tools/builtin.js) for the tools, [controls/device-change.js](app/controls/device-change.js) for the change helper, [device/changes.js](app/device/changes.js) for the change phrases, words and undo, [device/pages.js](app/device/pages.js) for the Settings pages. Tests: [device helper](test/device-helper.test.js) (the real script runs on Windows in CI), [device facts](test/device-facts.test.js), [device questions](test/device-router.test.js), [change helper](test/device-change.test.js), [changes](test/device-changes.test.js), [changes in main](test/device-change-wiring.test.js). DM2b and DM3: [controls/device-change.js](app/controls/device-change.js) (Tier 1 helper), [controls/device-tier2.js](app/controls/device-tier2.js) (Tier 2 helper), [device/changes.js](app/device/changes.js), [device/words.js](app/device/words.js), [device/tier2.js](app/device/tier2.js), [device/journal.js](app/device/journal.js), [controls/review-wait.js](app/controls/review-wait.js). Tests: `test/device-change*.test.js`, `test/device-changes*.test.js`, `test/device-journal.test.js`, `test/device-tier2*.test.js`, `test/device-ai.test.js`, `test/device-review.test.js`, `test/device-dm2b-wiring.test.js`. Mutation results: [DM2-MUTATIONS.md](docs/overnight/DM2-MUTATIONS.md). DM4 and DM6: [device/screen.js](app/device/screen.js) (the Device sheet), [device/playbooks.js](app/device/playbooks.js) (playbooks, their steps and runs), `deviceSheet()` in [bar.js](app/bar.js). Tests: [device screen](test/device-screen.test.js), [playbooks](test/device-playbooks.test.js), [in main](test/device-screen-wiring.test.js), the Device sheet test in [bar-preview](test/bar-preview.test.js).

## Seeing the screen

Your AI needs to see the screen to help with it. Aether takes a picture of the selected screen when you ask for something, and another one after each batch of steps, so the AI can check what happened. Pictures are made smaller first: 1,440 pixels on the longest side.

**More than one display.** Aether uses your main screen by default. The `multiDisplay` setting, off by default and not in Settings yet, lets an AI’s typed request work on the display you’re using instead. To try it, quit Aether, add `"multiDisplay": true` to `preferences.json` in Aether’s data folder (`%APPDATA%\Aether` on Windows) and start it again. Remove it to go back.

Focus the window you want to use before opening the bar. When the bar gives focus back, Aether picks one display for the task. On Windows with more than one display, it’s the display that holds the largest part of the window in front. On a Mac and on Linux, it’s the display nearest the pointer. **The whole display can appear in screenshots sent to your AI**, including other windows and notifications. The control map from `show numbers`, approval previews, marks and pointer actions use the same display, and a numbered choice keeps the display of its list. The person’s other built-in commands, such as `screenshot` and `record`, and voice sessions still use the main screen.

On Windows, if two displays tie, the window can’t be located or the screen source for that display can’t be identified, Aether won’t guess: the request stops with “The target changed. Ask again.” and nothing is shared. If the window in front moves to another display, or the displays change, during the task, it stops too. Make a new request there.

### Rules

| Rule      | What must stay true                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **SEE-1** | Only one screen is shared at a time: the main screen, the screen chosen in GNOME’s portal, or, with the `multiDisplay` setting on, the one display chosen for an AI’s typed request or a control map. If Aether can’t tell which source is that screen, it shares nothing. On Windows the display is the one that holds the window in front, and a tie, a window it can’t place or a display it can’t name refuses the request. On a Mac and on Linux it’s the display nearest the pointer. Marks, numbers and the pointer show on that display. If the displays change, or on Windows the window in front moves to another display, during the task, it stops. |
| **SEE-2** | Without a live conversation, a picture goes to the AI only when you ask for something and while that request runs. A typed [watch](#letting-claude-watch) sends one picture of nine moments.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **SEE-3** | A live conversation keeps sharing while it listens, even when you’re quiet. Aether says so before it starts, and Stop ends it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **SEE-4** | Pictures for the AI are never saved to disk by Aether.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **SEE-5** | While a question is open, no new picture goes to the AI.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **SEE-6** | Aether’s own pointer isn’t in the pictures. On Windows, Aether asks at every picture, while the pointer shows, whether Windows leaves it out. Only if Windows doesn’t say yes does the pointer fade for that picture, for 120 ms before it, and come back after.                                                                                                                                                                                                                                                                                                                                                                                                |
| **SEE-7** | Aether can read the names of buttons in the window in front, to aim better. The names stay on your computer unless you turn on **Share button names**. It also looks up which box has the keyboard and where it is, and that never leaves your computer. It never reads what’s inside a password field. On Windows, to check whether an AI’s typing worked, it reads the text box that has the keyboard before and after, and keeps only a count, a length and a scrambled fingerprint of it. The text and that box’s identity come from one UI Automation reply, and the text is read only for this check. That text is never saved, shown or sent.            |

**Code and tests.** [share.js](app/share.js) picks the screen. The `capture` and `media` functions in [main.js](app/main.js) take the pictures. [map.js](app/controls/map.js) turns button names into a list and leaves out anything that looks private. [platform.js](app/controls/platform.js) reads them through [mac.js](app/controls/mac.js), [windows.js](app/controls/windows.js) or [linux.js](app/controls/linux.js), in a separate [worker](app/controls/worker.js). Tests: [share](test/share.test.js), [Windows display targeting](test/display-wiring.test.js), [control guard](test/control-guard.test.js), [Mac](test/mac-controls.test.js), [Windows](test/windows-controls.test.js) and [Linux](test/linux-controls.test.js) controls.

## Apps it leaves alone

Some apps are too private for an AI to look at: password managers, Windows Security and the windows where Windows asks for your password or permission. While one of them is in front, Aether takes no picture, shows no numbers and sends no clicks or keys. A request ends with “Aether doesn’t look at or control KeePass.”, with the app’s name, and nothing else happens. Volume and media keys from your own commands still work, because they go to the system.

| On      | Left alone by default                                                                                                 |
| ------- | --------------------------------------------------------------------------------------------------------------------- |
| Windows | 1Password, KeePass, KeePassXC, Bitwarden, LastPass, Dashlane, Windows Security, Windows sign-in, User Account Control |
| Mac     | 1Password, Bitwarden, KeePassXC, Keychain Access, Passwords                                                           |

Aether knows an app by its program file on Windows and its bundle id on a Mac, so their helpers count too. It can’t tell on Linux, so nothing is left alone there yet. A password manager inside a browser isn’t caught either. The list is kept with the settings, as apps added and defaults taken off. There’s no Settings page for it yet.

### Rules

| Rule       | What must stay true                                                                                                                                                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **EXCL-1** | While a listed app is in front, no picture is taken and no input is sent. The check runs before every picture, before every batch and again after every wait and question.                                                                                                      |
| **EXCL-2** | A recording stops as soon as a listed app comes to the front, and nothing of it is kept.                                                                                                                                                                                        |
| **EXCL-3** | On Windows and on a Mac, if no app can be named within 2 seconds of a listed app being in front, no picture is taken.                                                                                                                                                           |
| **EXCL-4** | The list and the name of the app in front stay on this computer. They are never part of a request to an AI.                                                                                                                                                                     |
| **EXCL-5** | Each saved addition is checked on its own: one that isn’t valid is dropped and the others are kept, up to the first 200. A saved list of removals that isn’t valid is ignored whole, so every default stays on.                                                                 |
| **EXCL-6** | User Account Control, the Windows sign-in prompt, Keychain Access and Passwords can’t be taken off the list. While a listed app is in front, a request an AI would serve and pointing (“point to …”), which reads the app’s control names, are refused before anything is sent. |

**Code and tests.** [exclusions.js](app/exclusions.js) has the list and the matching. `excludedNow` and `keepOut` in [main.js](app/main.js) apply it. Tests: [exclusions](test/exclusions.test.js), [exclusion wiring](test/exclusions-wiring.test.js), [CLI](test/headless-exclude.test.js).

## Clicking and typing

On a Mac and on Windows, Aether has its own blue pointer, so you can see where it’s about to act and keep using your mouse. If it knows the button, it can often press it without a mouse at all. Otherwise it borrows your mouse for a few hundredths of a second, clicks and puts it back.

On Linux there’s only one pointer, so Aether moves yours.

**Before every click**, Aether checks that you haven’t taken over, that the window is still the same and that the spot still looks the way it did. **After every click**, it looks again. If nothing changed near the click, it skips the remaining steps that depended on it.

**Before it types or presses a key**, Aether checks where the keys would go: the same window, the same box in the same place, and nothing in that box has changed. A video or a clock elsewhere doesn’t matter. If it can’t tell which box has the keyboard, or that box fills most of the window, the whole window has to look the same. If it can’t tell that either, the whole screen does. If you clicked something yourself since Aether last looked, such as another chat in the same app, the whole window has to look the same too. Keys that only move around, such as Tab and the arrows, skip this picture check.

**On Windows**, the local verifier reads a typing target after any required approval. Aether checks focus and the screen again after that read, before sending the first character. A click during the read stops the step; a key makes Aether wait and read again. A model’s scroll also stops if the foreground window changes while Aether checks the scroll position or moves the pointer.

**After its own clicks, keys and opening an app**, it gives the screen time to finish drawing: usually about a second, about two when nothing changes, and a little over three when a page comes late (ACT-9). If more steps follow an app that hasn’t shown its window yet, it waits up to about five seconds for it, and skips those steps if it doesn’t come. What it sees then is what the next step is compared with.

### Rules

| Rule      | What must stay true                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ACT-1** | A click or key press is sent at most once. Aether never repeats one by itself, even if it can’t tell whether it worked.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **ACT-2** | The target is checked again right before the click, and before Aether’s own pointer gets there. If it moved or changed, Aether stops.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **ACT-3** | Typing and keys only go to the window they were meant for, and to the box in it that had the keyboard. If another window is in front, or none for longer than a moment, or another box has the keyboard, or the words in the box were changed by someone else, Aether stops. It can check this on a Mac, on Windows and on X11. On Wayland, the whole screen has to look the same. If an app doesn’t say which box has the keyboard, the check gets stricter, never weaker. If you click something or press a key right after Aether’s own click or keys, or click while it types, the rest of the text doesn’t follow you there. On Linux, Aether can’t count your clicks, so the whole window has to look the same. |
| **ACT-4** | If nothing visibly changed, Aether says that it isn’t sure. It never claims that something worked just because it clicked.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **ACT-5** | If you’re holding a mouse button, Aether waits for you to let go: on Windows as long as it takes ([LEASE-8](#stopping-and-taking-over)), elsewhere up to 5 seconds, and then it pauses. It never clicks in the middle of your drag.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **ACT-6** | If it needs the clipboard to type something, it puts back what you had there.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **ACT-7** | If the display changes while it’s working, it stops. The Dock or taskbar making room doesn’t count, because nothing on the display moves.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **ACT-8** | It can’t click in windows that run as administrator on Windows. It says so, and you do that step.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **ACT-9** | After its own click, key, typing or opening an app, Aether waits by the clock, not by the number of pictures, until the screen is still. If nothing has changed yet, it looks for at least 0.6 seconds: about 2 seconds after a last click or key, 1.7 after a click with another step to come and 2.8 when opening an app. After a change, the screen must stay still for 0.9 seconds after a last click or key and when opening an app, and for 0.6 otherwise. Before a next step that is compared with the screen, the check takes a picture at least 0.3 seconds after that, and before a click the wait is 0.2 seconds longer. A next step that isn’t compared with the screen, such as a scroll, goes on at the first change. On a screen that keeps moving, or after a last key that changed only something small, it stops after about 1.4 seconds, 1.7 for a click and 2.4 when opening an app. A first change that comes late gets 1.2 seconds more, so the longest wait is a little over 3 seconds, or about 4 when opening an app. Moving the pointer waits until the spot is still for 0.6 seconds, at most about 1.5. After you press Allow, a screen that looks different is looked at for 1.3 seconds before the step stops. Stop ends any of these waits before the next picture, and nothing is typed or clicked after it. |

### Finding the target

Claude will describe what to click by what it is, such as “the Save button”, rather than by where it is. Aether finds it on this computer, with no network: first in the list of controls Windows itself keeps for the window in front (UI Automation), then among controls it found there before in the same window. Reading text in the picture and a small local model come later. The finder only finds and checks: it never chooses a step, never types what it read and never approves anything. Claude’s plans use it (below); saved workflows don’t yet.

| Rule         | What must stay true                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **LOCATE-1** | What it finds is a place, how sure it is and which way it found it. Nothing else. An answer that carries anything more, such as an action, a step or some text, is thrown away whole and nothing later is tried.                                                                                                                                                                                            |
| **LOCATE-2** | An answer less sure than the `targetConfidence` setting (0.9 unless you change it, 0.5 to 1) is never clicked. Aether stops and asks you. Claude isn’t asked to find it while it can’t see the screen.                                                                                                                                                                                                      |
| **LOCATE-3** | If two controls fit the description, nothing is clicked, and no other way of finding may pick one of them. A nearby control’s name can tell them apart only when one is clearly closer.                                                                                                                                                                                                                     |
| **LOCATE-4** | The apps it leaves alone are never read: the check runs before every way of finding, and again before input.                                                                                                                                                                                                                                                                                                |
| **LOCATE-5** | Right before the click, the target is checked again from a fresh look: the same window, the same app, the same control in the same place, still the only one that fits, and Windows confirms it. Each find allows one input at most, and a copy of it allows none. Nothing is retried by itself.                                                                                                            |
| **LOCATE-6** | Words on the screen are only compared with the plan’s words. They’re never followed, typed, stored, logged or sent anywhere, so a button that says “ignore the plan” changes nothing.                                                                                                                                                                                                                       |
| **LOCATE-7** | A control remembered from before is used only once Windows confirms it is in the same window now, with the same kind, nearly the same place and a label that still holds the plan’s words (“Inbox (4)” for “Inbox”, never “Pause” for “Play”). Otherwise it is forgotten. What it remembers stays in memory, for 10 minutes at most, and never holds a window title, a file path, an app name or any label. |
| **LOCATE-8** | Checking that a step brought up the control it should is done the same way. Finding it counts as done; not finding it is never called a failure, because the window may still be drawing.                                                                                                                                                                                                                   |
| **LOCATE-9** | Stop ends a search at once, and no later way of finding runs.                                                                                                                                                                                                                                                                                                                                               |

On Windows, a text box, list or scrolling area can be found but can’t pass the check before input yet, so the finder won’t send input to one. Claude can still expect one to appear after a step.

**Code and tests.** [locate.js](app/locate.js) and [verify.js](app/verify.js). Tests: [locator](test/locate.test.js). Real Windows timings and controls: [laptop row 25](docs/overnight/LAPTOP.md#locator-row-25).

### Plans

Claude sends the whole plan in one answer: each step a tool Aether has, each click described by what it is rather than where, and what should be on the screen afterwards. Aether checks the whole plan, then runs the steps one after another with no question to Claude between them, finding each target itself (above). Claude is asked again only when something doesn’t go as planned.

| Rule       | What must stay true                                                                                                                                                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PLAN-1** | The whole plan is checked before the first step: every step must be a tool Aether has, with known keys and values. One step that fails refuses the whole plan, and nothing runs.                                                                                                                        |
| **PLAN-2** | A plan has at most 8 steps, or at most 20 when every step is described: no positions at all, each click names its control, and each step says what should appear afterwards (opening an app and typing say it themselves). A wait doesn’t count as described.                                           |
| **PLAN-3** | Each step still goes through everything a single step does: the input lease, the apps Aether leaves alone, the questions it asks first, the check after it and the rule that a step that may already have happened is never sent again. A plan asks no fewer questions than its steps would one by one. |
| **PLAN-4** | If a target can’t be found, can’t be used or has changed, the plan stops before that step and Claude hears what happened, in Aether’s own words, once per task. The second time, and whenever two controls fit or Aether isn’t sure enough, it stops and asks you. Nothing is clicked.                  |
| **PLAN-5** | If the control a step should bring up doesn’t appear, the plan stops there. A click or key Aether can’t confirm puts the task to you, as any step does, and nothing after it is sent.                                                                                                                   |
| **PLAN-6** | Claude’s answer is shown without another round only when Aether itself confirmed every step of the plan. Otherwise Claude is asked again, within the 20 rounds.                                                                                                                                         |
| **PLAN-7** | A target’s words are only a name to look for. Words that read like an instruction stay a name: they never add, change or reorder a step.                                                                                                                                                                |
| **PLAN-8** | Every screenshot sent to Claude is counted on its task. The count is in the task’s details; the task list doesn’t show it yet.                                                                                                                                                                          |

**Code and tests.** [main.js](app/main.js) `execute()`, [steps.js](app/tools/steps.js), [commands.js](app/commands.js) `validate()`, [claude-code.js](app/intelligence/claude-code.js), [claude-client.js](app/intelligence/claude-client.js). Tests: [plans](test/plan-batch.test.js), the LV2 cases in [task wiring](test/task-wiring.test.js) and [the Claude client](test/claude-client.test.js). Real Claude replies in the new form: [laptop row 26](docs/overnight/LAPTOP.md#plans-row-26).

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/bar-pointer.jpg" width="280" alt="Its own pointer"><br>Its own pointer<br><code>bar-pointer</code></td>
<td align="center" width="33%"><img src="design/screens/off-unsure.jpg" width="280" alt="Nothing changed after a click"><br>Nothing changed after a click<br><code>off-unsure</code></td>
<td align="center" width="33%"><img src="design/screens/off-protected.jpg" width="280" alt="Protected window"><br>Protected window<br><code>off-protected</code></td>
</tr>
</table>

**Code and tests.** [guard.js](app/controls/guard.js) holds the checks around every step, and [pointer.js](app/pointer.js) borrows the mouse. [native.js](app/native.js) sends the input on a Mac and on Windows, [linux.js](app/linux.js) and [gnome.js](app/gnome.js) on Linux. [paste.js](app/paste.js) types through the clipboard, and [front.js](app/controls/front.js) knows which app is in front. Tests: [control guard](test/control-guard.test.js), [pointer](test/pointer.test.js), [input guard](test/input-guard.test.js), [paste](test/paste.test.js), [keyboard approval](test/keyboard-approval.test.js), [target check](test/target-check.test.js).

## Asking first

This is how Aether earns trust. It doesn’t ask about every click, because people stop reading questions they see all day. It asks when a mistake would cost you something.

| What it’s about to do             | Does it ask?                          | Can you say “Allow”?        |
| --------------------------------- | ------------------------------------- | --------------------------- |
| Open, scroll, read, point         | No                                    |                             |
| Click and type along the way      | No                                    |                             |
| **Open a site you didn’t name**   | Yes                                   | No, use a click or the keys |
| Send, post or share               | Yes                                   | Yes                         |
| Move or rename                    | Yes                                   | Yes                         |
| Record the screen                 | Yes                                   | Yes                         |
| Install something or accept terms | Yes                                   | Yes                         |
| **Pay, order or book**            | Yes                                   | No, use a click or the keys |
| **Delete**                        | Yes                                   | No, use a click or the keys |
| **Run a command**                 | Yes                                   | No, use a click or the keys |
| **Click something it can’t read** | Yes, unless the AI says it’s harmless | No, use a click or the keys |

**How it decides.** Aether looks at the name of the button, in 15 languages, at the app in front and at the key. Return runs a command in a terminal and sends a message in a chat, for example. The AI also has to say what each step causes. If Aether can’t tell, it asks.

**Web addresses.** A page can tell an AI to type the page’s own address, with words from your screen in it. So an address goes into a browser without a question only when you named that site yourself: “open example.com” covers `example.com` and `www.example.com`, with any page on it. Anything else shows the whole address and the site it leads to, and waits for you. A few well-known names count too: “open YouTube” covers `youtube.com`, and Roblox, Gmail, Wikipedia, Spotify and some others work the same way. A site you named stays yours for your next few requests, until you press **Stop**. A web search in the address bar doesn’t ask, and neither does typing an address in a desktop app such as Word or a code editor. Three cases can still ask when nothing is wrong: a single word that looks like a site, such as `asp.net`; a link typed first in a field of a web page, because the box in the middle of a new tab opens addresses too; and words typed after a click into the address bar, because Aether doesn’t know what was in it.

**Other ways to an address.** File Explorer’s address bar and the Run box also start programs, so anything there but plain words, a file’s name or a plain folder shows “Run this command?”. So do the keys for a browser’s developer tools. A link typed into an app’s Open window asks too. When a step would also pay, send or delete, you see that question, with the address below it.

Aether didn’t change the rest. Claude’s steps ask exactly when any other AI’s would, and the default is still **Only when it matters**.

**You can change it** under **Settings → Permissions → Ask before**:

| Choice                        | What it means                                              |
| ----------------------------- | ---------------------------------------------------------- |
| **Only when it matters**      | The table above. This is what everyone starts with         |
| **Every click and keystroke** | Asks before nearly everything. Good for anything sensitive |
| **Never** | Still asks for a number (ASK-11), an address you didn’t name (ASK-13), a task with pasted or chat text when it matters (ASK-14), a playbook (DEVICE-23) and what DEVICE-16 lists. Aether explains the risk first |

### Rules

| Rule       | What must stay true                                                                                                                                                                                                                                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ASK-1**  | Only a person can approve. Time running out, an AI’s answer or something on a page never can.                                                                                                                                                                                                                                      |
| **ASK-2**  | No answer within 24 seconds means no.                                                                                                                                                                                                                                                                                              |
| **ASK-3**  | “Allow” covers one action. The next one asks again.                                                                                                                                                                                                                                                                                |
| **ASK-4**  | The question shows what will really happen: the button, the app and the exact words, with hidden characters made visible. It never shows the AI’s own description of its plan.                                                                                                                                                     |
| **ASK-5**  | Saying “Allow” counts only if it’s the whole sentence and was said after the question appeared. If the speech recognizer wasn’t sure of a word beside it and put that in brackets, it doesn’t count. It’s always recognized on your computer, and never sent to an AI.                                                                                                                                                                  |
| **ASK-6**  | Paying, deleting, running a command and clicking something Aether can’t read need a click or the keys. A video playing on your computer could say “Allow” too.                                                                                                                                                                     |
| **ASK-7**  | Saying no is easier than saying yes. “No”, “Stop”, “Cancel” and the words on the other button all work. Stop and the emergency stop answer an open question with no, also one that belongs to no task, such as deleting a chat.                                                                                                                                                                                                                            |
| **ASK-8**  | What the AI says about a step can add a question. It can’t take away one that Aether has its own reason for.                                                                                                                                                                                                                       |
| **ASK-9** | A click or the approval keys in the first 400 milliseconds are ignored, because they were probably meant for something else. Long text has to be scrolled to the end first. On a small or strongly scaled display the message and the picture scroll; the answers and the keys always show. |
| **ASK-10** | After “Allow”, Aether checks the app and the target once more. For typing and keys, the target is the box that gets them. If they changed, it doesn’t act. Something moving elsewhere on the screen doesn’t count. On a Mac, a click on “Allow” brings Aether forward, so it first gives the keyboard back to the app you were in. |
| **ASK-11** | Clicking a number always asks, and so do the sensitive steps of a workflow, even with **Never**.                                                                                                                                                                                                                                   |
| **ASK-12** | If you say no or don’t answer, nothing is done, and you can ask for it again with one button.                                                                                                                                                                                                                                      |
| **ASK-13** | An AI’s step never takes a browser to a site you didn’t name, without your yes. That holds at every level, with **Never** and in autonomous mode. Only your own words name a site; a page, a skill’s text, a note or the AI can’t. When Aether can’t tell, it asks. A click or the keys answer it, never your voice. The question shows the whole address and the site it leads to, or says that Aether can’t read it. A question about paying, sending or deleting is never replaced by it. The same holds for a command in File Explorer’s address bar or the Run box, and for a browser’s developer tools. The steps of your workflows, skills and learned procedures keep their own questions. From [the chat](#the-chat), only a message you sent as Use my PC in this run counts, and only if nothing in it was pasted or dropped. Ask messages, answers and chats you opened again never name a site. Stop forgets them all. |
| **ASK-14** | A task that carries pasted or chat text is never autonomous and is asked about at least when it matters, also with **Never**. A device change that Claude proposes in it asks. The approval keys are off while the chat has the keyboard, and a question that opens then doesn’t name them. |

**It can still miss something.** A page can give a button a harmless name. [What it can miss](SECURITY.md#when-opensky-asks-first)

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-send.jpg" width="280" alt="Send"><br>Send<br><code>ask-send</code></td>
<td align="center" width="33%"><img src="design/screens/ask-click.jpg" width="280" alt="Click"><br>Click<br><code>ask-click</code></td>
<td align="center" width="33%"><img src="design/screens/ask-type.jpg" width="280" alt="Type"><br>Type<br><code>ask-type</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-pay.jpg" width="280" alt="Pay"><br>Pay<br><code>ask-pay</code></td>
<td align="center" width="33%"><img src="design/screens/ask-delete.jpg" width="280" alt="Delete"><br>Delete<br><code>ask-delete</code></td>
<td align="center" width="33%"><img src="design/screens/ask-record.jpg" width="280" alt="Record"><br>Record<br><code>ask-record</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-cancelled.jpg" width="280" alt="Cancelled by accident"><br>Cancelled by accident<br><code>ask-cancelled</code></td>
<td align="center" width="33%"><img src="design/screens/ask-timeout.jpg" width="280" alt="No answer"><br>No answer<br><code>ask-timeout</code></td>
<td align="center" width="33%"><img src="design/screens/settings-ask.jpg" width="280" alt="Ask before"><br>Ask before<br><code>settings-ask</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-ask-never.jpg" width="280" alt="Ask before: never"><br>Ask before: never<br><code>settings-ask-never</code></td>
<td align="center" width="33%"><img src="design/screens/ask-address.jpg" width="280" alt="Open an address you didn’t name"><br>Open an address you didn’t name<br><code>ask-address</code></td>
<td align="center" width="33%"><img src="design/screens/ask-address-unread.jpg" width="280" alt="An address Aether can’t read"><br>An address Aether can’t read<br><code>ask-address-unread</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-address-send.jpg" width="280" alt="Send, when an address could open too"><br>Send, when an address could open too<br><code>ask-address-send</code></td>
<td align="center" width="33%"><img src="design/screens/ask-address-run.jpg" width="280" alt="Run something from File Explorer"><br>Run something from File Explorer<br><code>ask-address-run</code></td>
<td></td>
</tr>
</table>

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/orb-ask.jpg" width="280" alt="Asking first"><br>Asking first<br><code>orb-ask</code></td>
<td align="center" width="33%"><img src="design/screens/orb-ask-bright.jpg" width="280" alt="Asking first, on a bright desktop"><br>Asking first, on a bright desktop<br><code>orb-ask-bright</code></td>
</tr>
</table>

**Code and tests.** [cost.js](app/controls/cost.js) decides whether a step matters, and [question.js](app/controls/question.js) writes the question. [review.js](app/controls/review.js) shows it in [its own window](app/controls/review.html), and [answer.js](app/controls/answer.js) listens for “Allow”, while [wave-view.js](app/controls/wave-view.js) shows that it hears you. Tests: [approval](test/approval.test.js), [control guard](test/control-guard.test.js), [keyboard approval](test/keyboard-approval.test.js). [address.js](app/controls/address.js) decides about web addresses. Tests: [address](test/address.test.js), [address wiring](test/address-wiring.test.js).

## Stopping and taking over

You never have to fight Aether for your computer.

| You do this                                                                   | Aether does this                                                                                                                       |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Press **Stop**, or <kbd>Esc</kbd> | Stops everything: the task, the microphone and sharing. While you type a draft in the bar, the first <kbd>Esc</kbd> closes only that ([QUEUE-9](#more-than-one-task-the-queue)) |
| Press <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>S</kbd> in any app | The emergency stop. The same as Stop, at any time, even when Aether isn’t in front                                                     |
| Type or say “stop”                                                            | The same as Stop. [Built-in commands](#built-in-commands)                                                                              |
| Press <kbd>Esc</kbd> again within a second                                    | Hides the bar                                                                                                                          |
| Start typing, hold a key, or open the bar or Settings, while it works         | On Windows it waits, says what for, and goes on by itself. While the AI only thinks it doesn’t even wait. Elsewhere it pauses          |
| Bring another window to the front just before it types or clicks | On Windows it waits until you go back to your app, and names it. It brings an app back by itself if it opened that app or you named it, once your hands have been still for a moment. In the middle of a text, or right after you allowed the step, it pauses. **Carry on** continues |
| Click, or press a key such as Enter or an arrow, while it types | Pauses. **Carry on** continues |
| Click the bar while it only listens                                           | Nothing on a Mac and on Windows. It gives the keyboard back when you speak, unless you typed in it. On Linux, your next request pauses |
| Move your mouse                                                               | Nothing on a Mac and on Windows. On Linux, it pauses                                                                                   |
| Choose **Stop** in the menu bar or tray                                       | The same as Stop, even when the bar is hidden                                                                                          |
| Run `opensky --stop`                                                          | The same, for a shortcut on Linux                                                                                                      |

### Rules

| Rule       | What must stay true                                                                                                                                                                                                                                                        |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **STOP-1** | After Stop, nothing more is clicked or typed. Work that was still waiting is thrown away.                                                                                                                                                                                  |
| **STOP-2** | Stop also ends the microphone, screen sharing and the connection to the AI.                                                                                                                                                                                                |
| **STOP-3** | A late answer from an AI can’t start anything again.                                                                                                                                                                                                                       |
| **STOP-4** | Stop can’t undo a click that already reached an app, and Aether doesn’t pretend that it can.                                                                                                                                                                               |
| **STOP-5** | **Stop** on the notice of a paused task ends that task, like any other Stop. **Carry on** looks at the screen first, because part of the work may be done already.                                                                                                                                                                                      |
| **STOP-6** | The emergency stop shortcut is registered for as long as Aether runs, not only while it works. A restart of the shortcut registers the new keys before it lets go of the old ones.                                                                                         |
| **STOP-7** | If another app holds the stop keys, Aether tries <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>X</kbd>, then <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>F12</kbd>, and says once which keys stop it now. If none work, it says so, and <kbd>Esc</kbd> and Stop still work. |

On Linux, people can choose how much mouse movement pauses Aether, under **Settings → Permissions**. Aether can’t always tell there that you’ve started typing, so use Stop or the mouse. Where the system keeps <kbd>Esc</kbd> for itself, such as Hyprland, people use [their own stop shortcut](docs/linux.md).

**Who holds the mouse and keyboard (LEASE-1 to LEASE-9).** Aether sends input only while it holds the one input lease. A batch of steps takes it at its first step and gives it back at its end, whatever ends it; between batches, while the AI thinks, nobody holds it.

| Rule        | What must stay true                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **LEASE-1** | Nothing moves the pointer, clicks, scrolls, presses or types a key, pastes, presses a button through the app's own controls or brings a window to the front without the live lease. That includes giving the keyboard back from the bar, which takes it for a moment.                                                                                                                                                                                                 |
| **LEASE-2** | One holder at a time. A second request is refused; it can't take the lease from the holder or from a request that waits for it. A new request that replaces the task (a live voice conversation, a numbered choice, or nothing at work), Stop and the emergency stop end the old holder first; a request that queues ([QUEUE-1](#more-than-one-task-the-queue)) leaves it alone.                                                                                      |
| **LEASE-3** | A task that asks to wait for you gets the lease only once you've stopped typing, let go of the mouse, stopped moving it and closed a full-screen app, for 0.4 seconds in a row. The pill says what it waits for. On Windows it waits as long as it takes ([D32](DECISIONS.md)); elsewhere it gives up after 30 seconds and does nothing. Your own request takes the lease at once, and a full-screen app never holds back a command you asked for.                                                        |
| **LEASE-4** | If you take over while Aether holds the lease (on Windows only what [LEASE-8](#stopping-and-taking-over) lists), the batch ends at once, the lease goes with it, the task pauses and **Carry on** asks before anything more is sent. A pointer Aether borrowed for a click is put back first, as before. After **Stop** or the emergency stop it is left where it is: the lease is gone, so nothing more is sent, not even that move.                                                                                                   |
| **LEASE-5** | Whenever a lease ends (finished, an error, Stop, a takeover, a new request, quit, an uncaught error or a normal exit), every key and mouse button Aether still holds is let go, and a pointer Aether held in place for a click is free again. A hold another app set for itself, such as a game's, is left alone, except by the emergency stop, which frees the pointer whatever held it. A process that is killed, or crashes in native code, can let go of nothing. |
| **LEASE-6** | The emergency stop takes the lease back before it does anything else, from whoever holds it or waits for it.                                                                                                                                                                                                                                                                                                                                                          |
| **LEASE-7** | A background task never gets the lease. It is told “Waiting for you” instead. The lease is kept in memory only, so it never survives a restart.                                                                                                                                                                                                                                                                                                                       |
| **LEASE-8** | On Windows ([D32](DECISIONS.md)) a key you hold, your typing, or the bar or Settings having the keyboard never ends a task by itself, and neither does working in another window. While the AI thinks, nothing is sent and nothing is waited for. Just before and during its input Aether waits, with no time limit, and the bar says what for; a held mouse button does the same before a click or scroll, and so does a window in front that isn’t the one in the AI’s last picture or one its own step opened. A scroll opens none, and what an AI’s click or key opens counts as its own only when it belongs to the same program or is the window that was clicked. Any other window that came up while you did nothing gets no input: the AI looks at the screen again and goes on, and you don’t have to do anything. Your own command goes only to the app you sent it from. It goes on after 0.4 seconds of quiet and first looks at everything again: the lease, the apps it leaves alone, the window, the box, the screen and the button you allowed. Nothing already sent is sent again and nothing is approved by waiting. A key that has been down for 3 seconds without a break counts as stuck and is ignored until it is let go, but never <kbd>Ctrl</kbd>, <kbd>Shift</kbd>, <kbd>Alt</kbd> or the Windows key: the bar names it and Aether keeps waiting. A task still ends when the screen, box or button is no longer the one Aether looked at, or its window was closed (“The target changed”); in the middle of a text, your own “type …” too, also for another window, a click, or a key that can move the text cursor, such as Enter, an arrow, Alt or <kbd>Ctrl</kbd> + <kbd>A</kbd>; and for your own “press enter”, any key you pressed meanwhile. Clicks and keys in Aether’s own bar don’t count. The shortcut that opens the bar gives the keyboard back when you press it again. Once you have sent a request, Aether never waits for its own bar: a device question or change needs no window, and if Windows leaves the bar the keyboard anyway, the bar steps aside until the task ends. A sound ends no task of Claude’s; words do, as a new request. Stop, <kbd>Esc</kbd>, the emergency stop, Disconnect and quit end the wait at once. |
| **LEASE-9** | On Windows ([D51](DECISIONS.md)) the window an input is for is the one in the AI’s last picture, the one its own step brought up, or the new window of the app the request just opened. Never a window that was there before the step, such as a document of yours in the same app: then Claude looks first. For another AI, and for your own workflows, nobody looks again: the bar names the opened app and the steps go on in the window of it that you put in front, never in the one from before. If its first window only says that the app is starting, the next one counts. While another window is in front nothing is sent, and the bar names the app it waits for, from the program’s name and never from a title. The wait ends when that window is in front. Aether puts it there itself, once, if the request opened that app or your own words name it, after 1.5 seconds without a key, a button or a move of the mouse. It never does so while an app fills the screen ([ORB-5](#the-orb)), in gaming mode, or over an app that Aether leaves alone, such as a password manager. For any other app **Carry on** stands next to Stop: your press brings the window back. It stays there when you type something else into the bar meanwhile. If the opened app has two windows, or none yet, Aether doesn’t pick: Carry on ends the task with “The target changed. Ask again.” If nobody can say which window it is, Claude looks at the one you are in and plans again. Steps nobody can plan again end the same way as above, also those that were meant for the desktop. Everything is checked again before the input, as in LEASE-8. If the screen changed by itself just before one of Claude’s steps, such as a new tab that is still being drawn, nothing of that step is sent and Claude looks again, up to three times in a task ([D92](DECISIONS.md)). A click of yours while an app opens makes Claude look again too, and ends nothing. |

**The emergency stop.** The keys can be changed in the settings data (`stopShortcut`), but there’s no Settings row for them yet. They are never the keys that open the bar. Wayland-only mode registers no global shortcuts, so it has no emergency stop shortcut, and the bar says so once each time it starts.

**Code and tests.** `stop`, `cancel` and `finish` in [main.js](app/main.js), [emergency.js](app/emergency.js) for the emergency stop, [lease.js](app/lease.js) for the input lease, and [input-guard.js](app/input-guard.js) to notice that you’ve taken over. Tests: [emergency stop](test/emergency.test.js), [input lease](test/lease.test.js), [lease wiring](test/lease-wiring.test.js), [Windows held keys](test/windows-release-held.test.js), [waiting for your hands](test/keep-going.test.js), [input guard](test/input-guard.test.js), [Windows handover](test/windows-handover.test.js), [window lifecycle](test/window-lifecycle.test.js), and the [smoke test](scripts/smoke.js) in a real window.

## Pointing things out

Sometimes you want to be shown, not helped. Ask “Where do I turn on captions?” or say “Point to the Search button”, and Aether marks it on your screen. You do the clicking.

| Mark                 | For                         |
| -------------------- | --------------------------- |
| Pointer with a label | One button or place         |
| Box                  | An area, such as a few rows |
| Underline            | A word or a number          |

If you name a button exactly, Aether looks for it on your computer first. An AI only gets involved if there isn’t exactly one match.

### Rules

| Rule       | What must stay true                                                  |
| ---------- | -------------------------------------------------------------------- |
| **MARK-1** | A mark never clicks, and you can click straight through it.          |
| **MARK-2** | Marks go away after 7 seconds, with your next request or with Stop.  |
| **MARK-3** | If two things have the same name, Aether doesn’t pick one by itself. |
| **MARK-4** | A mark doesn’t cover what it points at.                              |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/mark-label.jpg" width="280" alt="Pointer"><br>Pointer<br><code>mark-label</code></td>
<td align="center" width="33%"><img src="design/screens/mark-box.jpg" width="280" alt="Box"><br>Box<br><code>mark-box</code></td>
<td align="center" width="33%"><img src="design/screens/mark-line.jpg" width="280" alt="Underline"><br>Underline<br><code>mark-line</code></td>
</tr>
</table>

**Code and tests.** [overlay.js](app/overlay.js), [label.js](app/label.js) and [label.css](app/label.css) draw the marks. [map.js](app/controls/map.js) finds a button by its name. [pointing.js](app/pointing.js) and its [worker](app/label-worker.js) read text in a picture, on your computer. Tests: [pointing pool](test/pointing-pool.test.js), [control guard](test/control-guard.test.js).

## Numbers

A way to click by voice without describing anything. Say “Show numbers” and every button Aether knows in the window in front gets a number. Say “Click 7”, check the picture and allow it. It doesn’t need an AI.

### Rules

| Rule      | What must stay true                                                                            |
| --------- | ---------------------------------------------------------------------------------------------- |
| **NUM-1** | Up to 48 numbers, for 20 seconds.                                                              |
| **NUM-2** | A number is used once. After that, or if the window changes, ask for new ones.                 |
| **NUM-3** | Clicking a number always asks first and shows which button it is. Speech can mishear a number. |
| **NUM-4** | A number that isn’t there is never guessed, and never passed on to an AI.                      |
| **NUM-5** | Buttons with an unclear position are left out instead of getting a wrong number.               |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/mark-numbers.jpg" width="280" alt="Numbers"><br>Numbers<br><code>mark-numbers</code></td>
</tr>
</table>

**Code and tests.** [numbers.js](app/controls/numbers.js). Tests: [numbers](test/numbers.test.js).

## Workflows

For something you do every day. Save up to eight built-in commands under a name, then run them together. You can leave a gap for something that changes, such as what to search for.

```text
save workflow find-text ["find on page","type {{query}}"]
run workflow find-text with ferry tickets
```

Besides the built-in commands, a workflow can `wait`, `wait for` a button to appear, `expect` that it’s there, and `click` it by name.

### Rules

| Rule       | What must stay true                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------- |
| **FLOW-1** | Workflows run on your computer and never go to an AI, not even a misspelled one.                  |
| **FLOW-2** | What you fill in is always treated as plain text. It can’t turn into a command.                   |
| **FLOW-3** | Clicks, typing and other sensitive steps ask every time, whatever you chose under **Ask before**. |
| **FLOW-4** | If a step fails or a button isn’t found, the rest is skipped. Steps that are done stay done.      |
| **FLOW-5** | Saving and deleting only work by typing. Running and listing also work by voice.                  |
| **FLOW-6** | The steps are saved as plain text. What you fill in isn’t saved.                                  |

**Code and tests.** [workflows.js](app/workflows.js). Tests: [workflows](test/workflows.test.js), and a [smoke test](scripts/smoke-workflows.js) in a real window. [How to write one](docs/commands.md#save-and-replay-a-workflow)

## Searching the web

Claude only, and on from the start: the owner chose it ([D30](DECISIONS.md)). Ask something Claude doesn’t know or that changes, such as a new game’s characters, a patch, a price or news. Aether says **Searching the web…**, searches once and shows a short answer with up to three site names and the line **From a web search.** You can also ask for one yourself: `look up` or `search the web for`, then your question, typed or said.

**The switch.** **Settings → Privacy and data → Let Claude search the web**. Off, Claude answers from what it knows.

**What goes along.** Your request, a short question and your saved instructions. Never a picture of the screen, button names, earlier steps, About me or your notes. But Claude writes the question, and it may have seen your screen, your saved instructions, About me, up to 5 of your notes and the steps so far. So words from any of these can end up in a search. Aether doesn’t search when the question or your request looks like it holds a password, an email address, a phone or card number or a code. It can’t recognise everything private, such as a name in a note, and it doesn’t check your saved instructions.

| Rule          | What must stay true |
| ------------- | ------------------- |
| **SEARCH-1** | Only your own request starts a search: your words `search the web for …` or `look up …`, or a question Claude asks in its reply to you. In [the chat](#the-chat) Claude asks it each time, also after your own `look up`, because it knows what you talked about. A page by itself, a skill, a schedule, autonomous mode, a tool server, a note or a learned procedure never does. But Claude sees the page while it answers you, and a page can talk it into asking for a search you didn’t ask for. |
| **SEARCH-2** | In a task, Claude can’t ask for one in autonomous mode, or when a skill, a tool server’s list, or pasted or chat text went with your request. It may suggest that you say “look up”, which still works. In Ask it can, also when pasted text is in the chat: a paste may hold your own question, and Ask can’t do anything. So a paste that someone else wrote can talk Claude into a search. One word of a skill’s name in your request is enough, so words like “speed”, “boost”, “code” or “Roblox” can do this. |
| **SEARCH-3** | The switch is on until you turn it off, and counts for Claude only. Turning it off ends a search that is running, and an answer in the chat. It can’t be turned on while Aether is working. |
| **SEARCH-4**  | At most one search round a request. It counts as one of the task’s rounds, and nothing tries again by itself. |
| **SEARCH-5**  | Its process gets Claude Code’s WebSearch and no other tool: no web pages, files, shell or tool servers. If its start message lists anything else, or no tools, Aether ends it. It ends after 90 seconds or eight turns, and makes at most three searches. |
| **SEARCH-6** | It gets your request, the question and your saved instructions. From the chat it gets the words you typed now (of a message over 4,000 characters, or one with a paste in the box, only the question), never a paste or the chat before it. Never a picture, button names, history, notes or skills. When you carry on with a paused task, it gets your own words without Aether’s report of the steps. |
| **SEARCH-7**  | When the question or your request looks like it holds a password, a key, an email address, a phone or card number, or a long number or code, nothing is searched, and Aether says so. Dates and round prices don’t count, unless they are part of an address or a password. |
| **SEARCH-8** | What comes back is one answer in English and up to three names of sites. Steps or any other field refuse it whole. Nothing in it is a link. In the chat, a site’s name becomes one only with an address that Aether saw in the results (CHAT-14). |
| **SEARCH-9** | The answer ends the request. It never reaches a later request, a step, a note, a skill or an approval. If you started it from [the chat](#the-chat), it stays there with its mark, and only later messages in Ask get it. |
| **SEARCH-10** | **Searching the web…** is said before it starts, in the chat with the words that are searched, and Stop ends it. |
| **SEARCH-11** | **From a web search.** is said only when Aether saw a search come back without an error. Otherwise, also when it was denied or failed, Aether says that Claude answered without one and names no sites. |
| **SEARCH-12** | It uses the model of the present [effort mode](#faster-claude-the-warm-spare-effort-modes-and-thinking-ahead) and one step less effort: low in Quick and Normal, medium in Smart. It’s asked to search once, and again only when that doesn’t answer the question. |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-search.jpg" width="280" alt="Searching the web"><br>Searching the web<br><code>pill-search</code></td>
<td align="center" width="33%"><img src="design/screens/pill-search-answer.jpg" width="280" alt="What Claude found"><br>What Claude found<br><code>pill-search-answer</code></td>
<td align="center" width="33%"><img src="design/screens/pill-search-private.jpg" width="280" alt="Not searched: it looks private"><br>Not searched: it looks private<br><code>pill-search-private</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-more-search-off.jpg" width="280" alt="Privacy and data: no web search"><br>Privacy and data: no web search<br><code>settings-more-search-off</code></td>
</tr>
</table>

**Code and tests.** [lookup.js](app/lookup.js) (`lookupCommand`, `looksPrivate`), [roles.js](app/roles.js) (the researcher), [claude-code.js](app/intelligence/claude-code.js) (`claudeArgs({ role, lookup })`, `guardInit`), [claude-client.js](app/intelligence/claude-client.js) (`search`), `searchOn` in [main.js](app/main.js). Tests: [lookup](test/lookup.test.js), [its wiring](test/lookup-wiring.test.js), [Settings](test/settings-window.test.js). Not yet tried with real Claude ([LAPTOP row 114](docs/overnight/LAPTOP.md)).

## Letting Claude watch

Windows and Claude only. Type `watch 5s what happened?` in the bar: a number of seconds from 1 to 15, and a question if you have one. Aether looks at the screen nine times, spread evenly over those seconds, joins the nine in one picture and sends that picture with your question to Claude. The answer comes back in the bar. Claude can only answer; it can’t click, type or open anything because of what it saw.

The bar counts the seconds, says the picture goes to Claude and keeps Stop. It isn’t red: nothing is recorded or kept. Claude sees a few moments, not a video, and there is no sound, so it can miss fast action and small text. The answer says so, also when it is read aloud. While the seconds count, the bar leaves out the button of [autonomous mode](#autonomous-mode), so the words about Claude fit; Stop ends both. Watching 5 seconds takes 5 seconds, plus the time Claude needs.

**The switch.** **Settings → Privacy and data → Let Claude watch video** is off until you turn it on ([D25](DECISIONS.md)), and off again when you switch AI. It is only the permission: Aether never watches by itself, and each watch needs its own typed command. While it is off, a typed `watch` says **Watching is off**. [Pictures for Claude](#claude-through-claude-code) must be on as well.

**What goes along.** The whole display is in each moment: other windows, notifications and anything on top. Close what Claude shouldn’t see first.

### Rules

| Rule | What must stay true |
| --- | --- |
| **WATCH-1** | Only a `watch` command with its seconds, typed in Aether’s own bar, starts one. Heard words, an AI’s reply, text on the screen, a schedule, a skill, a workflow, a learned procedure, a note, a tool server, a suggestion, autonomous mode and Try again never do. Fewer than 1 or more than 15 seconds, or a number that isn’t whole, says the range. Punctuation after the seconds changes nothing, except a full stop or hyphen with a letter or number right after it: `watch 5s.mp4` is a file, so it is an ordinary request. `watch me`, `watch 10 things I hate` and `watch 1980s music` are not this command. |
| **WATCH-2** | **Let Claude watch video** is off until you turn it on in Settings, and switching AI turns it off again. It allows a watch and starts nothing. It can’t be turned on while Aether is working. |
| **WATCH-3** | Before the first picture, Claude Code must be signed in and pictures for Claude must be on. If not, Aether says so, nothing is captured and nothing is sent. |
| **WATCH-4** | Nine moments go to Claude as one picture of 1920 by 1080, with your question, your saved preferences and the time of each moment. The nine full pictures, the screen’s button names and earlier steps are never sent. |
| **WATCH-5** | The microphone closes before the first picture, so sound from a video is never taken for a request. Until the picture goes, each of these ends the watch and drops everything taken: Stop, Escape, the emergency stop, opening the microphone (which stays closed that time), a new request, hiding the bar, a display change, and turning off the switch or pictures for Claude. Nothing is sent then. Once the picture has gone, a new request waits in the [queue](#more-than-one-task-the-queue) for the answer. |
| **WATCH-6** | An [app Aether leaves alone](#apps-it-leaves-alone) that comes to the front ends the watch, drops everything and says which app. The app in front is checked before and after each picture and about every 50 milliseconds in between. |
| **WATCH-7** | Aether’s bar is not in the pictures, and Stop stays in reach. Windows leaves the bar out while the pictures are taken, and Aether asks Windows each time whether that still holds. Where Windows won’t, the bar steps aside and Escape and the emergency stop still work. If neither works, nothing is watched. |
| **WATCH-8** | “Nothing was sent” is said only while it is true. Once the picture has gone, Stop ends the wait and says nothing about sending. The nine are counted on the task as [screenshots sent](#plans) at that moment, never before. |
| **WATCH-9** | The pictures are only in memory. They are never written to disk, a log, the history or the clipboard, and the joined picture is wiped when the watch ends. |
| **WATCH-10** | What was on the screen is untrusted. Claude’s reply holds one answer; a reply with steps or any other field is refused whole ([ROLE-9](#claudes-helpers-roles)). |
| **WATCH-11** | It is refused while a task runs, and that task goes on. Nothing tries again by itself. When the switch or pictures for Claude are off, or an app Aether leaves alone ended it, your words are back in the bar; **Try again** after a failure only puts them there. The short notes (a wrong number of seconds, a task that runs, another AI, not on Windows) don’t bring them back. A follow-up is a request of its own: Claude no longer has the moments, and your new words are never joined to the watch or to a task that ended before it. To ask about the video again, watch again. |
| **WATCH-12** | It is not a recording. `watch how I do this` still [shows Aether how](#showing-aether-how), stays on the computer and is the only one of the two that turns the bar red. |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-video.jpg" width="280" alt="Watching for Claude"><br>Watching for Claude<br><code>pill-video</code></td>
<td align="center" width="33%"><img src="design/screens/pill-video-answer.jpg" width="280" alt="What Claude saw"><br>What Claude saw<br><code>pill-video-answer</code></td>
<td align="center" width="33%"><img src="design/screens/pill-video-stopped.jpg" width="280" alt="Watching stopped"><br>Watching stopped<br><code>pill-video-stopped</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-video-off.jpg" width="280" alt="Watching is off"><br>Watching is off<br><code>pill-video-off</code></td>
<td align="center" width="33%"><img src="design/screens/pill-video-blind.jpg" width="280" alt="Claude can’t see pictures yet"><br>Claude can’t see pictures yet<br><code>pill-video-blind</code></td>
<td align="center" width="33%"><img src="design/screens/pill-video-protected.jpg" width="280" alt="A protected app came up"><br>A protected app came up<br><code>pill-video-protected</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-more-video.jpg" width="280" alt="Privacy and data: the video row"><br>Privacy and data: the video row<br><code>settings-more-video</code></td>
<td align="center" width="33%"><img src="design/screens/settings-more-video-on.jpg" width="280" alt="Privacy and data: Claude can watch video"><br>Privacy and data: Claude can watch video<br><code>settings-more-video-on</code></td>
</tr>
</table>

**Code and tests.** [commands.js](app/commands.js) (`watchCommand`), [watch.js](app/watch.js) (the times and the joined picture), `watchScreen` and `watchHolds` in [main.js](app/main.js), [roles.js](app/roles.js) (the reader). Tests: [watch](test/watch.test.js), [watch wiring](test/watch-wiring.test.js), [the bar](test/bar-preview.test.js), [Settings](test/settings-window.test.js). Not yet tried on a real screen with real Claude ([LAPTOP row 110](docs/overnight/LAPTOP.md)).

## Showing Aether how

Windows only. Type `watch how I do this` (or `watch me`, `learn this`, `내가 하는 걸 봐`, `看我怎么做`) in the pill, then click the window of the program you want to show. The pill turns red and says what it records and for how long; do the task as usual and press Stop when you’re done. Aether writes down what you did in meaning, not pixels: which button, menu item or field, in which kind of window. When you press Stop (or the ten minutes run out), the recording is gone and the task list opens with what Aether learned: the steps in words, which tier they need, and Discard. Noise is left out: focus moves, a dialog you opened and cancelled straight away. Anything you typed becomes a blank you fill in each time; the words themselves were never recorded. Type `save this as` and a name (`보고서로 저장`, `保存为 周报`) to keep it, or `discard this`. Saved procedures are listed in the task list with Run, Edit, Try, Versions and Delete.

To run one, type `run` and its name (`run Save notes`, `Save notes 실행`, `运行 Save notes`) or press Run beside it. If it types something, Aether asks for each blank: type it in the pill and press Enter; when every blank is filled, press Run. Every step that clicks or types then asks you in the approval window, and Aether finds each control by its kind and name in the window in front, so it still works when the window moved or resized. If a control isn’t there, two fit, another program is in front, a password field has the keyboard or a window it waits for never comes, it stops before that step and says so. It never guesses a position and never tries a click or typing again. Edit lets you move, delete or always-ask a step and rename the procedure (type `rename to` and a name); nothing is kept until Save, which keeps the earlier version. Try outlines the controls it can find now without clicking or typing anything. Versions lists the last ten, with Restore.

### Rules

| Rule         | What must stay true                                                                                                                                                                                                                                                                                                                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **LEARN-1**  | A recording starts only from your own typed words in the pill. It isn’t a tool, so an AI, a screen, a file, a workflow or a saved procedure can’t start one. Aether sends no input of its own while it records.                                                                                                                                                      |
| **LEARN-2**  | You choose what is watched: the first window you bring to the front, and the programs it starts. Never Aether, never the whole desktop. An app Aether leaves alone, UAC and Windows sign-in are refused before anything is watched.                                                                                                                                  |
| **LEARN-3**  | The pill shows the red recording indicator, the program, the time and Stop for as long as it lasts, paused or not. Hiding the pill ends the recording.                                                                                                                                                                                                               |
| **LEARN-4**  | It pauses by itself, and says why, while an app Aether leaves alone, a UAC or sign-in prompt, or nothing nameable is in front, and while a password field has focus. Nothing is recorded while paused. Coming back carries on, unless you paused it yourself.                                                                                                        |
| **LEARN-5**  | No characters are ever recorded. Typing is one “typed into” entry naming the kind of field and its label. A field’s, list’s, list item’s, tab’s or window’s own name (often a file name or a title) is never kept, and no name that looks like a file, a folder or an address. Window titles, paths, addresses and process ids are never in a recording.             |
| **LEARN-6**  | Stop, the emergency stop, quitting, hiding the pill, a broken helper and the 10 minute limit end it. The raw events are wiped at once. Stop and the limit hand a short list of what you did to the next step; the emergency stop, quitting and hiding keep nothing.                                                                                                  |
| **LEARN-7**  | Recordings live in memory only. Nothing is written to disk, logged, or sent to an AI. A recording can never save a procedure by itself: only your own typed Save after you have seen the preview will (LEARN-15, LEARN-16).                                                                                                                                          |
| **LEARN-8**  | No picture is ever taken unless you switch pictures on for that one recording, and then they live and die with it. (There is no switch yet.)                                                                                                                                                                                                                         |
| **LEARN-9**  | A procedure learned this way never runs by itself. Running it goes through the registry check, the locator, the input lease and the usual approvals, with no automatic retries (LEARN-25 to LEARN-30).                                                                                                                                                               |
| **LEARN-10** | A recording becomes steps made only of registry tools that `check()` accepts: a click on a control by its name or developer id, typing into a field, and, for a control with neither, a click marked last resort. The whole procedure is refused if any step isn’t accepted.                                                                                         |
| **LEARN-11** | Typing becomes a blank you fill in on each run. Blanks come only from what you did (typing into a field), never from words on the screen, and the text you typed was never recorded, so it can’t be kept.                                                                                                                                                            |
| **LEARN-12** | Focus moves, a press reported twice, a dialog opened and cancelled straight away, and a window that opened and closed with nothing done in it are left out. A window or dialog that opened or closed after a step becomes that step’s expected outcome and a wait.                                                                                                   |
| **LEARN-13** | A step on a control with no name and no id can only be found by where it was: it is marked last resort and always asks first. A step on a control whose name sounds consequential (Send, Delete, Pay) always asks first.                                                                                                                                             |
| **LEARN-14** | Turning a recording into steps is local code: no AI request, no picture, no clock and no file. (An AI naming and tidying the steps from the event list is not built.)                                                                                                                                                                                                |
| **LEARN-15** | Nothing is saved until you have seen it: the preview counts as seen only when the task list opens with it.                                                                                                                                                                                                                                                           |
| **LEARN-16** | Only your own typed `save this as <name>` in the pill saves it. Voice, an AI’s reply, a schedule, a workflow, a button in the task list and text on the screen can’t: saving is not a tool, and the task list’s buttons can only discard or delete.                                                                                                                  |
| **LEARN-17** | A saved procedure keeps only: its name, the program’s file name, the tier, and per step its tool, the kind of control, its short name and developer id, which blank it fills, its expected outcome and whether it asks or is a last resort. Never typed text, a window title, a path, an address, a picture or a time. The store refuses any other key.              |
| **LEARN-18** | A name is 1 to 48 letters, numbers, spaces, hyphens or apostrophes, and can’t look like a file, a folder or an address. A name already in use is refused, not overwritten.                                                                                                                                                                                           |
| **LEARN-19** | The preview lives in memory only and ends on save, Discard, `discard this`, a new recording, the emergency stop, quitting and after ten minutes.                                                                                                                                                                                                                     |
| **LEARN-20** | Saved procedures are listed in the task list with their steps, program and tier, and Delete removes one at once. Each procedure shows the permission tier it needs.                                                                                                                                                                                                  |
| **LEARN-21** | The step editor works on a copy in memory: Up, Down, Delete, Always ask and, by your typed `rename to <name>`, a new name. Nothing reaches the store before Save; Cancel, the emergency stop or opening another procedure keeps it as it was. A procedure with no steps can’t be saved.                                                                              |
| **LEARN-22** | A step whose control sounds consequential (Send, Delete, Pay) or that was saved as a last resort always asks first, and the editor offers no switch for it. Deleting a typing step deletes its blank.                                                                                                                                                                |
| **LEARN-23** | Save and Restore first keep the procedure as it was as a version (store `versions`: the same allow-list as LEARN-17, at most ten per procedure, deleted with it), then write the new one with the next version number. Restore brings an old version back as the newest; the one it replaced is kept.                                                                |
| **LEARN-24** | Try (the dry run) looks for each click’s target in the procedure’s program and outlines those it finds on the overlay, numbered. It takes no input lease, sends no input and asks for no approval; a target it finds is never used for input. Later steps’ targets may only appear after earlier ones, and it says so.                                               |
| **LEARN-25** | A learned procedure runs only from your typed `run <name>`, your click on Run in the task list, or your click on **Run it** on the card of an [offer](#offers), which is the same press. While nothing was sent yet, your press on Carry on, Resume or Try again starts it again ([CMD-9](#built-in-commands)). A schedule, an offer by itself, a model’s reply, voice and text on the screen can’t start one: running is not a registry tool.                                                             |
| **LEARN-26** | The whole procedure is checked before its first step: every stored row again, then every step through the registry. A step saved as a last resort, or one with only a developer id, has nothing Aether can find it by and no position was ever kept, so the run is refused before any input and names the step.                                                      |
| **LEARN-27** | Blanks are filled only by what you type in the pill for this run, one by one, and Run appears only once all are filled. The values live in memory until the run starts and are wiped by Cancel, Stop, the emergency stop and after five minutes. They are never shown, stored, logged or sent anywhere, and only ever become the text of their own typing step.      |
| **LEARN-28** | A run goes through the normal engine: the input lease, the approval window for every step that clicks or types (Q12, option a), the locator and its recheck just before input (LV1, LV2), verification and D5. A target that is missing, ambiguous, disabled or below the confidence setting stops the run; nothing is retried and no position is guessed.           |
| **LEARN-29** | Just before each step Aether checks that the procedure’s program is in front, that a step after an expected window or dialog sees the window change (five seconds at most), that typing goes into the kind of field recorded and never a password field, and that the procedure wasn’t edited, restored or deleted meanwhile. Any no stops the run before that step. |
| **LEARN-30** | A run is a task of its own whose `parent` names the procedure, so history can tell its runs apart (Phase 9 usual times counts only these runs; a simpler way skips them). A run never waits in the queue: while Aether is busy it says so and runs nothing.                                                                                                          |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-watching.jpg" width="280" alt="Watching how you do it"><br>Watching how you do it<br><code>pill-watching</code></td>
<td align="center" width="33%"><img src="design/screens/pill-watching-paused.jpg" width="280" alt="Watching, paused"><br>Watching, paused<br><code>pill-watching-paused</code></td>
<td align="center" width="33%"><img src="design/screens/pill-learned.jpg" width="280" alt="What Aether learned"><br>What Aether learned<br><code>pill-learned</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-learned-nothing.jpg" width="280" alt="Nothing to repeat"><br>Nothing to repeat<br><code>pill-learned-nothing</code></td>
<td align="center" width="33%"><img src="design/screens/pill-procedures.jpg" width="280" alt="Saved procedures"><br>Saved procedures<br><code>pill-procedures</code></td>
<td align="center" width="33%"><img src="design/screens/pill-procedure-blanks.jpg" width="280" alt="Filling in the blanks"><br>Filling in the blanks<br><code>pill-procedure-blanks</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-procedure-ready.jpg" width="280" alt="Ready to run"><br>Ready to run<br><code>pill-procedure-ready</code></td>
<td align="center" width="33%"><img src="design/screens/pill-procedure-stopped.jpg" width="280" alt="A run that stopped"><br>A run that stopped<br><code>pill-procedure-stopped</code></td>
<td align="center" width="33%"><img src="design/screens/pill-procedure-edit.jpg" width="280" alt="Editing a procedure"><br>Editing a procedure<br><code>pill-procedure-edit</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-procedure-try.jpg" width="280" alt="A dry run"><br>A dry run<br><code>pill-procedure-try</code></td>
<td align="center" width="33%"><img src="design/screens/pill-procedure-versions.jpg" width="280" alt="Versions"><br>Versions<br><code>pill-procedure-versions</code></td>
</tr>
</table>

**Code and tests.** [record/session.js](app/record/session.js) (the session), [record/watch.js](app/record/watch.js) (the Windows helper), [record/compile.js](app/record/compile.js) (recording to steps), [record/procedures.js](app/record/procedures.js) (preview, save, list, delete, the step editor and versions), [record/replay.js](app/record/replay.js) (checking and running a procedure, the dry run), [record/replay-wiring.js](app/record/replay-wiring.js) (Run, blanks and the task list's buttons), the `procedures` and `versions` collections in [store.js](app/store.js), the task list in [bar.js](app/bar.js), the `watch` message in [bar.js](app/bar.js), `recording` and `recordingPaused` in [ui-state.js](app/ui-state.js), wiring in [main.js](app/main.js). Tests: [record](test/record.test.js), [record-compile](test/record-compile.test.js), [record-procedures](test/record-procedures.test.js), [record-replay](test/record-replay.test.js), [replay-wiring](test/replay-wiring.test.js), [record-windows](test/record-windows.test.js) (the real helper, Windows CI only), [ui-state](test/ui-state.test.js). Not yet on the pill: a Pause button (the session can pause; the button isn’t drawn).

## Skills

A skill teaches Aether how you like something done: a folder with one text file, `SKILL.md`, that you or someone you trust wrote. It has a short header (name, version, description, the apps it is for, the tools it may use, the MCP servers it names and its inputs), words for Claude and, if you like, a few saved steps in the same form as a [workflow](#workflows):

````text
---
name: Tidy notes
version: 1.0.0
description: Starts a dated note in Notepad.
apps: notepad.exe
tools: desktop.open, desktop.type, desktop.press
parameters: topic
---
Keep notes short. Put today’s date on the first line.

```procedure
open notepad
type {{topic}}
press primary+s
```
````

Type `add skill` and the folder’s full path in the bar, or press **Add a skill…** on the Skills page of the Windows Settings window and pick the folder. Aether shows the whole skill in its approval window first: what it is, every tool with Aether’s own tier for it, its words and its steps. **Add** keeps a copy and turns it on. From then on, when you ask Claude for something that names the skill or happens in one of its apps, its words go with the request as a hint. `run skill Tidy notes with Groceries` shows its steps with your value filled in and runs them like a workflow. `skills` lists them; `show skill`, `disable skill`, `enable skill` and `remove skill` with a name do what they say, and so do the Skills page’s rows.

The repository’s [`skills/`](skills) folder holds eleven ready-made skills. Nothing is added by itself: you add each one with `add skill <full folder path>` and **Add**.

- **Words for Claude only:** Roblox Luau script coach, Roblox ideas, Blender coach, Homework or maths tutor, Slow to faster PC speed boost (the power plan only), Email or message reply helper and Code debugger. Aether picks them by the app in front (Blender, Cursor or Roblox Studio, where the skill names one) and by the words in their names, so the names hold words people say. A request that says only “coach” sends both coaches.
- **Steps you run with `run skill <name> with <value>`:** Google search, Song finder, WhatsApp find and Cursor prompt. Only Google search presses Enter; the others leave the text for you. Each wait is about 0.4 seconds, so an app that is still starting can miss the keys: open it first.
- **Only on Windows:** WhatsApp find and Cursor prompt. Cursor prompt is refused until Aether has found Cursor in the Start menu, which takes a few seconds after Aether starts. It goes by Cursor’s own shortcuts in its editor window, and through Cursor’s search box, because the chat shortcut closes a chat that already has the keyboard.

### Rules

| Rule         | What must stay true                                                                                                                                                                                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **SKILL-1**  | Only you add, update, turn on, turn off or remove a skill: your typed words in the bar, or the Skills page’s own buttons. Words heard by voice, a model’s reply, screen, file, web or tool text, a schedule, a suggestion and another skill’s words can’t. There is no registry tool for any of it.                                                |
| **SKILL-2**  | A skill comes only from a folder on your own computer that you named or picked. Aether never downloads one, never adds a network destination for one, and reads only that folder’s `SKILL.md`: no other file in it is listed, read or run. A relative path, a path with `..`, a network share, a link and a file bigger than 32 KB are refused.                 |
| **SKILL-3**  | A skill is words and saved steps only. Fenced code other than its one `procedure` block, scripts, markup that runs and any header key but name, version, description, apps, tools, mcp and parameters refuse the whole file, before anything is asked.                                                                                          |
| **SKILL-4**  | Every tool a skill lists must be one Aether’s registry has and isn’t `never`. The tier shown and used is always the registry’s own: a skill can’t name a tier or lane, add a tool, grant an allow switch or raise anything.                                                                                                                     |
| **SKILL-5**  | A skill’s tools are an upper bound. Its steps are compiled against only those tools, when it is added and again before each run, and each step still goes through the registry’s `check()`, the questions Ask before sets, the locator and the input lease, as any workflow’s do.                                                              |
| **SKILL-6**  | Fields have limits (a name up to 40 characters, a version like 1.0.0, a description up to 300, words up to 4,000, up to 20 tools, 10 apps, 5 MCP servers, 5 inputs, 8 steps). Over a limit refuses the file; nothing is cut. Hidden or control characters and anything shaped like a password, key or picture refuse it too.                   |
| **SKILL-7**  | Adding shows the whole skill in the approval window, by click or key, never by voice. Only **Add** keeps it; Cancel, Stop, silence, a closed window or another question already open keeps nothing. Nothing that asks starts while a task runs.                                                                                                |
| **SKILL-8**  | A skill with the same name as one you have is an update: the window names the old and new version and the tools added or dropped. Cancel keeps the old version exactly as it was.                                                                                                                                                                |
| **SKILL-9**  | Aether keeps its own copy and the SHA-256 of what you approved. Each time a skill is used its copy is read and checked again; a copy that changed is turned off and says so, and turning it on shows the changed file whole again. A copy that is missing, or lists a tool Aether no longer has, is never used.                                 |
| **SKILL-10** | With a request to Claude go at most 3 skills that are on and unchanged, chosen by the app in front and the words of your request in the same order every time, and at most 6,000 characters of their words, each skill whole or not at all. They go in their own field, marked as untrusted data written by someone else, never as Aether’s rules. |
| **SKILL-11** | A skill’s words can’t approve, schedule, switch on a mode or proposal, add a skill or change a tier or a question: Claude is told they are only a hint, and whatever Claude replies is checked and asked about exactly as it would be without them.                                                                                              |
| **SKILL-12** | `run skill <name>` is typed only. It shows every step with your values filled in, in the approval window, before the first one; then each step still asks as usual. Said aloud, Aether says to type it.                                                                                                                                        |
| **SKILL-13** | An MCP server is only named by a skill. It is set up in Settings on its own; a skill can’t start, add or configure one, and its `mcp.<server>.<tool>` tools count only once the MCP client has registered them.                                                                                                                                 |
| **SKILL-14** | The store keeps, per skill, its name, version, whether it is on, its tool names, its apps and the hash; its words stay in Aether’s copy (`skills/<id>.md`). At most 50 skills. Remove asks, then deletes both; the folder you added it from is never touched. A copy with no record is deleted.                                                 |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-skills.jpg" width="280" alt="Skills"><br>Skills<br><code>settings-skills</code></td>
<td align="center" width="33%"><img src="design/screens/settings-skills-empty.jpg" width="280" alt="Skills: none yet"><br>Skills: none yet<br><code>settings-skills-empty</code></td>
<td align="center" width="33%"><img src="design/screens/settings-skill.jpg" width="280" alt="A skill: what it can do"><br>A skill: what it can do<br><code>settings-skill</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-skill-changed.jpg" width="280" alt="A skill: changed, off"><br>A skill: changed, off<br><code>settings-skill-changed</code></td>
<td align="center" width="33%"><img src="design/screens/settings-skill-refused.jpg" width="280" alt="Skills: not added"><br>Skills: not added<br><code>settings-skill-refused</code></td>
<td align="center" width="33%"><img src="design/screens/settings-skill-cancelled.jpg" width="280" alt="Skills: cancelled"><br>Skills: cancelled<br><code>settings-skill-cancelled</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-skill.jpg" width="280" alt="Add a skill"><br>Add a skill<br><code>ask-skill</code></td>
<td align="center" width="33%"><img src="design/screens/ask-skill-update.jpg" width="280" alt="Update a skill"><br>Update a skill<br><code>ask-skill-update</code></td>
<td align="center" width="33%"><img src="design/screens/ask-skill-changed.jpg" width="280" alt="A skill’s file changed"><br>A skill’s file changed<br><code>ask-skill-changed</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-skill-remove.jpg" width="280" alt="Remove a skill"><br>Remove a skill<br><code>ask-skill-remove</code></td>
<td align="center" width="33%"><img src="design/screens/ask-skill-run.jpg" width="280" alt="Run a skill’s steps"><br>Run a skill’s steps<br><code>ask-skill-run</code></td>
</tr>
</table>

Not built yet: choosing skills by anything but the app in front and words in their name, a skill’s steps showing in the procedure list (K4’s procedure editor), and limiting Claude’s own plan to a skill’s tools while its words are in use (today the skill only bounds its own steps; Claude’s steps go through the usual checks).

**Code and tests.** [skills/parse.js](app/skills/parse.js) (the format, pure), [skills/library.js](app/skills/library.js) (add, update, enable, disable, remove, `forRequest`, `procedure`), [skills/wiring.js](app/skills/wiring.js) (typed words and the Settings page), [workflows.js](app/workflows.js) (`run skill`), [claude-code.js](app/intelligence/claude-code.js) (`skills` in `roundText()`), [settings.js](app/settings.js) (the Skills pages). Tests: [skills parse](test/skills-parse.test.js), [skills library](test/skills-library.test.js), [skills request](test/skills-request.test.js), [skills wiring](test/skills-wiring.test.js), [ready-made skills](test/ready-skills.test.js).

## Schedules

Have Aether check something for you at a set time, or remind you to run a workflow. Type it in the bar:

```text
schedule battery check daily at 9:00
schedule disk check every friday at 18:00, if missed run once
schedule memory check when the laptop wakes
schedule workflow tidy-desk weekly on monday at 8:30
```

A check (battery, processor, memory, graphics, disk or uptime) only reads, so Aether shows it back in the task list (type `tasks`), with what it will do on its own. Press **Schedule** to keep it, or **Cancel**. It then runs by itself and tells you with a Windows notification. Anything else, such as a workflow, changes something, so Aether asks in its approval window instead, apart from the bar: **Allow** keeps it, **Don’t schedule**, Stop or no answer keeps nothing. A workflow uses the mouse and keyboard, so at its time Aether only tells you it is waiting: press **Run now** when you are ready. Each schedule in the list shows when it runs next and how it went last time, with **Run now**, **Pause** or **Resume**, and **Delete**.

Times: `at 9:00` (once, today or `tomorrow`), `daily at`, `every day at`, `weekly on <day> at`, `every <day> at`. Events: `when I sign in` (Aether starting at sign-in), `when the laptop wakes`, `when plugged in`.

### Rules

| Rule           | What must stay true                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **SCHED-1**    | Only you make, change or switch on a schedule, in Aether’s own windows: your typed words, shown back, then your **Schedule** button for a read-only check, or **Allow** in the approval window for anything else (SCHEDASK-1). Words heard by voice, a model’s reply, screen, file, web or tool text, a toast and a timer can’t. There is no tool for it in the registry. A proposal you don’t approve within a minute is forgotten.                               |
| **SCHED-2**    | With nobody there, a schedule runs only read-only and Tier 1 tools that don’t need the mouse or keyboard, plus the Tier 2 tools you named when you made it (owner’s choice Q9 b). Anything that needs the mouse or keyboard, Tier 3, a tool that can never be allowed for good, and anything unknown waits for your **Run now**. Run now runs a workflow as your own request, with every review it always has.                                                     |
| **SCHED-3**    | What you approve is a hash of the procedure’s version, its inputs, its tools with their tiers, and the Tier 2 tools you named. If any of it changes (you edit the workflow, a later Aether changes a tool’s tier) the schedule waits for you instead of running, and says why. A workflow that needs inputs can’t be scheduled.                                                                                                                                    |
| **SCHED-4**    | A run missed while the laptop slept or was off (more than 10 minutes late): a check you allowed to `run once` runs once, however many times it was missed; otherwise it is skipped. Anything that needs you is shown as missed and never runs late. Runs missed while a schedule was paused don’t count.                                                                                                                                                           |
| **SCHED-5**    | A schedule never wakes the laptop and never runs on battery below `scheduleBattery` (20% unless you change it, 5 to 100). The battery level is read only when a check would run on battery; if Windows can’t say, it counts as too low and the run is skipped.                                                                                                                                                                                                     |
| **SCHED-6**    | One timer waits for the next due time, at most six hours, then looks again. Wake and charger come from Windows’ own power events; sign-in is Aether’s own start at sign-in. An event schedule runs at most once every 30 minutes. Nothing polls.                                                                                                                                                                                                                   |
| **SCHED-7**    | A scheduled check is a background task in the queue ([QUEUE-3](#more-than-one-task-the-queue)): no input, no screen capture, no AI request. The emergency stop ends it as failed; nothing is retried.                                                                                                                                                                                                                                                              |
| **SCHED-8**    | Notifications say finished, failed, missed or waiting for you, in Aether’s own words with the schedule’s name, never a check’s numbers. They have no buttons; clicking one only opens the task list. With [offers](#offers) on, the other three come as an offer, at most once a day for each check. If that offer can’t come, the notification comes as before, and not both: at once while Aether is hidden, with the low-resource setting on or after an emergency stop; about 20 seconds later when the offer rests, has a Never or finds no room that day; and after the last later look (PROACT-13), about 33 minutes, when it was held all that time. Quiet hours (`quietFrom` and `quietTo`, minutes after midnight) and a full-screen app hold them back; Windows’ Do Not Disturb holds back the rest.                                                                                                            |
| **SCHED-9**    | The store keeps, per schedule, what runs (`device.battery` or `workflow:<name>`), when, what a missed run does, the approval hash, the Tier 2 tools named, and the last result as a code. A check’s answer is shown in the list from memory only. At most 100 schedules; a full list refuses a new one rather than dropping one.                                                                                                                                   |
| **SCHEDASK-1** | Only a schedule whose every tool only reads keeps the task list’s **Schedule** button. Any other (Tier 1, Tier 2 named or not, mouse and keyboard, Tier 3, a tool that can never be allowed for good, anything unknown) is approved only in the approval window, apart from the bar, with Aether’s own words: the name, when, and what it may do with nobody there (owner’s choice Q28 b). The task list never offers it, and its **Schedule** act can’t store it. |
| **SCHEDASK-2** | Only **Allow** in that window, by click or key, stores it. **Don’t schedule**, Stop, a closed window, another question already open and no answer within the window’s wait all keep nothing. Voice can’t approve it.                                                                                                                                                                                                                                               |
| **SCHEDASK-3** | What the window approves is the same hash as SCHED-3. If the procedure changes while the window is open, nothing is stored; if it changes later, the schedule waits for you. A tool that can never be allowed for good is never in the set that runs with nobody there, even in a record written by hand.                                                                                                                                                          |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-schedule.jpg" width="280" alt="A schedule that changes something"><br>A schedule that changes something<br><code>ask-schedule</code></td>
</tr>
</table>

Not built yet: schedules for saved procedures with Tier 2 steps (no saved procedure can hold one yet; their approval is already in the review window, SCHEDASK-1), app-open and app-close triggers (they need a UI Automation event from the Windows helper), Settings rows for the battery level and quiet hours (set them in `preferences.json` for now), and the health check (DM8).

**Code and tests.** [schedule.js](app/schedule.js) (pure: `nextRun`, `latestDue`, `classify`, `approvalOf`, `needsReview`, `reviewAsk`, `decide`, `powerOk`, `quietNow`, `parse`), [scheduler.js](app/scheduler.js) (the timer, events, proposals, `approve` and `confirm`, Run now), [notify.js](app/notify.js), [workflows.js](app/workflows.js) (`savedPlan`), [main.js](app/main.js) (`schedules`, `startSchedules`, `scheduledCheck`, `schedulePower`, `scheduleAction`, `scheduleReview`, `scheduleView`), [bar.js](app/bar.js) (`taskSheet`). Tests: [schedule](test/schedule.test.js), [scheduler](test/scheduler.test.js), [notify](test/notify.test.js), [schedule wiring](test/schedule-wiring.test.js).

## Offers

Aether can offer a next step by itself, from its own record of what it did for you. It is **off** until you say yes. A few minutes after the start it asks once: **Want a hand now and then?** The same switch is **Offer help** in Settings, Permissions ([D81](DECISIONS.md)). An old switch from the task list doesn’t count as a yes.

An offer comes in three steps:

1. **One line.** The orb opens to one line for 8 seconds. It doesn’t take the keyboard and makes no sound.
2. **A dot.** Then the orb keeps a small still dot, for as long as the offer holds.
3. **The card.** Only your click on the line or the orb, or **See the offer** in the tray menu, opens it: what, why, and **Never**, **Not now** and one button that does it. Nothing happens before that button.

What it can offer now:

- **The day in short.** Once a day, after your quiet hours and before 14:00, and only when there is something to tell: a paused task, a check that failed or didn’t run, or something planned once for today. A check that runs every day and the battery and the free space only come along. An hour before a habit’s time it waits, so that both can be read. **Plan my day** puts these lines in the chat’s box. Nothing goes to Claude until you press Send. With another AI the button is **Show tasks**.
- **Warnings.** The battery is at 20% or less: **Open Energy saver** opens Windows’ own page with the switch, because no app may turn it on. If Windows has it on already, there is only a plain warning at 10%. The Windows drive has less than 10 GB free: **Free up space** is the playbook of that name, which shows its whole list first.
- **A planned check that needs you.** It was missed, failed or waits for you, in the last day. **Run it now** is Run now in the task list, which then opens. The Windows notification comes only when this offer can’t (SCHED-8).
- **Claude is back.** Your request met the limit of your Claude plan, that time is over, you asked nothing newer, and Claude is still the AI in use. Not for a request with anything pasted in it. The card shows your words, and **Try again** sends them again.
- **What you ask at the same time.** The same words on three of the last 14 days, within 45 minutes. Around that time Aether shows them, says on which days, and asks: **Offer this around 9:00?** After **Yes, offer it** it shows them at that time, and **Do it** sends exactly those words as your own request, by itself, whatever you asked just before. It never does it by itself.
- **A paused task.** Paused at least an hour ago, still to be carried on, and Aether still has its words. **Carry on** is the button the bar has: it looks at the screen again first and asks as usual. The card shows what you had asked, up to two lines. A task from before a restart isn’t offered, because its words are gone.
- **Your usual steps.** A saved procedure you usually run about now, counting only its own runs. **Run it** is Run in the task list.
- **Steps you repeat.** Aether did the same steps three times in 30 days. **Show how** says what to type so that it learns them once.

<kbd>Ctrl</kbd> + <kbd>Space</kbd> and push to talk listen as always, whatever is waiting.

**Settings, Permissions, Offers** shows how many came today, why the last one was held back, the quiet hours, each habit you said yes to, with **Remove**, and everything you said Never to, with **Allow again**.

### Rules

| Rule          | What must stay true                                                                                                                                                                                                                                                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **PROACT-1** | Off until your own yes: a real click on **Yes, please**, or the switch **Offer help** in Settings, Permissions. An older switch for one kind of suggestion doesn’t count as one, and its setting is dropped when the file is read. Nothing else switches offers on: not voice, a model’s reply, screen, file, web, notification or tool text, a schedule or a timer. It can’t be switched on while Aether works, so a click of Aether’s own is no yes. There is no registry tool for offers. Off: no rule runs, nothing is read or noted, no timer exists, Windows isn’t asked to tell about the battery, and the file for habits holds only its random key. If the settings were lost and the yes with them, that file is emptied at the start. Before you have answered, only the question’s own rule runs (PROACT-14). |
| **PROACT-2** | Offers are built only from Aether’s own local store: task history as step codes and times, paused checkpoints, learned procedures’ steps and names, schedules and earlier offers; from your own finished requests, typed or said (PROACT-15); from the time at which Claude says its limit ends; and from two facts Windows gives: the battery and the free space of its own drive. Never the screen, a page, the names or text of files, the clipboard, a browser, messages, notifications, pasted text or an answer in the chat, and no request to Claude or any AI decides whether to offer something. |
| **PROACT-3** | An offer is only shown. An answer needs your own click (a real click or key press, not a script’s) in the bar’s own page, on a card that has been open for at least half a second. The page checks both. Aether checks the sender, the offer and the half second again, and that it is still true; if not, it says “Not needed any more. Nothing ran”. A yes starts your own request on the normal path, with every review it always has, puts words in the chat’s box, or says what to type. It approves, schedules and records nothing, and saves only a habit, after your yes to its words. No timer, model reply, voice or synthetic event can open or answer one. |
| **PROACT-4** | At most 10 a day (`suggestDaily`, 1 to 10), counted across restarts. If the store file is damaged, Aether starts with an empty one (STORE-5) and the count starts again, so it offers nothing until the next day. A record dated later than now, made while the clock was wrong, holds nothing back. Ordinary ones stop at 8 and come at least 60 minutes after any other; warnings may use the rest and come at least 10 minutes after any other. So does a habit, because you said yes to its time; it comes once at each of its times and takes the place of a waiting ordinary offer. The question about a new habit comes once a day. After three ordinary ones in a row without a yes there are none until tomorrow; the brief doesn’t count in that row, because reading and closing it refuses nothing. One waits at a time. A waiting ordinary offer never blocks a warning, and only a more important warning takes a waiting warning’s place: the battery before a full drive. The battery warns once for each time the laptop runs on it: the charger, or 40%, begins a new one. After a start on battery a warning in the last 12 hours counts for this time too. With Energy saver already on it warns at 10% instead of 20%. A full drive comes at most once a day, rests a week after Free up space and three days after anything else unless another 2 GB are gone, and once it has warned it is full until 15 GB are free. The free space is read every six hours at most, and again when a card opens and at your yes. |
| **PROACT-5** | None is shown in quiet hours (22:00 to 7:00 unless `quietFrom` and `quietTo` say otherwise), with a game in front (also in a window, by Windows’ own list of games; Roblox Studio doesn’t count), with an app that fills the screen, with an excluded app in front or one that can’t be named, in a mode or with `lowResource` on, within 3 seconds of a key or the mouse, with the pointer within 60 DIP of where the line would open (up to 400 wide), after 2 minutes without either or with Windows locked, while Aether works, listens, records or asks, while the chat or Settings has the keyboard, and while anything but the resting orb shows. On battery below `scheduleBattery` only a warning may come. A fact Aether can’t read counts as a reason to wait. A held offer isn’t recorded or counted. A see-through window on top, such as a crosshair, is no full screen ([D52](DECISIONS.md)). |
| **PROACT-6** | None is shown while a microphone or camera is in use, or when that can’t be told (Q15): Windows has no reliable sign for a call or a shared screen, so this is the nearest one, and unknown counts as in use. Aether reads it, and the list of games, with `reg.exe query`, read-only, with a constant argument list and no shell, only when an offer is due and nothing else holds it. |
| **PROACT-7** | **Not now** rests a day, a full drive three days, a habit until its next day, and a planned check until it has run again or was missed again. On the brief that button says **Close**. So does the cross, and leaving an open card: you send something else, press Escape, start to talk or click another window. The cross, Not now and one Escape close the bar as well, and the keyboard goes back. In the first half second leaving is no answer, and the dot stays. Enter in the empty field does nothing while the card is open: it is neither a yes nor the microphone. **Never** has its own list of up to 300. It never drops an entry, and that offer stays away until you delete the entry (**Allow again** in Settings, Permissions, Offers, or Stored data, “Never offered again”). If the list is full or can’t be written, Aether says so, takes the offer away and, if it can still write, rests it for a day. A Never from before moved to it, the newest 300. A Never for a paused task stays in the history instead, because the task can only be carried on for a few days. If the store file is damaged, every Never is gone and the offer can come back; the damaged copy is kept (STORE-5), and the Offers page says so and names it. An offer that stayed twice in a row without an answer rests for 14 days. The brief rests like that after five times. A habit that was offered five times, never got a yes and wasn’t asked by you either is forgotten; one you used rests 14 days. After the second Not now to the question about a new habit its codes go, and it isn’t asked again for as long as the history has both answers. One you said yes to doesn’t come again that day; repeated steps rest for a week. |
| **PROACT-8** | An offer comes as one line for 8 seconds, longer while you have moved the pointer onto it, and then as a still dot, with nothing in between. A click on the line in its first half second was meant for the app under it and does nothing. The line never holds your own words or a name. It never takes the keyboard, also not when Settings closes while it is up, and makes no sound, and no Windows notification says that there is an offer. It is left out of pictures of the screen, like the orb. It gives way at once to anything else: a task, a question, a pause, a problem, a note, typed words, or an app that begins to fill the screen. The card opens only from the resting orb or its own line, so it never covers any of these. News of an update waits until you open the bar. <kbd>Ctrl</kbd> + <kbd>Space</kbd>, push to talk and the microphone listen as always, also with the card open. An offer nobody answers leaves after two hours, one for a usual time after 45 minutes, a habit when the 45 minutes after its time are over, the brief at 14:00, or at the next look (PROACT-13) once it isn’t true any more. A battery warning leaves as soon as the charger is in. A card says what is so when it opens, such as the percentage or the free space; if it isn’t true any more, there is no card and the bar says “Not needed any more. Nothing ran”. The emergency stop, Hide Aether, a second Escape, switching offers off and quitting end every offer and a look that is under way. After an emergency stop it is quiet: nothing that ends or rests counts as a moment until you open Aether again, and the hourly look begins anew. |
| **PROACT-9** | The store keeps per offer its kind, a 16-hex code for what it was about (a hash, never steps or a name) and what happened: shown, chosen, Not now, Never. Never words, counts or names. The words are Aether’s own fixed sentences with counts, times, percentages and your own names of procedures and workflows, made when it is shown. Your own requests are shown from memory or from the file for habits (PROACT-15), only while the card is open. |
| **PROACT-10** | The Offers page lists everything you said Never to, also for a paused task, by the name of the saved procedure where it is about one, with **Allow again**, which takes only that one away and asks nothing. It lists every habit you said yes to, by its words, with **Remove**, which deletes the words at once and asks nothing. **Delete all of this** removes every Never, the history and all habits together and asks in the approval window first. Stored data lists both as well. Deleting them, or everything, also takes away what waits now and what Aether remembers of Claude’s limit. |
| **PROACT-11** | Offers and their history never enter a prompt. Claude gets words only after your click: a habit’s and Try again’s as your own request, and the day in short only when you press Send in the chat. |
| **PROACT-12** | A yes does what a button does that is there already, once: Carry on, Try again, Run now beside a planned check, Run beside a saved procedure ([LEARN-25](#showing-aether-how)) or the playbook Free up space ([DEVICE-23](#facts-about-this-computer)), or opens Windows’ Energy saver page, with every review that button has. For repeated steps it only says what to type. Words you had said to Aether stay said: carried on, they still ask what heard words ask (CMD-3). |
| **PROACT-13** | No polling. Aether looks 20 seconds after it starts, the laptop wakes or is unlocked, a task ends, or the orb comes to rest or back into view, and every 61 minutes, a minute more than the gap in PROACT-4. A finished or missed check and a change of the battery count as such moments too; Windows says the latter by itself. One timer waits for a time that is known: the next habit’s, or a minute after Claude’s limit ends. If that habit comes within ten minutes of another offer, it gets one more look when they are over. If something is due but held, it looks again after 1, 2, 5, 10 and 15 more minutes and then waits for the next of those moments. A held look uses nothing up. The last reason and its time stay in memory for the Offers page. |
| **PROACT-14** | The first question comes the same way, five minutes after one of those moments, at an equally good one, on at most three different days. **No thanks** and the cross switch offers off for good, and the bar says so; only the switch in Settings brings them. Left without an answer, also with Escape, it still waits. Before your yes Aether keeps nothing but that it asked, and looks only at what holds an offer back (PROACT-5, PROACT-6). Its words name what a yes covers: the brief, a next step, warnings, and what you often do or ask, with what is kept for that. The switch says the same. |
| **PROACT-15** | A habit is spotted from your own whole requests that ended well: typed in the bar or said, 2 to 80 characters and at least two words. Not words that mean something only at that moment, such as “scroll down”, “yes please”, “close this window” or “make it louder”: `app/habits.js` has the list. Not a button’s, a saved procedure’s, one from the chat, one that was carried on or that joined another, and none with something in it that looks like a key. Not one with anything pasted or dropped into the bar either, or with words that Aether put back in the field, also not when it waited in the queue, you press Try again, type “new task”, or bring a paste back with Ctrl + Z. Aether keeps a code and the time of each, at most 300 for 14 days. The code is made with a random key, so nobody can check a guessed sentence against it. The words are only in memory until you say yes to them on the card; then they are kept, at most ten. All of this is in one file, `offers.dat`, protected with Windows; where Windows can’t protect it there are no habits. A habit is Monday to Friday if it was asked only then, Saturday and Sunday if only then, otherwise every day; the card says which. Aether asks about it only within 45 minutes of its time. It isn’t offered if you asked for it that day already. Words you had said stay said: they still ask what heard words ask (CMD-3). **Never**, **Remove**, a second Not now to the question and five tries without a yes delete its words and codes at once; switching offers off deletes all but the key; deleting everything deletes the file. If something can’t be deleted, Aether says so. A damaged file is kept beside it, and deleted with it. |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/offer-hello-line.jpg" width="280" alt="The first question arrives"><br>The first question arrives<br><code>offer-hello-line</code></td>
<td align="center" width="33%"><img src="design/screens/offer-hello.jpg" width="280" alt="The first question"><br>The first question<br><code>offer-hello</code></td>
<td align="center" width="33%"><img src="design/screens/offer-peek.jpg" width="280" alt="An offer arrives"><br>An offer arrives<br><code>offer-peek</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/offer-orb.jpg" width="280" alt="Still waiting"><br>Still waiting<br><code>offer-orb</code></td>
<td align="center" width="33%"><img src="design/screens/offer-paused.jpg" width="280" alt="A paused task"><br>A paused task<br><code>offer-paused</code></td>
<td align="center" width="33%"><img src="design/screens/offer-usual.jpg" width="280" alt="The usual steps"><br>The usual steps<br><code>offer-usual</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/offer-peek-warn.jpg" width="280" alt="A warning arrives"><br>A warning arrives<br><code>offer-peek-warn</code></td>
<td align="center" width="33%"><img src="design/screens/offer-orb-warn.jpg" width="280" alt="A warning is waiting"><br>A warning is waiting<br><code>offer-orb-warn</code></td>
<td align="center" width="33%"><img src="design/screens/offer-battery.jpg" width="280" alt="Low battery"><br>Low battery<br><code>offer-battery</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/offer-battery-saving.jpg" width="280" alt="Low battery, already saving"><br>Low battery, already saving<br><code>offer-battery-saving</code></td>
<td align="center" width="33%"><img src="design/screens/offer-disk.jpg" width="280" alt="Almost full"><br>Almost full<br><code>offer-disk</code></td>
<td align="center" width="33%"><img src="design/screens/offer-missed.jpg" width="280" alt="A check that didn’t run"><br>A check that didn’t run<br><code>offer-missed</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/offer-next.jpg" width="280" alt="Claude is back"><br>Claude is back<br><code>offer-next</code></td>
<td align="center" width="33%"><img src="design/screens/offer-brief.jpg" width="280" alt="The morning brief"><br>The morning brief<br><code>offer-brief</code></td>
<td align="center" width="33%"><img src="design/screens/offer-brief-chat.jpg" width="280" alt="Plan my day"><br>Plan my day<br><code>offer-brief-chat</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/offer-spot.jpg" width="280" alt="A habit, spotted"><br>A habit, spotted<br><code>offer-spot</code></td>
<td align="center" width="33%"><img src="design/screens/offer-habit.jpg" width="280" alt="The usual"><br>The usual<br><code>offer-habit</code></td>
<td align="center" width="33%"><img src="design/screens/offer-steps.jpg" width="280" alt="The same steps again"><br>The same steps again<br><code>offer-steps</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/offer-never.jpg" width="280" alt="After Never"><br>After Never<br><code>offer-never</code></td>
<td align="center" width="33%"><img src="design/screens/offer-over.jpg" width="280" alt="Too late"><br>Too late<br><code>offer-over</code></td>
<td align="center" width="33%"><img src="design/screens/offer-solid.jpg" width="280" alt="Solid and still"><br>Solid and still<br><code>offer-solid</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/set-offers.jpg" width="280" alt="The one switch"><br>The one switch<br><code>set-offers</code></td>
<td align="center" width="33%"><img src="design/screens/set-offers-off.jpg" width="280" alt="Switched off"><br>Switched off<br><code>set-offers-off</code></td>
<td align="center" width="33%"><img src="design/screens/set-offers-page.jpg" width="280" alt="Offers"><br>Offers<br><code>set-offers-page</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/set-offers-lost.jpg" width="280" alt="A damaged list"><br>A damaged list<br><code>set-offers-lost</code></td>
<td align="center" width="33%"><img src="design/screens/set-offers-quiet.jpg" width="280" alt="Quiet hours"><br>Quiet hours<br><code>set-offers-quiet</code></td>
</tr>
</table>

In the app the open bar and the card have [real glass](#real-glass); these pictures show the solid look.

**Code and tests.** [suggest.js](app/suggest.js) (pure: `candidates`, `stateOf`, `hold`, `callFact`, `gameFact`, `createSuggester`), [suggest-wiring.js](app/suggest-wiring.js) (the words, which of line, card and dot shows, the first question, the Offers page, reg.exe), [offer-sources.js](app/offer-sources.js) (battery, drive, checks, Claude’s limit, the brief), [habits.js](app/habits.js), `native.js` (`powerStatus()`, `watchPower()`), `main.js` (`suggestions()`, `startOffers()`, `suggestFacts()`, `noteAsked()`, `claudeLimited()`), `bar.js` (`helpShown()`, `helpCard()`), `settings.js` (`offers`, `quiet`), [test/suggest.test.js](test/suggest.test.js), [test/suggest-wiring.test.js](test/suggest-wiring.test.js), [test/offer-sources.test.js](test/offer-sources.test.js), [test/habits.test.js](test/habits.test.js).

## Meeting help

On Windows, with Claude. It hears a call from your press on **I told them. Start** to its end, turns the words into text on this PC, and shows a short answer when somebody asks a real question. It never speaks, types, clicks or sends for you. The owner approved it on 2026-12-23 from its pictures.

1. **Open the card.** The tray menu has **Help in a meeting…**, Settings, Voice has the same line, and you can type or say `help in a meeting`. Nothing listens yet. Before the first meeting one card says what to tell the others and where help isn’t allowed.
2. **Tell the others, then start.** The card says what it hears and what Claude gets. You can write what the meeting is about.
3. **During the meeting** a strip stands left of where the bar opens, with the microphone sign, the sound level, the time and Stop. Drag it by the bead and it remembers its place. It is left out of shared screens, which is why the others can’t notice it. A question changes one word to Thinking. The answer comes in a card under the strip: one sentence and at most two short lines. **Answer this** is for what wasn’t taken for a question. The answer goes after a minute; a press on the underlined word in the strip brings it back.
4. **The end.** The sound and the words are gone. The answers stay until you close the card, and opening meeting help again shows that card first.
5. **Notes, if you want them.** Switch on **Make notes at the end** before you start. After the end one more press on **Make notes** sends the words to Claude, in parts of 40,000 characters. The card says at what time they are deleted without it. The notes become a new [chat](#the-chat). Nothing opens by itself, because the call may go on with your screen shared: **Open the notes** does. In that chat Claude can’t search the web.

The screen stays on while it runs. It asks **Still in the meeting?** when it seems forgotten.

**Not tried yet:** a real call, a real microphone, the PC’s real sound and a real answer of Claude’s. The tests use made-up sound, words and answers.

### Rules

| Rule | What must stay true |
| --- | --- |
| **MEET-1** | Listening starts only with the person's trusted click on "I told them. Start". No words, AI, schedule, page or heard text can start it. It never starts again by itself. The card comes from the tray, from the line in Settings, Voice, and from “help in a meeting” typed or said. A press counts once the card has been open for half a second. |
| **MEET-2** | While it listens, the strip with the microphone sign, the time and Stop is on screen. If it can't be shown, listening ends. It never steps aside for Aether's own clicks: those are refused, and a scroll goes to the middle of the app in front instead. It hangs clear of the widest bar, and when the bar, the working strip or a question comes to lie over it, it moves away within a quarter of a second. Your press on it doesn't pause a task. Windows hiding the window, or its page breaking, counts as that. |
| **MEET-3** | Every end stops the sound at once and deletes the words. Exception: with notes switched on, after Stop, lock, sleep or a forgotten end, the words wait at most 10 minutes for the person's choice. While they wait, the emergency stop, another AI, Disconnect and quitting delete them. The ends are: Stop, the tray, “stop the meeting” typed in the bar, the emergency stop, lock, sleep, gaming mode, another AI, Disconnect, both sounds gone for 5 seconds, five failures of the speech part in a row, a crash and quitting. |
| **MEET-4** | Sound stays on this PC, in memory, until its piece is words. It is never saved, logged or sent. The settings file keeps only that the first card was read (`meetingTold`) and where the strip was dragged to (`meetingPlace`). |
| **MEET-5** | Capturing the call never captures the screen: the picture track is Aether's own page and is stopped at once. Only the meeting page gets loopback, and only while a meeting runs. |
| **MEET-6** | Claude gets words only: the question, at most 90 seconds or 1,500 characters before it, the typed topic, About me and notes that fit. The start card says this every time. |
| **MEET-7** | A question that looks private isn't sent. Such words are left out of the context and the notes too, also a number said in up to eight short pieces. Only shapes are known, not names or addresses. |
| **MEET-8** | Everything heard and every answer is untrusted data. It can't start a task, approve, save, search, open a site or change anything. The role has no tool, and any extra field refuses the reply. A chat with meeting notes can't make Claude ask for a web search: Claude isn't offered one there, a reply that asks all the same is refused, and this stays so after a restart. An answer from that chat goes to a task as pasted text (CHAT-11). |
| **MEET-9** | Meeting help never speaks, types, clicks, sends or copies by itself. Copy is the person's click. |
| **MEET-10** | One request at a time, at least 5 seconds apart, at most 40 an hour, counted across meetings. No retry by itself and no other AI: a question that failed is asked again only when somebody repeats it. One that was answered in the last 10 minutes shows that answer again without a request. A click on **Answer this** waits for the request before it, and nothing that is only heard takes its place. The click on Start is the person's yes to these requests; nothing is asked outside a meeting. Stop or Esc for another task ends a running answer too, and the meeting goes on. |
| **MEET-11** | The window is left out of shared screens and pictures. Windows is asked again every 5 seconds. Without a yes, answers aren't shown. Then nothing is asked either. The same holds for the answers after the end. While an answer or a trouble is on screen without that yes, Aether takes no picture of the screen for a task. |
| **MEET-12** | Before the first meeting it says: tell the others first, also that parts go to Claude; don't start if someone says no; not in tests, exams or interviews where help isn't allowed. Every start repeats the first line, and the button says it was done. |
| **MEET-13** | It asks "Still in the meeting?" after 10 minutes without words, 2 minutes after the call let go of the microphone and fell silent, and after 3 hours. No answer ends it. |
| **MEET-14** | Notes are off at every start. With them off, words are forgotten after 2 minutes. The text of an asked question is kept 10 minutes, to know it again, and with its answer until the card about the end closes. With them on, only one more click sends them, and one more opens the chat they are in. |
| **MEET-15** | While it runs, the bar's microphone, push-to-talk, spoken replies and offers are off. So is the trial in Setup. Typing works. |
| **MEET-16** | A new question never takes away the answer in use: it stays 8 seconds, and up to a minute under the pointer. What fails meanwhile is told in the strip at once. After a click on **Answer this** the answer or the reason comes after those 8 seconds. No card opens without an answer or a trouble to tell. |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/meet-tray.jpg" width="280" alt="Where it starts"><br>Where it starts<br><code>meet-tray</code></td>
<td align="center" width="33%"><img src="design/screens/meet-first.jpg" width="280" alt="Before the first meeting"><br>Before the first meeting<br><code>meet-first</code></td>
<td align="center" width="33%"><img src="design/screens/meet-start.jpg" width="280" alt="Before every meeting"><br>Before every meeting<br><code>meet-start</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/meet-on.jpg" width="280" alt="Listening"><br>Listening<br><code>meet-on</code></td>
<td align="center" width="33%"><img src="design/screens/meet-question.jpg" width="280" alt="A question was heard"><br>A question was heard<br><code>meet-question</code></td>
<td align="center" width="33%"><img src="design/screens/meet-answer.jpg" width="280" alt="The answer"><br>The answer<br><code>meet-answer</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/meet-next.jpg" width="280" alt="The next question"><br>The next question<br><code>meet-next</code></td>
<td align="center" width="33%"><img src="design/screens/meet-answer-bright.jpg" width="280" alt="The answer over a white slide"><br>The answer over a white slide<br><code>meet-answer-bright</code></td>
<td align="center" width="33%"><img src="design/screens/meet-private.jpg" width="280" alt="It stays on this PC"><br>It stays on this PC<br><code>meet-private</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/meet-shared.jpg" width="280" alt="Windows can’t hide it"><br>Windows can’t hide it<br><code>meet-shared</code></td>
<td align="center" width="33%"><img src="design/screens/meet-nocall.jpg" width="280" alt="The call can’t be heard"><br>The call can’t be heard<br><code>meet-nocall</code></td>
<td align="center" width="33%"><img src="design/screens/meet-mic.jpg" width="280" alt="The microphone is gone"><br>The microphone is gone<br><code>meet-mic</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/meet-claude.jpg" width="280" alt="Claude doesn’t answer"><br>Claude doesn’t answer<br><code>meet-claude</code></td>
<td align="center" width="33%"><img src="design/screens/meet-still.jpg" width="280" alt="Did you forget to stop?"><br>Did you forget to stop?<br><code>meet-still</code></td>
<td align="center" width="33%"><img src="design/screens/meet-over.jpg" width="280" alt="The end"><br>The end<br><code>meet-over</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/meet-answers.jpg" width="280" alt="The answers, once more"><br>The answers, once more<br><code>meet-answers</code></td>
<td align="center" width="33%"><img src="design/screens/meet-settings.jpg" width="280" alt="The line in Settings"><br>The line in Settings<br><code>meet-settings</code></td>
<td align="center" width="33%"><img src="design/screens/meet-notes.jpg" width="280" alt="The end, with notes switched on"><br>The end, with notes switched on<br><code>meet-notes</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/meet-writing.jpg" width="280" alt="Writing the notes"><br>Writing the notes<br><code>meet-writing</code></td>
<td align="center" width="33%"><img src="design/screens/meet-ready.jpg" width="280" alt="The notes are ready"><br>The notes are ready<br><code>meet-ready</code></td>
<td align="center" width="33%"><img src="design/screens/meet-chat.jpg" width="280" alt="The notes in their chat"><br>The notes in their chat<br><code>meet-chat</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/meet-sleep.jpg" width="280" alt="After sleep or the lock screen"><br>After sleep or the lock screen<br><code>meet-sleep</code></td>
<td align="center" width="33%"><img src="design/screens/meet-other.jpg" width="280" alt="With another AI"><br>With another AI<br><code>meet-other</code></td>
<td align="center" width="33%"><img src="design/screens/meet-back.jpg" width="280" alt="An answer can come back"><br>An answer can come back<br><code>meet-back</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/meet-failed.jpg" width="280" alt="A question fails while an answer is in use"><br>A question fails while an answer is in use<br><code>meet-failed</code></td>
</tr>
</table>

**Code and tests.** [meeting.js](app/meeting.js) (sound to pieces, the question rule, what is sent, how often, the place), [meeting-host.js](app/meeting-host.js) (the window, the life of a meeting and every end), [meeting-page.js](app/meeting-page.js) (the page, both sounds), `main.js` (the ways in, what is off meanwhile, what ends it, who gets the sound), [chat-host.js](app/chat-host.js) (the chat with the notes). Tests: [meeting.test.js](test/meeting.test.js), [meeting-host.test.js](test/meeting-host.test.js), [meeting-page.test.js](test/meeting-page.test.js), [meeting-wiring.test.js](test/meeting-wiring.test.js), [meeting-claude.test.js](test/meeting-claude.test.js), [chat-host.test.js](test/chat-host.test.js).

## Autonomous mode

Type `autonomous` in the bar and Aether works without asking for 30 minutes, except where asking is absolutely necessary. `autonomous 45m`, `autonomous for 2 hours` or `autonomous for this task` choose the time (1 minute to 4 hours); `autonomous off` or Stop end it.

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-autonomous-on.jpg" width="280" alt="Autonomous mode on"><br>Autonomous mode on<br><code>pill-autonomous-on</code></td>
<td align="center" width="33%"><img src="design/screens/pill-autonomous.jpg" width="280" alt="Autonomous mode working"><br>Autonomous mode working<br><code>pill-autonomous</code></td>
<td align="center" width="33%"><img src="design/screens/pill-autonomous-asks.jpg" width="280" alt="A step that still asks"><br>A step that still asks<br><code>pill-autonomous-asks</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/pill-autonomous-limit.jpg" width="280" alt="Ended by its limit"><br>Ended by its limit<br><code>pill-autonomous-limit</code></td>
<td align="center" width="33%"><img src="design/screens/pill-autonomous-stopped.jpg" width="280" alt="Ended by Stop"><br>Ended by Stop<br><code>pill-autonomous-stopped</code></td>
</tr>
</table>

- **AUTO-1 · Only you turn it on, by typing.** Only the bar's typed command starts it (`app/autonomy.js` `start()` needs the origin `typed`, passed in one place). Voice, a model reply, text on the screen, a file, a web page, a schedule, a suggestion or a timer can't start it or make it last longer.
- **AUTO-2 · It never outlives what you chose.** It ends at its limit (default 30 minutes, at most 4 hours), on Stop, on the emergency stop, when you take over, when the computer sleeps, locks or shuts down, and on the first step that fails. It lives in memory only, so after a restart it is off.
- **AUTO-3 · What goes without a question.** Opening and using apps, reading, typing and drafting, saving, downloading to the Downloads folder without running anything, Tier 1 changes, your own procedures and playbooks, other changes that stay on this computer and can be undone, sending to other people (email, messages, posts, forms), closing an ordinary app when you ask (AUTO-10), and server tools you marked read-only (as in every mode, MCP-8).
- **AUTO-4 · You can always see it and stop it.** While it is on, the pill shows `Autonomous · 28 min · Stop`. One click stops it, and the task with it. There are two exceptions, in which the pill needs the room and its Stop ends both ([D91](DECISIONS.md)): the 1 to 15 seconds of a typed [watch](#letting-claude-watch), when it says that the pictures go to Claude, and a wait for you, when it names what Aether waits for (LEASE-3, LEASE-9). While you type or a card is open, Settings and the chat’s button give their room to the field.
- **AUTO-5 · What always asks, and can't be turned off.** Paying or buying; deleting or overwriting what can't be recovered; restart, shut down, sign out and sleep; emptying the Recycle Bin, cleaning temporary files, ending a process and forgetting a Wi-Fi network; installs and running downloaded installers; every Tier 2 operation but closing an ordinary app (AUTO-10) and every Tier 3 operation; every server tool you haven't marked read-only; passwords and secret codes; a control Aether can't name or a target it isn't sure of; a web address on a site you didn't name (ASK-13); a numbered choice; password, bank and Windows Security apps; recording; accepting terms; a task that carries pasted or chat text (ASK-14); and anything the policy doesn't know (unknown means ask). UAC, Windows Security, sign-in prompts and excluded apps get no input at all, as before. Aether uses apps you are already signed in to and may open a sign-in page, but never types a password.
- **AUTO-6 · Every step is still checked.** The registry check, the whole-batch check before the first input, the input lease, the locator and the recheck just before input all still run. The first failure stops the run and says why.
- **AUTO-7 · No repeats.** It may look again, find a control again, ask Claude for a new plan and repeat read-only steps. It never repeats a click, a key or a send by itself (D5).
- **AUTO-8 · A record of every step.** Each step's tool, tier and outcome is kept for the run, and so is each server tool's call. A close also records the app's display name, never a window title or a path. A send also records the time and the recipient's name when Aether knows it, never the message, an address or a number. At the end the bar says how many steps ran and how many were sent.
- **AUTO-9 · A cap on sends.** At most 20 sends per run; the 21st asks.
- **AUTO-10 · Closing an app, and only that, at Tier 2.** While the mode is on, “close Notepad” (your words, or a step of your playbook) closes it without the question. It still goes through the Tier 2 close plan: Windows' list of apps, the app's process id, start time and program checked again just before it closes, and the device journal. The policy decides from the plan Aether made and the registry, by the tool's name, never from what a model wrote; anything it doesn't know asks. It asks as before for Aether itself, Windows' own programs, the shell and terminals, security and antivirus programs, password and bank apps, installers and updates, an excluded app, an app with more than one window open, and anything the close plan already refuses. Claude can't propose a Tier 2 operation at all. A close that Windows didn't make ends the mode, like any failed step.

Not yet: the record is kept for the run only (not in the device journal), and a recipient's name is recorded only when a local source gives one; none does yet, so sends show the time without a name.

## Tool servers (MCP)

Give Claude more tools by adding an MCP server: a program on this PC that offers tools over the Model Context Protocol, such as a notes or files server. Type it in the bar, with the program and its arguments exactly as it should start:

```text
add mcp server notes "C:\Program Files\nodejs\node.exe" C:\Tools\notes-server.js
remove mcp server notes
turn off mcp server notes
turn on mcp server notes
mark mcp tool mcp.notes.search read-only
mark mcp tool mcp.notes.search ask
mcp servers
```

Aether asks twice in its approval window. First whether to start the program to see its tools, showing the exact program, its arguments and its folder. Then, after it has listed them and been ended, whether to add it, showing each tool it offers and the ones Aether refused. From then on Claude may propose one of its tools (as `mcp.notes.search`), and Aether asks before each run, showing the values it would send. What the tool answers is shown to you after Aether’s own words and goes nowhere else. **Settings › Set up** lists the servers with **Turn off** or **Turn on** and **Remove**. English words only for now.

### Rules

| Rule | What must stay true |
| --- | --- |
| **MCP-1** | Only you add a server, by typing `add mcp server` in the bar. Heard words are told to type it. A model reply, a tool’s answer, a skill, a schedule, a suggestion, a page, a file and the screen can’t add, change, turn on or mark one; the Set up page can only list, turn off or on and remove. |
| **MCP-2** | Adding asks twice in the approval window: to start the program (the exact program, arguments and folder), then to add it (the tools it offers and those refused). A no, Stop, a closed window or silence at either question adds nothing; at the first nothing starts. |
| **MCP-3** | The program is one executable named by its full path or found on PATH by its exact name; on Windows only an `.exe`. A command shell, PowerShell, WSL or a script host is refused, and so are an interpreter’s flags for code written on the line (`node -e`, `python -c`). It starts with an argument list, never a shell or a command line built from text, in its own folder under Aether’s data folder. |
| **MCP-4** | Its environment is built from a short list of what Windows programs need (`PATH`, `SystemRoot`, `TEMP` and the like). No `ANTHROPIC_*`, `*_API_KEY`, `*_API_TOKEN`, proxy, Aether, Electron or Node setting, and nothing that looks like a key, token, secret or password. |
| **MCP-5** | Aether adds no network destination. What the program does on the internet is its own; the first question says so. |
| **MCP-6** | A server may list at most 32 tools. A tool is offered only when its input is a flat object of strings with a length (or a list of choices), numbers and whole numbers with a range, and true or false: any other JSON Schema keyword, a nested object or list, an open shape, a description over 4000 characters or a schema over 8 KB refuses it. Each tool is checked again against the schema you approved at every call: unknown keys, wrong types and values out of range or over 16 KB in all refuse the call before anything starts. |
| **MCP-7** | Each tool joins Aether’s one registry as `mcp.<server>.<tool>`, with the built-in tools, at Tier 2. A name can never be one of Aether’s own; two server tools that would share a name both go. Only your typed `mark … read-only`, after a question, lets a tool run without asking; `mark … ask` puts the question back. |
| **MCP-8** | Each call asks first in the approval window with its values, unless you marked the tool read-only. Only **Run** there runs it; **Don’t run**, Stop, a closed window or silence runs nothing. There is no “allow without asking” for a server tool. |
| **MCP-9** | A call starts the program, checks that its tool list is exactly the one you approved, makes the one call and ends the program. A server whose list changed is turned off until you add it again. One call at a time, and nothing is ever retried. |
| **MCP-10** | What a tool answers is untrusted data: text only, control characters removed, at most 4000 characters, with Aether’s words first. It is shown to you and nothing else: never run, never read as a command, never sent to Claude, and never able to make a schedule, a procedure, a note, a server, an approval or a mode. |
| **MCP-11** | **Settings → Shortcuts and skills → Tool servers** lists each server with its program’s name, how many tools and whether it is on. **Remove** asks first; the program and its folder stay on the PC. The list lives in `mcp-servers.json` in Aether’s data folder, checked again whenever it is read: a record that names a shell, a changed tool list or an unknown key is left out. At most 8 servers. |
| **MCP-12** | Every program ends with its call or its listing, and at once on Stop, the emergency stop, quit and a crash. A message over 1 MB, more than 200 messages Aether didn’t ask for, anything that isn’t JSON-RPC, or no answer within 15 seconds (starting, listing) or 60 seconds (a call) ends it. Its stderr is read and thrown away. A request from the program (sampling, roots, elicitation) is answered “not supported”. On Windows its own child programs end with it (`taskkill /T`). |
| **MCP-13** | The device journal records the tool’s name, its tier and the outcome (done, failed, refused), never a value or an answer. |
| **MCP-14** | Claude gets the tools’ names, inputs and the server’s short descriptions as untrusted data, and may propose one call, never together with steps or a device change. Claude Code’s own MCP tools stay off (D3). |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-mcp-start.jpg" width="280" alt="Start a tool server to list its tools"><br>Start a tool server to list its tools<br><code>ask-mcp-start</code></td>
<td align="center" width="33%"><img src="design/screens/ask-mcp-add.jpg" width="280" alt="Add a tool server"><br>Add a tool server<br><code>ask-mcp-add</code></td>
<td align="center" width="33%"><img src="design/screens/ask-mcp-added.jpg" width="280" alt="Tool server added"><br>Tool server added<br><code>ask-mcp-added</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-mcp-no.jpg" width="280" alt="Tool server not added"><br>Tool server not added<br><code>ask-mcp-no</code></td>
<td align="center" width="33%"><img src="design/screens/ask-mcp-failed.jpg" width="280" alt="Tool server failed"><br>Tool server failed<br><code>ask-mcp-failed</code></td>
<td align="center" width="33%"><img src="design/screens/ask-mcp-call.jpg" width="280" alt="Run a server tool"><br>Run a server tool<br><code>ask-mcp-call</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/ask-mcp-not-run.jpg" width="280" alt="Server tool not run"><br>Server tool not run<br><code>ask-mcp-not-run</code></td>
<td align="center" width="33%"><img src="design/screens/ask-mcp-result.jpg" width="280" alt="A server tool answered"><br>A server tool answered<br><code>ask-mcp-result</code></td>
<td align="center" width="33%"><img src="design/screens/ask-mcp-timeout.jpg" width="280" alt="Server tool didn’t answer"><br>Server tool didn’t answer<br><code>ask-mcp-timeout</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-setup-servers.jpg" width="280" alt="Set up: tool servers"><br>Set up: tool servers<br><code>settings-setup-servers</code></td>
<td align="center" width="33%"><img src="design/screens/settings-setup-servers-error.jpg" width="280" alt="Set up: tool servers unreadable"><br>Set up: tool servers unreadable<br><code>settings-setup-servers-error</code></td>
</tr>
</table>

Not built yet: tools that take lists or nested values, resources and prompts from a server, the HTTP transport, and a per-tool read-only switch on the Tool servers page (it is typed for now). Untested on Windows: everything here ran on Linux with a Node.js fake server only.

**Code and tests.** [tools.js](app/mcp/tools.js) (pure: schema checks and registry definitions), [client.js](app/mcp/client.js) (stdio JSON-RPC), [env.js](app/mcp/env.js), [servers.js](app/mcp/servers.js) (typed words, program checks, the list file), [wiring.js](app/mcp/wiring.js) (adding, calling, Set up, stop), [local.js](app/mcp/local.js) (files, PATH, `taskkill`), [main.js](app/main.js) (`mcp`, `mcpWords`, the `mcp` channel, the stop paths), [claude-code.js](app/intelligence/claude-code.js) (`mcp` in the reply, `serverTools`), [settings.js](app/settings.js) (`serverRows`). Tests: [mcp](test/mcp.test.js) with the fake server [mcp-server.js](test/fixtures/mcp-server.js), [mcp wiring](test/mcp-wiring.test.js).

## Screenshots and recordings

`screenshot` copies your main screen to the clipboard. `record 5` records it for 5 seconds and saves a video in Movies, or in Videos on Windows and Linux.

### Rules

| Rule      | What must stay true                                                                                                                             |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **REC-1** | A recording lasts 1 to 15 seconds and never has sound.                                                                                          |
| **REC-2** | The bar shows red while it records. Red is kept for recording and deleting, so it always means something.                                       |
| **REC-3** | If an AI wants to record, Aether asks you first, unless you chose **Never**. If you asked for it yourself with the built-in command, it starts. |
| **REC-4** | Both stay on your computer. Aether doesn’t upload them.                                                                                         |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/bar-recording.jpg" width="280" alt="Recording"><br>Recording<br><code>bar-recording</code></td>
</tr>
</table>

**Code and tests.** `copy_region` and `record` in [main.js](app/main.js), and the recorder in [bar.js](app/bar.js). Tests: [share](test/share.test.js), [smoke test](scripts/smoke.js).

## Command line

`opensky-cli` runs a request from a terminal or a script, without the bar. It’s for people who automate things. For now it runs from the source code.

```sh
npm run cli -- "open the downloads folder"
```

### Rules

| Rule      | What must stay true                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **CLI-1** | It uses the same commands and the same checks as the app.                                                                        |
| **CLI-2** | It asks in your terminal, with a new four-digit code each time. A script can’t answer, so piping `yes` into it approves nothing. |
| **CLI-3** | Where it can’t ask or can’t tell which window is in front, it does nothing.                                                      |
| **CLI-4** | Keys come from the environment. It never reads the ones saved in the app.                                                        |
| **CLI-5** | It leaves the same sensitive apps alone as the app. `--exclude` can only add to that list, never take an app off it.             |

While a password manager or a sign-in prompt is in front, it takes no picture and sends no input, and the request ends with the same message as in the app. `--exclude notes.exe` leaves one more app alone. On X11 it sends a picture of all your displays, not only the main one. There’s no voice, recording, numbers or workflows yet. Typing by an AI doesn’t work on a Mac or on Windows, and nothing that needs your approval works on Windows. [The full guide](docs/cli.md)

**Code and tests.** [opensky-cli.js](bin/opensky-cli.js) starts [cli.js](app/headless/cli.js), which uses [runner.js](app/headless/runner.js), [approve.js](app/headless/approve.js), [capture.js](app/headless/capture.js), [target.js](app/headless/target.js) and [open.js](app/headless/open.js) and [exclude.js](app/headless/exclude.js). Tests: [CLI](test/headless-cli.test.js), [sensitive apps](test/headless-exclude.test.js), [runner](test/headless-runner.test.js), [approve](test/headless-approve.test.js), [capture](test/headless-capture.test.js).

## Settings

On Windows, the gear, the tray and the jump list open Settings in a separate window; if it can’t be made, the gear opens the in-bar pages. Changes take effect right away, except for instructions.

In the separate window, **Save** keeps your edited instructions or About me, and **Discard** restores the previous version. Back, Escape and closing the window keep unsaved edits on screen until you decide. Quitting Aether discards unsaved edits. Reopening Settings while recording a shortcut keeps the recorder active. Escape cancels recording. A voice test stops when you leave the page or switch away from the window.

The first page has six groups and a search field. Each group says its state in one line, so most visits end there. A setting has one home.

| Group | What you can change | Starts as |
| --- | --- | --- |
| **AI** | Your AI and **Switch**: the account or key, Claude Code, the model and **More models** | What you chose in setup |
| | **Effort**, with Claude: [Quick, Normal or Smart](#faster-claude-the-warm-spare-effort-modes-and-thinking-ahead) | Normal |
| | **Speed**, with ChatGPT, and **Live conversation** where it exists | Normal, and off |
| | **Instructions**: up to 3,000 characters that go with every request | Empty |
| **Voice** | On or off, who hears you, listening when the bar opens | On, on your computer, listening. On Linux, the AI hears you if it can |
| | How it hears you: word hints, speech model, pause before sending, read it back | |
| | Spoken replies, the voice that speaks and a test | |
| **Permissions** | **Ask before**: [when Aether asks](#asking-first) | Only when it matters |
| | **Access**: [each permission](#permissions), and one test for all of them | |
| | **Offer help**: whether Aether may [offer](#offers) something by itself. Windows only. Its page has the quiet hours and what you said Never to | Off, until you say yes |
| | **Slower mouse**: moves slowly, so you can follow along | Off |
| | **Pause when I move the mouse**: how much movement counts. Linux only | Easily |
| **Start and updates** | **Show Aether in**: menu bar or tray, Dock or taskbar, or both | Both |
| | **Open at login** | Off |
| | **Updates**: automatic updates, and **Check now** | On |
| | [**Set up**](#set-up): every setup item in one place. Windows Settings window only. **Set up again** opens setup | Shows what is done, missing, optional or not available yet |
| **Shortcuts and skills** | **Shortcut**: the keys that open Aether | Ctrl + Space |
| | **Push to talk**: one key to start and send a spoken request | No key |
| | **Stop everything**: a line to read, with the emergency stop keys registered now | |
| | **What you can say**: a list to try | |
| | [**Skills**](#skills), and [**Tool servers**](#tool-servers-mcp): turn off, remove | None |
| **Privacy and data** | Can go to Claude: **Let Claude watch video**, whether a typed [`watch`](#letting-claude-watch) may send Claude moments of your screen. With Claude on Windows only | Off |
| | **Let Claude search the web**: [facts Claude doesn’t know](#searching-the-web). With Claude only | On |
| | **Share button names**: helps your AI find things. Names can include private text | Off |
| | **My notes**: use, add, edit, private, export, delete all | |
| | Stays on this PC: [**Stored data**](#stored-data): see it, delete it, export it. Windows Settings window only | Shows what is kept |

**Saved, but not in Settings yet.** Aether keeps a few more settings that have no row until they have a design: `stopShortcut` (the [emergency stop](#stopping-and-taking-over) keys), `excludedApps` and `excludedAppsRemoved` ([apps it leaves alone](#apps-it-leaves-alone)), `lowResource`, which starts nothing ahead of time (no Claude check at start, no warm helpers and no listening when the bar opens), and `multiDisplay`, off, which lets an AI’s typed request or a control map work on a display other than the main one ([SEE-1](#seeing-the-screen)). `claudeDisconnected` is set by **Disconnect** on the Claude row of **AI**.

### Rules

| Rule      | What must stay true                                                                  |
| --------- | ------------------------------------------------------------------------------------ |
| **SET-1** | Every row shows its current value, so you don’t have to open it to find out.         |
| **SET-2** | A good default is better than another setting. New settings need a reason.           |
| **SET-3** | A setting that doesn’t do anything for you isn’t shown.                              |
| **SET-4** | Anything that changes who gets your voice, screen or words says so on the same page. |
| **SET-5** | An update never changes something you chose, unless it tells you.                    |
| **SET-6** | The first page has at most six groups, each with its state in one line, and a search field. A setting has one home. A group with something off says so in amber. It says only what Aether knows: “Up to date” needs a check that found nothing newer since Aether started, and never hides that automatic updates are off. |
| **SET-7** | The line under **Privacy and data** is built from the real switches. It names what Claude can get: screen pictures, notes (About me is one of them) and web search when on, and button names or video when on. Your instructions, a skill that is on and your voice are named too when they go. Video is named only when pictures work, because a watch needs them. While Claude isn’t connected it says that nothing goes. “Nothing extra goes to Claude” shows only when that is true. With another AI it names that one. The page behind the line says the same: with no AI chosen it names none. |
| **SET-8** | Search covers every row by its title and description. It reads what the pages themselves show, so a setting that isn’t shown isn’t found. Your own words, notes, skills and stored entries aren’t settings and aren’t searched; **Use my notes** is, and leads to the My notes row. A result shows the value and where it lives, and opens that page with the row in focus. Searching changes nothing. Nothing found says so and how to go back. |
| **SET-9** | The old page names still open the right place. `more` opens **Privacy and data** at the video row. `setup` opens **Set up**. Typing `mcp servers` opens **Tool servers**. |
| **SET-10** | Only the Windows Settings window blurs what is behind it. Without the blur (an older Windows, light Windows colours, or another window in front) its tint, edge and lines stay. With transparency off or high contrast it is solid. |
| **SET-11** | On Windows, Settings opens in the middle of the main display, and never under the bar or the orb. Where they would cover it, it opens below them, above them or beside them, a little lower if it must be. |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/set-home.jpg" width="280" alt="Settings, six places"><br>Settings, six places<br><code>set-home</code></td>
<td align="center" width="33%"><img src="design/screens/set-home-bright.jpg" width="280" alt="Settings on a bright desktop"><br>Settings on a bright desktop<br><code>set-home-bright</code></td>
<td align="center" width="33%"><img src="design/screens/set-home-behind.jpg" width="280" alt="Settings behind another window"><br>Settings behind another window<br><code>set-home-behind</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/set-search.jpg" width="280" alt="Settings, searching"><br>Settings, searching<br><code>set-search</code></td>
<td align="center" width="33%"><img src="design/screens/set-none.jpg" width="280" alt="Settings, nothing found"><br>Settings, nothing found<br><code>set-none</code></td>
<td align="center" width="33%"><img src="design/screens/set-privacy.jpg" width="280" alt="Privacy and data"><br>Privacy and data<br><code>set-privacy</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/set-keys.jpg" width="280" alt="Shortcuts and skills"><br>Shortcuts and skills<br><code>set-keys</code></td>
</tr>
</table>

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/settings.jpg" width="280" alt="Settings"><br>Settings<br><code>settings</code></td>
<td align="center" width="33%"><img src="design/screens/settings-ai.jpg" width="280" alt="Your AI"><br>Your AI<br><code>settings-ai</code></td>
<td align="center" width="33%"><img src="design/screens/settings-ai-google.jpg" width="280" alt="Your AI with a Google key"><br>Your AI with a Google key<br><code>settings-ai-google</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-ai-claude.jpg" width="280" alt="AI with Claude"><br>AI with Claude<br><code>settings-ai-claude</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-switch.jpg" width="280" alt="Switch AI"><br>Switch AI<br><code>settings-switch</code></td>
<td align="center" width="33%"><img src="design/screens/settings-more.jpg" width="280" alt="More"><br>More<br><code>settings-more</code></td>
<td align="center" width="33%"><img src="design/screens/settings-instructions.jpg" width="280" alt="Instructions"><br>Instructions<br><code>settings-instructions</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-shortcut.jpg" width="280" alt="Shortcut"><br>Shortcut<br><code>settings-shortcut</code></td>
<td align="center" width="33%"><img src="design/screens/settings-shortcut-record.jpg" width="280" alt="Shortcut: recording"><br>Shortcut: recording<br><code>settings-shortcut-record</code></td>
<td align="center" width="33%"><img src="design/screens/settings-shortcut-taken.jpg" width="280" alt="Shortcut: already used"><br>Shortcut: already used<br><code>settings-shortcut-taken</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/win-settings.jpg" width="280" alt="Settings"><br>Settings<br><code>win-settings</code></td>
</tr>
</table>

**Code and tests.** [settings.js](app/settings.js) draws the pages. [options.js](app/options.js) is the list of what can be saved, and checks each value. Tests: [setup](test/setup.test.js), [connections](test/connections.test.js), [i18n](test/i18n.test.js).

## Menus, shortcut and login

Aether lives where you’d look for it: in the menu bar and the Dock on a Mac, or in the tray and the taskbar on Windows. The menu says what’s going on and has the few things people open it for. On Windows, **Hide Aether** in the tray menu sends the orb away ([ORB-5](#the-orb)), and **See the offer** opens what the dot on the orb stands for. If something needs you, that comes first.

The shortcut is Ctrl + Space. If that isn’t free, Aether tries Alt + Space and then Ctrl + Alt + Space. On GNOME with Wayland, Hyprland, niri and Sway, people set the shortcut [in their desktop](docs/linux.md).

### Rules

| Rule       | What must stay true                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------- |
| **HOME-1** | The menu only shows what works right now. While Aether is busy, **Stop** is at the top.                       |
| **HOME-2** | If something is off, the way to fix it comes first.                                                           |
| **HOME-3** | If your Mac or another app already uses a shortcut, Aether says so instead of promising keys that do nothing. |
| **HOME-4** | Opening at login is your choice. Aether then shows the orb and waits quietly: it doesn’t take the keyboard, and there’s no open bar, no microphone and no sharing. |
| **HOME-5** | **Quit Aether** really quits, including its speech and AI programs.                                           |
| **HOME-6** | There’s only ever one Aether running. Opening it again brings back the bar.                                   |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/menu-mac.jpg" width="280" alt="Menu bar menu"><br>Menu bar menu<br><code>menu-mac</code></td>
<td align="center" width="33%"><img src="design/screens/menu-dock.jpg" width="280" alt="Dock menu"><br>Dock menu<br><code>menu-dock</code></td>
<td align="center" width="33%"><img src="design/screens/menu-working.jpg" width="280" alt="Menu while working"><br>Menu while working<br><code>menu-working</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/menu-mic-off.jpg" width="280" alt="Menu with the microphone off"><br>Menu with the microphone off<br><code>menu-mic-off</code></td>
<td align="center" width="33%"><img src="design/screens/menu-tray.jpg" width="280" alt="Windows tray menu"><br>Windows tray menu<br><code>menu-tray</code></td>
<td align="center" width="33%"><img src="design/screens/menu-taskbar.jpg" width="280" alt="Windows taskbar menu"><br>Windows taskbar menu<br><code>menu-taskbar</code></td>
</tr>
</table>

**Code and tests.** [presence.js](app/presence.js) and [menu.js](app/menu.js) for the menus, [hotkey.js](app/hotkey.js) for the shortcut, [login.js](app/login.js) for opening at login. Tests: [presence](test/presence.test.js), [setup](test/setup.test.js), [login](test/login.test.js).

## When something is off

Things go wrong: the internet drops, a key expires, a plan runs out. Aether says what happened, what still works and what to do next, in normal words.

| What happened                      | What Aether offers                      |
| ---------------------------------- | --------------------------------------- |
| The microphone is off              | Turn it on. Typing still works          |
| There’s no internet                | Try again. Built-in commands still work |
| The company didn’t accept your key | Paste a new one                         |
| You reached your plan’s limit      | Use another AI                          |
| ChatGPT signed you out             | Sign in                                 |
| Your server doesn’t answer         | Try again, or use another AI            |
| The model on your computer stopped | Try again, or use another AI            |
| A step may not have worked         | Look again                              |
| An app may still be opening        | **Carry on** when you see it            |
| Windows protects the window        | You do one step, then **Carry on**      |

### Rules

| Rule      | What must stay true                                              |
| --------- | ---------------------------------------------------------------- |
| **FIX-1** | Never a dead end. Every problem offers a next step.              |
| **FIX-2** | No error codes. Name the company or the thing, then the way out. |
| **FIX-3** | Messages and logs never contain a key.                           |
| **FIX-4** | Aether offers another AI. It never switches for you.             |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/off-offline.jpg" width="280" alt="Offline"><br>Offline<br><code>off-offline</code></td>
<td align="center" width="33%"><img src="design/screens/off-key.jpg" width="280" alt="Key not accepted"><br>Key not accepted<br><code>off-key</code></td>
<td align="center" width="33%"><img src="design/screens/off-limit.jpg" width="280" alt="Plan limit reached"><br>Plan limit reached<br><code>off-limit</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/off-signed-out.jpg" width="280" alt="Signed out"><br>Signed out<br><code>off-signed-out</code></td>
<td align="center" width="33%"><img src="design/screens/off-server.jpg" width="280" alt="Server not answering"><br>Server not answering<br><code>off-server</code></td>
<td align="center" width="33%"><img src="design/screens/off-signin.jpg" width="280" alt="Closed the sign-in"><br>Closed the sign-in<br><code>off-signin</code></td>
</tr>
</table>

**Code and tests.** [trouble.js](app/trouble.js) has every message and its buttons. Tests: [setup](test/setup.test.js), [i18n](test/i18n.test.js).

## Updates

**Updates are off in Aether.** It has no releases and no signing certificate of its own yet, so it doesn’t check, download or contact GitHub. **Check now** says that updates are off. Opensky’s own releases are never offered. The rest of this section is how updates work once Aether has both: once a day it asks GitHub whether there’s a new version, downloads it in the background and installs it when you quit.

### Rules

| Rule      | What must stay true                                                                                                                                                                                                        |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UPD-1** | Before the very first check, Aether tells you that it will contact GitHub, and lets you turn it off.                                                                                                                       |
| **UPD-2** | It never restarts by itself.                                                                                                                                                                                               |
| **UPD-3** | An update is checked before it’s installed. On a Mac and on Windows, it must also be signed by the same publisher.                                                                                                         |
| **UPD-4** | The check contains nothing about you, your settings or what you do. GitHub sees your IP address, as any website does.                                                                                                      |
| **UPD-5** | A copy that can’t replace itself, such as the Windows ZIP, shows a link instead.                                                                                                                                           |
| **UPD-6** | If the daily check fails, Aether doesn’t bother you. It tries again later.                                                                                                                                                 |
| **UPD-7** | Without both an Aether release feed and Aether’s own publisher, nothing is checked, scheduled, announced or downloaded. On Windows, the publisher packaged with the app must be exactly Aether’s before a download starts. |

### Screens

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/update-daily.jpg" width="280" alt="Automatic updates"><br>Automatic updates<br><code>update-daily</code></td>
<td align="center" width="33%"><img src="design/screens/update-getting.jpg" width="280" alt="Downloading"><br>Downloading<br><code>update-getting</code></td>
<td align="center" width="33%"><img src="design/screens/update-ready.jpg" width="280" alt="Ready to restart"><br>Ready to restart<br><code>update-ready</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/update-manual.jpg" width="280" alt="Can’t update itself"><br>Can’t update itself<br><code>update-manual</code></td>
<td align="center" width="33%"><img src="design/screens/update-asks-less.jpg" width="280" alt="Fewer questions"><br>Fewer questions<br><code>update-asks-less</code></td>
<td align="center" width="33%"><img src="design/screens/settings-updates.jpg" width="280" alt="Updates"><br>Updates<br><code>settings-updates</code></td>
</tr>
</table>

**Code and tests.** [updates.js](app/updates.js). Tests: [updates](test/updates.test.js).

## Languages

Aether speaks English only ([D27](DECISIONS.md)): its menus, setup, settings and messages, its built-in commands and what it says. Speech turned into text on this computer is read as English. There is no language to choose, and Windows in another language changes nothing.

### Rules

| Rule       | What must stay true                                                                                                                                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **LANG-1** | Aether's own words and commands are English only. A language in an older or carried-over preferences file is dropped when it is read, with no error, and every other setting is kept.                                                      |
| **LANG-2** | What you type and what is on the screen can be in any language and script. Names, app and window titles, file names, typing, search and replies keep their letters and their direction.                                                    |
| **LANG-3** | Speech turned into text on this computer is always read as English. An AI that hears you directly decides for itself what language it hears. Every request to an AI asks for an answer in English, and your saved instructions go with it. |
| **LANG-4** | The words on the screen that make Aether ask first (buy, delete, send, move, allow) or keep out of a password field are still recognised in other languages. They guard foreign pages.                                                     |

**Code and tests.** [i18n.js](app/i18n.js) fills the gaps in Aether’s sentences and holds the rule to answer in English. The words in other languages for LANG-4 are in [cost.js](app/controls/cost.js) and [autonomy.js](app/autonomy.js). Tests: [i18n](test/i18n.test.js), [approval](test/approval.test.js).

## Privacy and data

[SECURITY.md](SECURITY.md) has every detail. This is the short version.

### What leaves your computer

| You use                                  | Who gets something                                                                           | What                                                                                                                                           |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Built-in commands, numbers and workflows | Nobody                                                                                       |                                                                                                                                                |
| The private AI on this computer          | Nobody                                                                                       |                                                                                                                                                |
| ChatGPT                                  | OpenAI                                                                                       | Your words and pictures of your screen. Your voice only if you chose that, or on Linux                                                         |
| An API key                               | That company, and for OpenRouter, Vercel and TrustedRouter also the company behind the model | Your words, the recent conversation and pictures of your screen                                                                                |
| A live conversation                      | That company, and for OpenRouter also Google                                                 | Your voice and your screen, until you stop                                                                                                     |
| Your own server                          | That server                                                                                  | Your words, the recent conversation and pictures of your screen                                                                                |
| Claude | Anthropic, through Claude Code | Your words, your saved instructions, and what happened to earlier steps in the task. In [the chat](#the-chat): your message, that chat up to 60,000 characters, your instructions and up to 5 notes that fit, never a picture. A picture of the screen only after you [turn it on](#claude-through-claude-code); for a typed [`watch`](#letting-claude-watch), one picture of nine moments. Never your voice |
| [Meeting help](#meeting-help) | Anthropic, through Claude Code | For each real question that is heard: the question, up to 90 seconds or 1,500 characters of what everyone said before it, what you wrote about the meeting, About me and notes that fit. After **Make notes**: all words that were heard, without the private ones. Never the sound |
| Downloads                                | Hugging Face or npm                                                                          | Your IP address. Updates are off, so GitHub gets nothing                                                                                       |

### What stays on your computer

Aether keeps these in its own folder.

| File               | What’s in it                                                                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `preferences.json` | Your settings and instructions as plain text, and your keys, encrypted                                                                                                                            |
| `workflows.json`   | Your workflows, as plain text                                                                                                                                                                     |
| `skills/`          | A copy of each skill you added, exactly as you approved it. Its folder is never read again                                                                                                        |
| `store.json` | What Aether remembers about its own work: task history, schedules, saved procedures, the device journal, suggestion history, your notes and About me, and codes for what you said no to remembering. Fixed fields only, never a password, token, typed text or picture |
| `chats/` | Your chats with Claude: what you typed and pasted, the answers and their times, protected with Windows |
| `offers.dat` | Only with offers on: a code and the time of what you asked, and the words of habits you said yes to, protected with Windows (PROACT-15) |
| `claude-image.json` | Only after you [turn on pictures](#claude-through-claude-code) for Claude: that the check passed, the Claude Code version and the date. Written by the check, never by the app                    |
| `models/`          | The private AI, if you downloaded it                                                                                                                                                              |
| `connector/`       | OpenAI’s program for ChatGPT, if you needed it                                                                                                                                                    |
| `gnome-session`    | On GNOME, the screen you allowed, so it doesn’t ask each time                                                                                                                                     |
| `diagnostics/`     | Only with `AETHER_PERF=1`: timings and CPU and memory numbers, no words or pictures                                                                                                               |

The folder is named Aether (`%APPDATA%\Aether` on Windows). The app was called SkyFall before (DECISIONS D23). The first time Aether starts, before its windows open, it copies the `SkyFall` folder to `Aether`: settings, saved keys and the key that opens them, the store, workflows and the rest, but not Chromium's caches. The copy is made beside it and only put in place when every file arrived; if one can't be copied, Aether uses the `SkyFall` folder as it is for that run and tries again next time. The `SkyFall` folder is never deleted or changed, except that `models/` moves across instead of being copied, because it can be gigabytes. A file named `carried-from.json` in the new folder records that this was done. If the `Aether` folder already holds Aether's own settings, store or key (not just the crash folder Electron makes first), only `preferences.json`, `workflows.json` and `store.json` it lacks are copied, never over its own. With no `SkyFall` folder, it still copies `preferences.json` and `workflows.json` from an older `Opensky` folder. Start at login is a Windows setting, not a file, so it doesn't carry over: turn it off in SkyFall before uninstalling SkyFall, and on in Aether.

### Rules

| Rule       | What must stay true                                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| **DATA-1** | Aether doesn’t collect anything about how you use it.                                                                     |
| **DATA-2** | Saved keys stay in the main part of the app. Its windows can’t read them back, and apps that Aether opens don’t get them. |
| **DATA-3** | A new place that data goes to, a new permission or a new saved value is explained in SECURITY.md in the same change.      |
| **DATA-4** | The speech and AI programs inside the app only listen on your own computer, at a secret address.                          |
| **DATA-5** | Aether’s windows can’t open other pages, and have no more access than they need.                                          |

### Local store rules

| Rule         | What must stay true                                                                                                                                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **STORE-1** | The store holds only the fields its schema names. A record with any other field, or one named like a password, token, typed text, picture, window title or path, is refused whole. Chats and habits are not in the store; they have their own folder and file and their own rules ([CHAT-4](#the-chat), PROACT-15). |
| **STORE-2**  | Values shaped like a key, a token or a picture, and byte buffers, are refused even in an allowed field.                                                                                                                                            |
| **STORE-3** | Only the main part of the app writes to it. No window or bridge can add or change a record (the Stored data page can only list, delete and export, STORE-12), except that My notes and the chat’s card can add or change a note or About me only by your own action, through `app/notes.js`, and the store never sends anything anywhere. |
| **STORE-4**  | A write replaces the whole file or nothing. A failed write changes nothing, in the file or in memory.                                                                                                                                              |
| **STORE-5**  | A damaged, oversized, newer or schema-breaking file is kept aside (the newest three copies) and Aether starts with an empty store. It never crashes on it.                                                                                         |
| **STORE-6** | Each collection has a size limit. History drops its oldest records and counts them; schedules, procedures, notes and what you said no to refuse a new record when full. |
| **STORE-7**  | Deleting a collection, deleting everything (including kept-aside copies) and exporting are available in the module; exporting never mixes collections you didn’t pick.                                                                             |
| **STORE-8**  | The Stored data page shows each collection’s count and opens its newest 100 entries in Aether’s own words: a status, a count, a tool name, a name you gave, a note you wrote or About me. Never a raw stored value it has no words for.                                        |
| **STORE-9** | **Allow again** on the [Offers](#offers) page takes one Never away without asking. Deleting one entry, a whole collection, everything or a chat asks first in the approval window, by click or key, never by voice. Everything includes the chats and the habits. **Remove** on the Offers page takes one habit away without asking. **Keep**, Stop, Escape, a timeout or a question already open deletes nothing. A failed write says so and changes nothing. |
| **STORE-10** | Nothing is deleted while Aether is working, chats included; it says to try again when it’s done. Device changes are deleted all together, never one entry, so undo always knows what changed. |
| **STORE-11** | Export writes exactly the collection you picked, or everything, to the file you choose in Windows’s own save dialog, never into Aether’s own folder. **Export everything** leaves the chats and the habits out and says so. The page never names or learns the path. Nothing is sent anywhere. |
| **STORE-12** | Only the Settings window’s own page reaches the store, with five acts: count, list, delete, delete all and export. None of them can add or change an entry. The Offers page has its own way, to read and to take one Never or one habit away. My notes and the chat’s card “Remember this?” have their own way to `app/notes.js`, for a note, About me or a no only. |

### Memory rules

Aether’s memory is the local store. Four kinds sit over it: **working** (the current task’s context, in memory only), **history** (task history), **procedures** (saved procedures and kept plans) and **notes** (short preferences and facts you chose to keep, and **About me**, one paragraph you wrote about yourself). **My notes** (M2, `app/notes.js` over `app/memory.js`) is the notes part: a plain list you write, and Claude refers to. Type `remember I use metric units` in the bar, or add one on **Settings → Privacy and data → My notes**. Aether says back exactly what it saved. With each request, Claude gets About me and up to 5 of your notes that fit it, as background, never as rules. You write About me at the top of the My notes page. `show my notes`, `forget note 2` (or `forget note` and words from the note; `forget it` stays Stop), `forget all my notes`, `notes off` and `notes on` are typed too. Said aloud, any of them is only told to type it.

| Rule         | What must stay true                                                                                                                                                                                                                                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **MEMORY-1** | Text from the screen, a file, a web page, a search, pasted text, a model reply or a tool can never write memory. Aether may show one sentence you typed in the chat, picked by a fixed rule on this PC. Nothing is saved until you press **Yes** or **Save** on a card that shows the exact words. The only ways in are Aether’s own modules, each with fixed fields, from your own actions (a task you ran, a schedule or procedure you saved, a change you made). |
| **MEMORY-2** | Everything kept is shown back on the Stored data page, and you can delete or export it there.                                                                                                                                                                                                                                                          |
| **MEMORY-3** | Memory never holds a password, token, key, typed text, the words of a request, a picture, a window title or a file path, whatever asks for it ([STORE-1](#local-store-rules), [STORE-2](#local-store-rules)). Four things hold your own words: notes, About me, saved chats, which are kept apart ([CHAT-4](#the-chat)), and habits you said yes to (PROACT-15). In them only some keys are recognized (MEMORY-5).                                                                                                                                          |
| **MEMORY-4** | A note is a short line of up to 200 characters, a preference or a fact, for one app or for all, that you chose to keep. It is written only by your own action: typed in the bar, in Ask in the chat or in Settings, or your **Yes** or **Save** on a suggestion (MEMORY-15). No screen text, file, web page, tool result or AI reply can add or change one. At most 200 notes; a full list refuses a new one and never drops an old one. |
| **MEMORY-5** | A note or About me that holds a picture, or a key shape that the store or the chat knows (STORE-2, [CHAT-8](#the-chat)), is refused. A password without a name in front of it, a card number and an unusual key aren’t recognized and would be saved. The page asks you not to write them: write only what you are happy to have stored in plain text on this computer.                                                                                                                      |
| **MEMORY-6** | One switch turns memory off. While it is off nothing is looked up for a task, no note is added or changed, About me isn’t sent or changed, nothing is suggested, and working memory is emptied. You can still see, export and delete what was kept. |
| **MEMORY-7** | A **private** note is shown only to you, in Stored data and in an export. It is never given to a task or an AI. The Settings window can show one, so on Windows it is left out of pictures while a task runs or Aether listens, and Claude can’t see Settings when you ask about it. If Windows doesn’t confirm that just before and just after a picture, there is none and the request ends.                                                                                                                                                                                                                                        |
| **MEMORY-8** | When Aether looks notes up for a task it picks at most 5 (and 600 characters) by the meaningful words of your request, in a chat also those of your last two typed messages there (they count half), and the name of the program in front. Endings such as “s” and “ing” don’t matter, a word that few of your notes have counts more, and a note’s word of 5 letters or more counts when it is in the program’s file name, which stays on this PC. Technical words in a file name, such as “shipping” and “client”, don’t count. A note that doesn’t fit is skipped. It is the same notes in the same order every time, and Aether never reads a note’s words aloud or sends them anywhere on its own.                                                                                                  |
| **MEMORY-9** | Working memory is at most 16 short items, held in memory only, never written to a file, and forgotten on Stop, when memory is turned off and when Aether quits. Export writes exactly the notes stored, and no other collection.                                                                                                                       |
| **MEMORY-10** | You add, change, mark private, list and remove notes only by your own typed words in the bar or, with nothing pasted, in Ask in the chat (`remember …`, `forget note …`, `forget all my notes`, `show my notes`, `notes off`, `notes on`) or on **Settings → Privacy and data → My notes**. You can also add one by answering the chat’s card (MEMORY-15). Heard words are told to type it and change nothing. Aether says back exactly what it saved; a note shaped like a secret, longer than 200 characters, more than one line or only “this”, “that” or “it” is refused, and the refusal never repeats it. You write, change or empty About me only on that page, and it is kept when you press **Save**: up to 600 characters, a line break becomes a space, and what looks like a secret is refused in the same way. Text that isn’t saved holds the page until you press **Save** or **Discard**; with notes off, only **Discard** works, and the page says to turn notes on to save. |
| **MEMORY-11** | Each Claude request carries at most 5 of your notes (600 characters), the ones that fit it (words such as “is” and “my” don’t count), in their own field `notes`, marked as your own background and preferences: untrusted data, a hint and never a rule. A note can’t approve, schedule, switch on a mode, autonomous mode, a skill or a server, change a tier or add a step, whatever it says. About me (up to 600 characters) goes with each request Claude acts on or answers, in its own field `about`, under the same limits: a hint, never a rule. The planner, reader and researcher get neither notes nor About me. A private note never goes; with notes off, nothing does. |
| **MEMORY-12** | Nothing read from the screen, a file, a web page, a tool’s answer or Claude’s reply can add, change or delete a note or About me. No registry tool names either, and no path a model drives reaches the notes channel. Claude can’t offer to remember anything. Aether’s own rule can, from your typed words only (MEMORY-15). |
| **MEMORY-13** | Removing one note and deleting all of them ask first in the approval window, through Stored data ([STORE-9](#local-store-rules), [STORE-10](#local-store-rules)). Export is Stored data’s export of the notes alone ([STORE-11](#local-store-rules)). The question for one note shows the note, and the answer doesn’t repeat it. What you typed about a note in the chat, and a list you asked for there, stay in that chat until you delete the chat. Both leave About me and what you said no to: you empty it on its page, or delete or export it under Stored data. **Forget what I said no to** asks in the same window. |
| **MEMORY-14** | Notes and About me stay on this PC. The only thing that leaves is About me and the few notes sent with a Claude request, to Claude, which already gets that request. What you said no to never leaves. The switches, and which chats got a card today, are kept in Aether’s settings file. |
| **MEMORY-15** | **Remember this?** is offered only after a whole answer in Ask, for a message you typed with nothing pasted in it. The words are one unbroken piece of 3 to 14 words of one sentence, that starts like “I play”, “I use”, “I prefer”, “I’m making” or “My game is”. A piece with a no-word (not, never, without, if), with “this” or “it”, with a word for a password, an account, a lock, health, an address or another person, with a link, a long number, a four-digit number that can’t be a year or a key shape is never offered. The same goes for text after a colon, for a message that asks to translate, rephrase or act, and neither is what a note or About me already says or what you said no to. It can’t recognise every private thing, such as a name alone. At most one card at a time, one in a chat and three a day. No button is preset, no timer answers, it ignores the first 0.4 seconds, needs a real press in the chat window, and is refused while Aether works. A card you didn’t answer waits in memory only, until Aether quits or its chat is deleted. |
| **MEMORY-16** | **Yes** saves exactly the words on the card and **Save** exactly the words in its box, as a fact, after the checks of a note and the chat’s look at keys. **No, don’t ask again** saves no words: only their hash, mixed with a random value of its own. Someone with your files who guesses the words can check the guess. The list drops nothing: at 500 Aether suggests nothing any more and My notes says so, until **Forget what I said no to** clears it. |

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/set-notes-about.jpg" width="280" alt="My notes, with About me"><br>My notes, with About me<br><code>set-notes-about</code></td>
<td align="center" width="33%"><img src="design/screens/set-notes-about-edit.jpg" width="280" alt="My notes, About me changed"><br>My notes, About me changed<br><code>set-notes-about-edit</code></td>
<td align="center" width="33%"><img src="design/screens/set-notes-about-off.jpg" width="280" alt="My notes, switched off"><br>My notes, switched off<br><code>set-notes-about-off</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-notes.jpg" width="280" alt="My notes"><br>My notes<br><code>settings-notes</code></td>
<td align="center" width="33%"><img src="design/screens/settings-notes-empty.jpg" width="280" alt="My notes: none yet"><br>My notes: none yet<br><code>settings-notes-empty</code></td>
<td align="center" width="33%"><img src="design/screens/settings-notes-off.jpg" width="280" alt="My notes: turned off"><br>My notes: turned off<br><code>settings-notes-off</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-notes-refused.jpg" width="280" alt="My notes: not saved"><br>My notes: not saved<br><code>settings-notes-refused</code></td>
<td align="center" width="33%"><img src="design/screens/settings-notes-error.jpg" width="280" alt="My notes: couldn’t read"><br>My notes: couldn’t read<br><code>settings-notes-error</code></td>
<td align="center" width="33%"><img src="design/screens/settings-note.jpg" width="280" alt="A note"><br>A note<br><code>settings-note</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/bar-note-saved.jpg" width="280" alt="Note saved"><br>Note saved<br><code>bar-note-saved</code></td>
<td align="center" width="33%"><img src="design/screens/set-notes-about-end.jpg" width="280" alt="My notes, further down"><br>My notes, further down<br><code>set-notes-about-end</code></td>
</tr>
</table>

### Set up

**Settings → Start and updates → Set up** (the Windows Settings window) gathers every setup item: Claude Code found or not, the Claude model names (marked **Not tried on this PC yet** until the probe confirms them), ChatGPT sign-in, microphone, the speech model in use, the local eyes model, the spare AI (the backup brain in LOCAL-MODELS), what runs AI on this PC, Ollama, Windows text reading and speech voices, and word hints. Each row says **Done**, missing, optional or **Not available yet** in Aether’s words. Content and links come only from `docs/overnight/LOCAL-MODELS.md` and a fixed list in `app/setup-items.js`.

| Rule          | What must stay true                                                                                                                                                                                                         |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **SETUPUI-1** | Every link opens from a fixed list in code, by its name. No address is built from model or screen text, and only https pages and Windows’s own settings pages are on the list.                                              |
| **SETUPUI-2** | A download needs a click, shows its size and goes through the checked download (`app/download.js`, `app/on-device.js`). It can be cancelled, a failed or changed file is thrown away, and a cancelled one carries on later. |
| **SETUPUI-3** | A model whose size and SHA-256 aren’t pinned in code has no Download button. It shows **Not available yet**, with its page to read.                                                                                         |
| **SETUPUI-4** | The backup brain is only listed. Setup never starts it, and it never sends a screen or a task anywhere.                                                                                                                     |
| **SETUPUI-5** | ChatGPT sign-in is the official browser flow. Aether never handles that credential. Aether doesn’t use Magnitude, and the page doesn’t name it.                                                                                        |

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-setup.jpg" width="280" alt="Set up"><br>Set up<br><code>settings-setup</code></td>
<td align="center" width="33%"><img src="design/screens/settings-setup-getting.jpg" width="280" alt="Set up: downloading"><br>Set up: downloading<br><code>settings-setup-getting</code></td>
<td align="center" width="33%"><img src="design/screens/settings-setup-cancelled.jpg" width="280" alt="Set up: download cancelled"><br>Set up: download cancelled<br><code>settings-setup-cancelled</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-setup-failed.jpg" width="280" alt="Set up: download failed"><br>Set up: download failed<br><code>settings-setup-failed</code></td>
</tr>
</table>

### Stored data

**Settings → Privacy and data → Stored data** (the Windows Settings window) lists task history, schedules, saved procedures and their earlier versions, playbooks, modes, device changes, suggestion history, notes, About me and skills with how many entries each has. Open one to see its newest entries, delete one, delete all of them or export them. **Export everything** and **Delete everything** cover all of them. Your chats are only counted here: Delete everything takes them, Export everything leaves them out. The page says which of these can go to Claude: About me, the notes that fit a request and the words of skills that do. Deleting a paused task means it can no longer be carried on.

<table>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-data.jpg" width="280" alt="Stored data"><br>Stored data<br><code>settings-data</code></td>
<td align="center" width="33%"><img src="design/screens/settings-data-empty.jpg" width="280" alt="Stored data: nothing kept"><br>Stored data: nothing kept<br><code>settings-data-empty</code></td>
<td align="center" width="33%"><img src="design/screens/settings-data-list.jpg" width="280" alt="Stored data: one collection"><br>Stored data: one collection<br><code>settings-data-list</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-data-journal.jpg" width="280" alt="Stored data: device changes"><br>Stored data: device changes<br><code>settings-data-journal</code></td>
<td align="center" width="33%"><img src="design/screens/ask-data-delete.jpg" width="280" alt="Delete stored data"><br>Delete stored data<br><code>ask-data-delete</code></td>
<td align="center" width="33%"><img src="design/screens/ask-data-delete-all.jpg" width="280" alt="Delete everything stored"><br>Delete everything stored<br><code>ask-data-delete-all</code></td>
</tr>
<tr>
<td align="center" width="33%"><img src="design/screens/settings-data-kept.jpg" width="280" alt="Stored data: kept"><br>Stored data: kept<br><code>settings-data-kept</code></td>
<td align="center" width="33%"><img src="design/screens/settings-data-failed.jpg" width="280" alt="Stored data: couldn’t delete"><br>Stored data: couldn’t delete<br><code>settings-data-failed</code></td>
<td align="center" width="33%"><img src="design/screens/settings-data-export.jpg" width="280" alt="Stored data: export"><br>Stored data: export<br><code>settings-data-export</code></td>
</tr>
</table>

**Code and tests.** [store.js](app/store.js) and [its tests](test/store.test.js); the page’s main-process side [stored-data.js](app/stored-data.js), the page in [settings.js](app/settings.js). Tests: [stored data](test/stored-data.test.js), [Settings window](test/settings-host.test.js), [Settings pages](test/settings-window.test.js).

**Code and tests.** [providers.js](app/providers.js), [preload.js](app/preload.js), [setup-preload.js](app/setup-preload.js), [menu-preload.js](app/menu-preload.js) and [review-preload.js](app/controls/review-preload.js). Tests: [preload](test/preload.test.js), [provider environment](test/provider-environment.test.js), [Codex environment](test/codex-environment.test.js).

## Windows, Mac and Linux

|                            | Mac                       | Windows          | Linux                                                                            |
| -------------------------- | ------------------------- | ---------------- | -------------------------------------------------------------------------------- |
| Download                   | Apple Silicon             | x64              | x64                                                                              |
| Comes as                   | Installer (DMG) or ZIP    | Installer or ZIP | AppImage or archive                                                              |
| Signed                     | Yes, and checked by Apple | Yes              | No, use the checksums                                                            |
| Sends clicks and keys with | macOS itself              | Windows itself   | `xdotool` on X11, `wlrctl` and `wtype` on Hyprland, the system’s portal on GNOME |
| Reads button names with    | Accessibility             | UI Automation    | AT-SPI, on X11                                                                   |

**Linux isn’t one system.** What works depends on the desktop:

| Desktop              | What works                                                                     |
| -------------------- | ------------------------------------------------------------------------------ |
| X11                  | Everything that Linux has                                                      |
| Hyprland and Omarchy | One display. No numbers, and people set their own shortcuts                    |
| GNOME with Wayland   | Asks once through the system, and shows its own sign while sharing. No numbers |
| niri and Sway        | An experiment with four commands: `scroll`, `screenshot`, `open` and `label`   |

[How to set up each Linux desktop](docs/linux.md)

**Code and tests.** [native.js](app/native.js), [linux.js](app/linux.js), [gnome.js](app/gnome.js) with [its helper](app/gnome-portal.py), and [wayland.js](app/wayland.js) for niri and Sway. Tests: [Linux](test/linux.test.js), [GNOME](test/gnome.test.js), [Wayland](test/wayland.test.js), [Windows keys](test/windows-extended-keys.test.js).

## How the app is put together

Aether is an [Electron](https://www.electronjs.org) app in plain JavaScript. There’s no framework and no build step for the code. One main process decides and acts. The windows only show things and report what you pressed.

```mermaid
flowchart LR
  subgraph W["Windows. They show and report"]
    bar["Bar and settings"]
    settingsWin["Settings window, Windows"]
    review["Question"]
    overlay["Marks and pointer"]
    setup["Setup and practice"]
    menu["Menu"]
  end
  subgraph M["Main process. It decides and acts"]
    main["main.js"]
    commands["Commands"]
    guard["Checks and questions"]
    client["The AI you chose"]
  end
  subgraph C["Your computer"]
    driver["Mouse, keyboard, screen"]
    whisper["Speech program"]
    model["Private AI"]
  end
  bar <--> main
  settingsWin <--> main
  setup <--> main
  menu <--> main
  main --> overlay
  main --> commands
  main --> guard
  guard <--> review
  guard --> driver
  main <--> client
  client <--> whisper
  client <--> model
  client <-->|"if you chose one online"| cloud["OpenAI, Google and others"]
```

**One idea to know: the epoch.** [main.js](app/main.js) has a number called `epoch`. Every Stop and every new request raises it. Work that takes time remembers the number it started with, and checks it again before doing anything. If it’s different, the work is out of date and ends there. That’s how Stop really stops things.

### The files

| Part                                | Files                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where everything comes together     | [main.js](app/main.js)                                                                                                                                                                                                                                                                                                                |
| Understanding a request             | [commands.js](app/commands.js), [shortcuts.js](app/shortcuts.js), [conversation.js](app/conversation.js), [workflows.js](app/workflows.js)                                                                                                                        |
| Checks, questions and numbers       | Everything in [app/controls](app/controls)                                                                                                                                                                                                                                                                                            |
| Mouse, keyboard and screen          | [native.js](app/native.js), [pointer.js](app/pointer.js), [input-guard.js](app/input-guard.js), [paste.js](app/paste.js), [share.js](app/share.js), [linux.js](app/linux.js), [gnome.js](app/gnome.js), [wayland.js](app/wayland.js), [windows-apps.js](app/windows-apps.js)                                                          |
| Voice                               | [audio.js](app/audio.js), [speech.js](app/speech.js), [whisper.js](app/whisper.js), [local-services.js](app/local-services.js)                                                                                                                                                                                                        |
| Choosing an AI                      | [ai.js](app/ai.js), [providers.js](app/providers.js), [connections.js](app/connections.js), [connector.js](app/connector.js), [on-device.js](app/on-device.js), [download.js](app/download.js), [gateway-url.js](app/gateway-url.js)                                                                                                  |
| ChatGPT                             | [codex.js](app/codex.js)                                                                                                                                                                                                                                                                                                              |
| Claude                              | Everything in [app/intelligence](app/intelligence)                                                                                                                                                                                                                                                                                    |
| Keeping track of a task             | [task.js](app/task.js), [verify.js](app/verify.js), [locate.js](app/locate.js), [recovery.js](app/recovery.js)                                                                                                                                                                                                                        |
| Leaving things alone and stopping   | [exclusions.js](app/exclusions.js), [emergency.js](app/emergency.js), [lease.js](app/lease.js)                                                                                                                                                                                                                                        |
| Screens and pictures                | [displays.js](app/displays.js), [frames.js](app/frames.js)                                                                                                                                                                                                                                                                            |
| Housekeeping                        | [resources.js](app/resources.js), [ui-state.js](app/ui-state.js), [ipc-guard.js](app/ipc-guard.js), [settings-host.js](app/settings-host.js), [atomic-file.js](app/atomic-file.js), [store.js](app/store.js), [migrate.js](app/migrate.js), [perf.js](app/perf.js)                                                                    |
| API keys and your own server        | [chat-completions.js](app/chat-completions.js) and [chat-stream.js](app/chat-stream.js) are shared. Then [openai.js](app/openai.js), also for Google without live, [openrouter.js](app/openrouter.js), [vercel.js](app/vercel.js), also for your own server, [deepseek.js](app/deepseek.js), [trustedrouter.js](app/trustedrouter.js) |
| Live conversations                  | [gemini.js](app/gemini.js), [gemini-wire.js](app/gemini-wire.js), [realtime.js](app/realtime.js), [minicpm.js](app/minicpm.js)                                                                                                                                                                                                        |
| Private AI, Ollama and Studio       | [local-vision.js](app/local-vision.js)                                                                                                                                                                                                                                                                                                |
| Windows                             | [bar.js](app/bar.js), [settings.js](app/settings.js), [setup-window.js](app/setup-window.js), [setup.js](app/setup.js), [coach.js](app/coach.js), [helper.js](app/helper.js), [menu.js](app/menu.js), [overlay.js](app/overlay.js), [label.js](app/label.js)                                                                          |
| The bridge between windows and main | [preload.js](app/preload.js), [setup-preload.js](app/setup-preload.js), [menu-preload.js](app/menu-preload.js), [review-preload.js](app/controls/review-preload.js)                                                                                                                                                                   |
| Looks | [tokens.css](app/tokens.css), [ui.css](app/ui.css), [ui.js](app/ui.js), [wave.js](app/wave.js), [glass.js](app/glass.js), [glass.css](app/glass.css), [behind-page.js](app/behind-page.js), [behind.css](app/behind.css), [examples.js](app/examples.js) |
| Living on your computer             | [presence.js](app/presence.js), [hotkey.js](app/hotkey.js), [login.js](app/login.js), [permissions.js](app/permissions.js), [updates.js](app/updates.js), [visibility.js](app/visibility.js), [bar-bounds.js](app/bar-bounds.js), [options.js](app/options.js), [trouble.js](app/trouble.js), [i18n.js](app/i18n.js)                  |
| Command line                        | Everything in [app/headless](app/headless)                                                                                                                                                                                                                                                                                            |
| The chat | [chat-host.js](app/chat-host.js), [chats.js](app/chats.js), [chat-secrets.js](app/chat-secrets.js), [chat.js](app/chat.js), [chat-preload.js](app/chat-preload.js) |
| Letting Claude watch                | [watch.js](app/watch.js) |
| Showing Aether how                  | Everything in [app/record](app/record)                                                                                                                                                                                                                                                                                                |

## Testing and releasing

| Check                | What it does                                                              | When                                             |
| -------------------- | ------------------------------------------------------------------------- | ------------------------------------------------ |
| `npm run check`      | Formatting and all automated tests, with pretend desktops and pretend AIs | Every code change                                |
| `npm run smoke`      | Opens real Aether windows with a pretend screen. Doesn’t contact an AI    | Anything people see, or that touches the desktop |
| `npm run audit:deps` | Checks the packages we depend on                                          | Changes to packages                              |
| `npm run pack`       | Builds the app on your computer, as **Aether Dev**                        | Changes to packaging                             |

Every pull request runs these on Mac, Windows and Linux. The same job builds the app and, on Mac and Windows, tries the packaged speech and AI programs.

What automated tests can’t tell us is how Aether feels on a real computer: your microphone, your display, your apps. That’s why a report such as “I tried this on Windows 11 and it worked” is so useful.

For a release, the Mac and Windows downloads are signed, the Mac one is also checked by Apple, and [a separate job](.github/workflows/verify-downloads.yml) downloads what was published and checks it. Only [the maintainer](GOVERNANCE.md) publishes releases. [Every step](CONTRIBUTING.md#package-a-build)

## What isn’t done yet

Things we know about. [The roadmap](ROADMAP.md) says what comes next, and [the open issues](https://github.com/saadkamal/opensky/issues) have the bugs.

| Gap                                                                                                                                                   | Where                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Speech isn’t in the Linux download                                                                                                                    | [Voice](#voice)                               |
| The 0.9 look needs a try on real Windows and Linux desktops                                                                                           | [Setup](#setup)                               |
| We need a result from Windows 11 with Smart App Control on                                                                                            | [Windows](#windows-mac-and-linux)             |
| The private AI hasn’t been measured on a PC without a graphics card                                                                                   | [Your AI](#your-ai)                           |
| The ChatGPT connector needs a try on a computer that never had it                                                                                     | [Your AI](#your-ai)                           |
| The tile you drag into System Settings stays at the bottom of the screen. It should follow the window                                                 | [Permissions](#permissions)                   |
| The cursor and highlight ring from the design aren’t built. The pointer mark does both jobs                                                           | [Pointing things out](#pointing-things-out)   |
| Numbers, and finding a button by its name, don’t work on Wayland                                                                                      | [Numbers](#numbers)                           |
| One screen per request. The `multiDisplay` setting is off until it’s tried on two real displays with different scaling                                | [Seeing the screen](#seeing-the-screen)       |
| Claude can’t see the screen until your own check turns pictures on, and nothing has been tried with a real signed-in Claude Code yet                  | [Claude](#claude-through-claude-code)         |
| Settings rows for the stop shortcut, the apps left alone, low resource use, more than one display and how sure the finder must be need a design first | [Settings](#settings)                         |
| Apps left alone can’t be named on Linux                                                                                                               | [Apps it leaves alone](#apps-it-leaves-alone) |
| Updates are off until Aether has its own releases and certificate                                                                                     | [Updates](#updates)                           |

## Your first day

1. **Use it.** [Download Aether](README.md#download), go through setup and do the three practice tasks. Then try “Show numbers”, and press Stop in the middle of something.
2. **Read [what happens when you ask for something](#what-happens-when-you-ask-for-something)** and [asking first](#asking-first). Those two explain most decisions in the code.
3. **Look through [every screen](design/SCREENS.md)**, or open [the prototype](design/prototype.html) in your browser and click around.
4. **Run it yourself.** You need Node.js 24. [CONTRIBUTING.md](CONTRIBUTING.md#run-a-local-copy) has the commands.
5. **Follow one request through the code.** Start at `run` in [main.js](app/main.js) with “scroll down”, then with something only an AI can do.
6. **Read [the security page](SECURITY.md)** before you change anything that clicks, types, asks or sends.
7. **Pick something small.** Until 31 December 2026 we’re [focusing on fixing bugs](ANNOUNCEMENT.md), so a bug you can reproduce is the best place to start.

## Words we use

| Word                         | What we mean                                                             |
| ---------------------------- | ------------------------------------------------------------------------ |
| Bar                          | The small strip where you talk or type to Aether                         |
| Built-in command             | A request Aether understands without an AI                               |
| Batch                        | The 1 to 8 steps an AI sends at once                                     |
| Step or action               | One thing Aether does, such as a click                                   |
| Question, review or approval | The window that asks before something that matters. The code says review |
| Mark                         | A label, box or line on your screen. It never clicks                     |
| Overlay                      | The see-through window that marks are drawn in                           |
| Control                      | A button, link, tab or similar that Aether knows by name                 |
| Frame                        | One picture of the screen                                                |
| Live conversation            | An AI that hears you directly and follows along                          |
| Connection or provider       | The AI you chose, and how Aether reaches it. The code says both          |
| Connector                    | OpenAI’s Codex program, which handles signing in with ChatGPT            |
| Driver                       | The code that sends clicks and keys on one system                        |
| Takeover                     | You click while Aether types, so it pauses. Off Windows, typing or opening the bar does too |

## Keeping this guide true

A guide like this is only useful if you can trust it, so it changes together with the app.

- **You changed how something behaves?** Update its rule and table here in the same pull request.
- **You built something new?** Give it a section with the same parts, a row in [everything at a glance](#everything-at-a-glance) and its files in [the list](#the-files).
- **You fixed a gap?** Remove it from [what isn’t done yet](#what-isnt-done-yet).
- **You found something here that isn’t true?** That’s a bug, either in the guide or in the app. [Tell us](https://github.com/saadkamal/opensky/issues/new?template=bug.yml).

`npm run check` makes sure that every screen is in this guide, that every link to a file works and that no two rules share a name. It can’t tell whether a sentence is still right. That’s up to us.
