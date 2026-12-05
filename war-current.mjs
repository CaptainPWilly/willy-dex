const cove='The Pirate Cove';
const num=new Intl.NumberFormat('en-US');
const nameKey=s=>String(s??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stamp=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Los_Angeles',timeZoneName:'short'});
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
const opponentOrder=(a,b)=>a.name.localeCompare(b.name,'en',{sensitivity:'base',numeric:true});
export function currentWarSnapshot(registry){
 const all=Array.isArray(registry?.snapshots)?registry.snapshots:[];
 const latest=all.reduce((selected,x)=>Array.isArray(x?.wars)&&Number.isFinite(Date.parse(x.capturedAt))&&(!selected||Date.parse(x.capturedAt)>=Date.parse(selected.capturedAt))?x:selected,null);
 if(!latest)return null;
 const threshold=Number.isSafeInteger(registry.threshold)&&registry.threshold>0?registry.threshold:1500;
 const activeWars=[],ended=[],seen=new Set();
 for(const w of latest.wars){
  const a=nameKey(w.guildA),b=nameKey(w.guildB),first=a===nameKey(cove);
  if(first===(b===nameKey(cove))||!['active','ended'].includes(w.status))continue;
  if(![w.killsA,w.killsB].every(x=>Number.isSafeInteger(x)&&x>=0))continue;
  if(w.warId&&seen.has(w.warId))continue;
  if(w.warId)seen.add(w.warId);
  const row={name:first?w.guildB:w.guildA,ours:first?w.killsA:w.killsB,theirs:first?w.killsB:w.killsA,ageText:w.ageText||''};
  const key=nameKey(row.name);
  if(!key)continue;
  if(w.status==='ended'){ended.push(row);continue;}
  activeWars.push({...row,remaining:Math.max(0,threshold-row.ours)});
 }
 activeWars.sort((a,b)=>a.remaining-b.remaining||opponentOrder(a,b));
 return {capturedAt:latest.capturedAt,threshold,activeWars,ended:ended.sort(opponentOrder),active:activeWars.length};
}
const score=row=>'<div class="war-score"><span>Cove <b>'+num.format(row.ours)+'</b></span><span>Opponent <b>'+num.format(row.theirs)+'</b></span></div>';
function activeMarkup(w,threshold){
 const age=w.ageText.replace(/^This war started\s*/i,'');
 const progress=w.remaining===0?'At threshold':num.format(w.remaining)+' to go';
 return '<article class="war-entry"><div class="war-entry-head"><h3>'+esc(w.name)+'</h3><span class="war-count">'+progress+'</span></div>'+
 score(w)+'<progress class="war-meter" max="'+threshold+'" value="'+Math.min(threshold,w.ours)+'" aria-label="Cove progress toward '+num.format(threshold)+' kills"></progress>'+
 (age?'<p class="war-note">Started '+esc(age)+'</p>':'')+'</article>';
}
function endedMarkup(row){
 const result=row.ours>row.theirs?'Win':row.ours<row.theirs?'Loss':'Tie';
 return '<article class="war-entry"><div class="war-entry-head"><h3>'+esc(row.name)+'</h3><span class="war-result '+result.toLowerCase()+'">'+result+'</span></div>'+score(row)+'<p class="war-note">'+esc(row.ageText.replace(/^This war ended\s*/i,'Ended '))+'</p></article>';
}
if(typeof document!=='undefined'){
 const el=id=>document.getElementById(id);
 const switchTab=()=>{
  const archive=['#history','#all-time'].includes(location.hash);
  el('current').hidden=archive;el('all-time').hidden=!archive;
  for(const a of document.querySelectorAll('.war-tabs a')){
   if((a.hash==='#all-time')===archive)a.setAttribute('aria-current','page');
   else a.removeAttribute('aria-current');
  }
 };
 switchTab();window.addEventListener('hashchange',switchTab);
 let model=null;
 const render=()=>{
  if(!model)return;
  const q=nameKey(el('war-search').value);
  const match=model.activeWars.filter(x=>nameKey(x.name).includes(q));
  el('war-list').innerHTML=match.map(x=>activeMarkup(x,model.threshold)).join('')||'<p class="war-secondary">'+(q?'No opponents match this search.':'No active Cove wars were in this snapshot.')+'</p>';
 };
 el('war-search').addEventListener('input',render);
 fetch('wars.json',{cache:'no-cache',signal:AbortSignal.timeout(7000)})
  .then(r=>{if(!r.ok)throw Error('Unavailable');return r.json();})
  .then(registry=>{
   model=currentWarSnapshot(registry);
   if(!model){el('war-summary').textContent='No Cove war snapshot available yet.';return;}
   el('war-summary').textContent=plural(model.active,'active war')+' · '+plural(model.ended.length,'finished war')+' · Captured '+stamp.format(new Date(model.capturedAt));
   el('war-ended').hidden=!model.ended.length;
   el('war-results').innerHTML=model.ended.map(endedMarkup).join('');
   render();
  })
  .catch(()=>{el('war-summary').textContent='Could not load the current war snapshot. Refresh to retry.';});
}
