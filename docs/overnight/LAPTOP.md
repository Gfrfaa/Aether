# Things to run on the Windows laptop

Run these from the repository folder with Node 24. Send back the files or output named.

| #   | Command                                                           | Why                                                                                                                                                         | Send back                   |
| --- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| 1   | `npm ci --ignore-scripts` then `npm run check`                    | Test baseline on Windows 11                                                                                                                                 | The last 10 lines           |
| 2   | `npm run smoke`                                                   | Real-app smoke test                                                                                                                                         | Pass or fail, and any error |
| 3   | `npm run bench -- --out bench.json`                               | CPU, memory and GPU per state. Keep an empty Notepad in front: it sends "scroll down" and "scroll up"                                                       | `bench.json`                |
| 4   | `npm run bench -- --setup --out bench-setup.json`                 | Cost of the first-run setup window                                                                                                                          | `bench-setup.json`          |
| 5   | `node scripts/claude-detect.js`                                   | What SkyFall detects about Claude Code: runs only `claude --version` and `claude auth status`, prints the state and field names, never the values           | Every line it prints        |
| 6   | `node scripts/claude-probe.js --yes-use-my-subscription`          | One real, harmless Claude request with SkyFall's exact flags, with a small picture of four coloured squares over stdin. Uses a little of your subscription  | The lines named below       |
| 7   | `node scripts/claude-probe.js --yes-use-my-subscription --text`   | The same request without the picture. Run it if line 6 ends with an error, or always if you don't mind a second request                                     | The lines named below       |
| 8   | Manual check: "Connect Claude"                                    | How `claude auth login` behaves when SkyFall starts it without a terminal. Steps below                                                                      | What you saw at each step   |
| 9   | Manual check: the program in front while Windows Security is open | The exclusion list names `securityhealthui.exe` and `sechealthui.exe` for Windows Security, but which one is in front is unconfirmed. Steps below           | The program names it prints |
| 10  | Manual check: two monitors, mixed scale                           | The `multiDisplay` setting is off by default. Real mixed-DPI input is the only proof that SkyFall clicks where it means to on a second display. Steps below | What you saw at each step   |

## Claude probe (rows 6 and 7)

Both commands run `claude auth status` first, the way SkyFall does, and print only the state. Without `--yes-use-my-subscription` nothing is sent. Neither prints your account details, tool names other than `StructuredOutput`, the full path of `claude`, or Claude's reply.

Send back these lines from each run:

- `Sign-in check:` (should be `ready`)
- `Flags accepted:` (if it says `rejected`, the named flag needs a change)
- `Event types:` and `Delta types:`
- `Init fields:` and `Result fields:`
- `apiKeySource:` and `permissionMode:`
- `tools:` (the count, and whether StructuredOutput is there)
- `subtype:`, `is_error:` and `structured_output:`
- `Image colours:` and `Image seen:` (row 6). `yes` means Claude named all four squares in order, so the screenshot path works and SkyFall can turn it on
- `Reply was ready:` (row 7)
- `Outcome:`. If it says `turn limit reached, maxTurns`, the `--max-turns 2` setting is too low (DECISIONS.md D3 rule 5)
- `claude.start:`, `claude.firstToken:` and `claude.total:` (the timings)

## Connect Claude (row 8)

Do this only once rows 5 to 7 are done, and only if you are happy to sign Claude Code out and in again.

1. In a terminal, run `claude auth logout`. Then `node scripts/claude-detect.js` should say `State: notSignedIn`.
2. Start SkyFall with `npm start`. Open Settings, then the AI page. The Claude row should say it isn't signed in.
3. Press "Connect Claude". Note what happens: does a browser open the Claude sign-in page? Does a console window appear? Does anything ask a question that you can't answer?
4. Finish signing in with your Claude subscription in the browser.
5. Note whether SkyFall notices by itself or needs "Check again", and what the row says afterwards (it should say connected).
6. Try once more, but this time close SkyFall while the sign-in page is still open. Note whether a `claude` process is still running afterwards (Task Manager, Details tab).

Send back what you saw at each step. If the Settings rows aren't there yet, do steps 1, 3 to 5 with `node -e "new (require('./app/intelligence/claude-code').ClaudeCode)().login().then(console.log, (e) => console.log(e.code))"` instead, and send back what it prints.

## Windows Security in front (row 9)

SkyFall must refuse to look at or control Windows Security (app/exclusions.js). It recognises the app by the program that owns the window in front. Check which program that is.

1. Open PowerShell and paste:

   ```powershell
   Add-Type 'using System;using System.Runtime.InteropServices;public class F{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);}'
   Start-Sleep 8; $p=0; [void][F]::GetWindowThreadProcessId([F]::GetForegroundWindow(),[ref]$p); (Get-Process -Id $p).Path
   ```

