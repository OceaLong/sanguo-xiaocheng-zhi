import assert from 'node:assert/strict';
import test from 'node:test';

import { GENERALS, RECRUIT_POOLS, TACTICS, createRoster, getTeam, setSlot, equipTactic,
  learnTactic, setWish, recruit, verifyDraw, fight } from '../web/domain/officers/roster.js';
import { renderMuster, handleMuster } from '../web/ui/officers/muster.js';

function start(seed = 194) {
  return createRoster(seed);
}

test('both opening armies field three distinct generals from a pool of at least eighteen', () => {
  const roster = start();
  assert.ok(Object.keys(GENERALS).length >= 18);
  assert.equal(Object.keys(roster.owned).length, 6);
  assert.deepEqual([getTeam(roster, 0).ready, getTeam(roster, 1).ready], [true, true]);
  assert.equal(new Set(roster.teams.flat()).size, 6);
  const id = roster.teams[1][0];
  assert.throws(() => setSlot(roster, 0, 0, id));
  setSlot(roster, 1, 0, '');
  assert.equal(getTeam(roster, 1).ready, false);
  setSlot(roster, 0, 0, id);
  assert.equal(getTeam(roster, 0).names[0], GENERALS[id].name);
});

test('tactics support two distinct interchangeable slots and charge insight once per new research', () => {
  const roster = start();
  const id = roster.teams[0][0];
  const locked = Object.values(TACTICS).find(tactic => !roster.learned.includes(tactic.id));
  roster.insight = locked.cost - 1;
  assert.throws(() => learnTactic(roster, locked.id));
  assert.throws(() => equipTactic(roster, id, 0, locked.id));
  roster.insight += 1;
  learnTactic(roster, locked.id);
  assert.equal(roster.insight, 0);
  assert.throws(()=>equipTactic(roster, id, 1, locked.id),/觉醒/);
  roster.owned[id].awakened=true;
  equipTactic(roster, id, 1, locked.id);
  assert.throws(() => equipTactic(roster, id, 0, locked.id));
  equipTactic(roster, id, 1, '');
  equipTactic(roster, id, 0, locked.id);
  assert.equal(roster.owned[id].tactics[0], locked.id);
});

test('ten recruits equal ten singles after a save roundtrip and each receipt can be checked', () => {
  const group = start(77);
  const singles = structuredClone(group);
  const batch = recruit(group, 10);
  const separate = Array.from({length: 10}, () => recruit(singles, 1)[0]);
  assert.deepEqual(batch, separate);
  assert.deepEqual(group.owned, singles.owned);
  assert.equal(group.tickets, singles.tickets);
  assert.equal(group.history.length, 10);
  assert.equal(group.rng, singles.rng);
  assert.ok(batch.every(verifyDraw));
  assert.equal(verifyDraw({...batch[0], after: (batch[0].after + 1) >>> 0}), false);
  assert.deepEqual(recruit(JSON.parse(JSON.stringify(group)), 1), recruit(singles, 1));
  group.tickets = 2;
  const before = structuredClone(group);
  assert.throws(() => recruit(group, 10));
  assert.deepEqual(group, before);
});

test('every ten pulls include good or famous, every thirty include famous, and misses guarantee the next wish', () => {
  const roster = start(177);
  roster.tickets = 1200;
  let streak = 0, drought = 0, misses = 0, duplicates = 0, insight = 0, expectWish = false;
  for (let i = 0; i < 1200; i++) {
    const [result] = recruit(roster, 1);
    const general = GENERALS[result.id];
    drought = general.rarity === 'common' ? drought + 1 : 0;
    streak = general.rarity === 'famous' ? 0 : streak + 1;
    assert.ok(drought < 10 && streak < 30);
    if (result.duplicate) { duplicates++; insight += result.insight; }
    else assert.equal(result.insight, 0);
    if (general.rarity !== 'famous') continue;
    if (expectWish) assert.equal(result.id, roster.wish);
    expectWish = result.id !== roster.wish;
    if (expectWish) {
      misses++;
      setWish(roster, Object.values(GENERALS).find(item => item.rarity === 'famous' && item.id !== roster.wish).id);
    }
  }
  assert.ok(misses > 0 && duplicates > 0);
  assert.equal(roster.insight, insight);
  assert.ok(roster.history.every(verifyDraw));
});

