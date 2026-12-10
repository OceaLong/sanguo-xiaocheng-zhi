import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,createSeasonWorld,order} from '../web/domain/campaign/world.js';
import {createRoster} from '../web/domain/officers/roster.js';
import {offerBattleResults,pendingResults,resultSequence} from '../web/ui/reports/result-inbox.js';
import {handleReport,renderReportBook} from '../web/ui/reports/report-book.js';
const now=1_700_000_000_000;
function session(state={world:createSeasonWorld(now,77),roster:createRoster(77)}){
  return {state,act(fn){return fn(state);}};
}
function march(s,team,tile){
  assert.equal(order(s.state,'march',{team,tile}).ok,true);
  return s.state.world.armies[team].busy.at;
}
function tap(s,ui,action,id){
  handleReport({state:s.state,act:s.act,ui,render(){}},action,{dataset:{id:String(id)}});
}
test('two offline arrivals open in order and keep persisted first-view receipts independent of capture awards',()=>{
  const s=session(),t1=march(s,0,13),t2=march(s,1,18);
  advance(s.state,Math.max(t1,t2));const recovered=session(JSON.parse(JSON.stringify(s.state))),ui={tab:'map'};
  const w=recovered.state.world,ids=pendingResults(w);assert.equal(ids.length,2);
  offerBattleResults(recovered,ui);
  assert.equal(ui.report,ids[0]);assert.deepEqual(resultSequence(w,ui),ids);
  assert.deepEqual(pendingResults(w),ids.slice(1));
  assert.match(renderReportBook(recovered.state,ui),/battle-result-screen/);
  tap(recovered,ui,'result-turn',ids[1]);assert.equal(ui.report,ids[1]);
  assert.deepEqual(resultSequence(w,ui),ids);
  tap(recovered,ui,'result-turn',ids[0]);assert.equal(ui.report,ids[0]);
  const report=w.reports.find(r=>r.id===ids[0]);
  assert.ok(report.battle.rewards.tickets>0);
  assert.match(renderReportBook(recovered.state,ui),/招募令 \+/);
  tap(recovered,ui,'result-close');assert.equal(ui.tab,'map');
  const restored=session(JSON.parse(JSON.stringify(recovered.state))),next={tab:'map'};
  offerBattleResults(restored,next);assert.equal(next.report,undefined);
  tap(restored,next,'report',ids[1]);assert.match(renderReportBook(restored.state,next),/battle-result-screen/);
});
test('reports arriving while reading join the pager and remain available after acknowledgement',()=>{
  const s=session(),ui={tab:'map'};
  advance(s.state,march(s,0,13));offerBattleResults(s,ui);const first=ui.report;
  advance(s.state,march(s,1,18));offerBattleResults(s,ui);assert.equal(ui.report,first);
  const second=pendingResults(s.state.world)[0];
  tap(s,ui,'result-turn',second);
  assert.deepEqual(resultSequence(s.state.world,ui),[first,second]);
  tap(s,ui,'result-turn',first);assert.equal(ui.report,first);
});
test('old unread battles resume once, deferred new reports remain unread, and noncombat news stays in the log',()=>{
  const s=session(),w=s.state.world,ui={tab:'map',fieldPanel:'preview',orderPreview:{}};
  advance(s.state,Math.max(march(s,0,13),march(s,1,18)));
  for(const r of w.reports)delete r.resultPending;
  const ids=pendingResults(w);assert.equal(ids.length,2);
  offerBattleResults(s,ui);assert.equal(ui.tab,'map');
  ui.fieldPanel=null;offerBattleResults(s,ui);assert.equal(ui.report,ids[0]);
  tap(s,ui,'result-close');offerBattleResults(s,ui);assert.equal(ui.report,null);
  w.reports.unshift({id:8000,orderUnread:true,title:'行军回报',log:[]});
  const resumed={tab:'map'};offerBattleResults(s,resumed);assert.equal(resumed.report,ids[1]);
  assert.ok(w.reports[0].orderUnread);assert.deepEqual(pendingResults(w),[]);
});
test('historic text-only combat opens full-screen and only shows recorded troop totals',()=>{
  const s=session(),r={id:99,at:now,title:'麦汀 · 攻克',text:'已占领麦汀。',log:['第1回合 · 交锋','我方出战 480 人，生还 314 人。守军 150 → 0 人。']};
  s.state.world.reports=[r];
  const html=renderReportBook(s.state,{report:99});assert.match(html,/battle-result-screen/);assert.match(html,/314 <i>\/ 480/);assert.match(html,/0 <i>\/ 150/);assert.doesNotMatch(html,/data-officer=|data-act="battle-watch"/);
  r.log.pop();const partial=renderReportBook(s.state,{report:99});assert.match(partial,/全军兵数未记/);
});
test('the first screen reconciles pre-formation losses and labels surviving troops against the actual split at contact',()=>{
  const s=session(),w=s.state.world;w.tiles[13].doctrine='ambush';
  advance(s.state,march(s,0,13));
  const r=w.reports.find(x=>x.battle),e=r.engagements[0],total=e.divisions.reduce((sum,d)=>sum+d.initial,0);
  const loss=r.battle.attack[0]-total;assert.ok(loss>0);assert.equal(r.battle.approachLoss,loss);
  for(const stored of [true,false]){
    if(!stored)delete r.battle.approachLoss;
    const html=renderReportBook(s.state,{report:r.id});
    assert.ok(html.includes('含阵前 '+loss));
    for(const d of e.divisions)assert.ok(html.includes('余 '+d.left+' / 入阵 '+d.initial));
  }
  delete e.divisions;
  assert.doesNotMatch(renderReportBook(s.state,{report:r.id}),/含阵前/);
});
