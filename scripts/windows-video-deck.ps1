# Builds a one-slide test deck with a video that starts by itself in the slide
# show, for scripts/check-windows-real-powerpoint.cjs --sequence live. Uses the
# installed PowerPoint; run it only while PowerPoint is not running.
param(
  [Parameter(Mandatory=$true)][string]$Video,
  [Parameter(Mandatory=$true)][string]$Output,
  [string]$Color = '150,150,150'
)
$ErrorActionPreference = 'Stop'
$r, $g, $b = $Color.Split(',') | ForEach-Object { [int]$_ }
$application = New-Object -ComObject PowerPoint.Application
try {
  $deck = $application.Presentations.Add(0)
  $deck.PageSetup.SlideWidth = 960; $deck.PageSetup.SlideHeight = 540
  $slide = $deck.Slides.Add(1, 12)
  $slide.FollowMasterBackground = 0
  $slide.Background.Fill.Solid()
  $slide.Background.Fill.ForeColor.RGB = $r + 256 * $g + 65536 * $b
  # The video covers the middle of the slide, where the screen sampler looks.
  $movie = $slide.Shapes.AddMediaObject2($Video, 0, -1, 96, 54, 768, 432)
  # Play with the slide's entry (msoAnimEffectMediaPlay, with previous).
  $effect = $slide.TimeLine.MainSequence.AddEffect($movie, 83, 0, 2)
  $effect.MoveTo(1)
  $slide.NotesPage.Shapes.Placeholders(2).TextFrame.TextRange.Text = 'Presenter notes for the video slide.'
  $deck.SaveAs($Output, 24)
  $deck.Close()
} finally {
  $application.Quit()
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($application)
}
