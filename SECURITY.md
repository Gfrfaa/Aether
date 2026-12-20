# Security and privacy

[Report a vulnerability privately on GitHub](https://github.com/saadkamal/opensky/security/advisories/new). Include the version, your desktop setup, steps to reproduce the problem with sample data and the likely impact. Keep keys, recordings, personal screenshots and exploit details out of public issues. Security fixes target the latest release.

Use that channel for suspected approval bypasses, unintended data sharing, exposed credentials or compromised downloads. If a key was exposed, revoke it at the provider. Never send the key in a report. The [maintainer](GOVERNANCE.md) will follow up privately, verify the affected versions and coordinate a fix and disclosure with the reporter. Please wait for coordinated disclosure before publishing details.

## Reviewing contributions

Review the latest diff, including tests, generated files, workflow changes and instructions for coding agents. A passing build is only part of the evidence. Ask for a regression test that exercises the failure as well as the successful path.

| If a change touches… | Check before merging |
| --- | --- |
| Clicks, typing or replay | Stop during a wait, change focus and replace the target. No later input should reach the desktop. See [input tests](test/input-guard.test.js) and [workflow tests](test/workflows.test.js). |
| Renderer or approval | Keep sandboxing and context isolation. The command bar cannot approve its own actions, and a broken preview must cancel. See [preload tests](test/preload.test.js) and [Electron smoke checks](scripts/smoke-controls.js). |
| Providers or capture | Document what leaves the computer and when sharing ends. Check credential isolation, redirects, cancellation and cleanup using synthetic data. See [provider tests](test/provider-environment.test.js) and [gateway tests](test/custom-gateway.test.js). |
| Claude or the sensitive-app list | Keep the fixed flags, the child environment and the subscription check. Claude only proposes steps and never gets a tool. A sensitive app in front must stop capture and input. See [Claude Code tests](test/claude-code.test.js), [Claude request tests](test/claude-request.test.js), [exclusion tests](test/exclusions.test.js) and [exclusion wiring](test/exclusions-wiring.test.js). |
| Dependencies, CI or releases | Explain new code and permissions. Inspect install hooks, scripts and lockfile changes. Preserve [update verification](test/updates.test.js) and [packaged file checks](test/verify-sources.test.js). |

Before approving a fork’s workflow, inspect what will run. Use read-only permissions and disposable runners for untrusted code. Keep signing and publishing separate. Pin actions to full commit SHAs. Never run PR code in a privileged workflow or give it secrets. See [GitHub’s secure use guide](https://docs.github.com/en/actions/reference/security/secure-use).

## Before you let Opensky act

Opensky can click and type in apps with your desktop permissions. A model can misread a request, pick the wrong window or follow malicious instructions on a page. Opensky uses local approval checks for model actions. The app can’t determine every consequence of a shortcut or click. Keep private windows closed, watch each action and use a separate desktop with sample data when testing.

**Press Stop in the bar or tray to end the session.** You can use the tray even when the bar is hidden. Stop cancels pending work. It can’t undo a click or keystroke that already reached an app. On Omarchy, set up the [stop shortcut](docs/linux.md) before testing.

**SkyFall also has an emergency stop shortcut**, <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>S</kbd> by default. It is registered with the system as soon as the app is ready and stays registered all the time, not only while a task runs, so it works from any app. It does what Stop does, and also ends a Claude request or sign-in in flight. If another app already holds those keys, SkyFall tries <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>X</kbd>, then <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>F12</kbd>, and the bar says once which keys work now. If none can be registered, the bar says that too, and <kbd>Esc</kbd> and Stop still work. Wayland-only mode (`OPENSKY_WAYLAND_LOCAL=1`) registers no global shortcut, so it has no emergency stop shortcut. The keys you choose are saved as `stopShortcut`. There is no Settings row for them yet.

**Push to talk** is a second global shortcut, registered only if you choose keys (`talkKeys`, no default), never on the keys that open SkyFall or the emergency stop. A press can start the microphone the way the microphone button does, or send what was already said. It can’t answer or approve a question, cancel or start an action, or type, and does nothing while a question is open or a task is running. Esc, Stop and the emergency stop discard what was said and send nothing. Windows reports no key release for global shortcuts, so a hold works only on the bar. The setting holds no audio and no text.

## What leaves your computer?

| Connection | What gets sent and where |
| --- | --- |
| Built-in commands | No model call. Screenshots replace the clipboard contents. Recordings go to local files. Clipboard managers and sync services may keep copies. Stop any live session first if you want to end sharing. |
| Ollama or MonstarX Studio | Text and screenshots go to the selected local vision server. For speech, Whisper receives command audio on this computer. An exact built-in transcript runs locally without a vision call. Whisper can mishear commands. |
| MiniCPM Live | While listening, one second of audio and a screen image at a time go to Studio’s local MiniCPM server. Replies are text only. The server writes temporary media on disk. A crash or forced exit may leave files behind. |
| ChatGPT via Codex | Prompts and selected screenshots go to ChatGPT through a local Codex process. While **Settings → Voice → Turn speech into text on this computer** is on, microphone audio stays here. It’s on by default in the macOS and Windows apps. While it’s off, voice clips go to ChatGPT if the model accepts audio. It’s off by default on Linux, even if [a Whisper server](docs/local.md#using-whisper-with-a-chatgpt-subscription) is running, and it stays off after an update if you turned it off before. The same page shows who hears you. Exact navigation shortcuts can run locally. Other spoken requests send the transcript and a screenshot to ChatGPT. If Whisper fails, voice stops. Opensky uses a temporary thread with a desktop tool. For identical screenshots, Opensky usually sends an unchanged-screen note with the action result and any enabled control hints. If the screen changed and the next request only waits, Opensky sends the settled image once more even if it is identical. This can add one image to the model input per screen change. Codex manages sign-in and may keep local logs or apply its own policies. |
| Claude via Claude Code | SkyFall starts the official `claude` program that is already installed and signed in on this computer. Claude Code sends each round to Anthropic under your own Claude subscription. Each round carries your request, your language and saved instructions, and a short history of the steps already taken in this task with SkyFall’s own words about what happened. Earlier steps keep their text, cut to 200 characters, so text a step typed is in that history. A screenshot and button names are sent only once SkyFall has confirmed that Claude Code accepts an image. That isn’t confirmed yet, so today nothing from the screen is captured or sent. Speech is turned into text on this computer, and your voice never goes to Claude. Built-in commands, numbers and workflows never reach Claude. [Details](#claude-through-claude-code) |
| Private on this computer | Nothing. Whisper and the Qwen3-VL model both run here. The one-time model download comes from [Hugging Face](https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF), which receives your IP address. |
| OpenAI API | Whisper transcribes speech on this computer. For model requests, OpenAI receives your text, recent conversation, tool results and a current screenshot. Requests ask OpenAI not to store the response. Exact built-in commands bypass OpenAI. |
| OpenAI Realtime | OpenAI receives microphone audio while Opensky is listening, plus prompts and selected screen images. |
| Google AI Studio without Live | Whisper transcribes speech on this computer. For model requests, Google receives your text, recent conversation, tool results and a current screenshot. On the free plan, Google may use what you send to improve its products. |
| [OpenAI-compatible API](#custom-gateways) | The server you choose receives your prompt or transcript, custom instructions, recent conversation, tool results and current screenshots. Whisper processes microphone audio locally. Exact built-in commands bypass the server. |
| Vercel AI Gateway | The model list comes from Vercel’s public catalog without credentials. Whisper transcribes speech on this computer. For model requests, Vercel and the selected upstream provider receive your text, recent conversation, tool results and a current screenshot. Exact built-in commands bypass the gateway. |
| DeepSeek API | Whisper transcribes speech on this computer. For model requests, DeepSeek receives your text, recent conversation, tool results and a current screenshot. Your key is used to list models. Exact built-in commands bypass DeepSeek. |
| OpenRouter API | OpenRouter and the providers it routes to receive text and screenshots. On macOS and Windows, Whisper transcribes speech on this computer. On Linux, they also receive voice clips if the model accepts audio. Opensky uses OpenRouter’s public catalog to list models. |
| TrustedRouter API | Opensky uses TrustedRouter’s public model catalog without credentials. For model requests, TrustedRouter and the model provider receive your prompt or transcript, custom instructions, recent conversation, tool results and current screenshots. Whisper transcribes microphone audio on this computer. Exact built-in commands bypass the gateway. |
| Gemini Live · Google AI Studio | Google receives your microphone audio and updates from your primary screen throughout a listening session. |
| Gemini Live · OpenRouter | OpenRouter and Google receive the same kinds of audio and screen updates. |

### Claude through Claude Code

SkyFall is a **single-user, personal build**. It reaches Claude through the owner’s own Claude Code installation and subscription, and it isn’t offered to anyone else. If it is ever given to other people, this provider has to be replaced by one where each person brings their own API key ([DECISIONS.md](DECISIONS.md) D3).

**SkyFall never handles a Claude credential.** Sign-in belongs to Claude Code. SkyFall never reads `~/.claude`, `.credentials.json` or the system keychain, and it asks for no key. It runs the native `claude` program directly, never through a shell. On Windows that is `claude.exe`. An npm install that left only `claude.cmd` isn’t used, because it would need a shell. SkyFall looks for the program in the absolute folders on `PATH` and in `~/.local/bin`, never in a relative folder.

SkyFall runs only these:

| Command | When | What SkyFall keeps |
| --- | --- | --- |
| `claude --version` | When it checks whether Claude is ready | The version number |
| `claude auth status` | The same check, and again before a request when the last “ready” is more than 60 seconds old | How Claude Code is signed in and when that ends. Everything else in the answer, such as the account’s address, is dropped at once |
| `claude auth login` | Only when you press **Connect Claude** and Claude Code isn’t signed in | Only whether it ended. Its output isn’t read. It ends after 10 minutes, on Cancel, Stop, the emergency stop, **Disconnect** and quit |
| `claude -p` | One process for each round of a request | The checked answer and steps |

The check at start runs only for someone who chose Claude or connected it before, and not with the low-resource setting on.

**Only the subscription counts.** A request runs only after `claude auth status` said, within the last minute, that Claude Code is signed in with `claude.ai`. Any other sign-in, such as an API key, is reported as “signed in another way” and isn’t used. There is no API-key fallback and no `--bare` mode. SkyFall can’t see which account or plan pays for a run, or a provider or key set in Claude Code’s own settings files, which it never reads. If a run then reports a key source that isn’t the subscription, SkyFall stops it.

**Each round runs locked down.** The flags are fixed in one place (`claudeArgs()` in [claude-code.js](app/intelligence/claude-code.js)), and a test pins them: `-p --output-format stream-json --verbose --include-partial-messages --safe-mode --strict-mcp-config --disable-slash-commands --no-session-persistence --max-turns 2 --json-schema <reply schema> --system-prompt <SkyFall’s prompt> --disallowedTools "mcp__*" --tools ""`. So Claude has no built-in tools and no MCP tools, keeps no session, and never runs in a permission-bypass mode. Claude only proposes up to 8 steps in the `desktop` vocabulary. SkyFall checks every value of every step itself and runs them through the same checks, questions and takeover rules as any other AI. A run that reports tools, an unexpected permission mode or no start-up event is stopped, and its answer isn’t used. Nothing Claude writes ever reaches a shell.

**What each round sends.** The round’s text goes to Claude Code’s standard input as one JSON object on one line, after a fixed sentence:

- your request, up to 5,000 characters;
- your language and saved instructions, up to 4,000;
- the last 20 entries of this task’s history: each step’s action, position, effect and text (text cut to 200 characters), and SkyFall’s own words about what happened, up to 500;
- names of controls on screen, only with **Share button names** on and only in a round that also has a screenshot.

A screenshot is added only once SkyFall knows that Claude Code accepts an image over standard input. That isn’t confirmed yet (`imageVerified` is off), so today **no screenshot is captured for Claude and none is sent**. Without the screen, SkyFall refuses every step Claude proposes except opening an app or folder from SkyFall’s own list and waiting, and the bar says once that Claude can’t see the screen yet. Earlier screenshots are never part of a round.

**What stays out of the child process.** Claude Code gets SkyFall’s environment without anything that could move the run off your subscription or hand on another service’s credentials. Names are compared without regard to case:

- every `ANTHROPIC_*`, `CLAUDE_CODE_USE_*`, `CLAUDE_CODE_OAUTH_*` and `CLAUDE_CODE_*_FILE_DESCRIPTOR` name, `CLAUDE_CODE_SIMPLE` and `AWS_BEARER_TOKEN_BEDROCK`;
- any name ending in `_API_KEY`, and `API_KEY`;
- `NODE_OPTIONS` and `BUN_OPTIONS`, which could load code into Claude Code;
- any name ending in `_TOKEN`, `_SECRET`, `_SECRET_KEY`, `_PASSWORD`, `_KEY`, `_CREDENTIALS` or `_PAT`, those words alone, `PGPASSWORD`, `DATABASE_URL` and `AWS_ACCESS_KEY_ID`.

What Claude Code needs to run is kept, such as `PATH`, `HOME`, the temp folders, `LANG`, `XDG_*`, the proxy variables, `SSL_CERT_FILE`, `NODE_EXTRA_CA_CERTS` and `CLAUDE_CONFIG_DIR`. The full list is in [DECISIONS.md](DECISIONS.md) D3.

**Each round runs in a new, empty folder** in the system’s temp folder, named `skyfall-claude-` and six letters or digits. It is removed when the process ends. Once per run, SkyFall also removes such folders that are older than an hour, only real folders and on macOS and Linux only ones you own. A round ends with its answer, after 120 seconds, on Stop, the emergency stop, **Disconnect** and quit. Its standard error is read only to name a failure. It is never shown, logged or passed on. The screenshot, when there is one, isn’t kept after it is sent.

**Disconnect** only makes SkyFall stop using Claude, saved as `claudeDisconnected`. Claude Code stays signed in. Claude Code itself may keep its own logs and settings, and Anthropic’s terms for your plan apply to what it sends.

Not yet tried with a real signed-in Claude Code: whether the start-up event names its key source, whether two turns are enough for the reply, how `claude auth login` behaves without a terminal and whether an image reaches Claude. [docs/overnight/LAPTOP.md](docs/overnight/LAPTOP.md) lists the checks.

### Custom gateways

Only connect to a server you trust to see your screen and suggest desktop actions. Use HTTPS for remote servers. HTTP works on `localhost`, `127.0.0.1` and `[::1]`. Since 0.9.0, HTTP also works for private network addresses (10.x, 172.16–31.x, 192.168.x, `.local` and IPv6 local addresses). Opensky warns you first, because others on a shared network could read your screenshots and key.

**When you connect a server in setup**, Opensky asks it for its model list, then sends up to four models a tiny picture with two colors to find out which ones can see. It doesn’t send your screen until you ask for something.

 Opensky rejects redirects, credentials in the URL, query strings and fragments. The URL is stored in plain text, so keep secrets out of the path too.

Enter a key when you connect your server, if it needs one, or set both `OPENSKY_CUSTOM_BASE_URL` and `OPENSKY_CUSTOM_API_KEY` before starting Opensky. The environment key takes precedence only at the matching API root. Opensky never borrows a key from another provider. Changing the host, port, scheme or path clears the previous saved key and turns off automatic listening. A trailing slash makes no difference.

### Local connections

The macOS and Windows apps include a Whisper server. It starts when you first use voice, listens only on IPv4 loopback at a random port and secret path, and exits with Opensky. It needs no network access and doesn't save your audio. The local vision server in those versions works the same way. It starts only if you choose **Keep it on this Mac** or **this PC**, and has no web page, no tools and no access to your files beyond the model.

Use [trusted local servers](docs/local.md). Disable Ollama cloud features and Studio network sharing for offline use. Opensky restricts these requests to IPv4 loopback, rejects redirects and checks model metadata. The checks can catch a wrong server or model. They can’t authenticate another program running under your account. Keep other users and untrusted software away from the ports. The initial model and server downloads require internet access.

### While Gemini Live is listening

**Sharing continues through silence.** A private notification or someone talking nearby can become part of the session. Opensky samples your primary screen at up to one frame per second and sends extra images with typed commands and the results of actions. In text-only mode, it sends images on demand.

### Active window controls

[Saved workflows](docs/commands.md#save-and-replay-a-workflow) store names and command templates in plain text in the app data directory. Only save templates you trust. Enter private values at replay time, and stop any live audio or video sharing first. Opensky keeps recognized workflow requests from the bar and local Whisper out of model conversations. Sensitive steps still require approval even if you have reduced prompts for model actions.

Opensky can read names, roles, locations and local identifiers for supported controls in the foreground window. These checks use macOS Accessibility, Windows UI Automation or Linux AT-SPI on X11. The control map holds buttons, links, tabs, check boxes, radio buttons, menu items and switches. It never holds a text field, a password field or what is typed in one. They run during requests, never as a continuous background scan. Opensky drops the map when you stop or finish a task.

With each picture for a request, and again before it types, Opensky also asks the system which control has the keyboard. It keeps only a random or hashed identifier and a position, for any kind of control including a password field. For this check it never asks for that control’s name or text. The answer stays in memory on your computer and isn’t logged or sent. On Windows, a small helper process starts when the bar opens, so that the answer comes quickly. It looks only when asked, and ends after 10 minutes without work or when SkyFall quits. With the low-resource setting on, it isn’t started when the bar opens, only when a request needs it.

**One check reads a field’s value, on Windows only.** After SkyFall types or scrolls for an AI’s step, its own verifier ([verify.js](app/verify.js)) checks whether the step worked. To do that it asks the UI Automation helper for the value of the field that has the keyboard, once before the step and once after. Only a plain text field or document is read, and only when its value is 20,000 characters or fewer. **A password field is never read:** the helper checks the system’s password flag before it reads, and SkyFall checks the flag again in the answer. The value goes straight to the verifier, which keeps only how often the typed text occurs in it, its length and a keyed hash, made with a key that exists only while SkyFall runs. The value itself is dropped at once. It is never stored, logged, sent to an AI, shown or put in an error. The value is asked for only by that check (a `field` request with `value: true`); the questions about the window in front, the field’s identity and the scroll position never carry it. When it is read, the field’s identity comes in the same reply, so the value and the identity describe the same field. The field is read after any question the step needs, and SkyFall checks the window in front, the screen and whether you took over again after the read, just before it types or scrolls. Text visible in screenshots may still reach your AI. The person’s own commands and workflows never ask for it. On macOS and Linux no field value is read. The field’s identity, kind, whether it is enabled and its scroll position are read the same way and kept only as a keyed hash or a number. This path is tested on Windows in CI against a synthetic form, not yet on a real desktop with real apps.

On Windows the same helper process answers the control map, the target checks before a click and these field questions. It accepts only six fixed request kinds (`snapshot`, `matches`, `press`, `field`, `invoke` and `skip`) with typed, bounded fields, and runs nothing it is sent. It starts on first use, ends when a request is over, after 60 seconds without work and when SkyFall quits. It gets a minimal environment with no provider keys. The helper can also build a wider map that includes text fields, lists and their items, labelled only by the element that labels them, never by their own text. Nothing in the app asks for that wider map yet.

Screenshots cover the primary display. The `multiDisplay` setting, off by default and not yet in Settings, makes an AI’s typed request, or a control map from `show numbers`, work on one display chosen at the start of the task instead. **That whole display can then be shared or captured**, including other windows and notifications on it, so close private windows there first. On Windows with more than one display it is the display that holds most of the window in front; a tie, a window that can’t be placed, or a screen source that can’t be named for that display refuses the request, and nothing is shared. On macOS and Linux it is the display nearest the pointer. Then that display is captured, and only that one. The overlay, the control map and the pointer use it too. If the window in front moves to another display, or the displays change, before a capture or an input, the task stops. Voice sessions and the person’s other built-in commands stay on the primary display. With the setting off, nothing changes.

For [numbered navigation](docs/commands.md#choose-a-control-by-number), Opensky holds the selected window's control references locally between commands for up to 20 seconds. The overlay receives only badge positions. A numbered click requires local review, including a screen preview, and consumes the list. Stop clears the list. Number commands recognized from typed input or local Whisper do not send the selection or preview to a model.

**Settings → More → Share button names** is off by default. Turning it on adds up to 48 control names, roles and center points to supported model requests. Screen readers may see labels you can’t see in the app, including private text. Filtering can miss sensitive names. Treat the active connection and any upstream model provider as recipients. Changing the connection resets this option. The switch does not control text already visible in screenshots, audio, or previous requests.

### Apps SkyFall leaves alone

A request a model would serve is refused before anything is sent while a sensitive app is in front. Pointing ("point to …") is refused the same way, because it reads the app's control names. Every picture is checked again when it arrives, and one taken just as a sensitive app came to the front is dropped. Four entries can't be removed: User Account Control (`consent.exe`), the Windows sign-in prompt (`credentialuibroker.exe`), and Keychain Access and Passwords on macOS. Listing them in `excludedAppsRemoved` has no effect, and Settings doesn't show them as removed.

While a sensitive app is in front, SkyFall takes no picture of the screen, shows no numbers and sends no input. A request in front of one ends with “SkyFall doesn’t look at or control {name}.” and nothing after it runs. This is checked before every picture (a frame, a crop, a recording and the numbered controls), before every batch of steps, and again after each wait and question, just before input. A recording that is running stops as soon as one comes to the front, and nothing of it is kept. Volume and media keys from your own commands still work, because they go to the system, not the app. Minimising or maximising its window doesn’t.

The defaults ([exclusions.js](app/exclusions.js)):

- **Windows:** 1Password, KeePass, KeePassXC, Bitwarden, LastPass, Dashlane, Windows Security (`SecurityHealthUI.exe` and `SecHealthUI.exe`), the Windows sign-in prompt (`CredentialUIBroker.exe`) and User Account Control (`consent.exe`).
- **macOS:** 1Password, Bitwarden, KeePassXC, Keychain Access and Passwords.

An app is named by its program file on Windows and by its bundle id on macOS. Its helpers and short names count too, such as `keepassxc-proxy.exe` or `KEEPAS~1.EXE`. That can also catch an unrelated program whose name starts with a listed one, which only errs towards leaving it alone.

**When the app in front can’t be named.** Input is allowed then, because each step checks again just before it is sent. A picture is refused on Windows and macOS when no app can be named within 2 seconds of a sensitive app being in front, so a flicker as it closes can’t leak a frame of it.

**What this can’t catch:** Linux, where SkyFall can’t name the app in front, so nothing is left alone there; a program renamed or copied to an unrelated name; a short name Windows made from a hash; a look-alike name in another script; a password manager inside another app, such as a browser extension or a web vault; and Store apps whose window belongs to `ApplicationFrameHost.exe`. Which program is in front for Windows Security and the sign-in prompts hasn’t been checked on a real Windows desktop yet.

The list is in the settings data: `excludedApps` holds apps you added and `excludedAppsRemoved` the defaults you took off. Each is checked like any other setting, and a list with anything else in it is refused whole when you change it. A saved file can still hold a bad entry, for example after editing it by hand. Then each saved addition is checked on its own: one that isn’t valid is dropped, the others are kept, and only the first 200 valid ones count. A saved list of removals that isn’t valid is ignored whole, so every default stays on. The list in effect holds at most 200 names, defaults first. There is no Settings page for it yet. The list and the name of the app in front stay on this computer and are never part of a request to an AI.

### When Opensky asks first

**Only when it matters** is the default for new setups. Opensky asks before a step that could pay, order, send, post, share, delete, move, record, run a command, install something or accept terms. It doesn’t ask for other clicks, typing or shortcuts. An earlier version also had a level called “Clicks and typing”. That level is gone, and anyone who had it now has this one. Version 0.8.0 saved **Every click and keystroke** for everyone, so 0.9.1 moves it to this level once, and a message in the bar says so. If you choose it again, it stays. **Never** isn’t changed.

Opensky decides on this computer, using:

- the name of the button or link, in 15 languages
- the app in front. Return runs a command in a terminal and sends a message in a chat app
- the key, such as Delete in File Explorer or Command + Delete

A model must also say what each step causes. That can only add a question. If Opensky can’t name a button, doesn’t know which app is in front, or gets no answer from the model, it asks.

**This can still miss something.** A page can give a button a harmless name, or draw one Opensky can’t read. If it can’t read the button, a model that was tricked by the page could call the click harmless. **Every click and keystroke** asks before each click, text entry, recording, copied screen region and most shortcuts. Use it for anything sensitive. **Never** turns the questions off. A misread request or malicious page could then trigger an action you didn’t intend.

A question shows the action, the app, and the exact text with hidden characters made visible. It never shows the model’s description of its own plan. You can’t allow long text until you scroll to its end. Clicks in the first 400 ms are ignored, and no answer within 24 seconds means no.

While voice is on, you can say **Allow** or the other button. Speech is recognized on this computer, even with a live model, and nothing said during a question reaches the AI. Only the whole word counts, and only if you say it after the question appears. **A video or another person could say it too**, so paying, deleting, running a command and clicking something Opensky can’t read need a click or <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>Return</kbd> (<kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Enter</kbd>).

Numbered selections and sensitive workflow steps ask at every level. Checks for target changes, your own input, repeated actions and cancellation also run at every level. Switching to another connection changes **Never** back to **Only when it matters**. Model replies and tool results can’t change this setting. Built-in commands that you say or type yourself run without a question.

On Mac, Windows and X11, Opensky checks which window has keyboard focus before a typing or shortcut step and again before sending input. A missing or different window pauses the step, even if the screen looks the same. While the keyboard moves between two apps, Windows can name no window for a few milliseconds, or the taskbar. Opensky then looks again for up to 0.4 seconds and sends nothing meanwhile. A step that already has a window continues only in that one. The window identifier stays on your computer. A previous click can select a window for the next step. Focus can still change after a check, so stay at the keyboard.

Text and most shortcuts are also compared with the picture the decision was based on:

- **The app says which control has the keyboard.** It must be the same control in the same place, and its part of the screen must look the same. If the app names only the window at first, Opensky asks twice more within a quarter of a second, and still counts anything you did meanwhile. Changes elsewhere, such as a video, a clock or a list of suggestions, don’t pause the step.
- **The app doesn’t say**, names something as large as a whole page or as small as a cursor, or the answer came late and you did something meanwhile. The whole window must look the same.
- **You clicked something or pressed a key since that picture.** Some apps reuse one text box for every conversation, so the whole window must look the same. Opensky counts mouse and key presses for this and doesn’t record which or where. Clicking **Allow** or pressing its shortcut doesn’t count. On Linux, Opensky can’t count them and always compares the whole window.
- **You click something or press a key right after Opensky’s own input, or click while it types.** Opensky doesn’t send the rest until it has looked at the screen again, or it pauses. A page that moves to another box by itself, such as the next digit of a code, is followed.
- **The window isn’t known either**, as on Wayland. The whole screen must look the same.

Right after you answer a question, the bar can still be in the picture. If something looks different then, Opensky looks again for up to 0.4 seconds, and stops if it stays different. After its own input, Opensky waits briefly for the screen to settle and compares the next step with that. If it doesn’t settle, the last picture counts. A few changed pixels are ignored, so that a blinking cursor doesn’t pause a step. One changed letter can be missed for the same reason. Tab, the arrow keys, Escape and a few browser shortcuts get only the window check.

On Mac and Windows, moving your mouse doesn’t pause Opensky. Typing, opening the bar, **Stop** and <kbd>Esc</kbd> do. Just before each click, Opensky checks that the target looks the same, then sends the click to that exact place. If the app named the button or link, Opensky also asks whether it’s still the same one, and stops if it isn’t or if the app doesn’t answer. On Windows that question goes through a helper that can take too long to start on a slow computer. Only then, the button’s window must still have the keyboard and the picture decides, as it does for a button without a name. If Opensky can’t tell which window has the keyboard, it stops. Nothing is clicked twice. [How it shares the mouse](docs/commands.md#your-mouse-and-opensky)

For a request such as “point to the pause button”, Opensky can check for an exact English text match in a frame it has already shared. The text reader runs locally with bundled files. A match can reposition a visual label. It cannot trigger a click. Treat the marker as a suggestion, especially on a changing screen.

Opening Settings or pressing **Stop** ends sharing. The Google connection keeps its session resumption handle in memory. Read [Google’s data-use terms](https://ai.google.dev/gemini-api/terms) before sharing sensitive content, especially on the free tier.

### When Opensky starts

On Mac and Windows, opening the bar turns on the microphone when speech is turned into text on your computer and you’ve already allowed the microphone. Hiding the bar turns it off. Your computer shows its own microphone sign while it’s on. Turn this off under **Settings → Voice → Start listening when Opensky opens**. If you set up an earlier version and it was off there, it stays off.

**A live conversation doesn’t start by itself,** because it sends your voice and your primary screen to that company. Neither does ChatGPT when it hears you directly. You can turn it on in the same place. Switching to another AI turns it off again.

**Settings → Open at login** is also optional. It registers an XDG autostart entry on Linux, a login item on macOS or a Run entry on Windows, depending on your system. Opensky then starts in the tray without showing the bar. A login start never turns on the microphone or screen sharing, even when **Start listening when Opensky opens** is on; voice only starts after you open the bar. Opensky records no separate copy of this setting, so **Quit Opensky** leaves the OS entry in place until you turn the option off.

## Windows and their channels

Every SkyFall window is sandboxed, keeps context isolation and has its own preload, which lists the only channels the page can use. The main process checks again that each message came from that window’s own top frame (`fromWindow` in [ipc-guard.js](app/ipc-guard.js)), never a frame inside it.

| Window | Preload | Can send or ask | Only receives |
| --- | --- | --- | --- |
| Bar | [preload.js](app/preload.js) | Its commands, Stop, audio, capture results, `spoke` and the Settings calls | `ui`, `mark`, `clear`, `state` and `say` |
| Question | [review-preload.js](app/controls/review-preload.js) | Its own answer, from a real key or click | The proposal |
| Setup | [setup-preload.js](app/setup-preload.js) | Its steps and the setup calls | `setup` |
| Menu | [menu-preload.js](app/menu-preload.js) | The item chosen and its height | `menu:items` |
| Settings, Windows | [settings-preload.js](app/settings-preload.js) | The Settings calls (the bar’s, without `voice`) and `settings:close` | `ui` with `prefs` or `open` only |

**`state` is receive only.** The main process sends the interface state ([ui-state.js](app/ui-state.js)) to the bar’s page and to no other window. The preload passes on only a value of the expected shape: a known state, short text, a step count within its total, known recovery choices and nothing else. The main process has no handler for a `state`, `approve` or `approval` message from any window. See [state channel tests](test/state-channel.test.js).

**`say` and `spoke` carry speech.** `say` is receive only: the main process sends the bar the text of a reply to say aloud (cleaned, up to 1,000 characters) and a request number, and the preload passes on only that shape. The bar says it with Windows’ own local voices (`speechSynthesis`, `localService` voices only: no cloud voice, no network request) and reports back on `spoke` with the request number and one of three words, `started`, `ended` or `interrupted` (the person spoke over the reply and the bar has already silenced it), nothing else; `interrupted` may add one number, the milliseconds the bar took to notice (0 to 10,000), which the main process records only as the local trace span `speech.cancel`. The main process checks the sender, the number and the word; a number that is not the reply last sent is ignored. `spoke` is used only for the `speaking` fact in the interface state and, for `interrupted`, to end that reply for good: it cannot change a task, a setting or an approval, and review text is never sent on `say`. Stop, the emergency stop, hiding, a new request, a question appearing and quit end speech in the main process without waiting for the bar. When the bar silences a reply on its own (typing, say), it reports `ended`, so the main process never keeps dropping microphone audio for a reply that is no longer heard. While the bar reports speaking, the main process drops microphone audio as well as the bar. After speech ends the bar drops 0.1 seconds (0.3 seconds after a cut, when the confirming sound must also be louder than SkyFall’s own voice was) and passes on the rest only once someone is still talking. This makes SkyFall’s own voice unlikely to become a request, but does not guarantee it: a tail that lasts longer, which is unmeasured on Windows, can start one. It can't answer a question: a question is never shown while a reply is spoken, ASK-5 needs the whole word said after the question appears, and the riskiest actions need a click. On laptop speakers SkyFall can still interrupt itself (unverified echo cancellation for Windows voices); that only stops the reply. Nothing spoken is stored. Tests: [speak](test/speak.test.js), [preload](test/preload.test.js), [state wiring](test/ui-state-wiring.test.js), [bar](test/bar-preview.test.js), [stop paths](test/emergency.test.js).

**The Settings window** ([settings-host.js](app/settings-host.js)) is a separate sandboxed window on Windows. The main process accepts from it only the Settings calls, and only from its own top frame: never `voice`, a command, Stop, audio, a capture result, an answer or the setup and key calls. It never receives the interface state. It denies new windows, navigation and embedded pages. While it has the keyboard, SkyFall sends no input. Closing it changes nothing about a request or listening; quitting destroys it without waiting for its page. See [Settings window tests](test/settings-host.test.js).

## What setup downloads

Both downloads start only when you choose that AI in setup. Opensky checks the size and a digest built into the app before using a file, resumes after a lost connection and deletes anything that doesn’t match.

- **ChatGPT.** If Codex isn’t installed, Opensky downloads one pinned version of OpenAI’s program from the npm registry. It takes only that program out of the package, runs no install scripts and keeps it in its own data folder. If you already have Codex, Opensky uses yours.
- **Private on this computer.** The Qwen3-VL 2B model, 1.9 GB, from a Hugging Face repository owned by Qwen.

**An API key is checked before it’s saved.** Opensky makes one request to the service the key belongs to. For most services it reads the model or account information. TrustedRouter shows its models to anyone, so Opensky sends it the word “Hi” instead, which can cost a fraction of a cent. If you pick the service yourself because the key could belong to several, only that one receives it.

## Dependency checks

From a reviewed checkout, run `node scripts/check-lockfile.js`, `npm ci --ignore-scripts` and `npm run audit:deps`. [CI](.github/workflows/ci.yml) runs these checks on macOS, Windows and Linux for pull requests and pushes to `main`. Before installation, the [lockfile check](scripts/check-lockfile.js) checks registry tarball URLs, SHA-512 metadata and declared install hooks. The install skips lifecycle scripts. Later build and test commands still execute code from the checkout and its dependencies.

The audit inspects installed dependencies, runs [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit/) including build tools and verifies registry signatures and available attestations. A moderate or higher advisory fails the check. Use `npm audit --omit=dev` to see production packages separately. Electron itself is a development dependency, so check both.

Opensky uses NSIS and ZIP for Windows. The packaging tool also declares a peer for Squirrel.Windows, which brings in an older copy of [glob](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g). The project [npm configuration](.npmrc) disables automatic peer installation. `npm ls --all` reports that missing Squirrel peer. The [dependency check](scripts/check-dependencies.js) allows that specific omission and fails on other dependency problems. The [packaging check](scripts/verify-package.js) also rejects build tools such as `glob` in the desktop app.

These checks cover known npm advisories and package integrity. They cannot establish that all code is safe. They do not audit external model servers, downloaded weights or services you connect to Opensky.

## Mac permissions

macOS ties each permission to an app’s ID and signature. Release builds share both, so an update keeps its permissions. A build from source used to have the same ID with another signature. System Settings could then show Opensky switched on while macOS refused it. `npm run pack` now builds **Opensky Dev** with its own ID.

To repair an old entry, Opensky runs Apple’s `tccutil reset` when you press the button for a permission that’s off. It does this at most once per permission each time it runs, only in an installed app and only for its own ID. This removes Opensky’s entry. It never grants access. You still decide in the macOS window or in System Settings.

## Update checks

**Updates are off in SkyFall.** SkyFall has no releases and no code-signing certificate of its own yet, so it checks nothing, schedules nothing, downloads nothing and sends nothing to GitHub. The notice that names GitHub never appears. **Check for updates** says “Updates are off” and that SkyFall will check once it has its own releases. Opensky’s update feed (`saadkamal/opensky`) is never asked.

Updates need both a SkyFall repository and the publisher names on SkyFall’s Windows certificate ([DECISIONS.md](DECISIONS.md) D9 and D10). The app passes neither today. A blank publisher list, or one that names Opensky’s publisher, counts as none.

Once both exist, the rest of this section applies. On Windows, before a download starts, SkyFall reads the publisher list packaged with the app and requires it to be exactly its own, compared as sets of exact names in both directions. A missing, unreadable or different list stops the download, because the updater would otherwise skip its own signature check. After the download, electron-updater checks the installer’s signer against the same list. macOS relies on its own code-signature check of the downloaded app. The Linux AppImage has no signature check, only the SHA-512 digest from the release metadata.

The design below is Opensky’s and stays in the code for when updates are on. The app would ask GitHub for public releases shortly after it starts and every 24 hours. The request contains no commands, settings, API keys, screenshots or audio. GitHub receives your IP address. Before the first check, a message in the bar names GitHub and offers **Keep on** or **Turn off**. It downloads a new version in the background, installs it when you quit or press **Restart**, and never restarts by itself. A copy that can’t replace itself, such as the Windows ZIP or the Linux archive, only shows a link.

## Where keys and settings live

- Opensky ships without provider keys. It encrypts saved keys with Electron’s `safeStorage`. On Linux, it won’t save a key if the only available backend is `basic_text`. You can also use [environment variables](README.md#choose-a-connection).
- On startup, Opensky keeps its provider credentials in the main process and removes variables ending in `_API_KEY` from the environment it passes to other apps. This leaves your shell unchanged. If an app needs its own key, launch it separately.
- Both OpenRouter connections use the same key. Removing it affects both. TrustedRouter, Vercel AI Gateway, DeepSeek, Google and OpenAI each have their own key.
- Opensky also stores how far you got in setup, your shortcut, where its icon appears and whether voice is on.
- Opensky stores custom instructions and connection preferences in plain text in Electron’s user data directory. Keep secrets out of custom instructions.
- SkyFall adds these settings, each checked before it’s saved: `stopShortcut` (the emergency stop keys), `claudeDisconnected` (SkyFall stopped using Claude), `excludedApps` and `excludedAppsRemoved` ([apps SkyFall leaves alone](#apps-skyfall-leaves-alone)), `lowResource` (start no optional helpers ahead of time) and `multiDisplay` (work on the display chosen for a task), `speak` (`off`, `voice` or `always`: whether replies are said aloud), `speechVoice` (the name of a Windows voice, or empty) and `talkKeys` (the push-to-talk shortcut, or empty). None of them holds a key, a request or screen content.
- SkyFall saves settings and workflows by writing a new file and then replacing the old one, so a crash can’t leave half a file. A file that can’t be read as JSON is kept beside it under a new name instead of being overwritten.
- SkyFall keeps its data in a folder named SkyFall. The first time it starts with the standard profile, it copies `preferences.json` and `workflows.json` from an earlier `Opensky` folder, if there is one and SkyFall doesn’t have them yet. It never overwrites anything and leaves the old folder as it was. Keys saved with the system’s key store still open, because the same person on the same computer reads them.
- Each request has a task record in memory only: the request in your words, each step’s action, consequence and outcome, and a keyed fingerprint of the step, made with a key that exists only while SkyFall runs. It never holds screenshots, typed text, keys or positions. Only the current task is kept, and it is gone when SkyFall quits.

## Local diagnostics

SkyFall times its own work, such as a capture, a stop or a Claude round, and keeps the last 500 numbers for each name in memory. Only names and numbers are kept, never requests, text or screen content. Nothing is written or sent.

With `SKYFALL_PERF=1` in the environment it also samples CPU, memory and event-loop delay once a second, and on quit it writes the summary to `diagnostics/perf-<time>.json` in its data folder. On macOS and Linux that folder is readable only by your user. The file holds the version, the medians, 95th percentiles and maximums of each timing and of the samples for each app state. It stays on this computer. `npm run bench` ([bench.js](scripts/bench.js)) does the same with a temporary profile, sends the local commands “scroll down” and “scroll up” to the window in front, and writes its result to the file you choose. It sends nothing anywhere.

## Programs SkyFall starts

Every one of them ends when SkyFall quits. One registry ([resources.js](app/resources.js)) ends all of them on quit, and a test lists every file that starts a process or worker.

| Program | When it runs |
| --- | --- |
| `claude` | Its checks, a sign-in you asked for, and one process for each round of a Claude request. [Details](#claude-through-claude-code) |
| PowerShell UI Automation helper (Windows) | During requests. Ends when a request is over or after 60 seconds without work |
| PowerShell keyboard helper (Windows) | From when the bar opens, unless the low-resource setting is on. Ends after 10 minutes without work |
| Whisper and the on-device model server | While you use them. [Local connections](#local-connections) |
| Codex `app-server` | While ChatGPT is your AI |
| OCR worker threads | For “point to”, until the request ends |
| GNOME’s sharing helper | While GNOME shares the screen |

## Linux permissions

On GNOME with Wayland, Opensky uses the desktop portal. GNOME asks first and shows an indicator while sharing is on. Stop ends the sharing session, and only a new command or voice session starts another. If you let GNOME remember the choice, Opensky keeps a restore token in its settings folder, readable only by your user. To paste text your keyboard layout can’t type, Opensky briefly puts it on the clipboard, then restores what was there unless you copied something new.

On Hyprland, `grim` can capture a display without a portal prompt. Input tools run as the current user. Never start Opensky as root or disable the Chromium sandbox to fix a launch failure.

The [niri and Sway experiment](docs/linux.md#niri-and-sway) accepts four commands directly from the bar and disables voice and model requests. If session detection fails, Opensky exits before loading saved listening preferences. Keyboard commands are disabled because a focus change can redirect keystrokes. Compositor replies can include window titles. Opensky checks focus locally and retains only the window and process IDs and output name. Scrolling goes to the pointer, which can be over another window. `screenshot` uses `grim` without a portal prompt and `wl-copy` to replace the clipboard. Clipboard history tools may keep the image.

See the [MIT license](LICENSE) for warranty terms.
