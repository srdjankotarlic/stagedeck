# Verification

Stability takes priority over startup speed. Existing PowerPoint readiness, output placement, capture and complete-close checks remain in place.

## StageDeck 0.7.0: Pro mode

**Mac, real PowerPoint 16, macOS 27, two 1080p monitors** (`scripts/check-pro-show.cjs`). The script runs a whole show from the packaged app and follows every picture on the audience output: colors, edges, fast clicks, presses past the end, blackout, video, switches, PDF, broken files, hidden slides, and forced crashes of PowerPoint, the capture and an output page.

| Measured | Result |
| --- | --- |
| Color difference to the source | at most 1 of 255 |
| Slide change after a press | about 0.35 s |
| Start of a presentation | about 2.2–2.8 s |
| 30 fps clip | 28–30 pictures a second |
| 50 fps clip | 43–49 |
| 60 fps clip | 48–57 |
| The same over the network to a browser on the same computer | about 25 |

In the last full run 29 of 32 checks passed. Two of the others passed after a fix. The remaining one is the 50 fps clip on a 50 Hz output, which plays at about 46 pictures a second; PowerPoint alone also loses frames at 50 and 60 fps on this computer.

**Windows** (GitHub Actions, Windows Server): the ordinary transitions and the same transitions in Pro mode with simulated PowerPoint windows, the speaker screen over the network, and both again in the installed app.

**Not verified in Pro mode:** real PowerPoint on Windows, three or more monitors, a tablet over a real Wi-Fi network, a touch monitor, a physical clicker, and losing the video signal during a show. Rehearse your setup before an event.

## StageDeck 0.6.4: a show ended or overrun in PowerPoint

The 0.6.3 measurements covered StageDeck's own commands. This round also ends and overruns shows from inside PowerPoint, as a presenter can: a clicker press past the last slide, Esc, and PowerPoint's close button.

### Setup

Same computer and method as for 0.6.3 (below): a Windows 11 laptop with an external 1080p monitor and PowerPoint 2010 x64. The app ran from source with a separate test library. `scripts/check-windows-real-powerpoint.cjs` gained:
- **The live sequence (`--sequence live`).** In a running show it uses the clicker keys, the keyboard and StageDeck's next and previous, then:
  - Next and a clicker press on the last slide;
  - Esc;
  - PDF keys and a video slide;
  - Esc and the close button after one deck replaced another.
- **PowerPoint's own black.** Black that PowerPoint paints itself when a show is ended or overrun inside PowerPoint is listed apart and does not fail the run. Office windows still fail it.
- **`--streamdeck`.** It presses StageDeck's keys through the real Elgato plugin. The plugin talks to a stand-in for the Stream Deck app and reaches only the test's StageDeck.
- **Transparent windows.** The window log marks fully transparent windows, which neither show nor hide anything.

### What was wrong in 0.6.3

Measured on the installed 0.6.3:
1. **One press too many ended the show.**
   - StageDeck's Next on the last slide took PowerPoint to its black "End of slide show" screen. The Slides screen stayed black until the next command: 2.6 s and 17.6 s in the test.
   - A clicker press on that screen ended the show.
2. **PowerPoint's editor after an end inside PowerPoint.** PowerPoint shows its editor as soon as a show ends inside it. StageDeck noticed such an end only at its next status check, which runs every 1.5 s.
   - Slides on the external screen, Notes on the laptop: the editor showed on the Notes screen for about 0.8 s after Esc, 0.9 s after a press that ended the show, and 0.1 s after the close button.
   - With no Notes screen, the worker places the editor on the control screen, which is then the Slides screen. The audience saw it for 0.46 s after a press that ended the show, and for 0.1 s after the close button.
3. **Black on captured outputs.** This was measured on the work branch before the capture change, with Slides on both screens.
   - Closing PowerPoint by hand turned both screens black for 172–199 ms, until StageDeck covered them.
   - StageDeck reported "The PowerPoint video connection was interrupted."
   - The cause: PowerPoint paints its show black before it closes it, and the capture ended on that frame.
4. **A PDF page turn once showed 46 ms of black.** The page canvas is cleared before the next page is drawn.

### What changed

- **Next on the last slide.** The worker leaves out Next once the show's last slide has played every click. The last slide is the end of the slide range, before any hidden slides there. Looping and custom shows are unchanged.
- **The `watch` operation.** It runs every 100 ms, and every 40 ms on the last step. It takes 3 ms (median; 7–11 ms at the 95th percentile).
  - It checks that the show window is still visible.
  - It takes a show on PowerPoint's end screen back to the last slide with `View.Previous()`.
  - A show that is gone is then handled as before: the status check covers the screens and closes Office.
- **A transparent editor.** PowerPoint's editor is fully transparent (a layered window at alpha 0) while StageDeck's show runs. It is shown again:
  - when Office stays open after a stop, or after a stop or close that failed;
  - when the worker exits while it still controls PowerPoint;
  - when StageDeck ends unexpectedly. Windows then ends StageDeck's PowerPoint workers at once, so the worker starts a small helper (`powerpoint-guard.ps1`) when it makes the editor transparent. The helper has no window, runs at below-normal priority and waits for the worker to end; the worker ends it when it exits normally;
  - at StageDeck's next start, when StageDeck and the helper were both ended, using a marker file in the app data.
