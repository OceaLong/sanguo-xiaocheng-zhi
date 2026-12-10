import {additionalOfficers, hanOfficers, fieldEffects, manuals} from './roster-content.js';
import {ATTRIBUTES, officerAttributes, effectiveAttributes, canUseTacticSlot, createOfficerCard} from './advancement.js';

// Historic officers with original battlefield roles and signature tactics.
const originalOfficers = [
  ['zhaoyun', '赵云', '蜀', 'famous', 'cavalry', '先锋', 91, 96, '白马折冲', 'vanguard'],
  ['fazheng', '法正', '蜀', 'good', 'archer', '谋士', 82, 77, '虚营引火', 'mark'],
  ['liaohua', '廖化', '蜀', 'common', 'shield', '守将', 73, 70, '轮盾护旗', 'guard'],
  ['huanggai', '黄盖', '吴', 'good', 'shield', '攻坚', 86, 65, '蒙舟破栅', 'siege'],
  ['lusu', '鲁肃', '吴', 'good', 'archer', '军师', 87, 70, '分仓济军', 'supply'],
  ['lingtong', '凌统', '吴', 'common', 'cavalry', '先锋', 76, 85, '飞桨争渡', 'charge'],
  ['zhugeliang', '诸葛亮', '蜀', 'famous', 'archer', '军师', 98, 76, '星筹分垒', 'foresight'],
  ['guanyu', '关羽', '蜀', 'famous', 'cavalry', '攻坚', 96, 89, '长堤破垒', 'cleave'],
  ['huangyueying', '黄月英', '蜀', 'good', 'archer', '攻坚', 83, 76, '绞索悬桥', 'engine'],
  ['caocao', '曹操', '魏', 'famous', 'cavalry', '统帅', 99, 81, '连烽布令', 'signal'],
  ['zhangliao', '张辽', '魏', 'famous', 'cavalry', '先锋', 94, 95, '卷旗疾进', 'pin'],
  ['dengai', '邓艾', '魏', 'good', 'shield', '攻坚', 87, 75, '缒岭开关', 'siege'],
  ['xunyu', '荀彧', '魏', 'good', 'archer', '军师', 88, 74, '简册调粮', 'heal'],
  ['yujin', '于禁', '魏', 'common', 'shield', '守将', 79, 65, '深沟连盾', 'guard'],
  ['caohong', '曹洪', '魏', 'common', 'cavalry', '先锋', 72, 80, '渡口回锋', 'charge'],
  ['zhouyu', '周瑜', '吴', 'famous', 'archer', '统帅', 96, 86, '隔岸传烽', 'fire'],
  ['sunshangxiang', '孙尚香', '吴', 'famous', 'archer', '游击', 89, 94, '回舷飞矢', 'volley'],
  ['chengpu', '程普', '吴', 'good', 'shield', '守将', 87, 68, '江堤列壁', 'cover'],
  ['dongxi', '董袭', '吴', 'common', 'shield', '攻坚', 74, 77, '斫缆清港', 'siege'],
  ['zhoucang', '周仓', '蜀', 'common', 'shield', '守将', 71, 72, '负楯开道', 'guard'],
  ['jianyong', '简雍', '蜀', 'common', 'archer', '谋士', 74, 74, '疑书示敌', 'mark'],
];
const officerStars = {
  zhoucang:1, jianyong:1, bulianshi:1, kongrong:1,
  liaohua:2, caohong:2, dongxi:2, lidian:2, maliang:2, hansui:2,
  lingtong:3, yujin:3, yuejin:3, wangping:3, handang:3, zhangxiu:3,
  tangji:1, zhumu:1, fushou:2, wufu:2, liuhong:3, xunshuang:3, caiyong:3, yangbiao:3,
};
export const STAR_TIERS = [
  {stars:1, percent:15}, {stars:2, percent:25}, {stars:3, percent:30},
  {stars:4, percent:25}, {stars:5, percent:5},
];
const versionTwoRows = [...originalOfficers, ...additionalOfficers];
const poolRows = [...versionTwoRows, ...hanOfficers];
const guestOfficer = ['shendu','小城','川陵','famous','shield','守将',94,78,'系舟为垒','barrier'];
// Preserve the guest's original command cost so existing lineups stay within 18.
export const GENERALS = Object.fromEntries([...poolRows, guestOfficer].map(([id, name, faction, rarity, style, role, command, speed, signature, effect]) =>
  [id, { id, name, faction, rarity, stars:rarity==='common' ? officerStars[id] : rarity==='good' ? 4 : 5,
    style, role, command, speed, signature, effect, cost:id==='shendu'?5:{famous:7,good:5,common:4}[rarity] }]));

export const RARITIES = { famous: '名将', good: '良将', common: '军将' };
export const STYLES = { cavalry: '骑军', shield: '盾军', archer: '弓军' };
export const EFFECTS = {
  charge: '突击提高本回合伤害，命中破绽时追加伤害。',
  mark: '识破敌阵，提高伤害并为本回合的突击标出破绽。',
  guard: '列盾减免本回合所受伤害，可与救护配合。',
  siege: '摧垒增加城防损伤，攻打城关时也提高战斗伤害。',
  heal: '救护本回合受伤的士卒，有盾阵掩护时多救回一部分。',
  rally: '整队鼓舞，提高本回合攻势和先手速度。',
  flank: '侧击提高攻势，取得先手时追加伤害。',
  vanguard: '骑军突击，乘敌阵破绽追击。抢得先手时再以游骑掩护撤回。',
  foresight: '预判敌军部署。本回合与下一回合标出破绽、提升先手速度。',
  cleave: '正面斩阵。敌军尚有半数以上兵力时伤害更高，同时摧毁城防。',
  engine: '架设攻具，从下一回合起连续两回合压制守军并累积摧城威力。',
  signal: '传令各部。本回合与下一回合提升速度和攻势。',
  pin: '截击敌方前锋。本回合与下一回合压低敌军速度、削弱来袭。',
  fire: '引燃敌营，随后两回合持续追伤。林地、水泽的余火更盛。',
  volley: '密集齐射。先手或敌阵暴露破绽时追加伤害，两者可叠加。',
  supply: '接续辎重。本回合和下一回合救回伤卒，列盾时救护效果提高。',
  cover: '分列盾阵。晚于敌军出手时，为下一回合留盾，同时掩护本回合救护。',
  ...fieldEffects,
};
export const TACTICS = Object.fromEntries(manuals.map(([id, name, effect, cost, mechanic, styles, trigger]) =>
  [id, {id, name, effect, cost, mechanic, category:mechanic, styles, trigger}]));
