# SKYFALL — PHASE 1
## Core architecture, performance and desktop intelligence

The Phase 0 architectural review is complete.

Proceed with Phase 1 implementation using the existing
SkyFall repository and the following revised requirements.

Do not start from scratch. Build upon the existing OpenSky
0.9.2 architecture and preserve its MIT attribution.

SkyFall is a Windows-first, intelligent desktop assistant
inspired by Skydive and JARVIS.

Our highest priorities are:
1. Low latency
2. Reliable desktop execution
3. Minimal resource consumption
4. Intelligent task handling
5. User control and privacy
6. Extensible architecture

## 01 — ARCHITECTURAL DECISIONS

D3 — APPROVED
The first intelligence provider is Claude, reached through
the Claude Code installation already signed in on this
laptop. See section 02.
Maintain a provider-independent architecture so other
providers can be added later.

D4 — DEFERRED
Do not implement model-specific routing yet.

D5 — APPROVED WITH MODIFICATIONS
Never automatically replay clicks, typing or other
potentially consequential actions.

Recovery requires fresh observation and verification.
Prevent duplicate actions even when replanning.

D6 — APPROVED
Measure performance before implementing optimisations.

D7 — REMOVED
No API key requirement.
No new credential collection.
No mandatory account setup.
SkyFall never sees, stores or transmits Claude credentials.
Sign-in is owned entirely by Claude Code (section 02).

Update DECISIONS.md accordingly.

## 02 — AUTHENTICATION AND AI INTEGRATION

SkyFall uses my own Claude subscription through the
official Claude Code installation on this laptop.

SkyFall does not have its own login.
It does not ask for an API key.
It does not handle any Claude credential.

HOW IT CONNECTS

- Use the official Claude Agent SDK for TypeScript
  (@anthropic-ai/claude-agent-sdk), or the `claude` CLI in
  non-interactive mode (`claude -p` with JSON streaming
  output), whichever fits the repository better.
- Both rely on the sign-in that Claude Code already holds.
  Authentication is whatever `claude` reports locally.
- Do not use `--bare` mode. It skips the subscription
  sign-in and demands an API key.
- Ensure ANTHROPIC_API_KEY is not set in the environment
  SkyFall passes to the child process, so usage never
  silently falls back to API billing.
- Before writing code, read the current Claude Code and
  Agent SDK documentation at code.claude.com/docs and
  follow it over any assumption in this prompt.

SIGN-IN FLOW

- On startup and on demand, detect:
  1. Claude Code is not installed
  2. Claude Code is installed but not signed in
  3. Claude Code is signed in and ready
- If not signed in, show a "Connect Claude" button that
  starts Claude Code's own login (`claude auth login` or
  the current documented equivalent). The browser sign-in
  page belongs to Anthropic. SkyFall only waits for the
  result.
- If not installed, show a short install instruction and
  a link to the official installer. Do not bundle or
  silently install it.
- Show the connection state in settings: connected,
  not signed in, not installed, or limit reached.
- Provide "Disconnect", which only tells SkyFall to stop
  using Claude. It must not log Claude Code out.

HARD RULES

- Never implement SkyFall's own OAuth flow against
  claude.ai.
- Never read, copy, parse or move Claude Code's credential
  files, keychain entries or tokens.
- Never embed a webview of claude.ai and never scrape or
  automate the Claude desktop app's window as a provider.
- Never proxy the subscription to any other user, device
  or service. This is a single-user, personal build.
- If SkyFall is ever distributed to other people, this
  provider must be replaced by one where each user brings
  their own API key. Record this in DECISIONS.md.

PROVIDER INTERFACE

Implement Claude behind the provider-independent interface
reserved in section 05, Level 3.

The interface must expose:

- Availability and sign-in status
- Start a request with streaming output
- Cancel a request (wired to the emergency stop)
- Structured errors: not installed, not signed in, usage
  limit reached, offline, timeout, process crashed

CONTROL AND SAFETY

- Claude proposes actions. SkyFall's own execution engine
  performs them. Every action still passes through
  SkyFall's permissions, approvals and verification.
- Run the Claude process with its built-in tools disabled
  or restricted to read-only. It must not run shell
  commands or edit files on its own. Never use
  permission-bypass flags.
- Expose SkyFall's desktop actions to Claude as a small,
  validated tool set, not as free-form shell access.
- Send screenshots only for the active task, and respect
  the sensitive application exclusions in section 07.
- Start the Claude process on demand and terminate it with
  SkyFall. No idle background inference.
- When Claude is unavailable for any reason, Level 1 and
  Level 2 commands keep working and the limitation is
  stated plainly.

MEASUREMENT

Add to the performance monitor: Claude process start time,
time to first streamed token, and total request time.



## 03 — PERFORMANCE ENGINE

Performance is a fundamental architectural requirement.

Create a lightweight internal performance monitoring
system that measures:

- Application startup time
- Command processing latency
- Time to first visible response
- Time to first desktop action
- Total task completion time
- CPU utilisation
- Private memory consumption
- GPU utilisation where available
- Event loop delays
- Screen capture latency
- Idle resource consumption

