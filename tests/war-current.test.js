const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const load=()=>import('../war-current.mjs');
const cove='The Pirate Cove';
const rec=(warId,opponent,ours,theirs,status='active',flip=false)=>flip
 ? {warId,guildA:opponent,guildB:cove,killsA:theirs,killsB:ours,status}
 : {warId,guildA:cove,guildB:opponent,killsA:ours,killsB:theirs,status};
test('uses only latest snapshot and sorts individual wars by Cove kills remaining, not enemy kills',async()=>{
 const {currentWarSnapshot}=await load();
 const latest={capturedAt:'2026-12-04T16:08:11.286-08:00',wars:[
  rec('1','A',0,1499,'active',true),
  rec('2','B',1497,0),
  rec('3','C',1350,30,'active',true),
  rec('4','B',1400,0),
  rec('5','D',1500,23,'ended')
 ]};
 const old={capturedAt:'2026-10-29T19:47:00Z',wars:[rec('6','Old',1499,0)]};
 const r=currentWarSnapshot({threshold:1500,snapshots:[latest,old]});
 assert.deepEqual(r.activeWars.map(x=>[x.name,x.remaining]),[['B',3],['B',100],['C',150],['A',1500]]);
 assert.equal(r.ended[0].name,'D');
 assert.equal(r.active,4);
});
test('live Dec. 4 capture has 19 active wars, Radiant Dawn first and two distinct finished results',async()=>{
 const {currentWarSnapshot}=await load();
 const d=JSON.parse(fs.readFileSync('wars.json','utf8'));
 const w=currentWarSnapshot({...d,snapshots:d.snapshots.filter(x=>x.id==='cove-2026-12-04-afternoon-war-report')});
 assert.equal(w.active,19);
 assert.deepEqual(w.activeWars.slice(0,3).map(x=>[x.name,x.remaining]),[['Radiant Dawn',3],['Duck Hunters United',132],['The Arcane Archives',150]]);
 assert.deepEqual(w.ended.map(x=>[x.name,x.ours,x.theirs]),[['1 INCH WINNERS',1500,0],['Helheim',51,1500]]);
});
