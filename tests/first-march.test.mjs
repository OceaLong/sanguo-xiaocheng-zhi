import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,createSeasonWorld,order} from '../web/domain/campaign/world.js';
import {createRoster} from '../web/domain/officers/roster.js';
import {firstMarchStep,guideBattle,renderFirstMarch} from '../web/ui/map/first-march.js';
import {openOrderPreview,submitOrderPreview} from '../web/ui/map/order-preview.js';
import {handleReport} from '../web/ui/reports/report-book.js';

function campaign(){return {world:createSeasonWorld(1700000000000,77),roster:createRoster(77)};}
test('first march follows real scouting, preview, marching, and the correct battle report through reload',()=>{
  let s=campaign();
  assert.equal(firstMarchStep(s),null);
  s.world.firstMarch={active:true};
  const scout=firstMarchStep(s);
  assert.equal(scout.type,'scout');
  assert.ok(order(s,scout.type,scout).ok);
  const scouting=firstMarchStep(s);
  assert.equal(scouting.at,s.world.armies[scout.team].busy.at);
  assert.match(renderFirstMarch(scouting,s.world.now),/data-until=/);
  assert.equal(scouting.button,undefined);
  advance(s,scouting.at);
  const march=firstMarchStep(s);
  assert.equal(march.type,'march');
  assert.ok(march.text.includes(String(s.world.tiles[march.tile].intel.troops)));
  const expected=openOrderPreview(s,'march',march.tile,march.team);
  assert.equal(firstMarchStep(s).step,2);
  assert.ok(submitOrderPreview(s,expected).ok);
  const job=s.world.armies[march.team].busy;s.world.firstMarch.orderId=job.actionId;
  s=JSON.parse(JSON.stringify(s));
  assert.equal(firstMarchStep(s).at,job.at);
  assert.equal(firstMarchStep(s).button,'军令进度');
  advance(s,job.at);
  const report=guideBattle(s.world);
  assert.equal(firstMarchStep(s).report,report.id);
  assert.notEqual(report.id,s.world.reports[0].id);
  const ctx={state:s,ui:{},render(){},act(fn){return fn(s);}};
  handleReport(ctx,'report',{dataset:{id:String(s.world.reports[0].id)}});
  assert.equal(s.world.firstMarch.active,true);
  handleReport(ctx,'report',{dataset:{id:String(report.id)}});
  assert.equal(ctx.ui.report,report.id);
  assert.equal(firstMarchStep(s),null);
  s.world.firstMarch.active=true;
  assert.equal(firstMarchStep(s).report,report.id);
});

test('skipped guides stay quiet, and reopening uses available troops and valid neutral land after ownership changes',()=>{
  const s=campaign(),w=s.world;w.firstMarch={active:false};
  assert.equal(firstMarchStep(s),null);
  w.firstMarch.active=true;
  assert.ok(order(s,'scout',{team:0,tile:18}).ok);
  assert.equal(firstMarchStep(s).team,1);
  w.tiles[13].owner='player';
  const next=firstMarchStep(s);
  assert.equal(next.type,'march');assert.notEqual(next.tile,13);
  assert.ok(openOrderPreview(s,'march',next.tile,next.team));
  w.status='lost';assert.equal(firstMarchStep(s),null);
});