export const FORMATIONS = {
  line: {name:'平列阵', description:'攻守均衡，各部依其本领交战。'},
  wedge: {name:'锋矢阵', description:'前三回合伤害增加 16%，期间承受伤害增加 8%。'},
  ring: {name:'环盾阵', description:'全程所受伤害减少 18%，造成的直接伤害减少 9%。'},
  wing: {name:'雁行阵', description:'全程速度增加 6。先手时直接伤害增加 12%，后手时减少 6%。'},
  sappers: {name:'登城阵', description:'攻城直接伤害增加 8%，破城防威力增加 30%。野战伤害减少 8%，速度降低 7。'},
};
export const COMMAND_LIMIT = 18;
export const ALLOCATIONS = {
  equal: {name:'均分三部', shares:[34,33,33]},
  lead: {name:'主将领重兵', shares:[50,25,25]},
  left: {name:'副将一领重兵', shares:[25,50,25]},
  right: {name:'副将二领重兵', shares:[25,25,50]},
  twins: {name:'两翼并进', shares:[20,40,40]},
};

export function commandUsed(roster, team) {
  return roster.teams[team].reduce((sum,id) => sum + (GENERALS[id]?.cost || 0),0);
}

export function setAllocation(roster, team, key) {
  if (!roster.teams[team] || !Object.hasOwn(ALLOCATIONS,key)) throw new Error('请选择可用分兵法');
  roster.allocations ??= roster.teams.map(() => 'equal');
  roster.allocations[team] = key;
}

function apportion(total, weights) {
  const weight = weights.reduce((n,x)=>n+x,0);
  if (!weight) return weights.map(()=>0);
  const exact = weights.map(x=>x*total/weight);
  const counts = exact.map(Math.floor);
  const remainders = exact.map((x,i)=>({i,fraction:x-counts[i]})).sort((a,b)=>b.fraction-a.fraction || a.i-b.i);
  const extras = total-counts.reduce((n,x)=>n+x,0);
  for (let i=0; i<extras; i++) counts[remainders[i].i]++;
  return counts;
}

export function divisionStrength(roster, team, troops) {
  const key = roster.allocations?.[team] || 'equal';
  return apportion(troops,ALLOCATIONS[key].shares);
}

const startingTeams = [['zhaoyun', 'fazheng', 'liaohua'], ['huanggai', 'lusu', 'lingtong']];
const teamNames = ['云麾军', '横江军'];
// Unversioned receipts were written with the original 21-officer pool.
function buildPool(generals, grade) {
  return Object.fromEntries(STAR_TIERS.map(({stars}) => [stars, generals.filter(g => grade(g)===stars)]));
}
const legacyGrade = general => ({famous:5,good:4,common:3})[general.rarity];
const firstSixty = versionTwoRows.map(([id])=>GENERALS[id]);
const poolMembers = poolRows.map(([id])=>GENERALS[id]);
const pools = new Map([
  [1, buildPool(originalOfficers.map(([id]) => GENERALS[id]),legacyGrade)],
  [2, buildPool(firstSixty,legacyGrade)],
  [3, buildPool(firstSixty,general=>general.stars)],
  [4, buildPool(poolMembers,general=>general.stars)],
]);
// The original all-faction pool retains its version-four order and receipt format.
export const RECRUIT_POOLS = Object.fromEntries([
  ['all','五方会盟',['魏','蜀','吴','汉','群'],'zhugeliang'],
  ['north','关河访士',['魏','蜀'],'caocao'],
  ['river','江汉延才',['吴','汉','群'],'zhouyu'],
].map(([id,name,factions,featured])=>{
  const members=poolMembers.filter(g=>factions.includes(g.faction));
  return [id,{id,name,factions,featured,members,tiers:buildPool(members,g=>g.stars)}];
}));

export function activeRecruitPool(roster) {
  return Object.hasOwn(RECRUIT_POOLS,roster.recruitPool) ? RECRUIT_POOLS[roster.recruitPool] : RECRUIT_POOLS.all;
}
export function setRecruitPool(roster,id) {
  if(!Object.hasOwn(RECRUIT_POOLS,id))throw Error('找不到这个招募池');
  roster.recruitPool=id;
}
export function poolWish(roster,pool=activeRecruitPool(roster)) {
  if(pool.id==='all')return roster.wish;
  const saved=roster.regionalWishes?.[pool.id];
  return pool.tiers[5].some(g=>g.id===saved) ? saved : pool.featured;
}
function receiptPool(version,id) {
  if(version===5)return id==='north' || id==='river' ? RECRUIT_POOLS[id].tiers : undefined;
  return id===undefined ? pools.get(version) : undefined;
}
const descendingTiers = [...STAR_TIERS].reverse();

export function starsForChance(chance) {
  let cumulative = 0;
  for (const {stars,percent} of descendingTiers) {
    cumulative += percent;
    if (chance < cumulative/100) return stars;
  }
  throw new RangeError('抽取值应在 0（含）至 1（不含）');
}

function seedNumber(value) {
  if (Number.isFinite(value)) return value >>> 0;
  let hash = 2166136261;
  for (const char of String(value)) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  return hash >>> 0;
}

