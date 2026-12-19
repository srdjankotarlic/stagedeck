# StageDeck Pro Preview – povezivanje i rad

## 1. Poveži opremu

| Šta | Kako |
|---|---|
| Tvoj ekran | Monitor ili laptop na kome je prozor StageDeck-a. Publika ga ne vidi. |
| Publika | HDMI iz Maca u video mikser (npr. Roland) ili pravo u projektor/LED procesor. |
| Govornik | Drugi HDMI izlaz, tablet preko Wi-Fi mreže ili laptop. |
| Zvuk | Ide iz PowerPointa na izlaz izabran u System Settings → Sound (audio interfejs ili HDMI). StageDeck ne dira zvuk. |
| Stream Deck | USB u isti Mac. |
| Klikér | USB prijemnik u isti Mac. |

U System Settings → Displays monitori moraju biti **prošireni** (Extended), ne preslikani (Mirror).

## 2. Prvo podešavanje

1. Zatvori StageDeck 0.6.7 i otvori **StageDeck Pro Preview**. Preview ima svoju biblioteku.
2. Kad macOS pita, dozvoli StageDeck-u: Screen & System Audio Recording, Accessibility i Automation (PowerPoint i System Events). Posle dozvole za snimanje ekrana ponovo pokreni aplikaciju.
3. **Podešavanja → Instaliraj dodatak**, pa **Uvezi profil** za Stream Deck XL. Isti dodatak radi i sa 0.6.7. Ako su obe aplikacije otvorene, prednost ima Preview.
4. Levo dole uključi **Pro**.

## 3. Destinacije

Dodaj svaki izlaz (ukupno do 10) i izaberi sadržaj:

- **Slajdovi** – za publiku
- **Stage View** – za govornika: izbor imena, beleške, dugmad
- **Presenter View** – samo beleške i slajd, bez izbora govornika
- **Logo / Crno / Isključeno**

Za **tablet** izaberi „Tablet, telefon ili laptop“ i skeniraj QR kod. Uređaj mora biti na istoj mreži. Koristi svoj ruter, ne gostujući Wi-Fi.

## 4. Stage View

Dodaj 1–12 govornika i svakom izaberi prezentaciju; slika je opciona. Pokretanje:

- **Uz moje odobrenje** (podrazumevano): govornik dodirne ime, ti potvrdiš.
- **Samostalno**: prezentacija se otvara odmah, ali nikad ne prekida onu koja je uživo.
- **Samo ja puštam**: biraš ti.

## 5. Tokom šoua

- Klikni prezentaciju pa **GO**, ili pritisni taster na Stream Decku.
- Slajdovi: strelice, Stream Deck, klikér ili govornik na Stage-u.
- **Zatamni publiku**, **Zaključaj Stage** i **poruka govorniku** su uvek gore desno.
- Klikér radi i kad je drugi program napred. Zato tokom šoua Page Up/Page Down ne koristi za nešto drugo, ili isključi „Klikér radi uvek“ u Podešavanjima.
- Klik posle poslednjeg slajda ostaje na njemu. Klik tokom prelaza samo završava prelaz, kao u PowerPointu.

## 6. Video i animacije

- **Takt slike**: 50 Hz za video od 25/50 fps, 60 Hz za 30/60 fps. Uskladi sa mikserom. Menja se dok ništa nije otvoreno.
- **Video bez pauze** (Mac, uključeno): video i animacije rade i dok koristiš druge programe. Govornik vidi krupne beleške. Slajd se na 1080p uvećava oko 6%.
- Za pravi **PowerPoint Presenter View** ili najoštriji sitan tekst isključi „Video bez pauze“. PowerPoint tada pauzira video kad drugi program dođe napred; dugme **Nastavi** ga vraća.

Izmereno na ovom Macu: 30 fps ide u punom broju slika, 50 fps daje 43–49, a 60 fps 48–57 slika u sekundi. Tablet dobija oko 25. Za najmirniju sliku pripremi video u 25 ili 30 fps.

## 7. Provera pre publike

1. Otvori svaku prezentaciju bar jednom i pusti svaki video sa zvukom.
2. Proveri „Identifikuj ekrane“, klikér, Stream Deck i tablet.
3. Uključi Focus (Do Not Disturb) na Macu i priključi punjač.
4. Ne diraj HDMI kabl: ako izlazni monitor nestane, prikaz se zaustavlja i treba ponovo GO.

## Još nije provereno

- Windows verzija Pro moda
- tri ili više fizičkih monitora
- pravi tablet preko Wi-Fi mreže, pravi touch monitor i fizički klikér
- gubitak HDMI signala usred prikaza
