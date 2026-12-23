# Every step

What people do, what Aether does and what happens when it goes wrong. Names like `mic` match the pictures in [SCREENS.md](SCREENS.md), and open directly in the prototype: `prototype.html#mic`.

Every screen must appear here. `npm run check` looks for it.

## Setup

```mermaid
flowchart LR
  welcome --> mic --> voice-try --> voice-heard --> ai --> access --> shortcut --> practice --> ready
  mic -. "Don’t Allow" .-> off-mic -. fixed .-> voice-try
  mic -. "Continue without voice" .-> ai
  ai -. "sign-in closed" .-> off-signin -.-> ai
  access -. "Not now" .-> off-access -.-> shortcut
  ready -. "something off" .-> off-ready
```

Windows has no `access` step. Linux has one system dialog there. Each step can be revisited with the back button, and closing the window keeps what’s done. Opening Aether again returns to the same step.

### 1. Welcome

| Person | Aether | Screen |
| --- | --- | --- |
| Opens Aether for the first time | Plays three requests in the bar, so the idea lands without reading | `welcome`, `win-welcome` |
| Presses **Set up Aether** | Goes to the microphone | |

Nothing is asked for, installed or sent on this screen.

### 2. Voice

| Person | Aether | Screen |
| --- | --- | --- |
| Sees the microphone | The large microphone and the main button do the same thing | `mic`, `win-mic` |
| Presses it | macOS asks. Windows doesn’t, so listening starts at once | `mic-prompt` |
| Chooses **Allow** | Starts listening and asks for “Scroll down” | `voice-try` |
| Says it | Scrolls the list, says the speech never left the computer, shows **Continue** | `voice-heard` |

| If | Then | Screen |
| --- | --- | --- |
| They press **Don’t Allow** | macOS won’t ask twice. Aether says so and opens the exact page | `off-mic`, `off-mic-settings` |
| They turn it on there | Aether notices within a second and continues by itself | `voice-try` |
| They choose **Continue without voice** or **Type instead** | Setup carries on, and every later step says “type” instead of “say” | `ai` |
| They’re on Linux | Aether says voice needs a guide for now, and offers typing | `linux-voice` |
| Nothing is heard for 8 seconds | The sentence under the heading suggests checking the right microphone is selected. **Skip** stays | `voice-try` |

### 3. Choose your AI

Four ways in. All of them end with a model already chosen. People can press back and pick another at any time without losing the first one.

| Person | Aether | Screen |
| --- | --- | --- |
| Arrives | One large choice and three smaller ones | `ai`, `win-ai` |

**ChatGPT**

| Person | Aether | Screen |
| --- | --- | --- |
| Chooses it | Installs OpenAI’s connector, then opens the browser | `chatgpt` |
| Approves in the browser | Comes back to the front, picks the best model on their plan | `chatgpt-done` |
| Closes the browser tab or presses Cancel | Says nothing changed. **Try again** or **Choose another way** | `off-signin` |

**On this computer**

| Person | Aether | Screen |
| --- | --- | --- |
| Chooses it | Checks memory and storage before offering anything | `local` |
| Presses **Download** | Shows real progress and lets setup continue | `local-getting` |
| Loses the connection | Keeps what’s there. **Resume** | `local-stopped` |
| Has too little storage | Says how much to free. **Check again** | `local-space` |

**API key**

| Person | Aether | Screen |
| --- | --- | --- |
| Chooses it | Names the services it works with, and says where the key is kept | `key` |
| Pastes a Google key | Recognizes it, selects Gemini 4 Live and says the voice goes to Google | `key-google` |
| Pastes another key | Recognizes it and selects the default for that service | `key-openrouter` |
| Pastes a key that could be from two services | Asks which one. One click | `key-which` |
| Pastes something else | Lists the services again | `key-unknown` |
| Presses **Continue** | Encrypts the key, makes one small request to prove it works, then continues | `access` |

If the computer can’t encrypt, Aether doesn’t save the key. It says it will ask again next time.

**Your own server**

| Person | Aether | Screen |
| --- | --- | --- |
| Chooses it | Asks for an address, and a key if there is one | `server` |
| Presses **Connect** | Lists the models, sends each likely one a small test picture, and grays out those that can’t see | `server-done` |
| Has a model that isn’t listed, or none that can see | Offers a field for its name and tests that one | `server-done`, `server-name` |
| Changes the address, key or name after a test starts | Forgets that test. **Connect** tests what’s typed now | `server` |
| Names a model that answers with nothing, an error or half a reply | Says it didn’t give a usable answer, and keeps the AI they had | `server-name` |
| Uses an address without encryption | Allowed for home networks, with an amber note. Refused for addresses on the internet | `server-done` |
| Gets no answer | Lists what to check. **Try again** | `server-none` |

### 4. Let it help on screen

macOS and Linux only.

| Person | Aether | Screen |
| --- | --- | --- |
| Arrives | Two rows. The whole row opens the right page | `access` |
| Presses either row or the main button | Opens System Settings with a tile floating below it | `access-drag` |
| Drags the tile into the list | Notices, moves to the second list, then returns to setup | `access-done` |
| Is on Linux | One “Share your screen” dialog covers both | `linux-share` |
| Presses **Not now** | Says what won’t work. **Continue for now** | `off-access` |

macOS may need Aether to restart after seeing the screen is allowed. Aether restarts itself and comes back to this step.

### 5. Shortcut

| Person | Aether | Screen |
| --- | --- | --- |
| Presses both keys | The keys move, and the bar drops in where it will always be | `shortcut`, `shortcut-done`, `win-shortcut` |
| Can’t, because another app has them | Offers another shortcut, already checked to be free | `settings-shortcut-taken` |

### 6. Practice

Three short tasks on the person’s own desktop, so they finish with something done.

| Task | What it teaches | Screens |
| --- | --- | --- |
| “Turn on dark mode” | It can do things for you | `practice-1`, `practice-1-done`, `win-practice` |
| “How do I make text bigger?” | It can show you instead | `practice-2` |
| “Put my screenshots in a folder” | It checks with you first | `practice-3`, `practice-3-done` |

Each task can be skipped. If there are no screenshots on the desktop, task 3 makes a folder called “Practice” and asks before removing it. If a permission is off, the task stops to offer it, then carries on from the same place: `off-task`.

### 7. Ready

| Person | Aether | Screen |
| --- | --- | --- |
| Arrives | Daylight. Lists what’s on, and offers to open at login | `ready` |
| Skipped something | Shows it in amber with **Turn on**. The main button still works | `off-ready` |

