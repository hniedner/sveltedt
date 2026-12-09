# Reports the window in front, as Windows sees it, and the modifier keys Windows holds down, as one line of JSON for
# the NVDA task script (nvda-tasks.ts, #727): a task whose keys reach another window than the browser's checks nothing.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class Front {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  public static IntPtr Window() { return GetForegroundWindow(); }
  public static string Title(IntPtr h) { var s = new StringBuilder(512); GetWindowText(h, s, s.Capacity); return s.ToString(); }
  public static string Class(IntPtr h) { var s = new StringBuilder(256); GetClassName(h, s, s.Capacity); return s.ToString(); }
  public static uint Process(IntPtr h) { uint pid; GetWindowThreadProcessId(h, out pid); return pid; }
  public static bool Down(int key) { return (GetAsyncKeyState(key) & 0x8000) != 0; }
}
'@
$window = [Front]::Window()
$id = [Front]::Process($window)
$process = if ($id) { (Get-Process -Id $id -ErrorAction SilentlyContinue).ProcessName } else { $null }
$keys = [ordered]@{ Control = 0x11; Alt = 0x12; Shift = 0x10; LeftWindows = 0x5B; RightWindows = 0x5C; Insert = 0x2D }
$down = @($keys.Keys | Where-Object { [Front]::Down($keys[$_]) })
[ordered]@{
  title = [Front]::Title($window)
  class = [Front]::Class($window)
  process = $process
  down = $down
} | ConvertTo-Json -Compress
