// Generated public demo decks and PDF, shared by the screenshot and demo-video capture.
const fs = require('node:fs');
const path = require('node:path');
const PptxGenJS = require('pptxgenjs');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

const files = [
  ['01 Welcome','WELCOME','SUMMIT / MAIN STAGE','25409E','C6DEFF'],
  ['02 Opening keynote','THE OPENING KEYNOTE','SUMMIT / MAIN STAGE','432972','EBD6FF'],
  ['03 Product demo','PRODUCT DEMO','SUMMIT / LIVE DEMO','124846','B9F6DC'],
  ['04 Panel discussion','PANEL DISCUSSION','SUMMIT / AUDITORIUM','74293F','FFCDD1'],
  ['05 Event agenda','EVENT AGENDA','SUMMIT / PROGRAM','202D56','D0DAFF'],
  ['06 Closing remarks','CLOSING REMARKS','SUMMIT / MAIN STAGE','50331C','FFE0AB']
];
async function generate(temporary){
  const paths=[];
  for (const [name,title,tag,bg,fg] of files) {
    if (name.startsWith('05')) {
      const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.HelveticaBold);
      for(let i=1;i<=3;i++){
        const page=pdf.addPage([1280,720]);
        page.drawRectangle({x:0,y:0,width:1280,height:720,color:rgb(.12,.17,.34)});
        page.drawText(tag,{x:76,y:610,size:22,font,color:rgb(.61,.70,.93)});
        page.drawText(i===1?title:'SESSION '+i,{x:76,y:352,size:74,font,color:rgb(.82,.86,1)});
        page.drawText('MAIN STAGE  /  0'+i,{x:80,y:140,size:23,font,color:rgb(.61,.70,.93)});
      }
      const file=path.join(temporary,name+'.pdf');fs.writeFileSync(file,await pdf.save());paths.push(file);continue;
    }
    const deck=new PptxGenJS();deck.layout='LAYOUT_WIDE';deck.author='StageDeck';deck.subject='Public demo, generated sample';
    for(let i=1;i<=3;i++){
      const slide=deck.addSlide();slide.background={color:bg};
      slide.addText(tag,{x:.8,y:.9,w:11,h:.6,color:fg,fontSize:16,charSpacing:2});
      slide.addText(i===1?title:'NEXT SESSION / 0'+i,{x:.8,y:2.8,w:12,h:1.1,color:fg,fontSize:43,bold:true});
      slide.addText('STAGEDECK DEMO  /  0'+i,{x:.8,y:5.9,w:11,h:.5,color:fg,fontSize:16});
      slide.addNotes('Introduce the speaker and thank the audience.\nLeave a pause before advancing to the next slide.');
    }
    const file=path.join(temporary,name+'.pptx');await deck.writeFile({fileName:file});paths.push(file);
  }
  return paths;
}
module.exports = { files, generate };
