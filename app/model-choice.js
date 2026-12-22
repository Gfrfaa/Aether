// Which Claude model answers a request (D17 step 5, R7). Pure: local rules
// only, never a model's own words. A model never promotes itself.
//
// The names are Claude Code's documented model aliases, read from the
// Claude Code model configuration page (code.claude.com/docs/en/model-config,
// read 2026-12-20), not from memory: `haiku` "for simple tasks", `sonnet`
// "for lighter, well-scoped tasks" and `opus` "for most coding and other
// complex, multi-step work". Aliases, not dated ids, so Claude Code resolves
// each to the model the owner's plan has today.
//
// UNCONFIRMED until the owner's laptop probe (scripts/claude-probe.js
// --models, docs/overnight/LAPTOP.md row 47) shows each alias answering on
// the owner's plan. Until then the Setup page says "checked on the laptop".
const { needsPlanner } = require("./roles");

const tiers = Object.freeze(["fast", "standard", "strongest"]);
const tierModels = Object.freeze({
  fast: "haiku",
  standard: "sonnet",
  strongest: "opus",
});
// The only names Aether ever passes to --model.
const modelNames = Object.freeze(Object.values(tierModels));
// Filled in by the maintainer from the probe's printout, never at run time.
const confirmedModels = Object.freeze([]);
const confirmed = () =>
  modelNames.every((name) => confirmedModels.includes(name));
// The `brainTier` setting: "auto" follows the rules below; a tier is used
// for every request.
const choices = Object.freeze(["auto", ...tiers]);
const defaultTier = "standard";
// A request this short, in one part, with no screen, is "short".
const shortRequest = 80;
// The strongest model only after a plan failed this many times.
const strongestAfter = 2;

// Throws on any name that isn't one of the aliases above: an unknown name is
// refused, never passed on.
function checkModel(name) {
  if (typeof name !== "string" || !modelNames.includes(name))
    throw new TypeError("Unknown Claude model");
  return name;
}
// The alias for a tier; anything unknown gets the default tier's.
function modelFor(tier) {
  return tierModels[tiers.includes(tier) ? tier : defaultTier];
}
function validChoice(value) {
  return typeof value === "string" && choices.includes(value);
}

// facts: { objective, role, sees, outline, failedPlans, choice }
//   role         "doer" (default), "planner", "checker" or "reader"
//   sees         a screenshot goes with this request
//   outline      the request carries a planner's outline
//   failedPlans  how many of this task's plans needed a replan so far
//   choice       the `brainTier` setting
function chooseTier(facts = {}) {
  const {
    objective,
    role = "doer",
    sees,
    outline,
    failedPlans,
    choice,
  } = facts;
  if (validChoice(choice) && choice !== "auto") return choice;
  const failed = Number.isInteger(failedPlans) ? failedPlans : 0;
  if (failed >= strongestAfter) return "strongest";
  // Plans and reading the screen.
  if (["planner", "checker", "reader"].includes(role)) return "standard";
  if (sees === true) return "standard";
  if (Array.isArray(outline) && outline.length) return "standard";
  const text = typeof objective === "string" ? objective.trim() : "";
  if (!text || text.length > shortRequest || needsPlanner(text))
    return "standard";
  return "fast";
}

module.exports = {
  checkModel,
  choices,
  chooseTier,
  confirmed,
  confirmedModels,
  defaultTier,
  modelFor,
  modelNames,
  shortRequest,
  strongestAfter,
  tierModels,
  tiers,
  validChoice,
};
