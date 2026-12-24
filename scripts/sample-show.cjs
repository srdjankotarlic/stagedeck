// A made-up conference used for every public picture of StageDeck: "Ferry Days".
// Each speaker's deck is styled differently on purpose, the way real decks arrive.
// Photos: Pexels (see docs/CREDITS.md). Names, talks and figures are invented.
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('@playwright/test');
const PptxGenJS = require('pptxgenjs');
const { PDFDocument } = require('pdf-lib');
const { execFileSync } = require('node:child_process'), sharp = require('sharp');

const photo = name => `data:image/jpeg;base64,${fs.readFileSync(path.join(__dirname, 'sample-show', name + '.jpg')).toString('base64')}`;
const full = (name, inside, shade = 'linear-gradient(180deg,#0000 40%,#000b)') => `<div style="position:absolute;inset:0;background:${shade},url(${photo(name)}) center/cover"></div>${inside}`;
const at = (x, y, style, text) => `<div style="position:absolute;left:${x}px;top:${y}px;${style}">${text}</div>`;
const georgia = 'font-family:Georgia;', futura = 'font-family:Futura;', gill = "font-family:'Gill Sans';", avenir = "font-family:'Avenir Next';", courier = "font-family:'Courier New';", helv = "font-family:'Helvetica Neue';", didot = 'font-family:Didot;';
const bars = (rows, color, ink) => rows.map(([label, value], i) => at(150, 420 + i * 120, `${helv}font-size:42px;color:${ink}`, label) + `<div style="position:absolute;left:560px;top:${418 + i * 120}px;height:58px;width:${value * 11}px;background:${color}"></div>` + at(580 + value * 11, 418 + i * 120, `${helv}font-size:46px;font-weight:700;color:${ink}`, value + '%')).join('');

