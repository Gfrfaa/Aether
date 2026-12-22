---
name: Google search
version: 1.0.0
description: Searches Google in a new Chrome tab.
apps: chrome.exe
tools: desktop.open, desktop.wait, desktop.press, desktop.type
parameters: query
---

```procedure
open chrome
wait
press primary+t
type {{query}}
press enter
```
