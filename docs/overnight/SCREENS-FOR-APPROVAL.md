# Screens for your approval

Updated 2026-12-20 to head `3ccd804`. Written first for step 5 of [prompt 15](../prompts/15-prove-then-finish.md). Every screen and state drawn in [the prototype](../../design/prototype.html) after the Phase 2 pill work (`30f3483`, the 22 pill screens) that you have not approved. None of them is approved yet. Say **yes**, **no** or **change** (and what) on each line and send the page back. Nothing on it is built as final until you do.

How to read it:

- **98 screens**: the first 47 below (up to and including “Settings: Set up and Stored data”) and 51 added since, each a photo of the prototype (`design/screens/NAME.jpg`). Their steps are in [FLOWS.md](../../design/FLOWS.md); the full catalogue is [SCREENS.md](../../design/SCREENS.md).
- **The glass look.** Every picture below is in the smoked liquid-glass look, which you said "isn't liquid glass". The first group (glass) is the look itself. If you refuse the look, the answer to every other screen is about its words and layout, not its glass.
- **Also not approved, and not repeated here:** the 22 pill screens of Phase 2B and the older screens from Opensky, now restyled in the same glass.
- **Redrawn:** the four `settings-setup*` pictures (listed in the first part) were redrawn after the merge to add the Claude models row and the Tool servers rows. Judge the new picture. `settings-voice` and its ChatGPT and other-AI variants were redrawn for the new Voice rows and are listed in the last group.
- Most of the 51 added screens carry a "Windows" note in SCREENS.md: they are only built in the Windows app, and none has run on real Windows.
- The screens for features are built in the app (see [FEATURE-TABLE.md](FEATURE-TABLE.md)); none has been seen on your laptop.

## The glass look

### Light follows the pointer

`pill-pointer` · The specular highlight and a patch of the rim light up under the pointer.

![](../../design/screens/pill-pointer.jpg)

Approve: yes / no / change

### Press

`pill-press` · A pressed control grows, a ring spreads from the touch point and it springs back past rest.

![](../../design/screens/pill-press.jpg)

Approve: yes / no / change

### Changing shape

`pill-morph` · While the pill widens it stretches along the move, then settles.

![](../../design/screens/pill-morph.jpg)

Approve: yes / no / change

### Glass controls

`pill-glass` · Switch, slider, segmented control, buttons and menu.

![](../../design/screens/pill-glass.jpg)

Approve: yes / no / change

### Over a busy picture

`pill-over-busy` · Text stays readable over stripes of bright colour, and the rim keeps the shape.

![](../../design/screens/pill-over-busy.jpg)

Approve: yes / no / change

## Learning by demonstration and learned procedures

### Watching how you do it

`pill-watching` · Learning by demonstration.

![](../../design/screens/pill-watching.jpg)

Approve: yes / no / change

### Watching, paused

`pill-watching-paused` · Paused by itself for a password field, an excluded app or a Windows prompt, and says which.

![](../../design/screens/pill-watching-paused.jpg)

Approve: yes / no / change

### What Aether learned

`pill-learned` · After Stop, the task list shows the steps in words and the tier.

![](../../design/screens/pill-learned.jpg)

Approve: yes / no / change

### Nothing to repeat

`pill-learned-nothing` · A recording with only focus moves, or one stopped by the emergency stop, keeps nothing and says so.

![](../../design/screens/pill-learned-nothing.jpg)

Approve: yes / no / change

### Saved procedures

`pill-procedures` · Each learned procedure is listed with what it needs: its steps, its program and its tier.

![](../../design/screens/pill-procedures.jpg)

Approve: yes / no / change

### Filling in the blanks

`pill-procedure-blanks` · A procedure that types something asks for each blank before it starts.

![](../../design/screens/pill-procedure-blanks.jpg)

Approve: yes / no / change

### Ready to run

`pill-procedure-ready` · Every blank is filled.

![](../../design/screens/pill-procedure-ready.jpg)

Approve: yes / no / change

### A run that stopped

`pill-procedure-stopped` · A target that isn’t there, more than one that fits, another program in front, a password field with the keyboard or a window that never came stops the run before that step, and says so.

![](../../design/screens/pill-procedure-stopped.jpg)

Approve: yes / no / change

### Editing a procedure

`pill-procedure-edit` · A copy in memory: move a step up or down, delete it, or make it always ask first.

![](../../design/screens/pill-procedure-edit.jpg)

Approve: yes / no / change

### A dry run

