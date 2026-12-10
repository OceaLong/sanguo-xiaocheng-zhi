import test from 'node:test';
import assert from 'node:assert/strict';
import {npcXp, settleOfficerXp, settleNpcEngagement} from '../web/domain/officers/experience.js';

test('NPC awards follow difficulty and the integer curve from level one through forty', () => {
  assert.equal(npcXp(300,3),250);
  assert.equal(npcXp(182,3),151);
  const base={level:1,xp:0};
  assert.deepEqual(settleOfficerXp(base,100,40),{
    before:base,after:{level:4,xp:10},credited:100,discarded:0,pointsGranted:30
  });
  assert.deepEqual(settleOfficerXp(base,11700,40).after,{level:40,xp:0});
  assert.deepEqual(base,{level:1,xp:0});
});

test('each level cap discards only the unusable part and never demotes a higher level officer', () => {
  const before={level:39,xp:584};
  assert.deepEqual(settleOfficerXp(before,250,40),{
    before,after:{level:40,xp:0},credited:1,discarded:249,pointsGranted:10
  });
  assert.deepEqual(settleOfficerXp({level:40,xp:0},250,40).after,{level:40,xp:0});
  assert.deepEqual(settleOfficerXp({level:44,xp:5},250,40).after,{level:44,xp:5});
  assert.deepEqual(settleOfficerXp({level:49,xp:734},1,50).after,{level:50,xp:0});
  assert.equal(settleOfficerXp({level:40,xp:0},6675,50).pointsGranted,100);
  assert.equal(settleOfficerXp({level:50,xp:0},500,50).credited,0);
});

test('engagement receipts award each deployed officer, including defeated divisions, exactly once', () => {
  const state={world:{appliedBattles:{}},roster:{owned:{
    a:{level:40,xp:0}, b:{level:39,xp:584}, c:{level:1,xp:0}, d:{level:1,xp:0}
  }}};
  const engagement={battleId:'season/4/0',team:0,enemyLevel:3,netKills:300,
    divisions:[
      {id:'a',initial:20,left:20},{id:'b',initial:20,left:1},
      {id:'c',initial:20,left:0},{id:'d',initial:0,left:0}
    ]};
  const receipts=settleNpcEngagement(state,engagement);
  assert.deepEqual(receipts.map(r=>[r.id,r.credited,r.discarded]),[['a',0,250],['b',1,249],['c',250,0]]);
  assert.equal(state.roster.owned.d.level,1);
  const once=structuredClone(state);
  assert.deepEqual(settleNpcEngagement(state,engagement),[]);
  assert.deepEqual(state,once);
});
