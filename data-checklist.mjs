const endpoint='https://api.github.com/repos/CaptainPWilly/willy-dex/';
const discord='https://discord.com/channels/968773413252497429';
const statsUrl='https://willy-dex-discord.rustic-waterfall.workers.dev/stats.json';
const cachePrefix='willy-dex:checklist:dates:v1';
const hour=3600000;
const labels={fresh:'Fresh',due:'Due soon',overdue:'Overdue',unknown:'No upload recorded',verify:'Needs verification',archive:'Archived'};
const fmt=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Los_Angeles',timeZoneName:'short'});
const review=(title,instructions)=>'https://github.com/CaptainPWilly/willy-dex/issues/new?'+new URLSearchParams({title:title+' update',body:'Dataset: '+title+'\n\n'+instructions+'\n\nReview required. This issue does not publish the data automatically.'});
const row=(id,title,group,view,config)=>({id,title,group,view,...config});
export const catalog=[
 row('wars','Current Wars','Active snapshots','wars.html',{path:'wars.json',due:24,stale:48,command:'/dex war-upload dataset:Current Wars',alt:['Web import','war-tools.html#raw']}),
 row('glb','Global Leaderboard','Active snapshots','glb.html',{path:'glb.json',due:24,stale:48,command:'/dex glb-upload',commandNote:'Requires the GLB uploader upgrade.',review:'Paste the complete Top 50 with all guild names, ranks and GXP.'}),
 row('roster','Guild Roster & Cards','Active snapshots','index.html',{path:'cards.json',due:24,stale:72,review:'Paste the entire current roster with levels and roles. Say whether the list is complete.'}),
 row('player','Player Kills','Active snapshots','leaderboards.html?stat=player',{metric:'player',due:24,stale:48,command:'/dex upload-stats stat:Player Kills'}),
 row('npc','NPC Kills','Active snapshots','leaderboards.html?stat=npc',{metric:'npc',due:24,stale:48,command:'/dex upload-stats stat:NPC Kills'}),
 row('steps','Steps','Active snapshots','leaderboards.html?stat=steps',{metric:'steps',due:24,stale:48,command:'/dex upload-stats stat:Steps'}),
 row('victories','Victory History','Periodic updates','war-tools.html#history',{path:'war-victories.json',due:168,stale:336,command:'/dex war-upload dataset:Victory History'}),
 row('bank','Guild Bank','Periodic updates','guild-bank.html',{path:'guild-bank.json',due:168,stale:336,review:'Paste guild bank deposit notices. Preserve matching repeated entries if they are separate deposits.'}),
 row('careers','Pirate Careers','Periodic updates','pirate-careers.html',{commandNote:'Includes roster membership syncs.',path:'pirate-careers.json',due:168,stale:336,review:'Paste join, leave or removal notices and say which type each batch covers.'}),
 row('alliances','Alliances','Periodic updates','alliances.html',{path:'alliances.json',due:336,stale:744,review:'Paste the complete active alliance list: guild, listed pirate, and Since line.'}),
 row('pnn','PNN Catalog','Reference and archive','pnn.html',{path:'pnn.json',noCadence:true,review:'Link the published PNN video or channel update.'}),
 row('tags','Public Tag Catalog','Reference and archive','smmo-tags.html',{path:'smmo-tags.json',noCadence:true,review:'Describe the public tag catalog change. Personal tags saved on your device aren’t part of this catalog.'}),
 row('pvp-old','Previous PvP Archive','Reference and archive','pvp.html',{path:'pvp-snapshots.json',archived:true}),
];
export function quality(item,stamp,now=Date.now(),unverified=false){
 if(unverified)return 'verify';
 if(item.archived)return 'archive';
 if(!Number.isFinite(stamp))return 'unknown';
 const age=(now-stamp)/hour;
 if(age<-.08)return 'verify';
 if(item.noCadence)return 'archive';
 return age>=item.stale?'overdue':age>=item.due?'due':'fresh';
}
const parse=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(s)?Date.parse(s):NaN;
const request=(url)=>fetch(url,{signal:AbortSignal.timeout(7500)}).then(r=>{if(!r.ok)throw Error('Unavailable');return r.json();});
const safeCache=()=>{
 try{return JSON.parse(localStorage.getItem(cachePrefix)||'null')||{};}catch{return {};}
};
function remember(x){try{localStorage.setItem(cachePrefix,JSON.stringify(x));}catch{}}

