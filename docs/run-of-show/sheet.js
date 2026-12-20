'use strict';
const byId = id => document.getElementById(id);
const list = byId('rows');
const start = byId('start');
const colors = ['#8aa8ff','#62d4bd','#f4b870','#c49af0','#ee9dba','#89cedc'];
let rows = [
  {min:5, name:'Room open', file:'Welcome.pdf', cue:'Hold for host'},
  {min:20, name:'Maya · Keynote', file:'Maya-v3.pptx', cue:'GO on “Welcome”'},
  {min:3, name:'Changeover', file:'Break.pdf', cue:'Pass mic 2 to Alex'},
  {min:12, name:'Alex · Demo', file:'Alex-final.pdf', cue:'Verify first slide'},
  {min:5, name:'Audience Q&A', file:'Questions.pdf', cue:'Mic in aisle'}
].map((r,i)=>({...r, color:colors[i]}));
const blank = () => ({min:5,name:'',file:'',cue:'',color:colors[rows.length%colors.length]});
const pad = n => String(n).padStart(2,'0');
function clock(minutes) {
  const day = Math.floor(minutes/1440);
  return pad(Math.floor(minutes / 60)%24) + ':' + pad(minutes % 60) + (day ? ' +' + day : '');
}
const headers = ['Start','Min','Speaker / segment','File / screen','Operator cue'];
const historyStack = [];
function snapshot() {
  return JSON.stringify({rows,time:start.value,title:byId('event').value});
}
function remember(value) {
  if (historyStack.at(-1) !== value) historyStack.push(value);
  if (historyStack.length > 80) historyStack.shift();
  byId('undo').disabled = false;
}
function refresh() {
  const valid = !document.querySelector('input:invalid');
  byId('save').disabled = byId('print').disabled = !valid;
  const minutes = Math.floor(start.valueAsNumber/60000);
  let total = 0;
  byId('bar').replaceChildren();
  rows.forEach((r,i)=>{
    list.children[i].querySelector('.time').textContent = valid ? clock(minutes+total) : '—';
    total += Number(r.min);
    const mark = document.createElement('div');
    mark.style.flexGrow = Number(r.min) || 0;
    mark.style.setProperty('--tint',r.color);
    byId('bar').append(mark);
  });
  byId('finish').textContent = valid ? clock(minutes+total) : '—';
  byId('total').textContent = valid ? (total>=60 ? Math.floor(total/60)+'h ' : '') + (total%60)+'m' : '—';
  byId('hint').textContent = !valid ? 'Set a start time and enter 1–1440 whole minutes per cue.' :
    rows.length + (rows.length===1 ? ' cue' : ' cues') + (minutes + total >=1440 ? ' · +1 means the next day' : '');
}
function render() {
  list.replaceChildren();
  rows.forEach((r,i)=>{
    const item = byId('entry').content.firstElementChild.cloneNode(true);
    item.style.setProperty('--tint',r.color);
    item.querySelectorAll('input').forEach(input=>{
      const key = input.dataset.key;
      input.value = r[key];
      input.title = String(r[key]);
      input.setAttribute('aria-label',input.previousElementSibling.textContent+', cue '+(i+1));
      input.addEventListener('input',()=>{r[key]=input.value;input.title=input.value;refresh()});
    });
    item.querySelectorAll('button').forEach(b=>{
      const action = b.dataset.do;
      b.disabled = (action==='up' && i===0) || (action==='down' && i===rows.length-1);
      b.setAttribute('aria-label',b.title+', row '+(i+1));
      b.onclick = ()=>{
        remember(snapshot());
        const [moved] = rows.splice(i,1);
        let pos = i;
        if(action==='remove'){
          if(!rows.length) rows.push(blank());
          pos=Math.min(i,rows.length-1);
        }else{
          pos=i+(action==='up' ? -1 : 1);
          rows.splice(pos,0,moved);
        }
        render();
        list.children[pos].querySelector('input[data-key="name"]').focus();
      };
    });
    list.append(item);
  });
  refresh();
}
// One undo step per edit or move. Keep the schedule in memory only.
let before, editing;
document.addEventListener('focusin',e=>{
  if(e.target.tagName==='INPUT'){before=snapshot();editing=e.target}
});
document.addEventListener('beforeinput',e=>{
  if(e.target===editing && before){remember(before);before=null}
});
document.addEventListener('input',e=>{
  if(e.target===editing && before){remember(before);before=null}
});
start.oninput = refresh;
byId('add').onclick = ()=>{
  remember(snapshot());
  rows.push(blank());
  render();
  list.lastElementChild.querySelector('[data-key="name"]').focus();
};
byId('clear').onclick = ()=>{
  remember(snapshot());
  rows = [];
  rows.push(blank());
  byId('event').value='';
  render();
  byId('event').focus();
};
byId('undo').onclick = ()=>{
  if(!historyStack.length) return;
  const last=JSON.parse(historyStack.pop());
  rows=last.rows;
  start.value=last.time;
  byId('event').value=last.title;
  byId('undo').disabled = !historyStack.length;
  render();
};
function entries() {
  return rows.map((r,i)=>[list.children[i].querySelector('.time').textContent,r.min,r.name,r.file,r.cue]);
}
const showName = ()=>byId('event').value.trim() || 'Run of show';
function quote(v) {
  const s=String(v);
  const safe=/^[\s\u0000-\u001f]*[=+@\-＝＋－＠]/u.test(s) ? "'" + s : s;
  return '"' + safe.replaceAll('"','""') + '"';
}
byId('save').onclick=()=>{
  const data=[['Event',...headers],...entries().map(r=>[showName(),...r])];
  const csv=data.map(row=>row.map(quote).join(',')).join('\r\n');
  const link=document.createElement('a');
  link.download='run-of-show.csv';
  link.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
};
function makePaper(){
  const paper=byId('paper');
  paper.replaceChildren();
  const add=(parent,tag,s='')=>{
    const el=document.createElement(tag);
    el.textContent=s;
    parent.append(el);
    return el;
  };
  add(paper,'h1',showName());
  if(document.querySelector('input:invalid')){
    add(paper,'p','Incomplete times. Check the start and minutes for each cue before printing.');
    return;
  }
  add(paper,'p','Crew copy  ·  '+start.value+' – '+byId('finish').textContent+'  ·  '+byId('total').textContent);
  const table=add(paper,'table');
  const head=add(add(table,'thead'),'tr');
  headers.forEach(s=>add(head,'th',s));
  const body=add(table,'tbody');
  for(const line of entries()){
    const tr=add(body,'tr');
    line.forEach(cell=>add(tr,'td',cell));
  }
}
window.addEventListener('beforeprint',makePaper);
byId('print').onclick=()=>{makePaper();window.print()};
render();
byId('hint').textContent='Edit the example or start blank.';
