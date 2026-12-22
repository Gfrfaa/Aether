const { spawn } = require("node:child_process");

// Read-only facts about this Windows computer (DM1, PRODUCT.md DEVICE-1 to
// DEVICE-7). The same helper style as the UI Automation one in ./windows.js:
// Windows PowerShell started with a constant script, one JSON line per
// request, and an allow-list of request kinds checked on both sides. It is a
// second instance (QUESTIONS.md Q6), so a slow WMI query never delays the UI
// Automation answers input deadlines depend on. It starts on the first
// question, answers one at a time, and leaves after a minute without work.
// Nothing is watched while idle.
//
// The script below is entirely constant. Only requestLine() lines travel over
// stdin: a request number and one of six fixed kinds. Nothing in a request is
// run, loaded, used as a path or put into a query. It uses supported Windows
// interfaces only (CIM/WMI classes and .NET's process list), never reads a
// serial number, a volume label, a network name or address, an account name,
// a program's path or command line, and changes nothing.
const script = String.raw`
$ErrorActionPreference = 'Stop'
$writer = [IO.StreamWriter]::new([Console]::OpenStandardOutput(), [Text.UTF8Encoding]::new($false))
$writer.AutoFlush = $true
# Load the modules from Windows' own folder, so nothing is searched for.
$modules = [IO.Path]::Combine($PSHOME, 'Modules')
foreach ($name in 'Microsoft.PowerShell.Utility', 'Microsoft.PowerShell.Management', 'CimCmdlets') {
  Import-Module -Name ([IO.Path]::Combine($modules, $name, $name + '.psd1'))
}
# One CIM class, a fixed list of properties, a fixed filter. An array, even
# of one or none, or null when Windows doesn't have the class or refuses.
function Get-Cim([string]$class, [string[]]$properties, [string]$filter, [string]$space) {
  $options = @{ ClassName = $class; Property = $properties; OperationTimeoutSec = 5 }
  if ($filter) { $options.Filter = $filter }
  if ($space) { $options.Namespace = $space }
  try { return ,@(Get-CimInstance @options) } catch { return $null }
}
function Limit-Name([string]$name) {
  if ($name.Length -gt 64) { return $name.Substring(0, 64) }
  return $name
}
# Processor time of every process but Idle and this helper, by id.
function Get-Times {
  $times = @{}
  foreach ($process in [Diagnostics.Process]::GetProcesses()) {
    try {
      if ($process.Id -ne 0 -and $process.Id -ne $PID) {
        $times[$process.Id] = @($process.ProcessName, $process.TotalProcessorTime.Ticks)
      }
    } catch {} finally { $process.Dispose() }
  }
  return $times
}
# The five programs that used the processor most over half a second, by name,
# as a share of all processors, the way Task Manager counts it.
function Get-TopCpu {
  $before = Get-Times
  $clock = [Diagnostics.Stopwatch]::StartNew()
  Start-Sleep -Milliseconds 500
  $after = Get-Times
  $span = [double]$clock.Elapsed.Ticks * [Environment]::ProcessorCount
  $names = @{}
  foreach ($key in $after.Keys) {
    $old = $before[$key]
    $new = $after[$key]
    if ($null -ne $old -and $old[0] -ceq $new[0] -and $new[1] -ge $old[1]) {
      $names[$new[0]] = [double]$names[$new[0]] + ($new[1] - $old[1])
    }
  }
  $names.GetEnumerator() | Sort-Object -Property Value -Descending | Select-Object -First 5 | ForEach-Object {
    @{ name = (Limit-Name $_.Key); percent = [Math]::Round([Math]::Min(100, 100 * $_.Value / $span), 1) }
  }
}
# The five programs using the most memory (working set), by name.
function Get-TopMemory {
  $names = @{}
  foreach ($process in [Diagnostics.Process]::GetProcesses()) {
    try {
      if ($process.Id -ne 0 -and $process.Id -ne $PID) {
        $names[$process.ProcessName] = [double]$names[$process.ProcessName] + $process.WorkingSet64
      }
    } catch {} finally { $process.Dispose() }
  }
  $names.GetEnumerator() | Sort-Object -Property Value -Descending | Select-Object -First 5 | ForEach-Object {
    @{ name = (Limit-Name $_.Key); bytes = [double]$_.Value }
  }
}
function Read-Cpu {
  $load = $null
  $rows = Get-Cim 'Win32_Processor' @('LoadPercentage')
  if ($null -ne $rows) {
    $values = @($rows | Where-Object { $null -ne $_.LoadPercentage } | ForEach-Object { [double]$_.LoadPercentage })
    if ($values.Count) { $load = [Math]::Min(100, ($values | Measure-Object -Average).Average) }
  }
  return @{ load = $load; cores = [Environment]::ProcessorCount; top = [object[]]@(Get-TopCpu) }
}
function Read-Memory {
  $total = $null
  $free = $null
  $rows = Get-Cim 'Win32_OperatingSystem' @('TotalVisibleMemorySize', 'FreePhysicalMemory')
  if ($null -ne $rows -and $rows.Count -and $rows[0].TotalVisibleMemorySize -and $null -ne $rows[0].FreePhysicalMemory) {
    $total = [double]$rows[0].TotalVisibleMemorySize * 1024
    $free = [Math]::Min($total, [double]$rows[0].FreePhysicalMemory * 1024)
  }
  return @{ total = $total; free = $free; top = [object[]]@(Get-TopMemory) }
}
# The busiest kind of engine, as Task Manager shows, and dedicated memory in use.
function Read-Gpu {
  $load = $null
  $used = $null
  $engines = Get-Cim 'Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine' @('Name', 'UtilizationPercentage')
  if ($null -ne $engines -and $engines.Count) {
    $types = @{}
    foreach ($engine in $engines) {
      if ([string]$engine.Name -cmatch 'engtype_([A-Za-z0-9]+)') {
        $types[$Matches[1]] = [double]$types[$Matches[1]] + [double]$engine.UtilizationPercentage
      }
    }
    if ($types.Count) { $load = [Math]::Min(100, ($types.Values | Measure-Object -Maximum).Maximum) }
  }
  $memory = Get-Cim 'Win32_PerfFormattedData_GPUPerformanceCounters_GPUAdapterMemory' @('DedicatedUsage')
  if ($null -ne $memory -and $memory.Count) {
    $used = [double]($memory | Measure-Object -Property DedicatedUsage -Sum).Sum
  }
  return @{ load = $load; used = $used }
}
# Local fixed drives only: their letter, size and free space. Never the label.
function Read-Disks {
  $rows = Get-Cim 'Win32_LogicalDisk' @('DeviceID', 'Size', 'FreeSpace') 'DriveType = 3'
  if ($null -eq $rows) { return $null }
  $drives = foreach ($row in $rows) {
    if ([string]$row.DeviceID -cmatch '^[A-Z]:\z' -and $row.Size -gt 0 -and $null -ne $row.FreeSpace) {
      @{ drive = [string]$row.DeviceID; size = [double]$row.Size; free = [Math]::Min([double]$row.Size, [double]$row.FreeSpace) }
    }
  }
  # Piping nothing would pass one null along, so nulls are dropped first.
  return @{ drives = [object[]]@($drives | Where-Object { $null -ne $_ } | Select-Object -First 26) }
}
function Read-Battery {
  $rows = Get-Cim 'Win32_Battery' @('EstimatedChargeRemaining', 'BatteryStatus', 'EstimatedRunTime')
  if ($null -eq $rows) { return $null }
  $answer = @{ present = $false; percent = $null; power = $null; minutes = $null; health = $null }
  if ($rows.Count -eq 0) { return $answer }
  $answer.present = $true
  $levels = @($rows | Where-Object { $null -ne $_.EstimatedChargeRemaining } | ForEach-Object { [double]$_.EstimatedChargeRemaining })
  if ($levels.Count) { $answer.percent = [Math]::Min(100, ($levels | Measure-Object -Average).Average) }
  $status = [int]$rows[0].BatteryStatus
  if ($status -ge 6 -and $status -le 9) { $answer.power = 'charging' }
  elseif ($status -eq 2 -or $status -eq 3) { $answer.power = 'plugged' }
  elseif ($status -eq 1 -or $status -eq 4 -or $status -eq 5) { $answer.power = 'battery' }
  $time = $rows[0].EstimatedRunTime
  if ($answer.power -ceq 'battery' -and $null -ne $time -and $time -ge 0 -and $time -lt 100000) { $answer.minutes = [int]$time }
  # Capacity now against capacity when new. Windows may keep this from a
  # program that isn't elevated; then health stays unknown.
  $full = Get-Cim 'BatteryFullChargedCapacity' @('FullChargedCapacity') $null 'root\wmi'
  $design = Get-Cim 'BatteryStaticData' @('DesignedCapacity') $null 'root\wmi'
  if ($null -ne $full -and $full.Count -and $null -ne $design -and $design.Count) {
    $now = [double]($full | Measure-Object -Property FullChargedCapacity -Sum).Sum
    $new = [double]($design | Measure-Object -Property DesignedCapacity -Sum).Sum
    if ($new -gt 0 -and $now -ge 0) { $answer.health = [Math]::Round([Math]::Min(200, 100 * $now / $new), 1) }
  }
  return $answer
}
function Read-Uptime {
  $rows = Get-Cim 'Win32_OperatingSystem' @('LastBootUpTime')
  if ($null -eq $rows -or $rows.Count -eq 0 -or $null -eq $rows[0].LastBootUpTime) { return $null }
  $seconds = [long]([DateTime]::Now - $rows[0].LastBootUpTime).TotalSeconds
  if ($seconds -lt 0) { return $null }
  return @{ seconds = $seconds }
}
function Test-Number($value, [long]$least, [long]$most) {
  return ($value -is [int] -or $value -is [long]) -and $value -ge $least -and $value -le $most
}
# Only these kinds, with exactly these two fields, are accepted.
$kinds = 'cpu', 'memory', 'gpu', 'disks', 'battery', 'uptime'
function Test-Request($value) {
  if ($value -isnot [Management.Automation.PSCustomObject]) { return $false }
  if (!(Test-Number $value.id 1 2147483647) -or $value.kind -isnot [string]) { return $false }
  if ($kinds -cnotcontains $value.kind) { return $false }
  $names = @($value.PSObject.Properties | ForEach-Object { $_.Name })
  return $names.Count -eq 2 -and $names -ccontains 'id' -and $names -ccontains 'kind'
}
function Read-Request([string]$text) {
  $value = $null
  try { if ($text.Length -le 256) { $value = ConvertFrom-Json -InputObject $text } } catch { $value = $null }
  # The comma keeps an array an array, so it can't pass as one request.
  return ,$value
}
function Send-Line($value) {
  $writer.WriteLine((ConvertTo-Json -InputObject $value -Depth 6 -Compress))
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
    $facts = $null
    try {
      if ($request.kind -ceq 'cpu') { $facts = Read-Cpu }
      elseif ($request.kind -ceq 'memory') { $facts = Read-Memory }
      elseif ($request.kind -ceq 'gpu') { $facts = Read-Gpu }
      elseif ($request.kind -ceq 'disks') { $facts = Read-Disks }
      elseif ($request.kind -ceq 'battery') { $facts = Read-Battery }
      elseif ($request.kind -ceq 'uptime') { $facts = Read-Uptime }
    } catch {
      $facts = $null
    }
    Send-Line @{ id = $id; facts = $facts }
  }
  $line = [Console]::ReadLine()
}
`;

