---
name: Song finder
version: 1.0.0
description: Types a song or artist into Spotify search.
apps: spotify.exe
tools: desktop.open, desktop.wait, desktop.press, desktop.type
parameters: query
---

```procedure
open spotify
wait
press primary+k
wait
type {{query}}
```
