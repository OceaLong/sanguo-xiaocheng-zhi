import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld, createSeasonWorld, advance} from '../web/domain/campaign/world.js';
import {createRoster, recruit} from '../web/domain/officers/roster.js';
import {openSession} from '../web/platform/session.js';
import {beginNextSeason} from '../web/domain/campaign/succession.js';

function fresh(legacy=false){
  return {version:2,world:(legacy?createWorld:createSeasonWorld)(100,37),roster:createRoster(7)};
}
test('a finished season retains the collection, unspent currency and exact draw sequence while replacing the world',()=>{
  const state=fresh();
  recruit(state.roster,10);
  state.roster.insight+=21;
  advance(state,state.world.endsAt);
  const g=state.roster.owned.zhaoyun;
  Object.assign(g,{level:40,xp:0,rank:2,awakened:true,tactics:['rush','brace']});
  g.spent.level={might:100,intellect:100,command:90,speed:60};
  g.spent.rank={might:10,intellect:0,command:0,speed:5};
  const ledger=structuredClone(state.roster), end=state.world.now, ending=state.world.ending;
  beginNextSeason(state,end+5000,78);
  const expected=structuredClone(ledger);
  for(const card of Object.values(expected.owned)){
    card.level=1;card.xp=0;
    card.spent.level={might:0,intellect:0,command:0,speed:0};
  }
  assert.deepEqual(state.roster,expected);
  assert.deepEqual(recruit(state.roster,1),recruit(ledger,1));
  assert.deepEqual(state.world,createSeasonWorld(end+5000,78));
  assert.equal(state.seasonNumber,2);
  assert.deepEqual(state.pastSeasons,[{number:1,started:100,ended:end,reason:ending,status:'lost'}]);
  assert.throws(()=>beginNextSeason(state,end+6000,2));
});
test('an active monthly campaign cannot be restarted for repeated opening currency; legacy migration keeps existing collection',()=>{
  const playing=fresh(); const old=structuredClone(playing);
  assert.throws(()=>beginNextSeason(playing,200,83));assert.deepEqual(playing,old);
  const legacy=fresh(true);recruit(legacy.roster,10);
  const ledger=structuredClone(legacy.roster);
  beginNextSeason(legacy,200,22);
  assert.equal(legacy.world.season,'monthly');assert.deepEqual(legacy.roster,ledger);
  assert.equal(legacy.pastSeasons[0].status,'transferred');
  assert.equal(legacy.pastSeasons[0].ended,200);
});
test('a failed save cannot partially advance the season',()=>{
  const initial=fresh(true), raw=JSON.stringify(initial);
  const store={read:()=>raw,write:()=>false};
  const session=openSession(store,()=>100,()=>{},advance);
  assert.throws(()=>session.act(s=>beginNextSeason(s,100,33)),/存档写入失败/);
  assert.deepEqual(session.state,initial);
});