// Mulberry32. Only the 32-bit state is persisted. Battles use their own stream.
function randomStream(state) {
  return {
    state: seedNumber(state),
    next() {
      this.state = (this.state + 0x6d2b79f5) >>> 0;
      let bits = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
      bits ^= bits + Math.imul(bits ^ (bits >>> 7), 61 | bits);
      return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
    },
  };
}

export function createRoster(seed = 194) {
  const teams = startingTeams.map(team => [...team]);
  const owned = Object.fromEntries(teams.flat().map(id => [id, createOfficerCard()]));
  owned.zhaoyun.tactics[0] = 'rush';
  owned.fazheng.tactics[0] = 'point';
  owned.huanggai.tactics[0] = 'brace';
  return {
    rng: seedNumber(seed), teams, owned, formations: ['line', 'line'], allocations:['equal','equal'], tickets: 12, insight: 0,
    learned: ['point', 'brace', 'rush'], wish: 'zhugeliang', wishDue: false,
    sinceFamous: 0, sinceGood: 0, total: 0, history: [], lastCount: 0,
  };
}

export function enlistShendu(roster) {
  if (roster.owned.shendu) return;
  roster.owned.shendu = createOfficerCard();
  roster.owned.shendu.tactics[0] = 'brace';
}

export function factionCohesion(team) {
  const counts=new Map();
  for(const general of team) if(general) counts.set(general.faction,(counts.get(general.faction)||0)+1);
  const count=Math.max(0,...counts.values());
  return {count,bonus:Math.max(0,count-1)*0.045};
}

export function getTeam(roster, index) {
  const ids = roster.teams[index] || [];
  const names = ids.map(id => GENERALS[id]?.name || '').filter(Boolean);
  return { name: teamNames[index] || '未编军队', names, ready: names.length === 3 && new Set(ids).size === 3 };
}

export function setSlot(roster, team, slot, id) {
  if (!roster.teams[team] || ![0, 1, 2].includes(slot)) throw new Error('找不到这个将位');
  if (id && !roster.owned[id]) throw new Error('尚未招募这位武将');
  if (roster.teams[team][slot] === id) return;
  if (id && roster.teams.some(ids => ids.includes(id))) throw new Error('武将已领兵，请先在原将位卸任');
  const old = roster.teams[team][slot];
  if (id && commandUsed(roster,team) - (GENERALS[old]?.cost || 0) + GENERALS[id].cost > COMMAND_LIMIT)
    throw new Error('超出全队统御上限 ' + COMMAND_LIMIT);
  roster.teams[team][slot] = id;
}

export function setFormation(roster, team, formation) {
  if (!roster.teams[team] || !Object.hasOwn(FORMATIONS, formation)) throw new Error('请选择可用阵型');
  roster.formations ??= roster.teams.map(() => 'line');
  roster.formations[team] = formation;
}

export function equipTactic(roster, id, slot, tactic) {
  const general = roster.owned[id];
  if (!general || ![0, 1].includes(slot)) throw new Error('请选择武将与战法位');
  if (!canUseTacticSlot(general,slot)) throw Error('觉醒后开放第二个选装战法位');
  if (tactic && !roster.learned.includes(tactic)) throw new Error('此战法尚待研习');
  if (tactic && canUseTacticSlot(general,1-slot) && general.tactics[1 - slot] === tactic) throw new Error('同一人不能重复装备相同战法');
  general.tactics[slot] = tactic;
}

export function learnTactic(roster, id) {
  const tactic = TACTICS[id];
  if (!tactic) throw new Error('找不到这卷战法');
  if (roster.learned.includes(id)) throw new Error('已掌握此战法');
  if (roster.insight < tactic.cost) throw new Error('研习点不足，首次占地或巡边归营可获得研习点');
  roster.insight -= tactic.cost;
  roster.learned.push(id);
}

export function setWish(roster, id) {
  if (GENERALS[id]?.stars !== 5) throw new Error('请选择 5 星武将作为心愿');
  const pool=activeRecruitPool(roster);
  if(!pool.tiers[5].includes(GENERALS[id]))throw Error('请选择当前池内的 5 星武将');
  if(pool.id==='all')roster.wish=id;
  else (roster.regionalWishes??={})[pool.id]=id;
}

function rollDraw({before, sinceFamous, sinceGood, wish, wishDue, poolVersion = 1, poolId}) {
  const rng = randomStream(before);
  const chance = rng.next();
  const basicStars = starsForChance(chance);
  let tier = poolVersion < 3 ? Math.max(3,basicStars) : basicStars;
  let reason = '常规';
  if (sinceFamous >= 29) { tier = 5; reason = '三十招保底'; }
  else if (sinceGood >= 9 && tier < 4) { tier = 4; reason = '十招保底'; }
  let pool = receiptPool(poolVersion,poolId)[tier];
  let id;
  if (tier === 5 && (wishDue || rng.next() < 0.5)) {
    id = wish;
  } else {
    if (tier === 5) pool = pool.filter(general => general.id !== wish);
    id = pool[Math.floor(rng.next() * pool.length)].id;
  }
  const roll = {id, rarity:GENERALS[id].rarity, reason, after:rng.state};
  if (poolVersion >= 3) roll.stars = tier;
  return roll;
}

function legacyInsight(roll) {
  return roll.stars ? [0,1,2,3,5,15][roll.stars] : {common:2,good:5,famous:15}[roll.rarity];
}

export function verifyDraw(receipt) {
  if (!receipt || !Number.isInteger(receipt.before)) return false;
  const pool = receiptPool(receipt.poolVersion===undefined?1:receipt.poolVersion,receipt.poolId);
  if (!pool?.[5].some(general => general.id === receipt.wish)) return false;
  const roll = rollDraw(receipt);
  const copies = Number(receipt.duplicate);
  const validReward = receipt.poolVersion >= 4 ? receipt.copies === copies && receipt.insight === 0 :
    receipt.copies === undefined && receipt.insight === (receipt.duplicate ? legacyInsight(roll) : 0);
  return roll.after === receipt.after && roll.id === receipt.id && roll.rarity === receipt.rarity &&
    roll.reason === receipt.reason && roll.stars === receipt.stars && validReward;
}

