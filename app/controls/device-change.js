const { spawn } = require("node:child_process");
const { createClient } = require("./device");

// Tier 1 changes to this Windows computer (DM2, PRODUCT.md DEVICE-8 to
// DEVICE-14): sound volume, sound mute, microphone mute and the built-in
// screen's brightness, plus locking the computer. A third helper of the same
// kind as the read-only one in ./device.js (constant script, one JSON line per
// request, an allow-list of kinds with typed values checked on both sides),
// so the read-only helper stays read-only and its tests stay true.
//
// Supported interfaces only: Core Audio's IAudioEndpointVolume on the default
// speakers and microphone, the WmiMonitorBrightness classes Windows documents
// for the built-in screen, and user32's LockWorkStation. No registry, no
// policy, no Settings app, nothing elevated. Each change reads the value
// before, makes the change and reads the value back, all here, so the before
// and after values always come from Windows, never from a request or a model
// (08-plan S5). A helper whose token is elevated changes nothing (S6).
//
// The script below is entirely constant. Only requestLine() lines travel over
// stdin: a request number, one of seven fixed kinds and, for a change, one
// typed value: a whole number 0 to 100, or true or false. Nothing in a request
// is run, loaded, used as a path or put into a query.
const script = String.raw`
$ErrorActionPreference = 'Stop'
$writer = [IO.StreamWriter]::new([Console]::OpenStandardOutput(), [Text.UTF8Encoding]::new($false))
$writer.AutoFlush = $true
# Load the modules from Windows' own folder, so nothing is searched for.
$modules = [IO.Path]::Combine($PSHOME, 'Modules')
foreach ($name in 'Microsoft.PowerShell.Utility', 'Microsoft.PowerShell.Management', 'CimCmdlets') {
  Import-Module -Name ([IO.Path]::Combine($modules, $name, $name + '.psd1'))
}
$audio = $null
try {
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  [PreserveSig] int RegisterControlChangeNotify(IntPtr notify);
  [PreserveSig] int UnregisterControlChangeNotify(IntPtr notify);
  [PreserveSig] int GetChannelCount(out uint count);
  [PreserveSig] int SetMasterVolumeLevel(float level, ref Guid context);
  [PreserveSig] int SetMasterVolumeLevelScalar(float level, ref Guid context);
  [PreserveSig] int GetMasterVolumeLevel(out float level);
  [PreserveSig] int GetMasterVolumeLevelScalar(out float level);
  [PreserveSig] int SetChannelVolumeLevel(uint channel, float level, ref Guid context);
  [PreserveSig] int SetChannelVolumeLevelScalar(uint channel, float level, ref Guid context);
  [PreserveSig] int GetChannelVolumeLevel(uint channel, out float level);
  [PreserveSig] int GetChannelVolumeLevelScalar(uint channel, out float level);
  [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid context);
  [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
}
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  [PreserveSig] int Activate(ref Guid iid, int context, IntPtr parameters, [MarshalAs(UnmanagedType.IUnknown)] out object found);
}
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  [PreserveSig] int EnumAudioEndpoints(int flow, int mask, out IntPtr devices);
  [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class MMDeviceEnumerator {}

// Every method keeps its HRESULT ([PreserveSig]), checked below: 0 is success.
public static class SkyFallSound {
  static IAudioEndpointVolume Endpoint(int flow) {
    IMMDeviceEnumerator devices = (IMMDeviceEnumerator)new MMDeviceEnumerator();
    IMMDevice device;
    // flow 0 is the speakers, 1 the microphone; role 0 is the default device.
    if (devices.GetDefaultAudioEndpoint(flow, 0, out device) != 0 || device == null) return null;
    Guid iid = typeof(IAudioEndpointVolume).GUID;
    object found;
    if (device.Activate(ref iid, 23, IntPtr.Zero, out found) != 0) return null;
    return found as IAudioEndpointVolume;
  }
  // -1 when there is no such device or Windows refuses.
  public static int Volume() {
    IAudioEndpointVolume endpoint = Endpoint(0);
    float level;
    if (endpoint == null || endpoint.GetMasterVolumeLevelScalar(out level) != 0) return -1;
    return (int)Math.Round(Math.Max(0, Math.Min(1, level)) * 100);
  }
  public static bool SetVolume(int percent) {
    IAudioEndpointVolume endpoint = Endpoint(0);
    Guid context = Guid.Empty;
    return endpoint != null && endpoint.SetMasterVolumeLevelScalar(percent / 100f, ref context) == 0;
  }
  // -1 unknown, 0 not muted, 1 muted.
  public static int Muted(int flow) {
    IAudioEndpointVolume endpoint = Endpoint(flow);
    bool mute;
    if (endpoint == null || endpoint.GetMute(out mute) != 0) return -1;
    return mute ? 1 : 0;
  }
  public static bool SetMuted(int flow, bool mute) {
    IAudioEndpointVolume endpoint = Endpoint(flow);
    Guid context = Guid.Empty;
    return endpoint != null && endpoint.SetMute(mute, ref context) == 0;
  }
  [DllImport("user32.dll", SetLastError = true)]
  static extern bool LockWorkStation();
  public static bool Lock() { return LockWorkStation(); }
}
'@
$audio = $true
} catch { $audio = $null }
function Test-Elevated {
  try {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    return ([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
  } catch { return $true }
}
function Get-SoundLevel { if ($null -eq $audio) { return $null }; $v = [SkyFallSound]::Volume(); if ($v -lt 0) { return $null }; return $v }
function Get-SoundMuted([int]$flow) { if ($null -eq $audio) { return $null }; $v = [SkyFallSound]::Muted($flow); if ($v -lt 0) { return $null }; return ($v -eq 1) }
# The built-in screen only: an external monitor has no such class.
function Get-Brightness {
  try {
    $rows = @(Get-CimInstance -Namespace 'root\wmi' -ClassName 'WmiMonitorBrightness' -Property @('CurrentBrightness') -OperationTimeoutSec 5)
    if ($rows.Count -eq 0 -or $null -eq $rows[0].CurrentBrightness) { return $null }
    return [int]$rows[0].CurrentBrightness
  } catch { return $null }
}
function Set-Brightness([int]$level) {
  try {
    $rows = @(Get-CimInstance -Namespace 'root\wmi' -ClassName 'WmiMonitorBrightnessMethods' -OperationTimeoutSec 5)
    if ($rows.Count -eq 0) { return $false }
    [void](Invoke-CimMethod -InputObject $rows[0] -MethodName 'WmiSetBrightness' -Arguments @{ Timeout = [uint32]0; Brightness = [byte]$level } -OperationTimeoutSec 5)
    return $true
  } catch { return $false }
}
function Read-Value([string]$kind) {
  if ($kind -ceq 'volume') { return Get-SoundLevel }
  if ($kind -ceq 'mute') { return Get-SoundMuted 0 }
  if ($kind -ceq 'micmute') { return Get-SoundMuted 1 }
  if ($kind -ceq 'brightness') { return Get-Brightness }
  return $null
}
function Write-Value([string]$kind, $value) {
  if ($kind -ceq 'volume') { return ($null -ne $audio -and [SkyFallSound]::SetVolume([int]$value)) }
  if ($kind -ceq 'mute') { return ($null -ne $audio -and [SkyFallSound]::SetMuted(0, [bool]$value)) }
  if ($kind -ceq 'micmute') { return ($null -ne $audio -and [SkyFallSound]::SetMuted(1, [bool]$value)) }
  if ($kind -ceq 'brightness') { return Set-Brightness ([int]$value) }
  return $false
}
# Read, change, read back. Nothing changes when the token is elevated, when
# Windows doesn't report the value, or when it already is what was asked.
function Invoke-Change([string]$kind, $value) {
  $answer = @{ state = 'failed'; before = $null; after = $null }
  if (Test-Elevated) { $answer.state = 'elevated'; return $answer }
  if ($kind -ceq 'lock') {
    if ($null -ne $audio -and [SkyFallSound]::Lock()) { $answer.state = 'done' }
    return $answer
  }
  $answer.before = Read-Value $kind
  if ($null -eq $answer.before) { $answer.state = 'missing'; return $answer }
  if ($answer.before -eq $value) { $answer.after = $answer.before; $answer.state = 'same'; return $answer }
  if (Write-Value $kind $value) {
    if ($kind -ceq 'brightness') { Start-Sleep -Milliseconds 300 }
    $answer.after = Read-Value $kind
    if ($null -ne $answer.after) { $answer.state = 'done' }
  }
  return $answer
}
function Test-Number($value, [long]$least, [long]$most) {
  return ($value -is [int] -or $value -is [long]) -and $value -ge $least -and $value -le $most
}
# Only these kinds, with exactly these fields and types, are accepted.
$reads = 'sound', 'screen'
$levels = 'volume', 'brightness'
$switches = 'mute', 'micmute'
function Test-Request($value) {
  if ($value -isnot [Management.Automation.PSCustomObject]) { return $false }
  if (!(Test-Number $value.id 1 2147483647) -or $value.kind -isnot [string]) { return $false }
  $names = @($value.PSObject.Properties | ForEach-Object { $_.Name })
  if ($names -cnotcontains 'id' -or $names -cnotcontains 'kind') { return $false }
  if ($reads -ccontains $value.kind) { return $names.Count -eq 2 }
  if ($names.Count -ne 3 -or $names -cnotcontains 'value') { return $false }
  if ($levels -ccontains $value.kind) { return (Test-Number $value.value 0 100) }
  if ($switches -ccontains $value.kind) { return ($value.value -is [bool]) }
  if ($value.kind -ceq 'lock') { return ($value.value -is [bool] -and $value.value) }
  return $false
}
function Read-Request([string]$text) {
  $value = $null
  try { if ($text.Length -le 256) { $value = ConvertFrom-Json -InputObject $text } } catch { $value = $null }
  # The comma keeps an array an array, so it can't pass as one request.
  return ,$value
}
function Send-Line($value) {
  $writer.WriteLine((ConvertTo-Json -InputObject $value -Depth 4 -Compress))
}
$writer.WriteLine('{"ready":true}')
$line = [Console]::ReadLine()
while ($null -ne $line) {
  $request = Read-Request $line
  $id = 0
  if ($request -is [Management.Automation.PSCustomObject] -and (Test-Number $request.id 1 2147483647)) {
    $id = [int]($request.id)
  }
  if (!(Test-Request $request)) {
    Send-Line @{ id = $id; error = $true }
  } else {
    $result = $null
    try {
      if ($request.kind -ceq 'sound') { $result = @{ volume = (Get-SoundLevel); muted = (Get-SoundMuted 0); micMuted = (Get-SoundMuted 1) } }
      elseif ($request.kind -ceq 'screen') { $result = @{ level = (Get-Brightness) } }
      else { $result = Invoke-Change $request.kind $request.value }
    } catch {
      $result = $null
    }
    Send-Line @{ id = $id; result = $result }
  }
  $line = [Console]::ReadLine()
}
`;