test('combat replays exactly, applies counters and battlefield effects, and is independent of recruitment', () => {
  const roster = start();
  const before = structuredClone(roster);
  const army = {troops: 320, terrain: 'plain', level: 1, style: 'archer', kind: 'farm'};
  const battle = fight(roster, 0, 650, army, 247);
  assert.deepEqual(fight(roster, 0, 650, army, 247), battle);
  assert.deepEqual(roster, before);
  assert.equal(battle.won, true);
  assert.equal(battle.enemyLeft, 0);
  assert.ok(battle.survivors > 0 && battle.survivors < 650);
  assert.match(battle.log.join('\n'), /回合/);
  assert.match(battle.log.join('\n'), /克制/);
  const guarded = fight(roster, 0, 650, {...army, style: 'shield'}, 247);
  assert.ok(battle.survivors > guarded.survivors);
  const siege = fight(roster, 0, 650, {...army, kind: 'city', terrain: 'city'}, 247);
  assert.ok(siege.siege > 0);
  const lost = fight(roster, 0, 50, {...army, troops: 4000}, 247);
  assert.equal(lost.won, false);
  assert.equal(lost.siege, 0);
  assert.ok(lost.enemyLeft > 0);
});

test('muster controls consume tickets, preserve a busy army and render recruitment history', () => {
  const roster = start();
  const world = {armies: [{troops: 300, capacity: 600, busy: {type: 'march'}}, {troops: 220, capacity: 600, busy: null}]};
  const ctx = {state: {roster, world}, ui: {}, act(fn){return fn(this.state)}, render() {}, toast() {}};
  const tickets = roster.tickets;
  assert.equal(handleMuster(ctx, 'm-draw', {dataset: {count: '10'}}), true);
  assert.equal(roster.tickets, tickets - 10);
  assert.match(renderMuster(ctx, 'recruit'), /aria-label="访贤结果"/);
  handleMuster(ctx,'m-receipt-close',{dataset:{}});
  assert.match(renderMuster(ctx, 'recruit'), /招募记录/);
  const saved = structuredClone(roster.teams);
  assert.throws(() => handleMuster(ctx, 'm-slot', {value: '', dataset: {team: '0', slot: '0'}}));
  assert.deepEqual(roster.teams, saved);
  assert.match(renderMuster(ctx, 'army'), /data-act="m-slot" data-team="0" data-slot="0" disabled/);
  assert.equal(handleMuster(ctx, 'unrelated', {dataset: {}}), false);
});

test('formations change a siege outcome, preserve other armies and support earlier saves', async () => {
  const model = await import('../web/domain/officers/roster.js');
  assert.equal(typeof model.setFormation, 'function');
  const roster = start();
  delete roster.formations;
  const foe = {troops: 200, style: 'shield', terrain: 'city', kind: 'city', level: 2};
  const before = fight(roster, 1, 700, foe, 981);
  model.setFormation(roster, 1, 'sappers');
  assert.equal(roster.formations[0], 'line');
  const after = fight(roster, 1, 700, foe, 981);
  assert.ok(after.siege > before.siege);
  assert.throws(() => model.setFormation(roster, 1, 'unknown'));
  assert.equal(roster.formations[1], 'sappers');
});

test('the fire commander starts a multi-round burn and battle reports distinguish its later damage', () => {
  const roster = start();
  roster.owned.zhouyu = {tactics: ['', '']};
  setSlot(roster, 0, 0, 'zhouyu');
  const foe = {troops: 900, terrain: 'water', level: 4, style: 'shield', kind: 'land'};
  const report = fight(roster, 0, 800, foe, 1946);
  assert.ok(report.log.some(line => line.includes('第1回合') && line.includes('隔岸传烽')));
  assert.ok(report.log.some(line => line.includes('第2回合') && /余火追伤[1-9]/.test(line)));
});