2. Within 8 seconds, open Windows Security (Start, type "Windows Security") and click into its window. Wait for PowerShell to print a path.
3. Repeat with a Store app such as Calculator or Settings in front.

Send back the last part of each path (for example `SecHealthUI.exe`). If a Store app prints `ApplicationFrameHost.exe`, say so: that program fronts many Store apps, so it can't be used to tell them apart, and the exclusion check would need the window's app id instead.

## Two monitors with different scales (row 10)

The `multiDisplay` setting (off by default) lets a model's task work on the display that holds the window in front, instead of always the primary one. With it off nothing changes. The maths is tested with fake displays only (`test/displays.test.js`, `test/multi-display-wiring.test.js`). Windows lays out mixed-scale displays edge to edge in physical pixels, and only real hardware shows whether Electron's `screen.dipToScreenRect` and `screen.dipToScreenPoint` agree with where the clicks land. Do this before the setting is ever turned on by default.

You need two monitors, ideally the laptop panel at 150% or 125% and an external one at 100%, with the external one to the left of the primary so it has a negative origin. Use only harmless windows: Notepad and Paint with nothing in them that matters.

1. Quit SkyFall. Open `%APPDATA%\SkyFall\preferences.json` in Notepad and add `"multiDisplay": true` inside the braces (mind the comma). Start SkyFall with `npm start`. There is no Settings row for it yet.
2. In Settings, set reviews to ask for every action, so nothing is sent without your approval.
3. Put Paint on the **primary** display, click into it and ask "Draw a dot in the middle of the canvas". The review and the blue marks must appear on the primary display, over the canvas, and the dot must land where the mark was. Note anything that is off, and by how much.
4. Move Paint to the **second** display, click into it and ask the same. The review, the marks and SkyFall's own pointer must all be on the second display, and the click must land where the mark was. Note the offset if it doesn't, in both directions, and the scale of each display.
5. Repeat step 4 with the second display set to a different scale (Settings, System, Display), then with it above or to the right of the primary one, then in portrait.
6. During a task on the second display, change its scale or unplug it. The task must stop with "Display changed. Ask again." and nothing more must be clicked.
7. With Paint on the second display but the pointer left on the primary, ask "Click where my pointer is". It must refuse with "Pointer outside the display SkyFall is working on." and not click.
8. Ask something with Paint in front on the second display, then, in the same minute, type a quick command such as "scroll down" with Notepad in front on the primary. The quick command must act on the primary display.
9. Turn on "Share control names" if it is off and repeat step 4 with a Paint button as the target ("Click the Fill tool"). The click must land on the button: this checks the Windows helper's physical rects against the second display.
10. With Paint on the second display, type "show numbers". The numbers must appear over Paint on the second display. Move Paint to the primary display and type "click 1": nothing may be clicked, and the bar must say "The target changed. Ask again."
11. Drag Paint so it straddles the two displays as evenly as you can and ask something. SkyFall may refuse with "The target changed. Ask again."; it must never click on the display Paint mostly isn't on.
12. Remove `"multiDisplay": true` again when done.

Send back, for each step, what you saw, each display's resolution, scale and position (left of, above, ...), and any offsets in pixels. Also note whether the screen-sharing picture SkyFall took showed the right display (step 4): with some graphics drivers Windows doesn't name the display of each screen, and then SkyFall shares nothing on the second display rather than guess.

Voice sessions, GNOME (which keeps the display picked in its own dialog) and other Wayland compositors stay on the primary display whatever the setting says.

## Phase 3 voice (rows 11 to 18)

Do these once Phase 3 is built ([plan](../prompts/05-phase-3.md)). Use a short, harmless request such as "What time is it?". Nothing here needs a new account or key. Send back what you saw and heard for each row.

