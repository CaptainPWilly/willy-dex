(() => {
 const api='https://willy-dex-discord.rustic-waterfall.workers.dev/stats.json';
 const metrics={npc:'NPC Kills',player:'Player Kills',steps:'Steps'};
 const periods={weekly:'Weekly',monthly:'Monthly',all:'All-Time'};
 const q=new URLSearchParams(location.search);
 const format=new Intl.NumberFormat('en-US');
 let metric=Object.hasOwn(metrics,q.get('stat'))?q.get('stat'):'player';
 let period=Object.hasOwn(periods,q.get('period'))?q.get('period'):'all';
 let data=null,error=false;
 const el=id=>document.getElementById(id);
 const statButtons=[...document.querySelectorAll('[data-stat]')];
 const periodButtons=[...document.querySelectorAll('[data-period]')];
 const states={'no-upload':'No all-time upload yet.','no-period-upload':'No all-time upload this period yet.','need-two':'Waiting for a second all-time upload in this period.','no-comparable':'No comparable pirates in the first and latest uploads.'};
 const date=(ms,zone)=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short',timeZone:zone}).format(ms);
 function render(){
  statButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.stat===metric)));
  periodButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.period===period)));
  el('board-title').textContent=metrics[metric]+' · '+periods[period];
  el('score-label').textContent=(metric==='steps'?'Steps':'Kills')+(period==='all'?'':' gained');
  const board=data?.boards?.[metric]?.[period];
  const status=el('board-status');
  const table=el('board-table'),rows=el('board-rows');
  table.hidden=true;rows.replaceChildren();
  if(!board){status.textContent=error?'Live rankings aren’t available yet. The previous PvP archive is still available below.':'Loading leaderboard…';return;}
  const note=states[board.status];
  const zone=data.config.timeZone;
  const measure=board.baselineAt&&board.latestAt>board.baselineAt
    ? 'Measured '+date(board.baselineAt,zone)+' to '+date(board.latestAt,zone)+(board.baselineAt>board.periodStart?' · Partial period':'')
    : board.latestAt?'Last upload '+date(board.latestAt,zone):'';
  const missing=board.unmatched+board.baselineOnly+board.decreased;
  status.textContent=[note,measure,missing?missing+' not comparable across uploads.':''].filter(Boolean).join(' · ');
  if(board.status!=='ready'||!Array.isArray(board.entries)||!board.entries.length)return;
  const fragment=document.createDocumentFragment();
  for(const entry of board.entries){
   const tr=document.createElement('tr');
   const rank=tr.insertCell(),name=tr.insertCell(),total=tr.insertCell();
   rank.textContent='#'+entry.rank;
   if(entry.tag){const tag=document.createElement('span');tag.className='tag';tag.textContent='['+entry.tag+']';name.append(tag);}
   name.append(document.createTextNode(entry.name));
   total.textContent=format.format(entry.total);
   fragment.append(tr);
  }
  rows.append(fragment);table.hidden=false;
 }
 function go(){q.set('stat',metric);q.set('period',period);history.replaceState(null,'','?'+q);render();}
 statButtons.forEach(b=>b.addEventListener('click',()=>{metric=b.dataset.stat;go();}));
 periodButtons.forEach(b=>b.addEventListener('click',()=>{period=b.dataset.period;go();}));
 render();
 fetch(api,{signal:AbortSignal.timeout(6000)}).then(r=>{if(!r.ok)throw Error('Unavailable');return r.json();})
   .then(result=>{if(result.version!==1||!result.config||!result.boards)throw Error('Invalid data');data=result;render();})
   .catch(()=>{error=true;render();});
})();
