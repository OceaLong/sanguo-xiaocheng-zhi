import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../web/domain/campaign/world.js';
import {createRoster} from '../web/domain/officers/roster.js';

const start = 1720000000000;
const minute = 60000;
const hour = 60 * minute;
const day = 24 * hour;
const fresh = (seed = 77) => ({world:rules.createSeasonWorld(start,seed), roster:createRoster(seed)});
const atDay = n => start + (n-1)*day;
const info = state => rules.seasonInfo(state.world);
const quote = (state,type,tile,team=0) => rules.commandOptions(state,{team,tile}).find(q=>q.type===type);
function finish(state,type,tile,team=0) {
  const result = rules.order(state,type,{tile,team});
  assert.ok(result.ok,result.message);
  rules.advance(state,state.world.armies[team].busy.at);
}

test('monthly stages open at elapsed 72, 240 and 480 hours; legacy worlds keep their seven-day rules', () => {
  const state=fresh();
  const {world}=state;
  assert.equal(world.endsAt,start+30*day);
  world.nextAiAt=world.endsAt+day;
  world.tiles[14].owner='player';
  world.tiles[16].owner='player';
  for(const [dayNo,phase,next] of [[1,'opening',4],[3,'opening',4],[4,'gates',11],[10,'gates',11],[11,'supply',21],[20,'supply',21],[21,'final',31],[30,'final',31]]) {
    rules.advance(state,atDay(dayNo));
    const season=info(state);
    assert.equal(season.day,dayNo);
    assert.equal(season.phase,phase);
    assert.equal(season.nextAt,atDay(next));
    assert.equal(season.totalDays,30);
    assert.ok(season.title && season.currentObjective);
    for(const id of [8,17]) {
      assert.equal(quote(state,'scout',id).ok,true);
      for(const type of ['blockade','lure','siege']) {
        assert.equal(quote(state,type,id).ok,dayNo >= (id===8?4:21));
      }
    }
  }
  const old={world:rules.createWorld(start,77),roster:createRoster()};
  old.world.tiles[16].owner='player';
  assert.equal(info(old).totalDays,7);
  assert.equal(info(old).phase,'legacy');
  assert.equal(quote(old,'siege',17).ok,true);
});

test('a long absence resolves the same mobilisations and gates as hourly play and protects both capitals for twenty days', () => {
  const online=fresh(24);
  const offline=JSON.parse(JSON.stringify(online));
  const target=atDay(21)+hour;
  const {world}=online;
  for(let t=start+hour;t<=target;t+=hour) {
    rules.advance(online,t);
    if(t<atDay(4)) {
      assert.equal(world.tiles[8].owner,'neutral');
      assert.equal(world.tiles[21].owner,'neutral');
      assert.ok(![8,21].includes(world.invasion?.tile));
    }
    if(t<atDay(21)) assert.notEqual(world.invasion?.tile,world.home);
  }
  rules.advance(offline,target);
  assert.deepEqual(offline,online);
  assert.equal(world.status,'playing');
  assert.equal(world.tiles[world.home].wall,world.tiles[world.home].maxWall);
  assert.ok(world.enemy.turn >= 20);
  assert.ok(world.tiles.filter(tile=>tile.owner==='enemy').length > 2);
});

test('mobilisation draws from the reserve and gives sixteen hours of warning, including for an undefended frontier', () => {
  const state=fresh();
  const {world}=state;
  world.tiles[16].owner='player';
  const stock=world.enemy.reserve;
  assert.equal(world.nextAiAt,start+8*hour);
  rules.advance(state,world.nextAiAt);
  assert.ok(world.invasion);
  assert.equal(world.invasion.tile,16);
  assert.equal(world.invasion.started,world.now);
  assert.equal(world.invasion.at-world.now,16*hour);
  assert.equal(world.nextAiAt-world.now,day);
  // Both original enemy tiles are full, so no levy was transferred to garrisons.
  const levy=170+30*world.enemy.level+2*8;
  assert.equal(world.enemy.reserve+world.invasion.troops,stock+levy);
  assert.equal(quote(state,'defend',16,1).duration,16*hour);
});

