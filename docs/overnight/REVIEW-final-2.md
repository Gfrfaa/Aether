# Review · final pass 2 (what final review 1 skipped)

Reviewer: Claude/Fable, 2026-12-20. Review only: no app code was changed. Head read: `ea3a59d` on `claude/clever-bell-vd6zqr`. Windows 11 only. Step 2 of `docs/prompts/15-prove-then-finish.md`.

**PARTIAL, work in progress.** This file was pushed part-way through the time box. Findings so far, in short; the full text follows in the next commit.

- High: a model's click can land on the Settings window when it is open but doesn't have the keyboard (`app/visibility.js:12-27` parks only the bar; `app/settings-host.js`; `app/main.js:1905` `set`). One click on "Never" on the Ask page turns every review off.
- Medium: `openLink` opens any https address, and the bar turns every https address in a model's reply into a link (`app/bar.js:334-352`, `app/main.js:2012-2017`).
- Medium: SECURITY.md leans on `isTrusted` as if it stopped SkyFall's own input; it doesn't.
- Low: several, listed in the final file.

Read so far: `app/intelligence/claude-code.js` (arguments, environment, init guard, round, sign-in), `claude-prompt.js`, `claude-client.js`, `app/roles.js`, `app/notify.js`, `app/stored-data.js`, `app/suggest-wiring.js`, `app/setup-items.js`, `app/settings-host.js`, `app/settings-preload.js`, `app/settings-page*.js`, `app/checkpoint.js` (first half), `app/device/screen.js`, parts of `app/bar.js`, `app/suggest.js`, `app/task.js`, `app/settings.js`.
