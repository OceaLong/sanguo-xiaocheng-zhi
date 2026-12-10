import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,createSeasonWorld,order} from '../web/domain/campaign/world.js';
import {createRoster} from '../web/domain/officers/roster.js';
import {npcXp} from '../web/domain/officers/experience.js';
import {openSession} from '../web/platform/session.js';

const hour=3600000;
const start=86000000;
function fresh(seed=77) {
  return {version:2,world:createSeasonWorld(start,seed),roster:createRoster(seed)};
}
function send(s,type,tile,team=0){
  const result=order(s,type,{tile,team});
  assert.ok(result.ok,result.message);
  return s.world.armies[team].busy;
}
const battles=w=>w.reports.flatMap(report=>report.engagements || []);

test('a connected land order pays 250 per deployed general on 300 net kills and freezes the pre-battle lineup',()=>{
  const s=fresh();
  const [a,b,c]=s.roster.teams[0];
  Object.assign(s.roster.owned[a],{level:40,xp:0});
  Object.assign(s.roster.owned[b],{level:39,xp:584});
  const t=s.world.tiles[13];
  Object.assign(t,{level:3,garrison:300,maxGarrison:300,doctrine:'relief'});
  s.world.armies[0].troops=820;
  const job=send(s,'march',13);
  advance(s,job.at);
  assert.equal(t.owner,'player');
  assert.equal(battles(s.world).length,1);
  const [combat]=battles(s.world);
  assert.equal(combat.source,'npc');
  assert.equal(combat.netKills,300);
  assert.deepEqual(combat.receipts.map(r=>[r.id,r.credited,r.discarded]),[[a,0,250],[b,1,249],[c,250,0]]);
  assert.deepEqual(combat.snapshot.officers.map(o=>o.level),[40,39,1]);
  assert.deepEqual(combat.snapshot.officers.map(o=>o.id),[a,b,c]);
  assert.equal(combat.snapshot.enemy.troops,300);
  assert.equal(s.roster.owned[b].level,40);
  assert.ok(s.world.appliedBattles[combat.battleId]);
  assert.equal(s.world.reports.find(r=>r.engagements).log.some(line=>line.includes('舍弃 249')),true);
  for(let n=0;n<81;n++){
    const scout=send(s,'scout',18,1);
    advance(s,scout.at);
  }
  assert.equal(s.world.reports.length,80);
  assert.equal(battles(s.world).length,0);
  const count=s.world.serial,stock=structuredClone(s.roster);
  const retry=s.world.now+1;
  s.world.armies[0].busy={...job,at:retry};
  advance(s,retry);
  assert.deepEqual(s.roster,stock);
  assert.equal(s.world.serial,count);
});

test('a twenty-day absence with an old queued battle yields the same orders, XP and stock as hourly play',()=>{
  const offline=fresh();
  send(offline,'march',13);
  send(offline,'scout',18,1);
  for(const army of offline.world.armies) delete army.busy.actionId;
  delete offline.world.actionSerial;
  delete offline.world.appliedBattles;
  const online=structuredClone(offline);
  for(let n=1;n<=20*24;n++) advance(online,start+n*hour);
  const end=start+20*24*hour;
  advance(offline,end);
  assert.deepEqual(offline,online);
  assert.ok(offline.roster.owned[offline.roster.teams[0][0]].level>1);
  assert.ok(Object.keys(offline.world.appliedBattles).some(id=>id.includes('old-0-march')));
  const reopened=structuredClone(offline);
  advance(reopened,end);
  assert.deepEqual(reopened,offline);
});

