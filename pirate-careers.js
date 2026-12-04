'use strict';
/* Pirate Careers: read-only, source-grounded historical intelligence. */
(()=>{
const $=id=>document.getElementById(id);
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const fmt=n=>Number(n).toLocaleString('en-US');
const norm=s=>String(s??'').normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g,' ');
const REFERENCE_DATE='2026-10-29';
const REFERENCE_MS=Date.parse(REFERENCE_DATE+'T12:00:00Z');
const noData='<div class="empty">No matching records. Adjust the search or filters.</div>';
const tone={joined:'join',left:'left',removed:'removed'};
let pirates=[],allEvents=[],archiveLatest=null,cardMap=new Map(),nameCards=new Map(),selected=null,priorFocus=null,registryLimit=50,eventLimit=40,alertTimer=0;
let state={query:'',filter:'all',sort:'joinOldest',pageSize:50,eventQuery:'',eventType:'all',eventPeriod:'all',eventSort:'newest'};

function dayOnly(str){
 const day=String(str||'').slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
 const time=Date.parse(day+'T12:00:00Z');
 return Number.isFinite(time)?day:null;
}
function dateLabel(raw){
 const day=dayOnly(raw);return day?new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'}).format(new Date(day+'T12:00:00Z')):'';
}
function ageDays(age){
 const match=String(age||'').match(/(\d+)\s+(minute|hour|day|week|month|year)s?\b/i);
 if(!match)return Infinity;
 const unit=match[2].toLowerCase();return Number(match[1])*({minute:1/1440,hour:1/24,day:1,week:7,month:30.44,year:365.25}[unit]);
}
function eventDistance(e){
 if(e.ageText){
  const reported=dayOnly(e.reportedOn)||REFERENCE_DATE;
  return ageDays(e.ageText)+(REFERENCE_MS-Date.parse(reported+'T12:00:00Z'))/86400000;
 }
 const day=dayOnly(e.day);return day?Math.max(0,(REFERENCE_MS-Date.parse(day+'T12:00:00Z'))/86400000):Infinity;
}
function eventDate(e){return dateLabel(e.day)||(e.ageText?e.ageText:'Date unknown')}
function eventPrecision(e){
 const asOf=dateLabel(e.reportedOn)||'Oct 29, 2026';
 if(dayOnly(e.day))return (e.precision.includes('estimated')?'Day recorded; exact minute estimated':'Calendar day recorded; time unconfirmed');
 return e.ageText?'Approximate as reported '+asOf:'Time unknown';
}
function eventsFor(p){
 const rows=[],add=(list,kind,field)=>{
  for(let i=0;i<list.length;i++){
   const original=list[i]||{};
   const observations=original.observations||[];
   const latest=observations[observations.length-1];
   const x=latest&&latest.ageText?{...original,...latest}:original;
   rows.push({owner:p,kind,index:i+1,day:x[field]||null,ageText:x.ageText||null,
     reportedOn:x.reportedOn||x.reportedAt||(/2026-10-29/.test(x.source||'')?REFERENCE_DATE:null),
     source:x.source||'User-supplied SMMO guild notification',
     precision:String(x.datePrecision||'relative-only'),identityAmbiguous:!!(x.identityAmbiguous||p.identityAmbiguous),
     // A per-notice ordinal proves original line order; don't invent one.
     sourceOrder:Number.isSafeInteger(x.sourceOrder)&&x.sourceOrder>=0?x.sourceOrder:null,
     archiveSequence:null});
  }
 };
 add(p.periods||[],'joined','joined');
 add(p.departures||[],'left','left');
 add(p.removals||[],'removed','removed');
 return rows;
}
// Original notification lists were chronological, even inside a shared vague age.
// Alphabetical tie-breaking loses this signal. When no ordinal survived the
// member-grouping import, archive order is a fallback, NOT a verified timestamp.
function sourceTie(a,b){
 if(a.kind===b.kind&&a.source===b.source&&a.reportedOn===b.reportedOn){
  if(a.sourceOrder!==null&&b.sourceOrder!==null)return a.sourceOrder-b.sourceOrder;
  // The first 601 archive members are first sightings from the original join
  // list, stored newest-first. Other repeated notices lost their interleaving.
  if(a.kind==='joined'&&a.index===1&&b.index===1&&a.owner._archiveIndex<601&&b.owner._archiveIndex<601)
   return a.owner._archiveIndex-b.owner._archiveIndex;
 }
 return a.archiveSequence-b.archiveSequence;
}
function eventCompare(a,b,oldestFirst=false){
 const d=eventDistance(a)-eventDistance(b);
 return (oldestFirst?-d:d)||(oldestFirst?-sourceTie(a,b):sourceTie(a,b));
}
function sortEvents(list,mode){
 return list.slice().sort((a,b)=>mode==='name'?
  a.owner.name.localeCompare(b.owner.name)||eventCompare(a,b):
  eventCompare(a,b,mode==='oldest'));
}
function cardFor(p){
 if(p.cardId){const linked=cardMap.get(p.cardId);if(linked&&norm(linked.name)===norm(p.name))return linked}
 return nameCards.get(norm(p.name))||null;
}
function counts(p){return {joined:(p.periods||[]).length,left:(p.departures||[]).length,removed:(p.removals||[]).length}}
function status(p){return p.membershipStatus==='current'?'current':p.membershipStatus==='former'?'former':'unknown'}
function statusLabel(p){return status(p)==='current'?'Confirmed current':status(p)==='former'?'Confirmed former':'Unconfirmed'}
function latestAge(p){return Math.min(Infinity,...p._events.map(eventDistance))}
function latestEvent(p){return sortEvents(p._events,'newest')[0]||null}

function joinedEvents(p){return p._events.filter(x=>x.kind==='joined')}
function firstRecordedJoin(p){
 const joined=joinedEvents(p);
 if(!joined.length)return null;
 return joined.reduce((oldest,e)=>eventDistance(e)>eventDistance(oldest)?e:oldest);
}
function lastRecordedJoin(p){
 const joined=joinedEvents(p);
 if(!joined.length)return null;
 return joined.reduce((newest,e)=>eventDistance(e)<eventDistance(newest)?e:newest);
}
function joinSort(a,b,oldestFirst){
 const ae=firstRecordedJoin(a),be=firstRecordedJoin(b);
 if(!ae&&!be)return a.name.localeCompare(b.name);
 if(!ae)return 1;
 if(!be)return -1;
 const aa=eventDistance(ae),bb=eventDistance(be);
 return (oldestFirst?bb-aa:aa-bb)||
  (oldestFirst?-sourceTie(ae,be):sourceTie(ae,be))||a.name.localeCompare(b.name);
}

const MS_DAY=86400000;
const careerModes=new Set(['careerLongest','careerShortest','careerCurrent','careerCurrentShortest']);
const currentCareer=()=>state.sort==='careerCurrent'||state.sort==='careerCurrentShortest';
function recordedPoint(e){
 const recorded=dayOnly(e.day);
 if(recorded)return {ms:Date.parse(recorded+'T12:00:00Z'),approximate:String(e.precision).includes('estimated')};
 const days=ageDays(e.ageText);
 if(!Number.isFinite(days))return null;
 return {ms:Date.parse((dayOnly(e.reportedOn)||REFERENCE_DATE)+'T12:00:00Z')-days*MS_DAY,approximate:true};
}
function careerSpan(p){
 if(p.identityAmbiguous)return null;
 const byTime=(a,b)=>a.ms-b.ms;
 const joins=p._events.filter(e=>e.kind==='joined'&&!e.identityAmbiguous).map(recordedPoint).filter(Boolean).sort(byTime);
 if(!joins.length)return null;
 const first=joins[0],lastJoin=joins.at(-1);
 let end;
 if(status(p)==='current'){
  const asOf=dayOnly(p.membershipVerifiedOn);
  if(!asOf)return null;
  end={ms:Date.parse(asOf+'T12:00:00Z'),approximate:false};
 }else{
  end=p._events.filter(e=>e.kind!=='joined'&&!e.identityAmbiguous).map(recordedPoint).filter(Boolean).sort(byTime).at(-1);
 }
 if(!end||end.ms<lastJoin.ms)return null;
 return {days:(end.ms-first.ms)/MS_DAY,approximate:first.approximate||end.approximate,current:status(p)==='current'};
}
function spanLabel(span){
 if(!span)return 'Not enough records';
 const d=Math.floor(span.days);
 if(d<1)return span.approximate?'Same reported period':'Same day';
 const value=d>=365?[Math.floor(d/365),'yr']:d>=60?[Math.floor(d/30),'mo']:[d,d===1?'day':'days'];
 return (span.approximate||d>=60?'≈ ':'')+value[0]+' '+value[1];
}


function bucket(e){
 const unit=String(e.ageText||'').match(/(\d+)\s+(year|month|week|day|hour|minute)s?\b/i);
 if(unit&&unit[2].toLowerCase()==='year'){
  const years=Number(unit[1]);
  return years===1?'1y':years===2?'2y':years===3?'3y':'4y+';
 }
 const v=eventDistance(e);
 if(!Number.isFinite(v))return 'other';
 if(v<=31)return 'recent';
 if(v<4*30.44)return '2-3';
 if(v<7*30.44)return '4-6';
 if(v<10*30.44)return '7-9';
 if(v<365.25)return '10-11';
 if(v<2*365.25)return '1y';
 if(v<3*365.25)return '2y';
 if(v<4*365.25)return '3y';
 return '4y+';
}
const bucketTitles=[['recent','≤1 month'],['2-3','2–3 months'],['4-6','4–6 months'],['7-9','7–9 months'],['10-11','10–11 months'],['1y','1 year'],['2y','2 years'],['3y','3 years'],['4y+','4+ years']];
function stats(){
 const n={joined:0,left:0,removed:0},matched=pirates.filter(p=>cardFor(p)).length;
 for(const x of allEvents)n[x.kind]++;
 const reliable=allEvents.filter(x=>dayOnly(x.day)).length;
 const repeats=pirates.filter(p=>p._events.length>1).length;
 const values=[
  ['Pirates on record',pirates.length,'Distinct displayed names'],
  ['Total notices',allEvents.length,'Captured event messages'],
  ['Joined',n.joined,'Guild entry notices'],
  ['Left',n.left,'Recorded guild departures'],
  ['Removed',n.removed,'Removed from guild'],
  ['Multiple notices',repeats,'Repeat mentions, not service periods'],
  ['Card matches',matched,'Linked to existing Willy Dex cards'],
  ['Recorded dates',reliable,'Day known; most reports approximate']
 ];
 $('stats').innerHTML=values.map(([label,value,detail])=>'<article class="stat"><span class="small">'+escape(label)+'</span><strong>'+fmt(value)+'</strong><span class="detail">'+escape(detail)+'</span></article>').join('');
 $('archiveLabel').textContent=fmt(allEvents.length)+' notifications'+(archiveLatest?' · Latest update '+dateLabel(archiveLatest):'');
 $('evidenceCount').textContent=fmt(allEvents.length-reliable)+' relative-age reports';
 const total=allEvents.length||1;
 $('donutTotal').textContent=fmt(allEvents.length);
 $('eventDonut').style.background='conic-gradient(var(--join) 0% '+(n.joined/total*100)+'%,var(--left) '+(n.joined/total*100)+'% '+((n.joined+n.left)/total*100)+'%,var(--removed) '+((n.joined+n.left)/total*100)+'% 100%)';
 $('eventDonut').setAttribute('aria-label',fmt(n.joined)+' joins, '+fmt(n.left)+' voluntary departures, '+fmt(n.removed)+' removals');
 $('eventLegend').innerHTML=[['joined','Joined',n.joined],['left','Left',n.left],['removed','Removed',n.removed]].map(([key,title,val])=>'<button type="button" class="legend-row linklike" data-kind="'+key+'" title="View '+title.toLowerCase()+' event notices"><span><i class="dot '+tone[key]+'"></i>'+title+'</span><strong>'+fmt(val)+'</strong></button>').join('');

 const groups=bucketTitles.map(([id,label])=>{
  const list=allEvents.filter(e=>bucket(e)===id);
  return {id,label,joined:list.filter(e=>e.kind==='joined').length,left:list.filter(e=>e.kind==='left').length,removed:list.filter(e=>e.kind==='removed').length,total:list.length};
 });
 const max=Math.max(1,...groups.map(x=>x.total));
 $('ageBars').innerHTML=groups.map(x=>{
  const width=100*x.total/max;
  const segments=['joined','left','removed'].map(k=>x[k]?'<button type="button" class="stack-seg '+tone[k]+'" style="width:'+(x[k]/x.total*100)+'%" data-age="'+x.id+'" data-kind="'+k+'" title="'+escape(x.label+' · '+fmt(x[k])+' '+k+' notices')+'" aria-label="'+escape('Show '+fmt(x[k])+' '+k+' notices reported '+x.label+' ago')+'"></button>':'').join('');
  return '<div class="age-row"><span class="age-label">'+x.label+'</span><div class="stack-track"><div class="age-stack" style="width:'+width.toFixed(2)+'%">'+segments+'</div></div><strong class="age-total">'+fmt(x.total)+'</strong></div>';
 }).join('');

 const newest=sortEvents(allEvents,'newest').filter(e=>!e.identityAmbiguous)[0];
 const mostJoins=pirates.filter(p=>!p.identityAmbiguous).sort((a,b)=>counts(b).joined-counts(a).joined||a.name.localeCompare(b.name))[0];
 const mostRemovals=pirates.filter(p=>!p.identityAmbiguous).sort((a,b)=>counts(b).removed-counts(a).removed||a.name.localeCompare(b.name))[0];
 const insights=[
  {title:'LATEST RECORDED NOTICE',name:newest?.owner.name||'???',description:newest?newest.kind.toUpperCase()+' · '+eventDate(newest):'No record'},
  {title:'MOST JOIN NOTICES',name:mostJoins?.name||'???',description:fmt(counts(mostJoins||{}).joined)+' documented join notifications'},
  {title:'MOST REMOVAL NOTICES',name:mostRemovals?.name||'???',description:fmt(counts(mostRemovals||{}).removed)+' documented removal notifications'}
 ];
 $('insights').innerHTML=insights.map(x=>'<button class="insight" type="button" data-open="'+encodeURIComponent(x.name)+'"><span>'+x.title+'</span><strong>'+escape(x.name)+'</strong><small>'+escape(x.description)+'</small></button>').join('');
}
function hydrate(){
 for(const [i,p] of pirates.entries()){p._archiveIndex=i;p._events=eventsFor(p);p._career=careerSpan(p)}
 allEvents=pirates.flatMap(p=>p._events);
 for(const [i,e] of allEvents.entries()){e.archiveSequence=i;const reported=dayOnly(e.reportedOn);if(reported&&(!archiveLatest||reported>archiveLatest))archiveLatest=reported;}
 stats();renderRegistry();renderLedger();openFromHash();
}
function matchRegistry(p){
 const card=cardFor(p),q=state.query;
 const terms=[p.name,card?.number||'',...(card?.aliases||[]),card?.type||''].join(' ').toLocaleLowerCase();
 if(q&&!norm(terms).includes(q))return false;
 if(currentCareer())return status(p)==='current';
 const c=counts(p),f=state.filter;
 return f==='all'||(f==='carded'&&!!card)||(f==='active'&&status(p)==='current')||(f==='unknown'&&status(p)==='unknown')||
  (f==='joins'&&c.joined>0)||(f==='noJoin'&&c.joined===0)||(f==='left'&&c.left>0)||(f==='removed'&&c.removed>0)||
  (f==='exits'&&(c.left+c.removed)>0)||(f==='nojoin'&&(c.left+c.removed)>0&&c.joined===0)||(f==='repeat'&&p._events.length>1);
}
function compareRegistry(a,b){
 const sa=counts(a),sb=counts(b),sort=state.sort;
 if(careerModes.has(sort)){
  const av=a._career,bv=b._career;if(!av&&!bv)return a.name.localeCompare(b.name);if(!av)return 1;if(!bv)return -1;
  return (sort==='careerShortest'||sort==='careerCurrentShortest'?av.days-bv.days:bv.days-av.days)||a.name.localeCompare(b.name);
 }
 if(sort==='joinOldest')return joinSort(a,b,true);
 if(sort==='joinNewest')return joinSort(a,b,false);
 if(sort==='lastJoined'){
  const ae=lastRecordedJoin(a),be=lastRecordedJoin(b);
  if(!ae&&!be)return a.name.localeCompare(b.name);
  if(!ae)return 1;if(!be)return -1;
  return eventDistance(ae)-eventDistance(be)||sourceTie(ae,be)||a.name.localeCompare(b.name);
 }
 if(sort==='name')return a.name.localeCompare(b.name);
 if(sort==='nameDesc')return b.name.localeCompare(a.name);
 if(sort==='events')return b._events.length-a._events.length||a.name.localeCompare(b.name);
 if(sort==='joins')return sb.joined-sa.joined||a.name.localeCompare(b.name);
 if(sort==='exits')return sb.left+sb.removed-sa.left-sa.removed||a.name.localeCompare(b.name);
 if(sort==='oldest')return latestAge(b)-latestAge(a)||a.name.localeCompare(b.name);
 return latestAge(a)-latestAge(b)||a.name.localeCompare(b.name);
}
function registryRow(p,i){
 const countsFor=counts(p),card=cardFor(p),first=firstRecordedJoin(p),last=lastRecordedJoin(p),encoded=encodeURIComponent(p.name);
 const isCareer=careerModes.has(state.sort),span=p._career;
 const main=isCareer?spanLabel(span):first?eventDate(first):'No join on record';
 const basis=isCareer?(span?(span.current?'Through roster check':'Through last recorded exit'):'Missing a usable start or end'):(first?'Source reported · '+(first.ageText?'relative age':'day recorded'):'No guild join captured');
 const recent=last?eventDate(last):'—';
 
 return '<button class="roster-entry" type="button" data-open="'+encoded+'" title="Open complete career for '+escape(p.name)+'">'+
  '<span class="roster-person"><span class="roster-rank">'+(i+1)+'</span><span class="roster-person-details"><span class="roster-person-name">'+escape(p.name)+'</span><span class="roster-sub">'+
  (card?'WILLY DEX #'+escape(card.number):'Historical name')+(p.identityAmbiguous?' · identities uncertain':'')+'</span></span></span>'+
  '<span class="roster-date '+((isCareer?span:first)?'':'unknown')+'"><span>'+escape(main)+'</span><small>'+escape(basis)+'</small></span>'+
  '<span class="roster-date roster-last '+(last?'':'unknown')+'">'+escape(recent)+(last?'<small>Last join notice</small>':'')+'</span>'+
  '<span class="roster-numbers" aria-label="'+countsFor.joined+' joins, '+countsFor.left+' left, '+countsFor.removed+' removals"><span class="roster-number">'+countsFor.joined+'</span><span class="roster-number leave">'+countsFor.left+'</span><span class="roster-number remove">'+countsFor.removed+'</span></span>'+
  '<span class="roster-detail">View profile ›</span></button>';
}
function renderRegistry(){
 const matches=pirates.filter(matchRegistry).sort(compareRegistry),shown=matches.slice(0,registryLimit);
 const sortLabels={careerLongest:'Longest recorded careers',careerShortest:'Shortest recorded careers',careerCurrent:'Longest careers among current members',careerCurrentShortest:'Shortest careers among current members',joinOldest:'Oldest recorded joins first',joinNewest:'Newest recorded guild joins first',lastJoined:'Most recent joins first',recent:'Latest event first',oldest:'Oldest recorded event first',name:'Pirates A–Z',nameDesc:'Pirates Z–A',events:'Most notices first',joins:'Most join notices first',exits:'Most exit notices first'};
 $('rosterOrderTitle').textContent=sortLabels[state.sort]||'Recorded guild joins';
 const career=careerModes.has(state.sort),current=currentCareer();
 $('rosterPrimaryHeading').textContent=career?'Recorded career span':'First recorded guild join';
 $('rosterOrderHelp').textContent=career?'Spans use recorded notices and the latest confirmed roster date, not continuous service. Unknown spans are last.':'Reported guild joins, not account dates. Unknowns appear last.';
 $('rosterEvidence').textContent=archiveLatest?'Notices updated '+dateLabel(archiveLatest):'Source-reported ages';
 $('filter').value=current?'active':state.filter;
 $('filter').disabled=current;
 $('registryCount').textContent=fmt(matches.length)+' matching pirates';
 $('registryShowing').textContent='Showing '+fmt(shown.length)+' of '+fmt(matches.length);
 $('registryList').innerHTML=shown.length?shown.map((p,i)=>registryRow(p,i)).join(''):noData;
 for(const sortButton of document.querySelectorAll('[data-roster-sort]')){
  const key=sortButton.dataset.rosterSort;
  sortButton.dataset.active=String(state.sort===key||(key==='joinOldest'&&(state.sort==='joinNewest'||career)));
 }
 $('registryMore').hidden=shown.length>=matches.length;
 $('registryMore').textContent='Show more pirates · '+fmt(matches.length-shown.length)+' remaining';
 for(const b of $('quickFilters').querySelectorAll('[data-quick]')){b.disabled=current;b.setAttribute('aria-pressed',String(!current&&b.dataset.quick===state.filter));}
}
function eventPeriodMatch(e){
 if(state.eventPeriod==='all')return true;
 if(state.eventPeriod.startsWith('bucket:'))return bucket(e)===state.eventPeriod.slice(7);
 const d=eventDistance(e);
 if(state.eventPeriod==='recent')return d<=31;
 if(state.eventPeriod==='mid')return d>31&&d<365;
 if(state.eventPeriod==='year')return d>=365&&d<730;
 return d>=730;
}
function renderLedger(){
 const matches=sortEvents(allEvents.filter(e=>{
  if(state.eventType!=='all'&&e.kind!==state.eventType)return false;
  if(!eventPeriodMatch(e))return false;
  return !state.eventQuery||norm(e.owner.name).includes(state.eventQuery);
 }),state.eventSort);
 const shown=matches.slice(0,eventLimit);
 $('ledgerCount').textContent=fmt(matches.length)+' matching events';
 $('ledgerShowing').textContent='Showing '+fmt(shown.length)+' of '+fmt(matches.length);
 $('eventList').innerHTML=shown.length?shown.map(e=>
  '<article class="ledger-row"><span class="ledger-kind '+tone[e.kind]+'">'+e.kind.toUpperCase()+'</span>'+
  '<button type="button" class="ledger-name linklike" data-open="'+encodeURIComponent(e.owner.name)+'">'+escape(e.owner.name)+'</button>'+
  '<span class="ledger-age">'+escape(eventDate(e))+'<small>'+escape(eventPrecision(e))+'</small></span>'+
  '<button type="button" class="ledger-action" data-open="'+encodeURIComponent(e.owner.name)+'">Inspect</button></article>'
 ).join(''):noData;
 $('eventMore').hidden=shown.length>=matches.length;
 $('eventMore').textContent='Show more notices · '+fmt(matches.length-shown.length)+' remaining';
}
function profileText(p){
 const ev=sortEvents(p._events,'oldest'),c=counts(p),card=cardFor(p);
 const title='PIRATE COVE · '+p.name+'\n'+c.joined+' joined / '+c.left+' left / '+c.removed+' removed\nStatus: '+statusLabel(p);
 return title+'\n'+ev.map(x=>x.kind.toUpperCase()+' · '+eventDate(x)+' · '+eventPrecision(x)).join('\n')+
 '\nThese are source-reported notices, not verified membership durations.'+
 (card&&dayOnly(card.smmo_joined)?'\nSMMO account created: '+dateLabel(card.smmo_joined):'');
}
function profile(p){
 const card=cardFor(p),c=counts(p),sorted=sortEvents(p._events,'oldest');
 const joinDate=card&&dayOnly(card.smmo_joined)?dateLabel(card.smmo_joined):'???';
 $('profileContent').innerHTML=
 '<h2 id="profileHeading" class="profile-title">'+escape(p.name)+'</h2>'+
 '<p class="profile-intro">'+(card?'Verified Willy Dex #'+escape(card.number)+' · '+escape(card.type||'Guild card'):'Historical player · No Willy Dex card')+
 ' · '+escape(statusLabel(p))+(p.identityAmbiguous?' · Name shared by potentially distinct accounts':'')+'</p>'+
 '<div class="profile-stats"><div class="profile-stat"><strong>'+c.joined+'</strong><span>JOIN NOTICES</span></div>'+
 '<div class="profile-stat"><strong>'+c.left+'</strong><span>LEFT NOTICES</span></div>'+
 '<div class="profile-stat"><strong>'+c.removed+'</strong><span>REMOVAL NOTICES</span></div></div>'+
 '<div class="profile-links">'+(card?.active_member===true?'<a class="profile-link" href="index.html?card='+encodeURIComponent(card.number)+'">Willy Dex card #'+escape(card.number)+'</a>':'')+
 '<button type="button" class="copy-profile" id="copyProfile">Copy career summary</button></div>'+
 (card?'<p class="profile-intro" style="margin-top:14px">SMMO account join date: <strong>'+escape(joinDate)+'</strong> · Separate from guild entry</p>':'')+
 '<div class="profile-section-label">RECORDED CAREER TIMELINE · OLDEST FIRST</div>'+
 '<div class="timeline">'+sorted.map(e=>
 '<div class="timeline-item '+tone[e.kind]+'"><div class="kind">'+e.kind.toUpperCase()+' · NOTICE '+e.index+'</div>'+
 '<strong>'+escape(eventDate(e))+'</strong><small>'+escape(eventPrecision(e))+'</small>'+
 (e.identityAmbiguous?'<small>Unconfirmed identity; “Deleted” notices may belong to different accounts.</small>':'')+
 '<small>Source: '+escape(e.source)+'</small></div>').join('')+'</div>'+
 '<p class="disclaimer">Timeline order is approximate when dates share broad labels, e.g. “1 year ago.” Repeated joins and exits are not paired into invented service periods. Present membership cannot be inferred from old events.</p>';
 $('copyProfile').onclick=async()=>{
  try{
   if(!navigator.clipboard?.writeText)throw Error('Clipboard not available');
   await navigator.clipboard.writeText(profileText(p));notify('Career summary copied');
  }catch(e){notify('Clipboard blocked by browser','error')}
 };
}
function notify(message,type='success'){
 const toast=$('toast');toast.textContent=message;toast.classList.toggle('error',type==='error');toast.hidden=false;
 clearTimeout(alertTimer);alertTimer=setTimeout(()=>{toast.hidden=true},3400);
}
function openProfile(name,updateHash=true){
 const p=pirates.find(x=>norm(x.name)===norm(name));if(!p)return;
 selected=p;priorFocus=document.activeElement;
 profile(p);$('profileOverlay').hidden=false;document.body.style.overflow='hidden';$('profileClose').focus();
 if(updateHash){
  const next='#pirate/'+encodeURIComponent(p.name);
  if(location.hash!==next)history.replaceState(null,'',next);
 }
}
function closeProfile(updateHash=true){
 $('profileOverlay').hidden=true;document.body.style.overflow='';
 selected=null;
 if(updateHash&&location.hash.startsWith('#pirate/'))history.replaceState(null,'','#registry');
 if(priorFocus&&typeof priorFocus.focus==='function')priorFocus.focus();
}
function openFromHash(){
 if(location.hash.startsWith('#pirate/')){
  try{openProfile(decodeURIComponent(location.hash.slice(8)),false)}catch(e){}
 }else if(selected){closeProfile(false)}
}
function wire(){
 $('search').oninput=e=>{state.query=norm(e.target.value);registryLimit=state.pageSize;renderRegistry()};
 $('filter').onchange=e=>{state.filter=e.target.value;registryLimit=state.pageSize;renderRegistry()};
 $('sort').onchange=e=>{state.sort=e.target.value;registryLimit=state.pageSize;renderRegistry()};
 document.addEventListener('click',e=>{
  const heading=e.target.closest('[data-roster-sort]');if(!heading)return;
  const key=heading.dataset.rosterSort;
  if(key==='joinOldest'&&careerModes.has(state.sort)){
   state.sort=({careerLongest:'careerShortest',careerShortest:'careerLongest',careerCurrent:'careerCurrentShortest',careerCurrentShortest:'careerCurrent'})[state.sort];
   $('sort').value=state.sort;registryLimit=state.pageSize;renderRegistry();return;
  }
  state.sort=key==='joinOldest'&&state.sort==='joinOldest'?'joinNewest':key==='name'&&state.sort==='name'?'nameDesc':key;
  $('sort').value=state.sort;registryLimit=state.pageSize;renderRegistry();
 });
 $('rosterPageSize').onchange=e=>{state.pageSize=e.target.value==='all'?pirates.length:Number(e.target.value)||50;registryLimit=state.pageSize;renderRegistry()};
 $('registryMore').onclick=()=>{registryLimit+=state.pageSize;renderRegistry()};
 $('quickFilters').addEventListener('click',e=>{
  const button=e.target.closest('[data-quick]');if(!button)return;
  state.filter=button.dataset.quick;$('filter').value=state.filter;registryLimit=state.pageSize;renderRegistry();
 });
 $('eventSearch').oninput=e=>{state.eventQuery=norm(e.target.value);eventLimit=40;renderLedger()};
 $('eventType').onchange=e=>{state.eventType=e.target.value;eventLimit=40;renderLedger()};
 $('eventPeriod').onchange=e=>{state.eventPeriod=e.target.value;eventLimit=40;renderLedger()};
 $('eventSort').onchange=e=>{state.eventSort=e.target.value;eventLimit=40;renderLedger()};
 $('eventMore').onclick=()=>{eventLimit+=40;renderLedger()};
 document.addEventListener('click',e=>{
  const profileButton=e.target.closest('[data-open]');if(profileButton){
   try{openProfile(decodeURIComponent(profileButton.dataset.open))}catch(err){notify('Could not open pirate','error')}
   return;
  }
  const kind=e.target.closest('[data-kind]');if(kind&&!kind.closest('.pirate')&&!kind.closest('.ledger-row')){
   state.eventType=kind.dataset.kind;$('eventType').value=state.eventType;
   if(kind.dataset.age){
    const b=kind.dataset.age;state.eventPeriod='bucket:'+b;
    $('eventPeriod').value=state.eventPeriod;
   }else{state.eventPeriod='all';$('eventPeriod').value='all'}
   eventLimit=40;renderLedger();$('ledgerDetails').open=true;location.hash='ledger';
  }
 });
 $('profileClose').onclick=()=>closeProfile();
 $('profileShade').onclick=()=>closeProfile();
 document.addEventListener('keydown',e=>{
  if($('profileOverlay').hidden)return;
  if(e.key==='Escape'){e.preventDefault();closeProfile()}
  if(e.key==='Tab'){
   const dialog=$('profileOverlay').querySelector('.profile-panel');
   const focusables=[...dialog.querySelectorAll('button:not([disabled]),a[href],input:not([disabled])')];
   if(focusables.length){const first=focusables[0],last=focusables[focusables.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}
  }
 });
 window.addEventListener('hashchange',openFromHash);
}
async function init(){
 wire();
 try{
  const [d,cardData]=await Promise.all([
   fetch('pirate-careers.json?updated='+Date.now(),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Career archive unavailable');return r.json()}),
   fetch('cards.json?updated='+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.json():[])
  ]);
  pirates=Array.isArray(d.members)?d.members:[];
  const cards=Array.isArray(cardData)?cardData:[];
  cardMap=new Map(cards.filter(c=>c.card_id&&c.name&&c.name!=='???').map(c=>[c.card_id,c]));
  nameCards=new Map(cards.filter(c=>c.name&&c.name!=='???').map(c=>[norm(c.name),c]));
  hydrate();
 }catch(e){
  $('stats').innerHTML='<div class="empty">'+escape(e.message)+'</div>';
  $('registryList').innerHTML='<div class="empty">The archive could not be loaded.</div>';
  $('eventList').innerHTML='<div class="empty">The event ledger could not be loaded.</div>';
 }
}
init();
})();