const deviceKinds = Object.freeze([
  "cpu",
  "memory",
  "gpu",
  "disks",
  "battery",
  "uptime",
]);
const most = 2 ** 31 - 1;
const whole = (n, least, top) =>
  Number.isSafeInteger(n) && n >= least && n <= top;

// The only lines the helper is ever sent. Null for anything else.
function requestLine(request) {
  if (!request || typeof request !== "object" || Array.isArray(request))
    return null;
  const keys = Object.keys(request);
  if (
    keys.length !== 2 ||
    !keys.includes("id") ||
    !keys.includes("kind") ||
    !whole(request.id, 1, most) ||
    typeof request.kind !== "string" ||
    !deviceKinds.includes(request.kind)
  )
    return null;
  return JSON.stringify({ id: request.id, kind: request.kind }) + "\n";
}

// Facts as the helper reported them, checked and copied. Anything odd is
// unknown (null); a value Windows doesn't report is null inside the facts.
const plain = (value) =>
  !!value && typeof value === "object" && !Array.isArray(value);
const exactly = (value, keys) =>
  plain(value) && Object.keys(value).sort().join() === [...keys].sort().join();
const amount = (n, top = Number.MAX_SAFE_INTEGER) =>
  n === null || (Number.isFinite(n) && n >= 0 && n <= top);
