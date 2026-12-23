---
name: Cursor prompt
version: 1.0.0
description: Types a prompt into the Cursor panel for you to send. It goes to Cursor's search box first, so its chat shortcut opens the chat and never closes it.
apps: cursor.exe
tools: desktop.open, desktop.wait, desktop.press, desktop.type
parameters: query
---

```procedure
open cursor
wait
press primary+shift+f
wait
press primary+i
wait
type {{query}}
```
