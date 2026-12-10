import test from 'node:test';
import assert from 'node:assert/strict';
import {compareRehearsal, handleRehearsal, renderRehearsal} from '../web/ui/map/rehearsal.js';
import {createSeasonWorld, order, advance, tileInfo} from '../web/domain/campaign/world.js';
import {createRoster, fight} from '../web/domain/officers/roster.js';

const plans=[{team:0,formation:'line'},{team:1,formation:'sappers'}];
function scout(id=13) {
  const state={world:createSeasonWorld(1000000,77),roster:createRoster(77)};
  if(id===8) state.world.tiles[14].owner='player';
  assert.ok(order(state,'scout',{team:1,tile:id}).ok);
  advance(state,state.world.armies[1].busy.at);
  return state;
}
const toggle={dataset:{act:'rehearsal-toggle'}};
const select=(side,field,value)=>({dataset:{act:'rehearsal-set',side:String(side),field},value});
test('both rehearsal plans run the actual combat on the same observed enemy and seed without changing state', () => {
  const state=scout(8);
  const original=structuredClone(state);
  const answer=compareRehearsal(state,8,plans);
  const intel=tileInfo(state,8);
  assert.equal(answer.ok,true);
  assert.deepEqual(answer.enemy,{kind:'city',terrain:'city',level:intel.level,troops:intel.troops,style:intel.style});
  for(const [idx,{team,formation}] of plans.entries()){
    const roster=structuredClone(state.roster);
    roster.formations[team]=formation;
    const result=fight(roster,team,600,answer.enemy,answer.seed);
    const actual=answer.sides[idx];
    assert.equal(actual.won,result.won);
    assert.equal(actual.loss,600-result.survivors);
    assert.equal(actual.enemyLoss,intel.troops-result.enemyLeft);
    assert.equal(actual.wall,result.siege);
    assert.equal(actual.firstRound,result.log[1]);
  }
  assert.equal(answer.delta.loss,answer.sides[1].loss-answer.sides[0].loss);
  assert.equal(answer.delta.wall,answer.sides[1].wall-answer.sides[0].wall);
  assert.deepEqual(compareRehearsal(JSON.parse(JSON.stringify(state)),8,plans),answer);
  assert.deepEqual(state,original);
});

test('stale and absent reconnaissance hide results and hidden changes do not alter an unexpired rehearsal', () => {
  const state=scout();
  const ui={tile:13,team:0};
  handleRehearsal(state,ui,toggle);
  const visible=renderRehearsal(state,ui);
  const previous=compareRehearsal(state,13,plans);
  assert.ok(previous.sides.every(s=>s.wall===0));
  const tile=state.world.tiles[13];
  tile.garrison=2179;
  tile.style=tile.intel.style==='archer'?'cavalry':'archer';
  assert.deepEqual(compareRehearsal(state,13,plans),previous);
  assert.equal(renderRehearsal(state,ui),visible);
  assert.ok(!visible.includes('2179'));
  assert.equal(compareRehearsal(state,6,plans).ok,false);
  assert.equal(compareRehearsal(state,12,plans).ok,false);
  advance(state,tile.scoutedUntil);
  assert.deepEqual(compareRehearsal(state,13,plans),{ok:false,reason:'军情已过期，请重新侦察。'});
  const expired=renderRehearsal(state,ui);
  assert.match(expired,/disabled/);
  assert.match(expired,/军情已过期/);
  assert.doesNotMatch(expired,/第1回合|理论破墙|2179/);
});

test('map controls change one test army or one formation at a time and handle incomplete teams', () => {
  const state=scout();
  const before=structuredClone(state);
  const ui={tile:13,team:0};
  assert.ok(!ui.rehearsal);
  handleRehearsal(state,ui,toggle);
  const a={...ui.rehearsal.plans[0]};
  handleRehearsal(state,ui,select(1,'team','1'));
  handleRehearsal(state,ui,select(1,'formation','wing'));
  assert.deepEqual(ui.rehearsal.plans,[a,{team:1,formation:'wing'}]);
  handleRehearsal(state,ui,select(0,'formation','ring'));
  assert.equal(ui.rehearsal.plans[0].formation,'ring');
  assert.equal(ui.rehearsal.plans[1].formation,'wing');
  const html=renderRehearsal(state,ui);
  assert.match(html,/第1回合/);
  assert.match(html,/方案乙相对方案甲/);
  assert.deepEqual(state,before);
  state.roster.teams[1][2]='';
  assert.match(renderRehearsal(state,ui),/三名武将/);
  assert.match(renderRehearsal(state,ui),/rehearsal-set/);
  handleRehearsal(state,ui,select(1,'team','0'));
  assert.match(renderRehearsal(state,ui),/方案乙相对方案甲/);
  handleRehearsal(state,ui,toggle);
  assert.equal(ui.rehearsal,null);
});

test('a reported empty garrison yields zero casualties, zero field wall damage and no invented first round', () => {
  const state=scout();
  state.world.tiles[13].intel.troops=0;
  const {sides,delta}=compareRehearsal(state,13,[plans[0],plans[0]]);
  assert.ok(sides.every(side=>side.won && side.loss===0 && side.enemyLoss===0 && side.wall===0 && !side.firstRound));
  assert.equal(delta.loss,0);
});

test('a reproducible city comparison shows first-round losses before the detailed report and zero when totals tie', () => {
  const state=scout(8);
  const ui={tile:8,team:0};
  handleRehearsal(state,ui,toggle);
  const result=compareRehearsal(state,8,ui.rehearsal.plans);
  assert.deepEqual(result.sides.map(s=>[s.won,s.loss,s.wall]),[[true,180,140],[true,185,180]]);
  const html=renderRehearsal(state,ui);
  assert.match(html,/首回合敌损154，我损71/);
  assert.match(html,/我军总损 \+5 人，守军总损 0 人，理论破墙 \+40 点/);
});
