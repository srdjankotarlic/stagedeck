# StageDeck — PDF & PowerPoint viewer for live events

[![Try for 30 days](docs/media/download-free.svg)](https://github.com/srdjankotarlic/stagedeck/releases/tag/v0.7.1)

[Windows x64 · EXE](https://github.com/srdjankotarlic/stagedeck/releases/download/v0.7.1/StageDeck-Trial-Windows-x64.exe) · [Mac · Universal DMG](https://github.com/srdjankotarlic/stagedeck/releases/download/v0.7.1/StageDeck-Trial-Mac-universal.dmg) · [SHA-256](https://github.com/srdjankotarlic/stagedeck/releases/download/v0.7.1/StageDeck-Trial-SHA256SUMS.txt)

[Software license](https://srdjankotarlic.github.io/stagedeck/license.html#license) · [Install](https://srdjankotarlic.github.io/stagedeck/license.html#install) · [Uninstall](https://srdjankotarlic.github.io/stagedeck/license.html#uninstall) · [Windows privacy notice](https://srdjankotarlic.github.io/stagedeck/privacy.html)

**Run every PowerPoint deck and PDF of your show from one desk. Press GO to send clean fullscreen slides to the audience. The speaker keeps PowerPoint's own Presenter View, with notes and the next slide, on a separate screen.** Optional Stream Deck XL control. Windows and macOS. Open source (MIT).

By **[Srdjan Kotarlic](https://github.com/srdjankotarlic)**, live event director and software developer.

**[Download StageDeck Trial](https://github.com/srdjankotarlic/stagedeck/releases/tag/v0.7.1)** for **one PowerPoint or PDF for 30 days**. A 50-slide deck counts as one. Check the speaker’s display and replace the file to try another. The trial starts at first launch.

**StageDeck Pro** handles up to **32 presentations per event**. One payment includes Windows and Mac.

1. **[GitHub Sponsors · $20 once](https://github.com/sponsors/srdjankotarlic/sponsorships?tier_id=700554)** — use your personal GitHub account. Your download invitation may take some time to arrive.
2. **[itch.io · Instant download · $19.95](https://srdjankotarlic.itch.io/stagedeck/purchase?utm_source=github&utm_medium=referral&utm_campaign=stagedeck&utm_content=readme_pro)** — get your files as soon as payment is confirmed. No GitHub account or invitation needed.
3. [Gumroad](https://kotagimna.gumroad.com/l/stagedeck) — another option if neither checkout works for you.

**Church or event team that already builds slides in PowerPoint?** See what you can run with your existing slides. [StageDeck vs ProPresenter](https://srdjankotarlic.github.io/stagedeck/guides/propresenter-alternative-powerpoint.html) · [Church presentation setup](https://srdjankotarlic.github.io/stagedeck/guides/church-presentation-software-powerpoint.html)

[![CI: Windows and macOS](https://github.com/srdjankotarlic/stagedeck/actions/workflows/verify.yml/badge.svg)](https://github.com/srdjankotarlic/stagedeck/actions/workflows/verify.yml) [![Latest release](https://img.shields.io/github/v/release/srdjankotarlic/stagedeck?label=release&color=2ea44f)](https://github.com/srdjankotarlic/stagedeck/releases/latest) [![Downloads](https://img.shields.io/github/downloads/srdjankotarlic/stagedeck/total?color=4a7bd8)](https://github.com/srdjankotarlic/stagedeck/releases) ![Windows 10/11 x64](https://img.shields.io/badge/Windows-10%2F11%20x64-0078d4) ![macOS 13+ Intel & Apple Silicon](https://img.shields.io/badge/macOS-13%2B%20Intel%20%26%20Apple%20Silicon-555) [![MIT license](https://img.shields.io/badge/license-MIT-2ea043)](LICENSE)

[Watch the demo](docs/media/stagedeck-demo.mp4) · [5-minute quickstart](QUICKSTART.md) · [FAQ](FAQ.md) · [Website](https://srdjankotarlic.github.io/stagedeck/)

**Does Zoom change slides with the projector?** [Download two free PDF test cards](https://srdjankotarlic.github.io/stagedeck/handover/) and check the speaker change on both feeds before doors open. No StageDeck installation required.

**Before the room fills up**, check which screen shows your notes with the [PowerPoint display guide](https://srdjankotarlic.github.io/stagedeck/guides/presenter-view-on-wrong-screen.html). For several speakers, print a [free run of show](https://srdjankotarlic.github.io/stagedeck/run-of-show/) with filenames and handoff cues.

[![StageDeck: the operator desk with six cues, a fullscreen audience slide and PowerPoint Presenter View on the speaker's screen](docs/media/stagedeck-hero.png)](docs/media/stagedeck-demo.mp4)

## New in 0.7.0: Pro mode

Both editions include the controls for screens and speakers. Look for **Outputs** in Trial or **Pro** in the full app. The paid edition raises the number of presentations per event from 1 to 32 and removes the 30-day limit.

- **The speaker picks themselves.** Stage View shows up to 12 speakers. A speaker taps their name on a touch screen or tablet and asks to start. You approve.
- **Up to 10 destinations.** Connected monitors, and tablets, phones or laptops on the same network by QR code. Each one shows Slides, Stage View, Presenter View, a logo or black, and you can change it live.
- **You keep the main control.** Black out the audience, lock the speaker's buttons, send "5 minutes left" to the stage.
- **50 or 60 Hz** to match the rest of the video system.
- **Mac: video without pauses.** Video and animations keep playing while you work in another app, and the clicker keeps working.

| The speaker's tablet | You approve the start |
| --- | --- |
| ![Stage View on a tablet with six speaker cards](docs/media/pro-stage-view-tablet.webp) | ![StageDeck with a speaker's request to start and the approve button](docs/media/pro-approve-request.webp) |
| **All destinations, live** | **The speaker's view with your message** |
| ![Destinations with two tablets and a lobby screen, each with its own content](docs/media/pro-live-control.webp) | ![The speaker's tablet with current slide, next slide and a 5 minutes left message](docs/media/pro-message-to-speaker.webp) |

**[Full user guide with pictures](https://srdjankotarlic.github.io/stagedeck/guides/stagedeck-user-guide.html)** · [Uputstvo na srpskom](INSTALL-SR.md)

## See it in 18 seconds

![StageDeck demo: drop in decks and PDFs, label Stream Deck keys, assign displays, press GO and advance slides](docs/media/stagedeck-demo.gif)

Recorded from the real app with generated sample files. [Open the MP4 version](docs/media/stagedeck-demo.mp4).

## Why StageDeck

Most shows still run from a laptop and a list of files. The operator double-clicks the next deck, PowerPoint opens on the wrong screen, the audience sees the desktop for a moment, and the speaker's notes appear on the projector. StageDeck replaces that with a cue desk:

- **Nothing goes live by accident.** A click only selects a cue. The audience sees it only after you press **GO**. A repeated GO is harmless, and stale commands are rejected.
- **Every screen has a job.** Assign **Slides**, **Presenter View** or **Controls only** to up to three displays, or use Pro mode for up to ten destinations. StageDeck keeps each output on its screen. If a display disconnects, the output stops instead of moving to another screen.
- **The whole show in one grid.** You get 32 slots for PowerPoint and PDF, with previews and your own names. Create and delete separate events per show, link a folder to pick up late files, and lock the layout before doors open.
- **Real PowerPoint, not a screenshot.** Animations, embedded video, transitions and the native Presenter View work, because desktop PowerPoint plays the deck.
- **PDFs without Office.** Agendas, sponsor slides and exported decks play fullscreen on one or more audience displays.
- **One key per presentation.** With the included Stream Deck XL profile, one press starts a deck and turns the key red. The next press closes it.

## Two screens, one desk

| What | Where it goes | What it shows |
| --- | --- | --- |
| **StageDeck desk** | Operator laptop (**Controls only**) | 32-slot cue grid, GO, previous/next slide, Close, LIVE status |
| **Slides** | Projector, LED wall, stream or recorder input | Clean fullscreen slides or PDF pages, with no desktop or PowerPoint interface |
| **Presenter View** | Confidence monitor / speaker screen | PowerPoint's own view: current slide, next slide, notes, timer |

| PDF viewer · audience output | PowerPoint · audience output |
| --- | --- |
| ![An event agenda PDF shown fullscreen on the audience display](docs/media/fullscreen-pdf-slides.webp) | ![A PowerPoint keynote shown fullscreen on the audience display](docs/media/fullscreen-powerpoint-slides.webp) |
| **PowerPoint · what the speaker sees** | **Display routing · what the operator sets** |
| ![Native PowerPoint Presenter View with current and next slides plus private speaker notes](docs/media/native-powerpoint-presenter-view.webp) | ![StageDeck display settings assigning Presenter View and Slides to separate monitors](docs/media/powerpoint-presenter-view-display-routing.webp) |

## Download and install

### Trial · one file for 30 days

Choose your platform in the [Trial release](https://github.com/srdjankotarlic/stagedeck/releases/tag/v0.7.1). The trial expires 30 days after first launch. Run the Windows x64 .exe or open the universal Mac .dmg and drag **StageDeck Trial** to Applications. In Settings, choose the Free plugin and profile if you use a Stream Deck XL.

### Pro · up to 32 presentations per event

1. **[GitHub Sponsors](https://github.com/sponsors/srdjankotarlic/sponsorships?tier_id=700554)** — wait for the invitation and accept it with the personal account you used to pay. Then [open your downloads](https://github.com/protimer-downloads/stagedeck-installers/releases/latest).
2. **[itch.io · Instant download](https://srdjankotarlic.itch.io/stagedeck/purchase?utm_source=github&utm_medium=referral&utm_campaign=stagedeck&utm_content=install)** — download on the confirmation page immediately after payment or use the link in your receipt.
3. [Gumroad](https://kotagimna.gumroad.com/l/stagedeck) — if you use this alternative, keep the download link in your receipt.

Download the full **StageDeck** ZIP for your computer. The Pro app runs without a license key or sign-in. Trial and Pro have separate libraries. Close Trial, open StageDeck and add the original presentation files again.

**Already bought StageDeck? You have Pro.** Use the original download link in your itch.io or Gumroad receipt. If you bought through GitHub Sponsors, accept the private download invitation with the account you used to buy it.

| Platform | Download | Includes |
| --- | --- | --- |
| **Windows 10/11 x64** | **StageDeck-Windows.zip** | Installer, native Elgato plugin, Stream Deck XL profile, `Install-StageDeck.cmd`, guides, SHA-256 checksums |
| **macOS 13+, Intel & Apple Silicon** | **StageDeck-Mac.zip** | Universal DMG, Elgato plugin, Stream Deck XL profile, guides, SHA-256 checksums |

### Install on Windows

1. Download and extract **StageDeck-Windows.zip**: right-click, then **Extract All**.
2. Double-click **`Install-StageDeck.cmd`** and approve the administrator prompt.
3. Start **StageDeck** from the desktop shortcut or the Start menu.

The installer puts StageDeck in `Program Files\StageDeck` and installs or updates the Stream Deck plugin. It keeps your Stream Deck profiles, backs up your StageDeck library and checks every installed version. If SmartScreen warns about an unknown publisher, choose **More info → Run anyway** (see the [FAQ](FAQ.md#windows-says-windows-protected-your-pc-is-it-safe)). For an unattended install, run `Install-StageDeck.cmd -NoPause` from an elevated prompt or `StageDeck-Setup.exe /S`.

### Install on Mac

1. Download **StageDeck-Mac.zip** and open it.
2. Open **`StageDeck.dmg`** and drag **StageDeck** into **Applications**.
3. Start StageDeck. If macOS blocks it, go to **System Settings → Privacy & Security** and click **Open Anyway**.
4. For PowerPoint playback, allow **Accessibility**, **Automation** and **Screen & System Audio Recording** when macOS asks. PDFs need no permissions.

Updates install over the previous version and keep your events, labels, display roles and macOS permissions.

## Your first show

1. **Load your files.** Drop decks and PDFs onto the grid in show order, or choose **Link folder**. Click a name to rename the cue. Right-click to replace, reveal or remove it.
2. **Assign your screens.** Open **Displays**, then click **Identify displays**. Set the projector to **Slides**, the speaker monitor to **Presenter View** and your laptop to **Controls only**.
3. **Select a cue, then press GO.** Use **Previous** / **Next**, a presentation clicker or the Stream Deck. Press **Close** or **Escape** to end the presentation.

| Selected cue ready for GO | Live cue with navigation and Close |
| --- | --- |
| ![The opening keynote selected with a separate GO button](docs/media/cue-presentation-with-go.webp) | ![Red LIVE indicator beside previous, next, and close controls](docs/media/live-status-and-slide-controls.webp) |

When every screen is busy, **Ctrl+Shift+Space** (Windows) or **Cmd+Shift+Space** (Mac) brings the desk forward. More in the [5-minute quickstart](QUICKSTART.md).

## Elgato Stream Deck XL

Both downloads include the plugin and a ready 32-key **StageDeck XL** profile. On Windows, the plugin is a native executable and needs no Node.js.

1. Install the Elgato Stream Deck app, version 6.6 or later. In StageDeck, open **Settings → Install plugin** and approve the install in Elgato.
2. Select the **StageDeck XL** profile. If it doesn't appear, click **Import profile** in StageDeck.
3. Click the keyboard icon on a cue to set a key label such as `KEYNOTE` or `N23`, up to 64 px. Choose **Text only** or **Image + text**.
4. Press a key to go live. It turns red. Press it again to close that presentation.

| Plugin installation and profile import | Live preview of a custom key label |
| --- | --- |
| ![StageDeck Settings with the Elgato plugin installation and profile import controls](docs/media/elgato-stream-deck-plugin-setup.webp) | ![Stream Deck key editor with a large KEYNOTE label and a preview of the actual key image](docs/media/stream-deck-xl-key-label.webp) |

You don't need a Stream Deck: the whole show runs from the StageDeck window.

## Controls

| Method | Best for |
| --- | --- |
| Mouse: select + **GO** | Safe operator playback |
| **Previous** / **Next** / **Close** in the desk | Running the deck from the operator position |
| Presentation clicker or keyboard on the output | The speaker advancing their own slides |
| Stream Deck XL key | One press to start, one press to close |
| **Escape** | Close the live presentation immediately (not in Pro mode) |
| **Ctrl/Cmd+Shift+Space** | Bring the desk forward while all screens are in use |

## Requirements

| | Windows | Mac |
| --- | --- | --- |
| **System** | Windows 10 or 11, x64 | macOS 13 or later, Intel or Apple Silicon |
| **PDF** | Plays in StageDeck, no Office needed | Plays in StageDeck, no Office needed |
| **PowerPoint** (`.ppt`, `.pptx`, `.pptm`, `.pps`, `.ppsx`) | Desktop Microsoft PowerPoint (hardware-tested with PowerPoint 2010 x64) | Desktop Microsoft PowerPoint for Mac |
| **Stream Deck** | Optional, Elgato app 6.6+ | Optional, Elgato app 6.6+ |
| **Displays** | 1–3, or up to 10 destinations in Pro mode | 1–3, or up to 10 destinations in Pro mode |

Rehearse every event deck on the show computer before the event. The Windows app includes **`Proveri Windows.cmd`** (in `resources\validation` in StageDeck's install folder), which tests the installed app with real PowerPoint on your displays and saves a report. See [what is tested and how](docs/VERIFICATION.md).

## Language and appearance

StageDeck opens in English and uses dark mode on a new installation. Switch to Serbian in **Settings → Language** or choose **Light** in the sidebar.

| Optional light mode | Serbian interface |
| --- | --- |
| ![The presentation grid in light mode](docs/media/stage-deck-light-theme.webp) | ![StageDeck with Serbian navigation, menus, and controls](docs/media/stage-deck-serbian-interface.webp) |

## Documentation and help

| Need | Guide |
| --- | --- |
| Fastest setup | [QUICKSTART.md](QUICKSTART.md) |
| Common questions | [FAQ.md](FAQ.md) |
| Full guide: install, connect, Pro mode, video | [With pictures](https://srdjankotarlic.github.io/stagedeck/guides/stagedeck-user-guide.html) · [INSTALL.md](INSTALL.md) · [Uputstvo na srpskom](INSTALL-SR.md) |
| Report a problem | [SUPPORT.md](SUPPORT.md) |
| What is tested | [docs/VERIFICATION.md](docs/VERIFICATION.md) |
| Release history | [CHANGELOG.md](CHANGELOG.md) |
| Build from source | [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) |

### Practical guides

- [Show PowerPoint Presenter View on a second monitor and slides on the projector](https://srdjankotarlic.github.io/stagedeck/guides/powerpoint-presenter-view-second-monitor.html)
- [Play a PDF fullscreen on a projector without Office](https://srdjankotarlic.github.io/stagedeck/guides/pdf-fullscreen-projector.html)
- [Start and stop PowerPoint presentations from a Stream Deck XL](https://srdjankotarlic.github.io/stagedeck/guides/stream-deck-xl-powerpoint.html)

Questions and ideas go to [GitHub Discussions](https://github.com/srdjankotarlic/stagedeck/discussions). Report reproducible bugs in [GitHub Issues](https://github.com/srdjankotarlic/stagedeck/issues).

## Roadmap

- Signed and notarized macOS build
- Code-signed Windows installer
- Profiles for Stream Deck MK.2, Plus and Neo
- Bitfocus Companion and OSC control
- More real-show validation on mixed-DPI Windows setups

## Build the Trial edition

After installing dependencies, run `npm run build:free:mac` on macOS or `npm run build:free:win` for Windows. Standard builds retain the full feature set.

## Support the project

StageDeck is open source under the [MIT license](LICENSE). Purchasing the Pro installers supports testing and fixes. If you use StageDeck at an event, a report about your setup helps me test the next release.

### More tools for live production from the same author

- **[ProTimer](https://srdjankotarlic.github.io/protimer/)**: stage timer and speaker countdown with a confidence monitor, OBS overlay, Stream Deck and a phone remote.
- **[PPTBridge SK](https://srdjankotarlic.github.io/pptbridge-sk-obs/)**: PDFs and live PowerPoint inside OBS, with clean Slide and Presenter sources.
- **[Kyron Studio](https://github.com/srdjankotarlic/kyron-studio)**: news tickers and transparent lower thirds for OBS and vMix.
- **[Stream Deck Mega Pack](https://github.com/srdjankotarlic/stream-deck-mega-pack)**: Stream Deck plugins and icon packs for OBS, vMix, Resolume, DaVinci Resolve and ATEM.

## Credits

Built by [Srdjan Kotarlic](https://github.com/srdjankotarlic) for real live-production work on stage and in broadcast. StageDeck is an independent project and is not affiliated with Microsoft or Elgato.