const bytes = 2 ** 53;
// A program's name: bounded display text, never anything else.
const name = (text) =>
  typeof text === "string" &&
  text.length >= 1 &&
  text.length <= 64 &&
  !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(text);
function top(list, measure, limit) {
  if (!Array.isArray(list) || list.length > 5) return null;
  const rows = [];
  for (const row of list) {
    if (
      !exactly(row, ["name", measure]) ||
      !name(row.name) ||
      row[measure] === null ||
      !amount(row[measure], limit)
    )
      return null;
    rows.push({ name: row.name, [measure]: row[measure] });
  }
  return rows;
}
const shapes = {
  cpu(value) {
    if (!exactly(value, ["load", "cores", "top"])) return null;
    const { load, cores } = value;
    const rows = top(value.top, "percent", 100);
    if (
      !amount(load, 100) ||
      !(cores === null || whole(cores, 1, 4096)) ||
      !rows
    )
      return null;
    return { load, cores, top: rows };
  },
  memory(value) {
    if (!exactly(value, ["total", "free", "top"])) return null;
    const { total, free } = value;
    const rows = top(value.top, "bytes", bytes);
    if (
      !amount(total, bytes) ||
      !amount(free, bytes) ||
      (total === null) !== (free === null) ||
      (total !== null && (total <= 0 || free > total)) ||
      !rows
    )
      return null;
    return { total, free, top: rows };
  },
  gpu(value) {
    if (!exactly(value, ["load", "used"])) return null;
    const { load, used } = value;
    if (!amount(load, 100) || !amount(used, bytes)) return null;
    return { load, used };
  },
  disks(value) {
    if (
      !exactly(value, ["drives"]) ||
      !Array.isArray(value.drives) ||
      value.drives.length > 26
    )
      return null;
    const drives = [];
    for (const row of value.drives) {
      if (
        !exactly(row, ["drive", "size", "free"]) ||
        typeof row.drive !== "string" ||
        !/^[A-Z]:$/.test(row.drive) ||
        !(Number.isFinite(row.size) && row.size > 0 && row.size <= bytes) ||
        !(Number.isFinite(row.free) && row.free >= 0 && row.free <= row.size)
      )
        return null;
      drives.push({ drive: row.drive, size: row.size, free: row.free });
    }
    if (new Set(drives.map((d) => d.drive)).size !== drives.length) return null;
    return { drives };
  },
  battery(value) {
    const keys = ["present", "percent", "power", "minutes", "health"];
    if (!exactly(value, keys) || typeof value.present !== "boolean")
      return null;
    const { present, percent, power, minutes, health } = value;
    if (
      !amount(percent, 100) ||
      !(power === null || ["battery", "plugged", "charging"].includes(power)) ||
      !(minutes === null || whole(minutes, 0, 100_000)) ||
      !amount(health, 200)
    )
      return null;
    // No battery means nothing else about it.
    if (!present && [percent, power, minutes, health].some((v) => v !== null))
      return null;
    return { present, percent, power, minutes, health };
  },
  uptime(value) {
    if (!exactly(value, ["seconds"])) return null;
    // Ten years is longer than any computer stays on.
    if (!whole(value.seconds, 0, 10 * 366 * 86400)) return null;
    return { seconds: value.seconds };
  },
};
function factsData(kind, value) {
  if (typeof kind !== "string" || !Object.hasOwn(shapes, kind)) return null;
  try {
    return shapes[kind](value);
  } catch {
    return null;
  }
}

