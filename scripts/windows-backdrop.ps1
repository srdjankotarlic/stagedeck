# Paints a plain colored window on each given screen, as a stand-in for the
# desktop and for another app's window in scripts/check-windows-real-powerpoint.cjs.
# A desktop photo of it cannot pass for black or for a slide.
# -Bounds 'x,y,width,height;...' in physical pixels. Runs until the process is
# ended. Each line on stdin is a command:
#   front <index>   makes the window on that screen the foreground window, as
#                   another app is when a Stream Deck key is pressed
#   focus <handle>  makes the given window the foreground window
#   key <keys>      types the keys (SendKeys notation, e.g. {PGDN}) into the
#                   foreground window, as a presentation clicker does; only
#                   into PowerPoint or StageDeck
#   close <handle>  asks a PowerPoint window to close, as its close button does
param([Parameter(Mandatory=$true)][string]$Bounds, [string]$Color = '110,90,160')
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System;
using System.Collections.Concurrent;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
public static class Backdrop {
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint attach, uint to, bool on);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint message, IntPtr w, IntPtr l);
  static string ProcessOf(IntPtr window) {
    uint pid; GetWindowThreadProcessId(window, out pid);
    try { return System.Diagnostics.Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant(); } catch { return "?"; }
  }
  static bool Ours(string name) { return name == "powerpnt" || name == "electron" || name == "stagedeck"; }
  // Windows lets only the foreground thread hand the foreground on; sharing its
  // input state for a moment makes this thread count as that thread.
  static bool Focus(IntPtr window) {
    uint foreground = GetWindowThreadProcessId(GetForegroundWindow(), IntPtr.Zero), own = GetCurrentThreadId();
    bool attached = foreground != own && AttachThreadInput(own, foreground, true);
    BringWindowToTop(window);
    bool ok = SetForegroundWindow(window);
    if (attached) AttachThreadInput(own, foreground, false);
    return ok && GetForegroundWindow() == window;
  }
  public static void Run(string bounds, Color color) {
    try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch {}
    var forms = new System.Collections.Generic.List<Form>();
    foreach (var rect in bounds.Split(';')) {
      var p = Array.ConvertAll(rect.Split(','), int.Parse);
      var form = new Form { FormBorderStyle = FormBorderStyle.None, StartPosition = FormStartPosition.Manual, ShowInTaskbar = false, Text = "StageDeck test desktop", BackColor = color };
      form.Bounds = new Rectangle(p[0], p[1], p[2], p[3]);
      forms.Add(form);
    }
    var commands = new ConcurrentQueue<string>();
    var reader = new Thread(() => { string line; while ((line = Console.In.ReadLine()) != null) commands.Enqueue(line); Environment.Exit(0); });
    reader.IsBackground = true;
    var timer = new System.Windows.Forms.Timer { Interval = 10 };
    timer.Tick += (s, e) => {
      string command;
      while (commands.TryDequeue(out command)) {
        var parts = command.Split(new[] { ' ' }, 2);
        if (parts[0] == "key") {
          string owner = ProcessOf(GetForegroundWindow());
          if (Ours(owner)) SendKeys.SendWait(parts[1]);
          Console.WriteLine((Ours(owner) ? "sent " : "not sent ") + owner);
          continue;
        }
        if (parts[0] == "close") {
          IntPtr window = new IntPtr(long.Parse(parts[1]));
          bool office = ProcessOf(window) == "powerpnt";
          if (office) PostMessage(window, 0x0010, IntPtr.Zero, IntPtr.Zero);
          Console.WriteLine((office ? "closed " : "not closed ") + parts[1]);
          continue;
        }
        IntPtr target = parts[0] == "front" ? forms[int.Parse(parts[1])].Handle : new IntPtr(long.Parse(parts[1]));
        Console.WriteLine((Focus(target) ? "focused " : "not focused ") + parts[1]);
      }
    };
    forms[0].Shown += (s, e) => {
      foreach (var form in forms) if (form != forms[0]) { form.Show(); form.Bounds = form.Bounds; }
      forms[0].Bounds = forms[0].Bounds;
      timer.Start();
      reader.Start();
      Console.WriteLine("ready");
    };
    Application.Run(forms[0]);
  }
}
'@
$r, $g, $b = $Color.Split(',') | ForEach-Object { [int]$_ }
[Backdrop]::Run($Bounds, [System.Drawing.Color]::FromArgb($r, $g, $b))
