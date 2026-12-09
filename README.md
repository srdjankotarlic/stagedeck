# StageDeck — Free PDF & PowerPoint viewer for live events

**Open PDFs and PowerPoint presentations from one screen and show them fullscreen on another.** StageDeck is free and open source for Windows and macOS. It gives AV technicians, event operators, and presenters a 32-slot grid to organize a show's files before the audience arrives.

[**Download for Windows**](https://github.com/srdjankotarlic/stagedeck/releases/latest/download/StageDeck-Windows.zip) · [**Download for Mac**](https://github.com/srdjankotarlic/stagedeck/releases/latest/download/StageDeck-Mac.zip) · [All releases](https://github.com/srdjankotarlic/stagedeck/releases)

PDFs play directly in StageDeck. PowerPoint files use the desktop Microsoft PowerPoint app, so you can show its native Presenter View with speaker notes on a separate display. Run the show with a mouse or use the included Elgato Stream Deck XL plugin. StageDeck runs locally and requires no account.

[![CI: Windows and macOS](https://github.com/srdjankotarlic/stagedeck/actions/workflows/verify.yml/badge.svg)](https://github.com/srdjankotarlic/stagedeck/actions/workflows/verify.yml) [![Latest release](https://img.shields.io/github/v/release/srdjankotarlic/stagedeck?label=release)](https://github.com/srdjankotarlic/stagedeck/releases/latest) ![Windows 10/11 · macOS 13+](https://img.shields.io/badge/platform-Windows%2010%2F11%20%C2%B7%20macOS%2013%2B-4a7bd8) [![MIT license](https://img.shields.io/badge/license-MIT-2ea043)](LICENSE)

![18-second StageDeck demo: load decks and PDFs, label Stream Deck keys, assign displays, press GO and advance slides](docs/media/stagedeck-demo.gif)

▶ [Watch the demo as an MP4 video](docs/media/stagedeck-demo.mp4) (18 s, recorded from the real app with generated sample files)

[Features](#features-at-a-glance) · [What it does](#what-stagedeck-does) · [First show](#run-your-first-show) · [Stream Deck XL](#elgato-stream-deck-xl) · [Install on Windows](#install-on-windows) · [Install on Mac](#install-on-mac) · [FAQ](#faq) · [Project website](https://srdjankotarlic.github.io/stagedeck/)

## Features at a glance

- **One desk for the whole show:** 32 slots for PowerPoint decks and PDFs, separate events, linked folders, and a lock before you go live.
- **Safe playback:** clicking a card only selects it. Nothing reaches the audience until you press **GO**. A repeated GO is harmless and stale commands are rejected.
- **Real PowerPoint:** slides, animations, embedded video and native Presenter View with speaker notes, played by desktop PowerPoint.
- **PDFs without Office:** fullscreen PDF playback on one or more audience displays.
- **Up to three displays:** give each screen the Controls, Presenter View or Slides role. A disconnected screen never silently moves your output elsewhere.
- **Stream Deck XL (optional):** a 32-key profile, one press to go live and the next to close, with custom labels up to 64 px.
- **Windows and Mac:** Windows 10/11 x64 installer with the native Elgato plugin. Universal macOS app for Intel and Apple Silicon.
- **Private and local:** no account, no cloud, no telemetry. English and Serbian interface, dark and light themes.
- **Free and open source** under the MIT license.

![StageDeck's 32-slot grid with PDF and PowerPoint previews for a sample conference](docs/media/stage-deck-powerpoint-pdf-grid.webp)

## What StageDeck does

| For your show | What you can do |
| --- | --- |
| **View and present PDFs** | Open PDFs directly, advance through pages, and send them fullscreen to one or more audience displays. PDF playback works without Office. |
| **Present PowerPoint files** | Play a deck in desktop PowerPoint. Send slides to the audience and keep the current slide, next slide, and speaker notes on the presenter display. |
| **Route up to three displays** | Identify connected screens and assign **Controls only**, **Presenter View**, or **Slides** to each. You can repeat a role on multiple displays. |
| **Prepare an event** | Drag files into a 32-slot grid or link a folder to pick up new files. See filenames and available previews, reorder slots, save separate events, and lock the layout before going live. |
| **Control playback** | Select a card, then press **GO** to put it live. The active cue turns red. Use the navigation arrows and **Close** from the desk. |
| **Run from a Stream Deck XL** | Use the included 32-key profile to start a presentation with one press and close it with the next. Live keys turn red. Use a short key label or a preview with text. |

| PDF viewer · audience output | PowerPoint · audience output |
| --- | --- |
| ![An event agenda PDF shown fullscreen on the audience display](docs/media/fullscreen-pdf-slides.webp) | ![A PowerPoint keynote shown fullscreen on the audience display](docs/media/fullscreen-powerpoint-slides.webp) |
| **PowerPoint · what the presenter sees** | **Display routing · what the operator sets** |
| ![Native PowerPoint Presenter View with current and next slides plus private speaker notes](docs/media/native-powerpoint-presenter-view.webp) | ![StageDeck display settings assigning Presenter View and Slides to separate monitors](docs/media/powerpoint-presenter-view-display-routing.webp) |

## Run your first show

1. **Load your files.** Drop your decks and PDFs onto the grid in show order. Click a card name to edit it in StageDeck. Right-click to replace a source, restore its filename, reveal it in its folder, or remove the cue.
2. **Assign your screens.** Open **Displays** and select **Identify displays**. Give the projector the **Slides** role. For PowerPoint, give the speaker's screen **Presenter View**. With a third screen, the operator can keep **Controls only**.
3. **Select a presentation and press GO.** A click on a card selects it for review. **GO** starts the show. Use **Previous slide**, **Next slide**, and **Close** from StageDeck.

| Selected cue ready for GO | Live cue with navigation and Close |
| --- | --- |
| ![The opening keynote selected with a separate GO button](docs/media/cue-presentation-with-go.webp) | ![Red LIVE indicator beside previous, next, and close controls](docs/media/live-status-and-slide-controls.webp) |

Use **Escape** to close the active presentation. When every screen is in use, **Ctrl+Shift+Space** on Windows or **Cmd+Shift+Space** on Mac brings the control window forward.

## Elgato Stream Deck XL

The Windows and Mac downloads both include the plugin and the 32-key **StageDeck XL** profile. You can run the entire show from StageDeck if you don't have a Stream Deck.

1. Install the Elgato Stream Deck desktop app. In StageDeck, open **Settings → Install plugin** and approve the install in Elgato.
2. Select the **StageDeck XL** profile. If needed, choose **Import profile** in StageDeck to map all 32 key positions.
3. Click the keyboard icon on any presentation card to set a key label, such as `KEYNOTE` or `N23`. The presentation can keep its full name in StageDeck. Choose **Text only** or **Image + text**, preview the key, and set the text size up to 64 px.
4. With both desktop apps running, press a key to go live. The key turns red. Press it again to close that presentation.

| Plugin installation and profile import | Live preview of a custom key label |
| --- | --- |
| ![StageDeck Settings with the Elgato plugin installation and profile import controls](docs/media/elgato-stream-deck-plugin-setup.webp) | ![Stream Deck key editor with a large KEYNOTE label and a preview of the actual key image](docs/media/stream-deck-xl-key-label.webp) |

## Installation and requirements

### Install on Windows

1. Download [**StageDeck-Windows.zip**](https://github.com/srdjankotarlic/stagedeck/releases/latest/download/StageDeck-Windows.zip) (Windows 10 or 11, x64).
2. Right-click the ZIP and choose **Extract All**. Don't run the installer from inside the ZIP.
3. Double-click **`Install-StageDeck.cmd`** and approve the administrator prompt. It installs StageDeck to `Program Files\StageDeck`, installs or updates the Elgato plugin, keeps your existing Stream Deck profiles, backs up your StageDeck library and checks every installed version.
4. Start StageDeck from the desktop shortcut or the Start menu.

To install only the app, run `StageDeck-Setup.exe`. IT admins can install without prompts: `Install-StageDeck.cmd -NoPause` from an elevated prompt, or `StageDeck-Setup.exe /S`. If Windows SmartScreen warns about an unknown publisher, choose **More info → Run anyway**. StageDeck has no commercial code-signing certificate. Use `SHA256SUMS.txt` to check the download.

### Install on Mac

1. Download [**StageDeck-Mac.zip**](https://github.com/srdjankotarlic/stagedeck/releases/latest/download/StageDeck-Mac.zip) (macOS 13 or newer, Intel or Apple Silicon).
2. Open the ZIP, open **`StageDeck.dmg`** and drag StageDeck into **Applications**.
3. Start StageDeck. If macOS says it can't verify the developer, open **System Settings → Privacy & Security** and choose **Open Anyway** for StageDeck. The build is signed but not notarized by Apple. Keep the other system protections on.
4. For PowerPoint, allow **Accessibility**, **Automation** and **Screen & System Audio Recording** for StageDeck when macOS asks. PDFs need none of these.

Updates install over the previous version and keep your events, labels and macOS permissions.

### Requirements

| File or device | Requirement |
| --- | --- |
| **PDF** (`.pdf`) | Plays in StageDeck. |
| **PowerPoint** (`.ppt`, `.pptx`, `.pptm`, `.pps`, `.ppsx`) | Requires the desktop Microsoft PowerPoint app for playback and Presenter View. |
| **Elgato Stream Deck XL** | Optional. Requires Elgato Stream Deck 6.6 or later. |

[Installation guide](INSTALL.md) · [Uputstvo na srpskom](INSTALL-SR.md) · [Tested setups and verification](docs/VERIFICATION.md)

## Language and appearance

StageDeck opens in English and uses dark mode on a new installation. Switch to Serbian in **Settings → Language** or choose **Light** in the sidebar. Your choices are saved locally.

| Optional light mode | Serbian interface |
| --- | --- |
| ![The presentation grid in light mode](docs/media/stage-deck-light-theme.webp) | ![StageDeck with Serbian navigation, menus, and controls](docs/media/stage-deck-serbian-interface.webp) |

## FAQ

**Is StageDeck really free?**
Yes. StageDeck is open source under the MIT license, with no account, trial or watermark.

**Do I need Microsoft PowerPoint?**
Only for PowerPoint files. PDFs play inside StageDeck without Office. To play a deck without PowerPoint, export it to PDF first. You won't get animations, video or Presenter View that way.

**Does it work without a Stream Deck?**
Yes. The whole show runs from the StageDeck window with a mouse, keyboard or presentation clicker. The Stream Deck XL is optional.

**Can I use a Stream Deck other than the XL?**
The included profile is designed for the 32-key XL. The plugin's key action works on any Stream Deck. Place the keys yourself and give each one its slot number.

**What happens if a display disconnects during the show?**
StageDeck stops the output instead of moving your slides onto another screen, such as the operator's. Reconnect the display, check the layout in **Displays** and press **GO** again.

**Windows says "Windows protected your PC". Is it safe?**
SmartScreen shows this for apps without a paid code-signing certificate. Check the file against `SHA256SUMS.txt` from the release, then choose **More info → Run anyway**. Every Windows release is built and tested by the public [GitHub Actions workflow](https://github.com/srdjankotarlic/stagedeck/actions/workflows/verify.yml).

**Where are my events stored? How do I uninstall?**
Your events are stored in `%APPDATA%\StageDeck` on Windows and `~/Library/Application Support/StageDeck` on Mac. Your presentation files stay where they are. To uninstall on Windows, use **Settings → Apps**. On Mac, drag StageDeck from Applications to the Trash.

**Does StageDeck send my files anywhere?**
No. Everything runs locally. The Stream Deck connection uses an authenticated localhost link on your computer only.

StageDeck is free under the [MIT license](LICENSE). If it helps you run a show, star the repository or share it with your crew. Use GitHub Issues to report a problem or tell us what would help in your setup.

[Report an issue](https://github.com/srdjankotarlic/stagedeck/issues/new) · [Build from source](docs/DEVELOPMENT.md)

StageDeck is an independent project and is not affiliated with Microsoft or Elgato.