Record median, p95 and maximum measurements.

Keep diagnostics local and exclude sensitive information.

Target hardware:
- Windows 11
- Intel Core i7 13th Generation
- RTX 4060 Laptop GPU

Engineering targets:

Idle CPU                 <1%
Idle memory              <300 MB
Interface response       <50 ms
Local command dispatch   <50 ms
Emergency stop response  <100 ms
Interface rendering      60 FPS

Treat these as targets requiring measurement.

Do not claim successful optimisation without benchmarks.

## 04 — CORRECT THE PHASE 0 PERFORMANCE AUDIT

Independent source review identified several important
distinctions.

- The 200 ms active-window polling mechanism is Windows
  specific and cannot explain Linux idle measurements.

- The waveform already stops outside listening mode.

- The display capture implementation contains release
  mechanisms. Verify their actual lifecycle before
  attributing idle resource usage to capture.

- The original Linux baseline was measured during setup
  under software rendering.

Investigate each suspected bottleneck independently.

Benchmark the following states separately:

1. First-run setup
2. Normal idle
3. Hidden in system tray
4. Listening
5. Screen capture active
6. Executing desktop commands
7. Immediately after task completion
8. Extended idle after multiple tasks

Identify actual resource leaks and unnecessary work.

Optimise one bottleneck at a time and record before
and after measurements.

## 05 — LOW-LATENCY EXECUTION ENGINE

Preserve and expand the existing LocalCommands system.

Implement three execution levels.

LEVEL 1 — INSTANT LOCAL COMMANDS

- Open applications
- Switch windows
- Change volume
- Control media playback
- Scroll
- Minimise and maximise windows
- Open known folders
- Basic window management
- Cancel current task

These commands must work without remote inference,
internet connectivity or account setup.

LEVEL 2 — STRUCTURED LOCAL WORKFLOWS

- Multi-step application control
- Previously saved workflows
- Window arrangement
- File organisation with preview
- Repetitive approved operations

LEVEL 3 — INTELLIGENT TASKS

Reserve an extensible interface for future reasoning
capabilities.

If intelligence is unavailable, clearly describe the
limitation without blocking local commands.

Do not simulate intelligence or fabricate results.

## 06 — WINDOWS NATIVE AUTOMATION

Improve the existing Windows automation architecture.

Investigate the current PowerShell and C# compilation
overhead.

Evaluate a persistent, restricted Windows helper process
for UI Automation.

Requirements:

- Avoid recompiling C# for every query.
- Avoid starting PowerShell for every interaction.
- Use structured communication.
- Validate every request.
- Support cancellation and timeouts.
- Recover cleanly from helper crashes.
- Never expose unrestricted shell execution.
- Terminate helpers when no longer needed.

Expand UI Automation support for:

- Buttons
- Text fields
- Checkboxes
- Dropdown menus
- Tabs
- Lists
- Scrollable containers
- Window titles
- Enabled and disabled states
- Application focus
- Accessibility labels

Prefer semantic controls over screen coordinates.

Implement reliable fallback behaviour when accessibility
information is unavailable.

## 07 — SCREEN UNDERSTANDING

Improve desktop observation efficiency.

Implement:

- On-demand screen capture
- Region-based capture
- Frame deduplication
- Adaptive capture quality
- Multi-monitor coordinate mapping
- DPI scaling awareness
- Active-window detection
- Capture lifecycle management
- Sensitive application exclusions

Avoid processing unchanged screenshots unnecessarily.

Release display resources promptly when tasks finish.

Do not continuously record the desktop during idle.

## 08 — TASK EXECUTION AND VERIFICATION

Introduce structured task management.

Every task must contain:

- Unique task ID
- Original objective
- Execution status
- Current step
- Completed steps
- Expected outcome
- Observed outcome
- Cancellation signal
- Recovery budget
- Permission requirements

Supported task states:

CREATED
PLANNING
EXECUTING
WAITING_FOR_APPROVAL
VERIFYING
RECOVERING
PAUSED
COMPLETED
FAILED
CANCELLED

Implement semantic verification.

Examples:

Opening an application:
Verify the expected application window exists.

Typing text:
Verify the intended field received the expected content
where accessible and appropriate.

Saving a file:
Verify the intended file exists in the correct location.

Switching windows:
Verify the expected window is foreground.

Scrolling:
Verify the scroll position changed where available.

A pixel change alone is insufficient evidence that
the intended task succeeded.

## 09 — SELF-CORRECTION

Implement bounded recovery.

When an operation fails:

1. Capture a fresh observation.
2. Determine whether the expected outcome already occurred.
3. Identify the likely cause.
4. Select an alternative safe approach.
5. Revalidate permissions.
6. Execute only if duplicate effects are prevented.

Maximum two replans per step.

Maximum twenty reasoning rounds per task.

Never automatically repeat an uncertain consequential
operation.

Stop immediately if the user takes control.

## 10 — SECURITY AND STABILITY

Address the issues identified during Phase 0.

