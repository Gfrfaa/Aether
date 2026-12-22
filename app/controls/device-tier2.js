const { spawn } = require("node:child_process");
const { createClient, elevation } = require("./device");

// Tier 2 device operations (DM3, PRODUCT.md DEVICE-16 to DEVICE-20): closing
// an app or ending its process, emptying the Recycle Bin, sending old
// temporary files to the Recycle Bin, sleep, restart, shut down, sign out
// and cancelling a restart, and forgetting a saved Wi-Fi network. A fourth
// helper of the same kind as ./device.js and ./device-change.js (constant
// script, one JSON line per request, an allow-list of kinds with typed values
// checked on both sides), so the other helpers keep their tests.
//
// The helper issues its own tokens and keeps what they stand for: a process
// is { id, start time, program } (08-plan S3), a temporary-file plan is a list
// of { path, size, modified, file id } (S2, S7). Neither a path nor a program
// location ever leaves it. At action time each item is checked again; one
// that changed is skipped and counted, never looked up again. Aether's own
// processes, other sessions and Windows' own programs are refused. Files are
// recycled, not deleted. A helper whose token is elevated changes nothing
// (S6). Restart and shut down wait one minute, so they can be cancelled.
//
// Supported interfaces only: .NET's Process (CloseMainWindow, Kill), shell32
// (SHQueryRecycleBin, SHEmptyRecycleBin, SHFileOperation with undo),
// advapi32's InitiateSystemShutdownEx and AbortSystemShutdown, user32's
// ExitWindowsEx, powrprof's SetSuspendState and wlanapi's WlanDeleteProfile.
const script = String.raw`
$ErrorActionPreference = 'Stop'
$writer = [IO.StreamWriter]::new([Console]::OpenStandardOutput(), [Text.UTF8Encoding]::new($false))
$writer.AutoFlush = $true
# Load the modules from Windows' own folder, so nothing is searched for.
$modules = [IO.Path]::Combine($PSHOME, 'Modules')
foreach ($name in 'Microsoft.PowerShell.Utility', 'Microsoft.PowerShell.Management', 'CimCmdlets') {
  Import-Module -Name ([IO.Path]::Combine($modules, $name, $name + '.psd1'))
}
$native = $null
try {
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class AetherTier2 {
  struct SHQUERYRBINFO { public int cbSize; public long i64Size; public long i64NumItems; }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHQueryRecycleBin(string root, ref SHQUERYRBINFO info);
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHEmptyRecycleBin(IntPtr window, string root, uint flags);
  // Items and bytes in every Recycle Bin, or null.
  public static long[] Bin() {
    SHQUERYRBINFO info = new SHQUERYRBINFO();
    info.cbSize = Marshal.SizeOf(typeof(SHQUERYRBINFO));
    if (SHQueryRecycleBin(null, ref info) != 0) return null;
    return new long[] { info.i64NumItems, info.i64Size };
  }
  // Items and bytes in one drive's Recycle Bin, or null when that drive has
  // none Aether can read.
  public static long[] BinOn(string root) {
    SHQUERYRBINFO info = new SHQUERYRBINFO();
    info.cbSize = Marshal.SizeOf(typeof(SHQUERYRBINFO));
    if (SHQueryRecycleBin(root, ref info) != 0) return null;
    return new long[] { info.i64NumItems, info.i64Size };
  }
  // No confirmation, progress or sound: the person said yes in Aether.
  public static bool EmptyBin() { return SHEmptyRecycleBin(IntPtr.Zero, null, 7) == 0; }

  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct SHFILEOPSTRUCT {
    public IntPtr hwnd; public uint wFunc;
    [MarshalAs(UnmanagedType.LPWStr)] public string pFrom;
    [MarshalAs(UnmanagedType.LPWStr)] public string pTo;
    public ushort fFlags;
    [MarshalAs(UnmanagedType.Bool)] public bool fAnyOperationsAborted;
    public IntPtr hNameMappings;
    [MarshalAs(UnmanagedType.LPWStr)] public string lpszProgressTitle;
  }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHFileOperation(ref SHFILEOPSTRUCT operation);
  // To the Recycle Bin: FOF_ALLOWUNDO (0x40), with no confirmation (0x10),
  // progress (0x4) or error window (0x400). FOF_WANTNUKEWARNING (0x4000)
  // overrides the no-confirmation flag for one case: a file Windows would
  // delete for good instead of recycling (bin off, full or too small) gets
  // Windows' own warning, so it is never removed silently.
  public static int Recycle(string[] paths) {
    SHFILEOPSTRUCT operation = new SHFILEOPSTRUCT();
    operation.wFunc = 3;
    operation.pFrom = string.Join("\0", paths) + "\0\0";
    operation.fFlags = (ushort)(0x40 | 0x10 | 0x4 | 0x400 | 0x4000);
    return SHFileOperation(ref operation);
  }

  struct BY_HANDLE_FILE_INFORMATION {
    public uint attributes; public uint created1; public uint created2; public uint accessed1; public uint accessed2;
    public uint written1; public uint written2; public uint volume; public uint sizeHigh; public uint sizeLow;
    public uint links; public uint indexHigh; public uint indexLow;
  }
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern IntPtr CreateFile(string name, uint access, uint share, IntPtr security, uint disposition, uint flags, IntPtr template);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetFileInformationByHandle(IntPtr file, out BY_HANDLE_FILE_INFORMATION info);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  // The volume and file index Windows keeps for a file, without following a
  // link (FILE_FLAG_OPEN_REPARSE_POINT), or null.
  public static string FileId(string path) {
    IntPtr file = CreateFile(path, 0x80, 7, IntPtr.Zero, 3, 0x00200000 | 0x02000000, IntPtr.Zero);
    if (file == new IntPtr(-1)) return null;
    try {
      BY_HANDLE_FILE_INFORMATION info;
      if (!GetFileInformationByHandle(file, out info)) return null;
      return info.volume.ToString("x8") + "-" + info.indexHigh.ToString("x8") + info.indexLow.ToString("x8");
    } finally { CloseHandle(file); }
  }

  [StructLayout(LayoutKind.Sequential, Pack = 4)]
  struct TOKEN_PRIVILEGES { public uint count; public long luid; public uint attributes; }
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);
  [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool LookupPrivilegeValue(string system, string name, out long luid);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool AdjustTokenPrivileges(IntPtr token, bool disableAll, ref TOKEN_PRIVILEGES state, uint length, IntPtr previous, IntPtr returned);
  [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
  // The shut-down right every signed-in person holds, switched on for this
  // helper only. Nothing elevated.
  static bool ShutdownRight() {
    IntPtr token;
    if (!OpenProcessToken(GetCurrentProcess(), 0x20 | 0x8, out token)) return false;
    try {
      TOKEN_PRIVILEGES state = new TOKEN_PRIVILEGES();
      state.count = 1; state.attributes = 2;
      if (!LookupPrivilegeValue(null, "SeShutdownPrivilege", out state.luid)) return false;
      return AdjustTokenPrivileges(token, false, ref state, 0, IntPtr.Zero, IntPtr.Zero) && Marshal.GetLastWin32Error() == 0;
    } finally { CloseHandle(token); }
  }
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool InitiateSystemShutdownEx(string machine, string message, uint seconds, bool force, bool restart, uint reason);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool AbortSystemShutdown(string machine);
  [DllImport("user32.dll", SetLastError = true)] static extern bool ExitWindowsEx(uint flags, uint reason);
  [DllImport("powrprof.dll", SetLastError = true)] static extern bool SetSuspendState(bool hibernate, bool force, bool wakeEventsOff);
  // A planned restart or shut down in one minute (0x80000000: planned).
  // Apps aren't forced closed.
  public static bool Shutdown(bool restart) { return ShutdownRight() && InitiateSystemShutdownEx(null, null, 60, false, restart, 0x80000000); }
  public static bool Cancel() { return ShutdownRight() && AbortSystemShutdown(null); }
  public static bool SignOut() { return ExitWindowsEx(0, 0x80000000); }
  public static bool Sleep() { return SetSuspendState(false, false, false); }

  [DllImport("wlanapi.dll")] static extern uint WlanOpenHandle(uint version, IntPtr reserved, out uint negotiated, out IntPtr handle);
  [DllImport("wlanapi.dll")] static extern uint WlanCloseHandle(IntPtr handle, IntPtr reserved);
  [DllImport("wlanapi.dll")] static extern uint WlanEnumInterfaces(IntPtr handle, IntPtr reserved, out IntPtr list);
  [DllImport("wlanapi.dll")] static extern uint WlanGetProfileList(IntPtr handle, ref Guid adapter, IntPtr reserved, out IntPtr list);
  [DllImport("wlanapi.dll", CharSet = CharSet.Unicode)] static extern uint WlanDeleteProfile(IntPtr handle, ref Guid adapter, string name, IntPtr reserved);
  [DllImport("wlanapi.dll")] static extern void WlanFreeMemory(IntPtr memory);
  // Forgets a saved network whose name is exactly the one asked for: 1 done,
  // 0 no such network, -1 failed. Only names are listed; nothing leaves.
  public static int Forget(string name) {
    IntPtr handle, adapters = IntPtr.Zero;
    uint negotiated;
    if (WlanOpenHandle(2, IntPtr.Zero, out negotiated, out handle) != 0) return -1;
    try {
      if (WlanEnumInterfaces(handle, IntPtr.Zero, out adapters) != 0) return -1;
      int count = Marshal.ReadInt32(adapters), found = 0;
      for (int a = 0; a < count && a < 16; a++) {
        Guid adapter = (Guid)Marshal.PtrToStructure(new IntPtr(adapters.ToInt64() + 8 + a * 532), typeof(Guid));
        IntPtr profiles;
        if (WlanGetProfileList(handle, ref adapter, IntPtr.Zero, out profiles) != 0) continue;
        string match = null;
        try {
          int saved = Marshal.ReadInt32(profiles);
          for (int i = 0; i < saved && i < 1024; i++) {
            string listed = Marshal.PtrToStringUni(new IntPtr(profiles.ToInt64() + 8 + i * 516));
            if (string.Equals(listed, name, StringComparison.Ordinal)) { match = listed; break; }
          }
        } finally { WlanFreeMemory(profiles); }
        if (match == null) continue;
        if (WlanDeleteProfile(handle, ref adapter, match, IntPtr.Zero) != 0) return -1;
        found = 1;
      }
      return found;
    } finally {
      if (adapters != IntPtr.Zero) WlanFreeMemory(adapters);
      WlanCloseHandle(handle, IntPtr.Zero);
    }
  }
}
'@
$native = $true
} catch { $native = $null }
${elevation}
# Windows' own programs, security products, the sign-in and consent screens
# and the shell: never closed or ended, even when asked.
$protected = 'System', 'Idle', 'Registry', 'smss', 'csrss', 'wininit', 'winlogon', 'services', 'lsass', 'lsaiso', 'svchost', 'dwm', 'explorer', 'fontdrvhost', 'sihost', 'ctfmon', 'spoolsv', 'audiodg', 'MsMpEng', 'NisSrv', 'MpDefenderCoreService', 'SecurityHealthService', 'SecurityHealthSystray', 'SgrmBroker', 'consent', 'LogonUI', 'CredentialUIBroker', 'UserAccountControlSettings', 'taskmgr', 'powershell', 'conhost', 'ShellExperienceHost', 'StartMenuExperienceHost', 'SearchHost', 'TextInputHost', 'ApplicationFrameHost', 'SystemSettings', 'LockApp', 'RuntimeBroker', 'smartscreen', 'SecurityHealthHost', 'WindowsTerminal', 'cmd', 'pwsh'
# This session, and Aether's own program (the helper's parent): never touched.
$session = [Diagnostics.Process]::GetCurrentProcess().SessionId
$selfPath = $null
try {
  $parentId = [int](Get-CimInstance -ClassName 'Win32_Process' -Filter ('ProcessId = ' + [int]$PID) -Property @('ParentProcessId')).ParentProcessId
  $selfPath = ([Diagnostics.Process]::GetProcessById($parentId)).Path
} catch { $selfPath = $null }
function Test-Protected($process) {
  if ($null -eq $selfPath) { return $true }
  if ($process.SessionId -ne $session) { return $true }
  if ($protected -contains $process.ProcessName) { return $true }
  $path = $null
  try { $path = $process.Path } catch { return $true }
  return (-not $path) -or ($path -eq $selfPath)
}
# What each token stands for, issued here and nowhere else.
$issued = @{}
$tokenCount = 0
# A plain name for an app: its description, else its program name, never a
# path, at most 64 characters with no control characters.
function Get-AppName($process) {
  $name = $null
  try { $name = $process.MainModule.FileVersionInfo.FileDescription } catch { $name = $null }
  if ([string]::IsNullOrWhiteSpace($name) -or $name -match '[\\/:]') { $name = $process.ProcessName }
  $name = ($name -replace '[\p{C}\p{Zl}\p{Zp}]', '').Trim()
  if ($name.Length -gt 64) { $name = $name.Substring(0, 64) }
  return $name
}
function Get-Apps {
  if ($issued.Count -gt 4096) { $issued.Clear() }
  $list = [Collections.ArrayList]::new()
  foreach ($process in [Diagnostics.Process]::GetProcesses()) {
    try {
      if ($process.MainWindowHandle -eq [IntPtr]::Zero) { continue }
      if (Test-Protected $process) { continue }
      $name = Get-AppName $process
      if (-not $name) { continue }
      $script:tokenCount++
      $token = 'a' + $script:tokenCount
      $issued[$token] = @{ Id = $process.Id; Start = $process.StartTime.Ticks; Path = $process.Path }
      [void]$list.Add(@{ token = $token; name = $name })
      if ($list.Count -ge 64) { break }
    } catch {}
  }
  return ,$list.ToArray()
}
# Closes or ends the processes behind these tokens, each checked again by
# its start time and program first.
function Invoke-Apps([string]$kind, $tokens) {
  $answer = @{ state = 'failed'; done = 0; skipped = 0 }
  $gone = 0; $changed = 0; $refused = 0
  foreach ($token in $tokens) {
    $known = $issued[[string]$token]
    if ($null -eq $known) { $refused++; continue }
    $process = $null
    try { $process = [Diagnostics.Process]::GetProcessById([int]$known.Id) } catch { $gone++; continue }
    try {
      if ($process.StartTime.Ticks -ne $known.Start -or $process.Path -ne $known.Path) { $changed++; continue }
      if (Test-Protected $process) { $refused++; continue }
      if ($kind -ceq 'closeapp') { if ($process.CloseMainWindow()) { $answer.done++ } else { $changed++ } }
      else { $process.Kill(); $answer.done++ }
    } catch { $changed++ }
  }
  $answer.skipped = $gone + $changed + $refused
  if ($answer.done -gt 0 -and $answer.skipped -eq 0) { $answer.state = 'done' }
  elseif ($answer.done -gt 0) { $answer.state = 'partly' }
  elseif ($refused -gt 0) { $answer.state = 'refused' }
  elseif ($changed -gt 0) { $answer.state = 'changed' }
  elseif ($gone -gt 0) { $answer.state = 'gone' }
  return $answer
}
function Get-Bin {
  if ($null -eq $native) { return $null }
  $found = [AetherTier2]::Bin()
  if ($null -eq $found) { return $null }
  return @{ items = [long]$found[0]; bytes = [long]$found[1] }
}
# Temporary files: the person's own temp folder only, older than a day, at
# most 64 MB each and 2,000 in all, never through a link (ReparsePoint). Only
# the newest plan is kept, and its paths never leave the helper.
$plans = @{}
$planCount = 0
function Test-Linked([string]$root, [string]$path) {
  $folder = [IO.Path]::GetDirectoryName($path)
  while ($folder -and $folder.Length -gt $root.TrimEnd('\').Length) {
    if (([IO.File]::GetAttributes($folder) -band [IO.FileAttributes]::ReparsePoint) -ne 0) { return $true }
    $folder = [IO.Path]::GetDirectoryName($folder)
  }
  return $false
}
# The account's own known temp folder (LocalApplicationData\Temp), never TEMP
# or TMP as Aether inherited them (final review 1, finding 2). Refused when
# it is a network path, missing, a link, or the profile or a folder above it.
function Get-TempRoot {
  $local = [Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)
  $userHome = [Environment]::GetFolderPath([Environment+SpecialFolder]::UserProfile)
  if (-not $local -or -not $userHome) { return $null }
  $root = [IO.Path]::GetFullPath([IO.Path]::Combine($local, 'Temp')).TrimEnd('\') + '\'
  $profileRoot = [IO.Path]::GetFullPath($userHome).TrimEnd('\') + '\'
  if ($root.StartsWith('\\') -or $root.Length -lt 4) { return $null }
  if ($profileRoot.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { return $null }
  if (-not [IO.Directory]::Exists($root)) { return $null }
  $folder = $root.TrimEnd('\')
  while ($folder -and $folder.Length -gt 3) {
    if (([IO.File]::GetAttributes($folder) -band [IO.FileAttributes]::ReparsePoint) -ne 0) { return $null }
    $folder = [IO.Path]::GetDirectoryName($folder)
  }
  return $root
}
function Get-TempPlan {
  if ($null -eq $native) { return $null }
  $root = Get-TempRoot
  if ($null -eq $root) { return @{ refused = 'folder' } }
  if ($null -eq [AetherTier2]::BinOn([IO.Path]::GetPathRoot($root))) { return @{ refused = 'bin' } }
  $cutoff = [DateTime]::UtcNow.AddDays(-1).Ticks
  $files = [Collections.ArrayList]::new()
  [long]$bytes = 0
  $folders = [Collections.Stack]::new()
  $folders.Push($root)
  while ($folders.Count -gt 0 -and $files.Count -lt 2000) {
    $folder = $folders.Pop()
    try {
      foreach ($entry in [IO.DirectoryInfo]::new($folder).EnumerateFileSystemInfos()) {
        if (($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { continue }
        if ($entry -is [IO.DirectoryInfo]) { $folders.Push($entry.FullName); continue }
        if ($entry.LastWriteTimeUtc.Ticks -gt $cutoff -or $entry.Length -gt 67108864) { continue }
        $id = [AetherTier2]::FileId($entry.FullName)
        if (-not $id) { continue }
        [void]$files.Add(@{ Path = $entry.FullName; Size = $entry.Length; Modified = $entry.LastWriteTimeUtc.Ticks; Id = $id })
        $bytes += $entry.Length
        if ($files.Count -ge 2000) { break }
      }
    } catch {}
  }
  $script:planCount++
  $token = 'p' + $script:planCount
  $plans.Clear()
  $plans[$token] = @{ Root = $root; Files = $files.ToArray() }
  return @{ plan = $token; items = $files.Count; bytes = $bytes; folder = $root.TrimEnd('\') }
}
function Invoke-CleanTemp([string]$token) {
  $answer = @{ state = 'failed'; done = 0; skipped = 0 }
  $plan = $plans[$token]
  if ($null -eq $plan) { $answer.state = 'changed'; return $answer }
  $plans.Remove($token)
  $ready = [Collections.ArrayList]::new()
  foreach ($file in $plan.Files) {
    try {
      $full = [IO.Path]::GetFullPath($file.Path)
      $info = [IO.FileInfo]::new($full)
      $same = $full.StartsWith($plan.Root, [StringComparison]::OrdinalIgnoreCase) -and $info.Exists -and (($info.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0) -and $info.Length -eq $file.Size -and $info.LastWriteTimeUtc.Ticks -eq $file.Modified -and ([AetherTier2]::FileId($full) -ceq $file.Id) -and -not (Test-Linked $plan.Root $full)
      if ($same) { [void]$ready.Add($full) } else { $answer.skipped++ }
    } catch { $answer.skipped++ }
  }
  $drive = [IO.Path]::GetPathRoot($plan.Root)
  $before = [AetherTier2]::BinOn($drive)
  for ($at = 0; $at -lt $ready.Count; $at += 200) {
    $chunk = $ready.GetRange($at, [Math]::Min(200, $ready.Count - $at)).ToArray()
    try { [void][AetherTier2]::Recycle($chunk) } catch {}
  }
  foreach ($path in $ready) { if ([IO.File]::Exists($path)) { $answer.skipped++ } else { $answer.done++ } }
  # Gone is not the same as recycled: the drive's bin must have grown by at
  # least as many items, or the answer says some may be deleted for good.
  $after = [AetherTier2]::BinOn($drive)
  if ($answer.done -gt 0 -and ($null -eq $before -or $null -eq $after -or ($after[0] - $before[0]) -lt $answer.done)) { $answer.state = 'removed'; return $answer }
  if ($answer.done -gt 0 -and $answer.skipped -eq 0) { $answer.state = 'done' }
  elseif ($answer.done -gt 0) { $answer.state = 'partly' }
  elseif ($answer.skipped -gt 0) { $answer.state = 'changed' }
  return $answer
}
$sleepAfter = $false
function Invoke-Change([string]$kind, $value) {
  $answer = @{ state = 'failed'; done = 0; skipped = 0 }
  if (Test-Elevated) { $answer.state = Get-ElevatedState; return $answer }
  if ($null -eq $native) { return $answer }
  if ($kind -ceq 'closeapp' -or $kind -ceq 'endprocess') { return Invoke-Apps $kind $value }
  if ($kind -ceq 'cleantemp') { return Invoke-CleanTemp ([string]$value) }
  if ($kind -ceq 'emptybin') {
    $now = Get-Bin
    if ($null -eq $now) { return $answer }
    if ($now.items -ne $value.items -or $now.bytes -ne $value.bytes) { $answer.state = 'changed'; $answer.skipped = 1; return $answer }
    if ([AetherTier2]::EmptyBin()) { $answer.state = 'done'; $answer.done = 1 }
    return $answer
  }
  if ($kind -ceq 'forgetwifi') {
    $found = [AetherTier2]::Forget([string]$value)
    if ($found -eq 1) { $answer.state = 'done'; $answer.done = 1 } elseif ($found -eq 0) { $answer.state = 'missing' }
    return $answer
  }
  if ($kind -ceq 'power') {
    $ok = $false
    if ($value -ceq 'restart') { $ok = [AetherTier2]::Shutdown($true) }
    elseif ($value -ceq 'shutdown') { $ok = [AetherTier2]::Shutdown($false) }
    elseif ($value -ceq 'signout') { $ok = [AetherTier2]::SignOut() }
    elseif ($value -ceq 'cancel') { $ok = [AetherTier2]::Cancel() }
    elseif ($value -ceq 'sleep') { $script:sleepAfter = $true; $ok = $true }
    if ($ok) { $answer.state = 'done'; $answer.done = 1 }
    return $answer
  }
  return $answer
}
function Test-Number($value, [long]$least, [long]$most) {
  return ($value -is [int] -or $value -is [long]) -and $value -ge $least -and $value -le $most
}
$reads = 'self', 'apps', 'bin', 'temp'
$powers = 'sleep', 'restart', 'shutdown', 'signout', 'cancel'
function Test-Tokens($value) {
  if ($value -isnot [Object[]] -or $value.Count -lt 1 -or $value.Count -gt 8) { return $false }
  foreach ($token in $value) { if ($token -isnot [string] -or $token -cnotmatch '^a[0-9]{1,9}$') { return $false } }
  return $true
}
function Test-Counts($value) {
  if ($value -isnot [Management.Automation.PSCustomObject]) { return $false }
  $names = @($value.PSObject.Properties | ForEach-Object { $_.Name })
  if ($names.Count -ne 2 -or $names -cnotcontains 'items' -or $names -cnotcontains 'bytes') { return $false }
  return (Test-Number $value.items 0 1000000000) -and (Test-Number $value.bytes 0 9007199254740991)
}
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
  if ($value.kind -ceq 'closeapp' -or $value.kind -ceq 'endprocess') { return (Test-Tokens $value.value) }
  if ($value.kind -ceq 'emptybin') { return (Test-Counts $value.value) }
  if ($value.kind -ceq 'cleantemp') { return ($value.value -is [string] -and $value.value -cmatch '^p[0-9]{1,9}$') }
  if ($value.kind -ceq 'power') { return ($value.value -is [string] -and $powers -ccontains $value.value) }
  if ($value.kind -ceq 'forgetwifi') { return (Test-NetworkName $value.value) }
  return $false
}
function Read-Request([string]$text) {
  $value = $null
  try { if ($text.Length -le 256) { $value = ConvertFrom-Json -InputObject $text } } catch { $value = $null }
  # The comma keeps an array an array, so it can't pass as one request.
  return ,$value
}
function Send-Line($value) {
  $writer.WriteLine((ConvertTo-Json -InputObject $value -Depth 5 -Compress))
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
      if ($request.kind -ceq 'self') {
        $elevated = [bool](Test-Elevated)
        $result = @{ elevated = $elevated; uacOff = $elevated -and (Get-ElevatedState) -ceq 'uacoff' }
        # The token decides the refusal. The saved setting can only change the advice.
        if ($result.uacOff) {
          try {
            $lua = [Microsoft.Win32.Registry]::GetValue('HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System', 'EnableLUA', $null)
            if ($lua -is [int] -and $lua -eq 1) { $result.restartRequired = $true }
          } catch {}
        }
      }
      elseif ($request.kind -ceq 'apps') { $apps = Get-Apps; $result = @{ apps = [object[]]$apps } }
      elseif ($request.kind -ceq 'bin') { $result = Get-Bin }
      elseif ($request.kind -ceq 'temp') { $result = Get-TempPlan }
      else { $result = Invoke-Change $request.kind $request.value }
    } catch {
      $result = $null
    }
    Send-Line @{ id = $id; result = $result }
    # Sleep only after the answer has gone: the helper's reply would
    # otherwise wait for the computer to wake.
    if ($sleepAfter) { $sleepAfter = $false; try { [void][AetherTier2]::Sleep() } catch {} }
  }
  $line = [Console]::ReadLine()
}
`;

