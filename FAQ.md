# StageDeck FAQ

### How much does StageDeck cost?
The official Windows and Mac installers cost $3 once, on [itch.io](https://srdjankotarlic.itch.io/stagedeck), [Gumroad](https://kotagimna.gumroad.com/l/stagedeck) or [GitHub Sponsors](https://github.com/sponsors/srdjankotarlic/sponsorships?tier_id=697321). There is no subscription, trial, watermark or telemetry. The source code is open under the MIT license.

### Do I need Microsoft PowerPoint?
Only for PowerPoint files. PDFs play inside StageDeck without Office. To play a deck without PowerPoint, export it to PDF. You lose animations, video and Presenter View notes.

### Can I use a PDF with a presenter view?
PDFs have no PowerPoint speaker notes. StageDeck plays PDFs on every screen with the **Slides** role and leaves **Presenter View** screens empty. Use the original PowerPoint deck if the speaker needs notes.

### How many screens can I use?
In the ordinary mode up to three. Each can be **Slides**, **Presenter View** or **Controls only**, and you can repeat a role, for example slides on two projectors. In Pro mode you get up to 10 destinations: connected monitors plus tablets, phones and laptops on the same network. How many monitors you can connect depends on your computer.

### What is Pro mode, and does it cost more?
It is included in the same $3. Switch on **Pro** at the bottom left. You get up to 10 destinations, Stage View where speakers pick themselves, and controls to black out the audience, lock the stage and message the speaker. Switch it off and StageDeck works as before. See the [user guide](https://srdjankotarlic.github.io/stagedeck/guides/stagedeck-user-guide.html).

### Does the speaker's tablet need an app or the internet?
No. It opens a page from your computer in its browser after you scan the QR code. It only has to be on the same network. The page works with a code that you can replace at any time.

### Does video play at 50 or 60 Hz?
In Pro mode choose 50 or 60 Hz to match your video system. PowerPoint itself decides how many frames of a clip it draws: on our test Mac 30 fps clips played at their full rate, and 50 and 60 fps clips lost some frames. For the steadiest picture use 25 or 30 fps clips.

### What happens if a display disconnects during the show?
StageDeck stops the output instead of moving your slides onto another screen, such as the operator's. Reconnect the display, check **Displays**, then press **GO** again.

### Does it work without a Stream Deck?
Yes. The whole show runs from the StageDeck window with a mouse, keyboard or presentation clicker.

### Can I use a Stream Deck other than the XL?
The included profile is designed for the 32-key XL. The plugin's **Presentation** action works on any Stream Deck: place it on a key and select the slot number in the key settings.

### Do videos and animations in PowerPoint work?
Yes. Desktop PowerPoint plays the deck, so animations, transitions and embedded video behave as they do in PowerPoint.

### Windows says "Windows protected your PC". Is it safe?
SmartScreen shows this warning for apps without a paid code-signing certificate. Check the file against `SHA256SUMS.txt` from the release, then click **More info → Run anyway**. Every Windows release is built and tested in public by the [GitHub Actions workflow](https://github.com/srdjankotarlic/stagedeck/actions/workflows/verify.yml).

### macOS says StageDeck can't be opened.
The Mac build is signed but not notarized by Apple. Open **System Settings → Privacy & Security** and click **Open Anyway** for StageDeck. Keep the other system protections on.

### Why does the Mac version ask for Screen Recording?
PowerPoint keeps rendering slides, video and Presenter View in its own windows. StageDeck captures only those windows locally and shows them fullscreen on the screens you assigned. Frames never leave your computer. PDFs need no permissions.

### Can I install StageDeck on many computers silently?
Yes. On Windows, run `Install-StageDeck.cmd -NoPause` from an elevated prompt, or `StageDeck-Setup.exe /S` for the app only.

### How do I create or delete an event (a show)?
Click **+** next to **Events** in the sidebar to create one, and the pencil next to the event name to rename it. To delete the event that's open, click the trash icon next to its name and confirm. StageDeck removes only its own layout. Your PowerPoint and PDF files stay on disk. Unlock a locked layout before you delete it, and stop the live presentation first.

### Where are my events stored? How do I uninstall?
Events are stored in `%APPDATA%\StageDeck` on Windows and `~/Library/Application Support/StageDeck` on Mac. Your presentation files stay where they are. To uninstall on Windows, use **Settings → Apps**. On Mac, drag StageDeck from Applications to the Trash.

### Does StageDeck send my files anywhere?
No. Everything runs locally. In Pro mode, devices you connect with a code get pictures of the slides over your own network, nothing else. The Stream Deck plugin talks to StageDeck over an authenticated localhost connection on your computer.

### Which languages are available?
English and Serbian. Switch in **Settings → Language**.
