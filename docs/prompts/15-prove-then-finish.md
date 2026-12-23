# 15 · Prove what is built, then finish

Saved as the owner wrote it, 2026-12-20. No new features until steps 1 to 7 are done.

NEXT: PROVE WHAT IS BUILT, THEN FINISH

No new features until steps 1 to 7 are done. Save this in
docs/prompts/ with the next free number.

MY ANSWERS TO THE OPEN QUESTIONS

- Local backup model: the standard Qwen 4 35B-A3B. Not an
  abliterated or other modified build.
- Magnitude: yes, as the local model runtime. Use its
  native Windows installer. Confirm on my laptop that it
  accepts image input before relying on it.
- Q3, Q28 and the Windows Update and scan question: keep
  the current defaults.
- Q27: keep what is built. Build no new role until I answer.

1. FINISH THE REVIEW FIXES
   Land the 2 high and 4 medium fixes from final review 1,
   with tests.

2. REVIEW WHAT WAS NOT COVERED
   A fresh reviewer covers the parts the final review
   skipped: the bar, the settings pages, suggestions and
   the Claude client files. Fix what it finds.

3. A GREEN WINDOWS RUN ON THE REAL HEAD
   CI cancels older runs when a new push arrives, so recent
   heads were never fully tested. Stop pushing until the
   Windows run for the current head finishes, or change the
   workflow so the final run is not cancelled. Every report
   names the exact commit its CI result belongs to.

4. SAY WHAT IS REAL
   One table in the report, a row per feature, with columns:
   built, wired into the app, tested on Linux, tested on
   Windows CI, tested on my laptop, screen approved by me.
   Mark honestly. The memory module that nothing calls is
   "built, not wired". Drawn screens I have not approved
   are "not approved".

5. SCREENS FOR MY APPROVAL
   One page with a picture of every new screen and state
   that I have not approved, so I can say yes or no to each.

6. RENAME TO AETHER (D23)
   Only after step 3 is green. One reviewed series of
   commits. Keep the MIT licence, copyright notices and
   attribution. Existing settings and stored data must
   carry over. Run the full check again afterwards.

7. ONE UNSIGNED WINDOWS PACKAGE AND A LAPTOP KIT
   - Build the package in Windows CI and tell me exactly how
     to install and start it.
   - LAPTOP.md has too many rows to run in one go. Make a
     FIRST HOUR kit: one script and a short checklist, the
     riskiest things first:
       app starts, pill appears, glass renders
       emergency stop works
       Claude Code detected, one real Claude request
       UI Automation helper starts and reads a window
       one Tier 1 change (volume, brightness) and its undo
       a Windows notification
       start and stop a recording
       the Device screen shows real numbers
       idle CPU and memory after 5 minutes
   - It writes one results file I can send back, with
     pass, fail or skipped for each, and the error text.
   - Everything else in LAPTOP.md becomes a second pass.

8. WHEN MY LAPTOP RESULTS COME BACK
   Fix every failure before building anything new. Do not
   mark a Windows feature as working until its laptop row
   passed.

9. THEN BUILD WHAT IS LEFT, IN THIS ORDER
   I will send a prompt for each group. Do not start a
   group before its prompt arrives.
   a. The router, sorting what I say, batched-plan polish
   b. Warm Claude process, model choice, look-ahead
   c. OCR, then watch mode
   d. Health check, DM9, Tier 3 admin operations
   e. Wire the memory module in; the researcher role
   f. Codex as a second brain
   g. Local vision model through Magnitude, then the
      backup brain
   h. The MCP client
   i. Phase 10: performance and packaging

REPORT

After step 7, one written report: the table from step 4,
test counts with the commit they ran on, the comparison
with Opensky, what is waiting on me, and the first-hour
kit. Never mark anything passed that was not run.

## Notes added by Claude

- These answers replace the earlier defaults for the backup model and Magnitude (the Magnitude dependency is now allowed; confirm image input on the laptop first). Q3, Q28, the Windows Update and scan question and Q27 stay at their defaults.
- Steps 6 and 7 wait for step 3. Groups 9a to 9i each wait for their own prompt.