const changeKinds = Object.freeze({
  closeapp: "tokens",
  endprocess: "tokens",
  emptybin: "counts",
  cleantemp: "plan",
  power: "power",
  forgetwifi: "network",
});
const readKinds = Object.freeze(["self", "apps", "bin", "temp"]);
const powers = Object.freeze([
  "sleep",
  "restart",
  "shutdown",
  "signout",
  "cancel",
]);
const most = 2 ** 31 - 1;
const whole = (n, least, top) =>
  Number.isSafeInteger(n) && n >= least && n <= top;
const plain = (value) =>
  !!value && typeof value === "object" && !Array.isArray(value);
const exactly = (value, keys) =>
  plain(value) && Object.keys(value).sort().join() === [...keys].sort().join();
const appToken = (t) => typeof t === "string" && /^a[0-9]{1,9}$/.test(t);
const planToken = (t) => typeof t === "string" && /^p[0-9]{1,9}$/.test(t);
const networkName = (value) =>
  typeof value === "string" && /^[^\p{C}\p{Zl}\p{Zp}]{1,32}$/u.test(value);
const counts = (v) =>
  exactly(v, ["items", "bytes"]) &&
  whole(v.items, 0, 1e9) &&
  whole(v.bytes, 0, Number.MAX_SAFE_INTEGER);