test('relief saves, city sortie, and empty walls get only the net casualties from the actual engagement',()=>{
  const s=fresh(44),w=s.world;
  w.armies[0].troops=90;
  Object.assign(w.tiles[13],{level:3,garrison:400,maxGarrison:400,doctrine:'relief'});
  const approach=send(s,'march',13);
  advance(s,approach.at);
  const field=battles(w)[0];
  assert.equal(field.snapshot.deployed,90);
  assert.ok(w.tiles[13].garrison>0);
  assert.equal(field.netKills,400-w.tiles[13].garrison);
  assert.ok(w.reports.find(r=>r.engagements).log.some(line=>/救回 [1-9]/.test(line)));
  assert.equal(field.receipts[0].credited,npcXp(field.netKills,3));

  w.tiles[14].owner='player';
  w.nextAiAt=w.endsAt+hour;
  advance(s,start+72*hour);
  const t=w.tiles[8];
  Object.assign(t,{garrison:400,maxGarrison:400,doctrine:'sortie'});
  const scout=send(s,'scout',8,1);advance(s,scout.at);
  const cut=send(s,'blockade',8,1);advance(s,cut.at);
  assert.equal(battles(w).length,1);
  const g=t.garrison;
  const lure=send(s,'lure',8,1);advance(s,lure.at);
  const sortie=battles(w)[0];
  assert.equal(sortie.netKills,g-t.garrison);
  assert.ok(sortie.snapshot.enemy.troops<g);
  t.garrison=0;t.recoveryPool=0;
  const siege=send(s,'siege',8,1);advance(s,siege.at);
  assert.equal(battles(w)[0].netKills,0);
  assert.ok(battles(w)[0].receipts.every(r=>r.credited===0));
});

test('two defending armies split the actual invading column; waiting troops and the garrison award no officer XP',()=>{
  for(const troops of [650,80]){
    const s=fresh(44),w=s.world,t=w.tiles[16];
    Object.assign(t,{owner:'player',garrison:60,doctrine:'stakes'});
    w.armies[0].troops=140;w.armies[1].troops=390;
    w.invasion={from:17,tile:16,troops,at:w.now+60000,style:'archer',enemyLevel:3};
    send(s,'defend',16,0);send(s,'defend',16,1);
    advance(s,w.invasion.at);
    const entries=battles(w);
    const report=w.reports.find(r=>r.engagements);
    assert.equal(report.garrison.owner,'player');
    assert.equal(report.garrison.initial,60);
    assert.ok(report.garrison.survivors>=0 && report.garrison.survivors<=60);
    assert.equal(entries.length,troops===650?2:1);
    let remaining=troops;
    for(const e of entries){
      assert.equal(e.snapshot.enemy.troops,remaining);
      assert.equal(e.enemyLevel,3);
      assert.ok(e.snapshot.deployed>0);
      assert.ok(e.receipts.every(r=>r.credited===npcXp(e.netKills,3)));
      remaining-=e.netKills;
    }
    if(troops===650) assert.ok(remaining>0);
    else assert.equal(s.roster.owned.huanggai.level??1,1);
  }
});

test('a failed persisted battle reopens from the accepted order and applies its battle report only once',()=>{
  let raw='',now=start,writable=true;
  const store={read:()=>raw,write:value=>{if(writable)raw=value;return writable;}};
  const open=()=>openSession(store,()=>now,()=>fresh(),advance);
  const live=open();
  live.act(s=>send(s,'march',13));
  const committed=raw;
  now=live.state.world.armies[0].busy.at+1;
  writable=false;
  assert.throws(()=>live.tick(),/存档写入失败/);
  assert.equal(raw,committed);
  assert.deepEqual(live.state,JSON.parse(committed));
  writable=true;
  const recovered=open();
  assert.equal(battles(recovered.state.world).length,1);
  assert.equal(battles(recovered.state.world)[0].receipts.length,3);
  const after=raw;
  assert.deepEqual(open().state,recovered.state);
  assert.equal(raw,after);
});

test('a previously settled invasion and an orphaned defend order return the army without replaying losses',()=>{
  const s=fresh(88),w=s.world;
  Object.assign(w.tiles[16],{owner:'player',garrison:60,doctrine:'stakes'});
  const attack={actionId:101,from:17,tile:16,troops:240,at:w.now+60000,style:'archer',enemyLevel:3};
  w.invasion={...attack};
  const defend=send(s,'defend',16);
  advance(s,attack.at);
  const serial=w.serial, roster=structuredClone(s.roster), troops=w.armies[0].troops;
  w.invasion={...attack,at:w.now+60000};
  w.armies[0].busy={...defend,at:w.invasion.at};
  advance(s,w.invasion.at);
  assert.equal(w.armies[0].busy,null);
  assert.equal(w.armies[0].troops,troops);
  assert.deepEqual(s.roster,roster);
  assert.equal(w.serial,serial);
  w.armies[0].busy={...defend,at:w.now+60000};
  advance(s,w.armies[0].busy.at);
  assert.equal(w.armies[0].busy,null);
  assert.deepEqual(s.roster,roster);
  const now=w.now;
  advance(s,now+hour);
  assert.equal(w.now,now+hour);
});