export function recruit(roster, count) {
  if (![1, 5, 10].includes(count)) throw new Error('请选择一次、五次或十次寻访');
  if (roster.tickets < count) throw new Error('招募令不足');
  const draws = [], pool=activeRecruitPool(roster), wish=poolWish(roster,pool);
  const version=pool.id==='all'?{poolVersion:4}:{poolVersion:5,poolId:pool.id};
  for (let i = 0; i < count; i++) {
    const input = { ...version, before: roster.rng, sinceFamous: roster.sinceFamous, sinceGood: roster.sinceGood,
      wish, wishDue: roster.wishDue };
    const roll = rollDraw(input);
    const duplicate = Boolean(roster.owned[roll.id]);
    const receipt = { ...input, ...roll, seq: ++roster.total, duplicate, insight:0, copies:Number(duplicate) };
    if (duplicate) {
      const officer = roster.owned[roll.id];
      officer.copies = (officer.copies || 0) + 1;
    } else {
      roster.owned[roll.id] = createOfficerCard();
    }
    roster.sinceFamous = roll.rarity === 'famous' ? 0 : roster.sinceFamous + 1;
    roster.sinceGood = roll.rarity === 'common' ? roster.sinceGood + 1 : 0;
    if (roll.rarity === 'famous') roster.wishDue = roll.id !== wish;
    roster.rng = roll.after;
    draws.push(receipt);
  }
  roster.tickets -= count;
  roster.lastCount = count;
  roster.history.push(...draws);
  return draws;
}

const fields = {
  plain: {name:'平原', style:'cavalry'}, hill: {name:'丘陵', style:'shield'},
  mountain: {name:'山地', style:'shield'}, forest: {name:'林地', style:'archer'},
  water: {name:'水泽', style:'archer'}, city: {name:'城关', style:'shield'},
};
const fieldAliases = {平原:'plain', 丘陵:'hill', 山地:'mountain', 山岭:'mountain', 林地:'forest', 森林:'forest',
  水泽:'water', 水域:'water', 河流:'water', river:'water', marsh:'water', 渡口:'water', 城池:'city', 关隘:'city', 城关:'city'};
const styleAliases = {骑:'cavalry', 骑军:'cavalry', 骑兵:'cavalry', 盾:'shield', 盾军:'shield', 盾兵:'shield',
  弓:'archer', 弓军:'archer', 弓兵:'archer'};
const counters = {cavalry:'archer', archer:'shield', shield:'cavalry'};

function rollSkills(roster, unit, rng, round) {
  const g = unit.general;
  const active = [];
  const missed = [];
  if ((round === 1 && unit.slot === 0) || rng.next() < unit.effective.signatureChance) {
    active.push({name:g.signature, effect:g.effect, strength:1});
  } else {
    missed.push(g.signature);
  }
  const card=roster.owned[g.id];
  for (const [slot,id] of card.tactics.entries()) {
    if (!id || !canUseTacticSlot(card,slot)) continue;
    if (rng.next() < 0.36) active.push({...TACTICS[id], strength:0.75});
    else missed.push(TACTICS[id].name);
  }
  return {active,missed};
}

const continuing = {fire:2, engine:2, supply:1, foresight:1, signal:1, pin:1};

function ongoingPower(statuses, round) {
  return Object.fromEntries(Object.keys(continuing).map(key => [
    key, statuses[key]?.through >= round ? statuses[key].strength : 0,
  ]));
}

function soleSource(sources) {
  const first=sources[0];
  return first && sources.every(s=>s && s[0]===first[0] && s[1]===first[1])?first:null;
}
function sourceFor(active,slot,effects) {
  const hits=active.filter(s=>effects.includes(s.effect));
  return hits.length===1?[slot,hits[0].name]:null;
}
function maxSource(previous,oldPower,incoming,newPower) {
  return newPower>oldPower?incoming:oldPower>newPower?previous:soleSource([previous,incoming]);
}
function credit(metric,key,source,amount) {
  if(source && amount>0)(metric[key]??=[]).push([...source,amount]);
}
function prolong(statuses, power, round, active, slot, tracing) {
  for (const [key, duration] of Object.entries(continuing)) {
    if (!power[key]) continue;
    const through = round + duration;
    const current = statuses[key]?.through === through ? statuses[key].strength : 0;
    const next=Math.min(1.5,power[key]);
    const source=tracing?maxSource(statuses[key]?.source,current,sourceFor(active,slot,[key]),next):null;
    statuses[key] = {through,strength:Math.max(current,next),source};
  }
}

function formationModifiers(formation, round, first, fortified) {
  switch (formation) {
    case 'wedge': return round <= 3 ? [1.16, 1.08] : [1, 1];
    case 'ring': return [0.91, 0.82];
    case 'wing': return [first ? 1.12 : 0.94, 1];
    case 'sappers': return [fortified ? 1.08 : 0.92, 1];
    default: return [1, 1];
  }
}

function chooseTarget(alive, style) {
  const score = unit => {
    if (style === 'archer') return unit.speed;
    if (style === 'cavalry') return (['谋士','军师'].includes(unit.general.role) ? 10000 : 0) - unit.left;
    return unit.left;
  };
  return alive.reduce((best,unit) => score(unit) > score(best) ? unit : best);
}
// One tuple per observed action. Never draw RNG for the replay.
// [round, event, acting/target slot, three surviving divisions, enemy left, skills, restored during a hit]
function recordAction(battle,round,event,slot,skills=[],restored=0,metric={}) {
  if(battle.trace) battle.trace.push([round,event,slot,battle.units.map(u=>u.left),battle.theirs,skills,restored,metric]);
}

