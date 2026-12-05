# Turns Windows' contrast theme on for the job's own session (#428), through the HighContrast setting's API:
# SystemParametersInfo(SPI_SETHIGHCONTRAST) with SPIF_UPDATEINIFILE (writes the registry key
# HKCU\Control Panel\Accessibility\HighContrast) and SPIF_SENDCHANGE (tells running windows). The struct read by
# SPI_GETHIGHCONTRAST goes back with only HCF_HIGHCONTRASTON added, since every member must be given (Microsoft Learn,
# HIGHCONTRASTW). A failed call throws. SPI_GETHIGHCONTRAST only reports the flag just written, so the script then
# waits, on a condition and at most 30 s, until one of six system colours has changed, which shows the theme applied
# (one, not COLOR_WINDOW alone: a light scheme may keep a white Window); the theme's Window and WindowText colours go
# to theme-colors.json for the test. The theme ends with the job's
# virtual machine.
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
  const int COLOR_WINDOW = 5, COLOR_WINDOWTEXT = 8;
  static readonly int[] Watched = { 5, 8, 13, 26, 15, 17 };
  static readonly string[] WatchedNames = { "Window", "WindowText", "Highlight", "HotLight", "BtnFace", "GrayText" };
  const uint SPI_GETHIGHCONTRAST = 0x0042, SPI_SETHIGHCONTRAST = 0x0043, HCF_HIGHCONTRASTON = 0x1;
  const uint SPIF_UPDATEINIFILE = 0x1, SPIF_SENDCHANGE = 0x2;
  public static HIGHCONTRAST Get() {
    var hc = new HIGHCONTRAST();
    hc.cbSize = (uint)Marshal.SizeOf(hc);
    if (!SystemParametersInfo(SPI_GETHIGHCONTRAST, hc.cbSize, ref hc, 0)) throw new Win32Exception();
    return hc;
  }
  public static string Describe(HIGHCONTRAST hc) {
    return String.Format("flags 0x{0:X} on {1} scheme \"{2}\"", hc.dwFlags, (hc.dwFlags & HCF_HIGHCONTRASTON) != 0,
      Marshal.PtrToStringUni(hc.lpszDefaultScheme));
  }
  // A COLORREF is 0x00BBGGRR; written as CSS computes it
  static string Css(uint c) { return String.Format("rgb({0}, {1}, {2})", c & 0xFF, (c >> 8) & 0xFF, (c >> 16) & 0xFF); }
  public static string Window() { return Css(GetSysColor(COLOR_WINDOW)); }
  public static string WindowText() { return Css(GetSysColor(COLOR_WINDOWTEXT)); }
  public static string Snapshot() {
    var parts = new string[Watched.Length];
    for (int i = 0; i < Watched.Length; i++) parts[i] = WatchedNames[i] + " " + Css(GetSysColor(Watched[i]));
    return String.Join(", ", parts);
  }
  public static bool IsOn() { return (Get().dwFlags & HCF_HIGHCONTRASTON) != 0; }
  public static void TurnOn() {
    var hc = Get();
    hc.dwFlags |= HCF_HIGHCONTRASTON;
    if (!SystemParametersInfo(SPI_SETHIGHCONTRAST, hc.cbSize, ref hc, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE)) {
      throw new Win32Exception();
    }
  }
}
'@
function Show-State([string] $when) {
  Write-Output "$when SPI_GETHIGHCONTRAST: $([Contrast]::Describe([Contrast]::Get()))"
  Write-Output "$when $([Contrast]::Snapshot())"
  Get-ItemProperty 'HKCU:\Control Panel\Accessibility\HighContrast' | Format-List 'Flags', 'High Contrast Scheme'
  Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes' -ErrorAction SilentlyContinue |
    Format-List 'CurrentTheme'
}
# The contrast themes the image ships, for the record
Get-ChildItem 'C:\Windows\Resources\Ease of Access Themes' -ErrorAction SilentlyContinue |
  Select-Object -ExpandProperty Name
Show-State 'Before:'
$colours = [Contrast]::Snapshot()
[Contrast]::TurnOn()
if (-not [Contrast]::IsOn()) { throw 'SPI_GETHIGHCONTRAST does not report HCF_HIGHCONTRASTON after the call' }
$clock = [Diagnostics.Stopwatch]::StartNew()
while ([Contrast]::Snapshot() -eq $colours) {
  if ($clock.Elapsed.TotalSeconds -gt 30) { throw "No watched system colour changed 30 s after the call: $colours" }
  Start-Sleep -Milliseconds 250
}
Write-Output "A system colour changed after $([int]$clock.Elapsed.TotalMilliseconds) ms"
Show-State 'After:'
@{ window = [Contrast]::Window(); windowText = [Contrast]::WindowText() } | ConvertTo-Json |
  Set-Content -Path theme-colors.json -Encoding utf8
