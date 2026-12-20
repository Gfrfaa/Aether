// The words that ask for a Tier 1 change (DM2, PRODUCT.md DEVICE-4): the
// person's own English, Hindi and Hinglish sentences, matched whole, each to
// one registry call. Pure: nothing here runs, opens or reads anything.

const {
  spoken,
  withoutCommandPrefix,
  hindi,
  hindiLanguage,
} = require("../commands");
const { fits } = require("../controls/device-change");

// Settings Windows gives no supported way to change (Q7 default (a)): the
// words name the setting, and SkyFall opens its page. Never a registry write.
const unsupported = [
  [
    /^(?:turn|switch) (?:on|off) (?:the )?night ?light$|^night ?light(?: on| off)?$/,
    "nightlight",
    "Night light",
  ],
  [
    /^(?:turn|switch) (?:on|off) dark mode$|^(?:turn|switch) (?:on|off) light mode$|^(?:use |switch to )?(?:dark|light) (?:mode|theme)$/,
    "colors",
    "Dark and light mode",
  ],
  [
    /^(?:turn|switch) (?:on|off) do not disturb$|^do not disturb(?: on| off)?$/,
    "notifications",
    "Do not disturb",
  ],
  [
    /^(?:start|stop|turn on|turn off) (?:a )?focus(?: session)?$/,
    "quiethours",
    "Focus",
  ],
  [
    /^(?:change|set) (?:the )?(?:display |screen )?scaling$|^(?:make )?(?:text|everything) (?:bigger|smaller)$/,
    "display",
    "Display scaling",
  ],
  [
    /^(?:turn|switch) (?:on|off) (?:airplane|aeroplane|flight) mode$|^(?:airplane|aeroplane|flight) mode(?: on| off)?$/,
    "network-airplanemode",
    "Airplane mode",
  ],
  [
    /^(?:change|set) (?:my |the )?default (?:apps?|browser)$/,
    "defaultapps",
    "Default apps",
  ],
  [
    /^(?:turn|switch) (?:on|off) (?:the )?(?:battery|energy) saver$|^(?:battery|energy) saver(?: on| off)?$/,
    "batterysaver",
    "Energy saver",
  ],
  [
    /^(?:change|switch) (?:my |the )?(?:default )?(?:speakers?|headphones|sound output|audio device|output device)$/,
    "sound",
    "The default sound device",
  ],
  // DM3: Tier 2 settings SkyFall opens rather than changes. A start-up
  // switch is an undocumented value in your registry (Q13 a); the time zone
  // and region are left to Windows' own page; Windows has no supported way
  // for an app to unpair a device.
  [
    /^(?:change|set) (?:my |the )?time ?zone$/,
    "dateandtime",
    "Changing the time zone",
  ],
  [
    /^(?:change|set) (?:my |the )?(?:region|regional format|country or region)$/,
    "regionformatting",
    "Changing the region",
  ],
  [
    /^(?:turn off|disable|stop) (?:my )?(?:startup|start-up) apps$|^stop [a-z0-9 .+&'-]{1,40} from (?:starting|opening) (?:with|when) windows(?: starts)?$/,
    "startupapps",
    "Switching a start-up app",
  ],
  [
    /^(?:unpair|forget|remove) (?:my |the |a )?(?:bluetooth )?(?:headphones|headset|earbuds|speaker|speakers|mouse|keyboard|bluetooth device|device)$/,
    "bluetooth",
    "Removing a Bluetooth device",
  ],
  // Windows has no supported way for an app to connect a paired Bluetooth
  // device (DM2b): its page has the Connect button.
  [
    /^(?:connect|pair) (?:to )?(?:my |the |a )?(?:bluetooth )?(?:headphones|headset|earbuds|speaker|speakers|mouse|keyboard|bluetooth device|device)$/,
    "bluetooth",
    "Connecting a Bluetooth device",
  ],
];
// Pages asked for by name.
const named = [
  [/^open (?:the )?(?:night ?light) settings$/, "nightlight"],
  [/^open (?:the )?(?:display|screen) settings$/, "display"],
  [/^open (?:the )?(?:sound|audio) settings$/, "sound"],
  [/^open (?:the )?bluetooth settings$/, "bluetooth"],
  [/^open (?:the )?(?:wi-?fi|wireless) settings$/, "network-wifi"],
  [/^open (?:the )?(?:mobile )?hotspot settings$/, "network-mobilehotspot"],
  [/^open (?:the )?(?:power|battery) settings$/, "powersleep"],
  [/^open (?:the )?notifications? settings$/, "notifications"],
  [/^open (?:the )?(?:colou?r|theme|personali[sz]ation) settings$/, "colors"],
  [/^open (?:the )?default apps? settings$/, "defaultapps"],
];

// The person's own words, the way the built-in commands read them (CMD-2).
function words(input) {
  return spoken(input.replaceAll("’", "'"));
}
const percent = /(\d{1,3})(?: ?%| percent)?/.source;
const volumeWords = new RegExp(
  `^(?:set (?:the )?volume (?:to )?|(?:turn |put )?(?:the )?volume (?:to |at )?)${percent}$`,
);
const brightnessWords = new RegExp(
  `^(?:set (?:the )?(?:screen )?brightness (?:to )?|(?:turn |put )?(?:the )?(?:screen )?brightness (?:to |at )?)${percent}$`,
);
const mic = "(?:my |the )?(?:mic|microphone)";
const muteMic = new RegExp(`^(?:mute ${mic}|turn off ${mic}|turn ${mic} off)$`);
const unmuteMic = new RegExp(
  `^(?:unmute ${mic}|turn on ${mic}|turn ${mic} on)$`,
);
const unmute =
  /^(?:unmute|unmute (?:the )?(?:sound|volume|audio)|turn (?:the )?sound (?:back )?on|sound on)$/;
const lock =
  /^(?:lock (?:my |the |this )?(?:computer|pc|laptop|screen)|lock windows)$/;
const undo =
  /^(?:undo (?:that|the last|my last) (?:device |settings? )?change|put (?:it|that) back(?: how it was)?|change (?:it|that) back)$/;

// Wi-Fi, Bluetooth and the hotspot, on or off (DM2b).
const onOff = (thing) =>
  new RegExp(
    `^(?:(?:turn|switch) (on|off) (?:the |my )?${thing}|(?:turn|switch) (?:the |my )?${thing} (on|off)|${thing} (on|off))$`,
  );
const switches = [
  [onOff("wi-?fi"), "network.set_wifi"],
  [onOff("bluetooth"), "bluetooth.set_radio"],
  [onOff("(?:mobile )?hotspot"), "network.set_hotspot"],
];
const planWords = [
  [
    /^(?:switch to|use|turn on|set) (?:the )?balanced(?: power)? plan$|^balanced (?:power )?plan$/,
    "balanced",
  ],
  [
    /^(?:switch to|use|turn on|set) (?:the )?(?:high |best )?performance(?: power)? plan$|^(?:high |best )?performance (?:power )?plan$/,
    "performance",
  ],
  [
    /^(?:switch to|use|turn on|set) (?:the )?power saver(?: power)? plan$|^power saver (?:power )?plan$/,
    "saver",
  ],
];
// Windows + P's four choices, in its own words and plain ones.
const projectionWords = [
  [/^extend (?:my |the )?(?:display|displays|screen|screens)$/, "extend"],
  [
    /^(?:duplicate|mirror) (?:my |the )?(?:display|displays|screen|screens)$/,
    "clone",
  ],
  [
    /^(?:pc|computer|laptop) screen only$|^(?:use )?(?:only )?(?:my |the )?(?:laptop|built-in) screen only$/,
    "internal",
  ],
  [
    /^second screen only$|^(?:use )?(?:only )?(?:my |the )?(?:second|external) (?:screen|display|monitor) only$/,
    "external",
  ],
];
const resolutionWords =
  /^(?:set |change )?(?:the |my )?(?:screen |display )?resolution (?:to )?(\d{3,5}) ?(?:x|by|×) ?(\d{3,5})$/;
const refreshWords =
  /^(?:set |change )?(?:the |my )?(?:screen |display )?refresh rate (?:to )?(\d{2,4})(?: ?hz| hertz)?$/;
// A saved network, by its name exactly as it was said or typed.
const connectWords =
  /^connect to (?:the |my )?(?:wi-?fi|wireless)(?: network)? (.+)$/i;

// Hindi and Hinglish, as whole phrases, only when the language is automatic
// or Hindi (DEVICE-4). Unverified until the owner tries them (LAPTOP.md).
const hindiNumber = [
  [
    /^(?:volume|awaaz|awaz|आवाज|वॉल्यूम) (\d{1,3}) (?:karo|kar do|करो|कर दो)$/u,
    "sound.set_volume",
  ],
  [
    /^(?:brightness|ब्राइटनेस|रोशनी) (\d{1,3}) (?:karo|kar do|करो|कर दो)$/u,
    "display.set_brightness",
  ],
];
const off = "(?:band karo|band kar do|बंद करो|बंद कर दो)";
const on = "(?:chalu karo|chalu kar do|on karo|चालू करो|चालू कर दो|ऑन करो)";
const hindiThings = [
  ["(?:mic|microphone|माइक)", "sound.set_mic_mute", true],
  ["(?:wifi|wi-fi|वाईफाई|वाई-फाई)", "network.set_wifi", false],
  ["(?:bluetooth|ब्लूटूथ)", "bluetooth.set_radio", false],
  ["(?:hotspot|हॉटस्पॉट)", "network.set_hotspot", false],
];
const hindiLock =
  /^(?:computer|laptop|pc|कंप्यूटर|लैपटॉप) (?:lock karo|lock kar do|लॉक करो|लॉक कर दो)$/u;
const hindiUndo =
  /^(?:wapas karo|wapas kar do|undo karo|वापस करो|वापस कर दो)$/u;

function hindiChange(input) {
  const text = hindi(input);
  let match;
  for (const [pattern, tool] of hindiNumber)
    if ((match = pattern.exec(text))) {
      const level = Number(match[1]);
      return level <= 100 ? { tool, args: { level } } : null;
    }
  for (const [thing, tool, mic] of hindiThings) {
    // A microphone that is "off" is muted; a radio that is "off" is off.
    if (new RegExp(`^${thing} ${off}$`, "u").test(text))
      return { tool, args: { on: mic } };
    if (new RegExp(`^${thing} ${on}$`, "u").test(text))
      return { tool, args: { on: !mic } };
  }
  if (hindiLock.test(text)) return { tool: "session.lock", args: {} };
  if (hindiUndo.test(text)) return { tool: "changes.undo", args: {} };
}

// The person's words with case kept, for a network's name.
function asSaid(input) {
  return withoutCommandPrefix(
    input
      .trim()
      .replace(/[.!?]+$/, "")
      .trim()
      .replace(/\s+/g, " "),
  ).replace(/,? please$/i, "");
}

// A Tier 1 change the person asked for in their own words, as a registry
// call, or undefined. The whole sentence has to match (DEVICE-4).
function deviceChange(input, language = "auto") {
  if (typeof input !== "string" || input.length > 200) return;
  const text = words(input);
  let match;
  if ((match = volumeWords.exec(text))) {
    const level = Number(match[1]);
    if (level <= 100) return { tool: "sound.set_volume", args: { level } };
    return;
  }
  if ((match = brightnessWords.exec(text))) {
    const level = Number(match[1]);
    if (level <= 100)
      return { tool: "display.set_brightness", args: { level } };
    return;
  }
  if (muteMic.test(text))
    return { tool: "sound.set_mic_mute", args: { on: true } };
  if (unmuteMic.test(text))
    return { tool: "sound.set_mic_mute", args: { on: false } };
  if (unmute.test(text)) return { tool: "sound.set_mute", args: { on: false } };
  if (lock.test(text)) return { tool: "session.lock", args: {} };
  if (undo.test(text)) return { tool: "changes.undo", args: {} };
  for (const [pattern, tool] of switches)
    if ((match = pattern.exec(text)))
      return {
        tool,
        args: { on: (match[1] ?? match[2] ?? match[3]) === "on" },
      };
  for (const [pattern, plan] of planWords)
    if (pattern.test(text)) return { tool: "power.set_plan", args: { plan } };
  for (const [pattern, mode] of projectionWords)
    if (pattern.test(text))
      return { tool: "display.set_projection", args: { mode } };
  if ((match = resolutionWords.exec(text))) {
    const value = { width: Number(match[1]), height: Number(match[2]) };
    return fits("resolution", value)
      ? { tool: "display.set_resolution", args: value }
      : undefined;
  }
  if ((match = refreshWords.exec(text))) {
    const hz = Number(match[1]);
    return fits("refresh", hz)
      ? { tool: "display.set_refresh", args: { hz } }
      : undefined;
  }
  if ((match = connectWords.exec(asSaid(input)))) {
    const name = match[1];
    return fits("wificonnect", name)
      ? { tool: "network.connect_wifi", args: { name } }
      : undefined;
  }
  for (const [pattern, page] of named)
    if (pattern.test(text)) return { tool: "settings.open", args: { page } };
  for (const [pattern, page, what] of unsupported)
    if (pattern.test(text))
      return { tool: "settings.open", args: { page }, unsupported: what };
  if (hindiLanguage(language)) return hindiChange(input) ?? undefined;
}

module.exports = { deviceChange };
