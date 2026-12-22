---
name: WhatsApp find
version: 1.0.0
description: Types a name into WhatsApp search. Sends nothing.
apps: whatsapp.root.exe
tools: desktop.open, desktop.wait, desktop.press, desktop.type
parameters: query
---

```procedure
open whatsapp
wait
press primary+f
wait
type {{query}}
```