function enemyStrike(battle, phase) {
  const {units, enemyStyle, level, enemySize, field, advantage, formation} = battle;
  const alive = units.filter(unit => unit.left > 0);
  const target = phase.challenger || chooseTarget(alive,enemyStyle);
  const targetBefore = target.left;
  const guard = alive.filter(unit => unit !== target && (unit.general.role === '守将' || unit.general.style === 'shield'))
    .sort((a,b)=>b.left-a.left)[0];
  const defense = (0.96 + level * 0.028 + (field.style === enemyStyle ? 0.05 : 0)) * (1 - 0.12 * advantage);
  const mitigated = Math.min(0.51,phase.guard + phase.pin*0.11);
  const stance = formationModifiers(formation,phase.round,false,battle.fortified);
  const gross = Math.max(1,Math.round((battle.theirs*0.62+enemySize*0.38)*0.16*defense*(1-mitigated)*stance[1]*phase.enemyRoll));
  const weights = units.map(unit => !unit.left ? 0 : unit === target ? 64 : 36/Math.max(1,alive.length-1));
  const absorbed = Math.min(gross,battle.barrier);
  battle.barrier -= absorbed;
  const hits = apportion(gross-absorbed,weights);
  let guardNote = '';
  if (guard) {
    const intercepted = Math.min(guard.left, Math.floor(hits[target.slot]*0.34));
    hits[target.slot] -= intercepted;
    hits[guard.slot] += Math.round(intercepted*0.84);
    if (intercepted) guardNote = '，' + guard.general.name + '护卫分担' + intercepted;
  }
  // Assign the whole blow before each division mitigates its own share, including overflow.
  const losses = units.map(unit=>Math.min(unit.left,hits[unit.slot]));
  let spill = hits.reduce((sum,n,i)=>sum+n-losses[i],0);
  for (const unit of alive) {
    const applied = Math.min(unit.left-losses[unit.slot],spill);
    losses[unit.slot] += applied;
    spill -= applied;
  }
  for (const unit of units) unit.left -= Math.round(losses[unit.slot]*(1-unit.effective.lossReduction));
  const notes = ['守军瞄准' + target.general.name + guardNote];
  if (absorbed) notes.push('掩体吸收'+absorbed);
  let restored=0;
  const metric={};
  if (phase.rescue && !target.left) {
    target.left = Math.min(targetBefore,Math.max(1,Math.round(target.initial*0.04*phase.rescue)));
    restored=target.left;
    if(battle.trace)credit(metric,'healing',phase.rescueSource,restored);
    notes.push('援旗保住'+target.general.name+target.left+'人');
  }
  if (battle.caltrops && enemyStyle === 'cavalry') {
    const hit = Math.min(battle.theirs,Math.round(battle.armySize*0.05*battle.caltrops));
    battle.theirs -= hit;
    if(battle.trace)credit(metric,'damage',battle.caltropsSource,hit);
    battle.caltrops = 0;
    notes.push('蒺藜拒骑'+hit);
  }
  recordAction(battle,phase.round,'enemy',target.slot,[],restored,metric);
  return notes.join('，');
}

