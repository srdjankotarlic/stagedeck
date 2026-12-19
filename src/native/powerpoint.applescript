on replaceText(sourceText, searchText, replacementText)
  set oldDelimiters to AppleScript's text item delimiters
  set AppleScript's text item delimiters to searchText
  set parts to text items of sourceText
  set AppleScript's text item delimiters to replacementText
  set resultText to parts as text
  set AppleScript's text item delimiters to oldDelimiters
  return resultText
end replaceText

on jsonQuote(t)
  set t to my replaceText(t as text, "\\", "\\\\")
  set t to my replaceText(t, "\"", "\\\"")
  set t to my replaceText(t, return, "\\r")
  set t to my replaceText(t, linefeed, "\\n")
  set t to my replaceText(t, tab, "\\t")
  return "\"" & t & "\""
end jsonQuote

on normalizedPath(p)
  tell application "Microsoft PowerPoint"
    return (get full name of p)
  end tell
end normalizedPath

-- PowerPoint may report a file by another path than the one StageDeck opened:
-- /tmp instead of /private/tmp, a linked folder, or another Unicode form.
-- Both are compared as the file they name.
on canonicalPath(p)
  try
    return POSIX path of ((POSIX file p) as alias)
  on error
    return p
  end try
end canonicalPath

on presentationNameForPath(targetPath)
  set wanted to my canonicalPath(targetPath)
  tell application "Microsoft PowerPoint"
    repeat with candidateName in (get name of presentations)
      try
        if my canonicalPath(get full name of presentation (candidateName as text)) is wanted then return candidateName as text
      end try
    end repeat
  end tell
  return missing value
end presentationNameForPath

on run argv
  set operation to item 1 of argv
  if operation is "reset-display-cache" then
    if application "Microsoft PowerPoint" is running then
      tell application "Microsoft PowerPoint"
        if (count of presentations) is 0 and (count of slide show windows) is 0 then quit
      end tell
      delay 0.3
    end if
    return "{\"ok\":true}"
  end if
  if operation is "status" then
    if application "Microsoft PowerPoint" is not running then return "{\"windows\":[],\"running\":false}"
    set output to "{\"running\":true,\"windows\":["
    set separator to ""
    tell application "Microsoft PowerPoint"
      repeat with windowIndex from 1 to count of slide show windows
        set w to slide show window windowIndex
        set p to presentation of w
        set currentPath to my canonicalPath(get full name of p)
        set positionNumber to current show position of slideshow view of w
        set slideCount to count of slides of p
        set viewState to slide state of slideshow view of w as text
        set fullScreenFlag to is full screen of w as text
        set wb to bounds of w
        set boundsJSON to "[" & item 1 of wb & "," & item 2 of wb & "," & item 3 of wb & "," & item 4 of wb & "]"
        set output to output & separator & "{\"path\":" & my jsonQuote(currentPath) & ",\"slide\":" & positionNumber & ",\"total\":" & slideCount & ",\"state\":" & my jsonQuote(viewState) & ",\"fullscreen\":" & fullScreenFlag & ",\"bounds\":" & boundsJSON & "}"
        set separator to ","
      end repeat
    end tell
    tell application "Microsoft PowerPoint"
      set presenterCount to count of presenter view windows
      set documentCount to count of presentations
      set isFront to frontmost
    end tell
    return output & "],\"presenterCount\":" & presenterCount & ",\"documentCount\":" & documentCount & ",\"front\":" & (isFront as text) & "}"
  end if

  set targetPath to item 2 of argv
  if operation is "start" or operation is "prepare" then
    set targetFile to POSIX file targetPath
    set inWindow to (count of argv) > 4 and (item 5 of argv) is "window"
    tell application "Microsoft PowerPoint"
      if not inWindow then activate
      if operation is "prepare" then
        set existingName to my presentationNameForPath(targetPath)
        if existingName is not missing value then
          if not (saved of presentation existingName) then error "Sačuvaj postojeće izmene u PowerPointu pre pokretanja kroz StageDeck."
        end if
        open targetFile
      end if
      -- Poll for the opened document instead of waiting a fixed time; same 2.3 s limit.
      set targetName to my presentationNameForPath(targetPath)
      repeat 46 times
        if targetName is not missing value then exit repeat
        delay 0.05
        set targetName to my presentationNameForPath(targetPath)
      end repeat
      set targetPresentation to missing value
      if targetName is not missing value then set targetPresentation to presentation targetName
      if targetPresentation is missing value then error "PowerPoint nije otvorio izabrani fajl."
      if operation is "prepare" then
        set wasSaved to saved of targetPresentation
        if inWindow then
          set show type of slide show settings of targetPresentation to slide show type window
        else
          set show type of slide show settings of targetPresentation to slide show type speaker
        end if
        if not inWindow and ((count of argv) < 4 or (item 4 of argv) is not "single") then
          set show with presenter of slide show settings of targetPresentation to ((count of argv) < 3 or (item 3 of argv) is not "false")
        end if
        if wasSaved then set saved of targetPresentation to true
      else
        run slide show slide show settings of presentation targetName
      end if
    end tell
    if operation is "prepare" then return "{\"ok\":true,\"wasSaved\":" & (wasSaved as text) & "}"
    return "{\"ok\":true}"
  end if

  if application "Microsoft PowerPoint" is not running then return "{\"ok\":true}"
  -- PowerPoint pauses its show, with every video and animation, whenever another
  -- app is in front. It goes on only once PowerPoint is in front again.
  if (count of argv) > 4 and (item 5 of argv) is "window" then
    -- A show in a window is never paused; the app in front stays there.
  else if operation is "resume" or operation is "next" or operation is "previous" then
    tell application "Microsoft PowerPoint"
      if not frontmost then
        activate
        repeat 20 times
          if frontmost then exit repeat
          delay 0.02
        end repeat
      end if
    end tell
    if operation is "resume" then return "{\"ok\":true}"
  end if
  tell application "Microsoft PowerPoint"
    set targetName to my presentationNameForPath(targetPath)
    set targetPresentation to missing value
    if targetName is not missing value then set targetPresentation to presentation targetName
    repeat with windowIndex from 1 to count of slide show windows
      set w to slide show window windowIndex
      if my canonicalPath(get full name of presentation of w) is my canonicalPath(targetPath) then
        set v to slideshow view of w
        if operation is "stop" then
          exit slide show v
        else if operation is "next" then
          go to next slide v
        else if operation is "previous" then
          go to previous slide v
        end if
        exit repeat
      end if
    end repeat
    if (operation is "stop" or operation is "close") and targetPresentation is not missing value then
      if saved of targetPresentation then
        close targetPresentation saving no
      else
        close targetPresentation saving ask
      end if
    end if
  end tell
  return "{\"ok\":true}"
end run
