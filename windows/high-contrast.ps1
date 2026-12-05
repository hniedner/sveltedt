# Turns Windows' contrast theme on for the contrast job's own session (PRD-A8, decision 012), through the HighContrast
# setting's API: SystemParametersInfo(SPI_SETHIGHCONTRAST) with SPIF_UPDATEINIFILE (writes the registry key HKCU\Control
# Panel\Accessibility\HighContrast) and SPIF_SENDCHANGE (tells running windows). The structure read by
# SPI_GETHIGHCONTRAST goes back with only HCF_HIGHCONTRASTON added, since every member must be given (Microsoft Learn,
# HIGHCONTRASTW). A failed call throws. SPI_GETHIGHCONTRAST may only report the flag just written, so the script then
# waits, on a condition and at most 30 s, until one of six system colours has changed, which shows the theme applied
# (any of six, not Window alone: a light scheme may keep a white Window), and then until all six have held for 1 s. It
# logs the scheme Windows chose and writes the theme's Window and WindowText colours to theme-colors.json for the tests'
# guard. The theme ends with the job's virtual machine.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
public static class Contrast {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct HIGHCONTRAST { public uint cbSize; public uint dwFlags; public IntPtr lpszDefaultScheme; }
  [DllImport("user32.dll", EntryPoint = "SystemParametersInfoW", SetLastError = true)]
  static extern bool SystemParametersInfo(uint uiAction, uint uiParam, ref HIGHCONTRAST pvParam, uint fWinIni);
  [DllImport("user32.dll")]
  static extern uint GetSysColor(int nIndex);
  const uint SPI_GETHIGHCONTRAST = 0x0042, SPI_SETHIGHCONTRAST = 0x0043, HCF_HIGHCONTRASTON = 0x1;
  const uint SPIF_UPDATEINIFILE = 0x1, SPIF_SENDCHANGE = 0x2;
  // COLOR_WINDOW, COLOR_WINDOWTEXT, COLOR_HIGHLIGHT, COLOR_HOTLIGHT, COLOR_BTNFACE, COLOR_GRAYTEXT
  static readonly int[] Watched = { 5, 8, 13, 26, 15, 17 };
  static readonly string[] Names = { "Window", "WindowText", "Highlight", "HotLight", "BtnFace", "GrayText" };
  public static HIGHCONTRAST Get() {
    var hc = new HIGHCONTRAST();
    hc.cbSize = (uint)Marshal.SizeOf(hc);
    if (!SystemParametersInfo(SPI_GETHIGHCONTRAST, hc.cbSize, ref hc, 0)) throw new Win32Exception();
    return hc;
  }
  public static bool IsOn() { return (Get().dwFlags & HCF_HIGHCONTRASTON) != 0; }
  public static string Describe() {
    var hc = Get();
    return String.Format("flags 0x{0:X} on {1} scheme \"{2}\"", hc.dwFlags, (hc.dwFlags & HCF_HIGHCONTRASTON) != 0,
      Marshal.PtrToStringUni(hc.lpszDefaultScheme));
  }
  // A COLORREF is 0x00BBGGRR; written as CSS computes it
  public static string Css(int index) {
    uint c = GetSysColor(index);
    return String.Format("rgb({0}, {1}, {2})", c & 0xFF, (c >> 8) & 0xFF, (c >> 16) & 0xFF);
  }
  public static string Snapshot() {
    var parts = new string[Watched.Length];
    for (int i = 0; i < Watched.Length; i++) parts[i] = Names[i] + " " + Css(Watched[i]);
    return String.Join(", ", parts);
  }
  public static void TurnOn() {
    var hc = Get();
    hc.dwFlags |= HCF_HIGHCONTRASTON;
    if (!SystemParametersInfo(SPI_SETHIGHCONTRAST, hc.cbSize, ref hc, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE)) {
      throw new Win32Exception();
    }
  }
}
'@
Write-Output "Before: $([Contrast]::Describe())"
$colours = [Contrast]::Snapshot()
Write-Output "Before: $colours"
[Contrast]::TurnOn()
if (-not [Contrast]::IsOn()) { throw 'SPI_GETHIGHCONTRAST does not report HCF_HIGHCONTRASTON after the call' }
$clock = [Diagnostics.Stopwatch]::StartNew()
while ([Contrast]::Snapshot() -eq $colours) {
  if ($clock.Elapsed.TotalSeconds -gt 30) { throw "No watched system colour changed 30 s after the call: $colours" }
  Start-Sleep -Milliseconds 250
}
Write-Output "A system colour changed after $([int]$clock.Elapsed.TotalMilliseconds) ms"
# The theme's colours may arrive in more than one step (INFERRED, not measured): they are read once all six held 1 s
$stable = [Diagnostics.Stopwatch]::StartNew()
$last = [Contrast]::Snapshot()
while ($stable.Elapsed.TotalSeconds -lt 1) {
  if ($clock.Elapsed.TotalSeconds -gt 30) { throw "The system colours did not settle 30 s after the call: $last" }
  Start-Sleep -Milliseconds 250
  $now = [Contrast]::Snapshot()
  if ($now -ne $last) { $last = $now; $stable.Restart() }
}
Write-Output "The system colours held for 1 s after $([int]$clock.Elapsed.TotalMilliseconds) ms"
Write-Output "After: $([Contrast]::Describe())"
Write-Output "After: $([Contrast]::Snapshot())"
# COLOR_WINDOW 5, COLOR_WINDOWTEXT 8
@{ window = [Contrast]::Css(5); windowText = [Contrast]::Css(8) } | ConvertTo-Json |
  Set-Content -Path theme-colors.json -Encoding utf8
