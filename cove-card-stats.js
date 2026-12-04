(() => {
 'use strict';
 const labels={player:'Player Kills',npc:'NPC Kills',steps:'Steps'};
 const keys=Object.keys(labels);
 const key=name=>String(name??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
 const fmt=new Intl.NumberFormat('en-US');
 const formatDate=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'America/Los_Angeles'});
 const requested=(path)=>fetch(path,{signal:AbortSignal.timeout(4500)}).then(r=>{if(!r.ok)throw Error('Unavailable');return r.json();}).catch(()=>null);
 let data={},pending=null,lastAttempt=null;
 function index(live,seed){
  return Object.fromEntries(keys.map(stat=>{
   const current=live?.version===1?live?.boards?.[stat]?.all:null;
   const initial=seed?.version===1&&Array.isArray(seed.snapshots)?seed.snapshots.find(s=>s.metric===stat):null;
   const src=current?.status==='ready'&&Array.isArray(current.entries)?current:initial;
   const ts=src?.latestAt??src?.ts;
   const counts=new Map(),ambiguous=new Set();
   for(const row of Array.isArray(src?.entries)?src.entries:[]){
    const name=key(row?.name);
    if(!name||!Number.isSafeInteger(row?.total)||row.total<0)continue;
    if(counts.has(name))ambiguous.add(name);
    counts.set(name,row.total);
   }
   for(const name of ambiguous)counts.delete(name);
   return [stat,{counts,capturedAt:Number.isSafeInteger(ts)&&ts>0&&ts<8.64e15?new Date(ts).toISOString():null}];
  }));
 }
 function load(){
  if(pending)return pending;
  if(lastAttempt!==null&&Date.now()-lastAttempt<45000)return Promise.resolve(true);
  pending=Promise.all([requested('https://willy-dex-discord.rustic-waterfall.workers.dev/stats.json'),requested('leaderboards-baseline.json')])
   .then(([live,seed])=>{lastAttempt=Date.now();data=index(live,seed);return true;})
   .finally(()=>{pending=null;});
  return pending;
 }
 function forCard(c){
  const name=key(c?.name);
  if(!name||name==='???')return null;
  return Object.fromEntries(keys.map(stat=>{
   const row=data[stat];
   const total=row?.counts.get(name)??null;
   return [stat,{total,capturedAt:total===null?null:row?.capturedAt??null}];
  }));
 }
 function markup(c){
  const stats=forCard(c);
  if(!stats)return '';
  const values=keys.map(stat=>{
   const item=stats[stat],stamp=item.capturedAt,displayed=item.total===null?'—':fmt.format(item.total);
   return '<div class="cove-card-stat"><a href="leaderboards.html?stat='+stat+'&amp;period=all">'+labels[stat]+'</a><strong'+(item.total===null?' aria-label="Not recorded"':'')+'>'+displayed+'</strong>'+
    (stamp?'<time datetime="'+stamp+'" title="'+stamp+'">'+formatDate.format(new Date(stamp))+'</time>':'')+'</div>';
  }).join('');
  const foot=lastAttempt===null?'Loading totals…':keys.every(stat=>stats[stat].total===null)?'No totals recorded for this pirate.':'';
  return '<div class="back-record cove-card-stats" aria-label="All-time Cove leaderboard totals"><div class="back-record-label">COVE STATS · ALL-TIME</div><div class="cove-card-stats-grid">'+values+'</div>'+(foot?'<span class="cove-stats-status">'+foot+'</span>':'')+'</div>';
 }
 window.willyCoveCardStats={load,forCard,markup};
})();
