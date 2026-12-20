// The Settings pages SkyFall may open (DM2, DEVICE-12), by their ms-settings:
// name. Fixed: a page is picked from this table, never built from what a
// request says. Each value is where the page is in Settings, in Windows' own
// words. Pure, and required by app/tools/builtin.js, so it loads nothing.
module.exports = Object.freeze({
  nightlight: "Settings › System › Display › Night light",
  colors: "Settings › Personalization › Colors",
  notifications: "Settings › System › Notifications",
  quiethours: "Settings › System › Focus",
  display: "Settings › System › Display",
  "network-airplanemode": "Settings › Network & internet › Airplane mode",
  defaultapps: "Settings › Apps › Default apps",
  batterysaver: "Settings › System › Power & battery",
  powersleep: "Settings › System › Power & battery",
  sound: "Settings › System › Sound",
  bluetooth: "Settings › Bluetooth & devices",
  "network-wifi": "Settings › Network & internet › Wi-Fi",
  "network-mobilehotspot": "Settings › Network & internet › Mobile hotspot",
  // DM3: Tier 2 settings SkyFall doesn't change itself (Q13 a, plan DM3 e).
  startupapps: "Settings › Apps › Startup",
  dateandtime: "Settings › Time & language › Date & time",
  regionformatting: "Settings › Time & language › Language & region",
});
