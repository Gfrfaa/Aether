# First hour on the Windows laptop

One script, about 30 minutes, the riskiest things first. It writes one results file to send back. Everything else in [LAPTOP.md](overnight/LAPTOP.md) is the second pass.

## Install and start

### From a fresh clone

1. Install [Node.js 24](https://nodejs.org/) (the LTS Windows installer) and [Git for Windows](https://git-scm.com/download/win).
2. Open PowerShell and run:

   ```powershell
   git clone --branch claude/clever-bell-vd6zqr https://github.com/Gfrfaa/Aether.git
   cd Aether
   node scripts/check-lockfile.js
   npm ci --ignore-scripts
   npm start
   ```

   The first `npm start` downloads Electron once. The pill appears. Quit the app from its tray icon before you run the kit.

### From the CI-built package

Follow [INSTALL-WINDOWS.md](INSTALL-WINDOWS.md): download the **aether-windows-x64-unsigned** artifact from the green CI run for the commit you were given, check its SHA-256, then run the Setup file (SmartScreen: **More info**, then **Run anyway**) or unzip the portable copy.

The kit always tests the app in the clone, even if you also have the package. Quit the package before you run the kit.

## Run the kit

From the clone folder, with the app not running:

```powershell
node scripts/first-hour.js --yes-use-my-subscription
```

Or double-click `scripts\first-hour.cmd` (no Claude request then). Leave out `--yes-use-my-subscription` to skip the real Claude request. Even with it, the kit asks once more before sending.

For each check it prints what to do, then asks `y` (yes), `n` (no), `s` (skip) or `q` (stop the kit). Answer only what you saw. A check you skip, or one the kit never reached, is written as `skipped`, never `pass`.

The app runs with a fresh test profile, so your own settings are left alone. The kit types only `set volume to 30`, `undo that change`, `watch how I do this` and `device` into the pill.

## The checklist

| #   | Check                                   | What you do                                                                                                                                               |
| --- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | App starts, pill appears, glass renders | Say whether you see the pill. A striped background opens behind it: say whether the stripes show through it                                               |
| 2   | Emergency stop works                    | Press the keys it shows (normally Ctrl + Alt + Shift + S) and say whether the pill showed Stopped                                                         |
| 3   | Claude Code detected                    | Nothing. It runs `claude --version` and `claude auth status` only                                                                                         |
| 4   | One real Claude request                 | Say yes to send one small request. Skipped without `--yes-use-my-subscription`                                                                            |
| 5   | UI Automation helper reads a window     | Click the small test form within 5 seconds                                                                                                                |
| 6   | Volume change and its undo              | Open Settings > System > Sound. Watch the slider go to 30 and back                                                                                        |
| 7   | A Windows notification                  | Turn Do Not Disturb off. Say whether "First hour check" appeared                                                                                          |
| 8   | Start and stop a recording              | Click the test form, type a few letters, then press Stop in the pill                                                                                      |
| 9   | The Device screen shows real numbers    | Open Task Manager > Performance and compare                                                                                                               |
| 10  | Voice: five phrases                     | For each phrase shown, click the microphone in the pill, say it and wait for the reply. Then type what you really said (Enter if it was the phrase shown) |
| 11  | Idle CPU and memory after 5 minutes     | Close Task Manager and leave the computer alone. Target: CPU below 1%, memory below 300 MB                                                                |

The voice check uses the bundled Whisper model the app is set to (with a fresh profile, `base`). For each phrase it keeps the time from the end of your speech to the text and to the first spoken word, and the word error rate (WER) of what Whisper heard against the words you typed. The audio and the words are never kept or written: the words heard stay in the app's memory until they are compared, and the words you type pass through the kit's temporary control folder, which is deleted. The WER is only a number for comparing models and settings; no accuracy is claimed from it. If the pill can't listen with the fresh profile, the check fails with "Whisper heard 0 of 5 phrases": send it anyway.

To run some checks again: `node scripts/first-hour.js --only stop,notify`. The idle check's length: `--idle-minutes 5`.

## Send the results back

The kit ends by naming three files in the `results` folder:

- `first-hour-<time>.json`, the results
- `first-hour-<time>.txt`, the same in plain text
- `first-hour-<time>-pill.png`, the pill over the striped test background

Send all three. They hold pass, fail or skipped for each check, the error text, the app's version and commit, the Windows build, the CPU and the GPU. They hold no window title of yours, nothing you typed and no path outside the app's folder: the user name and home folder are replaced before anything is written. Open the `.txt` first if you want to check.

## If something goes wrong

- **The app doesn't start.** Check 1 fails with the error. The other app checks are skipped. Send the files anyway.
- **PowerShell is blocked.** The test form and the UI Automation helper need Windows PowerShell. Write down the message.
- **The kit hangs.** Press Ctrl+C. It still writes the results file with what it finished.

## Second pass

Once the first hour passes, run the rest of [LAPTOP.md](overnight/LAPTOP.md) in its own order. Its rows go deeper on the same features (voice, schedules, plans, roles, Tier 2) and need more time.
