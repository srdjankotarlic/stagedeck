# Samples the middle of the primary screen about 60 times a second for the
# Windows transition test. Each line: Unix time in ms, share of black pixels,
# share of the simulated PowerPoint editor's magenta, and the average red,
# green and blue. The first frames that are mostly black or show the editor
# are saved as PNG files in -Output.
param([Parameter(Mandatory=$true)][string]$Output)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
public static class ScreenSampler {
  public static void Run(Rectangle screen, string output) {
    var area = new Rectangle(screen.X + screen.Width / 10, screen.Y + screen.Height / 10, screen.Width * 8 / 10, screen.Height * 7 / 10);
    var bitmap = new Bitmap(area.Width, area.Height, PixelFormat.Format32bppArgb);
    var graphics = Graphics.FromImage(bitmap);
    var pixels = new byte[area.Width * area.Height * 4];
    int saved = 0;
    while (true) {
      long time = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
      graphics.CopyFromScreen(area.X, area.Y, 0, 0, area.Size, CopyPixelOperation.SourceCopy);
      var data = bitmap.LockBits(new Rectangle(Point.Empty, area.Size), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      Marshal.Copy(data.Scan0, pixels, 0, pixels.Length);
      bitmap.UnlockBits(data);
      long count = 0, black = 0, editor = 0, red = 0, green = 0, blue = 0;
      for (int y = 0; y < area.Height; y += 4) {
        for (int x = 0; x < area.Width; x += 4) {
          int i = (y * area.Width + x) * 4, b = pixels[i], g = pixels[i + 1], r = pixels[i + 2];
          count++; red += r; green += g; blue += b;
          if (r <= 10 && g <= 10 && b <= 10) black++;
          if (r >= 200 && g <= 60 && b >= 200) editor++;
        }
      }
      double blackShare = (double)black / count, editorShare = (double)editor / count;
      Console.WriteLine(string.Format(CultureInfo.InvariantCulture, "{0} {1:0.000} {2:0.000} {3} {4} {5}", time, blackShare, editorShare, red / count, green / count, blue / count));
      if ((blackShare > 0.85 || editorShare > 0.02) && saved < 8) {
        bitmap.Save(Path.Combine(output, "frame-" + time + ".png"), ImageFormat.Png);
        saved++;
      }
      int spent = (int)(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() - time);
      if (spent < 16) Thread.Sleep(16 - spent);
    }
  }
}
'@
[ScreenSampler]::Run([System.Windows.Forms.Screen]::PrimaryScreen.Bounds, $Output)