// name on disk, type, slides, notes
const show = [
  ['01 Doors open', 'pdf', [
    ['#e9e2d3', at(130, 150, `${futura}font-size:210px;line-height:.95;color:#1d4a3f`, 'Ferry<br>Days') + at(140, 700, `${futura}font-size:52px;color:#1d4a3f`, 'Coffee is at the back of the hall.') + at(140, 780, `${futura}font-size:52px;color:#b4502f`, 'We start at 9:30.')]]],
  ['02 Welcome - Emma Larsen', 'pptx', [
    ['#1d4a3f', at(130, 330, `${futura}font-size:170px;color:#e9e2d3`, 'Good morning.') + at(140, 580, `${futura}font-size:56px;color:#e9e2d3`, 'Emma Larsen, your host today')],
    ['#1d4a3f', at(130, 200, `${futura}font-size:84px;line-height:1.5;color:#e9e2d3`, 'Fire exits: left and right.<br>Lunch: 12:40.<br>Phones: please.')]]],
  ['03 Keynote - Maya Chen', 'pdf', [
    ['#223', full('ferry-mist', at(120, 640, `${georgia}font-size:128px;line-height:1.05;color:#fff`, 'The boat that<br>still runs on time') + at(126, 940, `${georgia}font-size:44px;color:#fff`, 'Maya Chen'))],
    ['#223', full('ferry-green', at(120, 90, `${georgia}font-size:104px;line-height:1.1;color:#fff`, '6:10,<br>every morning.'), 'linear-gradient(0deg,#0000 45%,#0009)')],
    ['#f4f1ea', at(150, 150, `${georgia}font-size:96px;color:#1f2a30`, 'What the crew told us') + at(150, 400, `${georgia}font-size:62px;line-height:1.6;color:#1f2a30`, '“Nobody waits for the timetable.<br>They wait for the horn.”')]]],
  ['04 Night boats - David Cole', 'pdf', [
    ['#10131a', at(140, 300, `${helv}font-weight:700;font-size:190px;line-height:.95;letter-spacing:-4px;color:#f5d547`, 'Night<br>boats') + at(150, 760, `${helv}font-size:50px;color:#fff`, 'David Cole · 11:15')],
    ['#10131a', at(150, 150, `${helv}font-weight:700;font-size:84px;color:#fff`, 'Who is on the 01:30 boat?') + bars([['Hospital staff', 41], ['Kitchens', 27], ['Musicians', 9]], '#f5d547', '#fff')]]],
  ['05 Programme', 'pdf', [
    ['#fbfaf6', at(130, 110, `${futura}font-size:110px;color:#1d4a3f`, 'Today') + at(130, 330, `${futura}font-size:52px;line-height:1.75;color:#222`, '9:30&emsp;The boat that still runs on time<br>11:15&emsp;Night boats<br>12:00&emsp;Who pays for the quay?<br>12:40&emsp;Lunch<br>14:00&emsp;Concrete that mussels like<br>15:10&emsp;Reading a tide table')],
    ['#fbfaf6', at(130, 110, `${futura}font-size:110px;color:#1d4a3f`, 'Tomorrow') + at(130, 330, `${futura}font-size:52px;line-height:1.75;color:#222`, '9:00&emsp;Harbour walk, meet at pier 4<br>11:00&emsp;Workshops<br>13:00&emsp;Boat home')],
    ['#1d4a3f', at(130, 420, `${futura}font-size:130px;color:#e9e2d3`, 'See you at pier 4.')]]],
  ['06 Panel - Sofia Rossi', 'pptx', [
    ['#b4502f', at(130, 250, `${gill}font-weight:700;font-size:200px;line-height:.98;color:#fff3e4`, 'Who pays<br>for the quay?') + at(140, 760, `${gill}font-size:54px;color:#fff3e4`, 'Panel, chaired by Sofia Rossi')]]],
  ['07 Lunch', 'pdf', [
    ['#e9e2d3', at(130, 300, `${futura}font-size:230px;color:#b4502f`, 'Lunch') + at(150, 640, `${futura}font-size:58px;color:#1d4a3f`, 'Back in this room at 14:00')]]],
  ['08 Concrete - Ines Duarte', 'pptx', [
    ['#d7dcd9', at(140, 120, `${courier}font-weight:700;font-size:112px;line-height:1.12;color:#1c2422`, 'Concrete<br>that mussels<br>like') + at(146, 800, `${courier}font-size:46px;color:#1c2422`, 'Ines Duarte / field notes') + `<div style="position:absolute;right:130px;top:130px;width:620px;height:820px;background:url(${photo('quay')}) 70% center/cover"></div>`]]],
  ['09 Tide tables - Lucas Meyer', 'pptx', [
    ['#fff', at(140, 120, `${avenir}font-weight:600;font-size:92px;color:#17324d`, 'Reading a tide table') + `<svg style="position:absolute;left:0;top:330px" width="1920" height="600"><path d="M0 300C160 40 320 40 480 300S800 560 960 300 1280 40 1440 300 1760 560 1920 300V600H0Z" fill="#2f7fa8"/><path d="M480 0V600M960 0V600M1440 0V600" stroke="#17324d" stroke-width="2"/></svg>` + at(146, 960, `${avenir}font-size:42px;color:#17324d`, 'Lucas Meyer')]]],
  ['10 Prize - Emma Larsen', 'pptx', [
    ['#f5d547', at(130, 330, `${futura}font-size:150px;line-height:1.05;color:#10131a`, 'The Golden<br>Lifebuoy')]]],
  ['11 Closing - Emma Larsen', 'pptx', [
    ['#223', full('evening', at(120, 120, `${futura}font-size:150px;color:#fff`, 'Last boat 18:20'), 'linear-gradient(0deg,#0000 50%,#0007)')]]],
  ['12 Walk-out', 'pdf', [
    ['#1d4a3f', at(130, 400, `${futura}font-size:170px;color:#e9e2d3`, 'Thank you.')]]]
];
// The second day: fills the other twenty places for the main picture, see capture-hero.cjs.
const dot = (x, y, r, fill) => `<div style="position:absolute;left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px;border-radius:50%;background:${fill}"></div>`;
const svg = inside => `<svg style="position:absolute;inset:0" width="1920" height="1080" fill="none">${inside}</svg>`;
const more = [
  ['13 Day two', 'pdf', [['#f3c9b8', at(120, 250, `${futura}font-size:300px;line-height:.92;color:#1d4a3f`, 'Day<br>two')]]],
  ['14 Harbour walk - Emma', 'pptx', [['#223', full('harbour', at(120, 110, `${futura}font-size:150px;color:#fff`, 'Meet at pier 4'), 'none')]]],
  ['15 Small ports - Nora Lind', 'pptx', [['#fff', at(120, 110, `${helv}font-weight:700;font-size:170px;line-height:.98;letter-spacing:-5px;color:#d7261e`, 'Small<br>ports,<br>big queues') + at(126, 900, `${helv}font-size:52px;color:#111`, 'Nora Lind')]]],
  ['16 Signals - Tom Avery', 'pdf', [['#f6f3ea', `<div style="position:absolute;inset:0 50% 0 0;background:#1f4fa3"></div><div style="position:absolute;left:0;right:0;top:400px;height:280px;background:#f6f3ea"></div><div style="position:absolute;left:1000px;top:0;bottom:0;right:0;background:#d43b2a"></div>` + at(120, 455, `${futura}font-size:150px;color:#111`, 'Signals')]]],
  ['17 Two boats - Aiko Mori', 'pdf', [['#223', full('two-ferries', at(1130, 640, `${georgia}font-size:130px;line-height:1.05;color:#fff`, 'Two boats,<br>one pier'), 'none')]]],
  ['18 Tickets - Paul Weber', 'pptx', [['#fff', at(140, 110, `${avenir}font-weight:600;font-size:110px;color:#222`, 'Who buys a paper ticket?') + [220, 340, 300, 480, 620, 560].map((h, i) => `<div style="position:absolute;left:${150 + i * 280}px;bottom:110px;width:200px;height:${h}px;background:${i === 4 ? '#e2622f' : '#c9cfd4'}"></div>`).join('')]]],
  ['19 Coffee', 'pdf', [['#3b2417', at(130, 330, `${futura}font-size:260px;color:#f3dcc0`, 'Coffee') + dot(1560, 540, 230, '#f3dcc0') + dot(1560, 540, 185, '#6b3f22')]]],
  ['20 The horn - Maya Chen', 'pdf', [['#f4f1ea', at(150, 260, `${georgia}font-style:italic;font-size:170px;line-height:1.1;color:#1f2a30`, '“They wait<br>for the horn.”')]]],
  ['21 Depth - Lucas Meyer', 'pptx', [['#0e3a5c', svg([0, 1, 2, 3, 4, 5].map(i => `<path d="M0 ${300 + i * 130}C400 ${180 + i * 150} 700 ${460 + i * 110} 1100 ${330 + i * 130}S1700 ${220 + i * 150} 1920 ${330 + i * 125}" stroke="#8fd0ee" stroke-width="${10 - i}"/>`).join('')) + at(130, 100, `${avenir}font-weight:600;font-size:140px;color:#fff`, 'Nine metres')]]],
  ['22 Timetable - Ana Ruiz', 'pptx', [['#f5d547', at(120, 90, `${helv}font-weight:700;font-size:360px;letter-spacing:-14px;color:#10131a`, '06:10') + at(130, 560, `${helv}font-weight:700;font-size:360px;letter-spacing:-14px;color:#10131a55`, '06:40')]]],
  ['23 Lunch', 'pdf', [['#b4502f', at(130, 330, `${futura}font-size:280px;color:#e9e2d3`, 'Lunch')]]],
  ['24 Rust - Ines Duarte', 'pptx', [['#c65a28', at(140, 130, `${courier}font-weight:700;font-size:210px;line-height:1;color:#1c1410`, 'Rust<br>is a<br>map')]]],
  ['25 Map - Kofi Mensah', 'pdf', [['#dfe9e4', svg('<path d="M0 760C300 640 420 860 760 700S1200 380 1920 520V1080H0Z" fill="#7fb3a4"/><path d="M260 330L880 560 1560 260" stroke="#d43b2a" stroke-width="16" stroke-dasharray="44 30"/>') + dot(260, 330, 40, '#d43b2a') + dot(880, 560, 40, '#d43b2a') + dot(1560, 260, 40, '#d43b2a') + at(130, 850, `${gill}font-weight:700;font-size:130px;color:#12332b`, 'Three stops')]]],
  ['26 Budget - Sofia Rossi', 'pptx', [['#fff', `<div style="position:absolute;left:1080px;top:190px;width:700px;height:700px;border-radius:50%;background:conic-gradient(#1d4a3f 0 46%,#b4502f 0 73%,#e9b44c 0 88%,#d9d4c8 0)"></div>` + at(130, 330, `${gill}font-weight:700;font-size:150px;line-height:1.05;color:#222`, 'Where the<br>money goes')]]],
  ['27 Lamps - David Cole', 'pdf', [['#0b0d12', dot(480, 560, 190, '#f5d547') + dot(1000, 560, 120, '#f5d54799') + dot(1370, 560, 70, '#f5d54755') + at(150, 110, `${helv}font-weight:700;font-size:130px;color:#fff`, 'Three lamps')]]],
  ['28 Winter - Nora Lind', 'pptx', [['#e8eef3', at(130, 610, `${didot}font-size:330px;color:#24384a`, 'Winter') + svg('<path d="M0 470H1920" stroke="#24384a" stroke-width="5"/>')]]],
  ['29 Workshops', 'pdf', [['#1d4a3f', at(130, 130, `${futura}font-size:130px;color:#f3c9b8`, 'Workshops') + at(130, 400, `${futura}font-size:92px;line-height:1.6;color:#e9e2d3`, 'Knots, room 2<br>Charts, room 5<br>Paint, pier 4')]]],
  ['30 Questions', 'pdf', [['#e9e2d3', at(690, -60, `${georgia}font-size:1100px;line-height:1;color:#b4502f`, '?')]]],
  ['31 Thanks - Emma Larsen', 'pptx', [['#d43b2a', at(130, 280, `${futura}font-size:220px;line-height:1;color:#fff3e4`, 'Go home<br>by boat')]]],
  ['32 Black', 'pdf', [['#000', '']]]
];
const notes = 'Wait for the room to settle.\nTell them about the horn.\nThen the next slide.';

