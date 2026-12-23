# StageDeck: install and use

Illustrated version of this guide: https://srdjankotarlic.github.io/stagedeck/guides/stagedeck-user-guide.html
Uputstvo na srpskom: [INSTALL-SR.md](INSTALL-SR.md)

[Download StageDeck Trial](https://github.com/srdjankotarlic/stagedeck/releases/tag/v0.7.1) for **one PowerPoint or PDF for 30 days**. Pro supports **32 files per event**. Each presentation counts once regardless of the number of slides.

**Pro for Windows and Mac**

1. **[GitHub Sponsors · $20 once](https://github.com/sponsors/srdjankotarlic/sponsorships?tier_id=700554)** — use your personal GitHub account. Your download invitation may take some time to arrive.
2. **[itch.io · Instant download · $19.95](https://srdjankotarlic.itch.io/stagedeck/purchase?utm_source=github&utm_medium=referral&utm_campaign=stagedeck&utm_content=install)** — get your files as soon as payment is confirmed. No GitHub account or invitation needed.
3. [Gumroad](https://kotagimna.gumroad.com/l/stagedeck) — another option if neither checkout works for you.

**Trial** · Run the Windows .exe or open the Mac .dmg and drag **StageDeck Trial** to Applications. If you use Stream Deck XL, use the Free plugin and profile in Settings.

**Pro** · If you used GitHub Sponsors, accept the invitation on your personal account and [download the full ZIP](https://github.com/protimer-downloads/stagedeck-installers/releases/latest). For itch.io, use the link in your receipt. Earlier buyers keep Pro through their original link, including purchases on Gumroad or through GitHub Sponsors. No serial number is required. Trial and Pro keep separate libraries. Close Trial, open StageDeck and re-add the original files when upgrading.

## 1. Install Pro from the ZIP

Trial users can continue to section 2 after checking the PowerPoint and Stream Deck requirements below.

### Windows 10/11, x64

1. Right-click **StageDeck-Windows.zip** and choose **Extract All**.
2. Open the extracted folder and double-click **Install-StageDeck.cmd**. Approve the administrator prompt. It installs StageDeck and the Stream Deck plugin.
3. If SmartScreen warns about an unknown publisher, choose **More info → Run anyway**.
4. Start **StageDeck** from the desktop or the Start menu.

Manual install: run `StageDeck-Setup.exe`, then open the plugin in the `Elgato` folder if you use a Stream Deck. Unattended: `Install-StageDeck.cmd -NoPause` from an elevated prompt.

### macOS 13 or later, Intel and Apple Silicon

1. Open **StageDeck-Mac.zip**, then **StageDeck.dmg**, and drag **StageDeck** into **Applications**. Replace the old version if you are updating.
2. Start StageDeck. This build is not notarized by Apple: if macOS blocks it, open **System Settings → Privacy & Security** and click **Open Anyway**. Keep the other protections on.
3. For PowerPoint, allow **Accessibility**, **Automation** and **Screen & System Audio Recording** when macOS asks, then start StageDeck again. PDFs need no permissions.

### PowerPoint and Stream Deck

- PowerPoint files need the desktop Microsoft PowerPoint app. PDFs play without Office.
- Stream Deck is optional (Elgato app 6.6 or later). Open **Settings → Install plugin** and approve it in the Elgato app. If the StageDeck XL profile does not appear, click **Import profile**. Update the plugin when you update StageDeck.

**Updating from an older version:** install over it. Your events, names, key labels and display roles stay. Pro mode is off until you switch it on, so StageDeck first looks as you left it.

## 2. Connect the equipment

| What | Where |
| --- | --- |
| Your screen | The laptop or monitor with the StageDeck window. The audience never sees it. |
| Audience | HDMI or DisplayPort to the projector, LED processor or video mixer. |
| Speaker | A second video output, a touch screen, or a tablet or laptop on the same network (Pro). |
| Sound | Plays from PowerPoint to the sound output chosen in Windows or macOS. StageDeck does not change it. |
| Stream Deck, clicker | USB, into the same computer. |

Set the displays to **Extend**, not duplicate or mirror.

## 3. Your first show

1. Drag PowerPoint and PDF files onto the grid, or choose **Link folder**.
2. Open **Displays**, click **Identify displays** and give each screen a role: **Slides**, **Presenter View** or **Controls only** (up to three screens).
3. Click a presentation to select it, then press **GO**. Nothing goes live before GO.
4. Change slides with **Previous** / **Next**, the keyboard, a clicker or the Stream Deck. End with **Close**.

If every screen is in use, **Ctrl+Shift+Space** (Windows) or **Cmd+Shift+Space** (Mac) brings the controls forward.

## 4. Pro mode: speakers, tablets and up to 10 destinations

At the bottom left, switch on **Outputs** in Trial or **Pro** in the full app while nothing is live. Switch it off and StageDeck works in the ordinary way again.

### Destinations

Open **Destinations** and add every place that shows something: a connected monitor, a tablet, phone or laptop on the network, or a rehearsal window on your own screen. Up to 10 in total. Give each one a content, and change it at any time, even live:

| Content | Use it for |
| --- | --- |
| **Slides** | The audience |
| **Stage View** | The speaker: picks their name, sees notes and the next slide, changes slides |
| **Presenter View** | A speaker monitor with notes and slides, without the list of speakers |
| **Logo** / **Black** / **Off** | A screen that waits |

PowerPoint needs at least one connected output monitor. PDFs can also play only to network devices.

### A tablet, phone or laptop

1. Add **Tablet, phone or laptop**.
2. Scan the QR code with the device, or open the address and type the code. No app to install.
3. The device must be on the same network. Use your own router, not guest Wi-Fi. If Windows Firewall asks, allow StageDeck on private networks.
4. **New code** disconnects the old device at once.

### Stage View: the speaker picks themselves

1. Open **Stage View** and add 1 to 12 speakers. Choose a presentation for each. A photo is optional.
2. Choose colors, font, logo and background so the screen matches the event.
3. Choose who starts a presentation:
   - **With my approval** (default): the speaker taps their name, you get a request and approve it.
   - **On their own**: it starts at once, but never replaces a presentation that is live.
   - **Only I start it**: the speaker only watches.
4. The speaker chooses **Notes** or **Slide**, then changes slides with touch, mouse or a clicker.

### You stay in control

- **Black out audience** hides the slides from the audience; the speaker still sees them.
- **Lock Stage** turns off every button on the speaker's screens.
- **Message to the stage** shows a note such as "5 minutes left" to the speaker only.
- **GO**, **Next**, **Previous** and **Close** always work. Esc does not end a show in Pro mode.

## 5. Video and animations

- **Picture rate** (Pro, in Destinations): choose 50 Hz for 25/50 fps video and 60 Hz for 30/60 fps. Match your video mixer. On a Mac, StageDeck also sets the output monitors to that rate.
- **Video without pauses** (Mac, Pro, on by default): video and animations keep playing while you use other apps. The speaker sees large-text notes. The slide is enlarged by about 6% on a 1080p output.
- For PowerPoint's own Presenter View on a Mac, or the sharpest small text, switch **Video without pauses** off. PowerPoint then pauses video when another app comes to the front.
- For the steadiest picture prepare clips in **25 or 30 fps**. 50 and 60 fps clips play, but PowerPoint may skip some frames.
- **Clicker always works** (Mac, in Settings, on by default): Page Up and Page Down change slides even when another app is in front. During a show do not use these keys for anything else, or switch it off.

## 6. Before the audience comes in

- [ ] Open every presentation once on the show computer. Play every video with sound.
- [ ] Check each screen with **Identify displays**.
- [ ] Try the clicker, the Stream Deck and the tablet.
- [ ] Connect the charger and switch off notifications and sleep.
- [ ] Lock the layout with the lock icon.

Do not unplug an output during a show: if the monitor disappears, StageDeck stops the output instead of moving it to another screen. Reconnect it and press **GO**.

## 7. If something does not work

| Problem | What to do |
| --- | --- |
| GO reports that PowerPoint is not ready | Close any open dialog in PowerPoint and press GO again. |
| Mac: no PowerPoint picture | Check the three permissions above, then restart StageDeck. |
| The tablet does not connect | Same network? Allowed in the firewall? Try **New code**. |
| Stream Deck keys say "Open StageDeck" | Start StageDeck and update the plugin in **Settings**. |
| Anything else | **Settings → Copy details**, then open an [issue](https://github.com/srdjankotarlic/stagedeck/issues). Review the text before posting it. |

**Settings → Language** switches between English and Serbian. **Light** and **Dark** are at the bottom left.