test('practice reports use the same scenario twice without spending soldiers, tickets or RNG state', () => {
  const roster = start();
  const ctx = {state: {roster, world: {armies:[{troops:520,capacity:820,busy:null},{troops:380,capacity:820,busy:null}]}},
    ui:{}, render(){}, toast(){}, act(fn){return fn(this.state)}};
  const before = JSON.stringify(ctx.state);
  assert.equal(handleMuster(ctx, 'm-section', {dataset:{section:'drill'}}),true);
  assert.equal(handleMuster(ctx, 'm-drill-run', {dataset:{}}),true);
  assert.ok(ctx.ui.musterDrill.log.length >= 2);
  const first = JSON.stringify(ctx.ui.musterDrill);
  handleMuster(ctx, 'm-drill-run', {dataset:{}});
  assert.equal(JSON.stringify(ctx.ui.musterDrill),first);
  assert.equal(JSON.stringify(ctx.state),before);
});

test('one command budget governs all three slots and rejecting an over-budget officer preserves the lineup', () => {
  const roster = start();
  for (const id of ['zhouyu', 'guanyu']) roster.owned[id] = {tactics:['','']};
  setSlot(roster,0,1,'zhouyu');
  const before = structuredClone(roster.teams[0]);
  assert.throws(() => setSlot(roster,0,2,'guanyu'), /统御/);
  assert.deepEqual(roster.teams[0],before);
  assert.ok(getTeam(roster,0).ready);
});

test('division strength and bodyguard targeting change casualties without creating or losing unreported soldiers', async () => {
  const model = await import('../web/domain/officers/roster.js');
  assert.equal(typeof model.setAllocation,'function');
  const roster = start();
  const foe = {troops:550,style:'archer',level:3,terrain:'plain',kind:'land'};
  const equal = fight(roster,0,600,foe,42);
  model.setAllocation(roster,0,'lead');
  const weighted = fight(roster,0,600,foe,42);
  assert.deepEqual(weighted.divisions.map(div=>div.initial),[300,150,150]);
  assert.equal(weighted.divisions.reduce((n,div)=>n+div.left,0),weighted.survivors);
  assert.notEqual(weighted.survivors,equal.survivors);
  assert.ok(weighted.log.some(line=>line.includes('瞄准赵云') && line.includes('廖化护卫')));
});

test('a quick vanguard cannot consume a mark placed later in the same round', () => {
  const roster = start();
  const foe = {troops:800,style:'shield',level:3,terrain:'hill',kind:'land'};
  const first = fight(roster,0,600,foe,2).log[1];
  assert.match(first,/法正出手[^。]*虚营引火/);
  assert.ok(first.indexOf('赵云出手') >= 0 && first.indexOf('赵云出手') < first.indexOf('法正出手'));
  assert.doesNotMatch(first,/赵云出手[^。]*乘隙突击/);
});

test('five factions each field fifteen distinct officers and the full library has thirty-six distinct effects', () => {
  const generals = RECRUIT_POOLS.all.members;
  const tactics = Object.values(TACTICS);
  for (const faction of ['魏','蜀','吴','汉','群']) {
    assert.equal(generals.filter(g => g.faction === faction).length, 15, faction);
  }
  assert.equal(generals.length, 75);
  assert.equal(new Set(generals.map(g => g.name)).size, 75);
  assert.equal(tactics.length, 36);
  assert.equal(new Set(tactics.map(t => t.effect)).size, 36);
  const roster = start();
  for (const [slot,id] of ['simayi','xiahoudun','lidian'].entries()) {
    roster.owned[id] = {tactics:['','']};
    setSlot(roster,0,slot,id);
  }
  assert.equal(getTeam(roster,0).ready,true);
  roster.owned.guojia = {tactics:['','']};
  assert.throws(() => setSlot(roster,0,2,'guojia'), /统御/);
});

