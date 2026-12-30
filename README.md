<img src="docs/media/stagedeck-icon-512.png" width="160" height="160" alt="StageDeck logo">

# StageDeck: PDF and PowerPoint viewer for live events

![StageDeck on a Mac with 32 presentations in show order. Maya Chen’s keynote is live and outlined in red. A tablet in front shows the speaker the current slide, the next slide and the message “5 minutes left”.](docs/media/stagedeck-app-light-3200.webp)

**Line up the next talk while this one is still on screen.** StageDeck plays every speaker's PowerPoint and PDF from one desk, at conferences, church services and company events. Windows and macOS, open source (MIT).

**[Try it free for 30 days](https://github.com/srdjankotarlic/stagedeck/releases/tag/v0.7.1)** with one file at a time: [Windows x64](https://github.com/srdjankotarlic/stagedeck/releases/download/v0.7.1/StageDeck-Trial-Windows-x64.exe) · [Mac](https://github.com/srdjankotarlic/stagedeck/releases/download/v0.7.1/StageDeck-Trial-Mac-universal.dmg) · [SHA-256](https://github.com/srdjankotarlic/stagedeck/releases/download/v0.7.1/StageDeck-Trial-SHA256SUMS.txt)

**StageDeck Pro** holds up to 32 presentations per event. One payment covers Windows and Mac: **[itch.io, $10](https://srdjankotarlic.itch.io/stagedeck/purchase?utm_source=github&utm_medium=referral&utm_campaign=stagedeck&utm_content=readme)** (recommended, instant download) · [Gumroad, $10](https://kotagimna.gumroad.com/l/stagedeck) · [GitHub Sponsors, $20](https://github.com/sponsors/srdjankotarlic/sponsorships?tier_id=700554). Already bought it? [You have Pro](#pro--up-to-32-presentations-per-event).

**[Watch the tutorial on YouTube, 4:03](https://www.youtube.com/watch?v=ondjdviIS8M)** · [Website](https://srdjankotarlic.github.io/stagedeck/) · [Full user guide with pictures](https://srdjankotarlic.github.io/stagedeck/guides/stagedeck-user-guide.html) · [5-minute quickstart](QUICKSTART.md) · [FAQ](FAQ.md) · [Uputstvo na srpskom](INSTALL-SR.md)

I'm [Srdjan Kotarlic](https://github.com/srdjankotarlic), a live event director. I built StageDeck so I can line up the next talk without putting a file picker on the projector.

## Nothing changes on the projector until you press GO

![StageDeck on the left, the projector on the right. The operator selects David's file while Maya's slide stays up, then presses GO.](docs/media/stagedeck-demo.gif)

Recorded from the real app with a made-up conference. [Open it as a video](docs/media/stagedeck-demo.mp4).

- **A click only selects.** The room sees the next file after you press **GO**. A repeated GO is harmless.
- **The live one is red** on your desk, with previous, next and Close beside it.
- **The whole show sits in one grid.** 32 slots for PowerPoint and PDF, with previews and your own names. Drag to reorder, right-click to replace a revised file, or link a folder to pick up late ones. Lock the layout before doors open.
- **PowerPoint plays your PowerPoint files.** Animations, video, transitions and Presenter View work because the desktop app runs them. PDFs play without Office.

## The speaker taps their name. You decide when it starts.

![Six names on the tablet by the stage](docs/media/pro-stage-view-tablet.webp)

Switch on **Outputs** in Trial or **Pro** in the full app for Stage View and more screens.

- **Stage View** shows up to 12 speakers on a touch screen or tablet. A speaker taps their name and asks to start. The request appears on your desk with **Decline** and **Start presentation**.
- **Up to 10 destinations.** Connected monitors, and tablets, phones or laptops on the same network by QR code. Each one shows Slides, Stage View, Presenter View, a logo or black, and you can change it live.
- **You keep the main control.** Black out the audience, lock the speaker's buttons, send "5 minutes left" to the stage.
- **50 or 60 Hz** to match the rest of the video system.
- **On a Mac**, video and animations keep playing while you work in another app, and so does the clicker.

| You approve the start | The speaker's screen with your message |
| --- | --- |
| ![StageDeck shows “Maya Chen wants to start” above the grid, with Decline and Start presentation buttons](docs/media/full-request.webp) | ![The speaker's tablet with the current slide, the next slide and a 5 minutes left message](docs/media/pro-message-to-speaker.webp) |

## Every screen has a job

| What | Where it goes | What it shows |
| --- | --- | --- |
| **StageDeck desk** | Operator laptop (**Controls only**) | 32-slot cue grid, GO, previous/next slide, Close, LIVE status |
| **Slides** | Projector, LED wall, stream or recorder input | Fullscreen slides or PDF pages, without the desktop or the PowerPoint interface |
| **Presenter View** | Confidence monitor / speaker screen | PowerPoint's own view: current slide, next slide, notes, timer |

![StageDeck display settings with Presenter View on the laptop and Slides on the second monitor](docs/media/powerpoint-presenter-view-display-routing.webp)

## Download and install

### Trial · one file for 30 days

Choose your platform in the [Trial release](https://github.com/srdjankotarlic/stagedeck/releases/tag/v0.7.1). The trial expires 30 days after first launch. Run the Windows x64 .exe or open the universal Mac .dmg and drag **StageDeck Trial** to Applications. In Settings, choose the Free plugin and profile if you use a Stream Deck XL.

### Pro · up to 32 presentations per event

1. **[itch.io · Instant download](https://srdjankotarlic.itch.io/stagedeck/purchase?utm_source=github&utm_medium=referral&utm_campaign=stagedeck&utm_content=install)** — download on the confirmation page immediately after payment or use the link in your receipt.
2. **[GitHub Sponsors](https://github.com/sponsors/srdjankotarlic/sponsorships?tier_id=700554)** — wait for the invitation and accept it with the personal account you used to pay. Then [open your downloads](https://github.com/protimer-downloads/stagedeck-installers/releases/latest).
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
| ![Maya Chen is live with a red outline while David Cole waits in the cue bar beside the GO button](docs/media/full-go.webp) | ![Red LIVE indicator beside previous, next, and close controls](docs/media/live-status-and-slide-controls.webp) |

When every screen is busy, **Ctrl+Shift+Space** (Windows) or **Cmd+Shift+Space** (Mac) brings the desk forward. More in the [5-minute quickstart](QUICKSTART.md).

## Elgato Stream Deck XL

Both downloads include the plugin and a ready 32-key **StageDeck XL** profile. On Windows, the plugin is a native executable and needs no Node.js.

1. Install the Elgato Stream Deck app, version 6.6 or later. In StageDeck, open **Settings → Install plugin** and approve the install in Elgato.
2. Select the **StageDeck XL** profile. If it doesn't appear, click **Import profile** in StageDeck.
3. Click the keyboard icon on a cue to set a key label such as `MAYA` or `N23`, up to 64 px. Choose **Text only** or **Image + text**.
4. Press a key to go live. It turns red. Press it again to close that presentation.

| Plugin installation and profile import | Live preview of a custom key label |
| --- | --- |
| ![StageDeck Settings with the Elgato plugin installation and profile import controls](docs/media/elgato-stream-deck-plugin-setup.webp) | ![Stream Deck key editor with the label MAYA and a preview of the actual key image](docs/media/stream-deck-xl-key-label.webp) |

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

- [Does Zoom change slides with the projector? Two free test cards](https://srdjankotarlic.github.io/stagedeck/handover/)
- [Presenter View shows on the projector: how to fix it](https://srdjankotarlic.github.io/stagedeck/guides/presenter-view-on-wrong-screen.html)
- [Free run of show template](https://srdjankotarlic.github.io/stagedeck/run-of-show/)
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

Built by [Srdjan Kotarlic](https://github.com/srdjankotarlic) for real live-production work on stage and in broadcast. StageDeck is an independent project and is not affiliated with Microsoft or Elgato. Photographs in the sample slides: see [picture credits](docs/CREDITS.md).
