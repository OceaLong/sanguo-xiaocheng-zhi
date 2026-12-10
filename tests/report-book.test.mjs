import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,createSeasonWorld,order,setReportFavorite} from '../web/domain/campaign/world.js';
import {createRoster,GENERALS} from '../web/domain/officers/roster.js';
import {openOrderPreview,submitOrderPreview} from '../web/ui/map/order-preview.js';
import {marchNotice,reportsMatching,renderReportBook,replaySegments,handleReport} from '../web/ui/reports/report-book.js';

const fresh=()=>({version:2,world:createSeasonWorld(1700000000000,77),roster:createRoster(77)});
function complete(s,type,tile,team=0){
  assert.ok(order(s,type,{team,tile}).ok);advance(s,s.world.armies[team].busy.at);
}
test('battle summary freezes defenders, approach losses, retained survivors and the actual lineup before ownership changes',()=>{
  const s=fresh(),w=s.world,t=w.tiles[13],guards=t.garrison,lineup=[...s.roster.teams[0]],initial=w.armies[0].troops;
  t.doctrine='ambush';complete(s,'march',13);
  const r=w.reports.find(r=>r.battle),e=r.engagements[0];
  assert.equal(r.site,13);assert.equal(r.battle.owner,'neutral');
  assert.deepEqual(r.battle.attack,[initial,w.armies[0].troops+t.garrison]);
  assert.deepEqual(r.battle.defense,[guards,guards-e.netKills]);
  s.roster.teams[0]=[...s.roster.teams[1]];
  s.roster.owned[lineup[0]].level=39;
  const html=renderReportBook(s,{report:r.id,reportTab:'lineup'});
  for(const id of lineup)assert.ok(html.includes('data-officer="'+id+'"'));
  assert.ok(!html.includes('Lv.39'));
  assert.deepEqual(reportsMatching(w,{reportFilter:'battle',reportQuery:GENERALS[lineup[0]].name}).map(x=>x.id),[r.id]);
  assert.deepEqual(reportsMatching(w,{reportFilter:'battle',reportQuery:'麦汀'}).map(x=>x.id),[r.id]);
  assert.deepEqual(replaySegments(r.log).flatMap(x=>x.lines),r.log);
  assert.ok(replaySegments(r.log).some(x=>x.title==='第1回合'));
  const ui={tab:'report',report:r.id};handleReport({state:s,ui,render(){}},'report-jump',{dataset:{id:String(r.id)}});
  assert.equal(ui.tab,'map');assert.equal(ui.tile,13);
});
test('invasion report keeps neutral garrison identity and both sides’ losses even when no officer participated',()=>{
  const s=fresh(),w=s.world,t=w.tiles[16];Object.assign(t,{garrison:65,doctrine:'stakes'});
  w.invasion={actionId:33,from:17,tile:16,troops:230,at:w.now+60000,style:'archer',enemyLevel:3};
  advance(s,w.invasion.at);const r=w.reports.find(r=>r.battle);
  assert.equal(r.battle.action,'defend');assert.equal(r.battle.owner,'neutral');
  assert.deepEqual(r.battle.defense,[65,0]);assert.equal(r.battle.attack[0],230);
  assert.ok(r.battle.attack[1]>0 && r.battle.attack[1]<230);
  const html=renderReportBook(s,{report:r.id});
  assert.match(html,/中立驻军/);assert.doesNotMatch(html,/data-officer=/);
});
test('favorites survive reload and rolling history, legacy without snapshots only displays recorded text',()=>{
  const s=fresh(),w=s.world;complete(s,'march',13);
  const r=w.reports.find(r=>r.battle);setReportFavorite(w,r.id,true);
  setReportFavorite(w,r.id,true);
  for(let i=0;i<82;i++) complete(s,'scout',18,1);
  const restored=structuredClone(w);
  assert.deepEqual(reportsMatching(restored,{reportFilter:'favorites'}).map(x=>x.id),[r.id]);
  assert.equal(restored.reports.length,81);setReportFavorite(restored,r.id,false);
  assert.ok(!restored.reports.some(x=>x.id===r.id));assert.equal(restored.reports.length,80);
  const legacy={id:200,at:w.now,title:'旧军报',text:'仅有当日文字',log:['第一道讯息','第二道讯息']};
  w.reports=[legacy];const html=renderReportBook(s,{report:200});
  assert.match(html,/仅有当日文字/);assert.match(html,/第一道讯息/);
  assert.doesNotMatch(html,/data-officer=|data-act="report-jump"/);
});