function fits(kind, value) {
  const type = changeKinds[kind];
  if (type === "tokens")
    return (
      Array.isArray(value) &&
      value.length >= 1 &&
      value.length <= 8 &&
      value.every(appToken)
    );
  if (type === "counts") return counts(value);
  if (type === "plan") return planToken(value);
  if (type === "power") return powers.includes(value);
  if (type === "network") return networkName(value);
  return false;
}
const copy = (kind, value) =>
  changeKinds[kind] === "tokens"
    ? [...value]
    : changeKinds[kind] === "counts"
      ? { items: value.items, bytes: value.bytes }
      : value;

// The only lines the Tier 2 helper is ever sent. Null for anything else.
function requestLine(request) {
  if (!plain(request) || !whole(request.id, 1, most)) return null;
  const { id, kind } = request;
  if (typeof kind !== "string") return null;
  if (readKinds.includes(kind))
    return exactly(request, ["id", "kind"])
      ? JSON.stringify({ id, kind }) + "\n"
      : null;
  if (!Object.hasOwn(changeKinds, kind)) return null;
  if (!exactly(request, ["id", "kind", "value"])) return null;
  if (!fits(kind, request.value)) return null;
  return JSON.stringify({ id, kind, value: copy(kind, request.value) }) + "\n";
}

