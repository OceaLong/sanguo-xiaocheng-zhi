import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceOfficer, allocateAttribute, advancementInfo, awakenOfficer} from '../web/domain/officers/advancement.js';
import {createRoster, fight, GENERALS, recruit} from '../web/domain/officers/roster.js';
import {createSeasonWorld} from '../web/domain/campaign/world.js';
import {renderMuster,handleMuster} from '../web/ui/officers/muster.js';
import {beginNextSeason} from '../web/domain/campaign/succession.js';

const enemy={troops:800,level:3,style:'shield',kind:'city',terrain:'city'};
const state = () => ({version:1,roster:createRoster(77),world:createSeasonWorld(100,77)});
const battle = (s,seed=1946) => fight(s.roster,0,600,enemy,seed);
const appointed = GENERALS.zhaoyun;

test('one copy grants one rank and ten points, the original card is retained, and the original stars cap ranks',()=>{
  const s=state();
  for(const stars of [1,2,3,4,5]){
    const hero=Object.values(GENERALS).find(g=>g.stars===stars);
    const card=s.roster.owned[hero.id]={tactics:['',''],copies:stars+1};
    assert.deepEqual([advancementInfo(s,hero).rank,advancementInfo(s,hero).available.rank],[0,0]);
    for(let rank=1;rank<=stars;rank++){
      advanceOfficer(s,hero);
      assert.equal(card.copies,stars+1-rank);
      assert.equal(advancementInfo(s,hero).rank,rank);
      assert.equal(advancementInfo(s,hero).available.rank,rank*10);
      assert.equal(hero.stars,stars);
    }
    const before=structuredClone(card);
    assert.throws(()=>advanceOfficer(s,hero),/满阶/);
    assert.deepEqual(card,before);
  }
});

test('old cards default to zero, unavailable materials, malformed allocations and active commands leave cards intact',()=>{
  const s=state(),entry=s.roster.owned.zhaoyun;
  const old=structuredClone(s);
  assert.equal(advancementInfo(s,appointed).copies,0);
  assert.throws(()=>advanceOfficer(s,appointed),/副本/);
  assert.throws(()=>allocateAttribute(s,appointed,'rank','might',1),/属性点/);
  assert.deepEqual(s,old);
  entry.copies=2;
  advanceOfficer(s,appointed);
  for(const bad of [['speed',-1],['speed',1.5],['rank',1],['might',11]]) {
    const before=structuredClone(entry);
    assert.throws(()=>allocateAttribute(s,appointed,'rank',...bad));
    assert.deepEqual(entry,before);
  }
  allocateAttribute(s,appointed,'rank','might',6);
  allocateAttribute(s,appointed,'rank','speed',4);
  assert.equal(advancementInfo(s,appointed).available.rank,0);
  s.world.armies[0].busy={type:'scout'};
  const busy=structuredClone(s);
  assert.throws(()=>advanceOfficer(s,appointed),/军令/);
  assert.throws(()=>allocateAttribute(s,appointed,'rank','might',1),/军令/);
  assert.deepEqual(s,busy);
  assert.throws(()=>advanceOfficer(s,GENERALS.zhugeliang),/尚未/);
});

test('unspent points preserve the entire legacy report; assigned force and command change fixed fights without consuming RNG',()=>{
  const s=state(), baseline=battle(s);
  s.roster.owned.zhaoyun.copies=1;
  advanceOfficer(s,appointed);
  assert.deepEqual(battle(s),baseline);
  allocateAttribute(s,appointed,'rank','might',10);
  const before=structuredClone(s);
  const trained=battle(s);
  assert.deepEqual(s,before);
  assert.match(trained.log[0],/赵云.*武力\+10/);
  const firstHit=result=>Number(result.log[1].match(/赵云出手[^。]*?伤(\d+)/)[1]);
  assert.ok(firstHit(trained)>firstHit(baseline));
  const guard=state();
  guard.roster.owned.zhaoyun.copies=1;
  advanceOfficer(guard,appointed);
  allocateAttribute(guard,appointed,'rank','command',10);
  assert.match(baseline.log[1],/赵云146／法正174／廖化150/);
  assert.match(battle(guard).log[1],/赵云148／法正174／廖化150/);
});

test('two manually selected other copies of sufficient stars can awaken once, with atomic checks on every material',()=>{
  const s=state(),hero=GENERALS.liaohua;
  const first=GENERALS.fazheng,other=GENERALS.huanggai;
  s.roster.owned[first.id].copies=1;
  s.roster.owned[other.id].copies=2;
  for(const materials of [[],[first],[first,first],[hero,other],[undefined,other],[GENERALS.zhoucang,other]]) {
    const before=structuredClone(s);
    assert.throws(()=>awakenOfficer(s,hero,materials));
    assert.deepEqual(s,before);
  }
  s.world.armies[0].busy={type:'recruit'};
  assert.throws(()=>awakenOfficer(s,hero,[first,other]),/军令/);
  s.world.armies[0].busy=null;
  awakenOfficer(s,hero,[other,other]);
  assert.equal(s.roster.owned[other.id].copies,0);
  assert.equal(s.roster.owned[first.id].copies,1);
  assert.equal(s.roster.owned[hero.id].awakened,true);
  assert.deepEqual(s.roster.teams[1],['huanggai','lusu','lingtong']);
  assert.throws(()=>awakenOfficer(s,hero,[first,other]),/已觉醒/);
});