test('unstructured 1.0 offensive and garrison-only reports remain visible under combat without inventing a cinematic replay',()=>{
  const s=fresh(),w=s.world;
  // Produced by the shipped 1.0.0 rules with seed 13.
  const attack={
    "id": 2,
    "at": 23000,
    "title": "麦汀 · 攻克",
    "text": "云麾军出战。守军已溃。 留守 46 人，收入版图。",
    "log": [
      "伏弩守道 · 缺少军情，前锋遭遇伏兵，进场损兵 33 人。",
      "平原交锋 · 骑军对盾军，敌军兵种克制我军。平列阵迎敌。主将兵种善战此地。3名同阵营武将协力。分兵 赵云165／法正161／廖化161。",
      "第1回合 · 赵云出手（白马折冲、短兵急袭）伤50。守军瞄准赵云，廖化护卫分担10。法正出手（虚营引火、探骑标阵）伤42。廖化出手伤40。敌损132，我损48。各部余兵 赵云143／法正152／廖化144。",
      "第2回合 · 赵云出手伤35。法正出手伤38。廖化出手（轮盾护旗）伤35。守军瞄准法正，廖化护卫分担5。敌损108，我损26。各部余兵 赵云138／法正140／廖化135。",
      "第3回合 · 赵云出手（白马折冲、短兵急袭）伤40。守军瞄准法正，廖化护卫分担5。法正出手伤34。廖化出手（轮盾护旗）伤18。敌损92，我损26。各部余兵 赵云133／法正128／廖化126。",
      "得胜 · 我军余387，敌军余0。",
      "我方出战 520 人，生还 387 人。守军 332 → 0 人。"
    ]
  };
  const defend={
    "id": 3,
    "at": 301000,
    "title": "柏牙坡失守",
    "text": "敌军 510 人来攻。敌军占领此地。",
    "log": [
      "伏弩守道 · 缺少军情，前锋遭遇伏兵，进场损兵 44 人。",
      "驻军接战 · 436 人接敌 466。",
      "丘陵驻军依地形布防，与来敌正面交锋。",
      "驻军 436，援军 0，守备余兵 0。敌军出战 510，余兵 209，其中 57 人驻留。"
    ]
  };
  const scout={id:4,at:100000,title:'斥候回报',text:'麦汀驻守 210 名盾军。',log:['守军以伏弩拦截先头部队。']};
  const gov={id:5,at:100100,title:'城建竣工',text:'军营升至 2 级。',log:[]};
  w.reports=[gov,scout,defend,attack];
  assert.deepEqual(reportsMatching(w,{reportFilter:'battle'}).map(r=>r.id),[3,2]);
  assert.deepEqual(reportsMatching(w,{reportFilter:'scout'}).map(r=>r.id),[4]);
  assert.deepEqual(reportsMatching(w,{reportFilter:'news'}).map(r=>r.id),[5]);
  for(const id of [2,3])assert.doesNotMatch(renderReportBook(s,{report:id}),/data-act="battle-watch"/);
});

test('dispatched orders show a countdown until arrival and open the exact unread report after reload',()=>{
  const s=fresh(),w=s.world;
  const ids=[0,1].map(team=>{
    const draft=openOrderPreview(s,'march',13,team);
    assert.ok(submitOrderPreview(s,draft).ok);
    return w.armies[team].busy.actionId;
  });
  const at=w.armies[1].busy.at;
  advance(s,at-1);
  const waiting=renderReportBook(s,{});
  assert.match(waiting,/出征途中/);
  assert.doesNotMatch(waiting,/data-act="open-order-report"/);
  advance(s,at);
  const restored=JSON.parse(JSON.stringify(s));
  const [combat,withdraw]=ids.map(id=>restored.world.reports.find(r=>r.orders?.some(o=>o.actionId===id)));
  assert.equal(combat.battle.outcome,'占领');
  assert.equal(withdraw.battle,undefined);
  assert.match(withdraw.text,/目标已归我军.*未交战/);
  assert.ok(restored.world.reports.some(r=>r.title==='开疆授赏' && r.id>combat.id));
  const ui={tab:'map'},ctx={ui,state:restored,act:fn=>fn(restored),render(){}};
  for(const entry of [withdraw,combat]){
    assert.ok(entry.orderUnread);
    assert.match(marchNotice(restored.world,true),new RegExp('data-act="open-order-report" data-id="'+entry.id+'"'));
    handleReport(ctx,'open-order-report',{dataset:{id:String(entry.id)}});
    assert.equal(ui.tab,'report');assert.equal(ui.report,entry.id);
    assert.ok(!entry.orderUnread);assert.equal(ui.reportTab,'overview');
    const html=renderReportBook(restored,ui);
    if(entry===withdraw)assert.doesNotMatch(html,/combatant-row|battle-watch/);
    else for(const card of combat.engagements[0].snapshot.officers)assert.match(html,new RegExp('officer-'+card.id+'\\.webp'));
  }
  assert.equal(marchNotice(restored.world,true),'');
});

test('two defensive orders link to the same report and show both defending teams opposite the invading unit type',()=>{
  const s=fresh(),w=s.world,t=w.tiles[16];
  t.owner='player';t.garrison=60;
  w.invasion={actionId:33,from:17,tile:16,troops:1900,at:w.now+60000,style:'archer',enemyLevel:3};
  for(const team of [0,1])assert.ok(submitOrderPreview(s,openOrderPreview(s,'defend',16,team)).ok);
  const ids=w.armies.map(a=>a.busy?.actionId).filter(Boolean);
  advance(s,w.invasion.at);
  const r=w.reports.find(x=>x.battle);
  assert.deepEqual(r.orders.map(o=>o.actionId),ids);
  assert.equal(r.engagements.length,2);
  const html=renderReportBook(s,{report:r.id});
  const [attack,defense]=html.split('<section class="result-force friendly">');
  assert.match(attack,/敌方来军/);assert.match(attack,/弓军/);assert.doesNotMatch(attack,/class="combatant"/);
  assert.match(defense,/我军驻防/);
  for(const e of r.engagements){
    assert.ok(defense.includes(e.snapshot.name));
    for(const c of e.snapshot.officers)assert.ok(defense.includes('data-officer="'+c.id+'"'));
  }
});
