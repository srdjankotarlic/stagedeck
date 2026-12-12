function Close-EmptyPowerPoint($application) {
  if ($null -eq $application -or $application.Presentations.Count -ne 0) { return $false }
  # A document in Protected View is not counted in Presentations.
  $protected = $application.ProtectedViewWindows
  if ($null -ne $protected -and $protected.Count -gt 0) { return $false }
  $application.Quit()
  return $true
}

# The last slide a show reaches: the end of its slide range, before any hidden
# slides there. 0 when the show loops or plays a custom show.
function Get-ShowLastSlide($deck) {
  $settings = $deck.SlideShowSettings
  if ($settings.LoopUntilStopped -ne 0 -or $settings.RangeType -eq 3) { return 0 }
  $first = 1; $last = $deck.Slides.Count
  if ($settings.RangeType -eq 2) { $first = $settings.StartingSlide; $last = $settings.EndingSlide }
  while ($last -gt $first -and $deck.Slides.Item($last).SlideShowTransition.Hidden -ne 0) { $last-- }
  return $last
}

# Whether the show is on its last slide with every click of it done: one more
# Next would show PowerPoint's black end-of-show screen, or end the show.
function Test-ShowFinished($view, [int]$last) {
  if ($last -le 0 -or [int]$view.Slide.SlideIndex -lt $last) { return $false }
  try { return $view.GetClickIndex() -ge $view.GetClickCount() } catch { return $false }
}

function Test-ProtectedPresentation($application, [string]$path) {
  try {
    for ($index=1; $index -le $application.ProtectedViewWindows.Count; $index++) {
      $protected = $application.ProtectedViewWindows.Item($index)
      if ((Join-Path $protected.SourcePath $protected.SourceName) -eq $path) { return $true }
    }
  } catch {
    # Preserve the original Open error if this Office version omits the properties.
  }
  return $false
}