test('twelve starting tickets in pool four supply named copies for both rank one and awakening through actual controls',()=>{
  const s=state();
  s.roster=createRoster(1);
  const ctx={state:s,ui:{musterSection:'officers',musterOfficer:'liaohua'},act(fn){fn(s)},render(){}};
  const draws=[...recruit(s.roster,10),...recruit(s.roster,1),...recruit(s.roster,1)];
  assert.equal(draws.at(-1).poolVersion,4);
  const act=(action,data={},value='')=>handleMuster(ctx,action,{dataset:{id:'liaohua',...data},value});
  assert.equal(s.roster.tickets,0);
  const hero=s.roster.owned.liaohua;
  assert.equal(hero.copies,1);
  assert.match(renderMuster(ctx,'army'),/data-act="m-awaken"[^>]*disabled/);
  act('m-material',{slot:'0'},'yangbiao');
  act('m-material',{slot:'1'},'lingtong');
  act('m-awaken');
  act('m-promote');
  act('m-allocate',{source:'rank',stat:'command',amount:'5'});
  assert.deepEqual([hero.copies,hero.rank,hero.awakened,hero.spent.rank.command],[0,1,true,5]);
  assert.equal(advancementInfo(s,GENERALS.liaohua).available.rank,5);
  assert.deepEqual([s.roster.owned.yangbiao.copies,s.roster.owned.lingtong.copies],[0,0]);
  assert.match(renderMuster(ctx,'army'),/已觉醒/);
});

test('intellect changes signature rolls and effective speed changes order of action',()=>{
  for(const [key,seed] of [['intellect',167],['speed',0]]) {
    const original=state(), trained=state(), hero=GENERALS.fazheng;
    trained.roster.owned.fazheng.copies=1;
    advanceOfficer(trained,hero);allocateAttribute(trained,hero,'rank',key,10);
    const a=battle(original,seed).log[1], b=battle(trained,seed).log[1];
    if(key==='intellect') {
      assert.match(a,/法正出手[^。]*未发动·虚营引火/);
      assert.match(b,/法正出手（虚营引火、探骑标阵）/);
    } else {
      assert.ok(a.indexOf('法正出手')>a.indexOf('守军瞄准'));
      assert.ok(b.indexOf('法正出手')<b.indexOf('守军瞄准'));
    }
  }
});

test('officer details can promote and allocate, deployment locks both controls, and succession keeps ranks and remaining points',()=>{
  const s=state(),ctx={state:s,ui:{musterSection:'officers',musterOfficer:'zhaoyun'},act(fn){fn(s)},render(){}};
  s.roster.owned.zhaoyun.copies=2;
  let html=renderMuster(ctx,'army');
  assert.match(html,/data-act="m-promote"/);
  handleMuster(ctx,'m-promote',{dataset:{id:'zhaoyun'}});
  handleMuster(ctx,'m-allocate',{dataset:{id:'zhaoyun',source:'rank',stat:'speed',amount:'5'}});
  assert.equal(advancementInfo(s,appointed).available.rank,5);
  handleMuster(ctx,'m-point-source',{dataset:{id:'zhaoyun',source:'rank'}});
  html=renderMuster(ctx,'army');
  assert.match(html,/待分配 5 点/);
  s.world.armies[0].busy={type:'scout'};
  html=renderMuster(ctx,'army');
  assert.match(html,/<button[^>]*data-act="m-allocate"[^>]*disabled/);
  const saved=JSON.parse(JSON.stringify(s));
  saved.world.status='won';
  beginNextSeason(saved,1000,88);
  assert.deepEqual(saved.roster,s.roster);
});

test('level and rank ledgers cap their combined effect and keep permanent points through succession',()=>{
  const s=state(), g=s.roster.owned.zhaoyun;
  g.level=40;g.xp=13;g.rank=2;g.awakened=true;
  for(const [key,amount] of Object.entries({might:100,intellect:100,command:90,speed:60})) allocateAttribute(s,appointed,'level',key,amount);
  allocateAttribute(s,appointed,'rank','might',10);allocateAttribute(s,appointed,'rank','speed',5);
  assert.deepEqual(advancementInfo(s,appointed).available,{level:40,rank:5});
  allocateAttribute(s,appointed,'level','might',39);
  const unchanged=structuredClone(g);
  assert.throws(()=>allocateAttribute(s,appointed,'rank','might',2),/上限/);
  assert.deepEqual(g,unchanged);
  allocateAttribute(s,appointed,'level','might',1);
  assert.throws(()=>allocateAttribute(s,appointed,'rank','might',1),/上限/);
  assert.throws(()=>allocateAttribute(s,appointed,'level','command',1),/不足/);
  s.world.status='won';beginNextSeason(s,200,21);
  const info=advancementInfo(s,appointed);
  assert.deepEqual([g.level,g.xp,g.rank,g.awakened,info.available],[1,0,2,true,{level:0,rank:5}]);
  assert.deepEqual(info.attributes,{might:10,intellect:0,command:0,speed:5});
});