`pill-procedure-try` · Try looks for each click’s target in the procedure’s program and outlines the ones it finds, numbered.

![](../../design/screens/pill-procedure-try.jpg)

Approve: yes / no / change

### Versions

`pill-procedure-versions` · Every Save and every Restore keeps the procedure as it was, up to ten versions.

![](../../design/screens/pill-procedure-versions.jpg)

Approve: yes / no / change

## Suggestions

### A suggestion

`pill-suggestion` · Off until the person turns a kind on.

![](../../design/screens/pill-suggestion.jpg)

Approve: yes / no / change

### Choosing suggestions

`pill-suggestion-kinds` · Each kind has its own switch, all off at first.

![](../../design/screens/pill-suggestion-kinds.jpg)

Approve: yes / no / change

## The Device sheet and playbooks

### Device

`pill-device` · Opened by typing “device” or “playbooks” in the bar.

![](../../design/screens/pill-device.jpg)

Approve: yes / no / change

### Device, nothing read

`pill-device-failed` · A fact Windows doesn’t answer within 10 seconds, a missing battery or a journal that can’t be read is said plainly; nothing is guessed and nothing changes.

![](../../design/screens/pill-device-failed.jpg)

Approve: yes / no / change

### A playbook, shown whole

`pill-playbook` · Every step in Aether’s own words.

![](../../design/screens/pill-playbook.jpg)

Approve: yes / no / change

### A playbook saved

`pill-playbook-saved` · Only the person’s own typed “new playbook” or “edit playbook” saves.

![](../../design/screens/pill-playbook-saved.jpg)

Approve: yes / no / change

### A playbook not saved

`pill-playbook-refused` · A step Aether can’t use, a name already taken or more than 12 steps saves nothing and says why.

![](../../design/screens/pill-playbook-refused.jpg)

Approve: yes / no / change

## Questions Aether asks first

### A device change your AI asked for

`ask-device` · Aether’s own words for the change.

![](../../design/screens/ask-device.jpg)

Approve: yes / no / change

### A schedule that changes something

`ask-schedule` · Not read-only, so asked here, never by the task sheet’s button.

![](../../design/screens/ask-schedule.jpg)

Approve: yes / no / change

### Keep a display setting

`ask-keep-display` · Put back in 15 seconds unless kept.

![](../../design/screens/ask-keep-display.jpg)

Approve: yes / no / change

### Display put back

`ask-keep-display-back` · After Put back, the countdown or Stop.

![](../../design/screens/ask-keep-display-back.jpg)

Approve: yes / no / change

### Delete stored data

`ask-data-delete` · The collection and a count, in Aether’s words.

![](../../design/screens/ask-data-delete.jpg)

Approve: yes / no / change

### Delete everything stored

`ask-data-delete-all` · How many, and from what.

![](../../design/screens/ask-data-delete-all.jpg)

Approve: yes / no / change

### Display not put back

`ask-keep-display-failed` · Windows refused.

![](../../design/screens/ask-keep-display-failed.jpg)

Approve: yes / no / change

### Run a playbook

`ask-playbook` · The whole list first, in Aether’s own words.

![](../../design/screens/ask-playbook.jpg)

Approve: yes / no / change

### Playbook not run

`ask-playbook-no` · After Don’t run, Stop, silence or a closed window.

![](../../design/screens/ask-playbook-no.jpg)

Approve: yes / no / change

### Playbook stopped

`ask-playbook-stopped` · A step Windows didn’t make, a no to a step’s own question, or Stop ends the run.

![](../../design/screens/ask-playbook-stopped.jpg)

Approve: yes / no / change

### Start a mode

`ask-mode` · Typed only.

![](../../design/screens/ask-mode.jpg)

Approve: yes / no / change

### Mode left

`ask-mode-off` · “Leave mode” puts back each value Aether changed; a setting you changed since stays.

![](../../design/screens/ask-mode-off.jpg)

Approve: yes / no / change

### Mode still on at start

`ask-mode-crash` · Aether stopped mid-mode.

![](../../design/screens/ask-mode-crash.jpg)

Approve: yes / no / change

## Settings: Set up and Stored data

### Set up

`settings-setup` · Every setup item, each done, missing, optional or not available yet. New in group 9b: the **Claude models** row (fast haiku, standard sonnet, strongest opus, "To be checked on the laptop" until the probe confirms them).

![](../../design/screens/settings-setup.jpg)

Approve: yes / no / change

### Set up: downloading