// Resolve conditional manuals at the acting officer's position in the timeline.
// An opening is used before a new breach is set, so its caster cannot benefit retroactively.
function specialistAction(battle, phase, unit, power, details, active, unmet) {
  let attack = unit.massed;
  let extra = 0;
  const extraParts=[];
  function enabled(key, condition, requirement) {
    if (!power[key]) return false;
    if (condition) return true;
    const names = active.filter(skill=>skill.effect===key).map(skill=>skill.name).join('、');
    unmet.push({effect:key,note:names+'（'+requirement+'）'});
    return false;
  }
  if (phase.openings > 0) {
    attack += 0.22*phase.breach;
    phase.openings--;
    details.push('承隙增伤');
  }
  if (enabled('breach',battle.enemyStyle === 'shield' || battle.fortified,'须敌盾军或城关')) {
    phase.breach = Math.max(phase.openings ? phase.breach : 0, power.breach);
    phase.openings = 2;
    details.push('破甲开隙');
  }
  if (enabled('riposte',phase.enemyActed && phase.before[unit.slot]>unit.left,'本回合须先受损')) {
    const wounded = phase.before[unit.slot]-unit.left;
    const counter = Math.round(wounded*0.65*power.riposte);
    if (counter > 0) {
      extra += counter;
      if(battle.trace)extraParts.push(['riposte',counter]);
      details.push('反击追伤'+counter);
    }
  }
  if (enabled('pursuit',battle.theirs <= battle.enemySize*0.4,'敌军余兵须在四成以内')) {
    attack += 0.42*power.pursuit;
    details.push('追歼增伤');
  }
  if (enabled('fan',phase.burned>0,'本回合须有尚未借用的余火')) {
    const gust = Math.round(phase.burned*0.8*power.fan);
    extra += gust;
    if(battle.trace)extraParts.push(['fan',gust]);
    phase.burned = 0;
    details.push('借火追伤'+gust);
  }
  if (enabled('caltrops',battle.enemyStyle === 'cavalry','须对阵骑军')) {
    battle.caltrops = Math.max(battle.caltrops,Math.min(1.5,power.caltrops));
    details.push('布置蒺藜');
  }
  if (enabled('challenge',!phase.enemyActed,'须先于敌军行动')) {
    phase.challenger = unit;
    phase.guard += power.challenge*0.08;
    details.push('邀战引敌');
  }
  if (enabled('rescue',!phase.enemyActed,'须先于敌军行动')) phase.rescue = Math.max(phase.rescue,power.rescue);
  const inAmbushTerrain = battle.field === fields.forest || battle.field === fields.hill;
  if (enabled('ambush',!phase.enemyActed && inAmbushTerrain,'须在林地或丘陵先手')) {
    attack += power.ambush*0.34;
    details.push('伏击得手');
  }
  if (enabled('pincer',phase.lastStyle && unit.general.style !== phase.lastStyle,'本回合前一友军须为异兵种')) {
    attack += power.pincer*0.27;
    details.push('异兵合击');
  }
  if (enabled('holdfast',unit.left <= unit.initial/2,'本部余兵须在半数以内')) {
    phase.guard += power.holdfast*0.18;
    battle.reserveGuard = Math.max(battle.reserveGuard,power.holdfast*0.18);
    details.push('固守留盾');
  }
  if (enabled('outnumbered',battle.enemySize > battle.armySize,'敌军初始兵力须更多')) {
    const shortage = Math.min((battle.enemySize-battle.armySize)*0.05,battle.armySize*0.04);
    const loss=Math.round(shortage*power.outnumbered);
    extra += loss;
    if(battle.trace)extraParts.push(['outnumbered',loss]);
    details.push('截断粮道');
  }
  if (power.barrier) {
    battle.barrier = Math.min(Math.round(battle.armySize*0.08),
      battle.barrier+Math.round(battle.armySize*0.05*power.barrier));
  }
  if (enabled('sap',phase.engine && battle.fortified,'须在城关且攻具已架好')) {
    battle.siegePower += 2*phase.engine*power.sap;
    details.push('拆堞奏效');
  }
  if (enabled('accord',battle.sameFaction,'须三将同阵营')) {
    phase.heal += power.accord*0.85;
    phase.accordSpeed += power.accord*6;
    details.push('同袍相援');
  }
  if (enabled('massed',unit.initial >= battle.armySize*0.4,'本部须领至少四成开战兵力')) {
    const previous = unit.massed;
    unit.massed = Math.min(0.27,previous+power.massed*0.09);
    attack += unit.massed-previous;
    details.push('重兵鼓势');
  }
  if (enabled('exploit',phase.mark>0,'须已有破绽')) {
    const cover = Math.min(2,phase.mark)*power.exploit;
    phase.shield += cover;
    phase.guard += cover*0.12;
    phase.heal += cover*0.75;
    phase.mark = 0;
    details.push('耗隙护阵');
  }
  phase.triage = Math.min(1.5,phase.triage+power.triage);
  if (power.laststand && enabled('laststand',battle.units.filter(division=>division.left>0).length === 1,'须仅存本部')) {
    attack += power.laststand*0.50;
    phase.triage = Math.min(1.5,phase.triage+power.laststand*unit.left/battle.armySize);
    details.push('孤垒奋战');
  }
  const regainedAdvantage = enabled('adapt',battle.advantage<0,'须主将兵种受克') ? Math.min(1,power.adapt) : 0;
  phase.lastStyle = unit.general.style;
  return {attack,extra,extraParts,regainedAdvantage};
}