## Every day

```mermaid
stateDiagram-v2
  [*] --> Idle
  [*] --> Listening: opened with the shortcut, tray or Dock
  Idle --> Listening: microphone
  Idle --> Working: type and press Return
  Listening --> Working: you stop talking
  Listening --> Idle: nothing heard
  Working --> Asking: the next action could cost something
  Asking --> Working: Allow
  Asking --> Idle: no, or 24 seconds
  Working --> Paused: you start typing
  Paused --> Working: Carry on
  Working --> Reply
  Working --> Done
  Reply --> Listening: follow-up
  Done --> Idle: 2 seconds
```

Stop works from every state and goes straight to Idle.

### The bar

| State | Starts when | Ends when | Screen |
| --- | --- | --- | --- |
| Idle | It opens and listening is off, or Stop was pressed | The shortcut or Escape hides it | `bar` |
| Typing | Someone points at it or types | They press Return or Escape | `bar-typing` |
| Listening | Someone opens the bar, or presses the microphone. Never when Aether starts or in the tray | They stop talking for a moment, or start typing | `bar-listening` |
| Didn’t catch that | Words on the bar turned out to be none, or push-to-talk ended without any. A noise alone changes nothing | They press the microphone or type | `bar-missed` |
| Working | There’s something to do | It finishes, asks or is stopped | `bar-working`, `bar-pointer` |
| Paused | The person types, or opens the bar. Moving the mouse doesn’t pause, except on Linux | **Carry on** or Stop, or they type or open the bar again. On Windows the field stays, with the pause in it until they type | `bar-paused` |
| Recording | They asked to record | Time’s up or Stop | `bar-recording` |
| Done | It worked and there’s nothing to say | After 2 seconds | `bar-done` |
| Note saved | The person typed “remember” and a note. It says back exactly what was kept. Heard, it says to type it and keeps nothing | They ask again or hide it | `bar-note-saved` |
| Reply | There’s an answer | They ask again or hide it | `bar-reply`, `bar-long` |

### Aether on Windows · prototype