| #   | Check                                                                                                                                                                          | Pass when                                                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 11  | Ask by voice and listen                                                                                                                                                        | The reply is spoken by a Windows voice and the pill shows Speaking. Typed requests stay silent                                                                                                                  |
| 12  | Speak over the reply, on the laptop speakers and again with headphones                                                                                                         | Speech stops at once and your new words are heard. Note if SkyFall interrupts itself on speakers                                                                                                                |
| 13  | Press Stop, then the emergency shortcut, mid-sentence                                                                                                                          | Silence each time, and speech does not start again                                                                                                                                                              |
| 14  | Push-to-talk: press the key, speak, press again. Then hold the pill's microphone button. Then tap it, speak and pause for a second. Then hold it, say nothing and let go       | It sends once on the second press, on release or after the pause, and the reply is said aloud. The microphone indicator goes off each time, also after letting go with nothing said                             |
| 15  | One request each in English, Hindi and Hinglish, with the language set to Hindi and then to automatic                                                                          | Write down what SkyFall heard, word for word, and which voice spoke. Wrong text is a useful result                                                                                                              |
| 16  | Settings → Voice                                                                                                                                                               | It names Windows as the speaker and lists your voices. Note whether a Hindi voice is listed                                                                                                                     |
| 17  | On the laptop speakers, type one letter mid-sentence and delete it, say nothing for 5 seconds, then ask again                                                                  | Speech stops, the pill leaves Speaking, none of SkyFall's own words show up as a transcript, and your new request is heard                                                                                      |
| 18  | Settings → Push to talk: pick keys. Try the open shortcut's keys, the emergency stop's, and a key another app holds. Then press, speak, press; and hold Space on the empty bar | Each clash is refused with a message and the old keys keep working. One send per second press. Hold-and-release sends. The microphone indicator is off right after sending, and Stop mid-sentence sends nothing |

The microphone indicator must be visible whenever the microphone is open, in every row. Say so if it ever is not.

## Input lease (rows 19 and 20)

Do these once 7B is built ([plan](../prompts/08-plan-7-8-9-device.md)). Open Notepad with a few lines of text in it.

| #   | Check                                                                                                                | Pass when                                                                                                                |
| --- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 19  | Ask “scroll down, then scroll up, then scroll down” in Notepad and start typing in another window while it works     | It stops after the step it was on, the pill says Paused, nothing more scrolls, and **Carry on** asks first               |
| 20  | Ask “press shift+end” in Notepad, and press the emergency shortcut as it happens. Then type a few letters in Notepad | The letters come out in lower case: Shift isn't left down. Note if Notepad ever shows a selection growing after the stop |

## Device facts (rows 21 to 23)

Do these once T2 is built ([plan](../prompts/08-plan-7-8-9-device.md), DM1). Nothing here changes the laptop: each question only reads. Have Task Manager (Performance and Processes tabs) and Settings → System → Storage open beside SkyFall. Type each question in the bar, then say it.

| #   | Check                                                                                                                                                                                                                                                                       | Pass when                                                                                                                                                                                                                                                                                                                                                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 21  | Ask `what's using my memory?`, `cpu usage`, `gpu usage`, `how much disk space do I have?`, `battery` and `how long has my computer been on?`. Then once on battery and once plugged in. Then with a game or a video playing for `gpu usage`                                 | Each answer starts in plain words and its numbers are close to Task Manager's (memory in use, the top app, CPU %, GPU %, each drive's free space, battery %, Up time) and to Settings → Storage. Write down any that differ by more than 10%, and which facts say "Windows doesn't report"                                                                                    |
| 22  | Note the first answer's time after a restart of SkyFall, then a second question within a minute, then wait two minutes and look for `powershell.exe` in Task Manager → Details                                                                                              | Write down both times (the first starts the helper). After two idle minutes, no SkyFall `powershell.exe` with the device script is left. Nothing new runs before the first question                                                                                                                                                                                           |
| 23  | Hindi and Hinglish, language automatic then Hindi: `battery kitni hai`, `बैटरी कितनी है`, `memory kitni use ho rahi hai`, `kitni jagah bachi hai`. Then press the emergency shortcut right after asking `cpu usage`. Then ask `battery` with Settings → Accounts in front     | Write down what SkyFall heard and answered, word for word. The emergency stop shows Stopped and no answer appears after it. No Claude request is made in any row: the Claude status in Settings shows no new request                                                                                                                                                          |
| 24  | Ask `scroll down` in a long page and, while it works, type `open notepad` in the pill, then `memory usage`. Then start typing in another window just as the first task finishes. Then type `tasks`. Then press the emergency shortcut with one task running and one waiting | The first task is not cancelled; `memory usage` answers beside it (in the task list); `open notepad` waits, the pill says "· 1 queued", then "Waiting until you stop typing…", and Notepad opens only after you stop. The task list never takes the keyboard from the window you were in. After the emergency stop every task in the list shows Stopped and nothing more runs |

Battery health may need administrator rights on some laptops; then SkyFall says Windows doesn't report it. That is a pass, not a failure. Also note whether the time left matches the battery flyout.

## Locator (row 25)

Do this once LV1 is built ([plan](../prompts/08-plan-7-8-9-device.md), LV1). It only reads UI Automation: no click, key, picture or Claude request. Open a PowerShell window in the SkyFall folder; after each command you have 3 seconds to click the app named in the row so it is in front.

