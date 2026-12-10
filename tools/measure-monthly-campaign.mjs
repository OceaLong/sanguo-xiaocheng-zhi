import {advance, createSeasonWorld, order, seasonInfo} from '../web/domain/campaign/world.js';
import assert from 'node:assert/strict';
import {createRoster,GENERALS,recruit} from '../web/domain/officers/roster.js';
import {advancementInfo,allocateAttribute,attributeLimit} from '../web/domain/officers/advancement.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const VISIT = 8 * HOUR;
const TOTAL = 250;
const PASS_ROUTES = [[13,14,8],[18,19,20,21]];
const CENTRE_ROUTE = [13,14,15,16,17];

function fresh(seed) {
  return {world:createSeasonWorld(0,seed),roster:createRoster(seed)};
}

// Each visit allows one construction order and at most one accepted order per army.
// Failed orders (e.g. a pass is not open yet, or the army is on the road) are skipped.
function expandBarracks(state) {
  if (state.world.buildings.barracks < 5 && !state.world.construction)
    order(state,'upgrade',{building:'barracks'});
}

function passOrders(state) {
  const {world}=state;
  PASS_ROUTES.forEach((route,team)=>{
    const army=world.armies[team], pass=route.at(-1);
    const next=route.find(id=>world.tiles[id].owner!=='player');
    if (army.troops<Math.min(750,army.capacity*.8)) {
      order(state,'recruit',{tile:world.home,team});
    } else if(world.tiles[pass].owner==='player' && world.invasion?.tile===pass) {
      order(state,'defend',{tile:pass,team});
    } else if(next!==undefined) {
      order(state,world.tiles[next].kind==='city'?'siege':'march',{tile:next,team});
    }
  });
}

function centreOrders(state) {
  const {world}=state;
  const next=CENTRE_ROUTE.find(id=>world.tiles[id].owner!=='player');
  if (next===world.enemyHome) {
    const raid=order(state,'blockade',{tile:next,team:1});
    if (!raid.ok) order(state,'lure',{tile:next,team:1});
  }
  if (world.armies[0].troops<650) order(state,'recruit',{tile:world.home,team:0});
  else order(state,next===world.enemyHome?'siege':'march',{tile:next,team:0});
}

function spendLevelPoints(state) {
  for (const id of Object.keys(state.roster.owned)) {
    const general=GENERALS[id], info=advancementInfo(state,general);
    if (info.busy) continue;
    let available=info.available.level;
    for(const key of ['might','command','speed','intellect']) {
      if (!available) break;
      const amount=Math.min(available,attributeLimit(general,key)-info.attributes[key]);
      if (amount>0) {
        allocateAttribute(state,general,'level',key,amount);
        available-=amount;
      }
    }
  }
}

const levels=[10,20,30,40];
const starters=createRoster(1).teams.flat();
const dayOf = at => Math.min(30,Math.floor(at/DAY)+1);

function observeReports(world,stats,previousSerial) {
  const recent=world.reports.filter(report=>report.id>previousSerial).reverse();
  assert.equal(recent.length,world.serial-previousSerial,'两次观察之间有军报过期');
  for(const report of recent) {
    const day=dayOf(report.at);
    for(const id of [8,21]) {
      if(report.title===world.tiles[id].name+' · 攻克') stats.captured[id]??=day;
    }
    if(day>=11 && day<=20) {
      if(report.title==='紫檀关 · 北道扰粮') stats.northRaids.add(report.at);
      if(report.title==='梅坞关 · 南道破械') stats.southRaids.add(report.at);
    }
    if(report.garrison?.owner==='player') {
      const loss=report.garrison.initial-report.garrison.survivors;
      assert.ok(loss>=0);
      stats.garrisonLoss+=loss;
    }
    for(const battle of report.engagements || []) {
      const survivors=battle.divisions.reduce((sum,unit)=>sum+unit.left,0);
      const loss=battle.snapshot.deployed-survivors;
      assert.ok(loss>=0 && loss<=battle.snapshot.deployed);
      stats.armyLoss+=loss;
      for(const receipt of battle.receipts) {
        for(const level of levels) {
          if(receipt.before.level<level && receipt.after.level>=level)
            stats.levelDays[receipt.id][level]=day;
        }
      }
    }
  }
}