// The values each change kind takes. A read kind takes none.
const changeKinds = Object.freeze({
  volume: "level",
  brightness: "level",
  mute: "switch",
  micmute: "switch",
  lock: "lock",
});
const readKinds = Object.freeze(["sound", "screen"]);
const most = 2 ** 31 - 1;
const whole = (n, least, top) =>
  Number.isSafeInteger(n) && n >= least && n <= top;
const plain = (value) =>
  !!value && typeof value === "object" && !Array.isArray(value);
const exactly = (value, keys) =>
  plain(value) && Object.keys(value).sort().join() === [...keys].sort().join();

function fits(kind, value) {
  const type = changeKinds[kind];
  if (type === "level") return whole(value, 0, 100);
  if (type === "switch") return typeof value === "boolean";
  return value === true;
}

// The only lines the change helper is ever sent. Null for anything else.
function requestLine(request) {
  if (!plain(request) || !whole(request.id, 1, most)) return null;
  const { id, kind } = request;
  const keys = Object.keys(request);
  if (typeof kind !== "string") return null;
  if (readKinds.includes(kind))
    return exactly(request, ["id", "kind"])
      ? JSON.stringify({ id, kind }) + "\n"
      : null;
  if (!Object.hasOwn(changeKinds, kind)) return null;
  if (keys.length !== 3 || !exactly(request, ["id", "kind", "value"]))
    return null;
  if (!fits(kind, request.value)) return null;
  return JSON.stringify({ id, kind, value: request.value }) + "\n";
}

