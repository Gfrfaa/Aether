# DM2a mutation proof

DM2a (`1f57746`) was built before its tests. On 2026-12-20 each rule DEVICE-8 to DEVICE-14 was broken on purpose, one change at a time, and `test/device-change.test.js`, `test/device-changes.test.js` and `test/device-change-wiring.test.js` were run against the break, then the code was put back. The runner is a throwaway script that replaces one exact string, runs the three files with Node 24 and restores the file; nothing was committed broken.

First run: 39 mutations, 28 killed, 11 survived. The tests added for the survivors are marked "Mutation proof" in the two test files. The only code change is a `registry` option on `createChanges()` (default: the app's own) so a test can hand in a registry that mis-tiers a tool. Second run: 38 killed, one survived (11d), which DM2b closes.

| #   | Rule      | Break                                         | First run | After the new tests                                                                        | Caught by                                                                                |
| --- | --------- | --------------------------------------------- | --------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| 8a  | DEVICE-8  | set_volume registered at tier 2               | killed    | killed                                                                                     | set volume to 40 changes it here, with no AI request and no input                        |
| 8b  | DEVICE-8  | level range 0..101 in registry                | killed    | killed                                                                                     | the Tier 1 tools are registered with tier 1, lane background and typed inputs            |
| 8c  | DEVICE-8  | lock runs in background lane                  | killed    | killed                                                                                     | the Tier 1 tools are registered with tier 1, lane background and typed inputs            |
| 8d  | DEVICE-8  | helper line accepts level 101                 | killed    | killed                                                                                     | only the fixed kinds with one typed value are ever sent                                  |
| 8e  | DEVICE-8  | helper line accepts extra keys                | killed    | killed                                                                                     | only the fixed kinds with one typed value are ever sent                                  |
| 8f  | DEVICE-8  | script writes the registry                    | killed    | killed                                                                                     | the change script is constant, checks requests itself and uses supported interfaces only |
| 8g  | DEVICE-8  | script's own request check accepts any kind   | survived  | killed                                                                                     | the script's own request check holds exactly the fixed kinds                             |
| 8h  | DEVICE-8  | script request length cap removed             | killed    | killed                                                                                     | the change script is constant, checks requests itself and uses supported interfaces only |
| 8i  | DEVICE-8  | a non-tier-1 tool runs through changes.run    | survived  | killed                                                                                     | a tool the registry doesn't call tier 1, or a page off the fixed list, never runs        |
| 9a  | DEVICE-9  | AI change never asks                          | killed    | killed                                                                                     | Q8: own words run, an AI's change in a task that read outside text asks once             |
| 9b  | DEVICE-9  | truthy approval approves                      | killed    | killed                                                                                     | Q8: own words run, an AI's change in a task that read outside text asks once             |
| 9c  | DEVICE-9  | unknown reading counts as clean               | killed    | killed                                                                                     | Q8: own words run, an AI's change in a task that read outside text asks once             |
| 9d  | DEVICE-9  | own words wired as model                      | killed    | killed                                                                                     | set volume to 40 changes it here, with no AI request and no input                        |
| 9e  | DEVICE-9  | undo skips the question                       | killed    | killed                                                                                     | set volume to 40 changes it here, with no AI request and no input                        |
| 10a | DEVICE-10 | spoken value from the request, not Windows    | survived  | killed                                                                                     | the values said and kept for undo are the ones Windows read back                         |
| 10b | DEVICE-10 | undo keeps the asked value, not the read-back | survived  | killed                                                                                     | the values said and kept for undo are the ones Windows read back                         |
| 10c | DEVICE-10 | script skips the read-back                    | survived  | killed                                                                                     | the script reads before, skips a value already as asked and reads back after             |
| 10d | DEVICE-10 | script changes a value already as asked       | survived  | killed                                                                                     | the script reads before, skips a value already as asked and reads back after             |
| 10e | DEVICE-10 | a failed change is retried                    | killed    | killed                                                                                     | a change Windows doesn't make is reported once and not retried                           |
| 10f | DEVICE-10 | done without an after value accepted          | killed    | killed                                                                                     | replies are checked, bounded and copied                                                  |
| 11a | DEVICE-11 | journal keeps values                          | killed    | killed                                                                                     | set volume to 40 changes it here, with no AI request and no input                        |
| 11b | DEVICE-11 | close keeps the last change                   | killed    | killed                                                                                     | close forgets the last change and ends the helper                                        |
| 11c | DEVICE-11 | stop doesn't end the change helper            | killed    | killed                                                                                     | off Windows nothing changes, and the stop and quit end the change helper                 |
| 11d | DEVICE-11 | a throwing journal breaks the change          | survived  | survived: fixed by DM2b (S5 write-ahead entry), see below                                  |                                                                                          |
| 11e | DEVICE-11 | no journal entry written                      | killed    | killed                                                                                     | set volume to 40 changes it here, with no AI request and no input                        |
| 12a | DEVICE-12 | a security page on the list                   | killed    | killed                                                                                     | settings without a supported interface open their page, never a registry write           |
| 12b | DEVICE-12 | page lookup inherits prototype names          | killed    | killed                                                                                     | settings without a supported interface open their page, never a registry write           |
| 12c | DEVICE-12 | page uri from free text                       | survived  | killed                                                                                     | a tool the registry doesn't call tier 1, or a page off the fixed list, never runs        |
| 12d | DEVICE-12 | unsupported setting not said                  | killed    | killed                                                                                     | night light opens its Settings page and changes nothing itself                           |
| 13a | DEVICE-13 | undo overwrites a value changed since         | killed    | killed                                                                                     | undo leaves a value someone changed since                                                |
| 13b | DEVICE-13 | lock gets an undo                             | killed    | killed                                                                                     | locking is said plainly, has no undo and a cancelled change sends nothing                |
| 13c | DEVICE-13 | undo can run twice                            | survived  | killed                                                                                     | undo runs once, then there is nothing to undo                                            |
| 13d | DEVICE-13 | undo skips reading the value now              | killed    | killed                                                                                     | undo restores the value Windows reported before                                          |
| 14a | DEVICE-14 | script ignores elevation                      | killed    | killed                                                                                     | the change script is constant, checks requests itself and uses supported interfaces only |
| 14b | DEVICE-14 | elevated counted as done                      | killed    | killed                                                                                     | the same value, a missing device and an elevated SkyFall change nothing                  |
| 14c | DEVICE-14 | elevation check fails open                    | survived  | killed                                                                                     | an elevation check that fails counts as elevated                                         |
| 14d | DEVICE-14 | quit doesn't end the change helper            | killed    | killed                                                                                     | off Windows nothing changes, and the stop and quit end the change helper                 |
| 14e | DEVICE-14 | change helper idles out after 10 minutes      | survived  | killed                                                                                     | the change helper leaves after a minute without a change                                 |
| 14f | DEVICE-14 | change helper starts ahead of time            | killed    | killed (the run hangs: the eager request takes the first answer, the change never settles) | the change helper leaves after a minute without a change                                 |

## What the survivors showed

- **8g, 10c, 10d, 14c** · The helper script's own checks (the kind lists, read before and read back, "already as asked", an elevation check that fails closed) were only matched loosely or not at all. A static test now pins each line and their order in `Invoke-Change`.
- **8i, 12c** · The tier check in `changes.run()` and the fixed page table were redundant with the registry, so breaking either alone changed nothing visible. A test now runs `createChanges()` with a registry that calls the volume tier 2 and lets `windowsdefender` through: both are still refused, nothing reaches the helper or Settings.
- **10a, 10b** · The fake helper always set exactly the asked value, so words and undo built from the request passed. The fake now steps a value (asked 41, Windows reports 40); the words and undo follow Windows.
- **13c** · "Undo once" passed for the wrong reason (the second undo saw a changed value). The test now asserts "There’s no change of SkyFall’s to undo."
- **14e** · No test held the change helper's one-minute idle exit. One does now, with mocked timers.
- **11d** · A journal that throws was swallowed after the change. DM2b makes the journal write-ahead (08-plan S5): the "intended" entry is written before the change and a failure there changes nothing; see `test/device-journal.test.js`.

Windows: none of this ran on Windows. The one Windows-only test (the real helper on a runner) is skipped on Linux.


## DM2b and DM3, after their tests were written first

The same runner, 16 breaks of the new rules (DEVICE-9, 11, 15 to 18) against the DM2b and DM3 test files. 15 were caught. 9g is equivalent: `checkDevice()` first requires the tool to be in the Tier 1 table, so dropping its tier check changes nothing reachable; it stays as a second guard.

| #   | Rule | Break | Result | Caught by |
| --- | ---- | ----- | ------ | --------- |
| 15a | DEVICE-15 | a truthy answer keeps the display | killed | keep-or-revert: no question, a failed question and a stop all put the display back |
| 15b | DEVICE-15 | a stop keeps the display | killed | keep-or-revert: no question, a failed question and a stop all put the display back |
| 15c | DEVICE-15 | kept before the person keeps it | killed | keep-or-revert: a new resolution is put back unless the person keeps it within 15 seconds |
| 9f | DEVICE-9 | an AI's network connect asks only when tainted | killed | Q8: an AI's network connect always asks, and its name is shown as data |
| 11f | DEVICE-11 | a journal that fails ahead still changes | killed | a journal that can't be written ahead changes nothing |
| 16a | DEVICE-16 | a plan runs without approval | killed | closing an app is a frozen plan: the approval window's id, once, within 60 seconds |
| 16b | DEVICE-16 | a plan runs twice | killed | closing an app is a frozen plan: the approval window's id, once, within 60 seconds |
| 16c | DEVICE-16 | a plan never expires | killed | closing an app is a frozen plan: the approval window's id, once, within 60 seconds |
| 17a | DEVICE-17 | a noAllow tool can be allowed | killed | the allow switch skips the question for your own words, never for a noAllow tool |
| 17b | DEVICE-17 | the allow switch works for an AI | killed | the allow switch skips the question only for the person's own words and never for a noAllow tool |
| 18a | DEVICE-18 | Tier 2 helper ignores elevation | killed | the Tier 2 script is constant, checks requests itself and uses supported interfaces only |
| 18b | DEVICE-18 | process identity not rechecked | killed | the Tier 2 script is constant, checks requests itself and uses supported interfaces only |
| 18c | DEVICE-18 | an app path can come back | killed | replies are checked, bounded and copied; no path ever comes back |
| 9g | DEVICE-9 | Claude may propose a Tier 2 or read tool | survived: equivalent (the tool must already be in the Tier 1 table) |  |
| 9h | DEVICE-9 | an AI's change reported as untainted after seeing the screen | killed | the client hands one device change to SkyFall and says only SkyFall's words |
| 9i | DEVICE-9 | main treats an unknown taint as clean | killed | an AI's device change in a task that saw the screen asks first, and a no changes nothing |