test('unversioned draws replay with their historical pool and an existing roster continues into the fixed-star pool', () => {
  const receipt = {before:3663131703,sinceFamous:1,sinceGood:1,wish:'zhugeliang',wishDue:false,
    id:'caohong',rarity:'common',reason:'常规',after:3031296033,seq:2,duplicate:false,insight:0};
  assert.equal(verifyDraw(receipt),true);
  assert.equal(verifyDraw({...receipt,poolVersion:73}),false);
  const roster = start();
  Object.assign(roster,{rng:receipt.after,total:29,sinceFamous:29,sinceGood:9,wish:'guanyu',wishDue:true,history:[receipt]});
  roster.owned.caohong = {tactics:['point','rush']};
  const draw = recruit(roster,1)[0];
  assert.equal(draw.poolVersion,4);
  assert.equal(draw.id,'guanyu');
  assert.equal(draw.seq,30);
  assert.equal(draw.reason,'三十招保底');
  assert.deepEqual(roster.owned.caohong.tactics,['point','rush']);
  assert.ok(roster.history.every(verifyDraw));
  roster.tickets = 5000;
  for (let i=0; i<500; i++) recruit(roster,10);
  assert.equal(Object.keys(roster.owned).length,75);
});

test('the original lineups keep their historical seeded casualty totals', () => {
  const foe = {troops:550,level:3,style:'shield',terrain:'hill',kind:'land'};
  assert.deepEqual([0,1].map(team => {
    const {survivors,enemyLeft,siege} = fight(start(),team,650,foe,1946);
    return [survivors,enemyLeft,siege];
  }),[[385,0,131],[454,0,173]]);
});

function drillWith(leader, tactic, foe, seed) {
  const roster = start();
  roster.owned[leader] = {tactics:['','']};
  setSlot(roster,0,0,leader);
  if (tactic) {
    roster.insight = 100;
    if (!roster.learned.includes(tactic)) learnTactic(roster,tactic);
    equipTactic(roster,leader,0,tactic);
  }
  return fight(roster,0,800,foe,seed);
}

test('a slow counterattacker uses actual losses after the enemy acts, and cannot retaliate early', () => {
  assert.ok(GENERALS.xiahoudun);
  const foe = {troops:800,level:12,style:'shield',terrain:'hill',kind:'land'};
  const slow = drillWith('xiahoudun','',foe,42).log[1];
  assert.match(slow,/守军瞄准.+夏侯惇出手[^。]*反击追伤[1-9]/);
  const fast = drillWith('xiahoudun','',{...foe,level:1},42).log[1];
  assert.match(fast,/夏侯惇出手.+守军瞄准/);
  assert.doesNotMatch(fast,/反击追伤/);
});

test('breaching a shield line opens two follow-up hits and the breaker does not use its own opening', () => {
  assert.ok(GENERALS.gaoshun);
  const foe = {troops:1300,level:2,style:'shield',terrain:'plain',kind:'land'};
  const line = drillWith('gaoshun','',foe,42).log[1];
  assert.match(line,/高顺出手[^。]*破甲开隙/);
  assert.doesNotMatch(line,/高顺出手[^。]*承隙增伤/);
  assert.equal((line.match(/承隙增伤/g)||[]).length,2);
  assert.doesNotMatch(drillWith('gaoshun','',{...foe,style:'archer'},42).log[1],/破甲开隙/);
});

