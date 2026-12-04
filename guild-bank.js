'use strict';
(function(){
 const $=id=>document.getElementById(id), n=x=>x.toLocaleString('en-US');
 const key=x=>String(x??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
 const list=$('bank-list'), search=$('bank-search'), status=$('results'), more=$('bank-more');
 const link=(text,href)=>{const a=document.createElement('a');a.textContent=text;a.href=href;return a;};
 const el=(tag,cl,text)=>{const e=document.createElement(tag);if(cl)e.className=cl;if(text)e.textContent=text;return e;};
 let ledger=[],totals=[],activeCards=new Map(),kind='totals',limit=30,exact='';
 const requested=new URLSearchParams(location.search).get('member');
 if(requested){exact=key(requested);search.value=requested;kind='deposits';}
 function syncLocation(){
  const url=new URL(location.href);
  if(exact)url.searchParams.set('member',search.value);else url.searchParams.delete('member');
  history.replaceState(null,'',url);
 }
 function applyPerson(name){exact=key(name);search.value=name;kind='deposits';limit=30;syncLocation();render();}
 function showMode(next){kind=next;limit=30;render();}
 function render(){
  $('totals-tab').setAttribute('aria-pressed',String(kind==='totals'));
  $('deposits-tab').setAttribute('aria-pressed',String(kind==='deposits'));
  const q=key(search.value), group=kind==='totals'?totals:ledger;
  const rows=group.filter(r=>exact?key(r.member)===exact:key(r.member).includes(q));
  status.textContent=kind==='totals'?n(rows.length)+' displayed name'+(rows.length===1?'':'s') : n(rows.length)+' recorded deposit'+(rows.length===1?'':'s')+(q?' · '+n(rows.reduce((s,r)=>s+r.gold,0))+' gold':'');
  list.replaceChildren();
  if(!rows.length)list.append(el('li','empty','No matching deposits in this feed.'));
  for(const r of rows.slice(0,limit)){
   const row=el('li','row'),meta=el('div'),caption=el('p','name',r.member);
   meta.append(caption,el('p','detail',kind==='totals'?(n(r.count)+' deposit'+(r.count===1?'':'s')+(r.identityAmbiguous?' · identity unconfirmed':'')):(r.ageText+' · notice #'+r.sourceOrder+(r.identityAmbiguous?' · identity unconfirmed':''))));
   if(kind==='totals'){
    const actions=el('div','links'), filter=el('button',null,'View deposits');
    filter.type='button';filter.setAttribute('aria-label','View deposits for '+r.member);filter.addEventListener('click',()=>{applyPerson(r.member);search.focus();});actions.append(filter);
    const c=activeCards.get(r.cardId);
    if(c&&key(c.name)===key(r.member))actions.append(link('Willy Dex #'+c.number,'index.html?card='+encodeURIComponent(c.number)));
    meta.append(actions);
   }
   row.append(meta,el('strong','amount',n(r.gold)+' gold'));list.append(row);
  }
  more.hidden=rows.length<=limit;
  if(!more.hidden)more.textContent='Show more · '+n(rows.length-limit)+' remaining';
 }
 $('totals-tab').addEventListener('click',()=>showMode('totals'));
 $('deposits-tab').addEventListener('click',()=>showMode('deposits'));
 search.addEventListener('input',()=>{exact='';limit=30;syncLocation();render();});
 more.addEventListener('click',()=>{const index=limit;limit+=30;render();const next=list.children[index];if(next){next.tabIndex=-1;next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'});}});
 Promise.all([fetch('guild-bank.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Ledger unavailable');return r.json();}),
  fetch('cards.json',{cache:'no-cache'}).then(r=>r.ok?r.json():[]).catch(()=>[])])
 .then(([d,cards])=>{
  if(!Array.isArray(d.deposits)||!d.deposits.every((r,i)=>r.sourceOrder===i+1&&Number.isSafeInteger(r.gold)&&r.gold>0&&typeof r.member==='string'))throw Error('Invalid feed');
  ledger=d.deposits;
  activeCards=new Map((Array.isArray(cards)?cards:[]).filter(c=>c.active_member===true).map(c=>[c.card_id,c]));
  const people=new Map();let gold=0;
  for(const r of ledger){
   const name=key(r.member), person=people.get(name)||{member:r.member,cardId:r.cardId,identityAmbiguous:r.identityAmbiguous,count:0,gold:0};
   person.count++;person.gold+=r.gold;gold+=r.gold;people.set(name,person);
  }
  totals=[...people.values()].sort((a,b)=>b.gold-a.gold||a.member.localeCompare(b.member,'en-US'));
  $('gold-total').textContent=n(gold);$('entry-total').textContent=n(ledger.length);$('name-total').textContent=n(totals.length);
  const date=new Date(d.capturedOn+'T12:00:00Z');
  $('capture').textContent='Ages are as reported '+new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'UTC'}).format(date)+'. Repeated notices are kept as separate deposits.';
  render();
 }).catch(()=>{status.textContent='The deposit archive could not be loaded.';search.disabled=true;$('totals-tab').disabled=true;$('deposits-tab').disabled=true;more.hidden=true;});
})();
