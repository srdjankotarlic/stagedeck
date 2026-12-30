# StageDeck: instalacija i rad

Uputstvo sa slikama (engleski): https://srdjankotarlic.github.io/stagedeck/guides/stagedeck-user-guide.html

[Pogledaj tutorijal na YouTubeu, 4:03 (na engleskom)](https://www.youtube.com/watch?v=ondjdviIS8M)

[StageDeck Trial](https://github.com/srdjankotarlic/stagedeck/releases/tag/v0.7.1) omogućava jedan PowerPoint ili PDF tokom 30 dana od prvog pokretanja. Jedan fajl je jedna prezentacija, bez obzira na broj slajdova. Preuzmi .exe za Windows ili .dmg za Mac. Na Macu prevuci StageDeck Trial u Applications. U podešavanjima možeš instalirati poseban dodatak i profil za Stream Deck XL. Pređi na odeljak 2 kada završiš instalaciju.

**StageDeck Pro** podržava do 32 prezentacije po događaju. Jedna uplata pokriva Windows i Mac.

1. **[itch.io · Preuzmi odmah · 10 USD](https://srdjankotarlic.itch.io/stagedeck/purchase?utm_source=github&utm_medium=referral&utm_campaign=stagedeck&utm_content=install_sr)** — preuzimanje je dostupno čim uplata bude potvrđena, bez čekanja pozivnice.
2. **[GitHub Sponsors · 20 USD jednokratno](https://github.com/sponsors/srdjankotarlic/sponsorships?tier_id=700554)** — koristi lični GitHub nalog. Pozivnica može da kasni. Prihvati je i [preuzmi punu verziju](https://github.com/protimer-downloads/stagedeck-installers/releases/latest).
3. [Gumroad](https://kotagimna.gumroad.com/l/stagedeck) — ako ti prve dve opcije ne odgovaraju.

Ako si već kupio StageDeck, zadržavaš Pro preko prvobitnog linka za preuzimanje. Instaliraj punu verziju iz ZIP paketa. Nema dodatne naplate ni serijskog broja. Izdanja imaju odvojene biblioteke. Pri prelasku sa Trial ponovo dodaj svoje fajlove u StageDeck.

Koristi **Outputs** u besplatnom izdanju ili **Pro** u punom izdanju za podešavanje dodatnih ekrana i govornika. Taj prekidač ne menja broj dozvoljenih prezentacija.

## 1. Instalacija Pro izdanja

### Windows 10/11, x64

1. Desni klik na **StageDeck-Windows.zip**, pa **Extract All**.
2. U raspakovanom folderu dvaput klikni **Install-StageDeck.cmd** i potvrdi administratorski upit. Instaliraju se i aplikacija i Stream Deck dodatak.
3. Ako SmartScreen upozori na nepoznatog izdavača, izaberi **More info → Run anyway**.
4. Pokreni **StageDeck** sa radne površine.

### macOS 13 ili noviji, Intel i Apple Silicon

1. Otvori **StageDeck-Mac.zip**, pa **StageDeck.dmg**, i prevuci **StageDeck** u **Applications**. Pri ažuriranju zameni staru verziju.
2. Izdanje nije notarizovano kod Apple-a. Ako ga macOS blokira: **System Settings → Privacy & Security → Open Anyway**.
3. Za PowerPoint dozvoli **Accessibility**, **Automation** i **Screen & System Audio Recording**, pa ponovo pokreni StageDeck. PDF ne traži dozvole.

### PowerPoint i Stream Deck

- Za PowerPoint fajlove treba desktop Microsoft PowerPoint. PDF radi bez Office-a.
- Stream Deck nije obavezan (Elgato aplikacija 6.6 ili novija). **Podešavanja → Instaliraj dodatak**, potvrdi u Elgato aplikaciji, pa **Uvezi profil** ako se profil ne pojavi sam.

**Ažuriranje:** instaliraj preko stare verzije. Događaji, nazivi, natpisi i raspored ostaju. Pro je isključen dok ga ne uključiš.

## 2. Poveži opremu

| Šta | Gde |
| --- | --- |
| Tvoj ekran | Laptop ili monitor sa prozorom StageDeck-a. Publika ga ne vidi. |
| Publika | HDMI ili DisplayPort u projektor, LED procesor ili video mikser. |
| Govornik | Drugi video izlaz, touch ekran, ili tablet/laptop na istoj mreži (Pro). |
| Zvuk | Ide iz PowerPointa na izlaz izabran u Windows-u ili macOS-u. |
| Stream Deck, kliker | USB u isti računar. |

Monitori moraju biti **prošireni** (Extend), ne preslikani.

## 3. Prvi šou

1. Prevuci PowerPoint i PDF fajlove u mrežu, ili izaberi **Poveži folder**.
2. U **Ekrani** klikni **Identifikuj ekrane** i svakom dodeli ulogu: **Slajdovi**, **Notes** ili **Samo kontrole** (do tri ekrana).
3. Klikni prezentaciju, pa **GO**. Pre GO ništa ne ide uživo.
4. Slajdove menjaj dugmadima, tastaturom, klikerom ili Stream Deckom. Završi sa **Zatvori**.

Ako su svi ekrani zauzeti: **Ctrl+Shift+Space** (Windows) ili **Cmd+Shift+Space** (Mac) vraća kontrole.

## 4. Pro: govornici, tableti i do 10 destinacija

Uključi **Outputs** ili **Pro** levo dole dok ništa nije uživo.

### Destinacije

Dodaj svako mesto koje nešto prikazuje (ukupno do 10): monitor, tablet, telefon ili laptop na mreži, ili prozor za probu. Sadržaj možeš da menjaš i uživo:

- **Slajdovi**: publika
- **Stage View**: govornik bira svoje ime, vidi beleške i sledeći slajd i menja slajdove
- **Presenter View**: beleške i slajdovi, bez izbora govornika
- **Logo / Crno / Isključeno**: ekran koji čeka

PowerPointu treba bar jedan priključen izlazni monitor.

### Tablet, telefon ili laptop

1. Dodaj **Tablet, telefon ili laptop** i skeniraj QR kod. Ništa se ne instalira.
2. Uređaj mora biti na istoj mreži. Koristi svoj ruter, ne gostujući Wi-Fi. Ako Windows Firewall pita, dozvoli StageDeck na privatnoj mreži.
3. **Novi kod** odmah prekida vezu starog uređaja.

### Stage View

1. Dodaj od 1 do 12 govornika i svakom izaberi prezentaciju. Slika nije obavezna.
2. Podesi boje, font, logo i pozadinu.
3. Pokretanje prezentacije:
   - **Uz moje odobrenje** (podrazumevano): govornik dodirne ime, ti potvrdiš.
   - **Samostalno**: otvara se odmah, ali nikad ne prekida prezentaciju koja je uživo.
   - **Samo ja puštam**: govornik samo gleda.

### Glavna kontrola ostaje kod tebe

- **Zatamni publiku**: publika ne vidi ništa, govornik vidi slajd.
- **Zaključaj Stage**: gasi svu dugmad na ekranima govornika.
- **Poruka za Stage**: na primer „Još 5 minuta“, samo za govornika.
- **GO**, slajdovi i **Zatvori** uvek rade. Esc u Pro modu ne prekida šou.

## 5. Video i animacije

- **Takt slike** (Pro): 50 Hz za video od 25/50 fps, 60 Hz za 30/60 fps. Uskladi sa mikserom. Na Macu StageDeck postavlja i sam monitor na taj takt.
- **Video bez pauze** (Mac, Pro, uključeno): video i animacije rade i dok koristiš druge programe. Govornik vidi krupne beleške. Slajd se na 1080p uvećava oko 6%.
- Za pravi PowerPoint Presenter View na Macu isključi **Video bez pauze**.
- Za najmirniju sliku pripremi klipove u **25 ili 30 fps**. Kod 50 i 60 fps PowerPoint može da preskoči neku sliku.
- **Klikér radi uvek** (Mac, Podešavanja): Page Up/Page Down menjaju slajdove i kad je drugi program napred. Tokom šoua te tastere ne koristi za nešto drugo.

## 6. Pre publike

- [ ] Otvori svaku prezentaciju na računaru za šou i pusti svaki video sa zvukom.
- [ ] Proveri ekrane, kliker, Stream Deck i tablet.
- [ ] Priključi punjač, isključi obaveštenja i spavanje.
- [ ] Zaključaj raspored.

Ne diraj video kabl tokom šoua: ako monitor nestane, prikaz se zaustavlja. Vrati ga i pritisni **GO**.

## 7. Ako nešto ne radi

- GO javlja da PowerPoint nije spreman: zatvori dijaloge u PowerPointu i ponovi GO.
- Mac nema sliku: proveri tri dozvole i ponovo pokreni StageDeck.
- Tablet se ne povezuje: ista mreža, firewall, pa **Novi kod**.
- Za ostalo: **Podešavanja → Kopiraj detalje** i pošalji opis greške.
