import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, advance, order, commandOptions, tileInfo, production } from '../web/domain/campaign/world.js';
import { createRoster } from '../web/domain/officers/roster.js';

const start = 1720000000000;
const minute = 60000;
function campaign(seed = 77) {
  return {world: createWorld(start, seed), roster: createRoster(seed)};
}
function send(state, type, params) {
  const choice = commandOptions(state, params).find(option => option.type === type);
  assert.ok(choice?.ok, choice?.reason || type);
  const result = order(state, type, params);
  assert.ok(result.ok, result.message);
  return choice;
}
function finish(state, team) {
  advance(state, state.world.armies[team].busy.at);
}

test('seeded landscape, contiguous marches and independent army queues', () => {
  const state = campaign();
  assert.deepEqual(state, campaign());
  assert.notDeepEqual(state.world.tiles, campaign(78).world.tiles);
  assert.equal(state.world.tiles.length, 30);
  const before = structuredClone(state);
  assert.equal(order(state, 'siege', {tile:17, team:0}).ok, false);
  assert.deepEqual(state, before);
  const startIncome = production(state.world);
  assert.equal(tileInfo(state,13).troops, null);
  send(state, 'scout', {team:1, tile:6});
  send(state, 'march', {team:0, tile:13});
  assert.equal(order(state, 'march', {team:0,tile:18}).ok, false);
  finish(state,1);
  assert.ok(tileInfo(state,6).troops > 0);
  finish(state,0);
  assert.equal(state.world.tiles[13].owner,'player');
  assert.ok(state.world.armies[0].troops < before.world.armies[0].troops);
  assert.ok(Object.keys(startIncome).some(k => production(state.world)[k] > startIncome[k]));
  assert.ok(state.world.reports.some(r => r.log.length));
});

test('recruitment and upgrades reserve resources and complete once, with monotonic time', () => {
  const state = campaign();
  const {world} = state;
  const grain = world.resources.grain;
  const army = world.armies[1];
  const quote = send(state,'recruit',{team:1});
  assert.equal(world.resources.grain, grain - quote.cost.grain);
  send(state,'upgrade',{building:'barracks'});
  assert.equal(order(state,'upgrade',{building:'farm'}).ok,false);
  const capacity = army.capacity;
  const before = structuredClone(state);
  advance(state,start - minute);
  assert.deepEqual(state,before);
  advance(state,Math.max(world.construction.at, army.busy.at));
  assert.equal(world.construction,null);
  assert.equal(army.busy,null);
  assert.ok(army.capacity > capacity);
  assert.ok(army.troops > before.world.armies[1].troops);
  assert.equal(world.buildings.barracks,2);
  const after = structuredClone(state);
  advance(state,world.now);
  assert.deepEqual(state,after);
});

test('future events, production remainder, saved queues and AI replay exactly through long absences', () => {
  const state = campaign(91);
  send(state,'upgrade',{building:'farm'});
  send(state,'march',{team:0,tile:13});
  send(state,'scout',{team:1,tile:18});
  const offline = JSON.parse(JSON.stringify(state));
  const horizon = start + 3*60*minute;
  for(let t = start+17531; t < horizon; t+=17531) advance(state,t);
  advance(state,horizon);
  advance(offline,horizon);
  assert.deepEqual(state,offline);
  assert.ok(offline.world.reports.some(r => r.title.includes('敌') || r.title.includes('失守')));
  const finishAt = start + 90*24*60*minute;
  advance(offline,finishAt);
  advance(state,state.world.endsAt);
  advance(state,finishAt);
  assert.deepEqual(state,offline);
  assert.equal(state.world.status,'lost');
  assert.equal(order(state,'recruit',{team:0}).ok,false);
});

