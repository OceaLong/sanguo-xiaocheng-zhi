import test from 'node:test';
import assert from 'node:assert/strict';
import {openOrderPreview,describeOrderPreview,submitOrderPreview,renderOrderPreview} from '../web/ui/map/order-preview.js';
import {createSeasonWorld} from '../web/domain/campaign/world.js';
import {createRoster,divisionStrength} from '../web/domain/officers/roster.js';
import {openSession} from '../web/platform/session.js';

const fresh=()=>({version:2,world:createSeasonWorld(1000,77),roster:createRoster(77)});
test('planning and switching armies have no cost and use the exact division, intel and time of the live order',()=>{
  const s=fresh(),before=JSON.stringify(s),draft=openOrderPreview(s,'march',13,0);
  for(const team of [0,1]){
    const plan={...draft,team},view=describeOrderPreview(s,plan);
    assert.equal(view.distance,1);assert.equal(view.quote.duration,240000);assert.equal(view.eta,s.world.now+240000);
    assert.deepEqual(view.quote.cost,{grain:37});
    assert.deepEqual(view.officers.map(o=>o.troops),divisionStrength(s.roster,team,s.world.armies[team].troops));
    assert.equal(view.info.troops,null);
    assert.match(renderOrderPreview(s,plan),/待侦察/);
    assert.equal((renderOrderPreview(s,plan).match(/data-officer=/g)||[]).length,3);
  }
  assert.equal(JSON.stringify(s),before);
  const beforeCount=s.world.resources.grain;
  const accepted=submitOrderPreview(s,{...draft,team:1});
  assert.equal(accepted.ok,true);assert.equal(s.world.resources.grain,beforeCount-37);
  assert.equal(s.world.armies[1].busy.at,s.world.now+240000);
  assert.equal(submitOrderPreview(s,{...draft,team:1}).ok,false);assert.equal(s.world.resources.grain,beforeCount-37);
});
test('changed ownership, expired invasions and current affordability are checked inside confirmation',()=>{
  const s=fresh(),w=s.world,plan=openOrderPreview(s,'march',13,0);
  w.resources.grain=0;
  assert.equal(submitOrderPreview(s,plan).ok,false);assert.equal(w.armies[0].busy,null);
  w.resources.grain=1500;w.tiles[13].owner='player';
  assert.equal(describeOrderPreview(s,plan).quote.ok,false);
  w.invasion={from:14,tile:13,at:45000,actionId:5,troops:400};
  const defend=openOrderPreview(s,'defend',13,0);
  assert.equal(describeOrderPreview(s,defend).eta,45000);
  w.invasion.actionId=6;
  assert.equal(submitOrderPreview(s,defend).ok,false);assert.equal(w.resources.grain,1500);
  w.invasion=null;assert.equal(describeOrderPreview(s,defend).quote.ok,false);
  assert.throws(()=>openOrderPreview(s,'scout',13,0));
});
test('a confirmed siege uses normal material charges and rejected writes preserve the draft for retry',()=>{
  const s=fresh(),w=s.world;
  w.now+=3*86400000;w.tiles[7].owner='player';
  const draft=openOrderPreview(s,'siege',8,0);
  assert.deepEqual(describeOrderPreview(s,draft).quote.cost,{grain:75,wood:28});
  let raw=JSON.stringify(s),fail=true;
  const session=openSession({read:()=>raw,write(value){if(fail)return false;raw=value;return true}},()=>w.now,()=>s,()=>{});
  assert.throws(()=>session.act(state=>submitOrderPreview(state,draft)));
  assert.equal(session.state.world.armies[0].busy,null);
  fail=false;session.act(state=>submitOrderPreview(state,draft));
  assert.equal(JSON.parse(raw).world.armies[0].busy.type,'siege');
});
