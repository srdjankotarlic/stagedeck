# Samples the middle of a screen about 60 times a second for the Windows
# transition tests. Each line: Unix time in ms, share of black pixels, share of
# the simulated PowerPoint editor's magenta, and the average red, green and
# blue. With -Colors, the share of pixels near each given color follows. The
# first frames that are mostly black or show the editor are saved as PNG files
# in -Output.
#
# -Bounds 'x,y,width,height' samples that screen, in physical pixels, instead
# of the primary screen, so the real-PowerPoint check can watch the Slides and
# the Notes screen at once (scripts/check-windows-real-powerpoint.cjs). It
# samples the middle 60% by 50% of that screen, which keeps two samplers at
# 30 or more samples a second.
# -SaveChanges also saves a small PNG whenever the picture changes noticeably,
# which records every frame of a transition for later inspection.
param(
  [Parameter(Mandatory=$true)][string]$Output,
  [string]$Bounds = '',
  [string]$Colors = '',
  [string]$Label = '',
  [switch]$SaveChanges
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public static class ScreenSampler {
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  // Physical pixels on every monitor, also with mixed scaling.
  public static void DpiAware() { try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch {} }
  public static void Run(Rectangle screen, string output, int[][] colors, string label, bool saveChanges, bool compact) {
    // A compact area keeps two samplers fast enough on a high-resolution laptop screen.
    var area = compact
      ? new Rectangle(screen.X + screen.Width / 5, screen.Y + screen.Height * 3 / 20, screen.Width * 3 / 5, screen.Height / 2)
      : new Rectangle(screen.X + screen.Width / 10, screen.Y + screen.Height / 10, screen.Width * 8 / 10, screen.Height * 7 / 10);
    var bitmap = new Bitmap(area.Width, area.Height, PixelFormat.Format32bppArgb);
    var graphics = Graphics.FromImage(bitmap);
    var pixels = new byte[area.Width * area.Height * 4];
    int saved = 0, changes = 0;
    double[] last = null;
    string prefix = String.IsNullOrEmpty(label) ? "" : label + "-";
    var shares = new long[colors.Length];
    while (true) {
      long time = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
      graphics.CopyFromScreen(area.X, area.Y, 0, 0, area.Size, CopyPixelOperation.SourceCopy);
      var data = bitmap.LockBits(new Rectangle(Point.Empty, area.Size), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      Marshal.Copy(data.Scan0, pixels, 0, pixels.Length);
      bitmap.UnlockBits(data);
      long count = 0, black = 0, editor = 0, red = 0, green = 0, blue = 0;
      Array.Clear(shares, 0, shares.Length);
      for (int y = 0; y < area.Height; y += 4) {
        for (int x = 0; x < area.Width; x += 4) {
          int i = (y * area.Width + x) * 4, b = pixels[i], g = pixels[i + 1], r = pixels[i + 2];
          count++; red += r; green += g; blue += b;
          if (r <= 10 && g <= 10 && b <= 10) black++;
          if (r >= 200 && g <= 60 && b >= 200) editor++;
          for (int c = 0; c < colors.Length; c++) {
            if (Math.Abs(r - colors[c][0]) <= 24 && Math.Abs(g - colors[c][1]) <= 24 && Math.Abs(b - colors[c][2]) <= 24) shares[c]++;
          }
        }
      }
      double blackShare = (double)black / count, editorShare = (double)editor / count;
      var line = new StringBuilder(string.Format(CultureInfo.InvariantCulture, "{0} {1:0.000} {2:0.000} {3} {4} {5}", time, blackShare, editorShare, red / count, green / count, blue / count));
      var signature = new double[colors.Length + 4];
      signature[0] = blackShare; signature[1] = red / (double)count / 255; signature[2] = green / (double)count / 255; signature[3] = blue / (double)count / 255;
      for (int c = 0; c < colors.Length; c++) {
        signature[c + 4] = (double)shares[c] / count;
        line.Append(string.Format(CultureInfo.InvariantCulture, " {0:0.000}", signature[c + 4]));
      }
      Console.WriteLine(line.ToString());
      if ((blackShare > 0.85 || editorShare > 0.02) && saved < 8) {
        bitmap.Save(Path.Combine(output, prefix + "frame-" + time + ".png"), ImageFormat.Png);
        saved++;
      }
      if (saveChanges && changes < 4000) {
        bool changed = last == null;
        for (int k = 0; !changed && k < signature.Length; k++) changed = Math.Abs(signature[k] - last[k]) > 0.02;
        if (changed) {
          last = signature;
          using (var small = new Bitmap(480, 480 * area.Height / area.Width))
          using (var draw = Graphics.FromImage(small)) {
            draw.InterpolationMode = InterpolationMode.Bilinear;
            draw.DrawImage(bitmap, 0, 0, small.Width, small.Height);
            small.Save(Path.Combine(output, prefix + "change-" + time + ".png"), ImageFormat.Png);
          }
          changes++;
        }
      }
      int spent = (int)(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() - time);
      if (spent < 16) Thread.Sleep(16 - spent);
    }
  }
}
'@
[ScreenSampler]::DpiAware()
$screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
if ($Bounds) {
  $x, $y, $width, $height = $Bounds.Split(',') | ForEach-Object { [int]$_ }
  $screen = New-Object System.Drawing.Rectangle($x, $y, $width, $height)
}
$reference = [int[][]]@()
if ($Colors) { $reference = [int[][]]@($Colors.Split(';') | ForEach-Object { ,[int[]]($_.Split(',') | ForEach-Object { [int]$_ }) }) }
[ScreenSampler]::Run($screen, $Output, $reference, $Label, [bool]$SaveChanges, [bool]$Bounds)