`settings-setup-getting` · Size shown, Cancel on the row.

![](../../design/screens/settings-setup-getting.jpg)

Approve: yes / no / change

### Set up: download cancelled

`settings-setup-cancelled` · What arrived is kept; Carry on continues from there.

![](../../design/screens/settings-setup-cancelled.jpg)

Approve: yes / no / change

### Set up: download failed

`settings-setup-failed` · A file that fails its check is thrown away.

![](../../design/screens/settings-setup-failed.jpg)

Approve: yes / no / change

### Stored data

`settings-data` · What Aether keeps, counted.

![](../../design/screens/settings-data.jpg)

Approve: yes / no / change

### Stored data: nothing kept

`settings-data-empty` · Every count says so, and delete has nothing to ask about.

![](../../design/screens/settings-data-empty.jpg)

Approve: yes / no / change

### Stored data: one collection

`settings-data-list` · Newest first, Aether’s own words, Delete on each row.

![](../../design/screens/settings-data-list.jpg)

Approve: yes / no / change

### Stored data: device changes

`settings-data-journal` · Deleted all together, so undo always knows what changed.

![](../../design/screens/settings-data-journal.jpg)

Approve: yes / no / change

### Stored data: kept

`settings-data-kept` · After Keep it, Stop or silence.

![](../../design/screens/settings-data-kept.jpg)

Approve: yes / no / change

### Stored data: couldn’t delete

`settings-data-failed` · The file couldn’t be written.

![](../../design/screens/settings-data-failed.jpg)

Approve: yes / no / change

### Stored data: export

`settings-data-export` · Windows’s own save dialog picks the file.

![](../../design/screens/settings-data-export.jpg)

Approve: yes / no / change

## Autonomous mode (AUTO)

### Autonomous mode on

`pill-autonomous-on` · Typed only. Says how long, and what it still asks about.

![](../../design/screens/pill-autonomous-on.jpg)

Approve: yes / no / change

### Autonomous mode working

`pill-autonomous` · The time left and Stop stay on the pill the whole time.

![](../../design/screens/pill-autonomous.jpg)

Approve: yes / no / change

### A step that still asks

`pill-autonomous-asks` · Paying, deleting, installing, passwords and shutting down always ask.

![](../../design/screens/pill-autonomous-asks.jpg)

Approve: yes / no / change

### Autonomous mode ended by its limit

`pill-autonomous-limit` · Says why it ended and what it did.

![](../../design/screens/pill-autonomous-limit.jpg)

Approve: yes / no / change

### Autonomous mode ended by Stop

`pill-autonomous-stopped` · Stop ends it at once; nothing more is sent.

![](../../design/screens/pill-autonomous-stopped.jpg)

Approve: yes / no / change

## Working indicator (WORK)

### Working, with the pill out of the way

`pill-working` · While Aether clicks or looks at the screen the pill steps aside. A glass strip stays in its place with a slow light, the state and the stop keys. Clicks go through it, and it is left out of every picture Aether takes.

![](../../design/screens/pill-working.jpg)

Approve: yes / no / change

### Working, waiting for you

`pill-working-waiting` · A question is open in its own window. The strip says so and stays still.

![](../../design/screens/pill-working-waiting.jpg)

Approve: yes / no / change

### Working, paused

`pill-working-paused` · The task is held. The strip says Paused and the keys that stop it. Carry on is in the pill, never here.

![](../../design/screens/pill-working-paused.jpg)

Approve: yes / no / change

### Working with reduced motion

`pill-working-still` · Windows animations off: no light crosses the glass and the circle steps slowly.

![](../../design/screens/pill-working-still.jpg)

Approve: yes / no / change

## Voice settings and read it back

### Voice: word hints

`settings-voice-words` · Names and words Whisper should listen for. Add and Remove save at once.

![](../../design/screens/settings-voice-words.jpg)

Approve: yes / no / change

### Voice: no word hints

`settings-voice-words-empty` · Nothing added: Whisper hears as it did before.

![](../../design/screens/settings-voice-words-empty.jpg)

Approve: yes / no / change

### Voice: a word that can’t be used

`settings-voice-words-error` · Symbols and long words are refused before anything is saved, and the list stays as it was.

![](../../design/screens/settings-voice-words-error.jpg)

Approve: yes / no / change

### Voice: fifty words

`settings-voice-words-full` · At 50 the field is off and says why. Remove one to add another.

![](../../design/screens/settings-voice-words-full.jpg)

Approve: yes / no / change

