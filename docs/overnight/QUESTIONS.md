# Questions waiting for the owner

Each entry gives the options, a recommendation and the safe, reversible choice taken meanwhile.

## Q1 · How Claude gets the screenshot and returns steps

**Background.** The docs don't describe the stdin format of `claude -p --input-format stream-json`, or whether it accepts an image.

**Options.**

- (a) No tools: Claude returns JSON steps via `--json-schema`, and the image goes over stdin stream-json.
- (b) An MCP server run by SkyFall that exposes a `desktop` tool and a `screenshot` tool.

**Recommendation.** (a). It has the smallest surface and gives Claude no tools at all.

**Taken meanwhile.** (a), with a text-only fallback that says Claude could not see the screen. `scripts/claude-probe.js` on your laptop will confirm the image path.

## Q2 · `--bare` may become the default for `claude -p`

**Background.** The docs say it will, and bare mode ignores the subscription sign-in. No opt-out is documented.

**Taken meanwhile.** SkyFall never passes `--bare`, strips `CLAUDE_CODE_SIMPLE`, and stops with a plain message if a run isn't on the subscription. If the default changes, Claude requests will stop working rather than bill an API key. Nothing needs deciding now.

