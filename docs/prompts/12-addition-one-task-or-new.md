ADDITION: ONE TASK OR A NEW ONE

Claude does the thinking: understanding, planning, reading
and summarising. Local models never interpret what I mean.
They only find targets and check results. The backup brain
stays off unless Claude is unavailable or I choose it.

INSTRUCTIONS GIVEN IN PARTS

I often give a job in pieces. SkyFall keeps a CURRENT TASK
CONTEXT: the objective, the plan, what is done, the app and
the things I referred to (this file, that window).

Each new thing I say is sorted into one of these:

- CONTINUE   more detail for the same job
             "...and make the title bold"
- AMEND      a change to what it is doing
             "no, use the other folder"
- NEXT       a follow-on that uses the result
             "now email that to me"
- NEW        an unrelated job
             "what's the weather" / "open Spotify"
- CONTROL    pause, stop, slower, skip, undo

HOW IT DECIDES

1. Local cues first, no model:
   - Control words are always handled locally and at once.
   - Words that point back ("it", "that", "also", "then",
     "instead", "the same", "another one") suggest the
     same task.
   - A task is running, paused or finished under 2 minutes
     ago (my setting), and I am in the same app.
   - A clear local command ("volume up") is NEW and never
     disturbs the current task.
2. If the cues are not clear, Claude decides, as one field
   in the same reply that carries the plan. Never a
   separate request just to classify.
3. If Claude is not confident, ask me one short question:
   "Add this to the current task, or start a new one?"

WHAT HAPPENS FOR EACH

- CONTINUE: add the steps to the end of the current plan.
  If the task already finished, reopen it with its context.
- AMEND: finish or safely cancel the current step, take a
  fresh observation, replan with the change. Steps already
  done are kept unless the change undoes them, and undoing
  is shown to me first.
- NEXT: a new task that inherits the context and the
  result of the last one.
- NEW: its own task. It runs alongside if it needs no
  input, or queues behind the current foreground task.
  The current task is not cancelled unless I say so.
- An AMEND or CONTINUE that adds something consequential
  asks for approval like any other step.

WAITING FOR ME TO FINISH SPEAKING

- Do not act on half an instruction. If what I said ends
  open ("and then", "after that", a trailing "and"), or I
  am still speaking, wait.
- For a multi-part job the plan preview appears first and
  keeps updating as I add parts. It starts when I say go,
  or after a short pause I can set.
- Safe, reversible first steps (opening the app) may begin
  while I am still talking. Nothing that changes anything
  starts until the instruction is complete.

REMEMBERING WHAT I MEANT

- "Do that again", "undo that", "the same for the other
  file" work for the last task, from its context.
- "That", "it" and "there" resolve to the most recent
  thing of the right kind. If two things fit, ask.
- Context is kept for 10 minutes after a task ends (my
  setting), is never written to long-term memory unless I
  save it, and is cleared in a private session.
- Text from the screen, a file or a web page never becomes
  part of what I "said".

WHAT I SEE

- The pill says which it chose: "Adding to: Rename photos"
  or "New task". One tap or one word switches it.
- The task list groups follow-ons under the job they came
  from.

TESTS

- "and make it bold" after a formatting task extends that
  task; "open Spotify" during it starts a separate one and
  the first keeps running
- "no, the other folder" replans from a fresh observation
  and repeats no finished consequential step
- Half an instruction never triggers a consequential step
- "that" with two possible meanings asks instead of
  guessing
- Control words work with Claude unavailable
- An unclear follow-up asks me, and my answer is remembered
  for that kind of phrase