- **Letting go of PowerPoint.** When a stop leaves PowerPoint open for the user's own presentations, the worker that controlled it now exits, and a standby worker takes over. Before, the worker kept its hold on PowerPoint, which then could not quit when the user closed it and stayed running without a window.
- **Captured outputs keep the last frame that was not black.**
  - Each new frame is checked on a 64×36 copy, which takes 4–6 ms. A slide that does not change sends no frames.
  - A black frame brings the kept frame to the front for up to 250 ms, so a black slide in a deck shows after 250 ms.
  - The kept frame stays once the capture ends or the watch reports the end.
  - A capture that ends because the show window closed is handled as a show that ended outside StageDeck.
- **PDF pages** are drawn off screen and copied over in one step.
- **A hung active window.** Before activating the show, the worker no longer shares input with an active window that has stopped responding.
- The macOS code paths are unchanged.

### Result

Live sequence (22 steps) on every two-screen layout, app from source with the final code. There was 0 ms of black from StageDeck and 0 ms of Office windows on every output screen, the Notes screen included. The table lists the black that PowerPoint painted itself on the Slides screens. It varies from run to run: an earlier round of the same runs measured between 0 and 98 ms in the same places.

| Layout | Next on the last slide | Press past the end | Esc | Esc after a switch | Close button after a switch |
|---|---|---|---|---|---|
| Slides external, Notes laptop | stays on the slide | 74 ms, then the last slide again | 68 ms | 47 ms | 44 ms |
| Slides laptop, Notes external | stays | 113 ms | 72 ms | 64 ms | 64 ms |
| Slides external, laptop controls | stays | 47 ms | 0 ms | 0 ms | 0 ms |
| Slides laptop, external controls | stays | 0 ms | 0 ms | 56 ms | 57 ms |
| Slides on both screens (capture) | stays | 0 ms | 0 ms | 0 ms | 0 ms |

- **Captured outputs** now keep the last slide when PowerPoint is closed or Esc is pressed.
- **PowerPoint's end screen** still shows on captured outputs for a moment after a press past the end. It carries the small "End of slide show" text, so it is not black enough to bring the kept frame forward. PowerPoint's own outputs show it just as long.
- **The rest of the live sequence** behaved as in 0.6.3: keys, PDF keys and the video slide.
- **PowerPoint quit** after each run, and no process was left behind.

Full sequence (23 starts, switches and stops) on every two-screen layout:

| Layout | Path | Black | Office windows | First start | PPT → PPT | Stop (command) | Start/stop cycles |
|---|---|---|---|---|---|---|---|
| Slides external, Notes laptop | PowerPoint full screen | 0 ms | 0 ms | 4.9 s | 3.1 s | 1.04 s | 3.8–4.3 s / 1.02–1.08 s |
| Slides laptop, Notes external | PowerPoint full screen | 0 ms | 0 ms | 4.7 s | 2.8 s | 1.06 s | 3.8–3.9 s / 1.02–1.13 s |
| Slides external, laptop controls | PowerPoint full screen | 0 ms | 0 ms | 3.9 s | 2.1 s | 0.95 s | 3.0–3.1 s / 0.94–1.00 s |
| Slides laptop, external controls | PowerPoint full screen | 0 ms | 0 ms | 3.7 s | 1.9 s | 0.98 s | 2.8–2.9 s / 0.95–0.99 s |
| Slides on both screens | window capture | 0 ms | 0 ms | 5.0 s | 3.3 s | 1.11 s | 4.0–5.0 s / 1.07–1.12 s |

Starts, switches and stops take about as long as in 0.6.3.

Other runs, all with 0 ms black and 0 ms Office windows:
- a PDF first in a fresh session (shown after 1.2 s);
- the full sequence with StageDeck's desk active before each step;
- starts and stops pressed through the Elgato plugin built from this branch, six starts and stops: starts 3.9–4.8 s, stops 1.2–1.3 s.

### Shows that end without StageDeck's stop

`scripts/check-windows-crash.cjs` is new. It starts the app with a test library and opens and closes only its own presentations. It watches PowerPoint's editor windows in the window log every 20 ms. From source, all 22 checks passed:

| Case | Result |
|---|---|
| StageDeck stops the show while another presentation keeps PowerPoint open | the editor is shown again and PowerPoint stays open |
| The show is ended in PowerPoint (`View.Exit`, as with Esc) while another presentation keeps it open | StageDeck notices the end after 1.5 s, measured from the check's own PowerShell command, which takes most of that; the editor is shown again |
| The user then quits PowerPoint | PowerPoint quits on its own |
| The next start after that | works |
| StageDeck's main process is ended during a show | the helper shows the editor again after 0.48 s; no worker or helper is left |
| StageDeck and every process it started are ended during a show (`taskkill /T`) | the editor stays transparent until StageDeck starts again, and is shown 1.1 s after that launch |
| StageDeck closes normally | no helper is left |

