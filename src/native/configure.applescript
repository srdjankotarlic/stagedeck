on run argv
  set deckName to item 1 of argv
  set controlX to (item 2 of argv) as integer
  set controlY to (item 3 of argv) as integer
  set monitorIndex to (item 4 of argv) as integer
  tell application "Microsoft PowerPoint" to activate
  tell application "System Events"
    tell process "Microsoft PowerPoint"
      set frontmost to true
      -- Office can publish its COM/AppleScript document before its editor exists.
      set editorReady to false
      repeat 80 times
        repeat with windowTitle in (get name of windows)
          if (windowTitle as text) is deckName or (windowTitle as text) is (deckName & " [Compatibility Mode]") then
            set w to window (windowTitle as text)
            perform action "AXRaise" of w
            set position of w to {controlX + 40, controlY + 40}
            set editorReady to true
            exit repeat
          end if
        end repeat
        if editorReady then exit repeat
        delay 0.1
      end repeat
      if not editorReady then error "PowerPoint prozor nije spreman. Ponovi GO." number -1700
      click last menu item of menu 1 of menu bar item 10 of menu bar 1
      set settingsWindow to missing value
      repeat 60 times
        repeat with w in windows
          if (count of pop up buttons of w) > 0 and (exists button "OK" of w) then
            set settingsWindow to w
            exit repeat
          end if
        end repeat
        if settingsWindow is not missing value then exit repeat
        delay 0.1
      end repeat
      if settingsWindow is missing value then error "PowerPoint nije otvorio podešavanje projekcije. Ponovi GO." number -1700
      -- A click in another window while this runs closes the menu, so it is opened
      -- again; and the dialog never stays behind, where it would block every start.
      try
        set chosen to false
        repeat 8 times
          set frontmost to true
          if not (exists menu 1 of pop up button 1 of settingsWindow) then click pop up button 1 of settingsWindow
          repeat 20 times
            if exists menu 1 of pop up button 1 of settingsWindow then exit repeat
            delay 0.05
          end repeat
          try
            if monitorIndex is 1 then
              click menu item "Primary Monitor" of menu 1 of pop up button 1 of settingsWindow
            else
              click menu item ("Monitor " & monitorIndex) of menu 1 of pop up button 1 of settingsWindow
            end if
            set chosen to true
            exit repeat
          on error number errorNumber
            if errorNumber is not -1719 and errorNumber is not -1728 then error number errorNumber
            delay 0.15
          end try
        end repeat
        if not chosen then error "PowerPoint nije otvorio podešavanje projekcije. Ponovi GO." number -1700
        delay 0.25
        click button "OK" of settingsWindow
        delay 0.25
      on error errorText number errorNumber
        try
          key code 53
          delay 0.1
          if exists settingsWindow then click button "Cancel" of settingsWindow
        end try
        error errorText number errorNumber
      end try
    end tell
  end tell
  if (count of argv) > 4 and (item 5 of argv) is "true" then
    tell application "Microsoft PowerPoint" to set saved of presentation deckName to true
  end if
  return "{\"ok\":true}"
end run