function campaign(seed,route,spend) {
  const state=fresh(seed), {world}=state;
  const stats={armyLoss:0,garrisonLoss:0,captured:{},northRaids:new Set(),southRaids:new Set(),
    levelDays:Object.fromEntries(starters.map(id=>[id,{}])),bothActive:false};
  let serial=0;
  for(let visit=0;visit<=world.endsAt;visit+=VISIT) {
    advance(state,visit);
    observeReports(world,stats,serial);
    serial=world.serial;
    if(world.status!=='playing') break;
    if(visit>=10*DAY && visit<20*DAY && seasonInfo(world).benefits.every(b=>b.active)) stats.bothActive=true;
    if(spend) spendLevelPoints(state);
    if(route==='idle') continue;
    expandBarracks(state);
    if(visit>=20*DAY) centreOrders(state);
    else if(route==='passes') passOrders(state);
    else world.armies.forEach((army,team)=>{
      if(army.troops<army.capacity*.9) order(state,'recruit',{tile:world.home,team});
    });
  }
  stats.day=seasonInfo(world).day;
  stats.outcome=world.status==='won'?'胜':world.tiles[world.home].owner==='enemy'?'失都':'期满';
  stats.sameRaid=[...stats.northRaids].some(at=>stats.southRaids.has(at));
  return stats;
}

function dayCounts(days) {
  const counts=new Map();
  for(const day of days) counts.set(day,(counts.get(day) || 0)+1);
  return [...counts.entries()].sort((a,b)=>a[0]-b[0]).map(([day,n])=>'D'+day+'×'+n).join('、') || '无';
}
function average(rows,key) {
  return (rows.reduce((sum,row)=>sum+row[key],0)/rows.length).toFixed(1);
}
function distribution(days) {
  return dayCounts(days)+'；未到 '+(TOTAL-days.length);
}

console.log('固定种子 1–'+TOTAL+'，每 8 小时上线，两队使用开局六将和初始编成。');
console.log('双关线前 20 天沿两路夺关，D21 起与中路执行同一攻都军令；中路线前 20 天仅扩营补兵。放置线全程不下军令。');
console.log('加点组每次上线仅为空闲武将分配等级点，顺序为武力、统率、速度、智略，单项满额后换下一项。');
for(const spend of [false,true]) {
  for(const [route,label] of [['passes','双关'],['centre','中路'],['idle','放置']]) {
    const rows=Array.from({length:TOTAL},(_,i)=>campaign(i+1,route,spend));
    console.log('\n'+(spend?'顺序加点':'零加点')+' · '+label+' · '+TOTAL+' 局');
    for(const outcome of ['胜','失都','期满']) {
      const days=rows.filter(r=>r.outcome===outcome).map(r=>r.day);
      console.log(outcome+' '+days.length+' 局，'+dayCounts(days));
    }
    const captures=id=>distribution(rows.map(r=>r.captured[id]).filter(day=>day!==undefined));
    console.log('北关首次攻克 '+captures(8)+'；南关首次攻克 '+captures(21));
    console.log('D11–20 双关同时可用 '+rows.filter(r=>r.bothActive).length+' 局，同轮双路生效 '+rows.filter(r=>r.sameRaid).length+' 局');
    console.log('每局平均战损，部队 '+average(rows,'armyLoss')+' 人，己方驻军 '+average(rows,'garrisonLoss')+' 人');
    const grouped=new Map();
    for(const id of starters) {
      const line=levels.map(level=>level+' 级 '+distribution(rows.map(r=>r.levelDays[id][level]).filter(Boolean))).join(' / ');
      if(!grouped.has(line)) grouped.set(line,[]);
      grouped.get(line).push(GENERALS[id].name);
    }
    for(const [line,names] of grouped) console.log(names.join('、')+'各自：'+line);
  }
}
console.log('');
// An independent collection sample spends the 12 tickets granted to a new player.
const collections=[],fives=[],wish=[];
for(let seed=1;seed<=1000;seed++){
  const roster=createRoster(seed);
  const draws=[...recruit(roster,10),...recruit(roster,1),...recruit(roster,1)];
  collections.push(Object.keys(roster.owned).length-6);
  if(draws.some(draw=>draw.stars===5)) fives.push(seed);
  if(draws.some(draw=>draw.id===roster.wish)) wish.push(seed);
}
collections.sort((a,b)=>a-b);
console.log('独立新档种子 1–1000，初始 12 令全用。新增武将人数范围 '+collections[0]+'–'+collections.at(-1)+
  '，中位数 '+((collections[499]+collections[500])/2)+'；至少一位五星 '+fives.length+' 局，取得初始心愿 '+wish.length+' 局。');