| #   | Check                                                                                                                                                                                                                                                                                                         | Pass when                                                                                                                                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 25  | `node scripts/check-locate.js menuitem "File"` with Notepad in front; `node scripts/check-locate.js button "Back"` with Settings in front; `node scripts/check-locate.js button "Save"` with a Notepad Save As dialog open; then `node scripts/check-locate.js button "Close"` with Windows Security in front | Notepad and Settings say "Found by uia" and a confidence; Save As's Save is found or says `ambiguous` (write down which). Locate p95 is under 50 ms and verify p95 under 100 ms after the first run (write down all four numbers for each app). Windows Security says "That app is left alone." and nothing else |

## Plans (row 26)

Do this once LV2 is built ([plan](../prompts/08-plan-7-8-9-device.md), LV2) and rows 1 to 3 have passed with "Image seen: yes" (until then Claude can't propose clicks). It makes real Claude requests on your subscription and real clicks: use a scratch Notepad file and the Settings app only.

| #   | Check                                                                                                                                                                                                                                                                                               | Pass when                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 26  | With Settings in front, ask `open Bluetooth and devices, then Mouse, then go back twice`. Then with a Notepad window that has two buttons of the same name (a Save As dialog over another), ask `click Save`. Then ask the first request again while moving the Settings window just before a click | Claude's reply uses `target` and `expect` (the SkyFall log shows one Claude round for the first request); each click lands on the named control; Settings ends where it began. The ambiguous Save stops with "More than one control fits that step" and nothing is clicked. Moving the window stops with "couldn’t confirm the control just before clicking" or a takeover, and no click lands elsewhere. Write down the number of rounds and any click that missed |

## Voice measurement (row 27)

Do this whenever you want to know whether a larger Whisper model helps you ([DECISIONS D22](../../DECISIONS.md)). It makes no Claude request and no input, and uploads nothing. Record 10 to 20 short clips per language you use (say each as you would to SkyFall) as 16 kHz mono 16-bit WAV, for example with Audacity (Project Rate 16000, Mono, Export WAV signed 16-bit PCM). Put them in `voice-samples/en`, `voice-samples/hi` (Devanagari reference) and `voice-samples/hinglish` (Latin letters) inside the SkyFall folder, each `name.wav` with `name.txt` holding exactly the words you said. Put any larger model file you downloaded yourself (for example `ggml-small-q5_1.bin`) in the same folder as the packaged Whisper files (`vendor\whisper\win-x64`, or the `whisper` folder in an installed app's `resources`). Then in PowerShell in the SkyFall folder:

`node scripts/voice-measure.js voice-samples`
`node scripts/voice-measure.js voice-samples --models ggml-base-q5_1.bin,ggml-small-q5_1.bin`

| #   | Check                   | Pass when                                                                                                                                                                                                                                                                                                                                                               |
| --- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 27  | Run both commands above | The table lists language, model, clips, words, WER, mean and max time per clip. Write down the table and the laptop's CPU. Nothing is claimed from it until you decide. To use a larger model, tell the planner the numbers: its SHA-256 (`Get-FileHash -Algorithm SHA256 <file>`) is then added to `app/whisper.js` in a reviewed change and `speechModel` can name it |

## Tier 1 changes (rows 28 and 29)

Do this once DM2a is built ([plan](../prompts/08-plan-7-8-9-device.md), DM2). These change real settings on purpose, so do them yourself, one at a time, from the pill. Nothing here goes to Claude. Have Settings → System → Sound and the quick settings flyout open beside the pill to compare.

| #   | Check                                                                                                                                                                                                                                                                                                                                                                                                                      | Pass when                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 28  | Type each, one at a time: `set volume to 30`, `undo that change`, `set volume to 30`, then move the volume slider yourself and type `undo that change`; `mute my mic`, `unmute my microphone`; `mute` then `unmute`; `brightness 40` then `put it back` (on the laptop's own screen, then with only an external monitor); `lock my computer`. Then start SkyFall with **Run as administrator** and type `set volume to 30` | Each answer names the new and old values and matches the flyout. The first undo puts the old volume back; after you moved the slider, undo says it was changed again and leaves it. Brightness on an external monitor says Windows doesn't let SkyFall change it. Locking shows the sign-in screen and SkyFall touches nothing there. As administrator, nothing changes and SkyFall says why. Write down the first change's time (the helper starts and compiles) and any later one's |
| 29  | Type `turn on night light`, `turn on dark mode`, `turn on do not disturb`, `start a focus session`, `make text bigger`, `turn on airplane mode`, `change my default browser`, `turn on battery saver`, `change my speakers`, `open bluetooth settings`                                                                                                                                                                     | Each opens the right Settings page and says to change it there; nothing switches by itself. Write down any page that is wrong or missing on this Windows 11 version (focus and energy saver are the likeliest)                                                                                                                                                                                                                                                                        |
