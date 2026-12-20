// How long the review window waits before its answer is no (ASK rules,
// DESIGN.md rule 4). 24 seconds, or a shorter whole wait from 5 to 24
// seconds for a question that must end sooner, such as a display setting to
// keep (DEVICE-15). Never longer, and anything else is the default. Pure.
const longest = 24000;
function reviewWait(wait) {
  return Number.isInteger(wait) && wait >= 5000 && wait <= longest
    ? wait
    : longest;
}
module.exports = { reviewWait };
