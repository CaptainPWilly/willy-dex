'use strict';
const source='https://willy-dex-discord.rustic-waterfall.workers.dev/pvp.json';
const $=id=>document.getElementById(id);
const pick=$('week'),status=$('status'),table=$('board'),rows=$('rows');
const dateFmt=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const captureFmt=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Los_Angeles'});
const countFmt=new Intl.NumberFormat('en-US');
const isDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const label=key=>{const start=new Date(key),end=new Date(start);end.setUTCDate(end.getUTCDate()+6);return dateFmt.format(start)+' – '+dateFmt.format(end);};
const validEntry=e=>e&&Number.isSafeInteger(e.rank)&&e.rank>0&&Number.isSafeInteger(e.kills)&&e.kills>=0&&typeof e.name==='string'&&e.name.trim()&&(!e.tag||typeof e.tag==='string');
let archive=[],savedOnly=false;
function cell(el,tag,className,value){const c=document.createElement(tag);c.className=className;c.textContent=value;el.append(c);return c;}
function render(){
 const selected=archive.find(s=>s.weekStart===pick.value);
 if(!selected)return;
 const count=selected.entries.length,frag=document.createDocumentFragment();
 for(const item of selected.entries.slice().sort((a,b)=>a.rank-b.rank)){
  const row=document.createElement('tr');
  cell(row,'td','rank','#'+item.rank);
  const pirate=cell(row,'th','pirate',item.name);pirate.scope='row';
  if(item.tag){const tag=document.createElement('span');tag.className='tag';tag.textContent='['+item.tag+']';pirate.prepend(tag,document.createTextNode(' '));}
  cell(row,'td','kills',countFmt.format(item.kills));
  frag.append(row);
 }
 rows.replaceChildren(frag);
 table.hidden=!count;
 table.caption.textContent='PvP leaderboard for '+label(selected.weekStart);
 const date=Number.isFinite(Date.parse(selected.capturedAt))?' · Recorded '+captureFmt.format(new Date(selected.capturedAt))+' Pacific':'';
 status.textContent=countFmt.format(count)+(count===1?' pirate':' pirates')+' ranked'+date+(savedOnly?' · Showing the saved snapshot':'');
}
async function fetchArchive(url){
 const res=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(5500)});
 if(!res.ok)throw Error('Unavailable');
 const body=await res.json();
 if(body?.version!==1||!Array.isArray(body.snapshots)||!body.snapshots.every(s=>s&&isDate(s.weekStart)&&Array.isArray(s.entries)&&s.entries.every(validEntry)))throw Error('Unexpected snapshot data');
 return body.snapshots;
}
async function load(){
 try{
  const local=await fetchArchive('pvp-snapshots.json').catch(()=>[]);
  const remote=await fetchArchive(source).catch(()=>{savedOnly=true;return [];});
  const all=new Map([...local,...remote].map(s=>[s.weekStart,s]));
  archive=[...all.values()].sort((a,b)=>b.weekStart.localeCompare(a.weekStart));
  if(!archive.length){status.textContent=savedOnly?'The PvP archive is unavailable right now.':'No PvP snapshots have been uploaded yet.';return;}
  pick.replaceChildren(...archive.map(s=>new Option(label(s.weekStart),s.weekStart)));
  const requested=new URL(location.href).searchParams.get('week');
  if(archive.some(s=>s.weekStart===requested))pick.value=requested;
  $('toolbar').hidden=false;
  render();
 }catch{status.textContent='The PvP archive is unavailable right now.';}
}
pick.addEventListener('change',()=>{
 const url=new URL(location.href);url.searchParams.set('week',pick.value);history.replaceState(null,'',url);render();
});
load();