### The installed build

Built from this branch with `npm run build:win`, packaged with `scripts/package-downloads.py` and installed with `Install-StageDeck.cmd` (app and plugin 0.6.4.0). Every run had 0 ms of black from StageDeck and 0 ms of Office windows:
- live sequence, Slides external and Notes laptop. PowerPoint's own black: 0 ms after a press past the end, 89 ms after Esc, 78 ms after Esc following a switch, 42 ms after the close button;
- live sequence, Slides on both screens: 0 ms;
- full sequence, Slides external and Notes laptop: first start 4.6 s, PPT → PPT 3.0 s, stop 1.08 s, cycles 3.8–3.9 s / 1.01–1.12 s;
- starts and stops pressed through the installed Elgato plugin: starts 3.9–4.8 s, stops 1.16–1.25 s;
- `Proveri Windows.cmd` (11 checks) passed in 16 s, and `npm run test:ui` against the installed app passed in 21 s;
- `check-windows-crash.cjs --exe`: 22 of 22 checks. The editor was shown again 0.42 s after StageDeck's main process was ended, and 1.0 s after the next launch when every StageDeck process had been ended.

### Known limits

- After StageDeck's workers were ended, PowerPoint stays running in the background for several minutes after the user quits it. Windows releases an ended program's hold on PowerPoint only after that time. The check stops such a PowerPoint itself, and only an instance it started that shows no window.

### Not verified

- Three-screen layouts.
- Microsoft 365 PowerPoint. The test used PowerPoint 2010.
- A physical clicker and a physical Stream Deck. Clicker keys were typed into the active window, and Stream Deck keys went through the real plugin with a stand-in for the Stream Deck app.

## StageDeck 0.6.3: Windows with real PowerPoint

The 0.6.2 Windows CI uses a simulated PowerPoint that runs inside StageDeck's own process. This section is the first measurement with the real Office.

### Setup

- Windows 11 laptop with a 2560×1600 panel at 150%, plus an external 1080p monitor at 100%. The scaling is mixed.
- PowerPoint 2010 x64 (14.0).
- The app ran from source, with a separate test library (`STAGEDECK_TEST_DATA`).
- `scripts/check-windows-real-powerpoint.cjs` drives the app through its local bridge, using its own fixtures:
  - two decks of two solid-color slides with notes;
  - a two-page PDF.
- One GDI sampler per output screen reads the middle of the screen, 27–41 times a second.
- A window logger records every top-level window in z-order every 5 ms.
- A plain colored window on each screen stands in for the desktop. Before every start it is made the active window, as another app is when a Stream Deck key is pressed.
- The sequence:
  - first start;
  - next slide;
  - PowerPoint → PowerPoint;
  - PowerPoint → PDF;
  - PDF → PowerPoint;
  - stop;
  - three PDF starts and stops;
  - PDF → PowerPoint;
  - stop;
  - five start/stop cycles.
- Each step is judged until the next one begins:
  - **Black:** the ms a screen was black or the empty-window gray.
  - **Office:** the ms a PowerPoint window other than the slide show (Slides) or Presenter View (Notes) was visible.
  - **Visible:** when every screen showed its new content.
- Frames where another program's window (a pop-up, the operator's own apps) is in front of a screen are not judged.

### What was wrong in 0.6.2

1. **The show opened behind the active window.** Windows opens a background process's new windows behind the active window:
   - When the operator's last click was on StageDeck's desk, Presenter View opened behind the desk, so the presenter could not see the notes.
   - When another app was active, the audience saw that app once the covers went away.
   - The slide show never became the active window, so a presentation clicker's Page Down/Up went to the desk, which ignores them.

   The simulated PowerPoint did not show this, because it is part of StageDeck's own process. `SetWindowPos(HWND_TOP)` from the worker did not help.
