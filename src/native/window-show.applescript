-- Runs a deck in PowerPoint's own window instead of its full-screen show. That
-- show goes on while another app is in front; the full-screen one is paused
-- then, with every video and animation. StageDeck's output covers this window.
-- Arguments: presentation name, x, y, width, height, editor x, editor y.
on run argv
  set presentationName to item 1 of argv
  set {wantedX, wantedY, wantedWidth, wantedHeight} to {(item 2 of argv) as integer, (item 3 of argv) as integer, (item 4 of argv) as integer, (item 5 of argv) as integer}
  set baseName to presentationName
  tell application "Microsoft PowerPoint"
    run slide show slide show settings of presentation presentationName
    repeat 60 times
      if (count of slide show windows) > 0 then exit repeat
      delay 0.05
    end repeat
    if (count of slide show windows) is 0 then error "Slideshow nije pokrenut. Proveri da li PowerPoint čeka potvrdu ili dozvolu."
  end tell
  set actual to ""
  tell application "System Events" to tell process "Microsoft PowerPoint"
    -- An app started by another one can be hidden; showing it does not bring it in front.
    if not visible then set visible to true
    repeat 40 times
      repeat with w in windows
        set windowTitle to name of w as text
        if windowTitle contains "Slide Show" and windowTitle contains "[" then
          -- Position, size, position: macOS first keeps the window inside its old monitor.
          set position of w to {wantedX, wantedY}
          set size of w to {wantedWidth, wantedHeight}
          set position of w to {wantedX, wantedY}
          set p to position of w
          set s to size of w
          set actual to (item 1 of p as text) & "," & (item 2 of p) & "," & (item 1 of s) & "," & (item 2 of s)
        else if (count of buttons of w) is 3 then
          set position of w to {(item 6 of argv) as integer, (item 7 of argv) as integer}
        end if
      end repeat
      if actual is not "" then exit repeat
      delay 0.05
    end repeat
  end tell
  return "{\"ok\":true,\"window\":[" & actual & "]}"
end run