test('blockade cuts supply, lure draws part of the garrison, repeated sieges can take a city', () => {
  const state = campaign();
  const {world} = state;
  // Isolate the siege rules at an already-established front.
  world.tiles[16].owner = 'player';
  send(state,'scout',{tile:17,team:0});
  finish(state,0);
  const initial = tileInfo(state,17);
  send(state,'blockade',{tile:17,team:0});
  finish(state,0);
  const isolated = tileInfo(state,17);
  assert.ok(isolated.troops < initial.troops);
  assert.ok(isolated.blockadedUntil > world.now);
  advance(state,world.now + minute);
  assert.equal(tileInfo(state,17).troops,isolated.troops);
  send(state,'lure',{tile:17,team:0});
  finish(state,0);
  const baited = tileInfo(state,17);
  assert.ok(baited.troops < isolated.troops);
  assert.equal(baited.wall,initial.wall);
  assert.ok(baited.troops > 0);
  let sieges = 0;
  while(world.status === 'playing' && sieges++ < 8) {
    send(state,'recruit',{team:0});
    finish(state,0);
    send(state,'siege',{tile:17,team:0});
    finish(state,0);
  }
  assert.equal(world.status,'won');
  assert.equal(world.tiles[17].owner,'player');
});

test('season deadline adjudicates campaigns and permits no further production', () => {
  const state = campaign();
  const {world} = state;
  world.nextAiAt = world.endsAt + minute;
  advance(state,world.endsAt + 1000);
  assert.equal(world.status,'lost');
  assert.equal(world.now,world.endsAt);
  const frozen = structuredClone(state);
  advance(state,world.endsAt + 300*minute);
  assert.deepEqual(state,frozen);
});

test('repeated patrols pay out only on return and burn provisions and soldiers', () => {
  const state = campaign();
  const {world,roster} = state;
  const troops = world.armies[1].troops;
  const grain = world.resources.grain;
  const tickets = roster.tickets;
  const insight = roster.insight;
  for(let trip=0;trip<2;trip++) {
    send(state,'patrol',{team:1,tile:world.home});
    assert.equal(roster.tickets,tickets+trip);
    assert.equal(order(state,'patrol',{team:1,tile:world.home}).ok,false);
    finish(state,1);
  }
  assert.equal(roster.tickets,tickets+2);
  assert.equal(roster.insight,insight+8);
  assert.ok(world.armies[1].troops < troops);
  assert.ok(world.resources.grain < grain);
  assert.equal(world.reports.filter(entry => entry.title.includes('巡边归营')).length,2);
});

test('damaged neutral garrisons recover locally while the old reconnaissance stays dated', () => {
  const state = campaign();
  const {world} = state;
  world.armies[0].troops=150;
  send(state,'march',{team:0,tile:13});
  finish(state,0);
  const first=tileInfo(state,13);
  assert.equal(first.owner,'neutral');
  assert.ok(first.troops < world.tiles[13].maxGarrison);
  advance(state,world.now+2*minute);
  assert.equal(tileInfo(state,13).troops,first.troops);
  assert.equal(tileInfo(state,13).reportAt,first.reportAt);
  send(state,'scout',{team:1,tile:13});
  finish(state,1);
  const revised=tileInfo(state,13);
  assert.ok(revised.troops > first.troops);
  assert.ok(revised.reportAt > first.reportAt);
  advance(state,world.now+31*minute);
  assert.equal(tileInfo(state,13).troops,null);
  assert.equal(tileInfo(state,13).reportAt,revised.reportAt);
});

test('an AI column mobilises actual troops and an assigned army can intercept it', () => {
  const state=campaign();
  const {world}=state;
  const tile=world.tiles[16];
  tile.owner='player';
  tile.garrison=35;
  advance(state,world.nextAiAt);
  const target=world.invasion;
  assert.equal(target.tile,tile.id);
  assert.ok(target.troops > 0 && world.enemy.reserve < target.troops);
  const hostileReserve=world.enemy.reserve;
  const army=world.armies[0];
  const soldiers=army.troops;
  send(state,'defend',{team:0,tile:tile.id});
  advance(state,target.at);
  assert.equal(world.invasion,null);
  assert.equal(army.busy,null);
  assert.ok(army.troops < soldiers);
  assert.ok(world.enemy.reserve <= hostileReserve+target.troops);
  assert.ok(world.reports.some(r=>r.log.some(line=>line.includes('援军 '+soldiers))));
});

