const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=fs.readFileSync('cove-card-stats.js','utf8');
const ts=Date.parse('2026-12-04T23:00:32Z');
const captain={name:'Captain P Willy'};
const seed={version:1,snapshots:[
 {metric:'player',ts,entries:[{name:captain.name,total:4728},{name:'Alastor121',total:0}]},
 {metric:'npc',ts,entries:[{name:captain.name,total:16665}]},
 {metric:'steps',ts,entries:[{name:captain.name,total:70519}]},
]};
function mock(live,initial=seed){
 const scope={window:{},AbortSignal,fetch:async path=>{const d=path.startsWith('https:')?live:initial;return {ok:!!d,json:async()=>d};}};
 vm.runInNewContext(code,scope);
 return scope.window.willyCoveCardStats;
}
test('verified baseline fallback keeps recorded zero distinct from absent',async()=>{
 const app=mock(null);
 await app.load();
 assert.equal(app.forCard(captain).npc.total,16665);
 const alastor=app.forCard({name:'Alastor121'});
 assert.equal(alastor.player.total,0);
 assert.equal(alastor.npc.total,null);
 assert.equal(alastor.steps.total,null);
 assert.match(app.markup(captain),/70,519/);
 assert.match(app.markup(captain),/leaderboards.html\?stat=steps/);
 assert.match(app.markup({name:'Alastor121'}),/aria-label="Not recorded"/);
});
test('live totals take precedence without reviving a missing name from the baseline',async()=>{
 const live={version:1,boards:{player:{all:{status:'ready',latestAt:ts+10000,entries:[{name:' captain p willy ',total:4800}]}}}};
 const app=mock(live);await app.load();
 assert.equal(app.forCard(captain).player.total,4800);
 assert.equal(app.forCard({name:'Alastor121'}).player.total,null);
 assert.equal(app.forCard(captain).steps.total,70519);
 assert.equal(app.forCard({name:'Captain Willy'}).player.total,null);
 assert.equal(app.forCard({name:'???'}),null);
});
test('duplicate identities fail safely and legitimate zero is not replaced',async()=>{
 const live={version:1,boards:{steps:{all:{status:'ready',latestAt:ts,entries:[{name:captain.name,total:10},{name:captain.name.toLowerCase(),total:90},{name:'DARDMAN',total:0}]}}}};
 const app=mock(live);await app.load();
 assert.equal(app.forCard(captain).steps.total,null);
 assert.equal(app.forCard({name:'DARDMAN'}).steps.total,0);
});