async function renderSlides(folder, decks = show) {
  fs.mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' }), result = {};
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    for (const [name, , slides] of decks) for (const [i, [bg, body]] of slides.entries()) {
      await page.setContent(`<body style="margin:0;width:1920px;height:1080px;overflow:hidden;position:relative;background:${bg}">${body}</body>`, { waitUntil: 'load' });
      const file = path.join(folder, `${name}-${i + 1}.png`); await page.screenshot({ path: file }); (result[name] ||= []).push(file);
    }
  } finally { await browser.close(); }
  // A title card is followed by itself, so that every sample has at least two slides.
  for (const files of Object.values(result)) if (files.length === 1) files.push(files[0]);
  return result;
}
async function generate(folder, decks = show) {
  const slides = await renderSlides(path.join(folder, 'slides'), decks), files = [];
  for (const [name, kind] of decks) {
    const file = path.join(folder, `${name}.${kind}`);
    if (kind === 'pdf') {
      const pdf = await PDFDocument.create();
      for (const png of slides[name]) pdf.addPage([1920, 1080]).drawImage(await pdf.embedPng(fs.readFileSync(png)), { x: 0, y: 0, width: 1920, height: 1080 });
      fs.writeFileSync(file, await pdf.save());
    } else {
      const deck = new PptxGenJS(); deck.layout = 'LAYOUT_WIDE'; deck.author = 'StageDeck'; deck.subject = 'Sample file';
      for (const png of slides[name]) { const slide = deck.addSlide(); slide.addImage({ path: png, x: 0, y: 0, w: 13.333, h: 7.5 }); slide.addNotes(notes); }
      await deck.writeFile({ fileName: file });
      // PowerPoint saves a preview picture inside the file; StageDeck reads it for the grid.
      const extra = path.join(folder, 'extra'); fs.mkdirSync(path.join(extra, 'docProps'), { recursive: true });
      await sharp(slides[name][0]).resize(960).jpeg({ quality: 90 }).toFile(path.join(extra, 'docProps/thumbnail.jpeg'));
      execFileSync('zip', ['-q', file, 'docProps/thumbnail.jpeg'], { cwd: extra });
    }
    files.push(file);
  }
  return { files, slides };
}
module.exports = { show, more, generate, renderSlides };
if (require.main === module) renderSlides(process.argv[2]).then(() => console.log('ok'));