const strikeMultipliers=['charge','vanguard','siege','flank','cleave','volley','ambush','pursuit','pincer','adapt','laststand'];
function officerStrike(battle, phase, unit) {
  const {roster, rng, formation, fortified} = battle;
  const first = !phase.enemyActed;
  const {active,missed} = rollSkills(roster,unit,rng,phase.round);
  const power = Object.fromEntries(Object.keys(EFFECTS).map(key=>[key,0]));
  for (const skill of active) power[skill.effect] += skill.strength;
  const prior=battle.trace && {openings:phase.openings,breach:phase.breach,breachSource:phase.breachSource,
    massed:unit.massed,signal:phase.signal,heal:phase.heal,triage:phase.triage,supply:phase.supply,rescue:phase.rescue,caltrops:battle.caltrops};
  prolong(battle.statuses,power,phase.round,active,unit.slot,battle.trace);
  phase.mark += power.mark + power.foresight;
  phase.foreseen = Math.max(phase.foreseen,power.foresight);
  phase.signal = Math.max(phase.signal,power.signal);
  phase.rally += power.rally;
  phase.pin = Math.max(phase.pin,power.pin);
  phase.supply = Math.max(phase.supply,power.supply);
  phase.heal += power.heal;
  phase.shield += power.guard + power.cover;
  phase.guard += (power.guard+power.cover)*0.145 + (first ? power.vanguard*0.10 : 0);
  // A slow covering officer holds the shield line for the next enemy volley.
  if (power.cover && !first) battle.reserveGuard = Math.max(battle.reserveGuard,power.cover*0.23);
  const charge = power.charge+power.vanguard;
  const details = active.map(skill=>skill.name);
  const unmet = [];
  const specialist = specialistAction(battle,phase,unit,power,details,active,unmet);
  if (charge && phase.mark) details.push('乘隙突击');
  if (power.volley && phase.mark) details.push('识隙连射');
  const skillAttack = 1 + specialist.attack + Math.min(2,phase.mark)*0.08 + charge*(phase.mark ? 0.25 : 0.13) +
    power.siege*(fortified ? 0.19 : 0.05) + (phase.signal+phase.rally)*0.09 +
    power.flank*(first ? 0.21 : 0.08) + power.cleave*(battle.theirs >= battle.enemySize/2 ? 0.30 : 0.11) +
    phase.engine*(fortified ? 0.24 : 0.07) + power.volley*(0.11+(first ? 0.10 : 0)+(phase.mark ? 0.14 : 0));
  battle.siegePower += power.siege + power.cleave*0.75;
  const stance = formationModifiers(formation,phase.round,first,fortified);
  const leadership = 0.77 + unit.general.command/245 + battle.cohesion + battle.terrainBonus;
  const advantage = battle.advantage*(1-specialist.regainedAdvantage);
  const variance=0.92+rng.next()*0.16;
  const force=(unit.left*0.66+unit.initial*0.34)*0.215*leadership;
  const strike=(match,multiplier)=>Math.max(1,Math.round(force*(1+0.18*match)*multiplier*stance[0]*variance*(1+unit.effective.damageBonus)));
  const opposing=battle.theirs,physical=strike(advantage,skillAttack);
  const damage = Math.min(opposing,specialist.extra+physical);
  battle.theirs -= damage;
  const notes = [];
  if (missed.length) notes.push('未发动·'+missed.join('、'));
  if (unmet.length) notes.push('条件未达·'+unmet.map(x=>x.note).join('、'));
  if(battle.trace) {
    const invoked=active.filter(skill=>!unmet.some(x=>x.effect===skill.effect));
    const source=effects=>sourceFor(invoked,unit.slot,effects);
    const base=Math.min(damage,strike(battle.advantage,1)),cappedPhysical=Math.min(opposing,physical);
    const metric={base};
    // Apply enemy capacity in base → multiplier → explicit follow-up order. Leave
    // overlapping multipliers or competing capped follow-ups in the shared total.
    if(power.mark || power.foresight)phase.markSources.push(source(['mark','foresight']));
    if(!phase.mark)phase.markSources=[];
    if(power.rally)phase.rallySources.push(source(['rally']));
    if(power.signal)phase.signalSource=maxSource(phase.signalSource,prior.signal,source(['signal']),power.signal);
    if(unit.massed>prior.massed)(unit.massedSources??=[]).push(source(['massed']));
    const contributors=invoked.filter(s=>strikeMultipliers.includes(s.effect)).map(s=>[unit.slot,s.name]);
    contributors.push(...phase.markSources,...phase.rallySources,...(unit.massedSources||[]));
    if(phase.signal)contributors.push(phase.signalSource);
    if(phase.engine)contributors.push(phase.engineSource);
    if(prior.openings)contributors.push(prior.breachSource);
    if(power.breach && (battle.enemyStyle==='shield' || fortified)){
      const previous=prior.openings>1?prior.breach:0;
      phase.breachSource=maxSource(prior.breachSource,previous,source(['breach']),power.breach);
    }
    credit(metric,'damage',soleSource(contributors),cappedPhysical-base);
    const extraRoom=damage-cappedPhysical;
    for(const [effect,amount] of specialist.extraParts){
      if(extraRoom===specialist.extra || specialist.extraParts.length===1)
        credit(metric,'damage',source([effect]),Math.min(amount,extraRoom));
    }
    if(phase.heal>prior.heal)phase.healSources.push(source(['heal','accord','exploit']));
    if(phase.triage>prior.triage)phase.triageSources.push(source(['triage','laststand']));
    if(power.supply)phase.supplySource=maxSource(phase.supplySource,prior.supply,source(['supply']),power.supply);
    if(first && power.rescue)phase.rescueSource=maxSource(phase.rescueSource,prior.rescue,source(['rescue']),power.rescue);
    if(battle.enemyStyle==='cavalry' && power.caltrops)battle.caltropsSource=maxSource(battle.caltropsSource,prior.caltrops,source(['caltrops']),Math.min(1.5,power.caltrops));
    recordAction(battle,phase.round,'officer',unit.slot,invoked.map(skill=>skill.name),0,metric);
  }
  return unit.general.name + '出手' + (details.length ? '（'+details.join('、')+'）' : '') + '伤' + damage +
    (notes.length ? '〔'+notes.join('｜')+'〕' : '');
}

function battleRound(battle, round) {
  const {units, rng, statuses, field, level, formation} = battle;
  const before = units.map(unit=>unit.left);
  const foeStart = battle.theirs;
  const ongoing = ongoingPower(statuses,round);
  const fieldBurn = field === fields.forest || field === fields.water ? 0.046 : 0.031;
  const burned = Math.min(battle.theirs,Math.round(battle.armySize*fieldBurn*ongoing.fire));
  battle.theirs -= burned;
  battle.siegePower += ongoing.engine*1.1;
  const lines = [];
  if (burned) lines.push('余火追伤'+burned);
  if (burned && battle.trace) {
    const metric={};credit(metric,'damage',statuses.fire?.source,burned);
    recordAction(battle,round,'burn',-1,[],0,metric);
  }
  if (ongoing.engine) lines.push('架桥摧垒');
  if (ongoing.foresight) lines.push('料阵识隙');
  if (ongoing.pin) lines.push('截锋留势');
  if (ongoing.signal) lines.push('烽令未歇');
  if (ongoing.supply) lines.push('辎重接应');
  const phase = {round,enemyActed:false,enemyRoll:0.90+rng.next()*0.20,mark:ongoing.foresight,foreseen:ongoing.foresight,
    rally:0,signal:ongoing.signal,pin:ongoing.pin,engine:ongoing.engine,heal:0,supply:ongoing.supply,
    shield:0,guard:battle.reserveGuard,before,burned,openings:0,breach:0,rescue:0,triage:0,accordSpeed:0,
    healSources:[],triageSources:[],supplySource:ongoing.supply?statuses.supply?.source:null,
    markSources:ongoing.foresight?[statuses.foresight?.source]:[],rallySources:[],
    signalSource:ongoing.signal?statuses.signal?.source:null,engineSource:ongoing.engine?statuses.engine?.source:null};
  battle.reserveGuard = 0;
  const stanceSpeed = formation === 'wing' ? 6 : formation === 'sappers' ? -7 : 0;
  const pending = units.filter(unit=>unit.left>0).map(unit=>({unit,speed:unit.speed+stanceSpeed+rng.next()*4}))
    .sort((a,b)=>b.speed-a.speed || a.unit.slot-b.unit.slot);
  const enemySpeed = 63+level*2.6+rng.next()*19;
  while (battle.theirs && units.some(unit=>unit.left>0) && (pending.length || !phase.enemyActed)) {
    const next = pending[0];
    if (next && !next.unit.left) { pending.shift(); continue; }
    const bonus = (phase.rally+phase.signal)*8 + phase.foreseen*7 + phase.pin*9 + phase.accordSpeed;
    if (next && (phase.enemyActed || next.speed+bonus >= enemySpeed)) {
      pending.shift();
      lines.push(officerStrike(battle,phase,next.unit));
    } else {
      lines.push(enemyStrike(battle,phase));
      phase.enemyActed = true;
    }
  }
  const wounds = units.map((unit,i)=>unit.left ? before[i]-unit.left : 0);
  const eligible = wounds.reduce((n,x)=>n+x,0);
  const saved = Math.min(eligible,Math.round(battle.armySize*(phase.heal+phase.supply)*(phase.shield ? 0.048 : 0.03)));
  if (saved) {
    const heals = apportion(saved,wounds);
    units.forEach((unit,i)=>{unit.left+=heals[i];});
    if(battle.trace){
      const sources=phase.supply?[...phase.healSources,phase.supplySource]:phase.healSources;
      const unassisted=Math.min(saved,Math.round(battle.armySize*(phase.heal+phase.supply)*0.03));
      const metric={};credit(metric,'healing',soleSource(sources),unassisted);
      recordAction(battle,round,'heal',-1,[],0,metric);
    }
    lines.push((phase.shield ? '盾后救护' : '救护')+saved);
  }
  if (phase.triage) {
    const target = units.filter(unit=>unit.left>0 && unit.left<unit.initial)
      .sort((a,b)=>a.left/a.initial-b.left/b.initial || a.slot-b.slot)[0];
    if (target) {
      const treated = Math.min(target.initial-target.left,Math.round(battle.armySize*0.06*phase.triage));
      target.left += treated;
      if (treated) {
        lines.push('诊治'+target.general.name+'，归队'+treated);
        if(battle.trace){
          const metric={};credit(metric,'healing',soleSource(phase.triageSources),treated);
          recordAction(battle,round,'triage',target.slot,[],0,metric);
        }
      }
    }
  }
  const lost = units.reduce((n,unit,i)=>n+before[i]-unit.left,0);
  lines.push('敌损'+(foeStart-battle.theirs)+(lost<0?'，我军净回补'+(-lost):'，我损'+lost)+'。各部余兵 '+units.map(unit=>unit.general.name+unit.left).join('／'));
  return '第'+round+'回合 · '+lines.join('。')+'。';
}