### Voice: speech model

`settings-voice-model` · Only a model Aether can check can be chosen. Small and medium say they aren’t available yet and point at the download page.

![](../../design/screens/settings-voice-model.jpg)

Approve: yes / no / change

### Voice: pause before sending

`settings-voice-pause` · Shorter or longer in 20 ms steps from 0.5 to 0.9 seconds. Shorter is faster but may cut you off.

![](../../design/screens/settings-voice-pause.jpg)

Approve: yes / no / change

### Read it back

`pill-readback` · Off until the person turns it on in Settings, Voice. After speech becomes text, the bar shows what was heard in a field. The person fixes it by typing and presses Send, or Cancel. Heard words approve nothing, and no timer ever sends them. Stop, hiding the bar and the emergency stop cancel it. “Stop” said aloud and whole built-in commands still run at once.

![](../../design/screens/pill-readback.jpg)

Approve: yes / no / change

### Read it back: nothing left

`pill-readback-empty` · With the field empty Send is off and the bar says so. Cancel still works.

![](../../design/screens/pill-readback-empty.jpg)

Approve: yes / no / change

### Read it back: too long

`pill-readback-long` · Over 4,000 characters, Send is off and the bar says to shorten it. Nothing is sent.

![](../../design/screens/pill-readback-long.jpg)

Approve: yes / no / change

### Read it back: cancelled

`pill-readback-cancelled` · After Cancel, Stop or hiding the bar. Nothing was sent, and the bar says so.

![](../../design/screens/pill-readback-cancelled.jpg)

Approve: yes / no / change

## Router and sorting (ROUTE, SORT)

### Built-in commands only

`pill-route-ask` · A sentence made only of built-in commands could be several local commands or one task for Claude. Aether asks once and sends nothing. The words stay in the field; sent alone, each runs here, and “use Claude for this:” sends all of it to Claude. A command that is only part of a bigger request goes to Claude as that request.

![](../../design/screens/pill-route-ask.jpg)

Approve: yes / no / change

### Half an instruction

`pill-sort-wait` · Words that end open (“and”, “and then”, a trailing comma) never start anything. The words stay in the field to finish.

![](../../design/screens/pill-sort-wait.jpg)

Approve: yes / no / change

### Add to it, or a new task?

`pill-sort-ask` · Words that point back (“and make it red”) while the last task was in another app. Aether asks instead of guessing. Starting with “also” adds it; “new task:” keeps it separate, and that answer is remembered for this kind of phrase.

![](../../design/screens/pill-sort-ask.jpg)

Approve: yes / no / change

### Adding to a task

`pill-sort-joined` · A follow-up (“and make it bold”) joins the person’s own task it points back to. The pill first says “Adding to: Make the heading blue · type “new task” to undo”, then every status line starts with that task’s name while it is in front, and “new task” undoes the join before anything was done. Control words (stop, never mind, pause the task) act at once on the person’s own task and approve nothing.

![](../../design/screens/pill-sort-joined.jpg)

Approve: yes / no / change

### Two tasks fit

`pill-sort-two` · “Do it” while two of the person’s own tasks are live. Aether never picks one.

![](../../design/screens/pill-sort-two.jpg)

Approve: yes / no / change

### Kept separate

`pill-sort-separated` · After “new task”: a waiting task forgets the join; a request in flight that hasn’t acted is asked again as its own task.

![](../../design/screens/pill-sort-separated.jpg)

Approve: yes / no / change

### Too late to separate

`pill-sort-too-late` · On failure: once Aether acted on the joined request, nothing is stopped or repeated by itself. The person stops it and asks again.

![](../../design/screens/pill-sort-too-late.jpg)

Approve: yes / no / change

## Tool servers (MCP)

### Set up: tool servers

`settings-setup-servers` · Each server the person added: on or off, Remove asks first. Nothing here adds one.

![](../../design/screens/settings-setup-servers.jpg)

Approve: yes / no / change

### Set up: tool servers unreadable

`settings-setup-servers-error` · The list couldn’t be read. Nothing starts.

![](../../design/screens/settings-setup-servers-error.jpg)

Approve: yes / no / change

### Start a tool server to list its tools

`ask-mcp-start` · Typed only: add mcp server, a name, the program. The exact program, arguments and folder first. Don’t start, Stop or silence starts nothing.

![](../../design/screens/ask-mcp-start.jpg)

Approve: yes / no / change

### Add a tool server

