# StageDeck Pro mod – plan

Status: razvoj na lokalnoj grani `feature/pro-mode`. Ništa nije objavljeno. Obični StageDeck radi isto kao 0.6.7 dok je Pro isključen.

## Pravila

1. Operator uvek ima glavnu reč. Komanda iz glavnog prozora ima prednost nad svime što govornik uradi.
2. Govornik nikad ne vidi putanje, druge događaje ni podešavanja. Može samo ono što mu operator dozvoli.
3. Kad je Pro isključen, koristi se stari put kroz kod i stari raspored ekrana.

## Destinacije (najviše 10)

| Vrsta | Za šta |
| --- | --- |
| Monitor | projektor, LED, confidence monitor ili touch ekran povezan na računar |
| Uređaj na mreži | laptop, tablet ili telefon; otvara link ili QR kod u browseru |
| Prozor | isti sadržaj u običnom prozoru, za probu na jednom ekranu |

Svaka destinacija prikazuje: Stage View, Slajdovi, Notes, Crno, Logo ili Isključeno. Sadržaj se menja i dok je prezentacija uživo.

## Stage View

- 1–12 govornika. Raspored pločica zavisi od broja govornika i oblika ekrana.
- Pločica ima sliku i ime, ili samo ime.
- Govornik bira sebe, zatim Notes ili Slajd, pa počinje.
- Operator bira pristup: traži odobrenje (podrazumevano), direktno ili samo gledanje.
- Operator može da zaključa Stage, odbije zahtev, pošalje poruku i preuzme kontrolu.
- Izgled: teme, boje, font, logo, pozadina, sat, naslov.

## Tehnika

- PowerPoint se snima jednom po ulozi, a slike idu na sve destinacije. Prozori izlaza ostaju otvoreni, pa nema treptaja.
- PDF se crta jednom, u skrivenom prozoru, sa sledećom stranom za govornika.
- Beleške se čitaju iz PPTX fajla, za krupan tekst na sceni i kad Presenter View nije dostupan.
- Mreža je isključena dok operator ne doda mrežnu destinaciju. Svaki link ima svoj tajni ključ koji može da se promeni.

## Ograničenja

- PowerPoint prezentacija traži bar jedan fizički izlazni monitor. PDF radi i samo sa uređajima na mreži.
- Na Macu PowerPoint podrazumevano radi u svom prozoru iza izlaza („Video bez pauze“), a StageDeck iseca tačno slajd. Slideshow preko celog ekrana PowerPoint pauzira čim drugi program dođe napred.
- Presenter View na Macu traži isključen „Video bez pauze“, a na Windowsu dva izlazna monitora pored kontrolnog. Inače Stage prikazuje StageDeck beleške.
- Frekvenciju izlaznih monitora (50/60 Hz) drži pomoćni program samo dok StageDeck radi.