test('a new campaign can win along a contiguous route using only normal commands', () => {
  const state=campaign(77);
  const {world}=state;
  const march=(type,tile,team=0)=>{
    send(state,type,{tile,team});
    finish(state,team);
  };
  const refill=team=>{
    while(world.armies[team].troops<world.armies[team].capacity) march('recruit',world.home,team);
  };
  for(const tile of [13,14,15,16]){
    if(world.armies[0].troops<600) refill(0);
    march('march',tile);
    assert.equal(world.tiles[tile].owner,'player');
  }
  march('blockade',17,1);
  refill(0);
  march('lure',17);
  for(let tries=0;tries<5 && world.status==='playing';tries++){
    if(world.armies[0].troops<450) refill(0);
    if(world.tiles[16].owner!=='player') march('march',16);
    march('siege',17);
  }
  assert.equal(world.status,'won');
  assert.equal(world.tiles[17].owner,'player');
});

test('field reconnaissance reveals counterplay, and reconnaissance reduces ambush casualties', () => {
  const blind = campaign();
  blind.world.tiles[13].doctrine='ambush';
  const informed=structuredClone(blind);
  assert.equal(tileInfo(informed,13).doctrine,null);
  send(informed,'scout',{team:1,tile:13});
  finish(informed,1);
  const intel=tileInfo(informed,13);
  assert.equal(intel.doctrine,'伏弩守道');
  assert.match(intel.doctrineText,/四分之一/);
  assert.match(informed.world.reports[0].text,/伏弩守道/);
  advance(blind,informed.world.now);
  for(const state of [blind,informed]){
    send(state,'march',{team:0,tile:13});
    finish(state,0);
  }
  const logs = state=>state.world.reports.flatMap(entry=>entry.log).join('\n');
  assert.match(logs(blind),/缺少军情/);
  assert.match(logs(informed),/已有军情/);
  assert.ok(informed.world.armies[0].troops > blind.world.armies[0].troops);
});

test('stakes penalise cavalry leads and relief casualties can be prevented by a wedge formation', () => {
  function engage(doctrine,team,formation,troops){
    const state=campaign();
    state.world.tiles[13].doctrine=doctrine;
    state.roster.formations[team]=formation;
    state.world.armies[team].troops=troops;
    send(state,'march',{team,tile:13});
    finish(state,team);
    return state.world.reports.flatMap(entry=>entry.log).join('\n');
  }
  assert.match(engage('stakes',0,'line',520),/骑兵主将遭拒马截击，进场损兵 [1-9]/);
  assert.match(engage('stakes',1,'line',520),/步弓主将率部通过，进场损兵 0/);
  assert.match(engage('relief',0,'line',150),/轮换伤兵，救回 [1-9]/);
  assert.match(engage('relief',0,'wedge',150),/打断轮换，救回 0/);
});

test('fortress doctrines change food lost, troops that sortie and actual wall durability', () => {
  function sortie(doctrine,type){
    const state=campaign();
    const tile=state.world.tiles[17];
    state.world.tiles[16].owner='player';
    tile.doctrine=doctrine;
    tile.garrison=type==='siege' ? 0 : 360;
    send(state,'scout',{team:1,tile:17});
    finish(state,1);
    assert.ok(tileInfo(state,17).doctrineText);
    send(state,type,{team:0,tile:17});
    finish(state,0);
    return tile;
  }
  assert.ok(sortie('depots','blockade').stores > sortie('sortie','blockade').stores);
  assert.ok(sortie('sortie','lure').garrison < sortie('ramparts','lure').garrison);
  assert.ok(sortie('ramparts','siege').wall > sortie('depots','siege').wall);
  const older=campaign();
  const next=older.world.tiles[13];
  delete next.doctrine;
  send(older,'scout',{team:1,tile:13});
  finish(older,1);
  assert.ok(tileInfo(older,13).doctrine);
});

