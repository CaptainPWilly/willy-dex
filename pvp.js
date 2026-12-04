'use strict';
const source='https://willy-dex-discord.rustic-waterfall.workers.dev/pvp.json?v=2';
const $=id=>document.getElementById(id);
const pick=$('archive'),status=$('status'),table=$('board'),rows=$('rows');
const shortDate=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const monthDate=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
const captureFmt=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Los_Angeles'});
const localDate=new Intl.DateTimeFormat('en-US',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'America/Los_Angeles'});
const countFmt=new Intl.NumberFormat('en-US');
const isDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const validEntry=e=>e&&Number.isSafeInteger(e.rank)&&e.rank>0&&Number.isSafeInteger(e.kills)&&e.kills>=0&&typeof e.name==='string'&&e.name.trim()&&(!e.tag||typeof e.tag==='string');
const types=['weekly','monthly'];
let type=new URL(location.href).searchParams.get('period')==='monthly'?'monthly':'weekly';
let data=[],confirmed=false;
function currentPeriod(){
 const p=Object.fromEntries(localDate.formatToParts(new Date()).map(({type,value})=>[type,value]));
 if(type==='monthly')return p.year+'-'+p.month+'-01';
 const day=new Date(p.year+'-'+p.month+'-'+p.day);
 day.setUTCDate(day.getUTCDate()-(day.getUTCDay()+6)%7);
 return day.toISOString().slice(0,10);
}
function label(key){
 const start=new Date(key);
 if(type==='monthly')return monthDate.format(start);
 const end=new Date(start);end.setUTCDate(end.getUTCDate()+6);
 return shortDate.format(start)+' – '+shortDate.format(end);
}
function cell(el,tag,className,value){const c=document.createElement(tag);c.className=className;c.textContent=value;el.append(c);return c;}
function render(){
 const selected=data.find(s=>s.period===type&&s.periodStart===pick.value);
 rows.replaceChildren();
 table.hidden=!selected?.entries.length;
 if(!selected){status.textContent='No '+type+' snapshot for '+label(pick.value)+' yet.';return;}
 const count=selected.entries.length,frag=document.createDocumentFragment();
 for(const item of selected.entries.slice().sort((a,b)=>a.rank-b.rank)){
  const row=document.createElement('tr');
  cell(row,'td','rank','#'+item.rank);
  const pirate=cell(row,'th','pirate',item.name);pirate.scope='row';
  if(item.tag){const tag=document.createElement('span');tag.className='tag';tag.textContent='['+item.tag+']';pirate.prepend(tag,document.createTextNode(' '));}
  cell(row,'td','kills',countFmt.format(item.kills));
  frag.append(row);
 }
 rows.append(frag);
 table.caption.textContent='PvP leaderboard for '+label(selected.periodStart);
 const date=Number.isFinite(Date.parse(selected.capturedAt))?' · Recorded '+captureFmt.format(new Date(selected.capturedAt))+' Pacific':'';
 status.textContent=countFmt.format(count)+(count===1?' pirate':' pirates')+' ranked'+date;
}
function build(preferred){
 const current=currentPeriod(),keys=[current,...data.filter(s=>s.period===type&&s.periodStart<current).map(s=>s.periodStart).sort().reverse()];
 for(const t of types)$(t).setAttribute('aria-pressed',String(t===type));
 pick.replaceChildren(...keys.map(s=>new Option((s===current?'Current · ':'')+label(s),s)));
 if(keys.includes(preferred))pick.value=preferred;
 $('toolbar').hidden=false;
 render();
}
async function fetchArchive(url){
 const res=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(5500)});
 if(!res.ok)throw Error('Unavailable');
 const body=await res.json();
 if(body?.version!==2||!Array.isArray(body.snapshots)||!body.snapshots.every(s=>s&&types.includes(s.period)&&isDate(s.periodStart)&&Array.isArray(s.entries)&&s.entries.every(validEntry)))throw Error('Unexpected snapshot data');
 return body.snapshots;
}
function writeUrl(){
 const u=new URL(location.href);u.searchParams.set('period',type);u.searchParams.set('start',pick.value);u.searchParams.delete('week');history.replaceState(null,'',u);
}
for(const t of types)$(t).addEventListener('click',()=>{if(t===type)return;type=t;build();writeUrl();});
pick.addEventListener('change',()=>{render();writeUrl();});
const initial=new URL(location.href);
const preferred=initial.searchParams.get('start')??initial.searchParams.get('week');
const local=fetchArchive('pvp-snapshots.json?v=2').catch(()=>[]);
const remote=fetchArchive(source).catch(()=>null);
local.then(list=>{if(!confirmed){data=list;build(preferred);}});
Promise.all([local,remote]).then(([saved,live])=>{
 if(!live)return;
 confirmed=true;data=[...new Map([...saved,...live].map(s=>[s.period+':'+s.periodStart,s])).values()];const u=new URL(location.href);build(u.searchParams.get('start')??u.searchParams.get('week'));
});