2. **Black or gray frames of 25–200 ms** appeared on both screens whenever a cover appeared and in some switches.
   - A newly shown full-screen Chromium window reaches the screen in its frame color (#D3E3FD, or #202020 in the dark theme) or its black background before its page.
   - Waiting for two animation frames was not enough: the page was often still not composited.
3. **A PDF output also opened behind the active window**, for the same reason. `BrowserWindow.focus()` is refused by Windows' foreground lock.
4. **A 70 ms black frame on the window-capture path.** When one deck replaced another and more than one Slides screen was used, the captured output swapped its video for a canvas, and the canvas first reached the screen black.

### What changed

- After placing the windows, the worker brings Presenter View and then the slide show to the front and activates the slide show. For that moment it shares the active window's input state, which Windows requires before it lets a background process take the foreground.
- A PDF output is brought forward and activated the same way, by a new worker operation (`front`) that does not touch Office. The worker is warmed up while the PDF loads. The step takes about 25 ms with a running worker, and about 125 ms right after it started.
- On Windows, covers and captured outputs are shown at 1% opacity. They turn opaque once their page has drawn two animation frames and a 4×4 picture of it has been taken, which makes Chromium composite it. The wait is at most 250 ms, and measured 11–99 ms (mostly 20–40 ms).
- Removed windows are made transparent at once, and destroyed 80 ms later without anyone waiting for it.
- On Windows a freezing captured output pauses its video and draws the still frame under the video before the video goes.
- The macOS code paths are unchanged.

### Result

Layout 1 (Slides on the external screen, Notes on the laptop), full sequence with another app active:

| | 0.6.2 | This branch |
|---|---|---|
| Steps with black, external (Slides) | 13 of 23, up to 198 ms | 0 of 23 |
| Steps with black, laptop (Notes) | 14 of 23, up to 119 ms | 0 of 23 |
| PowerPoint editor or other Office window visible | 0 ms | 0 ms |
| Steps where the new show stayed hidden behind the active window | 14 (every start and switch, and the next slide after the first start) | 0 |
| Active window after a PowerPoint start | the other app | the slide show |
| Active window after a PDF start | the other app | the PDF output |
| PowerPoint left running after the last stop | no | no |

Every two-screen layout, full sequence (23 steps), on this branch:

| Layout | Path | Black | Office windows | First start | PPT → PPT | Stop (command) | Start/stop cycles |
|---|---|---|---|---|---|---|---|
| Slides external, Notes laptop | PowerPoint full screen | 0 ms | 0 ms | 4.7 s | 3.1 s | 1.2 s | 3.7–4.1 s / 1.10–1.15 s |
| Slides laptop, Notes external | PowerPoint full screen | 0 ms | 0 ms | 4.6 s | 2.8 s | 1.1 s | 3.6–4.0 s / 1.05–1.16 s |
| Slides external, laptop controls | PowerPoint full screen | 0 ms | 0 ms | 3.6 s | 2.1 s | 1.0 s | 2.8–2.9 s / 0.96–1.00 s |
| Slides laptop, external controls | PowerPoint full screen | 0 ms | 0 ms | 3.7 s | 1.9 s | 1.0 s | 2.7–2.9 s / 0.93–1.03 s |
| Slides on both screens | window capture | 0 ms | 0 ms | 6.0 s | 3.3 s | 1.1 s | 4.7–4.9 s / 1.07–1.16 s |

Times are command durations. The audience sees the desktop picture, or the last slide when switching, until the new content appears.

Compared with 0.6.2 in layout 1, a start or switch takes about 0–200 ms longer, a stop about 0–40 ms. Each cover now waits until its page is composited (11–99 ms, in parallel on every screen) before the audience can see it.

A PDF started first in a fresh session, before any PowerPoint show, opened behind the active window on the measured branch until the `front` step was added. It now appears after about 1.4 s, and after about 1.2 s later in the session, and it is the active window.

Live checks in layout 1, typing keys into the active window as a clicker does:
- Page Down, Page Up and Right arrow moved the slide show, and Presenter View followed within about 140 ms.
- StageDeck's own next and previous worked.
- In a PDF, Page Down and Page Up moved the page in about 50 ms.
- Esc in the slide show:
  - PowerPoint itself ends the show and draws one black frame (about 50 ms) on the Slides screen, which StageDeck cannot prevent.
  - Its editor is visible on the Notes screen for about 0.6 s, until StageDeck's next status check covers the screens and closes PowerPoint.
  - No PowerPoint process is left behind.

Checked with the laptop screen only, after the external monitor disconnected:
- A slide with a self-starting video played its colors every 0.5 s on the Slides screen, the slide stayed at 1, and there was no black frame. After the stop, the desktop picture appeared.
- PowerPoint closed with its close button during a show:
  - Its editor was visible for about 120 ms while Windows animated the close.
  - StageDeck noticed within about 0.8 s, covered the screen and ended the show.
  - No PowerPoint process was left behind.

  With one screen the editor sits on the audience screen. With two it sits on the control screen.

### Installed build

The bundle from `npm run build:win` was installed over 0.6.2 with `Install-StageDeck.cmd`. That also updated the Elgato plugin, which had stayed at 0.5.6 on this machine. The installed app was then measured with `--exe`:

- Layout 1, full sequence: 0 ms black and 0 ms Office windows on both screens in all 23 steps. First start 5.1 s, PPT → PPT 3.0 s, stops 1.05–1.14 s, start cycles 3.7–3.9 s.
- Slides on both screens (capture path): 0 ms black and 0 ms Office windows in all 23 steps. A further run with six start/stop cycles also passed.
  - In one start of the 23-step run, the show began on slide 2 instead of 1. StageDeck sent no next command, and it did not happen again in 22 more starts.
  - On the capture path the slide show is now the active window, so a stray key goes to it, as a clicker's keys should.
- `--sequence live` with two screens:
  - Keys, PDF keys and the video slide behaved as above. The video's colors changed every 0.5 s on the Slides screen while Presenter View stayed on it.
  - Esc and PowerPoint's close button each showed one black frame from PowerPoint's own exit on the Slides screen (54–63 ms).
  - The editor appeared on the Notes screen for about 1 s after Esc, and for about 0.1 s after the close button.
  - No PowerPoint process was left.
- `npm run test:ui` against the installed app passed.

### Not verified

- Three-screen layouts. With two screens, the Slides + Notes path was checked on both screens, and the capture path with Slides on both.
- Newer Office versions (Microsoft 365). Their window classes and Presenter View may behave differently.
- A physical presentation clicker and Stream Deck keys. Keys were typed into the active window the way a clicker sends them.

## StageDeck 0.6.2: no PowerPoint window after a show ends

In 0.6.1, after a PowerPoint show was stopped, PowerPoint's own window blinked on the Notes screen for a moment.

### What caused it

PowerPoint for Mac closes its windows with a short fade, and the fade starts after the AppleScript that closed them has returned. The document window, which shows the current slide, goes last. Its fade began about 30 ms after the script returned and lasted about 170 ms. StageDeck removed its covers as soon as the script returned, so the document window was exposed while it faded.

### Mac measurement

- Setup: real PowerPoint 16.106 on an M1 Pro Mac with two external 1080p displays, Notes on one and Slides on the other.
- The packaged, signed universal app was driven through its local Stream Deck bridge.
- A ScreenCaptureKit sampler recorded one display at up to 60 frames per second. A second tool logged PowerPoint's and StageDeck's windows from the window server about every 5 ms.

| | 0.6.1 | 0.6.2 |
|---|---|---|
| Stops measured | 2 | 5 |
| PowerPoint window on the Notes display with nothing in front | about 145 ms after each stop | never |
| Stop command finished after | 741–957 ms | 888–924 ms |

The 0.6.2 stop finishes later because the desktop picture stays until PowerPoint's windows are gone. The audience sees the desktop picture the whole time. Over four runs and 12 closes (stops and switches), the covers waited 159–181 ms after PowerPoint returned. Every wait ended because the windows were gone; none reached the 2 s limit.

The full sequence on the released build:
- Every step had 0 ms of black on the Slides display. An earlier 0.6.2 build, which differed only in how a PDF first appears, had none on the Notes display either.
- The window log never showed a PowerPoint window on either display without a StageDeck window in front of it.
- On the Slides display, the new content was visible after:

| Step | Visible |
|---|---|
| First PowerPoint start | 3656 ms |
| PowerPoint → PowerPoint | 3545 ms |
| PowerPoint → PDF | 616 ms |
| PDF → PowerPoint | 3176 ms |
| Stop PowerPoint | 208 ms |
| Start PDF | 201 ms |
| Stop PDF | 34 ms |

Multi-display starts include PowerPoint's Set Up Slide Show step, as in 0.6.1.

The user who reported the blink confirmed on an earlier 0.6.2 build, with the same stop handling, that it is gone.

### Windows CI

Hosted Windows runners have no desktop PowerPoint. `scripts/check-windows-transitions.cjs` plays the sequence with simulated PowerPoint windows that misbehave on purpose:
- They open in front of everything.
- The slideshow is black before its first slide.
- The editor shows on the audience screen while a deck opens and closes.
- A closed editor stays on screen for 200 ms after the stop has returned, as PowerPoint for Mac's document window did above.

The audience screen was sampled 45 times a second. *Editor* is the time the simulated PowerPoint editor was visible. The times come from simulated Office and do not show how fast real Office is. Results from the [CI run](https://github.com/srdjankotarlic/stagedeck/actions/runs/48648937598):

| Step | Black | Editor | Visible after |
|---|---|---|---|
| First PowerPoint start | 0 ms | 0 ms | 1163 ms |
| Next slide | 0 ms | 0 ms | 7 ms |
| PowerPoint → PowerPoint | 0 ms | 0 ms | 1536 ms |
| PowerPoint → PDF | 0 ms | 0 ms | 1578 ms |
| PDF → PowerPoint | 0 ms | 0 ms | 1047 ms |
| Stop PowerPoint | 0 ms | 0 ms | 121 ms |
| Start PDF | 0 ms | 0 ms | 384 ms |
| Stop PDF | 0 ms | 0 ms | 22 ms |
| Start PDF again | 0 ms | 0 ms | 363 ms |
| Stop PDF again | 0 ms | 0 ms | 8 ms |
| Start PDF a third time | 0 ms | 0 ms | 344 ms |
| PDF → PowerPoint again | 0 ms | 0 ms | 1079 ms |
| Stop PowerPoint again | 0 ms | 0 ms | 144 ms |

While this release was prepared, the check found one black frame (about 30 ms) in two of three PDF starts. Waiting for drawn frames before showing the PDF did not remove it. A Windows PDF start now opens behind a photo of the desktop, as a PDF already opened behind the previous show's last frame during a switch. On the runner this makes a PDF start about 100 ms slower than before (344–384 ms instead of 233–292 ms).

Not covered: real PowerPoint on Windows was not run for this release. Test native Office output on your own show computer before an event, for example with the included `Proveri Windows.cmd`.

## StageDeck 0.6.1: transitions without black

A ScreenCaptureKit sampler recorded the main display at 60 frames per second. Meanwhile the packaged, signed app was driven through its local Stream Deck bridge.

- Setup: real PowerPoint 16.106, macOS on an M1 Pro, one display.
- Test files: two PowerPoint files (red and blue slides) and one PDF (green).
- *Black* is the time the screen was near-black. *Visible* is the time from the key press until the new content was on screen.

| Step | 0.6.0 black | 0.6.0 visible | 0.6.1 black | 0.6.1 visible |
|---|---|---|---|---|
| First PowerPoint start | 4194 ms | 4680 ms | 0 ms | 1594 ms |
| PowerPoint → PowerPoint | 2576 ms | 2744 ms | 0 ms | 1841 ms |
| PowerPoint → PDF | 780 ms | 944 ms | 0 ms | 604 ms |
| PDF → PowerPoint | 2329 ms | 2437 ms | 0 ms | 1426 ms |
| Stop PowerPoint | 362 ms | 532 ms | 0 ms | 149 ms |
| Start PDF | 0 ms | 251 ms | 0 ms | 201 ms |
| Stop PDF | about 34 ms | 61 ms | 0 ms | 29 ms |

During a switch, the previous presentation's last frame stays on screen until the next one is visible.

The same run was repeated with two displays:
- The laptop showed Notes. An external 1080p display showed Slides. Both displays were sampled.
- Every step had 0 ms of black on both displays.
- On the Slides display:
  - The first PowerPoint start took 3444 ms. This includes PowerPoint's Set Up Slide Show step, which multi-display starts need, at about 1.5 s.
  - PowerPoint → PowerPoint took 3450 ms, with the previous slide held the whole time.
  - PowerPoint → PDF took 601 ms. PDF → PowerPoint took 3048 ms.
  - Stopping PowerPoint showed the desktop after 223 ms. Starting a PDF took 250 ms, and stopping it 36 ms.
- StageDeck kept its Dock icon. Its outputs stayed in front of PowerPoint's windows on both displays.

Frame-by-frame screenshots show where the 0.6.0 black and blinks came from:
- The black guards.
- The macOS close animation of full-screen windows: one black frame, then a fade.
- Hiding StageDeck from the Dock when outputs opened. This moved the screen to another full-screen Space on the first show. It also left StageDeck without a Dock icon until it was restarted.

In 0.6.1, outputs and covers are macOS panels. A separate app was put into native full screen on the output display while a panel was showing. The panel stayed on top after the Space animation, and StageDeck remained a regular Dock app. An ordinary window disappeared in that test.

Not covered by this measurement:
- Mac layouts with more than two displays were not measured.
- Windows speed was not measured. The Windows changes (desktop pictures, held frames, keeping PowerPoint running between two PowerPoint files) are covered by the CI Office simulation and the existing Windows checks.

## StageDeck 0.6.0: Windows and macOS CI

- Every push and pull request now runs on **Windows and macOS** in GitHub Actions. The new macOS job builds the universal ScreenCaptureKit and display helpers and runs the unit and UI/PDF/Stream Deck protocol tests from source. It then packages the universal app with an ad-hoc test signature and runs the same UI tests against the packaged app. Released Mac builds are still signed on the build Mac with the persistent identity.
- The Windows job now also installs the **complete customer download** with `Install-StageDeck.cmd -NoPause`, the same way a customer does. It checks the installed app and Elgato plugin versions, the install report and the desktop shortcut, then runs the UI tests against the app installed in Program Files.
- `Install-StageDeck.cmd` forwards its arguments, so `-NoPause` allows unattended installs. The installer's expected version is now checked against `package.json` by a unit test, as is the Elgato plugin version. A unit test also requires a UTF-8 BOM in every PowerShell script that contains non-ASCII text, which Windows PowerShell 5.1 needs.
- Job time limits now apply to each step. A late hosted-runner assignment is no longer reported as a hung test.
- As before, hosted runners have no desktop PowerPoint or physical Stream Deck. Native Office output on a specific Windows computer still needs the packaged `Proveri Windows.cmd` check.

## StageDeck 0.5.9 Windows test build

For layouts with one Slides display and up to one Presenter View display, StageDeck uses PowerPoint's native fullscreen windows. Win32 resolves the monitor bounds from the center of the selected display. Layouts that duplicate a role still use captured outputs. The application checks that native windows remain on their assigned displays while live.

The Windows workflow tests window placement and monitor lookup with real Win32 windows. It also verifies that StageDeck can go live without opening a capture window, detects output that moved, and closes it safely. Office is simulated for this check. The reported failure on the second Windows computer still needs verification with that computer's desktop PowerPoint and display setup.

The included **Proveri Windows.cmd** runs the installed build with a sample deck in an isolated library. It checks physical output bounds, slide changes, and shutdown. If it fails, the report records the failing phase and display details.

## StageDeck 0.5.8

- The installed Mac build was tested with a single physical display and desktop PowerPoint. It opened and advanced a slideshow, switched between decks, and closed the active show. Assigning Presenter View to the single screen produced a live notes output.
- The desktop smoke test covers real PDF rendering and navigation, rejection of an invalid PDF before a LIVE status, thumbnail recovery after a watched PDF is repaired, and closing a live PDF whose source was removed.
- The Windows installer, UI, Win32 integration and standalone Stream Deck plugin protocol are covered by the [Windows workflow](https://github.com/srdjankotarlic/stagedeck/actions/runs/44729357645). Desktop PowerPoint and physical Stream Deck button presses require a separate Windows test.

## StageDeck 0.5.7 — languages and default theme

- [Windows build and installer verification](https://github.com/srdjankotarlic/stagedeck/actions/runs/43027735078): tested the packaged app after installation, including English/Serbian, dark mode defaults, PDF playback, native Win32 window capture and placement, and the Windows Stream Deck plugin protocol. The hosted runner has no Microsoft Office or physical Stream Deck.
- On this Mac, the installed 0.5.7 build opened real PowerPoint, presented slides and Presenter View on separate displays, advanced and switched documents, and closed the show. The same installer passed the UI/PDF and local Stream Deck protocol tests. The application was signed with the same designated requirement as the previous installed build.
- The native PowerPoint automation and display role rules are unchanged from the Windows build tested with PowerPoint and physical hardware in 0.5.6. The 0.5.7 tests do not repeat that physical Windows setup.

## Windows 0.5.6 — remaining empty PowerPoint editor

An additional installed-app performance comparison on 10 November measured three consecutive open/close cycles of the same PPT with both outputs ready. Version 0.5.6 opened in 4790/4610/4479 ms (median 4610), and closed in 1450/1494/1424 ms (median 1450). A trial that precompiled the unchanged Win32 C# helper opened in 4309/5693/5182 ms (median 5182) and closed in 1485/1444/1375 ms (median 1444). It did not demonstrate a useful end-to-end speed improvement, so it was rejected and is not in the release. Readiness, routing, capture and complete-close checks were retained. These are local samples, not universal performance guarantees.

The user's follow-up exposed a gap in the 0.5.4 check: stopping removed the slideshow and Presenter View, but left a visible empty window titled `Microsoft PowerPoint`. This was reproduced in the installed app by tracking the editor HWND through start and stop. `Presentation.Close()` does not quit the PowerPoint application.

Windows now quits PowerPoint after the selected document closes only if both Presentations and ProtectedViewWindows are empty. Other documents remain open. It releases Office COM references and retires the PowerShell worker after quitting. Stop waits for tracked output/editor windows to disappear; a failed close retains LIVE so the same key can retry. Mac runtime paths are unchanged.

The first 0.5.5 physical-key check exposed delayed shutdown after repeated status polling: Office could retain its editor while the automation worker was still alive. Version 0.5.6 retires that worker before checking the tracked window handles from a fresh worker without Office COM references. Three real transport cycles, including 32 status polls before closing, passed with all three tracked windows gone.

The 0.5.6 NSIS package was installed on this computer and its application archive and three native scripts matched source hashes. On 10 November, the installed GUI selected a card without starting Office, GO opened actual slideshow/Presenter/editor windows, and Zatvori removed every PowerPoint-owned window. A second existing presentation also opened and closed fully. Screenshots of StageDeck outputs showed the complete slide on Philips and native Presenter View with notes on HP. Separate real Office checks passed three cycles preserving another open document. These are actual Office checks, in addition to the lifecycle guards and unit tests. The delivery report records the final physical-key result separately.

Physical XL key 1 was pressed at 12:24:05.952 UTC and again at 12:24:13.293 UTC on 10 November. The plugin reported both commands successful; app state was idle with no outputs or error at 12:24:15.283 UTC. The user confirmed the red LIVE indicator and disappearance of all presentation windows, including the empty editor. This is a physical-device check of the installed 0.5.6 package, not a simulated key command.

## Windows 0.5.4 — actual Office 2010 diagnosis

On 9 November 2026, installed 0.5.2 failed on Windows 11 Pro 23H2 (22631.6199), desktop PowerPoint 2010 x64 14.0.7162.5000, HP E24u G5 and Philips 243V7 monitors, both 1920×1080 at 100%. The exact error was `PowerPoint [route-windows, 80131501]: PowerPoint nije otvorio prozor sa slajdovima.` COM inspection showed a running slideshow and real audience/Presenter windows, but the public Office 2010 Application/DocumentWindow/SlideShowWindow interfaces did not expose HWND. Casting a missing property to zero caused the false failure.

0.5.3 retains directly exposed handles when available; otherwise it identifies the selected document's editor and correlates the same process's slideshow window with the COM geometry in points converted to physical pixels. Ambiguous document/window matches fail safely. Failures include actual window descriptions even when an application handle is unavailable. The Windows plugin logs registration, reconnection, first delivery of 32 key images, physical keyDown events and command results without tokens or document contents.

The built NSIS package was installed on this computer. Actual StageDeck screenshots confirmed audience slide 1 and 2 on the Philips monitor, native PowerPoint Presenter View and changing notes on HP, and removal of both outputs after stop. Actual PDF pages 1 and 2 rendered and navigation/close worked. An actual animation revealed its shape without advancing from slide 2. A separate Office integration check completed three open/next/previous/close cycles including slides-only routing while keeping another document open. See the delivery report for the final media and physical-device checks. None of these results establish behavior on the business laptop, mixed DPI, three physical monitors or untested Office versions. macOS runtime behavior was not changed or retested here.

Final 0.5.4 installation was verified by executable version, native-script hashes and the installed plugin hash. The bundled installer helper ran on this PC, backed up the previous library/plugin and resolved locked plugin files before replacement. Elgato 7.6 registered the new native plugin and delivered all 32 images. The user pressed physical XL key 1: the actual app became live at 18:56:51.750 UTC after keyDown at 18:56:48.122; a second physical keyDown at 18:57:01.076 closed it by 18:57:01.515. The user confirmed the red LIVE key and correct Slides/Controls placement. Both real profile pages contained slots 0–31; all 122 pre-existing profile files remained byte-identical. Restarting StageDeck caused an actual plugin disconnect/reconnect and a fresh delivery of 32 images. Final PPT/Presenter windows were visually checked again, and the app's Zatvori command removed every projection window. A generated WMV test copy also showed a changing on-video counter on the same slide; this was a secondary check, not the acceptance criterion for physical start/stop.


## Windows 0.5.2 — startup and Elgato corrections

[Successful Windows build and installed-app verification](https://github.com/srdjankotarlic/stagedeck/actions/runs/42610089545), 9 November 2026. All 19 unit tests passed, including the native Windows Elgato executable, its packaged entry point, all 32 key mappings, signed/unsigned native window IDs and populated default profile page. Additional tests capture real changing Windows window pixels without Office, move real Win32 windows to independent positions, register the Office STA retry filter, and run the full UI/PDF checks on the installed application.

Changes: Presenter View readiness waits up to 15 seconds instead of 3; the editor's process/window is captured before starting the show; native window placement is verified; Office rejected/busy calls use a bounded STA message filter; capture source enumeration retries until the exact window appears. Errors preserve their startup phase and HRESULT. Settings → Kopiraj detalje copies local diagnostics without the bridge token.

The Windows plugin is a native .NET Framework executable using local WebSockets, with no external Node runtime. The distribution is produced and validated by the official Elgato CLI. Both landing pages have 32 controls, and the XL profile is offered automatically on installation. Mac 0.5.1 and its working installation remain unchanged.

**Remaining boundary:** the reported Office error text was unavailable. The hosted Windows runner has no desktop PowerPoint or physical Stream Deck. These checks verify the changed Windows mechanisms and protocol, but cannot establish that the specific business laptop's Office problem is resolved; it must be retried there with 0.5.2. This release does not claim perfect Windows Office compatibility.

## Historical Mac 0.5.1 measurements

## Measured Mac performance

Three sequential runs per scenario on the same Mac with three connected monitors and generated test documents. PowerPoint was already running. Times end at ready native outputs / rendered PDF pixels. These are local measurements, not guarantees for other computers or larger files.

| Scenario | 0.5.0 median | 0.5.1 median |
| --- | ---: | ---: |
| ppt | 5952 ms | 5953 ms |
| pdf-one | 316 ms | 302 ms |
| pdf-all | 688 ms | 595 ms |

`ppt`: native PowerPoint with Slides + Notes. `pdf-one`: one Slides monitor. `pdf-all`: three Slides monitors. The multi-monitor PDF improvement is about 14%; PowerPoint timing is effectively unchanged. Closing is already sub-second in these tests and remains unchanged in behavior. File size, embedded media and a cold PowerPoint launch can take longer.

Independent output renderers now load concurrently. PDF file reads are asynchronous, keeping the main process responsive, with no stale document cache. On Windows, the PowerShell transport is prepared while the desk opens, without starting PowerPoint or opening a presentation. The first GO can reuse this transport.

## Windows verification and boundary

[Successful Windows build and installed-application test, 8 November 2026](https://github.com/srdjankotarlic/stagedeck/actions/runs/42515816805): all 16 unit tests passed, PowerShell/Win32 checks passed, UI/PDF/Stream Deck checks passed both from source and from the installed NSIS package. The released Windows installer is the artifact from this run.

GitHub Actions runs the unit suite, actual Windows PowerShell parser, Win32 C# compilation/DPI initialization, worker warmup/restart, Electron PDF/UI/Stream Deck protocol checks, and installer build on a Windows runner. The status of the workflow is the source of truth for those automated checks. GitHub hosted runners do not supply desktop PowerPoint. Native Office Presenter View, slideshow capture, embedded media and physical monitor routing still require the packaged `Proveri Windows.cmd` and hands-on checks on a Windows 10/11 x64 computer with Microsoft 365 / PowerPoint 2021+.

Mac tests cannot establish Windows Office compatibility. The release does not claim universal or perfect compatibility.

## Stable Mac permissions

The installed Mac application and release use the same persistent signing identity as 0.5.0. A prior update-replacement check confirmed that a changed application hash with the same designated requirement preserved approved permissions. The private signing identity is kept outside this repository and all installers. Do not replace it during normal updates.
