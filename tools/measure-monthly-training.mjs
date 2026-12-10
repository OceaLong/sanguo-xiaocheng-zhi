import assert from 'node:assert/strict';
import {advance, createSeasonWorld, order, seasonInfo} from '../web/domain/campaign/world.js';
import {createRoster, GENERALS} from '../web/domain/officers/roster.js';
import {advancementInfo, allocateAttribute, attributeLimit} from '../web/domain/officers/advancement.js';

const DAY = 24 * 3600000;
const VISIT = DAY / 3;
const TOTAL = 250;

function spendLevelPoints(state) {
  for (const id of state.roster.teams[0]) {
    const general = GENERALS[id];
    const info = advancementInfo(state,general);
    if (info.busy) continue;
    let available = info.available.level;
    for (const key of ['might','command','speed','intellect']) {
      if (!available) break;
      const amount = Math.min(available,attributeLimit(general,key)-info.attributes[key]);
      if (amount > 0) {
        allocateAttribute(state,general,'level',key,amount);
        available -= amount;
      }
    }
  }
}

function giveOrders(state) {
  const {world,roster} = state;
  if (!world.construction && world.buildings.barracks < 5) {
    order(state,'upgrade',{building:'barracks'});
  }
  const army = world.armies[0];
  if (army.busy) return;
  const send = (type,tile) => order(state,type,{team:0,tile}).ok;
  const invasion = world.invasion;
  if (invasion && world.tiles[invasion.tile].owner === 'player' &&
      invasion.at-world.now <= VISIT && army.troops >= 500 && send('defend',invasion.tile)) return;
  if (army.troops < Math.min(850,army.capacity*.85) && send('recruit',world.home)) return;
  const targets = world.tiles.filter(tile => tile.owner !== 'player' && tile.id !== world.enemyHome);
  targets.sort((a,b) => b.level-a.level || a.id-b.id);
  for (const target of targets) {
    if (send(target.kind === 'city' ? 'siege' : 'march',target.id)) return;
  }
  const leader = roster.teams[0][0];
  send(roster.owned[leader].level >= 40 ? 'siege' : 'lure',world.enemyHome);
}

function train(seed) {
  const state = {world:createSeasonWorld(0,seed),roster:createRoster(seed)};
  const {world,roster} = state;
  const ids = roster.teams[0];
  const totals = Object.fromEntries(ids.map(id => [id,0]));
  const reached = {};
  let serial = 0, fights = 0, kills = 0;
  for (let visit=0; visit<=world.endsAt; visit+=VISIT) {
    advance(state,visit);
    const reports = world.reports.filter(report => report.id > serial).reverse();
    assert.equal(reports.length,world.serial-serial,'两次观察之间有军报过期');
    serial = world.serial;
    for (const report of reports) {
      for (const battle of report.engagements || []) {
        if (battle.team !== 0) continue;
        fights++;
        kills += battle.netKills;
        for (const receipt of battle.receipts) {
          totals[receipt.id] += receipt.credited;
          if (receipt.before.level < 40 && receipt.after.level === 40) {
            reached[receipt.id] = {
              battleId:battle.battleId, title:report.title, day:1+Math.floor(report.at/DAY),
              fights, kills, earned:totals[receipt.id], xp:receipt.after.xp
            };
          }
        }
      }
    }
    if (world.status !== 'playing') break;
    spendLevelPoints(state);
    giveOrders(state);
  }
  return {seed,ids,reached,status:world.status,endDay:seasonInfo(world).day};
}

const rows = Array.from({length:TOTAL},(_,i) => train(i+1));
const fullTeam = rows.filter(row => row.ids.every(id => row.reached[id]));
const together = fullTeam.filter(row => new Set(row.ids.map(id => row.reached[id].battleId)).size === 1);
const teamDays = fullTeam.map(row => Math.max(...row.ids.map(id => row.reached[id].day))).sort((a,b) => a-b);
const teamFights = fullTeam.map(row => Math.max(...row.ids.map(id => row.reached[id].fights)));
console.log('初始六将、世界与招募种子 1–'+TOTAL+'，每 8 小时给云麾军下令。');
console.log('三将均到 40 级 '+fullTeam.length+' 局，其中同一场交战到达 '+together.length+' 局。');
if (teamDays.length) {
  const counts = new Map();
  for (const day of teamDays) counts.set(day,(counts.get(day) || 0)+1);
  const median = (teamDays[Math.floor((teamDays.length-1)/2)]+teamDays[Math.floor(teamDays.length/2)])/2;
  console.log('到级日 '+[...counts].map(([day,n]) => 'D'+day+'×'+n).join('、')+'，中位 D'+median+'。');
  console.log('D21 结束前到达 '+teamDays.filter(day => day<=21).length+' 局，达标时已交战 '+
    Math.min(...teamFights)+'–'+Math.max(...teamFights)+' 场。');
}
console.log('最终攻克敌都 '+rows.filter(row => row.status==='won').length+'/'+TOTAL+' 局。');
const example = rows[0];
console.log('种子 '+example.seed+'，终局 D'+example.endDay+'。');
for (const id of example.ids) {
  const result = example.reached[id];
  console.log(result ? GENERALS[id].name+' D'+result.day+' '+result.title+'到 40 级，第 '+result.fights+
    ' 战，部队累计净歼 '+result.kills+' 人，本将实收 '+result.earned+' 经验，本级余 '+result.xp+'。' :
    GENERALS[id].name+' 当季未到 40 级。');
}
