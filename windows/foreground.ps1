# Reports the window in front, as Windows sees it, and the modifier keys Windows holds down, as one line of JSON for
# the NVDA task script (nvda-tasks.ts, #727): a task whose keys reach another window than the browser's checks nothing.
# With -Process and -Title it first puts that window in front, if it is not: it lets go of every modifier key Windows
# holds down (a held Control turns NVDA's Escape into Control+Escape, which opens Start) and brings the process's
# visible window whose title starts with -Title to the front, pressing Escape and trying once more if a window of the
# shell (Start, Search) keeps it. The JSON then has "repaired": what was done or found, empty when nothing was
# needed; the caller checks the result, which is read after the repair.
param([string]$Process, [string]$Title)
$ErrorActionPreference = 'Stop'
$source = @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public static class Front {
  delegate bool EnumProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint from, uint to, bool attach);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  const uint KEYUP = 0x2, EXTENDED = 0x1;
  public static IntPtr Window() { return GetForegroundWindow(); }
  public static string Title(IntPtr h) { var s = new StringBuilder(512); GetWindowText(h, s, s.Capacity); return s.ToString(); }
  public static string Class(IntPtr h) { var s = new StringBuilder(256); GetClassName(h, s, s.Capacity); return s.ToString(); }
  public static int Owner(IntPtr h) { uint pid; GetWindowThreadProcessId(h, out pid); return (int)pid; }
  public static bool Down(int key) { return (GetAsyncKeyState(key) & 0x8000) != 0; }
  public static void Release(int key, bool extended) {
    keybd_event((byte)key, 0, KEYUP | (extended ? EXTENDED : 0), UIntPtr.Zero);
  }
  public static void Press(int key) {
    keybd_event((byte)key, 0, 0, UIntPtr.Zero);
    keybd_event((byte)key, 0, KEYUP, UIntPtr.Zero);
  }
  // The first visible window of one of `pids` whose title starts with `title`
  public static IntPtr Find(int[] pids, string title) {
    var wanted = new HashSet<int>(pids);
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, p) => {
      if (IsWindowVisible(h) && wanted.Contains(Owner(h)) && Title(h).StartsWith(title, StringComparison.Ordinal)) { found = h; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  // SetForegroundWindow is refused to a process that is not in front; joining the input of the window in front lifts
  // that. True when `h` is in front within 2 s.
  public static bool Raise(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9);
    uint own = GetCurrentThreadId(), pid;
    uint other = GetWindowThreadProcessId(GetForegroundWindow(), out pid);
    bool joined = other != 0 && other != own && AttachThreadInput(own, other, true);
    try { BringWindowToTop(h); SetForegroundWindow(h); }
    finally { if (joined) AttachThreadInput(own, other, false); }
    for (int i = 0; i < 20 && GetForegroundWindow() != h; i++) Thread.Sleep(100);
    return GetForegroundWindow() == h;
  }
}
'@
# Compiling the C# takes seconds, so it is done once per version of it, into a library in the temporary folder; the
# task script reads once before its first test (nvda-tasks.ts), so no test waits for the compile
# (the hash through .NET: Get-FileHash's module does not load when Node starts this Windows PowerShell on the runner)
$bytes = [Text.Encoding]::UTF8.GetBytes($source)
$hash = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($bytes))
$library = Join-Path $env:TEMP "foreground-$($hash.Replace('-', '').Substring(0, 16)).dll"
if (-not (Test-Path $library)) { Add-Type -TypeDefinition $source -OutputAssembly $library }
Add-Type -Path $library
# Virtual-key codes, each side apart: a key-up of the generic Control, Alt or Shift lets go of the left one only. The
# right-hand Control and Alt and the Windows keys are extended keys. Alt is released too, though a lone Alt key-up
# can open the browser's menu bar: the focus step's first key, Escape, closes it. Insert is left out: it is NVDA's own
# key, held for a moment by every NVDA command.
$keys = [ordered]@{
  LeftControl = @(0xA2, $false); RightControl = @(0xA3, $true); LeftAlt = @(0xA4, $false); RightAlt = @(0xA5, $true)
  LeftShift = @(0xA0, $false); RightShift = @(0xA1, $false); LeftWindows = @(0x5B, $true); RightWindows = @(0x5C, $true)
}
function Held { @($keys.Keys | Where-Object { [Front]::Down($keys[$_][0]) }) }
function Seen {
  $window = [Front]::Window()
  $id = [Front]::Owner($window)
  [ordered]@{
    title = [Front]::Title($window)
    class = [Front]::Class($window)
    process = if ($id) { (Get-Process -Id $id -ErrorAction SilentlyContinue).ProcessName } else { $null }
    down = @(Held)
  }
}
# The shell's own windows that keep the front against SetForegroundWindow and close on Escape
$shell = @('SearchHost', 'SearchApp', 'SearchUI', 'StartMenuExperienceHost', 'ShellExperienceHost')
$repaired = @()
if ($Process) {
  $released = @(Held)
  foreach ($key in $released) {
    [Front]::Release($keys[$key][0], $keys[$key][1])
    $repaired += "released $key"
  }
  # Letting go of a held Windows key alone opens Start: wait for it, so the check below sees it
  if ($released) { Start-Sleep -Milliseconds 500 }
  $before = Seen
  if ($before.process -ne $Process -or -not $before.title.StartsWith($Title, [StringComparison]::Ordinal)) {
    $pids = @(Get-Process -Name $Process -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
    $target = [Front]::Find([int[]]$pids, $Title)
    $from = "$($before.process) '$($before.title)'"
    if ($target -eq [IntPtr]::Zero) { $repaired += "found no window of $Process titled $Title" }
    else {
      $raised = [Front]::Raise($target)
      if (-not $raised -and $shell -contains $before.process) {
        [Front]::Press(0x1B)
        $raised = [Front]::Raise($target)
        $from += " after Escape"
      }
      if ($raised) { $repaired += "brought $Process to the front from $from" }
      else { $repaired += "could not bring $Process to the front from $from" }
    }
  }
}
$result = Seen
if ($Process) { $result.repaired = $repaired }
$result | ConvertTo-Json -Compress
