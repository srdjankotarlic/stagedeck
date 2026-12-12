# Logs the visible top-level windows in z-order, front first, about every 5 ms,
# for scripts/check-windows-real-powerpoint.cjs. A line is written only when the
# list or the active window changes: {"t":unix ms,"f":active window handle,
# "w":[[handle,process id,process name,class,title,x,y,width,height,flags]]}. Bounds are physical pixels (the visible frame
# without the invisible resize border). Flags: 1 topmost, 2 minimized, 4 click-through (an overlay that
# does not hide what is below it), 8 transparent (layered at zero opacity: it
# neither shows nor hides anything). Cloaked
# windows (hidden by the shell, such as suspended apps) are left out.
param([int]$Interval = 5)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public static class WindowLog {
  [StructLayout(LayoutKind.Sequential)] struct Rect { public int Left, Top, Right, Bottom; }
  delegate bool EnumProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc fn, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Rect r);
  [DllImport("user32.dll", EntryPoint="GetWindowLongPtrW")] static extern IntPtr GetWindowLongPtr(IntPtr h, int index);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attribute, out Rect r, int size);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attribute, out int value, int size);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool GetLayeredWindowAttributes(IntPtr h, out uint key, out byte alpha, out uint flags);
  static bool Transparent(IntPtr h, long exStyle) {
    uint key, flags; byte alpha;
    return (exStyle & 0x80000) != 0 && GetLayeredWindowAttributes(h, out key, out alpha, out flags) && (flags & 2) != 0 && alpha == 0;
  }
  static readonly Dictionary<uint, string> names = new Dictionary<uint, string>();
  static string Name(uint pid) {
    string name;
    if (names.TryGetValue(pid, out name)) return name;
    try { using (var p = Process.GetProcessById((int)pid)) name = p.ProcessName; } catch { name = "?"; }
    names[pid] = name;
    return name;
  }
  static string Json(string text) {
    var s = new StringBuilder("\"");
    foreach (char c in text) {
      if (c == '"' || c == '\\') s.Append('\\').Append(c);
      else if (c < 32) s.AppendFormat("\\u{0:x4}", (int)c);
      else s.Append(c);
    }
    return s.Append('"').ToString();
  }
  public static void Run(int interval) {
    try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch {}
    string previous = null;
    var cls = new StringBuilder(256); var title = new StringBuilder(256);
    while (true) {
      long time = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
      var list = new StringBuilder();
      EnumWindows(delegate(IntPtr h, IntPtr p) {
        if (!IsWindowVisible(h)) return true;
        int cloaked = 0;
        if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return true;
        Rect r;
        if (DwmGetWindowAttribute(h, 9, out r, Marshal.SizeOf(typeof(Rect))) != 0) GetWindowRect(h, out r);
        if (r.Right - r.Left <= 0 || r.Bottom - r.Top <= 0) return true;
        uint pid; GetWindowThreadProcessId(h, out pid);
        cls.Clear(); title.Clear();
        GetClassName(h, cls, 256); GetWindowText(h, title, 256);
        long exStyle = GetWindowLongPtr(h, -20).ToInt64();
        int flags = ((exStyle & 0x8) != 0 ? 1 : 0) | (IsIconic(h) ? 2 : 0) | ((exStyle & 0x20) != 0 ? 4 : 0) | (Transparent(h, exStyle) ? 8 : 0);
        if (list.Length > 0) list.Append(',');
        list.AppendFormat("[{0},{1},{2},{3},{4},{5},{6},{7},{8},{9}]", h.ToInt64(), pid, Json(Name(pid)), Json(cls.ToString()),
          Json(title.Length > 60 ? title.ToString(0, 60) : title.ToString()), r.Left, r.Top, r.Right - r.Left, r.Bottom - r.Top, flags);
        return true;
      }, IntPtr.Zero);
      string current = "\"f\":" + GetForegroundWindow().ToInt64() + ",\"w\":[" + list.ToString() + "]";
      if (current != previous) {
        Console.WriteLine("{\"t\":" + time + "," + current + "}");
        previous = current;
      }
      Thread.Sleep(interval);
    }
  }
}
'@
[WindowLog]::Run($Interval)