const level = (n) => n === null || whole(n, 0, 100);
const flag = (b) => b === null || typeof b === "boolean";
const states = ["done", "same", "missing", "elevated", "failed"];
// A reply as the helper sent it, checked and copied, or null.
function resultData(kind, value) {
  if (kind === "sound") {
    if (!exactly(value, ["volume", "muted", "micMuted"])) return null;
    const { volume, muted, micMuted } = value;
    if (!level(volume) || !flag(muted) || !flag(micMuted)) return null;
    return { volume, muted, micMuted };
  }
  if (kind === "screen") {
    if (!exactly(value, ["level"]) || !level(value.level)) return null;
    return { level: value.level };
  }
  if (typeof kind !== "string" || !Object.hasOwn(changeKinds, kind))
    return null;
  if (!exactly(value, ["state", "before", "after"])) return null;
  const { state, before, after } = value;
  if (!states.includes(state)) return null;
  const type = changeKinds[kind];
  const ok =
    type === "level"
      ? level(before) && level(after)
      : type === "switch"
        ? flag(before) && flag(after)
        : before === null && after === null;
  if (!ok) return null;
  // A change that is said to be done has both values; one that wasn't tried
  // has no after value.
  if (type !== "lock" && ["done", "same"].includes(state))
    if (before === null || after === null) return null;
  if (["missing", "elevated"].includes(state) && after !== null) return null;
  return { state, before, after };
}

const protocol = {
  script,
  field: "result",
  line: (job) =>
    requestLine(
      Object.hasOwn(job, "value")
        ? { id: job.id, kind: job.kind, value: job.value }
        : { id: job.id, kind: job.kind },
    ),
  data: (job, value) => {
    try {
      return resultData(job.kind, value);
    } catch {
      return null;
    }
  },
};

// Starts on the first change, answers one at a time, leaves after a minute
// without work, like the read-only helper.
function createChanger(start = process.platform === "win32" && spawn, limits) {
  const client = createClient(start, limits, protocol);
  return {
    // The current sound or screen values, checked, or null.
    read: (kind, options) =>
      readKinds.includes(kind)
        ? client.ask({ kind }, options)
        : Promise.resolve(null),
    // One change: { state, before, after } as Windows reported them, or null.
    change: (kind, value, options) =>
      Object.hasOwn(changeKinds, kind) && fits(kind, value)
        ? client.ask({ kind, value }, options)
        : Promise.resolve(null),
    close: client.close,
  };
}

module.exports = {
  createChanger,
  changeKinds,
  readKinds,
  requestLine,
  resultData,
  script,
};
