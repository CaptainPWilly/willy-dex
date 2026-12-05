const {test}=require('node:test');
const assert=require('node:assert/strict');
const load=()=>import('../data-checklist.mjs');
const uuid='a'.repeat(40), blob='b'.repeat(40), old='c'.repeat(40);
test('freshness uses exact elapsed upload hours, with honest fallback and archive labels',async()=>{
 const {quality,catalog}=await load();
 const row=catalog.find(x=>x.id==='wars'), now=Date.parse('2026-12-05T01:00:00Z');
 assert.equal(quality(row,now-23.999*3600000,now),'fresh');
 assert.equal(quality(row,now-24*3600000,now),'due');
 assert.equal(quality(row,now-48*3600000,now),'overdue');
 assert.equal(quality(row,NaN,now),'unknown');
 assert.equal(quality(row,now-3600000,now,true),'verify');
 assert.equal(quality(catalog.find(x=>x.id==='pvp-old'),now-99*3600000,now),'archive');
});
test('changed file uses commit time, unchanged file uses its cached date, missing read flagged',async()=>{
 const {getRepositoryTimes,catalog}=await load();
 const rows=catalog.filter(x=>x.path);
 const calls=[];
 const mock=async url=>{
  calls.push(url);
  if(url.endsWith('/git/trees/main'))return {sha:uuid,tree:rows.filter(r=>r.id!=='victories').map(r=>({path:r.path,type:'blob',sha:blob}))};
  const p=new URL(url);
  assert.equal(p.searchParams.get('sha'),uuid);
  return [{sha:old,commit:{committer:{date:'2026-12-05T00:08:44Z'}}}];
 };
 const cached=Object.fromEntries(rows.filter(r=>r.id!=='wars').map(r=>[r.path,{blob,at:'2026-12-04T23:00:00Z'}]));
 cached['wars.json']={blob:old,at:'2026-12-01T00:00:00Z'};
 const r=await getRepositoryTimes(mock,{},cached);
 assert.equal(calls.length,2);
 assert.equal(r.files['wars.json'].at,'2026-12-05T00:08:44Z');
 assert.equal(r.files['cards.json'].at,'2026-12-04T23:00:00Z');
 assert(r.unverified.has('war-victories.json'));
});
test('Discord uses latest all-time receipt, not weekly baseline or synthetic date',async()=>{
 const {metricUpload}=await load();
 const seed={version:1,snapshots:[{metric:'steps',ts:1001}]};
 const live={version:1,boards:{steps:{weekly:{latestAt:1001},all:{status:'ready',latestAt:5001}}}};
 assert.deepEqual(metricUpload('steps',live,seed),{at:5001,source:'Discord upload',unverified:false});
 assert.deepEqual(metricUpload('steps',null,seed),{at:1001,source:'Initial sheet received',unverified:true});
 live.boards.steps.all.latestAt=1001;
 assert.equal(metricUpload('steps',live,seed).source,'Initial sheet received');
});
