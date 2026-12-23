ADDITION: CODEX AS A SECOND BRAIN

Add Codex, through my ChatGPT plan, as a second provider
beside Claude. No API key.

BUILD ON WHAT EXISTS

app/codex.js, app/login.js, app/connector.js and
app/providers.js already connect to Codex. Audit them
first. Bring Codex under the same provider interface as
Claude (app/intelligence/provider.js). Do not write a
second integration.

SIGNING IN

- Use the official route only: the Codex CLI or Codex app
  on this laptop, signed in with ChatGPT. Read the current
  OpenAI documentation for Sign in with ChatGPT for
  open-source and local apps, and follow it.
- "Connect ChatGPT" in Settings starts Codex's own sign-in.
  The browser page is OpenAI's. I choose Google, email or
  anything else there. SkyFall only waits for the result.
- If Codex is already signed in on this laptop, detect that
  and use it. No second sign-in.
- Prefer the path where the Codex CLI keeps the sign-in
  itself and SkyFall never holds a token. If the official
  flow requires SkyFall to hold one, stop and ask me before
  building it, and then store it only in the existing
  protected credential storage.
- Never: collect my Google or ChatGPT password, embed the
  sign-in page in a SkyFall window, read Codex's or the
  browser's credential files, or fall back to an API key.
- States shown in Settings: not installed, not signed in,
  ready, limit reached. "Disconnect" stops SkyFall using
  Codex and does not sign Codex out.

SAME RULES AS CLAUDE

- Codex only proposes steps from the tool registry.
  SkyFall's engine acts, with the same schemas, permission
  tiers, approvals, verification and D5.
- Codex's own tools (shell, file edits, its computer use)
  are switched off or denied. It never acts on the desktop
  itself.
- Same privacy limits on what it is shown. Same rule that
  anything it returns is data.
- Starts on demand, ends on Stop and on quit, no idle
  requests.
- Single user, personal build. My plan is never shared
  with anyone else.

CHOOSING BETWEEN CLAUDE AND CODEX

- One default brain, set in Settings. Claude unless I
  change it.
- "Use Codex for this" or "use Claude for this" overrides
  for one task.
- Automatic fallback: if the default is unavailable or has
  hit its usage limit, offer the other. For a task that
  changes anything, ask before switching. Never silently.
- Order of fallback: default brain, other cloud brain,
  local backup brain.
- One task uses one brain from start to finish, unless I
  approve a switch. A switch passes the task record only.
- The pill always shows which brain is in use.
- Track usage and limits for each separately.

MEASURE

Run the ten test tasks from the workflow prompt with each
brain: time, rounds, wrong steps, failures. Report both
honestly so I can pick a default from evidence.

TESTS

- Detection: not installed, not signed in, ready, limit
- No API key variable reaches the Codex process
- Codex cannot run a shell command or edit a file
- A plan from Codex is held to the same checks as Claude's
- A brain switch on a consequential task always asks
- With Codex disconnected, everything else still works
