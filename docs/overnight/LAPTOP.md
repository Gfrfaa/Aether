# Things to run on the Windows laptop

Run these from the repository folder with Node 24. Send back the files or output named.

| #   | Command                                                           | Why                                                                                                                                                        | Send back                   |
| --- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| 1   | `npm ci --ignore-scripts` then `npm run check`                    | Test baseline on Windows 11                                                                                                                                | The last 10 lines           |
| 2   | `npm run smoke`                                                   | Real-app smoke test                                                                                                                                        | Pass or fail, and any error |
| 3   | `npm run bench -- --out bench.json`                               | CPU, memory and GPU per state. Keep an empty Notepad in front: it sends "scroll down" and "scroll up"                                                      | `bench.json`                |
| 4   | `npm run bench -- --setup --out bench-setup.json`                 | Cost of the first-run setup window                                                                                                                         | `bench-setup.json`          |
| 5   | `node scripts/claude-detect.js`                                   | What SkyFall detects about Claude Code: runs only `claude --version` and `claude auth status`, prints the state and field names, never the values          | Every line it prints        |
| 6   | `node scripts/claude-probe.js --yes-use-my-subscription`          | One real, harmless Claude request with SkyFall's exact flags, with a small picture of four coloured squares over stdin. Uses a little of your subscription | The lines named below       |
| 7   | `node scripts/claude-probe.js --yes-use-my-subscription --text`   | The same request without the picture. Run it if line 6 ends with an error, or always if you don't mind a second request                                    | The lines named below       |
| 8   | Manual check: "Connect Claude"                                    | How `claude auth login` behaves when SkyFall starts it without a terminal. Steps below                                                                     | What you saw at each step   |
| 9   | Manual check: the program in front while Windows Security is open | The exclusion list names `securityhealthui.exe` and `sechealthui.exe` for Windows Security, but which one is in front is unconfirmed. Steps below          | The program names it prints |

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
