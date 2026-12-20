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

// The active power plan (powrprof's documented PowerGetActiveScheme and
// PowerSetActiveScheme). Only the three plans Windows ships, by GUID.
public static class SkyFallPower {
  [DllImport("powrprof.dll")] static extern uint PowerGetActiveScheme(IntPtr root, out IntPtr scheme);
  [DllImport("powrprof.dll")] static extern uint PowerSetActiveScheme(IntPtr root, ref Guid scheme);
  [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr memory);
  public static string Active() {
    IntPtr found;
    if (PowerGetActiveScheme(IntPtr.Zero, out found) != 0 || found == IntPtr.Zero) return null;
    try { return ((Guid)Marshal.PtrToStructure(found, typeof(Guid))).ToString(); }
    finally { LocalFree(found); }
  }
  public static bool Use(string scheme) {
    Guid id = new Guid(scheme);
    return PowerSetActiveScheme(IntPtr.Zero, ref id) == 0;
  }
}

// The main screen's mode (EnumDisplaySettings, ChangeDisplaySettingsEx) and
// how several screens are used (QueryDisplayConfig, SetDisplayConfig: the
// same topologies as Windows + P).
[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct SkyFallMode {
  [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
  public short dmSpecVersion; public short dmDriverVersion; public short dmSize; public short dmDriverExtra; public int dmFields;
  public int dmPositionX; public int dmPositionY; public int dmDisplayOrientation; public int dmDisplayFixedOutput;
  public short dmColor; public short dmDuplex; public short dmYResolution; public short dmTTOption; public short dmCollate;
  [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
  public short dmLogPixels; public int dmBitsPerPel; public int dmPelsWidth; public int dmPelsHeight;
  public int dmDisplayFlags; public int dmDisplayFrequency;
  public int dmICMMethod; public int dmICMIntent; public int dmMediaType; public int dmDitherType;
  public int dmReserved1; public int dmReserved2; public int dmPanningWidth; public int dmPanningHeight;
}
public static class SkyFallDisplay {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettings(string device, int index, ref SkyFallMode mode);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsEx(string device, ref SkyFallMode mode, IntPtr window, int flags, IntPtr parameter);
  [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint flags, out uint paths, out uint modes);
  [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint flags, ref uint pathCount, IntPtr paths, ref uint modeCount, IntPtr modes, out uint topology);
  [DllImport("user32.dll")] static extern int SetDisplayConfig(uint pathCount, IntPtr paths, uint modeCount, IntPtr modes, uint flags);
  static SkyFallMode Blank() { SkyFallMode mode = new SkyFallMode(); mode.dmSize = (short)Marshal.SizeOf(typeof(SkyFallMode)); return mode; }
  // -1 is the current mode of the main screen (null device).
  static bool Current(out SkyFallMode mode) { mode = Blank(); return EnumDisplaySettings(null, -1, ref mode) && mode.dmPelsWidth > 0; }
  // Width, height and refresh rate, or null.
  public static int[] Mode() {
    SkyFallMode mode;
    if (!Current(out mode)) return null;
    return new int[] { mode.dmPelsWidth, mode.dmPelsHeight, mode.dmDisplayFrequency };
  }
  // Whether Windows itself lists this mode for the main screen, at the
  // colour depth it uses now. Nothing else is ever applied.
  public static bool Listed(int width, int height, int rate) {
    SkyFallMode now;
    if (!Current(out now)) return false;
    for (int i = 0; i < 4096; i++) {
      SkyFallMode mode = Blank();
      if (!EnumDisplaySettings(null, i, ref mode)) return false;
      if (mode.dmPelsWidth == width && mode.dmPelsHeight == height && mode.dmDisplayFrequency == rate && mode.dmBitsPerPel == now.dmBitsPerPel) return true;
    }
    return false;
  }
  // Flags 0 changes the mode for now only; 1 keeps it after a restart, and
  // is used only once the person chose to keep it.
  public static bool Apply(int width, int height, int rate, bool keep) {
    SkyFallMode mode;
    if (!Current(out mode)) return false;
    mode.dmPelsWidth = width; mode.dmPelsHeight = height; mode.dmDisplayFrequency = rate;
    mode.dmFields = 0x80000 | 0x100000 | 0x400000;
    return ChangeDisplaySettingsEx(null, ref mode, IntPtr.Zero, keep ? 1 : 0, IntPtr.Zero) == 0;
  }
  // 1 this screen only, 2 duplicate, 4 extend, 8 second screen only; 0 unknown.
  public static int Topology() {
    uint paths, modes, topology;
    if (GetDisplayConfigBufferSizes(4, out paths, out modes) != 0) return 0;
    IntPtr pathBuffer = Marshal.AllocHGlobal((int)Math.Max(1, paths) * 72), modeBuffer = Marshal.AllocHGlobal((int)Math.Max(1, modes) * 64);
    try { return QueryDisplayConfig(4, ref paths, pathBuffer, ref modes, modeBuffer, out topology) == 0 ? (int)topology : 0; }
    finally { Marshal.FreeHGlobal(pathBuffer); Marshal.FreeHGlobal(modeBuffer); }
  }
  public static bool UseTopology(uint topology) {
    if (topology != 1 && topology != 2 && topology != 4 && topology != 8) return false;
    return SetDisplayConfig(0, IntPtr.Zero, 0, IntPtr.Zero, 0x80 | topology) == 0;
  }
}

// Connecting to a network Windows already has saved (wlanapi's documented
// WlanGetProfileList and WlanConnect). Only profile names are listed, never a
// profile's settings or key, and nothing listed leaves this helper. The name
// asked for is only compared with that list, exactly; the listed profile is
// what connects.
[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
struct SkyFallWlanConnection {
  public int wlanConnectionMode;
  [MarshalAs(UnmanagedType.LPWStr)] public string strProfile;
  public IntPtr pDot11Ssid; public IntPtr pDesiredBssidList; public int dot11BssType; public uint dwFlags;
}
public static class SkyFallWlan {
  [DllImport("wlanapi.dll")] static extern uint WlanOpenHandle(uint version, IntPtr reserved, out uint negotiated, out IntPtr handle);
  [DllImport("wlanapi.dll")] static extern uint WlanCloseHandle(IntPtr handle, IntPtr reserved);
  [DllImport("wlanapi.dll")] static extern uint WlanEnumInterfaces(IntPtr handle, IntPtr reserved, out IntPtr list);
  [DllImport("wlanapi.dll")] static extern uint WlanGetProfileList(IntPtr handle, ref Guid adapter, IntPtr reserved, out IntPtr list);
  [DllImport("wlanapi.dll")] static extern uint WlanConnect(IntPtr handle, ref Guid adapter, ref SkyFallWlanConnection parameters, IntPtr reserved);
  [DllImport("wlanapi.dll")] static extern void WlanFreeMemory(IntPtr memory);
  // 1 asked Windows to connect, 0 no saved network by exactly that name, -1 failed.
  public static int Connect(string name) {
    IntPtr handle, adapters = IntPtr.Zero;
    uint negotiated;
    if (WlanOpenHandle(2, IntPtr.Zero, out negotiated, out handle) != 0) return -1;
    try {
      if (WlanEnumInterfaces(handle, IntPtr.Zero, out adapters) != 0) return -1;
      int count = Marshal.ReadInt32(adapters);
      for (int a = 0; a < count && a < 16; a++) {
        // WLAN_INTERFACE_INFO is a GUID, 256 characters and a state: 532 bytes.
        Guid adapter = (Guid)Marshal.PtrToStructure(new IntPtr(adapters.ToInt64() + 8 + a * 532), typeof(Guid));
        IntPtr profiles;
        if (WlanGetProfileList(handle, ref adapter, IntPtr.Zero, out profiles) != 0) continue;
        try {
          int saved = Marshal.ReadInt32(profiles);
          for (int i = 0; i < saved && i < 1024; i++) {
            // WLAN_PROFILE_INFO is 256 characters and flags: 516 bytes.
            string listed = Marshal.PtrToStringUni(new IntPtr(profiles.ToInt64() + 8 + i * 516));
            if (!string.Equals(listed, name, StringComparison.Ordinal)) continue;
            SkyFallWlanConnection parameters = new SkyFallWlanConnection();
            parameters.wlanConnectionMode = 0;
            parameters.strProfile = listed;
            parameters.dot11BssType = 1;
            return WlanConnect(handle, ref adapter, ref parameters, IntPtr.Zero) == 0 ? 1 : -1;
          }
        } finally { WlanFreeMemory(profiles); }
      }
      return 0;
    } finally {
      if (adapters != IntPtr.Zero) WlanFreeMemory(adapters);
      WlanCloseHandle(handle, IntPtr.Zero);
    }
  }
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
# Radios and the mobile hotspot through Windows' own WinRT interfaces
# (Windows.Devices.Radios, NetworkOperatorTetheringManager). When Windows
# doesn't let SkyFall use them, the value reads as missing and SkyFall opens
# the Settings page instead.
$winrt = $null
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $asTask = @([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -ceq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -clike 'IAsyncOperation?1' })[0]
  [void][Windows.Devices.Radios.Radio, Windows.System.Devices, ContentType = WindowsRuntime]
  [void][Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType = WindowsRuntime]
  [void][Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager, Windows.Networking.NetworkOperators, ContentType = WindowsRuntime]
  if ($null -ne $asTask) { $winrt = $true }
} catch { $winrt = $null }
function Wait-Async($operation, [Type]$type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  if (-not $task.Wait(3000)) { return $null }
  return $task.Result
}
function Get-Radio([string]$kind) {
  if ($null -eq $winrt) { return $null }
  try {
    $access = Wait-Async ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus])
    if ("$access" -cne 'Allowed') { return $null }
    $all = Wait-Async ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
    foreach ($radio in @($all)) { if ("$($radio.Kind)" -ceq $kind) { return $radio } }
  } catch {}
  return $null
}
function Get-RadioOn([string]$kind) {
  $radio = Get-Radio $kind
  if ($null -eq $radio) { return $null }
  return ("$($radio.State)" -ceq 'On')
}
function Set-RadioOn([string]$kind, [bool]$on) {
  $radio = Get-Radio $kind
  if ($null -eq $radio) { return $false }
  try {
    $state = if ($on) { [Windows.Devices.Radios.RadioState]::On } else { [Windows.Devices.Radios.RadioState]::Off }
    $answer = Wait-Async ($radio.SetStateAsync($state)) ([Windows.Devices.Radios.RadioAccessStatus])
    return ("$answer" -ceq 'Allowed')
  } catch { return $false }
}
function Get-Tethering {
  if ($null -eq $winrt) { return $null }
  try {
    $connection = [Windows.Networking.Connectivity.NetworkInformation]::GetInternetConnectionProfile()
    if ($null -eq $connection) { return $null }
    return [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager]::CreateFromConnectionProfile($connection)
  } catch { return $null }
}
function Get-HotspotOn {
  $manager = Get-Tethering
  if ($null -eq $manager) { return $null }
  try { return ("$($manager.TetheringOperationalState)" -ceq 'On') } catch { return $null }
}
function Set-HotspotOn([bool]$on) {
  $manager = Get-Tethering
  if ($null -eq $manager) { return $false }
  try {
    $operation = if ($on) { $manager.StartTetheringAsync() } else { $manager.StopTetheringAsync() }
    $answer = Wait-Async $operation ([Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult])
    return ($null -ne $answer -and "$($answer.Status)" -ceq 'Success')
  } catch { return $false }
}
# The three plans Windows ships, by their documented GUIDs. A plan of the
# person's own reads as missing, so SkyFall opens Settings instead.
$plans = @{ balanced = '381b4222-f694-41f0-9685-ff5bb260df2e'; performance = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c'; saver = 'a1841308-3541-4fab-bc81-f71556f20b4a' }
function Get-Plan {
  if ($null -eq $audio) { return $null }
  try {
    $active = [SkyFallPower]::Active()
    foreach ($name in 'balanced', 'performance', 'saver') { if ($plans[$name] -ceq $active) { return $name } }
  } catch {}
  return $null
}
function Get-Mode {
  if ($null -eq $audio) { return $null }
  try { $mode = [SkyFallDisplay]::Mode() } catch { $mode = $null }
  if ($null -eq $mode) { return $null }
  return @{ width = [int]$mode[0]; height = [int]$mode[1]; hz = [int]$mode[2] }
}
$topologies = @{ 1 = 'internal'; 2 = 'clone'; 4 = 'extend'; 8 = 'external' }
$topologyIds = @{ internal = 1; clone = 2; extend = 4; external = 8 }
function Get-Projection {
  if ($null -eq $audio) { return $null }
  try { $id = [SkyFallDisplay]::Topology() } catch { return $null }
  if ($topologies.ContainsKey($id)) { return $topologies[$id] }
  return $null
}
function Get-Size { $mode = Get-Mode; if ($null -eq $mode) { return $null }; return @{ width = $mode.width; height = $mode.height } }
function Get-Rate { $mode = Get-Mode; if ($null -eq $mode) { return $null }; return $mode.hz }
# Only a mode Windows lists for the main screen is ever applied.
function Test-Mode([int]$width, [int]$height, [int]$rate) {
  try { return [SkyFallDisplay]::Listed($width, $height, $rate) } catch { return $false }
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
  if ($kind -ceq 'wifi') { return Get-RadioOn 'WiFi' }
  if ($kind -ceq 'bluetooth') { return Get-RadioOn 'Bluetooth' }
  if ($kind -ceq 'hotspot') { return Get-HotspotOn }
  if ($kind -ceq 'plan') { return Get-Plan }
  if ($kind -ceq 'projection') { return Get-Projection }
  if ($kind -ceq 'resolution') { return Get-Size }
  if ($kind -ceq 'refresh') { return Get-Rate }
  return $null
}
function Test-Same([string]$kind, $before, $value) {
  if ($kind -ceq 'resolution') { return ($before.width -eq $value.width -and $before.height -eq $value.height) }
  return ($before -eq $value)
}
function Write-Value([string]$kind, $value) {
  if ($kind -ceq 'volume') { return ($null -ne $audio -and [SkyFallSound]::SetVolume([int]$value)) }
  if ($kind -ceq 'mute') { return ($null -ne $audio -and [SkyFallSound]::SetMuted(0, [bool]$value)) }
  if ($kind -ceq 'micmute') { return ($null -ne $audio -and [SkyFallSound]::SetMuted(1, [bool]$value)) }
  if ($kind -ceq 'brightness') { return Set-Brightness ([int]$value) }
  if ($kind -ceq 'wifi') { return Set-RadioOn 'WiFi' ([bool]$value) }
  if ($kind -ceq 'bluetooth') { return Set-RadioOn 'Bluetooth' ([bool]$value) }
  if ($kind -ceq 'hotspot') { return Set-HotspotOn ([bool]$value) }
  if ($kind -ceq 'plan') { return [SkyFallPower]::Use($plans[[string]$value]) }
  if ($kind -ceq 'projection') { return [SkyFallDisplay]::UseTopology([uint32]$topologyIds[[string]$value]) }
  if ($kind -ceq 'resolution') { $mode = Get-Mode; return [SkyFallDisplay]::Apply([int]$value.width, [int]$value.height, $mode.hz, $false) }
  if ($kind -ceq 'refresh') { $mode = Get-Mode; return [SkyFallDisplay]::Apply($mode.width, $mode.height, [int]$value, $false) }
  return $false
}
# Settings that read as missing here have no way SkyFall may use: SkyFall
# opens their Settings page instead.
$paged = 'wifi', 'bluetooth', 'hotspot', 'plan', 'projection'
# A display mode Windows doesn't list for the main screen is never applied.
function Test-Listed([string]$kind, $value) {
  $mode = Get-Mode
  if ($null -eq $mode) { return $false }
  if ($kind -ceq 'resolution') { return Test-Mode ([int]$value.width) ([int]$value.height) $mode.hz }
  if ($kind -ceq 'refresh') { return Test-Mode $mode.width $mode.height ([int]$value) }
  return $true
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
  # Keeping a display mode after a restart: the mode in use now, whatever
  # it is, so nothing from the request is applied.
  if ($kind -ceq 'keepdisplay') {
    $mode = Get-Mode
    if ($null -ne $mode -and [SkyFallDisplay]::Apply($mode.width, $mode.height, $mode.hz, $true)) { $answer.state = 'done' }
    return $answer
  }
  if ($kind -ceq 'wificonnect') {
    $found = -1
    if ($null -ne $audio) { try { $found = [SkyFallWlan]::Connect([string]$value) } catch { $found = -1 } }
    if ($found -eq 1) { $answer.state = 'done' } elseif ($found -eq 0) { $answer.state = 'missing' }
    return $answer
  }
  $answer.before = Read-Value $kind
  if ($null -eq $answer.before) {
    if ($paged -ccontains $kind) { $answer.state = 'unsupported' } else { $answer.state = 'missing' }
    return $answer
  }
  if (Test-Same $kind $answer.before $value) { $answer.after = $answer.before; $answer.state = 'same'; return $answer }
  if (!(Test-Listed $kind $value)) { $answer.state = 'unlisted'; return $answer }
  if (Write-Value $kind $value) {
    if ($kind -ceq 'brightness') { Start-Sleep -Milliseconds 300 }
    if ($kind -ceq 'hotspot' -or $kind -ceq 'projection' -or $kind -ceq 'wifi' -or $kind -ceq 'bluetooth') { Start-Sleep -Milliseconds 1200 }
    $answer.after = Read-Value $kind
    if ($null -ne $answer.after) { $answer.state = 'done' }
  }
  return $answer
}
function Test-Number($value, [long]$least, [long]$most) {
  return ($value -is [int] -or $value -is [long]) -and $value -ge $least -and $value -le $most
}
# Only these kinds, with exactly these fields and types, are accepted.
$reads = 'sound', 'screen', 'radios', 'power', 'display', 'tethering'
$levels = 'volume', 'brightness'
$switches = 'mute', 'micmute', 'wifi', 'bluetooth', 'hotspot'
$planNames = 'balanced', 'performance', 'saver'
$projections = 'internal', 'clone', 'extend', 'external'
function Test-Size($value) {
  if ($value -isnot [Management.Automation.PSCustomObject]) { return $false }
  $names = @($value.PSObject.Properties | ForEach-Object { $_.Name })
  if ($names.Count -ne 2 -or $names -cnotcontains 'width' -or $names -cnotcontains 'height') { return $false }
  return (Test-Number $value.width 640 16384) -and (Test-Number $value.height 480 16384)
}
# A saved network's name: 1 to 32 characters, none of them a control or
# formatting character.
function Test-NetworkName($value) {
  return ($value -is [string]) -and $value.Length -ge 1 -and $value.Length -le 32 -and ($value -cnotmatch '[\p{C}\p{Zl}\p{Zp}]')
}
function Test-Request($value) {
  if ($value -isnot [Management.Automation.PSCustomObject]) { return $false }
  if (!(Test-Number $value.id 1 2147483647) -or $value.kind -isnot [string]) { return $false }
  $names = @($value.PSObject.Properties | ForEach-Object { $_.Name })
  if ($names -cnotcontains 'id' -or $names -cnotcontains 'kind') { return $false }
  if ($reads -ccontains $value.kind) { return $names.Count -eq 2 }
  if ($names.Count -ne 3 -or $names -cnotcontains 'value') { return $false }
  if ($levels -ccontains $value.kind) { return (Test-Number $value.value 0 100) }
  if ($switches -ccontains $value.kind) { return ($value.value -is [bool]) }
  if ($value.kind -ceq 'lock' -or $value.kind -ceq 'keepdisplay') { return ($value.value -is [bool] -and $value.value) }
  if ($value.kind -ceq 'plan') { return ($value.value -is [string] -and $planNames -ccontains $value.value) }
  if ($value.kind -ceq 'projection') { return ($value.value -is [string] -and $projections -ccontains $value.value) }
  if ($value.kind -ceq 'refresh') { return (Test-Number $value.value 24 500) }
  if ($value.kind -ceq 'resolution') { return (Test-Size $value.value) }
  if ($value.kind -ceq 'wificonnect') { return (Test-NetworkName $value.value) }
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
      elseif ($request.kind -ceq 'radios') { $result = @{ wifi = (Get-RadioOn 'WiFi'); bluetooth = (Get-RadioOn 'Bluetooth') } }
      elseif ($request.kind -ceq 'power') { $result = @{ plan = (Get-Plan) } }
      elseif ($request.kind -ceq 'tethering') { $result = @{ on = (Get-HotspotOn) } }
      elseif ($request.kind -ceq 'display') {
        $mode = Get-Mode
        if ($null -eq $mode) { $result = @{ width = $null; height = $null; hz = $null; projection = (Get-Projection) } }
        else { $result = @{ width = $mode.width; height = $mode.height; hz = $mode.hz; projection = (Get-Projection) } }
      }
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
  // DM2b.
  wifi: "switch",
  bluetooth: "switch",
  hotspot: "switch",
  plan: "plan",
  projection: "projection",
  resolution: "size",
  refresh: "rate",
  keepdisplay: "lock",
  wificonnect: "network",
});
const readKinds = Object.freeze([
  "sound",
  "screen",
  "radios",
  "power",
  "display",
  "tethering",
]);
const plans = Object.freeze(["balanced", "performance", "saver"]);
const projections = Object.freeze(["internal", "clone", "extend", "external"]);
const most = 2 ** 31 - 1;
const whole = (n, least, top) =>
  Number.isSafeInteger(n) && n >= least && n <= top;
const plain = (value) =>
  !!value && typeof value === "object" && !Array.isArray(value);
const exactly = (value, keys) =>
  plain(value) && Object.keys(value).sort().join() === [...keys].sort().join();
// A saved network's name as the person said it: 1 to 32 characters, none a
// control or formatting character. It is only ever compared with Windows'
// own list, in the helper.
const networkName = (value) =>
  typeof value === "string" && /^[^\p{C}\p{Zl}\p{Zp}]{1,32}$/u.test(value);
const size = (value) =>
  exactly(value, ["width", "height"]) &&
  whole(value.width, 640, 16384) &&
  whole(value.height, 480, 16384);

function fits(kind, value) {
  const type = changeKinds[kind];
  if (type === "level") return whole(value, 0, 100);
  if (type === "switch") return typeof value === "boolean";
  if (type === "plan") return plans.includes(value);
  if (type === "projection") return projections.includes(value);
  if (type === "size") return size(value);
  if (type === "rate") return whole(value, 24, 500);
  if (type === "network") return networkName(value);
  return value === true;
}
// The value as it is sent: a copy, so nothing else rides along.
const copy = (kind, value) =>
  changeKinds[kind] === "size"
    ? { width: value.width, height: value.height }
    : value;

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
  return JSON.stringify({ id, kind, value: copy(kind, request.value) }) + "\n";
}

const level = (n) => n === null || whole(n, 0, 100);
const flag = (b) => b === null || typeof b === "boolean";
const oneOf = (list) => (v) => v === null || list.includes(v);
const pixels = (n) => n === null || whole(n, 1, 16384);
const rate = (n) => n === null || whole(n, 1, 1000);
const sizeOrNull = (v) =>
  v === null ||
  (exactly(v, ["width", "height"]) &&
    whole(v.width, 1, 16384) &&
    whole(v.height, 1, 16384));
const states = [
  "done",
  "same",
  "missing",
  "elevated",
  "failed",
  // DM2b: Windows doesn't let SkyFall use this here (SkyFall opens the
  // Settings page), and a display mode Windows doesn't list.
  "unsupported",
  "unlisted",
];
const valueChecks = {
  level,
  switch: flag,
  plan: oneOf(plans),
  projection: oneOf(projections),
  size: sizeOrNull,
  rate: (n) => n === null || whole(n, 24, 500),
};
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
  if (kind === "radios") {
    if (!exactly(value, ["wifi", "bluetooth"])) return null;
    if (!flag(value.wifi) || !flag(value.bluetooth)) return null;
    return { wifi: value.wifi, bluetooth: value.bluetooth };
  }
  if (kind === "power") {
    if (!exactly(value, ["plan"]) || !oneOf(plans)(value.plan)) return null;
    return { plan: value.plan };
  }
  if (kind === "tethering") {
    if (!exactly(value, ["on"]) || !flag(value.on)) return null;
    return { on: value.on };
  }
  if (kind === "display") {
    if (!exactly(value, ["width", "height", "hz", "projection"])) return null;
    const { width, height, hz, projection } = value;
    if (!pixels(width) || !pixels(height) || !rate(hz)) return null;
    if (!oneOf(projections)(projection)) return null;
    return { width, height, hz, projection };
  }
  if (typeof kind !== "string" || !Object.hasOwn(changeKinds, kind))
    return null;
  if (!exactly(value, ["state", "before", "after"])) return null;
  const { state, before, after } = value;
  if (!states.includes(state)) return null;
  const type = changeKinds[kind];
  const check = valueChecks[type];
  // A lock, keeping a display mode and connecting to a network report no
  // value at all.
  const ok = check
    ? check(before) && check(after)
    : before === null && after === null;
  if (!ok) return null;
  // A change that is said to be done has both values; one that wasn't tried
  // has no after value.
  if (check && ["done", "same"].includes(state))
    if (before === null || after === null) return null;
  if (["missing", "elevated", "unsupported", "unlisted"].includes(state))
    if (after !== null) return null;
  const cloned = (v) =>
    v !== null && typeof v === "object"
      ? { width: v.width, height: v.height }
      : v;
  return { state, before: cloned(before), after: cloned(after) };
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
  fits,
  plans,
  projections,
  readKinds,
  requestLine,
  resultData,
  script,
};
