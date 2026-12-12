$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
. (Join-Path $PSScriptRoot 'windows-display.ps1')
. (Join-Path $PSScriptRoot 'powerpoint-lifecycle.ps1')
[PptDisplay]::RegisterOfficeMessageFilter() | Out-Null
# StageDeck keeps a loaded worker in reserve; this line says it is ready.
[Console]::WriteLine('{"ready":true}')
$ppt = $null
$sessions = @{}
# Windows ends this worker together with StageDeck. If StageDeck ends during a
# show, powerpoint-guard.ps1 shows the transparent editor again; this worker
# starts it when it makes the editor transparent and ends it when it exits
# normally.
$guard = 0
$startGuard = $false
function Start-RevealGuard {
  if ($script:guard -and (Get-Process -Id $script:guard -ErrorAction SilentlyContinue)) { return }
  $script:guard = [PptDisplay]::StartHidden('"' + (Join-Path $PSHOME 'powershell.exe') + '" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $PSScriptRoot 'powerpoint-guard.ps1') + '" -Worker ' + $PID)
}
while ($null -ne ($line = [Console]::ReadLine())) {
  $stage='request'
  $rootHandle=0
  try {
    $req = $line | ConvertFrom-Json
    $stage='status'
    if ($req.operation -eq 'confirm-close') {
      # This request runs in a fresh worker with no Office COM references.
      $stage='confirm-close'
      $deadline=[DateTime]::UtcNow.AddSeconds(4)
      do {
        $remaining=@($req.options.handles | Where-Object {[PptDisplay]::Visible([long]$_)})
        if($remaining.Count){Start-Sleep -Milliseconds 100}
      } while($remaining.Count -and [DateTime]::UtcNow -lt $deadline)
      if($remaining.Count){throw 'PowerPoint prozor je još otvoren. Zatvaranje nije završeno; ponovi isti taster.'}
      $result=@{ok=$true;remainingWindows=@()}
    } elseif ($req.operation -eq 'front') {
      # Windows: brings StageDeck's own output windows to the front and makes
      # the last one active; Windows would leave them behind the active window.
      $stage='front'
      $result=@{ok=$true;active=[PptDisplay]::BringToFront([long[]]@($req.options.handles))}
    } elseif ($req.operation -eq 'watch') {
      # A quick look at StageDeck's running show, several times a second. It
      # reports a show that ended outside StageDeck, and leaves PowerPoint's
      # black end-of-show screen at once: a press past the last slide goes
      # back to that slide.
      $stage='watch'
      $result=@{ok=$true}
      $session=$sessions[$req.path]
      if($null -ne $session -and $null -ne $session.view){
        if(-not [PptDisplay]::Visible($session.slides)){$result.showing=$false}
        else {
          try {
            $view=$session.view
            if([int]$view.State -eq 5){$view.Previous();$result.returned=$true}
            else{$result.last=Test-ShowFinished $view $session.last}
          } catch { # PowerPoint is busy; the regular status check reports problems.
          }
        }
      }
    } elseif ($req.operation -eq 'reveal') {
      # StageDeck quit during a show and left PowerPoint's editor transparent.
      $stage='reveal'
      $result=@{ok=$true;revealed=[PptDisplay]::RevealConcealed()}
    } elseif ($req.operation -eq 'status') {
      if (-not (Get-Process POWERPNT -ErrorAction SilentlyContinue)) {
        $ppt = $null
        $result = @{ running = $false; windows = @(); documentCount = 0 }
      } else {
        if ($null -eq $ppt) {
          try { $ppt = [Runtime.InteropServices.Marshal]::GetActiveObject('PowerPoint.Application') }
          catch {
            if ($_.Exception.HResult -ne -2147221021 -and $_.Exception.InnerException.HResult -ne -2147221021) { throw }
          }
        }
        $windows = @()
        if ($null -eq $ppt) {
          $result = @{ running = $false; windows = @(); documentCount = 0 }
        } else {
          for ($i = 1; $i -le $ppt.SlideShowWindows.Count; $i++) {
            $w = $ppt.SlideShowWindows.Item($i)
            $file = $w.Presentation.FullName
            $window = @{ path=$file; slide=$w.View.CurrentShowPosition; total=$w.Presentation.Slides.Count; state=[string]$w.View.State }
            $session = $sessions[$file]
            if ($null -ne $session -and $session.nativeOutput) {
              try { Get-VerifiedNativeOutputs $session.handles $session.options | Out-Null }
              catch { $window.outputError = $_.Exception.Message }
            }
            $windows += $window
          }
          $result = @{ running = $true; windows = $windows; documentCount = $ppt.Presentations.Count; protectedDocumentCount = $ppt.ProtectedViewWindows.Count; officeVersion = [string]$ppt.Version }
        }
      }
    } else {
      $stage='connect-office'
      # A PowerPoint that quit or was ended since the last command.
      if ($null -ne $ppt -and ($req.operation -eq 'start' -or $req.operation -eq 'thumbnail')) {
        try { if ($null -eq $ppt.Presentations) { $ppt = $null } } catch { $ppt = $null }
      }
      if ($null -eq $ppt) {
        try { $ppt = [Runtime.InteropServices.Marshal]::GetActiveObject('PowerPoint.Application') }
        catch { $ppt = New-Object -ComObject PowerPoint.Application }
      }
      $stage='open-document'
      if ($req.operation -eq 'start' -or $req.operation -eq 'thumbnail') {
        $deck = $null
        $openedForPreview = $false
        for ($i=1; $i -le $ppt.Presentations.Count; $i++) {
          if ($ppt.Presentations.Item($i).FullName -eq $req.path) { $deck = $ppt.Presentations.Item($i); break }
        }
        if ($null -eq $deck) {
          $withWindow = if ($req.operation -eq 'thumbnail') { 0 } else { -1 }
          try {
            $deck = $ppt.Presentations.Open($req.path, -1, 0, $withWindow)
          } catch {
            $openError = $_
            if (Test-ProtectedPresentation $ppt $req.path) {
              throw 'PowerPoint je otvorio fajl u zaštićenom prikazu. Proveri fajl u desktop PowerPointu, zatim ponovi GO.'
            }
            throw $openError
          }
          if ($null -eq $deck) {
            if (Test-ProtectedPresentation $ppt $req.path) {
              throw 'PowerPoint je otvorio fajl u zaštićenom prikazu. Proveri fajl u desktop PowerPointu, zatim ponovi GO.'
            }
            throw 'PowerPoint nije otvorio izabrani fajl.'
          }
          $openedForPreview = $req.operation -eq 'thumbnail'
        }
        if($req.operation -eq 'start' -and $deck.Saved -eq 0){throw 'Sačuvaj postojeće izmene u PowerPointu pre pokretanja kroz StageDeck.'}
        if ($req.operation -eq 'thumbnail') {
          try {
            $deck.Slides.Item(1).Export($req.output, 'PNG', 960, 540)
            $result = @{ ok = $true; total = $deck.Slides.Count }
          } finally {
            if ($openedForPreview) {
              $deck.Close()
              if (Close-EmptyPowerPoint $ppt) {
                $result.officeClosed=$true
                foreach ($com in @($deck,$w,$show,$ppt)) { if ($null -ne $com -and [Runtime.InteropServices.Marshal]::IsComObject($com)) { try { [Runtime.InteropServices.Marshal]::FinalReleaseComObject($com) | Out-Null } catch {} } }
                $deck=$null; $w=$null; $show=$null; $ppt=$null
                [GC]::Collect(); [GC]::WaitForPendingFinalizers()
              }
            }
          }
        } else {
          $stage='resolve-displays'
          $req.options.audience = Get-NativeMonitorRectangle $req.options.audience
          $req.options.control = Get-NativeMonitorRectangle $req.options.control
          if ($req.options.separate -and
              $req.options.audience.x -eq $req.options.control.x -and
              $req.options.audience.y -eq $req.options.control.y) {
            throw 'Izabrani ekran više nije dostupan. Proveri režim Proširi (Win+P) i raspored u Ekranima.'
          }
          $stage='prepare-presenter'
          $ppt.Visible = -1
          if($deck.Windows.Count -gt 0){$deck.Windows.Item(1).Activate()}
          $rootHandle=Get-DocumentRoot $ppt $deck
          $sessions[$req.path]=@{root=$rootHandle;outputs=@()}
          $before=@([PptDisplay]::Windows($rootHandle))
          [PptDisplay]::Restore($rootHandle)
          $wasSaved = $deck.Saved
          $deck.SlideShowSettings.ShowType = 1
          $deck.SlideShowSettings.ShowPresenterView = if ($req.options.showPresenter -eq $false) { 0 } else { -1 }
          if($req.options.showPresenter -ne $false){
            try {
              if(-not $ppt.CommandBars.GetPressedMso('SlideShowUsePresenterView')){$ppt.CommandBars.ExecuteMso('SlideShowUsePresenterView')}
            } catch { # Office versions without this Ribbon control still use the document setting.
            }
          }
          if ($wasSaved -eq -1) { $deck.Saved = -1 }
          if($null -ne $req.options.control){$control=$req.options.control;[PptDisplay]::Move($rootHandle,$control.x,$control.y,$control.width,$control.height)}
          $stage='start-slideshow'
          $show = $deck.SlideShowSettings.Run()
          $stage='route-windows'
          $handles=Set-ProjectionWindows $ppt $show $req.options $rootHandle $before
          $sessions[$req.path].outputs=@($handles.Values)
          $concealed=[PptDisplay]::Conceal($rootHandle)
          $startGuard=$concealed
          $sessions[$req.path].view=$show.View
          $sessions[$req.path].slides=[long]$handles.slides
          $sessions[$req.path].last=Get-ShowLastSlide $deck
          $result=@{ok=$true;handles=$handles;editorHandle=$rootHandle;concealed=$concealed}
          if ($req.options.nativeOutput) {
            $stage='verify-native-output'
            $result.nativeOutputs=@(Get-VerifiedNativeOutputs $handles $req.options)
            $sessions[$req.path].nativeOutput=$true
            $sessions[$req.path].handles=$handles
            $sessions[$req.path].options=$req.options
          }
        }
      } else {
        $stage=$req.operation
        $closingDeck = $null
        for ($i=1; $i -le $ppt.SlideShowWindows.Count; $i++) {
          $w = $ppt.SlideShowWindows.Item($i)
          if ($w.Presentation.FullName -eq $req.path) {
            $closingDeck = $w.Presentation
            if (($req.operation -eq 'stop' -or $req.operation -eq 'close') -and $closingDeck.Saved -eq 0) { throw 'Prezentacija ima nesačuvane izmene. Sačuvaj je u PowerPointu pre zatvaranja.' }
            switch ($req.operation) {
              'stop' { $w.View.Exit() }
              'close' { $w.View.Exit() }
              'next' {
                # One press too many on the last slide must not end the show.
                $view=$w.View
                if([int]$view.State -eq 5){$view.Previous()}
                elseif(-not (Test-ShowFinished $view (Get-ShowLastSlide $w.Presentation))){$view.Next()}
              }
              'previous' { $w.View.Previous() }
            }
            break
          }
        }
        if ($req.operation -eq 'stop' -or $req.operation -eq 'close') {
          if ($null -eq $closingDeck) {
            for ($i=1; $i -le $ppt.Presentations.Count; $i++) {
              if ($ppt.Presentations.Item($i).FullName -eq $req.path) { $closingDeck = $ppt.Presentations.Item($i); break }
            }
          }
          if ($null -ne $closingDeck) {
            if ($closingDeck.Saved -eq 0) { throw 'Prezentacija ima nesačuvane izmene. Sačuvaj je u PowerPointu pre zatvaranja.' }
            $closingDeck.Close()
          }
          $stage='close-office'
          $session=$sessions[$req.path]
          if($null -ne $session -and $null -ne $session.view){try{[Runtime.InteropServices.Marshal]::FinalReleaseComObject($session.view)|Out-Null}catch{};$session.view=$null}
          # Switching decks: the next deck opens in this PowerPoint at once, so it stays open.
          $officeClosed=if($req.options.keepOffice -eq $true){$false}else{Close-EmptyPowerPoint $ppt}
          if(-not $officeClosed){[PptDisplay]::RevealConcealed()|Out-Null}
          if($officeClosed){
            foreach($com in @($closingDeck,$w,$show,$deck,$ppt)){if($null -ne $com -and [Runtime.InteropServices.Marshal]::IsComObject($com)){try{[Runtime.InteropServices.Marshal]::FinalReleaseComObject($com)|Out-Null}catch{}}}
            $closingDeck=$null; $w=$null; $show=$null; $deck=$null; $ppt=$null
            [GC]::Collect(); [GC]::WaitForPendingFinalizers()
          }
          $remaining=@()
          $expected=@()
          if($null -ne $session){
            $expected=@($session.outputs)
            if($officeClosed){$expected+=@($session.root)}
            if(-not $officeClosed){
              $deadline=[DateTime]::UtcNow.AddSeconds(4)
              do {
                $remaining=@($expected | Where-Object {[PptDisplay]::Visible([long]$_)})
                if($remaining.Count){Start-Sleep -Milliseconds 100}
              } while($remaining.Count -and [DateTime]::UtcNow -lt $deadline)
            }
          }
          if($remaining.Count){throw 'PowerPoint prozor je još otvoren. Zatvaranje nije završeno; ponovi isti taster.'}
          $sessions.Remove($req.path)
          # Office stays open for the user's own presentations. StageDeck lets
          # go of it by ending this worker, or PowerPoint could not quit when
          # the user closes it.
          $result=@{ok=$true;officeClosed=$officeClosed;officeLeftOpen=(-not $officeClosed -and $req.options.keepOffice -ne $true);closingHandles=$expected;remainingWindows=@()}
        }
      }
      if ($req.operation -notin @('thumbnail','start','stop','close')) { $result = @{ ok = $true } }
    }
    @{ id = $req.id; result = $result } | ConvertTo-Json -Depth 10 -Compress | ForEach-Object { [Console]::WriteLine($_) }
    if ($startGuard) { $startGuard = $false; try { Start-RevealGuard } catch {} }
  } catch {
    $startGuard = $false
    $cause=$_.Exception
    while($null -ne $cause.InnerException){$cause=$cause.InnerException}
    $detail=$cause.Message
    $code=('{0:X8}' -f ([long]$cause.HResult -band 4294967295L))
    if($detail -match '80040154|Class not registered'){$detail='Desktop Microsoft PowerPoint nije registrovan na Windowsu. Otvori PowerPoint ručno ili popravi Office instalaciju.'}
    elseif($detail -match '80010001|8001010A'){$detail='PowerPoint je zauzet ili čeka dijalog. Zatvori dijalog u PowerPointu i ponovi GO.'}
    if($req.operation -eq 'stop' -or $req.operation -eq 'close'){try{[PptDisplay]::RevealConcealed()|Out-Null}catch{}}
    $windows=@([PptDisplay]::Windows($rootHandle) | ForEach-Object { [PptDisplay]::Describe($_) })
    @{ id = $req.id; error = ('PowerPoint ['+$stage+', '+$code+']: '+$detail); diagnostics=@{stage=$stage;hresult=$code;message=$detail;windows=$windows} } | ConvertTo-Json -Depth 6 -Compress | ForEach-Object { [Console]::WriteLine($_) }
    $ppt = $null
  }
}
# StageDeck closed this worker's input while it still controlled PowerPoint:
# an editor that StageDeck made transparent shows again.
if ($null -ne $ppt) { try { [PptDisplay]::RevealConcealed() | Out-Null } catch {} }
if ($guard) { try { Stop-Process -Id $guard -Force -ErrorAction SilentlyContinue } catch {} }