test('a medic restores old wounds on a surviving division and pursuit executes only weakened foes', () => {
  assert.ok(GENERALS.huatuo && GENERALS.lvbu);
  const foe = {troops:600,level:1,style:'shield',terrain:'plain',kind:'land'};
  const medic = drillWith('huatuo','',foe,17);
  assert.match(medic.log.join('\n'),/诊治[^。]*归队[1-9]/);
  assert.ok(medic.divisions.every(d=>d.left<=d.initial));
  const raider = drillWith('lvbu','',foe,17);
  assert.doesNotMatch(raider.log[1],/追歼增伤/);
  assert.ok(raider.log.slice(2).some(line=>line.includes('追歼增伤')));
});

test('catalog and manual filters combine and can be cleared from an empty result', () => {
  const roster = start();
  const ctx = {state:{roster,world:{armies:[{troops:600,capacity:600},{troops:600,capacity:600}]}},ui:{},render(){}};
  const act = (action,data={},value='')=>handleMuster(ctx,action,{dataset:data,value});
  act('m-section',{section:'officers'});
  act('m-catalog',{filter:'all'});
  act('m-filter',{key:'musterFaction'},'群');
  act('m-filter',{key:'musterRole'},'军师');
  const officers = renderMuster(ctx,'army');
  assert.match(officers,/data-officer="jiaxu"/);
  assert.doesNotMatch(officers,/data-officer="(lvbu|zhugeliang)"/);
  act('m-catalog',{filter:'owned'});
  assert.match(renderMuster(ctx,'army'),/没有符合/);
  act('m-section',{section:'manuals'});
  act('m-filter',{key:'manualMechanic'},'伤兵恢复');
  const manuals = renderMuster(ctx,'army');
  assert.match(manuals,/伤营分诊/);
  assert.doesNotMatch(manuals,/短兵急袭/);
  assert.match(manuals,/回合末/);
  act('m-filter',{key:'manualMechanic'},'');
  assert.match(renderMuster(ctx,'army'),/短兵急袭/);
});

test('forewarning and fire set up specialist manuals, and consuming a mark removes it for subsequent riders', () => {
  assert.ok(TACTICS.fan && TACTICS.exploit);
  const foe = {troops:950,level:3,style:'shield',terrain:'forest',kind:'land'};
  const logs = Array.from({length:32},(_,seed)=>drillWith('zhouyu','fan',foe,seed).log);
  assert.ok(logs.every(log=>!log[1].includes('借火追伤')));
  assert.ok(logs.some(log=>log.some(line=>/余火追伤[1-9].*借火追伤[1-9]/.test(line))));
  const roster = start();
  for (const id of ['jiaxu','lidian']) roster.owned[id]={tactics:['','']};
  setSlot(roster,0,1,'jiaxu');
  setSlot(roster,0,2,'lidian');
  roster.owned.zhaoyun.tactics = ['point',''];
  roster.owned.lidian.tactics = ['rush',''];
  const rounds = Array.from({length:100},(_,seed)=>fight(roster,0,750,foe,seed).log[1]);
  const paired = rounds.find(line=>/探骑标阵.*耗隙护阵.*李典出手[^。]*短兵急袭/.test(line));
  assert.ok(paired);
  assert.doesNotMatch(paired,/李典出手[^。]*乘隙突击/);
});

test('an early challenge redirects the enemy attack while deployed barriers really reduce casualties', () => {
  assert.ok(GENERALS.caoren && TACTICS.barrier);
  const foe = {troops:720,level:1,style:'cavalry',terrain:'plain',kind:'land'};
  const lines = Array.from({length:20},(_,seed)=>drillWith('caoren','',foe,seed).log[1]);
  assert.ok(lines.some(line=>/曹仁出手[^。]*邀战引敌.*守军瞄准曹仁/.test(line)));
  const losses = line=>Number(line.match(/我损(\d+)/)[1]);
  const reduced = Array.from({length:40},(_,seed)=>{
    const fort = drillWith('zhaoyun','barrier',foe,seed).log[1];
    const control = drillWith('zhaoyun','laststand',foe,seed).log[1];
    return fort.includes('掩体吸收') && losses(fort)<losses(control);
  });
  assert.ok(reduced.some(Boolean));
});

