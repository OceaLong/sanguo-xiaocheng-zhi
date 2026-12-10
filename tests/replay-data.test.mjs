import test from 'node:test';
import assert from 'node:assert/strict';
import {fight,createRoster} from '../web/domain/officers/roster.js';
import {createSeasonWorld,advance,order} from '../web/domain/campaign/world.js';
import {replayFrames,replayStats} from '../web/domain/campaign/replay-data.js';

test('tracing does not change any combat roll, stats reconcile every hit and include real recovery',()=>{
  let healed=false,distinguished=false;
  for(let seed=1;seed<=60;seed++){
    const roster=createRoster(seed),enemy={troops:520,style:'shield',level:3,terrain:'plain',kind:'land'},trace=[];
    const original=fight(roster,1,520,enemy,seed),observed=fight(roster,1,520,enemy,seed,trace);
    assert.deepEqual(original,observed);
    const report={engagements:[{team:1,snapshot:{officers:roster.teams[1].map(id=>({id})),enemy,deployed:520},divisions:observed.divisions,trace}]};
    const frames=replayFrames(report),[stats]=replayStats(report);
    assert.equal(frames[0].round,0);assert.equal(frames.at(-1).enemy.troops,observed.enemyLeft);
    assert.deepEqual(frames.at(-1).friendly.map(g=>g.troops),observed.divisions.map(d=>d.left));
    assert.equal(stats.officers.reduce((n,o)=>n+o.directDamage,0)+stats.ongoingDamage+stats.counterDamage,520-observed.enemyLeft);
    stats.officers.forEach((o,i)=>{assert.equal(o.losses,observed.divisions[i].initial-observed.divisions[i].left);assert.equal(o.directDamage,o.plainHitDamage+o.skillHitDamage);});
    assert.ok(frames.filter(f=>f.action).every(f=>f.actorId && f.skills.length));
    assert.ok(frames.filter(f=>!f.action).every(f=>!f.skills.length));
    healed ||=stats.officers.some(o=>o.recovered>0);
    distinguished ||=stats.officers.some(o=>o.skillHitDamage>0 && o.plainHitDamage>0);
  }
  assert.ok(healed);assert.ok(distinguished);
});
test('a real multiarmy defense keeps separate waves with frozen troops; legacy and noncombat do not manufacture replay data',()=>{
 const s={world:createSeasonWorld(1000,44),roster:createRoster(44)},w=s.world;
 Object.assign(w.tiles[16],{owner:'player',garrison:60,doctrine:'stakes'});w.armies[0].troops=140;w.armies[1].troops=390;
 w.invasion={from:17,tile:16,troops:650,at:w.now+60000,style:'archer',enemyLevel:3};
 for(const team of [0,1])assert.ok(order(s,'defend',{tile:16,team}).ok);
 advance(s,w.invasion.at);
 const r=w.reports.find(x=>x.engagements),frames=replayFrames(r);
 assert.deepEqual(frames.filter(f=>f.round===0).map(f=>f.team),[0,1]);
 assert.deepEqual(replayStats(r).map(g=>g.team),[0,1]);
 const legacy=structuredClone(r);for(const e of legacy.engagements)delete e.trace;
 assert.deepEqual(replayFrames(legacy),[]);assert.deepEqual(replayStats(legacy),[]);
 assert.deepEqual(replayFrames({log:r.log}),[]);
});
test('a rolled skill whose condition fails does not trigger a portrait or a skill count',()=>{
  const roster=createRoster(12),trace=[];
  roster.owned.guojia=structuredClone(roster.owned.zhaoyun);roster.owned.guojia.tactics=['',''];
  roster.teams[0][0]='guojia';
  const enemy={troops:110,style:'shield',level:1,terrain:'plain',kind:'land'};
  const result=fight(roster,0,550,enemy,72,trace);
  assert.ok(result.log.some(l=>l.includes('条件未达·远候粮道')));
  const snap={enemy,deployed:550,officers:roster.teams[0].map(id=>({id,tactics:roster.owned[id].tactics}))};
  const r={engagements:[{snapshot:snap,team:0,divisions:result.divisions,trace}]};
  assert.ok(replayFrames(r).filter(f=>f.actorId==='guojia').every(f=>!f.action));
  assert.equal(replayStats(r)[0].officers[0].skills[0].triggers,0);
});
test('relief and post-battle defenders are counted distinctly from damage dealt',()=>{
  const s={world:createSeasonWorld(1000,44),roster:createRoster(44)},w=s.world;
  w.armies[0].troops=90;Object.assign(w.tiles[13],{level:3,garrison:400,maxGarrison:400,doctrine:'relief'});
  assert.ok(order(s,'march',{tile:13,team:0}).ok);advance(s,w.armies[0].busy.at);
  const r=w.reports.find(e=>e.engagements),[stats]=replayStats(r);
  assert.ok(stats.enemyRecovered>0);
  assert.equal(stats.opponentNetLoss,400-w.tiles[13].garrison);
  assert.equal(stats.officers.reduce((n,o)=>n+o.directDamage,0)+stats.ongoingDamage+stats.counterDamage-stats.enemyRecovered,stats.opponentNetLoss);
});
test('normal baseline and attributed tactics share the same roll, cap at actual losses, and preserve old reports',()=>{
 const r=createRoster(19),enemy={troops:520,style:'shield',level:3,terrain:'plain',kind:'land'};
 let namedDamage=0,namedHealing=0,shared=0;
 for(let seed=1;seed<=50;seed++){
   const team=seed%2,trace=[],fightResult=fight(r,team,520,enemy,seed,trace);
   const report={engagements:[{team,snapshot:{enemy,deployed:520,officers:r.teams[team].map(id=>({id,tactics:r.owned[id].tactics}))},divisions:fightResult.divisions,trace}]};
   const [w]=replayStats(report);assert.ok(w.hasAttribution);
   const skillHit=w.officers.reduce((n,o)=>n+o.skillDamage,0)+w.ongoingDamage+w.counterDamage;
   const named=w.officers.flatMap(o=>o.skills).reduce((n,s)=>n+s.damage,0);
   assert.equal(named+w.sharedDamage,skillHit);
   assert.equal(w.officers.flatMap(o=>o.skills).reduce((n,s)=>n+s.healing,0)+w.sharedHealing,w.officers.reduce((n,o)=>n+o.recovered,0));
   for(const o of w.officers){assert.equal(o.baseDamage+o.skillDamage,o.directDamage);assert.ok(o.baseDamage>=0 && o.skillDamage>=0);}
   namedDamage+=named;namedHealing+=w.officers.flatMap(o=>o.skills).reduce((n,s)=>n+s.healing,0);shared+=w.sharedDamage;
   const old=structuredClone(report);old.engagements[0].trace=trace.map(row=>row.slice(0,7));
   assert.ok(!replayStats(old)[0].hasAttribution);assert.equal(replayFrames(old).length,replayFrames(report).length);
 }
 assert.ok(namedDamage>0 && namedHealing>0 && shared>0);
 const t=[],tiny={...enemy,troops:1};fight(r,0,520,tiny,9,t);
 const hit=t.find(a=>a[1]==='officer');assert.equal(hit[7].base,1);assert.ok(!hit[7].damage?.length);
});
test('all commanders reconcile damage and healing across terrains and troop matchups',async()=>{
 const {GENERALS,TACTICS}=await import('../web/domain/officers/roster.js');
 const {createOfficerCard}=await import('../web/domain/officers/advancement.js');
 const ids=Object.keys(GENERALS),styles=['shield','archer','cavalry'],fields=['plain','forest','hill','city','water'];
 for(const [i,id] of ids.entries()){
   const roster=createRoster(i),team=[id,ids[(i+17)%ids.length],ids[(i+39)%ids.length]];
   for(const [slot,general] of team.entries()){
     const card=roster.owned[general]=createOfficerCard();
     const pool=Object.values(TACTICS).filter(t=>!t.styles.length || t.styles.includes(GENERALS[general].style));
     if(pool.length)card.tactics[0]=pool[(i+slot)%pool.length].id;
   }
   roster.teams[0]=team;
   for(let seed=1;seed<=5;seed++){
     const trace=[],army=140+85*seed,terrain=fields[(seed+i)%5],enemy={troops:125+93*((seed+i)%9),style:styles[(i+seed)%3],level:(i%5)+1,terrain,kind:terrain==='city'?'city':'land'};
     const result=fight(roster,0,army,enemy,i*47+seed,trace);
     assert.deepEqual(fight(roster,0,army,enemy,i*47+seed),result);
     const snap={enemy,deployed:army,officers:team.map(id=>({id,tactics:roster.owned[id].tactics}))};
     const [w]=replayStats({engagements:[{team:0,snapshot:snap,divisions:result.divisions,trace}]});
     const named=w.officers.flatMap(o=>o.skills);
     assert.ok(w.sharedDamage>=0 && w.sharedHealing>=0);
     assert.equal(w.officers.reduce((n,o)=>n+o.baseDamage,0)+w.sharedDamage+named.reduce((n,s)=>n+s.damage,0),enemy.troops-result.enemyLeft);
     assert.ok(named.every(s=>s.triggers>0 || s.damage+s.healing===0));
   }
 }
});
test('opposing force totals preserve pre-rescue hits, postbattle recovery and independent reinforcements in old and new traces',async()=>{
 const {renderReportStats}=await import('../web/ui/reports/report-statistics.js'),ids=['zhaoyun','fazheng','liaohua'];
 const wave=(team,enemy,before,after,left,rescue,netKills)=>({
   team,snapshot:{deployed:before.reduce((a,b)=>a+b,0)+7,enemy:{troops:enemy,style:'archer'},officers:ids.map(id=>({id}))},
   divisions:ids.map((id,i)=>({id,initial:before[i],left:after[i]})),netKills,
   trace:[[1,'enemy',1,after,enemy,[],rescue],[1,'officer',0,after,left,[],0]],
 });
 const r={engagements:[wave(0,244,[20,30,40],[15,10,35],140,3,104),wave(1,140,[90,80,70],[86,74,70],120,0,16)]};
 const [first,second]=replayStats(r);
 assert.deepEqual(first.opponent,{style:'弓军',attacks:1,damage:33,allyRescued:3,initial:244,remaining:140,recovered:0});
 assert.deepEqual(second.opponent,{style:'弓军',attacks:1,damage:10,allyRescued:0,initial:140,remaining:124,recovered:4});
 for(const mode of ['officers','skills']){
   const html=renderReportStats(r,mode);assert.equal((html.match(/对阵部队 · 弓军/g)||[]).length,2);
   assert.match(html,/我方援旗救回 3/);assert.match(html,/对方战后救回 4/);
   assert.doesNotMatch(renderReportStats({log:['旧战斗记录']},mode),/对阵部队/);
 }
});

