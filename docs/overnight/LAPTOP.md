# Things to run on the Windows laptop

Run these from the repository folder with Node 24. Send back the files or output named.

| # | Command | Why | Send back |
| --- | --- | --- | --- |
| 1 | `npm ci --ignore-scripts` then `npm run check` | Test baseline on Windows 11 | The last 10 lines |
| 2 | `npm run smoke` | Real-app smoke test | Pass or fail, and any error |
| 3 | `npm run bench -- --out bench.json` | CPU, memory and GPU per state. Keep an empty Notepad in front: it sends "scroll down" and "scroll up" | `bench.json` |
| 4 | `npm run bench -- --setup --out bench-setup.json` | Cost of the first-run setup window | `bench-setup.json` |