// One helper answers every device question, one at a time, in the order
// asked. It starts on the first question and leaves after `idle` ms without
// work, so nothing runs and nothing is asked while Aether is idle. A question
// it doesn't answer within `timeout` ms is null and the helper, which is then
// stuck, is ended; the next question starts a fresh one. One that can't start
// twice isn't started again until close().
//
// `protocol` names the helper's constant `script`, the reply field that
// carries an answer, `line(job)` (the only text ever written to the helper,
// or null to refuse the job) and `data(job, value)` (the checked answer, or
// null). The read-only facts below and the Tier 1 changes in
// ./device-change.js each use their own (DM2).
function createClient(start, limits, protocol) {
  const {
    timeout = 10_000,
    idle = 60_000,
    startup = 30_000,
    waiting = 8,
  } = limits ?? {};
  const { script: command, field } = protocol;
  const answerKeys = [field, "id"].sort().join();
  let helper,
    count = 0,
    failures = 0;
  const queue = [];

  function settle(job, value, keepTimer = false) {
    if (job.done) return;
    job.done = true;
    if (!keepTimer) clearTimeout(job.timer);
    job.signal?.removeEventListener("abort", job.abort);
    job.resolve(value);
  }

  function stop(current, broken) {
    if (!current || current.stopped) return;
    current.stopped = true;
    if (helper === current) helper = undefined;
    clearTimeout(current.idle);
    clearTimeout(current.starting);
    if (broken && !current.answered) failures++;
    if (current.child.exitCode === null) current.child.kill();
    const { job } = current;
    current.job = null;
    if (job) settle(job, null);
    // What was waiting for this helper waits for the next one, unless it
    // couldn't start at all.
    if (!current.answered)
      for (const waiting of queue.splice(0)) settle(waiting, null);
    else pump();
  }

  function rest(current) {
    clearTimeout(current.idle);
    current.idle = setTimeout(() => stop(current), idle);
    current.idle.unref?.();
  }

  function hear(current, chunk) {
    if (current.stopped) return;
    current.buffer += chunk;
    const lines = current.buffer.split("\n");
    current.buffer = lines.pop();
    if (current.buffer.length > 64 * 1024) return stop(current, "protocol");
    for (const text of lines) {
      if (current.stopped) return;
      let reply;
      try {
        reply = JSON.parse(text);
      } catch {
        return stop(current, "protocol");
      }
      if (!plain(reply)) return stop(current, "protocol");
      if (!current.ready) {
        if (reply.ready !== true || Object.keys(reply).length !== 1)
          return stop(current, "protocol");
        current.ready = true;
        clearTimeout(current.starting);
        pump();
        continue;
      }
      const keys = Object.keys(reply).sort().join();
      if (
        !whole(reply.id, 0, most) ||
        (keys !== answerKeys && !(keys === "error,id" && reply.error === true))
      )
        return stop(current, "protocol");
      const { job } = current;
      // An answer to a question that was cancelled or timed out is never
      // taken for the answer to a later one.
      if (!job || reply.id !== job.id) continue;
      current.answered = true;
      failures = 0;
      current.job = null;
      clearTimeout(job.timer);
      settle(
        job,
        keys === "error,id" ? null : protocol.data(job, reply[field]),
      );
      rest(current);
      pump();
    }
  }

  function open() {
    if (helper) return helper;
    if (failures >= 2) return null;
    const current = { buffer: "", ready: false, job: null };
    try {
      current.child = require("./windows").openHelper(start, command);
    } catch {
      failures++;
      return null;
    }
    helper = current;
    const { child } = current;
    child.on("error", () => stop(current, "error"));
    child.once("close", () => stop(current, "exit"));
    child.stdin.on("error", () => stop(current, "exit"));
    child.stdout.on("error", () => stop(current, "exit"));
    child.stdout
      .setEncoding("utf8")
      .on("data", (chunk) => hear(current, chunk));
    current.starting = setTimeout(() => stop(current, "exit"), startup);
    current.starting.unref?.();
    return current;
  }

  // Sends the next waiting question, once the helper is ready and free.
  function pump() {
    while (queue.length && queue[0].done) queue.shift();
    if (!queue.length) return;
    const current = open();
    if (!current) {
      for (const waiting of queue.splice(0)) settle(waiting, null);
      return;
    }
    if (!current.ready || current.job) return;
    const job = queue.shift();
    count = count >= most ? 1 : count + 1;
    job.id = count;
    const line = protocol.line(job);
    if (line === null) {
      settle(job, null);
      return pump();
    }
    current.job = job;
    clearTimeout(current.idle);
    job.timer = setTimeout(() => stop(current, "timeout"), timeout);
    try {
      current.child.stdin.write(line);
    } catch {
      stop(current, "exit");
    }
  }

  // `request` is checked by protocol.line() before it is queued and again
  // when it is sent.
  function ask(request, { signal } = {}) {
    if (
      !start ||
      signal?.aborted ||
      protocol.line({ ...request, id: 1 }) === null ||
      queue.length >= waiting
    )
      return Promise.resolve(null);
    return new Promise((resolve) => {
      const job = { ...request, signal, resolve, done: false };
      job.abort = () => {
        settle(job, null, !protocol.changes);
        const at = queue.indexOf(job);
        if (at >= 0) queue.splice(at, 1);
        // A change goes on in the helper until that ends.
        if (protocol.changes && helper?.job === job) stop(helper);
      };
      signal?.addEventListener("abort", job.abort, { once: true });
      queue.push(job);
      pump();
    });
  }

  return {
    ask,
    // Ends a question in progress and the helper, and forgets failures. It's
    // called on the emergency stop and when Aether quits.
    close() {
      for (const waiting of queue.splice(0)) settle(waiting, null);
      stop(helper);
      failures = 0;
    },
  };
}

