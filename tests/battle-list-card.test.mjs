import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeasonWorld,order,advance} from '../web/domain/campaign/world.js';
import {createRoster} from '../web/domain/officers/roster.js';
import {reportsMatching,renderReportBook,handleReport} from '../web/ui/reports/report-book.js';
import {legacyForces,reportCoordinates,reportSite} from '../web/ui/reports/battle-list-card.js';

function doubleBattle(){
  const state={version:2,world:createSeasonWorld(1700000000000,77),roster:createRoster(77)};
  state.world.armies[1].troops=120;
  for(const team of [1,0]){
    assert.ok(order(state,'march',{team,tile:13}).ok);
    advance(state,state.world.armies[team].busy.at);
  }
  return state;
}

test('two battles at one site list the settled losing and winning armies, their saved portraits and the actual NPC class',()=>{
  const state=doubleBattle(),w=state.world,rows=reportsMatching(w,{reportFilter:'battle'});
  assert.deepEqual(rows.map(r=>r.battle.outcome),['占领','退兵']);
  const html=renderReportBook(state,{reportFilter:'battle'}),cards=html.split('<article class="clash-card">').slice(1);
  assert.equal(cards.length,2);
  for(const [index,r] of rows.entries()){
    const card=cards[index],b=r.battle;
    assert.ok(card.includes('data-act="report-site" data-site="13"'));
    assert.ok(card.includes('result-'+b.style+'.webp'));
    for(const c of r.engagements[0].snapshot.officers)assert.ok(card.includes('officer-'+c.id+'.webp'));
    for(const side of [b.attack,b.defense])assert.ok(card.includes('<b>'+side[1]+'</b> / '+side[0]));
    assert.ok(card.includes('<strong>'+(index===0?'胜':'负')+'</strong>'));
  }
});

test('clicking, selecting and typing a coordinate retain category and search filters, including tile zero',()=>{
  const state=doubleBattle(),w=state.world,win=w.reports.find(r=>r.battle?.outcome==='占领');
  win.favorite=true;
  const ui={reportFilter:'favorites',reportQuery:'赵云'};
  const event=(action,dataset={},value)=>handleReport({state,ui,render(){}},action,{dataset,value});
  event('report-site',{site:'13'});
  assert.deepEqual(reportsMatching(w,ui).map(r=>r.id),[win.id]);
  event('report-select-site',{},'0');
  assert.equal(ui.reportSite,0);
  assert.equal(reportsMatching(w,ui).length,0);
  event('report-clear-site');
  assert.equal(ui.reportQuery,'赵云');
  assert.equal(ui.reportFilter,'favorites');
  const t=w.tiles[13];
  for(const q of ['('+t.x+', '+t.y+')',t.x+'，'+t.y,t.x+' '+t.y]){
    assert.deepEqual(reportCoordinates(q),[t.x,t.y]);
    ui.reportQuery=q;
    assert.deepEqual(reportsMatching(w,ui).map(r=>r.id),[win.id]);
  }
  event('report-clear-site');
  assert.equal(ui.reportQuery,'');
  assert.equal(ui.reportQueryDraft,'');
  assert.equal(reportCoordinates('3张'),null);
});

test('legacy logs recover only named officers, explicitly logged totals and unit styles',()=>{
  const w=doubleBattle().world;
  const old={title:'麦汀 · 攻克',log:['平原交锋 · 骑军对盾军，平列阵迎敌。分兵 赵云165／法正161／廖化161。','我方出战 520 人，生还 387 人。守军 332 → 0 人。']};
  const {sides,outcome}=legacyForces(old);
  assert.equal(reportSite(w,old).id,13);
  assert.equal(outcome,'占领');
  assert.deepEqual(sides[0].waves[0].officers.map(o=>o.id),['zhaoyun','fazheng','liaohua']);
  assert.deepEqual(sides[0].pair,[520,387]);
  assert.deepEqual(sides[1].pair,[332,0]);
  assert.equal(sides[1].style,'shield');
  assert.equal(sides[1].waves.length,0);
  const sparse=legacyForces({title:'旧战记',log:['第1回合 · 军阵接敌。']});
  for(const side of sparse.sides){assert.equal(side.pair,undefined);assert.equal(side.waves.length,0);}
});
