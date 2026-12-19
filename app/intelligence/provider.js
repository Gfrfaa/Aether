// The contract every intelligence provider meets, so the rest of SkyFall
// never depends on one company's tools. Level 1 and Level 2 commands (local
// commands and saved workflows) never go through a provider and keep working
// whatever its state.
//
// A provider is an object with:
//   id, name                       stable id and display name
//   status({ signal })             -> Promise<Status>, never throws
//   request(input, { signal, onText })
//                                  -> Promise<{ text }>, or throws ProviderError
//   cancel()                       ends any request in flight (emergency stop)
//   close()                        ends everything it started
//
// Status: { state, message, version?, detail? }, where state is one of
// `states` below. The message is plain words for the person.

const states = Object.freeze({
  ready: "ready",
  notInstalled: "notInstalled",
  notSignedIn: "notSignedIn",
  // Signed in, but not with the subscription SkyFall is allowed to use.
  otherSignIn: "otherSignIn",
  limitReached: "limitReached",
  disconnected: "disconnected",
  unavailable: "unavailable",
});

// Structured errors for requests. A request never reports success without a
// result from the provider.
const errors = Object.freeze({
  notInstalled: "notInstalled",
  notSignedIn: "notSignedIn",
  otherSignIn: "otherSignIn",
  limitReached: "limitReached",
  offline: "offline",
  timeout: "timeout",
  crashed: "crashed",
  cancelled: "cancelled",
  notImplemented: "notImplemented",
});

class ProviderError extends Error {
  constructor(code, message) {
    super(message);
    if (!Object.values(errors).includes(code))
      throw TypeError("Unknown provider error: " + code);
    this.code = code;
  }
}

function isProvider(value) {
  return (
    !!value &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    ["status", "request", "cancel", "close"].every(
      (method) => typeof value[method] === "function",
    )
  );
}

module.exports = { states, errors, ProviderError, isProvider };
