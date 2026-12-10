on run argv
  set presentationName to item 1 of argv
  tell application "Microsoft PowerPoint"
    activate
    if (count of argv) > 2 and (item 3 of argv) is "single-presenter" then
      -- On one Mac display, Option+Return opens Presenter View directly.
      tell application "System Events" to key code 36 using option down
      return "{\"ok\":true}"
    end if
    run slide show slide show settings of presentation presentationName
    -- Continue as soon as the slideshow window exists; same 0.4 s limit as before.
    repeat 8 times
      if (count of slide show windows) > 0 then exit repeat
      delay 0.05
    end repeat
    if (count of slide show windows) is 0 then
      if (count of argv) > 1 and (item 2 of argv) is "false" then
        tell application "System Events" to key code 36 using {command down, shift down}
      else
        tell application "System Events" to key code 36 using option down
      end if
      delay 0.5
    end if
    return "{\"ok\":true}"
  end tell
end run
