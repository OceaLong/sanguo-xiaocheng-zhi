import test from 'node:test';
import assert from 'node:assert/strict';
import {upgradeSave} from '../web/platform/save-migration.js';
import {createRoster, equipTactic, fight, recruit} from '../web/domain/officers/roster.js';
import {createWorld} from '../web/domain/campaign/world.js';
import {awakeningReason} from '../web/domain/officers/advancement.js';
import {GENERALS} from '../web/domain/officers/roster.js';

const legacy=()=>({version:1,world:createWorld(100,83),roster:createRoster(1)});
test('a v1 save migrates once; old permanent points and an equipped second slot survive',()=>{
  const old=legacy();
  const receipts=recruit(old.roster,10);
  old.roster.owned.zhaoyun={rank:1,attributes:{might:7},copies:2,tactics:['rush','point']};
  const before=structuredClone(old);
  const first=upgradeSave(old);
  assert.equal(first.changed,true);
  assert.deepEqual(old,before);
  assert.deepEqual(first.state.world,before.world);
  const roster=first.state.roster, hero=roster.owned.zhaoyun;
  assert.deepEqual([first.state.version,hero.level,hero.xp,hero.rank,hero.spent.rank.might,hero.spent.level.might,hero.legacySecondSlot],[2,1,0,1,7,0,true]);
  assert.equal(Object.hasOwn(hero,'attributes'),false);
  assert.deepEqual(roster.history,receipts);
  equipTactic(roster,'zhaoyun',1,'');equipTactic(roster,'zhaoyun',1,'brace');
  assert.equal(awakeningReason(first.state,GENERALS.zhaoyun,[]).includes('旧档'),true);
  assert.deepEqual(recruit(roster,1),recruit(old.roster,1));
  assert.deepEqual(upgradeSave(first.state),{state:first.state,changed:false});
});
test('v1 without legacy second-slot equipment gains no permanent slot license; malformed and future saves are rejected',()=>{
  const old=legacy();old.roster.owned.zhaoyun={tactics:['rush','']};
  const {state}=upgradeSave(old);
  assert.throws(()=>equipTactic(state.roster,'zhaoyun',1,'point'),/觉醒/);
  assert.throws(()=>upgradeSave({...old,version:99}));
  old.roster.owned.zhaoyun.attributes={might:6};
  assert.throws(()=>upgradeSave(old));
});
test('locked slot cannot affect rolls, while awakened slot remains effective',()=>{
  const roster=createRoster(37), g=roster.owned.zhaoyun;
  const foe={troops:670,level:3,style:'archer',terrain:'plain',kind:'land'};
  const original=fight(roster,0,600,foe,1946);
  assert.throws(()=>equipTactic(roster,'zhaoyun',1,'point'),/觉醒/);
  g.tactics[1]='point';
  assert.deepEqual(fight(roster,0,600,foe,1946),original);
  g.awakened=true;
  assert.notDeepEqual(fight(roster,0,600,foe,1946),original);
});
test('current card saves roundtrip permanent slot rights and never derive them from an edited v2 slot',()=>{
  const {state}=upgradeSave(legacy());
  const card=state.roster.owned.huanggai;
  card.tactics[1]='point';
  const reopened=upgradeSave(JSON.parse(JSON.stringify(state))).state;
  assert.equal(reopened.roster.owned.huanggai.legacySecondSlot,false);
  assert.throws(()=>equipTactic(reopened.roster,'huanggai',1,'point'),/觉醒/);
  for(const mutate of [
    g=>{g.level=0},g=>{g.xp=10000},g=>{g.spent.rank.speed=-1},g=>{g.copies=.5},
    g=>{g.rank=8},g=>{g.spent.level.intellect=1}
  ]) {
    const broken=structuredClone(state);
    mutate(broken.roster.owned.huanggai);
    const original=JSON.stringify(broken);
    assert.throws(()=>upgradeSave(broken));
    assert.equal(JSON.stringify(broken),original);
  }
});
