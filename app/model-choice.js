// The effort modes (D29, PRODUCT.md TIER-1 to TIER-4): which Claude model
// answers and how hard it thinks. The person picks one: Quick, Normal or
// Smart. Pure: local rules only, never a model's own words.
//
// What Claude Code's documentation says (read 2026-12-22, not from memory):
//   - Model configuration page (code.claude.com/docs/en/model-config):
//     `sonnet` "suits lighter, well-scoped tasks" and `opus` is "the
//     recommended starting point for most coding and other complex,
//     multi-step work". Aliases, not dated ids, so Claude Code resolves each
//     to the model the owner's plan has today. Effort levels are low, medium,
//     high, xhigh and max; medium is the default of Opus 5.5 and Sonnet 5.5
//     and later. A level the model doesn't have runs as the highest one it
//     has below it.
//   - CLI reference (code.claude.com/docs/en/cli-reference): `--effort` sets
//     the effort level for the current session, overrides the saved effort
//     settings and doesn't persist.
//   - Environment variables page (code.claude.com/docs/en/env-vars):
//     CLAUDE_CODE_EFFORT_LEVEL takes precedence over `--effort`, so
//     claude-code.js never passes it on.
//
// UNCONFIRMED until the owner's laptop probe (scripts/claude-probe.js
// --tier, docs/overnight/LAPTOP.md row 47) shows each alias answering on
// the owner's plan. Until then the Setup page says "checked on the laptop".

// The names in the saved file. The person sees Quick, Normal and Smart.
const tiers = Object.freeze(["fast", "standard", "strongest"]);
const modes = Object.freeze({
  fast: Object.freeze({ name: "Quick", model: "sonnet", effort: "low" }),
  standard: Object.freeze({ name: "Normal", model: "opus", effort: "medium" }),
  strongest: Object.freeze({ name: "Smart", model: "opus", effort: "high" }),
});
const tierModels = Object.freeze(
  Object.fromEntries(tiers.map((tier) => [tier, modes[tier].model])),
);
// The only words Aether ever passes to --model and --effort.
const modelNames = Object.freeze([...new Set(Object.values(tierModels))]);
const effortNames = Object.freeze(tiers.map((tier) => modes[tier].effort));
// Filled in by the maintainer from the probe's printout, never at run time.
const confirmedModels = Object.freeze([]);
const confirmed = () =>
  modelNames.every((name) => confirmedModels.includes(name));
// The `brainTier` setting. "auto", from before the modes, means Normal.
const choices = Object.freeze(["auto", ...tiers]);
const defaultTier = "standard";
// Smart, whatever the mode, only after a plan failed this many times.
const strongestAfter = 2;

// Throws on any name that isn't one of the words above: an unknown name is
// refused, never passed on.
function checkModel(name) {
  if (typeof name !== "string" || !modelNames.includes(name))
    throw new TypeError("Unknown Claude model");
  return name;
}
function checkEffort(name) {
  if (typeof name !== "string" || !effortNames.includes(name))
    throw new TypeError("Unknown effort level");
  return name;
}
// Anything unknown, unset or "auto" is Normal.
const known = (tier) => (tiers.includes(tier) ? tier : defaultTier);
const modelFor = (tier) => modes[known(tier)].model;
const effortFor = (tier) => modes[known(tier)].effort;
// A search answers from what it finds, so it thinks one level less: each search
// is a round of thinking of its own, and that is where its time goes (L7).
const searchEffortFor = (tier) =>
  effortNames[Math.max(0, tiers.indexOf(known(tier)) - 1)];
const modeName = (tier) => modes[known(tier)].name;
function validChoice(value) {
  return typeof value === "string" && choices.includes(value);
}

// choice: the `brainTier` setting. failedPlans: how many of this task's plans
// needed a replan so far.
function chooseTier({ choice, failedPlans = 0 } = {}) {
  return failedPlans >= strongestAfter ? "strongest" : known(choice);
}

// The person's own words, typed or said: “effort quick”, “effort normal”,
// “effort smart”, or “effort” to hear the present one ({}). Only these whole
// forms, with the punctuation the speech model may add; else null.
function effortCommand(text) {
  if (typeof text !== "string") return null;
  const said = /^effort(?:[:,]?\s+(quick|normal|smart))?[.!?]?$/i.exec(
    text.trim(),
  );
  if (!said) return null;
  const word = said[1]?.toLowerCase();
  return word
    ? { tier: tiers.find((tier) => modes[tier].name.toLowerCase() === word) }
    : {};
}

module.exports = {
  checkEffort,
  checkModel,
  choices,
  chooseTier,
  confirmed,
  confirmedModels,
  defaultTier,
  effortCommand,
  effortFor,
  effortNames,
  modeName,
  modelFor,
  modelNames,
  searchEffortFor,
  strongestAfter,
  tierModels,
  tiers,
  validChoice,
};