test('battle reports distinguish an unrolled follow-up from a rolled skill whose condition is unmet', () => {
  const archer = {troops:600,level:3,style:'archer',terrain:'plain',kind:'land'};
  const roster = start();
  roster.owned.zhaoyun.awakened=true;
  equipTactic(roster,'zhaoyun',1,'point');
  const round = fight(roster,0,600,archer,1946).log[1];
  assert.match(round,/赵云出手[^。]*未发动·短兵急袭、探骑标阵/);
  assert.doesNotMatch(round,/未发动·白马折冲/);
  const counter = drillWith('xiahoudun','',{...archer,level:1},42).log[1];
  assert.match(counter,/条件未达·受创还锋（本回合须先受损）/);
  assert.doesNotMatch(counter,/未发动·受创还锋/);
  const supply = drillWith('jiaxu','',archer,16).log[1];
  assert.match(supply,/条件未达·易隙藏兵（须已有破绽）/);
});

test('fixed stars cover five probability intervals and every duplicate produces one officer copy', async () => {
  const {starsForChance} = await import('../web/domain/officers/roster.js');
  assert.deepEqual([1,2,3,4,5].map(n=>RECRUIT_POOLS.all.tiers[n].length),[6,8,10,27,24]);
  assert.equal(typeof starsForChance,'function');
  assert.deepEqual([0,0.04999999,0.05,0.29999999,0.30,0.59999999,0.60,0.84999999,0.85,0.99999999].map(starsForChance),[5,5,4,4,3,3,2,2,1,1]);
  const roster = start(67);
  roster.tickets=5000;
  const seen=new Set(), duplicates=new Set();
  for(let i=0;i<500;i++) for(const draw of recruit(roster,10)) {
    assert.equal(draw.stars,GENERALS[draw.id].stars);
    assert.equal(draw.insight,0);
    assert.equal(draw.copies,Number(draw.duplicate));
    assert.ok(verifyDraw(draw));
    seen.add(draw.id);
    if(draw.duplicate) duplicates.add(draw.stars);
  }
  assert.equal(seen.size,75);
  assert.deepEqual([...duplicates].sort(),[1,2,3,4,5]);
  assert.throws(()=>setWish(roster,'huatuo'),/5 星/);
});

test('legacy receipts keep their original award and grade, while v3 replays include the star tier', () => {
  const base={before:3663131703,sinceFamous:1,sinceGood:1,wish:'zhugeliang',wishDue:false,rarity:'common',
    reason:'常规',after:3031296033,seq:2,duplicate:true,insight:2};
  const v1={...base,id:'caohong'},v2={...base,poolVersion:2,id:'yuejin'};
  const roster=start(77);
  roster.history=[v1,v2];roster.total=29;roster.sinceFamous=29;roster.sinceGood=9;roster.wishDue=true;
  const v3={...base,poolVersion:3,id:'dongxi',stars:2,duplicate:false,insight:0};
  const [v4]=recruit(roster,1);
  assert.ok(verifyDraw(v1) && verifyDraw(v2) && verifyDraw(v3) && verifyDraw(v4));
  assert.deepEqual([v4.stars,v4.poolVersion,v4.reason,v4.id],[5,4,'三十招保底','zhugeliang']);
  assert.equal(verifyDraw({...v2,insight:3}),false);
  assert.equal(verifyDraw({...v3,stars:4}),false);
  const ui = {};
  const page=renderMuster({state:{roster},ui},'recruit');
  assert.match(page,/3 星 · 旧池军将/);
  assert.match(page,/重逢，研习 \+2/);
  assert.match(page,/1 星 15%/);
});

test('ten-draw pity overrides all three low stars while never downgrading five stars', () => {
  const naturalTiers = new Set();
  for(let seed=0; seed<120; seed++) {
    let r=start(seed);
    const ordinary=recruit(r,1)[0];
    naturalTiers.add(ordinary.stars);
    r=start(seed);r.sinceGood=9;
    const forced=recruit(r,1)[0];
    assert.equal(forced.stars,Math.max(4,ordinary.stars));
    assert.equal(forced.reason,ordinary.stars<4?'十招保底':'常规');
  }
  assert.equal(naturalTiers.size,5);
});