`ask-mcp-add` · The tools it offers and the ones Aether refused. Don’t add keeps nothing.

![](../../design/screens/ask-mcp-add.jpg)

Approve: yes / no / change

### Tool server added

`ask-mcp-added` · Each of its tools asks before it runs.

![](../../design/screens/ask-mcp-added.jpg)

Approve: yes / no / change

### Tool server not added

`ask-mcp-no` · After a no to either question, Stop or silence.

![](../../design/screens/ask-mcp-no.jpg)

Approve: yes / no / change

### Tool server failed

`ask-mcp-failed` · It didn’t start, didn’t speak MCP, sent too much or offered no tool Aether can check. Aether ended it.

![](../../design/screens/ask-mcp-failed.jpg)

Approve: yes / no / change

### Run a server tool

`ask-mcp-call` · Your AI proposed it. The values first; Don’t run, Stop or silence runs nothing.

![](../../design/screens/ask-mcp-call.jpg)

Approve: yes / no / change

### Server tool not run

`ask-mcp-not-run` · Nothing started and nothing was sent.

![](../../design/screens/ask-mcp-not-run.jpg)

Approve: yes / no / change

### A server tool answered

`ask-mcp-result` · Aether’s words first, then the answer as text. It is only shown.

![](../../design/screens/ask-mcp-result.jpg)

Approve: yes / no / change

### Server tool didn’t answer

`ask-mcp-timeout` · Ended after the time limit, never tried again.

![](../../design/screens/ask-mcp-timeout.jpg)

Approve: yes / no / change

## Skills (SKILL)

### Skills: none yet

`settings-skills-empty` · Says what a skill is. Nothing is downloaded or suggested.

![](../../design/screens/settings-skills-empty.jpg)

Approve: yes / no / change

### Skills

`settings-skills` · What you added, each with its version, on or off and how many tools. Add a skill opens Windows’s folder picker.

![](../../design/screens/settings-skills.jpg)

Approve: yes / no / change

### A skill: what it can do

`settings-skill` · Every tool and its tier, its words for Claude and its steps. On and off need no question; Remove asks.

![](../../design/screens/settings-skill.jpg)

Approve: yes / no / change

### A skill: changed, off

`settings-skill-changed` · Its file isn’t what you approved. It is off until you look at it again.

![](../../design/screens/settings-skill-changed.jpg)

Approve: yes / no / change

### Skills: not added

`settings-skill-refused` · A file with code, an unknown tool, a tier, a secret or a link is refused before anything is asked, with why.

![](../../design/screens/settings-skill-refused.jpg)

Approve: yes / no / change

### Skills: cancelled

`settings-skill-cancelled` · After Cancel in the picker or the approval window, Stop or silence. Nothing kept.

![](../../design/screens/settings-skill-cancelled.jpg)

Approve: yes / no / change

### Add a skill

`ask-skill` · The whole skill first: every tool with the registry’s own tier, its words for Claude and its steps. Cancel, Stop or silence keeps nothing. Never by voice.

![](../../design/screens/ask-skill.jpg)

Approve: yes / no / change

### Update a skill

`ask-skill-update` · Same name, new file: what changed is named. Cancel keeps the old version exactly as it was.

![](../../design/screens/ask-skill-update.jpg)

Approve: yes / no / change

### A skill’s file changed

`ask-skill-changed` · Aether’s copy isn’t what you approved, so it is off. Turn on shows it whole again; Keep it off changes nothing.

![](../../design/screens/ask-skill-changed.jpg)

Approve: yes / no / change

### Remove a skill

`ask-skill-remove` · Its copy and record go; the folder it came from isn’t touched.

![](../../design/screens/ask-skill-remove.jpg)

Approve: yes / no / change

### Run a skill’s steps

`ask-skill-run` · Typed “run skill … with …” only. The steps with your values, first; then each still asks as usual.

![](../../design/screens/ask-skill-run.jpg)

Approve: yes / no / change

## Redrawn Voice pages

### Voice

`settings-voice` · On or off, the language, and where the sound goes.

![](../../design/screens/settings-voice.jpg)

Approve: yes / no / change

### Voice heard by ChatGPT

`settings-voice-chatgpt` · Only with ChatGPT. On Linux it starts this way.

![](../../design/screens/settings-voice-chatgpt.jpg)

Approve: yes / no / change

### Voice with a live conversation

`settings-voice-google` · Any other AI: one line says who hears you.

![](../../design/screens/settings-voice-google.jpg)

Approve: yes / no / change
