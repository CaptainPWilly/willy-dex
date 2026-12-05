(() => {
  'use strict';
  const status=document.getElementById('alliance-status'), target=document.getElementById('alliance-list');
  const fmt=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Los_Angeles'});
  const el=(tag,text,css)=>{const n=document.createElement(tag);n.textContent=text;if(css)n.className=css;return n;};
  fetch('alliances.json',{cache:'no-cache',signal:AbortSignal.timeout(6000)}).then(r=>{if(!r.ok)throw Error('Unavailable');return r.json();}).then(doc=>{
    if(doc.version!==1||!Array.isArray(doc.snapshots))throw Error('Invalid data');
    const latest=doc.snapshots.slice().filter(x=>Array.isArray(x.alliances)&&Number.isFinite(Date.parse(x.capturedAt))).sort((a,b)=>Date.parse(b.capturedAt)-Date.parse(a.capturedAt))[0];
    if(!latest){status.textContent='No alliance snapshot recorded yet.';return;}
    const rows=latest.alliances;
    status.textContent=rows.length+' recorded '+(rows.length===1?'alliance':'alliances')+' · Captured '+fmt.format(new Date(latest.capturedAt));
    const fragment=document.createDocumentFragment();
    for(const a of rows){
      const article=el('article','');
      article.append(el('h2',a.guild),el('p','['+a.tag+'] '+a.pirate),el('span',a.sinceText,'since'));
      fragment.append(article);
    }
    target.replaceChildren(fragment);
  }).catch(()=>{status.textContent='Could not load the alliance snapshot. Refresh to retry.';});
})();