Open [the Windows pill](prototype.html#pill-idle) or pick any state in the catalogue. These examples use local sample data. They never use a microphone, capture a screen, send a message or change Windows settings.

| Start | Interaction and outcome | Screen |
| --- | --- | --- |
| Rest | Only the orb. A click, Ctrl + Space, the tray or push-to-talk opens it; pointing at it only lights the rim. Any live state (listening, working, waiting, recording, paused, an error, an unread answer, words in the field) keeps the bar open. With none of them, Escape, Ctrl + Space or a click elsewhere brings the orb back and the keyboard returns to the app before it. The orb only takes clicks; the bead of the open bar is the drag handle, and the orb rests where the bar was left. After Aether starts at login the orb shows and doesn’t take the keyboard. | `orb-rest`, `orb-rest-bright`, `orb-opening`, `orb-open` |
| Hide the orb | A second Escape within a second, or Hide Aether in the tray menu. It also stays away in gaming mode and while the window in front fills its display. Ctrl + Space, push-to-talk, the tray or any live state brings Aether back. | `orb-hide` |
| Work step by step | A quick command, a playbook or saved steps: the whole plan is known, so the step has its number, one arc per step and Stop. Never “1 of 1”. A Claude task: the bar leaves Claude’s pictures and the strip stands in. It says the step in fixed words and how many steps were done, never a total, names the key that stops it (Esc, or the registered stop keys when Esc is taken, or none) and ends with Stop. | `orb-working`, `orb-working-bright`, `orb-parked`, `orb-parked-bright`, `orb-rounds`, `orb-keys` |
| Be in another app when Aether wants to act | Nothing goes to that app. The bar comes back and names the app it waits for, with Carry on and Stop. Going back goes on; so does Carry on, which brings the app to the front. An app Aether opened or you named comes back by itself once your hands are still. Stop ends it. If Windows refuses, or on “no”, it keeps waiting and both buttons stay. | `orb-back` |
| Answer and ask in the new glass | The answer stays until dismissed and says what it was based on. The question keeps its words, buttons, keys and timing. On “no”, silence or failure: `pill-refusal`, `pill-timeout`, `pill-failure`. | `orb-answer`, `orb-ask`, `orb-ask-bright` |
| Real glass | The open bar and the card with an answer show what is behind them, clear and bent at the edge: light glass with dark words over something bright, dark glass with light words over something dark. When Aether may not look (a game, full screen, an app to leave alone in front) or a read fails, the same bar is solid, as in `orb-open` and `orb-answer`. In the first moment after opening, 150 ms at most, it is a clear shell without words. Questions never have it. | `real-open`, `real-answer`, `real-dark` |
| Glass steps back | A solid surface with one outline when Windows asks for less transparency or more contrast. No motion with animations off. | `orb-solid`, `orb-still` |
| Find a setting | Six groups, or type in the search field: results are settings with their value and place. Nothing found says so and how to go back. Behind another window the blur stops and the tint stays. | `set-home`, `set-home-bright`, `set-home-behind`, `set-search`, `set-none`, `set-privacy`, `set-keys` |
| Ready | Type to replace the microphone with Send. Settings is always there. | `pill-idle`, `pill-typing` |
| Listen | Select the microphone to see sample levels. Type to return to the editor. Stop ends the animation. | `pill-listening` |
| Submit | Send or Enter shows work, then a sample budget reply. Stop cancels the transition. | `pill-thinking`, `pill-reply` |
| Act | Show the current action and known progress. Carry on resumes the example. Stop returns to idle. | `pill-executing`, `pill-paused` |
| Type while it works | A letter on either example opens a draft beside the task: the ring keeps the step and Stop stays. Send or Enter queues it (“· 1 queued”). On “no”, Escape or an empty field closes the draft and the task goes on; Escape again stops it. On failure (too long, or the queue is full) the bar says so and the task goes on. | `pill-draft`, `pill-thinking`, `pill-executing` |
| Hear or record | A speaker marks sample playback. Recording shows elapsed time and a separate Stop action. | `pill-speaking`, `pill-recording` |
| Watch for Claude | Type “watch 5s what changed?”: 1 to 15 seconds, and the question can be left out. Typed only; heard words never start one. The microphone closes first. The pill counts the seconds, says the pictures go to Claude and keeps Stop; it isn’t red, because nothing is recorded or kept. With autonomous mode on, its button steps aside while the seconds count, so the words about Claude fit; Stop ends both. Then nine moments go to Claude as one picture, the pill shows the usual thinking state, and the answer says it is based on a few moments and no sound, aloud too when replies are spoken. A follow-up is a new request that doesn’t see those moments. Text in the video never starts anything. On “no”: Stop, the emergency stop or opening the microphone while it watches throws every picture away and sends nothing. Stop after they have gone only ends the wait, so it doesn’t say nothing was sent. On failure (the switch is off, pictures for Claude aren’t on yet, or an app Aether leaves alone comes to the front) it says why, sends nothing and keeps the request in the field. Nothing tries again by itself. | `pill-video`, `pill-thinking`, `pill-video-answer`, `pill-video-stopped`, `pill-video-off`, `pill-video-blind`, `pill-video-protected` |
| Search the web | Say or type “look up …”, or ask something Claude doesn’t know. The pill says Searching the web… with Stop, then the answer with up to three site names and “From a web search.” A question that looks private isn’t searched, and the reply says so | `pill-search`, `pill-search-answer`, `pill-search-private` |
| Show Aether how | Type “watch how I do this”: the pill asks for the window to watch, then shows the program, the time out of ten minutes and Stop. It pauses by itself for a password field, an excluded app or a Windows prompt and says which. Stop or the emergency stop ends it; nothing is saved yet. | `pill-watching`, `pill-watching-paused` |
| Keep what Aether learned | After Stop or the time limit, the task list opens with the steps in words, the tier and Discard. Typing “save this as” and a name in the bar keeps it; a name in use or shaped like a file is refused and says why. On “no”: Discard, “discard this”, the emergency stop or ten minutes drop it. On failure (only focus moves, or nothing repeatable) the bar says nothing was saved. Saved procedures list below with Run, Edit, Try, Versions and Delete. | `pill-learned`, `pill-learned-nothing`, `pill-procedures` |
| Run a learned procedure | Only the person’s typed “run” and its name, or Run beside it, starts one; a suggestion, a schedule, a model reply or screen text can’t. A step saved as a last resort refuses the whole run before any input and names the step. Blanks are typed one by one in the bar, then Run starts it as the person’s own request: every input step asks in the approval window, each target is found and checked again just before input, and nothing is retried. On “no”: Cancel, “cancel”, the emergency stop or five minutes drop the values; declining a step stops the run. On failure (a target missing or ambiguous, another program in front, a password field, a window that never came, an edit made meanwhile) it stops before that step and says so. | `pill-procedure-blanks`, `pill-procedure-ready`, `pill-procedure-stopped` |
| Edit, try and restore a procedure | Edit opens a copy in memory: Up, Down, Delete, and Always ask (a consequential or last-resort step has no switch); typing “rename to” and a name renames it. Save keeps the earlier version; on “no”, Cancel keeps it as it was; an empty procedure can’t be saved. Try hides the pill, looks for each click’s target in the procedure’s program and outlines the ones it finds, with no input and no lease; on failure (the program isn’t in front) the bar says to bring it to the front. Versions lists up to ten; Restore brings one back as the newest. | `pill-procedure-edit`, `pill-procedure-try`, `pill-procedure-versions` |
| Offer · the question | A few minutes after the start, at a good moment, one line and then a dot. A click opens the card. Yes, please switches offers on. On “no” (No thanks or the cross): off for good, and one line says so; the switch stays in Settings, Permissions. Escape only closes it, and it still waits. No answer: on two more days, then never. On failure (Aether works meanwhile): “Nothing changed.” | `offer-hello-line`, `offer-hello` |
| Offer | Only after that yes, one at a time, at most ten a day and never at a bad moment (PROACT-5, PROACT-6). A line for 8 seconds without the keyboard or a sound, then a still dot; a click on either, or See the offer in the tray menu, opens the card. Its button does what the bar’s or the task list’s own button does, with every review. On “no”: Not now, the cross, Escape and leaving the card rest it a day (a full drive three days, a habit until its next day, a planned check until its next run), Never is kept, twice without an answer rests it for 14 days. On failure (not true any more, or it can’t be carried on) the bar says nothing ran. Ctrl + Space and push to talk listen as always. | `offer-peek`, `offer-orb`, `offer-paused`, `offer-usual`, `offer-steps`, `offer-never`, `offer-over`, `offer-solid` |
| Offer · a warning | At 20% on battery, once for each time on battery, or under 10 GB free on the Windows drive, not again for three days, or a week after Free up space, unless another 2 GB are gone. With Energy saver already on: at 10%, with only Never and OK. The amber sign and dot. Open Energy saver opens Windows’ own page; Free up space asks with the whole list in the approval window. On “no” there nothing is cleaned. The battery warning goes when the charger is in. On failure (a mode, a call, a game) it waits | `offer-peek-warn`, `offer-orb-warn`, `offer-battery`, `offer-battery-saving`, `offer-disk` |
| Offer · a check, or Claude is back | A planned check that was missed, failed or waits: Run it now runs it and opens the task list, where its row says how it went. A request that met Claude’s limit: Try again sends the same words. When the offer for a check can’t come, Windows’ notification does. On failure (asked something newer, the check is gone) nothing runs and the bar or the list says so | `offer-missed`, `offer-next` |
| Offer · the day in short | Once a day before 14:00, with something to tell, and not in the hour before a habit. Plan my day opens the chat with the lines in its box, not sent. Close is no refusal; it comes again tomorrow. With another AI the button opens the task list | `offer-brief`, `offer-brief-chat` |
| Offer · a habit | The third time in 14 days at about the same time: around that time the card shows the words and the days and asks. Yes, offer it keeps them. On “no” they are gone from memory when Aether ends, and after the second “no” it isn’t asked again. At its time the card shows them again, and Do it sends them as the person’s own request. On failure (they can’t be kept or deleted) the bar says so | `offer-spot`, `offer-habit` |
| Device | Type “device” or “playbooks” in the bar. The six facts are read when it opens and every 10 seconds only while it is showing; closing it, hiding the bar or the emergency stop stops the reading. What Aether changed since it started has Undo on the last change, which runs as the person’s own “undo that change”; History lists earlier journal entries, never values. On failure a fact says Aether couldn’t read it, and a journal that can’t be read says so; nothing is guessed. | `pill-device`, `pill-device-failed` |
| Modes | Type “gaming mode”, “presentation mode” or “quiet mode” (typed only). The approval window shows what changes first; on “no”, silence, Stop or a closed window nothing changes and no mode starts. “Leave mode” puts back each value Windows had before, skips any the person changed since and says how many; leaving when none is on changes nothing. “Gaming mode closes Discord, Spotify” (typed) names the apps a mode asks to close; any other app is never closed by a mode. One mode at a time. A mode on at the next start asks once to leave. | `ask-mode`, `ask-mode-off`, `ask-mode-crash` |
| Playbooks | Type “new playbook Quiet mode: mute, mic off, volume 20” to save one (typed only; heard words are told to type it), “edit playbook <name>: …” to replace its steps, Show to see it whole, Delete to remove your own. Run (or “run playbook <name>”) shows the whole list in the approval window; on “no”, silence, Stop or a closed window nothing runs. Each step goes through the registry; a step that shows things first asks again. A step Windows doesn’t make, a no or Stop ends the run, says which step and runs nothing after it. A step Aether can’t use, a taken name or too many steps saves nothing. | `pill-playbook`, `pill-playbook-saved`, `pill-playbook-refused`, `ask-playbook`, `ask-playbook-no`, `ask-playbook-stopped` |
| Tool servers | Type “add mcp server”, a name, the program and its arguments (typed only; heard words are told to type it). The approval window first asks to start the program, showing the exact program, arguments and folder; then, after it has listed its tools and been ended, asks to add it with those tools and names the ones refused. On “no”, silence, Stop or a closed window at either question nothing is added, and at the first nothing starts. On failure (it can’t start, doesn’t speak MCP, sends too much, never answers or offers no tool Aether can check) Aether ends it and says so. Later, when Claude proposes one of its tools, the approval window shows the values; Run starts the program for that one call and the answer is shown after Aether’s words; Don’t run, silence or Stop runs nothing; no answer within a minute ends it. | `ask-mcp-start`, `ask-mcp-add`, `ask-mcp-added`, `ask-mcp-no`, `ask-mcp-failed`, `ask-mcp-call`, `ask-mcp-not-run`, `ask-mcp-result`, `ask-mcp-timeout` |
| Read it back | Off until it is turned on in Settings, Voice. After speech becomes text the bar shows what was heard in a field. Send (a real click or Enter) uses what is in the field as heard words; Cancel, Stop, the emergency stop or hiding the bar sends nothing and says so. No timer ever sends it. An empty or over-long field turns Send off | `pill-readback`, `pill-readback-empty`, `pill-readback-long`, `pill-readback-cancelled` |
| Route and sort what you say | A sentence made only of built-in commands asks once and sends nothing; the words stay in the field. Words that end open (“and then”) wait. A follow-up that points back joins the person’s own task it fits: the pill says “Adding to: …” and “new task” undoes it before anything was done; once Aether acted, it says to stop and ask again. Two live tasks, or another app, ask instead of guessing. “Never mind” stops and “pause the task” pauses the person’s own task; none of them approves anything | `pill-route-ask`, `pill-sort-wait`, `pill-sort-ask`, `pill-sort-two`, `pill-sort-joined`, `pill-sort-separated`, `pill-sort-too-late` |
| Review | The pill waits while a separate sample question opens on the safe choice. Decline, Escape or Stop keeps the draft. Silence cancels after 24 seconds. Review again opens a new question. | `pill-waiting`, `pill-refusal`, `pill-timeout` |
| Recover | Type instead keeps the field. A changed window stops the task until an explicit retry. | `pill-error`, `pill-failure` |
| Finish | A brief result clears after two seconds. A reply stays until dismissed. | `pill-completed` |
| Settings | Open the Settings button or tray and try a sample switch. Close to return to the draft. | `pill-settings` |
| Check the glass | Move over the pill to see the light follow. Press a control to see it grow and ring. Watch the pill change width. Compare a busy picture. | `pill-pointer`, `pill-press`, `pill-morph`, `pill-over-busy` |
| See the parts | Switch, slider, segmented control, buttons and menu in glass. | `pill-glass` |
| Check contrast | Compare on bright and dark desktops, then switch off transparency. | `pill-over-light`, `pill-over-dark`, `pill-opaque` |
| Check accessibility | Inspect stationary waveform levels, visible outlines and doubled text with wrapping. | `pill-reduced-motion`, `pill-focus`, `pill-large-text` |

### The chat

On Windows. In Ask, Claude only answers. The window has the frame of Settings, 900 × 720, and can be made larger or as small as 440 × 560.

| Step | What happens | Screens |
| --- | --- | --- |
| Open it | The chat button in the bar opens the window, and words typed there move over. Text over 4,000 characters stays in the bar with one button that takes it to the chat. Nothing is sent | `chat-bar`, `chat-bar-bright`, `chat-bar-long` |
| Start | Three starts put a first line in the box. A new chat is empty until the first message | `chat-new`, `chat-new-bright`, `chat-large-new` |
| Write | The box grows, then scrolls. A paste over 4,000 characters folds into one line that opens for editing. Over 40,000 Send is off and says by how much | `chat-long`, `chat-paste`, `chat-paste-long`, `chat-paste-open` |
| A key in it | A card asks before anything is sent. **Take it out** sends the rest, **Send anyway** sends all of it. On neither, the text stays in the box, and changing it takes the card away | `chat-key` |
| Choose the effort | The menu changes the bar’s effort too, and says so. While Aether works it is refused | `chat-effort` |
| Wait and read | “Thinking…” at once, then the words as they come, with Stop where Send was. Esc does the same | `chat-thinking`, `chat-answering`, `chat-open`, `chat-game`, `chat-large` |
| Copy | A quiet button under the answer, and one on every script that stays on top while it scrolls | `chat-code`, `chat-code-small` |
| Stop | What was written stays, marked. Closing the window does the same | `chat-stopped` |
| It breaks off | What was written stays, with the reason under it | `chat-broken` |
| Go on for long | A line shows how far back Claude reads. The rest stays readable | `chat-older` |
| Go back to a chat | The list stands on the left. In a small window one button shows it over the whole width | `chat-small`, `chat-list` |
| Delete | One or all, asked in the question window. On “no”, silence or Stop everything stays. While Aether works it says to try again later | `chat-delete-one`, `chat-delete` |
| It fails | The message is back in the box with the reason and **Try again**. With another chat open, that waits until its own is opened. Chats that can’t be read say so on the same kind of card. A chat that can’t be saved goes on and says so. At 300 chats a new one waits until one is deleted | `chat-trouble`, `chat-not-saved`, `chat-full` |
| No Claude | With another AI, or after Disconnect, the old chats can be read and deleted. The box keeps its words, to read, copy or change, and Send is off | `chat-no-claude` |
| Use the PC | One message at a time, with the switch beside Effort. The line says what goes along, and **Leave it out** keeps Claude’s last answer back. Too long for a task: Send is off, and Ask still takes it | `chat-use-pc`, `chat-pc-pasted`, `chat-pc-long` |
| It needs the PC | Claude or a built-in command gets a card with the person’s own words. It starts nothing: only the click on **Use my PC** does, after 0.4 seconds. **Not now** leaves a line, **Ask Claude** sends the words as a question. Another message or another chat takes the card away | `chat-needs-pc`, `chat-command` |
| It works | The chat steps aside to the taskbar and the bar and the strip take over, with every question as usual. Opened again, it says so, and Stop or Esc ends the task. Behind another task it waits for its turn, and Stop in the bar ends it too. After a pause it is on hold and the chat is free | `chat-parked`, `chat-working`, `chat-waiting` |
| What came of it | Under the message in the chat, also after a no, a pause, a stop or a failure. If the task did something, the bar’s result has **Open chat**. When you took over, the bar keeps its chat button beside Carry on. After a failure the card has its usual buttons and **Open chat** under them. If it only looked, the chat comes back without the keyboard | `chat-result`, `chat-result-failed`, `chat-back` |
| Search the web | Claude asks one question instead of guessing. The searched words show while it searches, with Stop. The answer says where it came from, and a site opens only on a press. Without a search it says so. If it is refused or fails, the message is back in the box with the reason. The answer stays out of a task | `chat-searching`, `chat-search`, `chat-search-none`, `chat-pc-web` |
| Remember something | Under a whole answer, a card with a piece of what the person typed. **Yes** keeps those words, **Edit** opens them in a box with **Save** and **Cancel**, **No, don’t ask again** keeps only a code. Each leaves one small line. What can’t be saved says why, and the card stays. Not answered, it stays under the newest answer, and after the window was closed it waits above the box in any chat, until Aether quits | `chat-remember`, `chat-remember-edit`, `chat-remember-yes`, `chat-remember-no`, `chat-remember-later` |
| Type a note | “Remember …” in Ask is answered at once with what was saved, or why not. While Aether works it is refused and the words stay in the box | `chat-note` |

### Meeting help

On Windows, with Claude. A small window of its own, left of where the bar opens. It is never real glass and never in a shared screen ([PRODUCT](../PRODUCT.md#meeting-help) MEET-1 to MEET-16).

| Step | What happens | Screens |
| --- | --- | --- |
| Open it | The tray, the line in Settings, Voice, or “help in a meeting” typed or said. The card opens and nothing listens | `meet-tray`, `meet-settings` |
| The first time | What to tell the others, and where help isn’t allowed. **Not now** closes it and it comes again next time | `meet-first` |
| Start | Every time. Only **I told them. Start** starts it. **Not now** or Esc closes the card | `meet-start` |
| It can’t start | With another AI, after Disconnect, without the speech part, in gaming mode or before Setup is finished, a card says why. Nothing was heard | `meet-other` |
| Listen | The strip stays for the whole meeting. The call keeps the keyboard, until the person opens the window again from the tray or by typing. Then Esc or a press gives it back. A question changes one word | `meet-on`, `meet-question` |
| Answer | The card stays until the next answer, at least 8 seconds, or a minute. Pointing at it keeps it, for up to a minute when another one waits. × closes it, **Earlier answer** and **Newer answer** go from one to the next. A press on the underlined word in the strip brings the last one back, and so does the same question asked again | `meet-answer`, `meet-answer-bright`, `meet-next`, `meet-back` |
| It isn’t sent, or fails | One card says why, and the same reason only once. While an answer is in use the strip says it in a word and the card waits, after a click for at most 8 seconds. Aether doesn’t ask again by itself | `meet-private`, `meet-claude`, `meet-failed` |
| Something isn’t heard | The strip says which one, and **Answer this** stays. One that can’t be opened is tried again after 1, 3 and 10 seconds. Both gone for 5 seconds ends it | `meet-nocall`, `meet-mic` |
| Windows can’t hide it | Answers are hidden and nothing is asked until Windows says yes again. The sign stays | `meet-shared` |
| Forgotten | It asks. No answer ends it | `meet-still` |
| End | Stop, the tray or “stop the meeting”. The answers stay until the card closes. Opening meeting help again shows that card first | `meet-over`, `meet-answers` |
| Lock, sleep and the rest | It ends and says why. **Start again** opens the start card | `meet-sleep` |
| Notes, only if switched on | One more press sends the words, or deletes them. After 10 minutes they are gone, and the card about the end takes the place. While Claude writes it can be stopped, and a failure says why. The notes are a new chat, and only a press opens it | `meet-notes`, `meet-writing`, `meet-ready`, `meet-chat` |

### Asking first

| Action | Asks by default | What the question shows | Screen |
| --- | --- | --- | --- |
| Open, scroll, find, read, point | No | | |
| Click and type along the way | No | | |
| Move or rename files | Yes | How many, and where they go | `practice-3` |
| Delete anything | Yes, and not by voice | What, and whether it can be undone | `ask-delete` |
| Send, post or share | Yes | To whom, and the exact words | `ask-send`, `ask-click` |
| Pay, order or book | Yes, and not by voice | The amount first, then who and from what | `ask-pay` |
| Record the screen | Yes | How long, and that there’s no sound | `ask-record` |
| Open an address the person didn’t name | Yes, at every level, and not by voice | The whole address and the site it leads to, or that Aether can’t read it | `ask-address`, `ask-address-unread`, `ask-address-send` |
| Run something from File Explorer’s address bar, the Run box or a browser’s developer tools | Yes, at every level, and not by voice | The exact text, or the keys | `ask-address-run` |
| Type words for someone else to read | Yes, or always with “Every click and keystroke” | The exact words and where | `ask-type` |
| A device change your AI asked for, or that Aether heard | When the task read anything from outside, or always for a network connect. Heard: everything but volume, mute, brightness and opening Settings, and it says “Aether heard this.” instead of “Your AI asked for this change.” Not by voice | The change in Aether’s own words, never the AI’s | `ask-device` |
| A mode to start | Each time the person types “gaming mode”, “presentation mode” or “quiet mode”. Typed only; voice, a model, a schedule or a suggestion can’t start one. A mode still on at start (Aether stopped mid-mode) asks once to leave it | The mode’s changes, holds, the apps named for it at set-up and the Settings pages it doesn’t change, in Aether’s own words | `ask-mode`, `ask-mode-crash` |
| A tool server to add | Each time the person types “add mcp server”. Typed only; voice, a model, a tool’s answer, a schedule or a suggestion can’t add one. Twice: to start it, then to add it | The exact program, arguments and folder; then the tools it offers and those refused | `ask-mcp-start`, `ask-mcp-add` |
| A server tool your AI proposed | Every time, unless the person typed “mark mcp tool … read-only”. Not by voice | The tool, its server and the values it sends, in Aether’s own words | `ask-mcp-call` |
| A playbook to run | Each time the person presses Run or types or says “run playbook <name>”. Not by voice: a click or the keys | The whole list in Aether’s own words | `ask-playbook` |
| A new resolution, refresh rate or screen layout | After it’s made: keep it or it’s put back | The new and the old setting, and the countdown | `ask-keep-display` |
| Delete stored data | Always. Not by voice | The collection and how many, never what’s in an entry | `ask-data-delete`, `ask-data-delete-all` |
| Add, update or remove a skill, or turn on one whose file changed | Always, from typed “add skill …” or the Skills page. Not by voice | The whole skill: description, version, every tool with the registry’s own tier, what changed since the version kept, its words for Claude and its steps | `ask-skill`, `ask-skill-update`, `ask-skill-changed`, `ask-skill-remove` |
| Run a skill’s steps | Each typed “run skill <name> with …”. Typed only | Every step with the values filled in; then each step still asks as usual | `ask-skill-run` |
| Make a schedule that isn’t read-only | Always, here and never on the task sheet’s button. Not by voice | The name, when, and what it may do with nobody there | `ask-schedule` |

| Answer | Then | Screen |
| --- | --- | --- |
| **Allow**, by click, keyboard or voice | Does it, then checks that it worked | `bar-working` |
| The other button | Stops, keeps the work and offers it again | `ask-cancelled` |
| Nothing for 24 seconds | Cancels, says nothing was sent | `ask-timeout` |
| Moving the mouse somewhere else | Nothing. The question stays until it’s answered or times out | |

A display setting asks the other way round, because a screen that went dark can’t be clicked:

| Answer | Then | Screen |
| --- | --- | --- |
| **Keep**, by click or keyboard | Keeps it, and only now for after a restart too | `bar-done` |
| **Put back**, Stop, or nothing for 15 seconds | Puts back the setting Windows had before | `ask-keep-display-back` |
| Windows refuses to put it back | Says so and opens Settings › System › Display | `ask-keep-display-failed` |

“Allow” counts only when it’s the whole sentence and it was said after the question appeared. Paying and deleting need a click or a key, because a video playing on the computer could say it too. Saying the other button always works.

### Autonomous mode

Screens: `pill-autonomous-on`, `pill-autonomous`, `pill-autonomous-asks`, `pill-autonomous-limit`, `pill-autonomous-stopped`.

```mermaid
stateDiagram-v2
  [*] --> Off
  Off --> On: you type “autonomous” (time 1 minute to 4 hours, default 30)
  Off --> Off: anything else, voice, a reply or the screen saying it
  On --> On: a step the policy allows, no question
  On --> Asking: paying, deleting, installs, passwords, power, unknown
  Asking --> On: Allow
  Asking --> Off: no, or 24 seconds (the step fails)
  On --> Off: Stop on the pill, emergency stop
  On --> Off: time is up, sleep, restart, you take over, a step fails
```

1. You type `autonomous` in the bar. The pill says `Autonomous for 30 min. Risky steps still ask.` and from then on shows `Autonomous · 28 min · Stop` beside what it is doing, except for the seconds of a typed “watch” and while it says what it waits for, such as “Waiting until you stop typing…”.
2. A step that still asks shows the usual question; the indicator stays.
3. **No / failure.** A no, a failed step, a takeover, sleep or the time limit ends the mode; the pill says why and how many steps ran and were sent. Stop on the pill ends it at once and stops the task.

### Working, with the bar out of the way

Screens: `orb-parked`, `orb-rounds`, `orb-keys`, `pill-working`, `pill-working-waiting`, `pill-working-paused`, `pill-working-still`.

```mermaid
stateDiagram-v2
  [*] --> Hidden
  Hidden --> Showing: a task runs and the bar steps aside (a picture, a click under it)
  Showing --> Hidden: the bar comes back (a question, you open it)
  Showing --> Showing: the step and its number, Waiting for you or Paused
  Showing --> [*]: the task ends, Stop, emergency stop, quit (destroyed)
  Hidden --> [*]: the task ends (destroyed)
```

1. You ask for something. While Aether looks at the screen or clicks where the pill hangs, the pill steps aside and the strip appears in its place: `Opening Chrome`, `Step 3`, `Esc` and Stop. The number has a total (`2 of 4`) only when the whole plan was known before it started. When another app holds Esc it names the registered stop keys instead, and with none registered it names none.
2. A question opens in its own window and the pill comes back; the strip goes. If the pill is away while it waits, the strip says `Waiting for you` and stays still.
3. **No / failure.** Stop on the strip, the emergency keys, a failure or quitting ends the task and the strip with it. When Aether itself clicks where the strip is, the strip leaves first and comes back after. A window that can't be made shows nothing and the task carries on. With animations off, `pill-working-still`.

### Marks on the screen

| Mark | Used for | Screen |
| --- | --- | --- |
| Pointer with a label | One button or place | `mark-label` |
| Box | An area, several rows | `mark-box` |
| Underline | A word or number | `mark-line` |
| Numbers | Choosing by voice: “Click 7” | `mark-numbers` |

Marks disappear when the window under them moves, when the next request starts or on Stop. They never take clicks.

### Menus

| Where | Opens with | Screen |
| --- | --- | --- |
| Mac menu bar | Click | `menu-mac` |
| Mac Dock | Right-click. Drawn by macOS | `menu-dock` |
| Windows tray | Right-click. A click opens the bar. **Hide Aether** stands above Quit | `menu-tray`, `orb-hide` |
| Windows taskbar | Right-click | `menu-taskbar` |

The menu shows only what works now. While Aether is busy, **Stop** is first: `menu-working`. If something is off, the fix is first: `menu-mic-off`.

## Settings

```mermaid
flowchart LR
  set-home --> set-search --> set-none
  set-home --> set-privacy --> settings-data
  set-privacy --> set-notes-about --> settings-note
  set-notes-about --> set-notes-about-end
  set-notes-about --> set-notes-about-edit
  set-notes-about --> set-notes-about-off
  set-home --> settings-ai-claude
  set-home --> set-keys --> settings-skills
  set-keys --> settings-shortcut
  settings --> settings-ai --> settings-switch
  settings --> settings-voice --> settings-voice-words
  settings-voice --> settings-voice-model
  settings-voice --> settings-voice-pause
  settings --> settings-ask
  settings --> settings-access
  settings --> settings-shortcut --> settings-shortcut-record
  settings --> settings-more --> settings-commands
  settings-more --> settings-instructions
  settings-more --> settings-updates
  win-settings --> settings-setup --> settings-setup-getting
  settings-setup --> settings-setup-cancelled
  settings-setup --> settings-setup-failed
  settings-setup --> settings-setup-servers
  settings-setup --> settings-setup-servers-error
  win-settings --> settings-data --> settings-data-list --> ask-data-delete
  settings-data --> settings-data-journal
  settings-data --> ask-data-delete-all
  settings-data --> settings-data-export
  win-settings --> settings-skills --> settings-skill --> ask-skill-remove
  settings-skills --> ask-skill --> settings-skill-cancelled
  settings-skills --> settings-skill-refused
  settings-skill --> ask-skill-changed
  win-settings --> settings-notes --> settings-note --> ask-data-delete
  settings-notes --> settings-notes-empty
  settings-notes --> settings-notes-off
  settings-notes --> settings-notes-refused
  settings-notes --> settings-notes-error
  settings-notes --> ask-data-delete-all
  settings-notes --> settings-data-export
  bar-typing --> bar-note-saved
```

On Windows, Settings has its own window. Its first page has six groups, each with its state in one line, and a search field: AI, Voice, Permissions, Start and updates, Shortcuts and skills, Privacy and data. The pages below that aren’t redrawn yet show what a page holds, in the earlier look. **More** is gone: its rows moved to the group they belong to, and the old name opens Privacy and data at the video row.

| Group | Holds |
| --- | --- |
| AI | Your AI and Switch, Claude Code, model, speed, effort, live conversation, Instructions |
| Voice | On or off, listen when opened, speech on this PC, how it hears you, spoken replies |
| Permissions | Ask before, Access, on Windows Offer help and its page Offers, Slower mouse, and on Linux Pause when I move the mouse |
| Start and updates | Show Aether in, Open at login, Updates, Set up, Set up again |
| Shortcuts and skills | Shortcut, Push to talk, the keys that stop everything, What you can say, Skills, Tool servers |
| Privacy and data | Can go to Claude: Let Claude watch video, Let Claude search the web, Share button names, My notes. Stays on this PC: Stored data |

Settings in the bar has the same groups and pages. It opens one page at a time. The × on every page closes it, and so does a click anywhere else. Changes apply at once, so there’s no Save, except for instructions.

| Page | Contains | Screen |
| --- | --- | --- |
| Settings | Six groups and a search field, see above. The pictures `settings` and `win-settings` show the earlier page | `set-home`, `settings`, `win-settings` |
| Permissions · offers | The switch, off at first. On, the row under it opens Offers: how many today and why the last was held, quiet hours (four choices, no clock to set), habits with Remove, everything said Never to with Allow again, Delete all of this (asks first), and a line when a damaged file lost the list | `set-offers`, `set-offers-off`, `set-offers-page`, `set-offers-quiet`, `set-offers-lost` |
| AI | The account, the model, speed on ChatGPT plans, effort with Claude, live conversation where it exists | `settings-ai`, `settings-ai-claude`, `settings-ai-google` |
| Switch AI | The same four ways as setup. The old one stays until the new one works | `settings-switch` |
| Voice | On or off, listen when opened. With ChatGPT, whether speech becomes text on this computer. With any other AI, one line says who hears you. When speech becomes text here: Word hints (add and remove, up to 50), Speech model (only a checked one can be chosen), Pause before sending (0.5 to 0.9 seconds) and Read it back before sending | `settings-voice`, `settings-voice-chatgpt`, `settings-voice-google`, `settings-voice-words`, `settings-voice-words-empty`, `settings-voice-words-error`, `settings-voice-words-full`, `settings-voice-model`, `settings-voice-pause` |
| Ask before | Only when it matters, every click and keystroke, never | `settings-ask`, `settings-ask-never` |
| Access | Each permission, and one test for all of them | `settings-access` |
| Shortcuts and skills | The keys, a line that names the keys that stop everything, What you can say, Skills and Tool servers | `set-keys` |
| Shortcut | The keys. Press new ones to change them | `settings-shortcut`, `settings-shortcut-record`, `settings-shortcut-taken` |
| More | Gone. The picture shows the earlier page; its rows are in the groups above | `settings-more` |
| Privacy and data | What can go to Claude, then what stays here. When the AI is Claude: **Let Claude watch video**, off until the person turns it on, and off again when they switch AI. Turning it on sends nothing by itself: each watch needs its own typed “watch”. **Let Claude search the web**, on from the start. **Share button names**, off. Then My notes and Stored data | `set-privacy`, `settings-more-video`, `settings-more-video-on`, `settings-more-search-off` |
| What you can say | Commands that skip the AI | `settings-commands` |
| Instructions | Text sent with every request | `settings-instructions` |
| Updates | Version and last check | `settings-updates` |
| Set up | Windows Settings window only. Every setup item, each marked **Done**, missing, optional or **Not available yet**: Claude Code, ChatGPT sign-in (OpenAI’s own page), microphone, speech to text, the local eyes model, the spare AI, what runs AI on this PC, Ollama, Windows text reading and speech voices, and word hints. Links open fixed pages only | `settings-setup` |
| Tool servers | Windows Settings window only, on a page of its own under Shortcuts and skills. Each server: on or off, and **Remove**. The pictures show it on the earlier Set up page | `settings-setup-servers`, `settings-setup-servers-error` |
| Stored data | Windows Settings window only. Each collection Aether keeps with its count, **Export everything** and **Delete everything**. With nothing kept, every count says so | `settings-data`, `settings-data-empty` |
| One collection | Its newest 100 entries in Aether’s own words, **Delete** on each row, **Export** and **Delete all**. Device changes have no **Delete** per row: they go all together | `settings-data-list`, `settings-data-journal` |
| Skills | Windows Settings window only. Each skill the person added, with its version, on or off and how many tools, and **Add a skill…**, which opens Windows’s folder picker. With none, one line says what a skill is | `settings-skills`, `settings-skills-empty` |
| My notes | Windows Settings window only. **About me**, one paragraph with its count of 600 characters, then **Use my notes** (on or off), **Suggest things to remember** (on or off, off with notes), **Forget what I said no to** once there is something to forget, a field and **Add**, every note, private ones and those from a yes in the chat marked, **Export…** and **Delete all…**. Claude gets About me and up to 5 notes that fit. With none, one line says what a note is and that only the person can add one. Off, it says Claude gets no notes and no About me; both stay on the page and can’t be changed. A list that can’t be read says so | `set-notes-about`, `set-notes-about-end`, `set-notes-about-off`, `settings-notes`, `settings-notes-empty`, `settings-notes-off`, `settings-notes-error` |
| One note | Its words to change, **Private**, **Save** and **Remove** | `settings-note` |
| One skill | **On**, what it can do (each tool with its tier), the apps and MCP servers it names, its words for Claude, its steps and **Remove**. A skill whose file changed since it was approved is off and says so | `settings-skill`, `settings-skill-changed` |

| Answer on Skills | Then | Screen |
| --- | --- | --- |
| A folder whose SKILL.md is refused (code, an unknown key or tool, a tier, a secret, a link, too big) | Says why. Nothing is asked or kept | `settings-skill-refused` |
| **Add**, **Update** or **Turn on** in the approval window | Keeps Aether’s own copy and turns it on | `ask-skill`, `ask-skill-update`, `ask-skill-changed` |
| **Cancel** in the picker or the approval window, Stop, nothing for 24 seconds, or another question already open | Keeps nothing; an update keeps the old version exactly as it was | `settings-skill-cancelled` |
| Aether is working | Asks nothing and says to finish or stop the task first | |

| Answer on My notes | Then | Screen |
| --- | --- | --- |
| **Add** or **Save** with plain words of up to 200 characters | Keeps it and says back exactly what was kept | `settings-notes` |
| A note shaped like a password, key or token, more than one line or more than 200 characters | Says why and keeps nothing. The value isn’t repeated | `settings-notes-refused` |
| About me changed | **Discard** and **Save** appear under it. Back, Escape and closing the window wait for one of them and say so. With notes off the field and **Save** are off, and it says “Turn notes on to save this, or discard it.” | `set-notes-about-edit` |
| **Save** under About me | Keeps up to 600 characters as one paragraph and says “Saved.” Saved empty, it is gone. A known key shape is refused, and the text stays in the field to correct | `set-notes-about`, `settings-notes-refused` |
| **Remove** or **Delete all…** | Asks in the approval window first, as Stored data does. About me stays; **Keep it**, Stop or silence keeps them | `ask-data-delete`, `ask-data-delete-all` |
| **Forget what I said no to** | Asks in the approval window first. Then Aether may offer those words again. At 500 the row says that nothing is suggested until it is cleared | `ask-data-delete-all` |
| **Export…** | Windows’s own save dialog picks the file; only the notes are written | `settings-data-export` |
| **Use my notes** off | Claude gets no notes and no About me; nothing is added or changed until it is on again | `set-notes-about-off`, `settings-notes-off` |
| Aether is working | Remove and Delete all delete nothing and say to try again when it’s done | |

| Answer on Set up | Then | Screen |
| --- | --- | --- |
| **Download**, with the size on the button | Downloads one file at a time, shows the progress and **Cancel**, checks the file and uses it only if it matches | `settings-setup-getting` |
| **Cancel** | Stops. What arrived is kept, and the button says **Carry on** | `settings-setup-cancelled` |
| The file fails its check, the disk is full or the line stops | Says so. A file that fails its check is thrown away. Nothing is installed | `settings-setup-failed` |
| A model Aether can’t check yet | No Download button. The row says **Not available yet** | `settings-setup` |
| **Turn off** or **Turn on** on a tool server | Its tools leave or rejoin what Claude may propose. Nothing starts | `settings-setup-servers` |
| **Remove** on a tool server | Asks in the approval window first; **Keep it**, Stop or silence keeps it. The program and its folder stay on the PC | `settings-setup-servers` |
| The server list can’t be read | Says so. No server starts | `settings-setup-servers-error` |

Deleting from Stored data asks in the approval window, with Delete instead of Allow. Export opens Windows’s own save dialog; Aether writes only what was picked.

| Answer | Then | Screen |
| --- | --- | --- |
| **Delete**, by click or key | Deletes it, says so and counts again | `settings-data-list` |
| **Keep it**, Stop, Escape, nothing for 24 seconds, or another question already open | Deletes nothing and says so | `settings-data-kept` |
| The file can’t be written | Says so. Nothing changed | `settings-data-failed` |
| Aether is working | Asks nothing and says to try again when it’s done | |
| **Save** in the save dialog, or **Cancel** | Writes the file, or nothing | `settings-data-export` |

## When something is off

Each of these says what happened, what still works and the next step. None of them uses an error code.

| What happened | Way back | Screen |
| --- | --- | --- |
| The microphone was turned off later | **Turn on** opens the page. Typing works | `off-mic-later` |
| No internet | Quick commands work. **Try again** | `off-offline` |
| The service refused the key | **Paste a new key** | `off-key` |
| The plan’s limit was reached | **Use another AI** | `off-limit` |
| ChatGPT signed them out | **Sign in** | `off-signed-out` |
| Their server stopped answering | **Try again** or **Use another AI** | `off-server` |
| A step may not have worked | Says whether the screen changed, and stops rather than do it twice. **Look again** | `off-unsure` |
| Windows protects the window | They do one step, then **Carry on** | `off-protected` |

After any of these, the original request is kept, so nobody has to say it again.

## Updates

| Step | Aether | Screen |
| --- | --- | --- |
| They open the bar after updating, and the earlier version had saved **Every click and keystroke** | Says once that it now asks only when it matters. **Change** opens Ask before | `update-asks-less` |
| They open the bar after setup, or after updating from an earlier version | Says that it gets new versions from GitHub once a day, before the first check. **Keep on** or **Turn off**. Not answered: it stays on | `update-daily` |
| There’s a new version | Downloads it quietly. Shown only if they asked to check | `update-getting` |
| It’s ready | Says so the next time the bar has nothing else to show. **Restart** or **Later**. Never restarts by itself | `update-ready` |
| They choose Later, or say nothing | Installs it when Aether quits. The menu says **Restart to update** | |
| This copy can’t replace itself | Says there’s a new version. **View release** or **Later** | `update-manual` |
| The daily check or download fails | Says nothing and tries again the next day, or the next time Aether starts | |
