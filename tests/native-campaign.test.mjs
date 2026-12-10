import test from 'node:test';
import assert from 'node:assert/strict';
import {advance, createSeasonWorld, order} from '../web/domain/campaign/world.js';
import {createRoster} from '../web/domain/officers/roster.js';
import {campaignFieldSnapshot, fieldDestination} from '../web/native/native-campaign.js';
import {stageFor} from '../web/native/native-presentation.js';
import {queues} from '../web/ui/map/campaign-view.js';
import {handleReport,replaySegments} from '../web/ui/reports/report-book.js';
import {replayFrames} from '../web/domain/campaign/replay-data.js';

const fresh=()=>({version:2,world:createSeasonWorld(1700100000000,77),roster:createRoster(77)});

test('native terrain uses the same scouting, command availability and arrival clock as the campaign',()=>{
  const state=fresh(), {world}=state;
  world.firstMarch={active:true};
  const ui={tile:13,team:0};
  const first=campaignFieldSnapshot(state,ui,'opening');
  assert.equal(first.tiles.length,world.tiles.length);
  assert.equal(first.tiles[13].troops,null);
  assert.equal(first.guide.type,'scout');
  assert.ok(order(state,'scout',{tile:13,team:1}).ok);
  const during=campaignFieldSnapshot(state,ui,'during');
  const job=world.armies[1].busy;
  assert.equal(during.nextEventAt,job.at);
  assert.deepEqual(during.armies[1].busy,job);
  assert.equal(during.tiles[13].commandsByTeam[1].find(c=>c.type==='march').ok,false);
  advance(state,job.at);
  const after=campaignFieldSnapshot(state,ui,'after');
  assert.equal(after.tiles[13].troops,world.tiles[13].intel.troops);
  assert.equal(after.guide.type,'march');
  assert.equal(after.resources.tickets,state.roster.tickets);
  assert.equal(after.armies[1].busy,null);
});

test('native navigation checks its season, view token, and current destination before opening orders',()=>{
  const state=fresh(),s=campaignFieldSnapshot(state,{tile:13,team:1},'nonce');
  const preview={session:s.session,action:'preview',type:'march',team:1,tile:13};
  assert.deepEqual(fieldDestination(state,preview,s.session),{action:'preview',type:'march',team:1,tile:13});
  assert.equal(fieldDestination(state,{...preview,tile:100},s.session),null);
  assert.equal(fieldDestination(state,{...preview,session:s.session+'x'},s.session),null);
  assert.equal(fieldDestination(state,{...preview,type:'upgrade'},s.session),null);
  assert.equal(fieldDestination(state,{session:s.session,action:'nav',tab:'admin'},s.session),null);
  state.world.started+=86400000;
  assert.equal(fieldDestination(state,preview,s.session),null);
});

test('native orders provide live arrival times and receipts for combat and recalled duplicate marches',()=>{
  const state=fresh(),w=state.world;
  for(const team of [0,1])assert.ok(order(state,'march',{tile:13,team}).ok);
  const assigned=w.armies.map(a=>a.busy);
  const underway=queues(state);
  for(const job of assigned)assert.ok(underway.includes('data-until="'+job.at+'"'));
  assert.match(underway,/接敌后会送来战报/);
  advance(state,Math.max(...assigned.map(j=>j.at)));
  const receipts=assigned.map(job=>w.reports.find(r=>r.orders?.some(o=>o.actionId===job.actionId)));
  const delivered=queues(state);
  assert.equal(receipts.filter(r=>r.battle).length,1);
  for(const r of receipts){
    assert.ok(delivered.includes('data-act="open-order-report" data-id="'+r.id+'"'));
    assert.ok(delivered.includes(r.battle?'交战战报':'军令回报'));
  }
  assert.deepEqual(campaignFieldSnapshot(state,{},'test').badges,{duties:2,report:2});
});

test('each recorded round selects its own army’s final action and actual surviving divisions',()=>{
  const state=fresh(),w=state.world,t=w.tiles[16];
  Object.assign(t,{owner:'player',garrison:60});
  w.invasion={actionId:33,from:17,tile:16,troops:1900,at:w.now+60000,style:'archer',enemyLevel:3};
  for(const team of [0,1])assert.ok(order(state,'defend',{tile:16,team}).ok);
  advance(state,w.invasion.at);
  const r=w.reports.find(entry=>entry.battle),segments=replaySegments(r.log),frames=replayFrames(r);
  const ui={tab:'report',reportTab:'replay',report:r.id};
  for(const wave of r.engagements){
    const segment=segments.findIndex(s=>s.unit===wave.snapshot.name && s.title==='第2回合');
    assert.ok(segment>0);
    handleReport({state,ui,render(){}},'report-segment',{value:String(segment),dataset:{}});
    const battle=stageFor(state,ui).stage.battle;
    assert.equal(battle.frame.team,wave.team);
    assert.equal(battle.frame.round,2);
    assert.deepEqual(battle.waveEnd,wave.divisions.map(d=>({id:d.id,troops:d.left})));
    const immediatelyAfter=frames[battle.index+1];
    assert.ok(immediatelyAfter.round>2 || ['全场结算','本部收兵'].includes(immediatelyAfter.title));
  }
  const current=ui.reportFrame;
  handleReport({state,ui,render(){}},'report-segment',{value:'9999',dataset:{}});
  assert.equal(ui.reportFrame,current);
  delete r.engagements[0].divisions;
  delete ui.reportTab;
  assert.equal(stageFor(state,ui).stage.battle.waveEnd,undefined);
});

test('a finished season opens a visible map settlement on both victory and expiry',()=>{
  const state=fresh(),map={tab:'map',team:0};
  assert.equal(stageFor(state,map).mode,'field');
  for(const status of ['won','lost']){
    state.world.status=status;
    assert.equal(stageFor(state,map).mode,'settlement');
    assert.equal(stageFor(state,{...map,fieldPanel:'overview'}).mode,'overview');
  }
});