export async function getRepositoryTimes(fetchJson=request,archive={},cached={}){
 const original={...archive,...cached};
 let tree;
 try{
  const result=await fetchJson(endpoint+'git/trees/main');
  if(!Array.isArray(result?.tree)||!belief(result.sha))throw Error('Invalid tree');
  tree=result;
 }catch{return {files:original,unverified:new Set(catalog.filter(x=>x.path).map(x=>x.path))};}
 const seen=new Map(tree.tree.filter(x=>x.type==='blob'&&belief(x.sha)).map(x=>[x.path,x.sha]));
 const files={...original},unverified=new Set();
 await Promise.all([...new Set(catalog.filter(x=>x.path).map(x=>x.path))].map(async path=>{
  const blob=seen.get(path);
  if(!blob){unverified.add(path);return;}
  if(original[path]?.blob===blob&&Number.isFinite(parse(original[path]?.at)))return;
  try{
   const q=new URLSearchParams({path,per_page:'1',sha:tree.sha});
   const history=await fetchJson(endpoint+'commits?'+q);
   const first=Array.isArray(history)?history[0]:null;
   const at=first?.commit?.committer?.date;
   if(!Number.isFinite(parse(at)))throw Error('No commit time');
   files[path]={blob,at,commit:belief(first.sha)?first.sha:null};
  }catch{unverified.add(path);}
 }));
 return {files,unverified};
}
function belief(s){return typeof s==='string'&&/^[0-9a-f]{40}$/.test(s);}
export function metricUpload(metric,live,seed){
 const all=live?.version===1?live.boards?.[metric]?.all:null;
 const initial=seed?.version===1&&Array.isArray(seed.snapshots)?seed.snapshots.find(x=>x.metric===metric):null;
 const observed=all?.status==='ready'&&Number.isSafeInteger(all.latestAt)?all.latestAt:null;
 if(observed!==null)return {at:observed,source:observed===initial?.ts?'Initial sheet received':'Discord upload',unverified:false};
 if(Number.isSafeInteger(initial?.ts))return {at:initial.ts,source:'Initial sheet received',unverified:!live};
 return {at:NaN,source:'Discord upload',unverified:!live};
}
if(typeof document!=='undefined'){
 const el=id=>document.getElementById(id);
 const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const href=(text,url,cls)=>{const a=make('a',cls,text);a.href=url;return a;};
 let rows=[],loading=false;
 function buildRow(item){
  const r=make('article','desk-row');r.dataset.state=item.state;
  const left=make('div'),heading=make('h3');heading.append(href(item.title,item.view));left.append(heading,make('span','tag-state',item.noCadence&&item.state==='archive'?'As needed':labels[item.state]));
  const middle=make('div');
  if(Number.isFinite(item.at)){
   const time=make('time',null,fmt.format(new Date(item.at)));time.dateTime=new Date(item.at).toISOString();middle.append(time);
   middle.append(make('span','desk-detail',(item.state==='verify'?'Last verified · ':'')+item.source));
  }else middle.append(make('span','no-time','No verified upload time'));
  const actions=make('div','desk-links');
  if(item.command){
   const copy=make('button',null,'Copy command');copy.type='button';
   copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(item.command);copy.textContent='Copied';el('copy-status').textContent='Copied '+item.command;setTimeout(()=>{if(copy.isConnected)copy.textContent='Copy command';},1500);}
    catch{el('copy-status').textContent='Could not copy. Select the command text on the row.';}
   };
   actions.append(copy,href('Open Discord',discord,'action'),make('code','desk-command',item.command));
  }
  if(item.alt)actions.append(href(item.alt[0],item.alt[1],'action'));
  if(item.review)actions.append(href('Submit for review',review(item.title,item.review),'action'));
  if(item.commandNote)actions.append(make('span','desk-note',item.commandNote));
  if(item.archived)actions.append(make('span','desk-note','Read-only archive'));
  r.append(left,middle,actions);
  return r;
 }
 function render(){
  const only=el('attention').checked,container=el('checklist'),visible=rows.filter(x=>!only||!['fresh','archive'].includes(x.state));container.replaceChildren();
  if(!visible.length){container.append(make('p','desk-empty',only?'Nothing needs attention.':'Checking sources…'));return;}
  for(const group of [...new Set(visible.map(x=>x.group))]){
   const sec=make('section','desk-section'),list=make('div','desk-rows');
   sec.append(make('h2',null,group),list);
   for(const x of visible.filter(x=>x.group===group))list.append(buildRow(x));
   container.append(sec);
  }
 }
 async function refresh(){
  if(loading)return;loading=true;el('refresh').disabled=true;el('checklist').setAttribute('aria-busy','true');el('checked').textContent='Checking the Dex sources…';
  const optional=path=>request(path).catch(()=>null);
  try{
   const [original,live,baseline]=await Promise.all([optional('upload-time-seed.json'),optional(statsUrl),optional('leaderboards-baseline.json')]);
   const repo=await getRepositoryTimes(request,original?.version===1?original.files:{},safeCache());
   remember(repo.files);
   const now=Date.now();
   rows=catalog.map(x=>{
    const st=x.metric?metricUpload(x.metric,live,baseline):{at:parse(repo.files[x.path]?.at),source:'Willy Dex upload (commit)',unverified:repo.unverified.has(x.path)};
    return {...x,...st,state:quality(x,st.at,now,st.unverified)};
   });
   const attention=rows.filter(x=>!['fresh','archive'].includes(x.state)).length;
   el('checked').textContent=attention+' of '+rows.length+' need attention · Checked '+fmt.format(new Date(now));
   render();
  }catch{el('checked').textContent='Could not check the Dex sources. Try again.';}
  finally{loading=false;el('refresh').disabled=false;el('checklist').setAttribute('aria-busy','false');}
 }
 el('attention').onchange=render;el('refresh').onclick=refresh;refresh();
}