const readProtocol = {
  script,
  field: "facts",
  line: (job) => requestLine({ id: job.id, kind: job.kind }),
  data: (job, value) => factsData(job.kind, value),
};
// For the two helpers that make changes: whether this runs as administrator (S6),
// and whether that is because User Account Control is off. Then Windows gives
// every app a whole administrator token (TokenElevationTypeDefault) and there is
// no normal start. The registry can't tell: after a change there, Windows still
// does the old thing until it restarts. A question without an answer reads as the
// usual case.
const elevation = String.raw`function Test-Elevated {
  try {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    return ([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
  } catch { return $true }
}
function Get-ElevatedState {
  try {
    $api = Add-Type -PassThru -Namespace 'Aether' -Name 'Token' -MemberDefinition '[DllImport("advapi32.dll")] public static extern bool GetTokenInformation(IntPtr token, int kind, out int value, int size, out int length);'
    $kind = 0
    $length = 0
    if ($api::GetTokenInformation([Security.Principal.WindowsIdentity]::GetCurrent().Token, 18, [ref]$kind, 4, [ref]$length) -and $kind -eq 1) { return 'uacoff' }
  } catch {}
  return 'elevated'
}`;

function createDevice(start = process.platform === "win32" && spawn, limits) {
  const client = createClient(start, limits, readProtocol);
  return {
    // The facts for one fixed kind, checked, or null when they can't be had.
    read: (kind, options) =>
      typeof kind === "string"
        ? client.ask({ kind }, options)
        : Promise.resolve(null),
    close: client.close,
  };
}

module.exports = {
  createDevice,
  createClient,
  elevation,
  deviceKinds,
  requestLine,
  factsData,
  script,
};
