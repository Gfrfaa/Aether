ADDITION: THINK AHEAD WHILE ACTING

- While the hands run the current batch of steps, the
  orchestrator may ask the brain to plan the next batch,
  using the state those steps are expected to produce.
- A look-ahead plan is only a draft. It is used only if
  every step of the current batch verified and the real
  screen matches the state the draft assumed. Otherwise it
  is thrown away and the brain plans from a fresh
  observation.
- A draft never runs early, never skips approval and never
  counts as a replan under D5.
- At most one look-ahead request per task at a time. It is
  cancelled the moment the task is paused, stopped or
  redirected.
- Do the same at the start: the moment my request is
  complete, send it to the brain and capture the window in
  parallel, not one after the other.
- Measure: gap between batches with and without look-ahead,
  and how often a draft was thrown away. If drafts are
  discarded more than half the time for a kind of task,
  switch look-ahead off for that kind.
