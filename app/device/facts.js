// What the device facts (app/controls/device.js) say to the person, and the
// little of them that may ever go to an AI. Pure: no files, processes or
// network. Plain words first, numbers second (PRODUCT.md DEVICE-3):
// "Chrome is using most of your memory, 4.1 GB." A value Windows doesn't
// report is said to be missing, never guessed.

const MB = 1024 ** 2;
const GB = 1024 ** 3;
const TB = 1024 ** 4;

// Sizes the way Task Manager writes them, in powers of 1024.
function size(bytes) {
  if (bytes >= TB) return (bytes / TB).toFixed(1) + " TB";
  if (bytes >= GB) {
    const gb = bytes / GB;
    return (gb < 9.95 ? gb.toFixed(1) : String(Math.round(gb))) + " GB";
  }
  return Math.round(bytes / MB) + " MB";
}
const percent = (n) => Math.round(n);

// Program names people know, for the processes that carry them. Any other
// name is shown as Windows reports it.
const known = {
  chrome: "Chrome",
  msedge: "Microsoft Edge",
  firefox: "Firefox",
  brave: "Brave",
  opera: "Opera",
  code: "Visual Studio Code",
  teams: "Microsoft Teams",
  "ms-teams": "Microsoft Teams",
  winword: "Word",
  excel: "Excel",
  powerpnt: "PowerPoint",
  outlook: "Outlook",
  olk: "Outlook",
  onenote: "OneNote",
  explorer: "File Explorer",
  "memory compression": "Windows memory compression",
  dwm: "Desktop Window Manager",
  msmpeng: "Microsoft Defender",
  svchost: "Windows services",
  system: "Windows",
  spotify: "Spotify",
  discord: "Discord",
  slack: "Slack",
  zoom: "Zoom",
  steam: "Steam",
  steamwebhelper: "Steam",
  skyfall: "SkyFall",
  whatsapp: "WhatsApp",
  notepad: "Notepad",
};
function appLabel(name) {
  const key = String(name).toLowerCase();
  return Object.hasOwn(known, key) ? known[key] : String(name);
}

function duration(seconds, tr) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return tr("{days} d {hours} h", { days, hours });
  if (hours) return tr("{hours} h {minutes} min", { hours, minutes });
  return tr("{minutes} min", { minutes });
}

const sayers = {
  cpu({ load, top }, tr) {
    if (load === null)
      return [tr("Windows doesn’t report how busy the processor is.")];
    const values = { percent: percent(load) };
    const out = [
      load < 25
        ? tr("Your processor is mostly idle, {percent}% busy.", values)
        : load < 75
          ? tr("Your processor is moderately busy, {percent}%.", values)
          : tr("Your processor is very busy, {percent}%.", values),
    ];
    const first = top[0];
    if (first && first.percent >= 1)
      out.push(
        tr("{app} is using the most, {percent}%.", {
          app: appLabel(first.name),
          percent: percent(first.percent),
        }),
      );
    return out;
  },
  memory({ total, free, top }, tr) {
    if (total === null) return [tr("Windows doesn’t report memory use.")];
    const used = total - free;
    const out = [];
    if (used / total >= 0.9) out.push(tr("Your memory is nearly full."));
    const first = top[0];
    if (first) {
      const values = { app: appLabel(first.name), amount: size(first.bytes) };
      out.push(
        first.bytes >= used / 2
          ? tr("{app} is using most of your memory, {amount}.", values)
          : tr("{app} is using the most memory, {amount}.", values),
      );
    }
    out.push(
      tr("{used} of {total} is in use ({percent}%).", {
        used: size(used),
        total: size(total),
        percent: percent((used / total) * 100),
      }),
    );
    return out;
  },
  gpu({ load, used }, tr) {
    if (load === null && used === null)
      return [tr("Windows doesn’t report graphics use.")];
    const out = [];
    if (load !== null) {
      const values = { percent: percent(load) };
      out.push(
        load < 25
          ? tr(
              "Your graphics processor is mostly idle, {percent}% busy.",
              values,
            )
          : load < 75
            ? tr(
                "Your graphics processor is moderately busy, {percent}%.",
                values,
              )
            : tr("Your graphics processor is very busy, {percent}%.", values),
      );
    }
    if (used !== null)
      out.push(
        tr("{amount} of graphics memory is in use.", { amount: size(used) }),
      );
    return out;
  },
  disks({ drives }, tr) {
    if (!drives.length) return [tr("Windows doesn’t report any drives.")];
    // The fullest drive first.
    return [...drives]
      .sort((a, b) => a.free / a.size - b.free / b.size)
      .map(({ drive, size: total, free }) => {
        const values = { drive, free: size(free), total: size(total) };
        const share = free / total;
        return share < 0.1
          ? tr("Drive {drive} is nearly full, {free} free of {total}.", values)
          : share < 0.2
            ? tr(
                "Drive {drive} is getting full, {free} free of {total}.",
                values,
              )
            : tr("Drive {drive} has {free} free of {total}.", values);
      });
  },
  battery({ present, percent: level, power, minutes, health }, tr) {
    if (!present) return [tr("This computer has no battery.")];
    const out = [];
    if (level === null)
      out.push(tr("Windows doesn’t report the battery level."));
    else {
      const values = { percent: percent(level) };
      if (power === "battery" && level <= 15)
        out.push(tr("Your battery is low."));
      out.push(
        power === "charging"
          ? tr("Battery is at {percent}% and charging.", values)
          : power === "plugged"
            ? tr("Battery is at {percent}% and plugged in.", values)
            : minutes !== null
              ? tr("Battery is at {percent}%, about {time} left.", {
                  ...values,
                  time: duration(minutes * 60, tr),
                })
              : tr("Battery is at {percent}%, on battery power.", values),
      );
    }
    if (health === null)
      out.push(tr("Windows doesn’t report battery health here."));
    else {
      const values = { percent: percent(Math.min(100, health)) };
      out.push(
        health >= 80
          ? tr(
              "Battery health is good: it holds {percent}% of its original charge.",
              values,
            )
          : health >= 60
            ? tr(
                "The battery has worn: it holds {percent}% of its original charge.",
                values,
              )
            : tr(
                "The battery has worn a lot: it holds {percent}% of its original charge.",
                values,
              ),
      );
    }
    return out;
  },
  uptime({ seconds }, tr) {
    return [
      tr("Windows has been running for {time} since it last started.", {
        time: duration(seconds, tr),
      }),
    ];
  },
};