export function fight(roster, teamIndex, troops, enemy, seed, trace) {
  if (!getTeam(roster,teamIndex).ready) throw new Error('三个将位配齐后方可出征');
  const armySize = Math.max(0,Math.floor(troops));
  const enemySize = Math.max(0,Math.floor(enemy.troops));
  const team = roster.teams[teamIndex].map(id=>GENERALS[id]);
  const split = divisionStrength(roster,teamIndex,armySize);
  const units = team.map((general,slot)=>{
    const card = roster.owned[general.id];
    const effective=effectiveAttributes(general,card);
    return {general,effective,attributes:officerAttributes(card),speed:effective.speed,slot,initial:split[slot],left:split[slot],massed:0};
  });
  const style = team[0].style;
  const enemyStyle = styleAliases[enemy.style] || enemy.style;
  const advantage = counters[style] === enemyStyle ? 1 : counters[enemyStyle] === style ? -1 : 0;
  const field = fields[fieldAliases[enemy.terrain] || enemy.terrain] || fields.plain;
  const fortified = field === fields.city || ['city','fort','capital','pass','城池','关隘','fortress'].includes(enemy.kind);
  const level = Math.max(1,Math.min(12,Number(enemy.level)||1));
  const {count:factionCount,bonus:cohesion} = factionCohesion(team);
  const formation = roster.formations?.[teamIndex] || 'line';
  const battle = {roster,units,trace,armySize,enemySize,theirs:enemySize,enemyStyle,advantage,field,fortified,level,formation,
    rng:randomStream(seed),cohesion,terrainBonus:field.style===style?0.10:0,
    statuses:{},siegePower:0,reserveGuard:0,barrier:0,caltrops:0,sameFaction:factionCount===3};
  const matchup = advantage>0 ? '我军兵种克制敌军' : advantage<0 ? '敌军兵种克制我军' : '双方兵种相持';
  const log = [field.name+'交锋 · '+STYLES[style]+'对'+(STYLES[enemyStyle]||'守军')+'，'+matchup+'。'+FORMATIONS[formation].name+'迎敌。'+
    (battle.terrainBonus?'主将兵种善战此地。':'')+(factionCount>=2?factionCount+'名同阵营武将协力。':'')+
    '分兵 '+units.map(unit=>unit.general.name+unit.initial).join('／')+'。'];
  for (const unit of units) {
    const allocated = Object.entries(unit.attributes).filter(([,n])=>n>0).map(([key,n])=>ATTRIBUTES[key].name+'+'+n);
    if (allocated.length) log[0] += unit.general.name+'成长加点 · '+allocated.join('、')+'。';
  }
  for(let round=1;round<=9 && battle.theirs && units.some(unit=>unit.left>0);round++) log.push(battleRound(battle,round));
  const survivors = units.reduce((n,unit)=>n+unit.left,0);
  const won = survivors>0 && battle.theirs===0;
  if (!won && survivors && battle.theirs) log.push('九回合未能击溃守军，鸣金收兵。');
  const siege = won ? Math.round((35+survivors*(0.25+Math.min(0.36,battle.siegePower*0.055)))*
    (formation==='sappers' && fortified ? 1.30 : 1)) : 0;
  log.push((won?'得胜':'退兵')+' · 我军余'+survivors+'，敌军余'+battle.theirs+(fortified && won?'，可削城防'+siege:'')+'。');
  const divisions = units.map(unit=>({id:unit.general.id,initial:unit.initial,left:unit.left}));
  return {won,survivors,enemyLeft:battle.theirs,log,siege,divisions};
}