- Audit every Electron IPC handler.
- Validate sender identity and originating frame.
- Validate incoming payloads.
- Implement atomic configuration writes.
- Preserve existing credential protections.
- Maintain renderer sandboxing.
- Preserve existing approval mechanisms.
- Improve approval window test coverage.
- Prevent stale asynchronous responses from executing.
- Prevent overlapping desktop control sessions.

Implement a configurable global emergency stop.

Suggested default:
Ctrl + Shift + Escape is reserved by Windows, so choose
an alternative verified conflict-free shortcut.

The stop mechanism must:

- Cancel queued actions.
- Abort active requests.
- Stop microphone capture.
- Release screen capture.
- Cancel pending approvals.
- Release held input states.
- Prevent subsequent actions from cancelled tasks.
- Return the assistant to idle.

Keep the existing visible stop button.

## 11 — SKYFALL APPLICATION IDENTITY

Establish an independent SkyFall application identity.

Update:

- Application name
- Product metadata
- Window titles
- Tray identity
- Package identifiers
- Application data directory
- Installer metadata
- Relevant documentation

Preserve original copyright and attribution.

Disable upstream automatic update checks until SkyFall
has its own properly configured release infrastructure.

Do not disable signature verification.

Do not publish releases during this phase.

## 12 — MODULAR ARCHITECTURE

The existing main.js contains approximately 2,472 lines.

Gradually extract responsibilities into dedicated modules
where justified.

Suggested responsibilities:

- Task manager
- Execution engine
- Performance monitoring
- Windows automation
- Screen observation
- Action verification
- Permission management
- Application lifecycle
- Resource management

Follow existing repository conventions.

Avoid unnecessary abstraction and large rewrites.

Preserve backwards compatibility with working features.

Add regression tests before extracting critical logic.

## 13 — FUTURE INTERFACE PREPARATION

The eventual interface will use an Apple-inspired
floating glass pill.

Do not perform a full visual redesign during Phase 1.

Prepare a clean state interface supporting:

- Idle
- Listening
- Thinking
- Executing
- Speaking
- Awaiting approval
- Completed
- Error
- Paused

Separate presentation state from desktop execution.

Ensure Phase 2 can redesign the interface without
rewriting the execution engine.

## 14 — RESOURCE MANAGEMENT

Implement appropriate resource lifecycle policies.

IDLE:
Suspend unnecessary animation and processing.

ACTIVE:
Allocate resources required by the current task.

BACKGROUND:
Avoid interfering with foreground applications.

GAMING:
Provide an optional low-resource mode that minimises
background processing and suspends optional workloads.

Ensure that closing SkyFall terminates all owned helper
processes and releases allocated resources.

## 15 — TESTING REQUIREMENTS

Preserve all applicable existing tests.

Add coverage for:

- Emergency cancellation
- IPC sender validation
- Atomic settings writes
- Local command execution
- Duplicate action prevention
- Verification failures
- Resource cleanup
- Helper process failure
- Multiple monitor coordinates
- User takeover
- Offline operation
- Missing intelligence provider
- Claude Code not installed
- Claude Code installed but not signed in
- Claude usage limit reached
- Claude request cancelled by emergency stop
- No API key present in the child process environment
- Approval cancellation

Run the existing repository checks, smoke tests and
packaging checks.

Add Windows-specific integration tests where practical.

Do not remove existing tests to achieve a passing build.

## 16 — IMPLEMENTATION ORDER

Phase 1A
- Confirm latest Windows CI status.
- Correct inaccurate audit assumptions.
- Establish resource monitoring.
- Fix IPC validation.
- Implement atomic settings writes.
- Fix application identity and update behaviour.
- Implement emergency stop.
- Add the provider interface and Claude Code detection
  (installed / signed in / ready). No inference yet.

Phase 1B
- Connect Claude through the provider interface
  (section 02), including the Connect Claude flow.
- Improve local execution.
- Improve Windows automation.
- Introduce task state management.
- Implement semantic verification.
- Implement bounded recovery.

Phase 1C
- Improve screen capture efficiency.
- Implement multi-monitor support.
- Optimise measured bottlenecks.
- Prepare the interface state architecture.
- Complete regression testing.

Use separate, reviewable Git commits for each logical
change.

## 17 — REPORTING

After each subphase provide:

1. Executive summary
2. Changes implemented
3. Files modified
4. Architecture decisions
5. Actual test results
6. Before and after performance measurements
7. Outstanding issues
8. Known limitations
9. Git commit hashes
10. Next recommended actions

Update AUDIT.md, TASKS.md, ARCHITECTURE.md,
DECISIONS.md and ROADMAP.md as necessary.

## 18 — BEGIN

Start Phase 1A immediately.

Complete the actual implementation and applicable tests.

Do not stop after producing another planning document.

If a Windows laptop is unavailable, continue all
independent engineering work and prepare a simple
Windows benchmark script for later execution.

Do not build any login, token or credential handling
inside SkyFall. Sign-in belongs to Claude Code (section 02).

Do not introduce API keys or mandatory account setup.

Stop after Phase 1A for independent code review.