// A plain app name: at most 64 characters, no control characters and
// nothing that looks like a path.
const appName = (name) =>
  typeof name === "string" && /^[^\p{C}\p{Zl}\p{Zp}\\/:]{1,64}$/u.test(name);
const states = [
  "removed",
  "done",
  "partly",
  "changed",
  "gone",
  "refused",
  "missing",
  "elevated",
  "uacoff",
  "failed",
];
// A local drive path such as C:\Users\Sam\AppData\Local\Temp: no network
// path, no control characters, at most 260 characters.
const tempFolder = (v) =>
  typeof v === "string" &&
  v.length <= 260 &&
  /^[A-Za-z]:\\[^\u0000-\u001f\u007f]*$/u.test(v) &&
  !v.includes("..");
// A reply as the helper sent it, checked and copied, or null.
function resultData(kind, value) {
  if (kind === "self") {
    if (
      exactly(value, ["elevated", "uacOff", "restartRequired"]) &&
      value.elevated === true &&
      value.uacOff === true &&
      value.restartRequired === true
    )
      return { elevated: true, uacOff: true, restartRequired: true };
    if (
      !exactly(value, ["elevated", "uacOff"]) ||
      typeof value.elevated !== "boolean" ||
      typeof value.uacOff !== "boolean"
    )
      return null;
    return { elevated: value.elevated, uacOff: value.uacOff };
  }
  if (kind === "apps") {
    if (!exactly(value, ["apps"]) || !Array.isArray(value.apps)) return null;
    if (value.apps.length > 64) return null;
    const apps = [];
    for (const app of value.apps) {
      if (!exactly(app, ["token", "name"])) return null;
      if (!appToken(app.token) || !appName(app.name)) return null;
      apps.push({ token: app.token, name: app.name });
    }
    return { apps };
  }
  if (kind === "bin") return counts(value) ? { ...value } : null;
  if (kind === "temp") {
    if (exactly(value, ["refused"]))
      return value.refused === "folder" || value.refused === "bin"
        ? { refused: value.refused }
        : null;
    if (!exactly(value, ["plan", "items", "bytes", "folder"])) return null;
    if (!planToken(value.plan)) return null;
    if (!whole(value.items, 0, 2000) || !whole(value.bytes, 0, 2 ** 53 - 1))
      return null;
    // The temp folder itself, shown in the question; never a file in it.
    if (!tempFolder(value.folder)) return null;
    return {
      plan: value.plan,
      items: value.items,
      bytes: value.bytes,
      folder: value.folder,
    };
  }
  if (typeof kind !== "string" || !Object.hasOwn(changeKinds, kind))
    return null;
  if (!exactly(value, ["state", "done", "skipped"])) return null;
  if (!states.includes(value.state)) return null;
  if (!whole(value.done, 0, 2000) || !whole(value.skipped, 0, 2000))
    return null;
  return { state: value.state, done: value.done, skipped: value.skipped };
}

const protocol = {
  changes: true,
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

// Starts on the first Tier 2 question, answers one at a time, leaves after a
// minute without work, like the other helpers.
function createTier2Helper(
  start = process.platform === "win32" && spawn,
  limits,
) {
  const client = createClient(start, limits, protocol);
  return {
    read: (kind, options) =>
      readKinds.includes(kind)
        ? client.ask({ kind }, options)
        : Promise.resolve(null),
    change: (kind, value, options) =>
      Object.hasOwn(changeKinds, kind) && fits(kind, value)
        ? client.ask({ kind, value: copy(kind, value) }, options)
        : Promise.resolve(null),
    close: client.close,
  };
}

module.exports = {
  createTier2Helper,
  changeKinds,
  fits,
  powers,
  readKinds,
  requestLine,
  resultData,
  script,
};