function stageInterception(attackers = 650) {
  const state=campaign(44);
  const {world}=state;
  const tile=world.tiles[16];
  tile.owner='player';
  tile.doctrine='stakes';
  tile.garrison=60;
  world.armies[0].troops=140;
  world.armies[1].troops=390;
  world.enemy.reserve-=attackers;
  world.invasion={from:17,tile:tile.id,troops:attackers,at:world.now+minute,style:'archer'};
  send(state,'defend',{team:0,tile:tile.id});
  send(state,'defend',{team:1,tile:tile.id});
  return state;
}
test('two interceptions independently use each lineup, formation and allocation; offline resolution matches', () => {
  const base=stageInterception();
  const variant=structuredClone(base);
  variant.roster.formations[1]='ring';
  variant.roster.allocations[1]='lead';
  const offline=JSON.parse(JSON.stringify(variant));
  const at=base.world.invasion.at;
  advance(base,at);
  advance(variant,at-1);
  advance(variant,at);
  advance(offline,at);
  assert.deepEqual(variant,offline);
  const log=variant.world.reports[0].log;
  const lead=log.findIndex(line=>line.includes('云麾军接战'));
  const rear=log.findIndex(line=>line.includes('横江军接战'));
  assert.ok(lead>=0 && rear>lead);
  const firstLog=log.slice(lead,rear).join('\n');
  const secondLog=log.slice(rear).join('\n');
  assert.match(firstLog,/赵云/);
  assert.match(firstLog,/平列阵/);
  assert.match(secondLog,/黄盖/);
  assert.match(secondLog,/环盾阵/);
  assert.equal(base.world.armies[0].troops,variant.world.armies[0].troops);
  const outcome=state=>[state.world.armies[1].troops,state.world.enemy.reserve,state.world.tiles[16].garrison];
  assert.notDeepEqual(outcome(base),outcome(variant));
});

test('changing only the second army can turn defeat into victory, and every surviving soldier has one destination', () => {
  const baseline=stageInterception();
  const switched=structuredClone(baseline);
  switched.roster.teams[1].reverse();
  const initialReserve=baseline.world.enemy.reserve;
  for(const state of [baseline,switched]){
    const {world}=state;
    const initial=[...world.armies.map(a=>a.troops)];
    advance(state,world.invasion.at);
    const log=world.reports[0].log;
    const rows=log.filter(s=>s.includes('结算 · 损兵'));
    assert.equal(rows.length,2);
    const nextWave=Number(rows[0].match(/敌余 (\d+)/)[1]);
    assert.ok(log.some(s=>s.includes('横江军接战')&&s.includes('接敌 '+nextWave+'。')));
    for(const [i,row] of rows.entries()) {
      const [,lost,returned]=row.match(/损兵 (\d+)，归营 (\d+)/).map(Number);
      assert.equal(lost+returned,initial[i]);
      assert.equal(world.armies[i].troops,returned);
    }
    const [,departed,survivors,detached]=log.at(-1).match(/敌军出战 (\d+)，余兵 (\d+)，其中 (\d+)/).map(Number);
    assert.equal(departed,650);
    assert.ok(survivors<=departed && detached<=survivors);
    assert.equal(world.enemy.reserve-initialReserve+detached,survivors);
    if(detached) assert.equal(world.tiles[16].garrison,detached);
  }
  assert.equal(baseline.world.tiles[16].owner,'enemy');
  assert.equal(switched.world.tiles[16].owner,'player');
  assert.equal(switched.world.tiles[16].garrison,60);
});

test('changing only second-army tactics, formation or allocation affects its own engagement', () => {
  function fightWith(configure) {
    const state=stageInterception(480);
    configure(state.roster);
    advance(state,state.world.invasion.at);
    return state.world.armies.map(army=>army.troops);
  }
  const baseline=fightWith(()=>{});
  for(const configure of [
    roster=>{roster.formations[1]='ring';},
    roster=>{roster.allocations[1]='lead';},
    roster=>{Object.assign(roster.owned.huanggai,{awakened:true,tactics:['rush','brace']});}
  ]) {
    const actual=fightWith(configure);
    assert.equal(actual[0],baseline[0]);
    assert.notEqual(actual[1],baseline[1]);
  }
  const quick=stageInterception(160);
  advance(quick,quick.world.invasion.at);
  assert.equal(quick.world.armies[1].troops,390);
  assert.ok(quick.world.reports[0].log.some(line=>line.includes('横江军待命')));
  assert.equal(quick.world.tiles[16].garrison,60);
});