test('muster filters by all five star tiers and the books are filtered only by their main mechanism', () => {
  const roster=start();
  const ctx={state:{roster,world:{armies:[{troops:300,capacity:600},{troops:300,capacity:600}]}},ui:{},render(){}};
  const act=(action,data,value)=>handleMuster(ctx,action,{dataset:data,value});
  act('m-section',{section:'officers'});act('m-catalog',{filter:'all'});
  act('m-filter',{key:'musterStars'},'1');
  const officers=renderMuster(ctx,'army');
  assert.match(officers,/data-officer="zhoucang"/);
  assert.doesNotMatch(officers,/data-officer="zhaoyun"/);
  assert.match(officers,/1 星/);
  act('m-section',{section:'manuals'});
  const manuals=renderMuster(ctx,'army');
  assert.match(manuals,/战法机制<select/);
  assert.doesNotMatch(manuals,/data-key="manualStyle"|data-key="manualCategory"/);
  act('m-filter',{key:'manualMechanic'},'攻城破甲');
  assert.match(renderMuster(ctx,'army'),/楔阵破甲/);
  assert.doesNotMatch(renderMuster(ctx,'army'),/伤营分诊/);
});

test('Han alone forms a fifteen-officer catalog and receives the three-officer faction bonus', () => {
  const roster = start();
  const ctx = {state:{roster,world:{armies:[{troops:600,capacity:600},{troops:600,capacity:600}]}},
    ui:{musterSection:'officers',musterAll:true},render(){}};
  handleMuster(ctx,'m-filter',{dataset:{key:'musterFaction'},value:'汉'});
  const page=renderMuster(ctx,'army');
  assert.match(page,/data-act="m-gallery-faction" data-faction="汉" aria-pressed="true"/);
  assert.equal((page.match(/data-act="m-inspect"/g)||[]).length,15);
  assert.doesNotMatch(page,/data-officer="lvbu"/);
  for(const [slot,id] of ['huangfusong','luzhi','wufu'].entries()) {
    roster.owned[id]={tactics:['','']};
    setSlot(roster,0,slot,id);
  }
  const report=fight(roster,0,600,{troops:400,level:3,style:'shield',terrain:'city',kind:'city'},1946);
  assert.match(report.log[0],/3名同阵营武将协力/);
});

test('version four credits the same officer once, preserves old insight and validates the copy on its receipt', () => {
  const roster = start();
  roster.insight=53;
  const oldReceipt = {poolVersion:3,before:77,sinceFamous:0,sinceGood:0,wish:'zhugeliang',wishDue:false,id:'lingtong',
    rarity:'common',reason:'常规',after:3663131703,stars:3,seq:1,duplicate:true,insight:3};
  roster.history.push(oldReceipt);
  roster.total=1;
  roster.sinceFamous=29;roster.wishDue=true;setWish(roster,'zhaoyun');
  assert.equal(verifyDraw(oldReceipt),true);
  const [draw]=recruit(roster,1);
  assert.equal(draw.poolVersion,4);
  assert.equal(draw.copies,1);
  assert.equal(draw.insight,0);
  assert.equal(roster.insight,53);
  assert.equal(roster.owned.zhaoyun.copies,1);
  assert.equal(roster.owned.lingtong.copies||0,0);
  assert.equal(verifyDraw({...draw,copies:0}),false);
  assert.equal(verifyDraw({...draw,insight:15}),false);
  const text=renderMuster({state:{roster},ui:{}},'recruit');
  assert.match(text,/同名副本 \+1/);
  assert.match(text,/其他武将觉醒/);
  assert.match(text,/重逢，研习 \+3/);
});