// The answer for one kind of fact. `facts` null means nothing could be read.
function say(kind, facts, tr) {
  if (!facts || !Object.hasOwn(sayers, kind))
    return tr(
      "SkyFall couldn’t read that from Windows. Try again in a moment.",
    );
  return sayers[kind](facts, tr).join(" ");
}

// A program's name may go to an AI only when it is plainly a program's name:
// short, letters and digits, no path, no file of a person's own, no address,
// not the account's name.
const documents =
  /\.(?:pdf|docx?|xlsx?|pptx?|txt|rtf|odt|ods|csv|md|jpe?g|png|gif|heic|webp|mp[34]|mov|wav|zip|7z|rar)$/i;
function account() {
  try {
    return require("node:os").userInfo().username;
  } catch {
    return "";
  }
}
function safeName(name, user) {
  if (
    typeof name !== "string" ||
    !/^[A-Za-z0-9][A-Za-z0-9 ._+-]{0,39}$/.test(name)
  )
    return false;
  if (documents.test(name) || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(name))
    return false;
  if (
    user &&
    user.length >= 2 &&
    name.toLowerCase().includes(user.toLowerCase())
  )
    return false;
  return true;
}
const number = (n) => (Number.isFinite(n) ? n : null);
const rows = (list, measure, user) =>
  (Array.isArray(list) ? list : [])
    .filter((row) => row && safeName(row.name, user))
    .slice(0, 5)
    .map((row) => ({ name: row.name, [measure]: number(row[measure]) }));
const pick = {
  cpu: (f, user) => ({
    load: number(f.load),
    cores: number(f.cores),
    top: rows(f.top, "percent", user),
  }),
  memory: (f, user) => ({
    total: number(f.total),
    free: number(f.free),
    top: rows(f.top, "bytes", user),
  }),
  gpu: (f) => ({ load: number(f.load), used: number(f.used) }),
  disks: (f) => ({
    drives: (Array.isArray(f.drives) ? f.drives : [])
      .filter(
        (d) => d && typeof d.drive === "string" && /^[A-Z]:$/.test(d.drive),
      )
      .slice(0, 26)
      .map((d) => ({
        drive: d.drive,
        size: number(d.size),
        free: number(d.free),
      })),
  }),
  battery: (f) => ({
    present: f.present === true,
    percent: number(f.percent),
    power: ["battery", "plugged", "charging"].includes(f.power)
      ? f.power
      : null,
    minutes: number(f.minutes),
    health: number(f.health),
  }),
  uptime: (f) => ({ seconds: number(f.seconds) }),
};

// The few facts a question needs, for an AI (7.8): numbers, drive letters,
// a fixed power word and plain program names. Never a serial number, a
// network name, a MAC or IP address, an account name or a file's name: no
// key outside this list is ever copied. Nothing calls this yet; device
// questions are answered on this computer (DEVICE-2).
function forClaude(kind, facts, { account: user = account() } = {}) {
  if (!facts || typeof facts !== "object" || !Object.hasOwn(pick, kind))
    return null;
  return pick[kind](facts, user);
}

module.exports = { say, forClaude, appLabel, size };