test('each mountain pass affects enemy supplies from day eleven and debits only the route that operated', () => {
  function turn(n,held,funded=true) {
    const state=fresh();
    const {world}=state;
    world.now=atDay(n);
    world.nextAiAt=world.now+1;
    const capital=world.tiles[17];
    capital.wall=250;
    capital.garrison=700;
    capital.stores=350;
    for(const id of held) world.tiles[id].owner='player';
    if(!funded) Object.assign(world.resources,{grain:89,wood:59});
    rules.advance(state,world.nextAiAt);
    return state;
  }
  const neither=turn(11,[]),north=turn(11,[8]),south=turn(11,[21]),both=turn(11,[8,21]);
  const cap=s=>s.world.tiles[17];
  assert.equal(north.world.resources.grain,neither.world.resources.grain-90);
  assert.equal(north.world.resources.wood,neither.world.resources.wood);
  assert.equal(south.world.resources.wood,neither.world.resources.wood-60);
  assert.equal(south.world.resources.grain,neither.world.resources.grain);
  assert.ok(cap(north).stores<cap(neither).stores);
  assert.ok(cap(north).garrison<cap(neither).garrison);
  assert.equal(cap(north).wall,cap(neither).wall);
  assert.equal(cap(south).wall,250-24);
  assert.equal(cap(both).wall,cap(south).wall);
  assert.equal(cap(both).garrison,cap(north).garrison);
  assert.deepEqual(info(both).benefits.map(b=>b.active),[true,true]);
  assert.deepEqual(info(north).benefits.map(b=>b.held),[true,false]);
  const early=turn(10,[8,21]),poor=turn(11,[8,21],false);
  for(const s of [early,poor]) {
    assert.equal(cap(s).garrison,cap(neither).garrison);
    assert.equal(cap(s).wall,cap(neither).wall);
  }
  assert.equal(poor.world.resources.grain,89);
  assert.equal(poor.world.resources.wood,59);
});

test('the final instant settles an arriving siege before timeout and freezes both terminal outcomes', () => {
  for(const arriveOnTime of [true,false]) {
    const state=fresh();
    const {world}=state;
    world.nextAiAt=world.endsAt+day;
    rules.advance(state,atDay(30));
    const cap=world.tiles[17];
    world.tiles[16].owner='player';
    cap.wall=1;
    cap.garrison=0;
    const duration=quote(state,'siege',17).duration;
    rules.advance(state,world.endsAt-duration+(arriveOnTime?0:1));
    assert.ok(rules.order(state,'siege',{tile:17}).ok);
    rules.advance(state,world.endsAt+day);
    assert.equal(world.status,arriveOnTime?'won':'lost');
    assert.equal(world.now,world.endsAt);
    assert.equal(info(state).day,30);
    assert.equal(info(state).nextAt,null);
    assert.equal(world.armies[0].busy,null);
    const frozen=structuredClone(state);
    rules.advance(state,world.endsAt+40*day);
    assert.deepEqual(state,frozen);
  }
});

test('normal orders can retake a connected route and win on day 21 without either supply pass', () => {
  const state=fresh();
  const {world}=state;
  assert.equal(quote(state,'scout',13,1).duration,8000);
  assert.ok(quote(state,'march',13).duration>=minute);
  finish(state,'scout',13,1);
  finish(state,'march',13);
  for(let level=1;level<5;level++){
    const upgrade=rules.order(state,'upgrade',{building:'barracks'});
    assert.ok(upgrade.ok,upgrade.message);
    rules.advance(state,world.construction.at);
  }
  rules.advance(state,atDay(21));
  for(const tile of [13,14,15,16,17]){
    for(let tries=0;tries<8 && world.tiles[tile].owner!=='player';tries++){
      while(world.armies[0].troops<world.armies[0].capacity*.85) finish(state,'recruit',12);
      if(tile===17 && tries===0) finish(state,'blockade',tile,1);
      finish(state,tile===17?'siege':'march',tile);
    }
    assert.equal(world.tiles[tile].owner,'player');
  }
  assert.equal(world.status,'won');
  assert.equal(info(state).day,21);
  assert.deepEqual(info(state).benefits.map(b=>b.held),[false,false]);
});

test('three visits per day can secure both routes through normal orders and run both interdictions offline', () => {
  const state=fresh();
  const {world}=state;
  const paths=[[13,14,8],[18,19,20,21]];
  for(let visit=start;visit<=atDay(11);visit+=8*hour) {
    rules.advance(state,visit);
    if(world.buildings.barracks<5 && !world.construction)
      rules.order(state,'upgrade',{building:'barracks'});
    for(const [team,path] of paths.entries()) {
      const army=world.armies[team];
      if(army.busy) continue;
      const pass=path.at(-1);
      const target=path.find(id=>world.tiles[id].owner!=='player');
      if(army.troops<Math.min(750,army.capacity*.8))
        rules.order(state,'recruit',{team,tile:world.home});
      else if(world.tiles[pass].owner==='player' && world.invasion?.tile===pass)
        rules.order(state,'defend',{team,tile:pass});
      else if(target!==undefined)
        rules.order(state,world.tiles[target].kind==='city'?'siege':'march',{team,tile:target});
    }
  }
  assert.ok(info(state).benefits.every(route=>route.active));
  const reopened=JSON.parse(JSON.stringify(state));
  rules.advance(reopened,world.nextAiAt+1);
  const messages=reopened.world.reports.filter(r=>r.at===world.nextAiAt).map(r=>r.title);
  assert.ok(messages.includes('紫檀关 · 北道扰粮'));
  assert.ok(messages.includes('梅坞关 · 南道破械'));
});
