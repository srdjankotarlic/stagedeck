# Verification

Stability takes priority over startup speed. Existing PowerPoint readiness, output placement, capture and complete-close checks remain in place.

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
