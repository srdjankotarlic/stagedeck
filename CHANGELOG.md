# Changelog

Full notes, downloads and test runs for each version are on the [releases page](https://github.com/srdjankotarlic/stagedeck/releases).

## 0.7.0 (2026-12-19)
Pro mode is now part of StageDeck. It is off until you switch it on; events, names, key labels and display roles stay as they were.
- New, Pro mode:
  - Up to 10 destinations: connected monitors, tablets, phones and laptops on the same network (QR code, nothing to install) and a rehearsal window. Each shows Slides, Stage View, Presenter View, a logo or black, and can be changed while live.
  - Stage View: 1 to 12 speakers with their own card, photo and presentation. A speaker picks themselves by touch or mouse, chooses notes or slide, and changes slides. Starting needs your approval, works on its own, or is only yours.
  - The operator can black out the audience, lock the speaker's buttons and send a message to the stage.
  - 50 or 60 Hz picture rate. On a Mac the output monitors are set to the same rate.
- Mac:
  - Video and animations keep playing while another app is in front, in Pro mode and, when no Presenter View display is assigned, in the ordinary mode.
  - A clicker changes slides whatever app is in front (Settings → Clicker always works).
  - Colors on the outputs match PowerPoint. Earlier versions showed them slightly changed.
  - Quick presses are all carried out, and a press past the last slide stays on it.
  - If the picture from PowerPoint breaks off, the outputs keep the last slide while it starts again. Screens no longer go to sleep during a show.
- Previews no longer load whole files, so a late file does not disturb a running show.
- Windows: ordinary mode is unchanged. Pro mode is tested with PDF, network devices and simulated PowerPoint windows, not yet with real PowerPoint: rehearse it on your show computer. See docs/VERIFICATION.md.

## 0.6.7 (2026-12-16)
- Windows and Mac: shows can now be deleted. Click the trash icon next to the event name and confirm. Only StageDeck's layout is removed; the presentation files on disk stay where they are. A locked layout must be unlocked first, and a show can't be deleted while a presentation is live. Deleting the last event leaves one empty event, so StageDeck always has a layout to work with. Requested by a customer.

## 0.6.6 (2026-12-14)
- Mac: StageDeck finds the presentation PowerPoint opened even when PowerPoint reports it by another path: a linked folder, /tmp instead of /private/tmp, or another Unicode form of letters like č and ć. Before, GO could fail with "PowerPoint did not open the selected file" although the file was open.
- Windows and Mac: every error StageDeck shows has an English text. A new test checks that each message the app raises is translated, so the English app no longer shows Serbian errors. The language is chosen in Settings → Language (English or Srpski).
- Mac, verified on a MacBook Pro (Apple silicon, macOS 27.2) with PowerPoint 16.106: start, next and previous slide, switching to a deck with a Serbian name, stop, PDF playback and Presenter View on a single screen.
- Windows: the 0.6.5 fix for English Microsoft 365 PowerPoint is included.

## 0.6.5 (2026-12-14)
- Windows: GO no longer fails with "PowerPoint could not open the slide show window" (`route-windows`) on English Microsoft 365 PowerPoint. That PowerPoint titles the show "PowerPoint Slide Show - Deck.pptx", and StageDeck did not recognize that title, so the show stayed on the main screen. StageDeck now also recognizes this title, takes the one slide show window that just opened when the title is worded differently, and waits up to 12 s instead of 5 s for a slow first start.
- Windows: six PowerPoint error messages were shown in Serbian in the English app. They are now translated.
- Mac: no changes. The Mac download is the same build as 0.6.2.

## 0.6.4 (2026-12-11)
- Windows, verified with real PowerPoint:
  - One press too many on the last slide no longer ends the show. StageDeck's Next now stays on the last slide. A clicker or keyboard press past the end is taken back to the last slide within about 0.1 s. Before, PowerPoint's black "end of slide show" screen stayed until the next press, and that press ended the show.
  - After Esc in the slide show, or after PowerPoint is closed by hand, PowerPoint's editor no longer shows. It showed for up to about 0.9 s on the Notes screen and, when there is no Notes screen, for up to about 0.5 s on the Slides screen. The editor is now transparent while StageDeck's show runs, and StageDeck notices such an end within 0.1 s instead of 1.5 s.
  - With Slides on more than one screen, closing PowerPoint by hand no longer turns the screens black for about 0.2 s or reports an error. The screens keep the last slide until StageDeck covers them. On these screens a black slide in a deck now shows after 0.25 s.
  - Turning a PDF page no longer shows a black frame while the next page is drawn.
  - If StageDeck quits or ends unexpectedly during a show, PowerPoint's editor is shown again, within about 0.5 s after an unexpected end. If StageDeck and every process it started are ended together, the editor is shown at StageDeck's next start.
  - When your own presentation keeps PowerPoint open after a StageDeck show, PowerPoint now quits when you close it. Before, StageDeck kept its hold on PowerPoint, so PowerPoint stayed running in the background without a window.
- Mac: no changes. The Mac download is the same build as 0.6.2.
- `scripts/check-windows-real-powerpoint.cjs`: `--sequence live` also presses past the last slide and ends shows after a deck switch. Black that PowerPoint paints itself is listed apart. `--streamdeck` presses keys through the real Elgato plugin.
- `scripts/check-windows-crash.cjs`: a new real-PowerPoint check of every way a show can end without StageDeck's own stop.

## 0.6.3 (2026-12-11)
- Windows, verified with real PowerPoint:
  - The slide show and Presenter View now open in front and the slide show is the active window, so a presentation clicker works at once. Before, they could open behind StageDeck's window or behind whatever app was active when a Stream Deck key was pressed.
  - A PDF also opens in front and gets the clicker's keys.
  - No more short black or gray flashes (25–200 ms) when StageDeck's cover picture appears or goes away.
  - No black frame when one presentation replaces another with Slides on more than one screen.
- Mac: no changes. The Mac download is the same build as 0.6.2.
- New test, `scripts/check-windows-real-powerpoint.cjs`. It measures every transition with the installed PowerPoint on all two-screen layouts.

## 0.6.2 (2026-12-10)
- When a PowerPoint show ends, PowerPoint's own window no longer blinks on the Notes screen. PowerPoint keeps closing its windows for a moment after it reports the show closed. StageDeck now keeps the desktop picture up until they are gone:
  - Mac: StageDeck follows PowerPoint's windows until they have faded out.
  - Windows: StageDeck waits out the system's close animation.
- Windows: switching from a PDF to PowerPoint no longer shows PowerPoint's editor or a black slideshow start in front of the PDF.
- Windows: stopping a show no longer waits for PowerShell to start again after Office closes.
- Windows: a PDF no longer shows one black frame when it opens.
- Windows CI plays every transition with simulated PowerPoint windows while the screen is sampled about 45 times a second. Black frames, Office windows or covers left on screen fail the build.

## 0.6.1 (2026-12-10)
- No black screens between presentations. While StageDeck switches, the last frame of the current presentation stays up until the next one is ready. While PowerPoint opens or closes, the audience sees the desktop instead of black.
- Faster on Mac, measured with real PowerPoint on one display:
  - The first PowerPoint start shows slides in about 1.6 s instead of 4.7 s.
  - Switching between two PowerPoint files takes about 1.8 s instead of 2.7 s.
  - Stopping returns to the desktop in about 0.15 s instead of 0.5 s.
- Mac: StageDeck no longer disappears from the Dock after the first show. Starting a show no longer slides the screen to another full-screen app.
- Mac: PDFs open and close instantly, without the full-screen animation.
- A Next or Previous press made just after the slides appear, while StageDeck is still confirming the start, is applied instead of dropped.
- Windows: switching from one PowerPoint file to another keeps PowerPoint running instead of closing and restarting Office.

## 0.6.0 (2026-12-09)
- Every build is now tested on Windows and macOS in GitHub Actions. On Windows, CI installs the full download with `Install-StageDeck.cmd`, the same way a customer does.
- `Install-StageDeck.cmd -NoPause` installs without prompts.
- Version consistency and PowerShell encoding are checked automatically.
- New README, quickstart, FAQ, demo video and practical guides.

## 0.5.9 (2026-11-20)
- Windows uses PowerPoint's native fullscreen windows for one Slides display plus up to one Presenter View display, and checks each output stays on its screen.
- Better Windows diagnostics in `Proveri Windows.cmd`.

## 0.5.8 (2026-11-20)
- Mac: fullscreen slides start with one display connected, and Presenter View works on a single screen.
- PDF: StageDeck waits for the first page to render before showing LIVE, reports invalid PDFs, refreshes repaired previews and closes PDFs whose file was removed.

## 0.5.7 (2026-11-11)
- English and Serbian interface. English and dark mode are the defaults for new installations.

## 0.5.6 (2026-11-10)
- Windows: one key press starts a presentation and the next press fully closes it, including the empty PowerPoint editor. Tested on real Office and a physical Stream Deck XL.

## 0.5.2 (2026-11-09)
- Windows: more reliable Presenter View startup, Office busy-call retries and a native Elgato plugin without Node.js.

## 0.5.1 (2026-11-08)
- First public Windows and Mac release.