test('final battlefield totals include the local garrison after both reinforcement waves',async()=>{
  const {replayCompanies}=await import('../web/ui/reports/replay-scene.js');
  const {renderPlaybackFrame,renderPlaybackResult}=await import('../web/ui/reports/battle-playback.js');
  const s={world:createSeasonWorld(1000,44),roster:createRoster(44)},w=s.world;
  Object.assign(w.tiles[16],{owner:'player',garrison:120,doctrine:'stakes'});
  w.armies[0].troops=140;w.armies[1].troops=390;
  w.invasion={from:17,tile:16,troops:650,at:w.now+60000,style:'archer',enemyLevel:3};
  for(const team of [0,1])assert.ok(order(s,'defend',{tile:16,team}).ok);
  advance(s,w.invasion.at);
  const report=w.reports.find(x=>x.engagements?.length),steps=replayFrames(report),final=steps.at(-1);
  assert.equal(steps.at(-2).enemy.troops,394);
  assert.deepEqual(final.settlement.enemy,[650,323]);assert.deepEqual(final.settlement.friendly,[650,0]);
  assert.equal(final.enemy.troops,323);assert.equal(final.friendly[0].troops,0);
  assert.deepEqual(replayCompanies(final),[]);
  assert.match(renderPlaybackFrame(final,false),/当地驻军 120 → 0/);
  const old=structuredClone(report);delete old.battle;
  const partial=replayFrames(old).at(-1);
  assert.equal(partial.settlement,undefined);assert.match(partial.title,/本部收兵/);assert.equal(partial.enemy.troops,394);
  assert.match(renderPlaybackFrame(partial,false),/未记全场/);
  assert.match(renderPlaybackResult(old),/未记全场/);
  delete old.engagements[0].trace;assert.deepEqual(replayFrames(old),[]);
});
