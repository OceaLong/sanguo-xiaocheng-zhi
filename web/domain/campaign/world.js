import {recordMeritAction} from './merit.js';
import { fight, getTeam, GENERALS } from '../officers/roster.js';
import { canUseTacticSlot, officerAttributes, effectiveAttributes } from '../officers/advancement.js';
import { settleNpcEngagement } from '../officers/experience.js';
import { DAY, HOUR, MONTH_DAYS, NORTH_PASS, SOUTH_PASS, NORTH_GRAIN, SOUTH_WOOD,
  monthly, phaseAt, contestedPass, operationsLock, routesOpen } from './season.js';
export { seasonInfo } from './season.js';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const AI_INTERVAL = 16 * MINUTE;
const RESOURCES = ['grain', 'wood', 'iron'];
const WIDTH = 6;
const HEIGHT = 5;
const HOME = 12;
const ENEMY = 17;

export const TERRAIN = {plain:'平原', forest:'林地', hill:'丘陵', mountain:'山地', water:'水域', city:'城池'};
export const BUILDINGS = {
  farm: {name:'屯田署', description:'提升粮草时产与仓储上限。'},
  works: {name:'工造坊', description:'提升木材、铁料时产与仓储上限。'},
  barracks: {name:'募兵营', description:'增加两军兵力上限与单次征兵人数，缩短征兵耗时。'}
};
const NAMES = [
  '云簇峰','榆荫坪','砚田','悬石道','青砾渡','暮烟岭',
  '白穗原','栗风坡','紫檀关','回雁台','寒筱涧','鹿饮川',
  '栖鹭府','麦汀','松驿','折桥','柏牙坡','赤旌府',
  '芥舟滩','炭窑','藕泽','梅坞关','鹤立冈','连旗铺',
  '笛浦','栎林','石扇岭','千荇湾','雀炉','逐云原'
];
const LANDSCAPE = [
  'mountain','forest','plain','mountain','water','hill',
  'plain','hill','city','hill','forest','water',
  'city','plain','forest','water','hill','city',
  'water','hill','plain','city','hill','plain',
  'water','forest','mountain','water','hill','plain'
];
const PRODUCTS = {plain:'grain', water:'grain', forest:'wood', hill:'iron', mountain:'iron'};
const DOCTRINES = {
  ambush: {name:'伏弩守道',text:'进场时先受伏击。有有效军情时，伏击损兵降至通常的四分之一。'},
  stakes: {name:'拒马营',text:'骑兵主将领队进场会额外损兵，改派盾兵或弓兵主将可以避开。'},
  relief: {name:'轮盾更番',text:'守军守住阵地时能救回四分之一的战损。锋矢阵能打断轮换，适合两军接力。'},
  ramparts: {name:'闭门固垒',text:'仓中有粮且粮道畅通时，城墙所受损伤减少四分之一。守军较少应诱，先截粮可迫其出城。'},
  depots: {name:'分仓守粮',text:'截粮时只能劫走通常数量的六成；仓中有余粮时，离营守军更少。诱敌可绕开粮仓。'},
  sortie: {name:'出城争道',text:'遭诱敌时约六成守军应战，断粮后增至八成。可借野战削弱城内驻军。'}
};
const FIELD_DOCTRINES = ['ambush','stakes','relief'];
const CITY_DOCTRINES = ['ramparts','depots','sortie'];
const ACTIONS = {
  scout:['侦察','探明守军、兵种、守法和城防，军情保留三十分钟。'],
  march:['出征','与守军交战，胜后分兵驻守并取得此地物产。'],
  siege:['攻城','击败守军后破坏城墙，累积破坏至零即可占城。'],
  blockade:['截粮','袭取城仓，迫使守军缺粮离营。六分钟内阻断补给。'],
  lure:['诱敌','诱使部分驻军出城，在平原交战，守城部队承受实际损失。'],
  defend:['迎击','提前前往受袭地块，与当地驻军合力迎战。'],
  patrol:['巡边','护送本地使团，支付粮草并承受途中兵损，回营时获取招募令与研习点。'],
  recruit:['征兵','在军营补充兵力，粮草和铁料于下令时支取。'],
  upgrade:['扩建','调集木材与铁料施工，完工后立即生效。']
};
const hash = value => {
  let n = Number(value) >>> 0;
  n = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
  n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
  return (n ^ (n >>> 15)) >>> 0;
};
const roll = world => {
  world.rng = (world.rng + 0x9e3779b9) >>> 0;
  return hash(world.rng);
};
function doctrineId(world,tile) {
  // Resolve from seed for older saves whose tiles predate the doctrine field.
  if (tile.doctrine) return tile.doctrine;
  const offset = hash(world.seed)%3;
  if (tile.kind === 'city') {
    const cityIndex = {[HOME]:0,8:1,21:2,[ENEMY]:0}[tile.id] ?? 0;
    return CITY_DOCTRINES[(cityIndex+offset)%3];
  }
  return FIELD_DOCTRINES[(tile.id+tile.y+offset)%3];
}

export function invasionTitle(tile) {
  return tile?.owner==='player'?'敌军来袭':'敌军动向';
}

function report(world, title, text, log = [], engagements = []) {
  const entry = {id:++world.serial, at:world.now, title, text, log};
  if (engagements.length) entry.engagements = engagements;
  world.reports.unshift(entry);
  if (world.reports.length > 80) trimReportHistory(world);
  return entry;
}
function linkOrderReport(entry,orders){
  if(!orders.length)return;
  entry.orders=orders.map(({job,team})=>({actionId:job.actionId,team,type:job.type}));
  entry.site=orders[0].job.tile;
  entry.orderUnread=true;
}
function trimReportHistory(world) {
  world.reports=world.reports.filter((entry,index)=>index<80 || entry.favorite);
}
export function setReportFavorite(world,id,favorite) {
  const entry=world.reports.find(r=>r.id===id);
  if(!entry)return false;
  if(favorite) entry.favorite=true;
  else {delete entry.favorite;trimReportHistory(world);}
  return true;
}

export function createWorld(now = Date.now(), seed = 1) {
  return createCampaign(now,seed,false);
}
export function createSeasonWorld(now = Date.now(), seed = 1) {
  return createCampaign(now,seed,true);
}
function createCampaign(now,seed,month) {
  const started = Math.trunc(now);
  const tiles = NAMES.map((name,id) => {
    const x = id % WIDTH;
    const y = Math.floor(id / WIDTH);
    const variation = hash(seed + id * 373);
    const terrain = LANDSCAPE[id];
    const city = terrain === 'city';
    const level = city ? (id === ENEMY ? 5 : id === HOME ? 2 : 3) :
      Math.min(5, 1 + Math.floor((x + Math.abs(2-y) + (variation % 2)) / 2));
    const maxGarrison = city ? (id === ENEMY ? 990 : id === HOME ? 450 : 540) :
      110 + 93 * level + (variation % 73);
    const maxWall = city ? (id === ENEMY ? 360 : id === HOME ? 300 : 200) : 0;
    return {id,x,y,name,terrain,level,kind:city?'city':'land',
      owner:id === HOME ? 'player' : (id === ENEMY || id === 23) ? 'enemy' : 'neutral',
      style:['shield','archer','cavalry'][variation % 3],
      product:PRODUCTS[terrain] || 'grain', yield:city ? 130 : 60 + 20 * level,
      maxGarrison,garrison:maxGarrison,garrisonAt:started,recoveryPool:Math.floor(maxGarrison / 2),
      wall:maxWall,maxWall,stores:city ? 650 : 0,maxStores:city ? 650 : 0,
      intel:null,scoutedUntil:0,blockadedUntil:0,claimed:id === HOME};
  });
  const world = {now:started,started,seed:seed >>> 0,rng:hash(seed),width:WIDTH,height:HEIGHT,
    home:HOME,enemyHome:ENEMY,endsAt:started + (month ? MONTH_DAYS : 7)*DAY,status:'playing',tiles,
    resources:{grain:2000,wood:770,iron:590},fractions:{grain:0,wood:0,iron:0},
    buildings:{farm:1,works:1,barracks:1},armies:[
      {troops:520,capacity:820,busy:null},{troops:380,capacity:820,busy:null}
    ],construction:null,invasion:null,nextAiAt:started+(month ? 8*HOUR : 3*MINUTE),
    enemy:{level:1,turn:0,grain:1000,iron:400,reserve:720},reports:[],serial:0,actionSerial:0,appliedBattles:{}};
  for (const tile of tiles) tile.doctrine = doctrineId(world,tile);
  if (month) world.season = 'monthly';
  report(world,'开府川陵',month ? '三十日军期自今日起。先侦察邻地，第 4 天夺关，第 11 天争补给，第 21 天起可攻克赤旌府。' :
    '自栖鹭府起兵，七日内攻克东面的赤旌府。先侦察邻地，再沿相邻地块向东推进。');
  return world;
}

export function productionSources(world) {
  const {farm,works} = world.buildings;
  const buildings={grain:360*farm,wood:170*works,iron:110*works};
  const territory={grain:0,wood:0,iron:0};
  for (const tile of world.tiles) {
    if (tile.owner === 'player') territory[tile.product] += tile.yield;
  }
  const total={};
  for(const key of RESOURCES)total[key]=buildings[key]+territory[key];
  return {buildings,territory,total};
}
export function production(world) {return productionSources(world).total;}
export function storage(world) {
  return {grain:4000+3000*world.buildings.farm, wood:2600+1600*world.buildings.works,
    iron:1800+1000*world.buildings.works};
}

export function levyTerms(level){
  return {batch:210+85*level,pace:12+2*level,capacityBonus:230*(level-1)};
}
export function levyDuration(world,level,amount){
  const unit=monthly(world)?(routesOpen(world)?3:1)*MINUTE:SECOND;
  return (8+Math.ceil(amount/levyTerms(level).pace))*unit;
}

export function buildingPlan(world,key,target) {
  if(!Object.hasOwn(BUILDINGS,key) || !Number.isInteger(target) || target<1 || target>5)return null;
  const lower=target-1,requirements=[];
  if(lower)requirements.push({building:key,level:lower});
  if(target>=4 && key!=='barracks')requirements.push({building:key==='farm'?'works':'farm',level:target-2});
  return {target,requirements,cost:{wood:100*lower+25*lower*lower,iron:55*lower+10*lower*lower},
    duration:lower?(25+20*lower*lower)*(monthly(world)?MINUTE:SECOND):0};
}

function accrue(world, at) {
  const elapsed = at-world.now;
  if (!elapsed) return;
  const rates = production(world);
  const caps = storage(world);
  for (const key of RESOURCES) {
    // Keep the remainder in resource-milliseconds so frame-by-frame and offline totals agree.
    const gross = rates[key]*elapsed + world.fractions[key];
    world.resources[key] = Math.min(caps[key],world.resources[key]+Math.floor(gross/HOUR));
    world.fractions[key] = world.resources[key] === caps[key] ? 0 : gross % HOUR;
  }
  world.now = at;
}

function adjacent(a,b) {
  return Math.abs(a.x-b.x) + Math.abs(a.y-b.y) === 1;
}
function borders(world,tile,owner) {
  return world.tiles.some(neighbor => neighbor.owner === owner && adjacent(neighbor,tile));
}
function recovered(world,tile) {
  if(tile.owner !== 'neutral') return 0;
  const elapsed = Math.max(0, world.now - Math.max(tile.garrisonAt,tile.blockadedUntil));
  return Math.min(tile.maxGarrison-tile.garrison,tile.recoveryPool,Math.floor(elapsed/(monthly(world) ? 5*MINUTE : 15*SECOND)),
    tile.kind === 'city' ? tile.stores : Infinity);
}
function guards(world,tile) {
  return tile.garrison + recovered(world,tile);
}
function synchroniseGuard(world,tile) {
  const amount = recovered(world,tile);
  tile.garrison += amount;
  tile.recoveryPool -= amount;
  if (tile.kind === 'city') tile.stores -= amount;
  tile.garrisonAt = world.now;
}
function observe(world,tile) {
  const grain = tile.kind === 'city' ? tile.stores-recovered(world,tile) : 0;
  tile.intel = {at:world.now,troops:guards(world,tile),style:tile.style,wall:tile.wall,grain,doctrine:doctrineId(world,tile),
    blockadedUntil:tile.blockadedUntil};
  tile.scoutedUntil = world.now+(monthly(world) ? 12*HOUR : 30*MINUTE);
}
export function tileInfo(state,id) {
  const {world} = state;
  const tile = world.tiles[id];
  if (!tile) return null;
  const own = tile.owner === 'player';
  const intel = tile.scoutedUntil > world.now ? tile.intel : null;
  const scouted = own || !!intel;
  const doctrine = DOCTRINES[own ? doctrineId(world,tile) : intel?.doctrine];
  return {id:tile.id,name:tile.name,kind:tile.kind,terrain:tile.terrain,owner:tile.owner,level:tile.level,
    troops:own ? guards(world,tile) : intel?.troops ?? null,style:own ? tile.style : intel?.style ?? null,
    wall:own ? tile.wall : intel?.wall ?? null,maxWall:tile.maxWall,scouted,
    doctrine:doctrine?.name ?? null,doctrineText:doctrine?.text ?? null,
    grain:own ? (tile.id === HOME ? world.resources.grain : tile.stores) : intel?.grain ?? null,
    blockadedUntil:own ? tile.blockadedUntil : intel?.blockadedUntil ?? 0,scoutedUntil:tile.scoutedUntil,
    reportAt:own ? world.now : tile.intel?.at ?? null,product:tile.product,yield:tile.yield};
}

function quote(state,type,params) {
  const {world,roster} = state;
  const team = Number(params.team ?? 0);
  const army = world.armies[team];
  const building = params.building;
  const tile = world.tiles[params.tile];
  const choice = {type,label:ACTIONS[type][0],description:ACTIONS[type][1],params:{...params,team},
    ok:true,reason:'',cost:{},duration:0};
  const month = monthly(world);
  if (month && type==='scout') choice.description='探明守军、兵种、守法和城防，军情保留十二小时。';
  if (month && type==='blockade') choice.description='袭取城仓，迫使守军缺粮离营，阻断补给二十四小时。';
  const fail = message => { choice.ok = false; choice.reason = message; return choice; };
  if (world.status !== 'playing') return fail('本季战事已结束');
  if (type === 'upgrade') {
    if (!Object.hasOwn(BUILDINGS,building)) return fail('请选择建筑');
    const level = world.buildings[building];
    choice.label = '扩建' + BUILDINGS[building].name;
    if (level >= 5) return fail('建筑已升至五级');
    if(params.level!=null && Number(params.level)!==level+1)return fail('建筑等级已变更，请重新选择');
    const plan=buildingPlan(world,building,level+1);
    choice.cost=plan.cost;choice.duration=plan.duration;
    if (world.construction) return fail('城内工匠正在施工');
    const missing=plan.requirements.find(r=>world.buildings[r.building]<r.level);
    if(missing)return fail('需'+BUILDINGS[missing.building].name+' '+missing.level+' 级');
  } else {
    if (!army) return fail('请选择部队');
    if (type === 'recruit') {
      if (params.tile != null && tile?.id !== HOME) return fail('征兵须在栖鹭府进行');
      const missing = army.capacity - army.troops;
      const {batch}=levyTerms(world.buildings.barracks);
      const amount = Math.min(missing,batch);
      choice.amount = amount;
      choice.cost = {grain:amount,iron:Math.ceil(amount*.13)};
      choice.duration=levyDuration(world,world.buildings.barracks,amount);
      if (!amount) return fail('此军兵力已满');
    } else {
      if (!tile) return fail('请选择地块');
      const home = world.tiles[HOME];
      const distance = Math.abs(tile.x-home.x) + Math.abs(tile.y-home.y);
      const travel = 2*distance;
      const operationUnit = month ? (routesOpen(world) ? 2*MINUTE : MINUTE) : SECOND;
      switch(type) {
        case 'scout': choice.cost={grain:12}; choice.duration=(6+travel)*SECOND; break;
        case 'march': choice.cost={grain:30+7*tile.level}; choice.duration=month ? (2+distance+tile.level)*MINUTE : (16+travel+tile.level*2)*SECOND; break;
        case 'siege': choice.cost={grain:75,wood:28}; choice.duration=(35+travel)*operationUnit; break;
        case 'blockade': choice.cost={grain:44}; choice.duration=(25+travel)*operationUnit; break;
        case 'lure': choice.cost={grain:35}; choice.duration=(20+travel)*operationUnit; break;
        case 'defend': choice.cost={grain:18}; choice.duration=world.invasion ? Math.max(1,world.invasion.at-world.now) : 0; break;
        case 'patrol': {
          const tickets = tile.level >= 4 ? 2 : 1;
          const minLoss = 8+3*tile.level;
          choice.description = '护送使团可获招募令 '+tickets+'、研习点 '+(2+tile.level)+'，预计损兵 '+minLoss+'–'+(minLoss+7)+'。';
          choice.cost = {grain:44+8*tile.level};
          choice.duration = (105+20*tile.level+travel)*(month ? MINUTE : SECOND);
          break;
        }
      }
      if(type === 'defend') {
        if(tile.owner !== 'player' || tile.id !== world.invasion?.tile) return fail('此地尚无敌袭');
      } else if (type === 'patrol') {
        if(tile.owner !== 'player') return fail('需在己方领地巡边');
      } else {
        if(tile.owner === 'player') return fail('这是己方领地');
        if(!borders(world,tile,'player')) return fail('需与己方领地接壤');
        const locked = type==='scout' ? '' : operationsLock(world,tile);
        if (locked) return fail(locked);
        if(type === 'march' && tile.kind !== 'land') return fail('城池需下达攻城令');
        if(['siege','blockade','lure'].includes(type) && tile.kind !== 'city') return fail('此计只适用于城池');
        if(type === 'blockade' && tile.blockadedUntil > world.now) return fail('此城粮道仍被封锁');
        if(type === 'lure' && guards(world,tile) < 2) return fail('城中已经没有足够驻军');
      }
      if(type !== 'scout' && army.troops < 40) return fail('至少需要四十名士兵');
      if(type !== 'scout' && !getTeam(roster,team).ready) return fail('请先编满三名武将');
    }
    if (army.busy) return fail('此军正在执行军令');
  }
  for (const key of Object.keys(choice.cost)) {
    if (choice.cost[key] > world.resources[key]) return fail(({grain:'粮草',wood:'木材',iron:'铁料'})[key] + '不足');
  }
  return choice;
}

export function commandOptions(state,params = {}) {
  const tile = state.world.tiles[params.tile];
  let types;
  if (params.building != null) types = ['upgrade'];
  else if (params.tile == null) types = ['recruit'];
  else if (!tile) types = [];
  else if (tile.owner === 'player') {
    types = tile.id === HOME ? ['recruit','patrol'] : ['patrol'];
    if (tile.id === state.world.invasion?.tile) types.push('defend');
  } else types = tile.kind === 'city' ? ['scout','siege','blockade','lure'] : ['scout','march'];
  return types.map(type => quote(state,type,params));
}

export function order(state,type,params = {}) {
  if (!Object.hasOwn(ACTIONS,type)) return {ok:false,message:'没有这条军令'};
  const q = quote(state,type,params);
  if (!q.ok) return {ok:false,message:q.reason};
  const {world} = state;
  for(const [key,value] of Object.entries(q.cost)) world.resources[key] -= value;
  const at = world.now+q.duration;
  if (type === 'upgrade') world.construction = {building:params.building,at};
  else {
    const team = q.params.team;
    world.armies[team].busy = {actionId:nextActionId(world),type,tile:Number(params.tile ?? HOME),at,amount:q.amount || 0,
      cost:q.cost,started:world.now};
  }
  recordMeritAction(state,type==='scout'?'scout':'order');
  return {ok:true,message:q.label+'令已下达'};
}

function nextActionId(world) {
  world.actionSerial = (world.actionSerial ?? 0)+1;
  return world.actionSerial;
}
function initialiseActionIds(world) {
  world.appliedBattles ??= {};
  world.actionSerial ??= 0;
  const invasion = world.invasion;
  if (invasion && invasion.actionId==null) invasion.actionId = ['old-enemy',invasion.tile,invasion.at].join('-');
  const settled = invasion && Object.hasOwn(world.appliedBattles,battleKey(world,invasion,'invasion'));
  // Deterministic IDs for pending orders in pre-growth saves, even if the migration is retried.
  for (const [team,army] of world.armies.entries()) {
    const job = army.busy;
    if (job?.type==='defend' && (settled || invasion?.tile!==job.tile || invasion?.at!==job.at)) {
      army.busy=null;
      if (!settled) linkOrderReport(report(world,'迎击归营','此前敌袭已结束，迎击部队未接敌，已归营。'),[{job,team}]);
      continue;
    }
    if (job && job.actionId==null) job.actionId = ['old',team,job.type,job.tile,job.started,job.at].join('-');
  }
  if (settled) world.invasion=null;
}
function battleKey(world,action,team) {
  return [world.started,world.seed,action.actionId,team].join('/');
}
function combatSnapshot(roster,team,deployed,enemy,owner,seed) {
  const officers = roster.teams[team].map(id=>{
    const card = roster.owned[id], general = GENERALS[id];
    return {id,level:card.level ?? 1,xp:card.xp ?? 0,rank:card.rank ?? 0,
      attributes:officerAttributes(card),command:general.command,speed:general.speed,effective:effectiveAttributes(general,card),
      tactics:card.tactics.slice().map((t,slot)=>canUseTacticSlot(card,slot) ? t : '')};
  });
  return {team,name:getTeam(roster,team).name,seed,deployed,enemy:{...enemy,owner},officers,formation:roster.formations?.[team] || 'line',
    allocation:roster.allocations?.[team] || 'equal'};
}
function awardEngagement(state,battleId,snapshot,netKills,divisions,log,trace) {
  const record = {battleId,team:snapshot.team,source:'npc',enemyLevel:snapshot.enemy.level,netKills,snapshot,divisions,trace};
  record.receipts = settleNpcEngagement(state,record);
  for (const officer of snapshot.officers) {
    const {damageBonus,signatureChance,lossReduction,speed}=officer.effective;
    log.push(GENERALS[officer.id].name+' · 开战属性：直伤增幅 '+Math.round(damageBonus*1000)/10+
      '%，通常固有率 '+Math.round(signatureChance*1000)/10+'%，接战减损 '+Math.round(lossReduction*1000)/10+'%，速度 '+speed+'。');
  }
  log.push('实战经验 · NPC 守军 '+record.enemyLevel+' 级，实际净歼 '+netKills+' 人。');
  for (const {id,before,after,credited,discarded,pointsGranted} of record.receipts) {
    const gains = after.level-before.level;
    log.push(GENERALS[id].name+' · '+before.level+'级（经验 '+before.xp+'） → '+after.level+'级（经验 '+after.xp+'），'+
      '实收 '+credited+'，舍弃 '+discarded+'，升 '+gains+' 级，等级自由点 +'+pointsGranted+'。');
  }
  return record;
}

function endSeason(world,won,reason) {
  world.status = won ? 'won' : 'lost';
  world.endedAt = world.now;
  world.ending = reason;
  world.invasion = null;
  for(const [team,army] of world.armies.entries()){
    const job=army.busy;
    if(job && ['march','siege','defend'].includes(job.type)){
      const tile=world.tiles[job.tile];
      linkOrderReport(report(world,tile.name+' · 军令终止','部队尚未接敌，本季战事已结束。'),[{job,team}]);
    }
    army.busy=null;
  }
  world.construction = null;
  report(world,won ? '川陵平定' : '战役终结',reason);
}
function capture(state,tile,owner,garrison,entry) {
  const {world,roster} = state;
  tile.owner = owner;
  tile.garrisonAt = world.now;
  tile.garrison = Math.min(tile.maxGarrison,Math.max(0,garrison));
  tile.recoveryPool = 0;
  tile.blockadedUntil = 0;
  if (tile.kind === 'city') tile.stores = Math.floor(tile.stores/2);
  if (owner === 'player' && !tile.claimed) {
    tile.claimed = true;
    const tickets = tile.kind === 'city' ? 3 : 1;
    const insight = 2+tile.level;
    roster.tickets += tickets;
    roster.insight += insight;
    if(entry)entry.battle.rewards={tickets,insight};
    report(world,'开疆授赏',tile.name+'首次归附，获招募令 '+tickets+'、研习点 '+insight+'。');
  }
  if (tile.id === ENEMY && owner === 'player') endSeason(world,true,'赤旌府已克，川陵全境传檄而定。');
  if (tile.id === HOME && owner === 'enemy') endSeason(world,false,'敌军攻破栖鹭府，守军失去大本营。');
}
function finishConstruction(world) {
  const key = world.construction.building;
  world.construction = null;
  const level = ++world.buildings[key];
  if (key === 'barracks') {
    const gain=levyTerms(level).capacityBonus-levyTerms(level-1).capacityBonus;
    for(const army of world.armies)army.capacity+=gain;
  }
  report(world,'城建竣工',BUILDINGS[key].name+'已升至 '+level+' 级。'+BUILDINGS[key].description);
}
function openingLoss(doctrine,guards,attackers,style,informed,log) {
  let share;
  let reason;
  if (doctrine === 'ambush') {
    share = informed ? .025 : .1;
    reason = informed ? '已有军情，绕过大部伏兵' : '缺少军情，前锋遭遇伏兵';
  } else if (doctrine === 'stakes') {
    share = style === 'cavalry' ? .1 : 0;
    reason = share ? '骑兵主将遭拒马截击' : '步弓主将率部通过';
  } else return 0;
  const loss = Math.min(attackers,Math.round(guards*share));
  log.push(DOCTRINES[doctrine].name+' · '+reason+'，进场损兵 '+loss+' 人。');
  return loss;
}
function reliefSaved(guards,remaining,formation,log) {
  const disrupted = formation === 'wedge';
  const saved = disrupted ? 0 : Math.floor((guards-remaining)/4);
  log.push('轮盾更番 · '+(disrupted ? '锋矢阵打断轮换' : '守军轮换伤兵')+'，救回 '+saved+' 人。');
  return saved;
}
function wallDamage(world,tile,power,log) {
  const grain = tile.id === HOME ? world.resources.grain : tile.stores;
  const cut = grain === 0 || tile.blockadedUntil > world.now;
  const fortified = doctrineId(world,tile) === 'ramparts';
  let multiplier = cut ? 1.3 : 1;
  if (fortified && !cut) multiplier *= .75;
  const damage = Math.min(tile.wall,Math.max(1,Math.floor(power*multiplier)));
  if (fortified) log.push('闭门固垒 · '+(cut ? '粮道不支，固垒失效' : '由仓粮维持工事，减免四分之一攻城威力')+'，城防实损 '+damage+'。');
  return damage;
}
function finishArmy(state,team) {
  const {world} = state;
  const army = world.armies[team];
  const job = army.busy;
  army.busy = null;
  const battleId = battleKey(world,job,team);
  if (Object.hasOwn(world.appliedBattles,battleId)) return;
  const tile = world.tiles[job.tile];
  const name = getTeam(state.roster,team).name;
  if (job.type === 'recruit') {
    army.troops = Math.min(army.capacity,army.troops+job.amount);
    report(world,'新兵入列',name+'补充 '+job.amount+' 人，现有 '+army.troops+' 人。');
    return;
  }
  if (job.type === 'patrol' && tile.owner === 'player') {
    const tickets = tile.level >= 4 ? 2 : 1;
    const insight = 2+tile.level;
    const lost = Math.min(army.troops,8+3*tile.level+roll(world)%8);
    army.troops -= lost;
    state.roster.tickets += tickets;
    state.roster.insight += insight;
    report(world,tile.name+' · 巡边归营',name+'护送使团抵达，获招募令 '+tickets+'、研习点 '+insight+'。途中损兵 '+lost+'，余 '+army.troops+' 人。');
    return;
  }
  const redundantBlockade = job.type === 'blockade' && tile.blockadedUntil > world.now;
  const emptySortie = job.type === 'lure' && guards(world,tile) < 2;
  const locked = job.type !== 'scout' && operationsLock(world,tile);
  if (tile.owner === 'player' || job.type === 'patrol' || !borders(world,tile,'player') || locked || redundantBlockade || emptySortie) {
    const caps = storage(world);
    for (const [key,value] of Object.entries(job.cost)) world.resources[key] = Math.min(caps[key],world.resources[key]+value);
    const reason=tile.owner==='player'?'目标已归我军':job.type==='patrol'?'目标已经失守':locked || (redundantBlockade?'粮道已被封锁':emptySortie?'应战驻军不足':'与我军领地的通路已断');
    const entry=report(world,'军令撤回',tile.name+'军情已变：'+reason+'。'+name+'未交战，已归营并退回此次补给。');
    if(['march','siege'].includes(job.type))linkOrderReport(entry,[{job,team}]);
    return;
  }
  const before = guards(world,tile);
  const doctrine = doctrineId(world,tile);
  const manual = DOCTRINES[doctrine];
  if (job.type === 'scout') {
    observe(world,tile);
    const styleName = {cavalry:'骑兵',shield:'盾兵',archer:'弓兵'}[tile.style];
    const city = tile.kind === 'city' ? '，城防 '+tile.wall+'，仓粮 '+tile.intel.grain : '';
    report(world,'斥候回报',tile.name+'驻守 '+before+' 名'+styleName+city+'。守法为'+manual.name+'。',[manual.text]).site=tile.id;
    return;
  }
  synchroniseGuard(world,tile);
  if (job.type === 'blockade') {
    const depots = doctrine === 'depots';
    const haul = 330+Math.floor(army.troops*.55);
    const seized = Math.min(tile.stores,depots ? Math.floor(haul*.6) : haul);
    tile.stores -= seized;
    const deserted = Math.floor(tile.garrison*(tile.stores === 0 ? .27 : depots ? .1 : .17));
    tile.garrison -= deserted;
    tile.blockadedUntil = world.now+(monthly(world) ? DAY : 6*MINUTE);
    observe(world,tile);
    world.resources.grain = Math.min(storage(world).grain,world.resources.grain+Math.floor(seized*.22));
    const detail = depots ? '分仓守粮 · 粮仓分散，原可劫粮 '+haul+'，实际夺取 '+seized+'。' : manual.name+' · 粮道被截，城内离营 '+deserted+' 人。';
    report(world,'粮道截断',tile.name+'仓粮损失 '+seized+'，余粮 '+tile.stores+'。驻军从 '+before+' 减至 '+tile.garrison+'，'+
      (monthly(world) ? '二十四小时' : '六分钟')+'内无法补给。',[detail]).site=tile.id;
    return;
  }
  const lure = job.type === 'lure';
  const cut = tile.blockadedUntil > world.now || tile.stores === 0;
  const shares = {ramparts:[.25,.5],depots:[.4,.62],sortie:[.6,.8]};
  const outside = lure ? Math.max(1,Math.floor(before*shares[doctrine][cut ? 1 : 0])) : before;
  const enemy = {troops:outside,level:tile.level,style:tile.style,
    terrain:lure ? 'plain' : tile.terrain,kind:lure ? 'land' : tile.kind};
  const initialTroops = army.troops;
  const log = [];
  const style = GENERALS[state.roster.teams[team][0]].style;
  const informed = tile.scoutedUntil > world.now && tile.intel?.doctrine === doctrine;
  const loss = openingLoss(doctrine,before,initialTroops,style,informed,log);
  if (lure) log.push(manual.name+' · '+(cut ? '粮道不支' : '城内有粮')+'，'+before+' 名驻军中有 '+outside+' 人应战。');
  const seed = roll(world);
  const snapshot = combatSnapshot(state.roster,team,initialTroops,enemy,tile.owner,seed);
  const trace=[];
  const result = fight(state.roster,team,initialTroops-loss,enemy,seed,trace);
  army.troops = result.survivors;
  tile.garrison = before-outside+result.enemyLeft;
  log.push(...result.log);
  if (doctrine === 'relief' && !result.won) {
    tile.garrison += reliefSaved(before,tile.garrison,state.roster.formations?.[team],log);
  }
  const engagement = awardEngagement(state,battleId,snapshot,before-tile.garrison,result.divisions,log,trace);
  let outcome;
  let occupied = false;
  if (lure) {
    outcome = '诱出 '+outside+' 人，敌军归城 '+result.enemyLeft+' 人，城内现有 '+tile.garrison+' 人。';
  } else if (result.won && job.type === 'siege') {
    const damage = wallDamage(world,tile,result.siege,log);
    tile.wall -= damage;
    outcome = '城墙受损 '+damage+'，剩余城防 '+tile.wall+'。';
    occupied = tile.wall === 0;
  } else {
    outcome = result.won ? '守军已溃。' : '守军仍据此地。';
    occupied = result.won;
  }
  const detachment = occupied ? Math.min(65,Math.floor(army.troops*.12)) : 0;
  if (occupied) {
    army.troops -= detachment;
    outcome += ' 留守 '+detachment+' 人，收入版图。';
  }
  log.push('我方出战 '+initialTroops+' 人，生还 '+result.survivors+' 人。守军 '+before+' → '+tile.garrison+' 人。');
  const entry=report(world,tile.name+' · '+(occupied ? '攻克' : ACTIONS[job.type][0]),name+'出战。'+outcome,log,[engagement]);
  entry.site=tile.id;
  entry.battle={action:job.type,owner:tile.owner,style:tile.style,level:tile.level,doctrine:manual.name,
    outcome:occupied?'占领':result.won?(lure?'诱敌得胜':'破阵'):'退兵',
    attack:[initialTroops,result.survivors],defense:[before,tile.garrison]};
  if(loss>0)entry.battle.approachLoss=loss;
  if(['march','siege'].includes(job.type))linkOrderReport(entry,[{job,team}]);
  entry.resultPending=true;
  if (occupied) capture(state,tile,'player',detachment,entry);
  observe(world,tile);
}

function disruptRoutes(world,capital) {
  const north = routesOpen(world) && world.tiles[NORTH_PASS].owner==='player' && world.resources.grain>=NORTH_GRAIN;
  const south = routesOpen(world) && world.tiles[SOUTH_PASS].owner==='player' && world.resources.wood>=SOUTH_WOOD;
  if (north) {
    world.resources.grain -= NORTH_GRAIN;
    const burned = Math.min(100,capital.stores);
    const deserters = Math.min(35,capital.garrison);
    capital.stores -= burned;
    capital.garrison -= deserters;
    report(world,'紫檀关 · 北道扰粮','耗粮 '+NORTH_GRAIN+'，焚赤旌府仓粮 '+burned+'，守军离营 '+deserters+' 人。本轮最多补粮 20、增援 10 人。');
  }
  if (south) {
    world.resources.wood -= SOUTH_WOOD;
    const damage = Math.min(24,Math.max(0,capital.wall-120));
    capital.wall -= damage;
    report(world,'梅坞关 · 南道破械','耗木 '+SOUTH_WOOD+'，削减赤旌府城防 '+damage+'，剩余 '+capital.wall+'。本轮无法修墙。');
  }
  return {north,south};
}
function supplyEnemy(world) {
  const enemy = world.enemy;
  const held = world.tiles.filter(tile => tile.owner === 'enemy');
  enemy.turn++;
  const capital = world.tiles[ENEMY];
  const routes = disruptRoutes(world,capital);
  const supplied = capital.blockadedUntil <= world.now;
  // A levy consumes actual grain and iron. Mobilised troops leave this reserve.
  const farmland = held.filter(tile => tile.product === 'grain').length;
  const mines = held.filter(tile => tile.product === 'iron').length;
  enemy.grain = Math.min(3500,enemy.grain+90+45*farmland);
  enemy.iron = Math.min(1300,enemy.iron+42+18*mines);
  if (enemy.level < 6 && enemy.turn % 4 === 0 && enemy.grain >= 360 && enemy.iron >= 160 && supplied) {
    enemy.grain -= 180;
    enemy.iron -= 75;
    enemy.level++;
    report(world,'敌营扩建','赤旌府军营升至 '+enemy.level+' 级，敌军动员上限提高。');
  }
  const levy = Math.max(0,Math.min(supplied ? 170+30*enemy.level+held.length*8 : 30,
    850+180*enemy.level-enemy.reserve,enemy.grain,enemy.iron*5));
  enemy.grain -= levy;
  enemy.iron -= Math.ceil(levy/5);
  enemy.reserve += levy;
  // Existing land garrisons and city walls use the same finite pool of supplies.
  for (const tile of [capital,...held.filter(tile => tile !== capital)]) {
    if (tile.blockadedUntil > world.now) continue;
    const reducedSupply = tile===capital && routes.north;
    if (tile.kind === 'city') {
      const delivery = Math.min(reducedSupply ? 20 : 80,tile.maxStores-tile.stores,enemy.grain);
      tile.stores += delivery;
      enemy.grain -= delivery;
      const repair = Math.min(tile===capital && routes.south ? 0 : 18,tile.maxWall-tile.wall,Math.floor(tile.stores/6));
      tile.wall += repair;
      tile.stores -= 2*repair;
    }
    const addition = Math.min(tile.maxGarrison-tile.garrison,reducedSupply ? 10 : 30,Math.max(0,enemy.reserve-300),
      tile.kind === 'city' ? tile.stores : Infinity);
    tile.garrison += addition;
    enemy.reserve -= addition;
    if(tile.kind === 'city') tile.stores -= addition;
  }
}
function enemyTurn(world) {
  const month = monthly(world);
  world.nextAiAt += month ? DAY : AI_INTERVAL;
  supplyEnemy(world);
  const enemy = world.enemy;
  if (world.invasion || enemy.reserve < 170) return;
  const home = world.tiles[HOME];
  let target = null, best = Infinity;
  for (const tile of world.tiles) {
    if (tile.owner === 'enemy' || operationsLock(world,tile) || !borders(world,tile,'enemy')) continue;
    const distance = Math.abs(tile.x-home.x) + Math.abs(tile.y-home.y);
    const passPriority = month && contestedPass(tile.id) && phaseAt(world).phase!=='final';
    const score = distance*5 + (tile.owner === 'player' ? -4 : 0) +
      (passPriority ? -14 : tile.kind === 'city' && tile.id !== HOME ? 3 : 0) + (roll(world)%30)/10;
    if (score < best) { target = tile; best = score; }
  }
  if (!target) return;
  const source = world.tiles.find(tile => tile.owner === 'enemy' && adjacent(tile,target));
  const troops = Math.min(enemy.reserve,400+enemy.level*110+Math.floor(enemy.turn/3)*24);
  enemy.reserve -= troops;
  world.invasion = {actionId:nextActionId(world),enemyLevel:enemy.level,from:source.id,tile:target.id,troops,at:world.now+(month ? 16*HOUR : 2*MINUTE),
    style:['archer','cavalry','shield'][roll(world)%3]};
  if (month) world.invasion.started = world.now;
  report(world,invasionTitle(target),
    source.name+'集结 '+troops+' 人，预计'+(month ? '十六小时' : '两分钟')+'后抵达'+target.name+'。').site=target.id;
}

// Resolve a garrison without generals against a finite enemy column.
function garrisonBattle(troops,garrison,terrain,seed) {
  const cover = terrain === 'city' ? 1.17 : terrain === 'mountain' ? 1.11 : 1;
  const attack = troops*(.92+(seed%17)/100);
  const enemyWon = attack > garrison*cover;
  return {
    held:!enemyWon,
    remaining:enemyWon ? 0 : Math.max(1,garrison-Math.round(troops*.69/cover)),
    attackers:enemyWon ? Math.max(1,troops-Math.round(garrison*.59*cover)) : 0,
    log:[TERRAIN[terrain]+'驻军依地形布防，与来敌正面交锋。']
  };
}
function finishInvasion(state) {
  const {world} = state;
  const attack = world.invasion;
  world.invasion = null;
  const invasionKey = battleKey(world,attack,'invasion');
  const tile = world.tiles[attack.tile];
  const teams = [], orders=[];
  world.armies.forEach((army,index) => {
    if (army.busy?.type === 'defend' && army.busy.tile === tile.id) {
      orders.push({job:army.busy,team:index});
      army.busy = null;
      teams.push(index);
    } else if (!army.busy && tile.id === HOME && army.troops && getTeam(state.roster,index).ready) {
      teams.push(index);
    }
  });
  if (Object.hasOwn(world.appliedBattles,invasionKey)) return;
  if (tile.owner === 'enemy' || operationsLock(world,tile) || !borders(world,tile,'enemy')) {
    world.enemy.reserve += attack.troops;
    const reason=tile.owner==='enemy'?'目标已归敌军':operationsLock(world,tile) || '敌军通路已断';
    linkOrderReport(report(world,'敌军撤回',tile.name+'战线变更：'+reason+'。敌军撤兵，双方未交战。'),orders);
    return;
  }
  synchroniseGuard(world,tile);
  const local = tile.garrison;
  const total = teams.reduce((sum,index) => sum+world.armies[index].troops,local);
  const seed = roll(world);
  const doctrine = doctrineId(world,tile);
  const log = [];
  const engagements = [];
  const approachLoss=openingLoss(doctrine,local,attack.troops,attack.style,false,log);
  let attackers = attack.troops-approachLoss;
  // Each army intercepts in team order. Its own commanders, formation and divisions
  // resolve against only the enemy soldiers who survived the preceding engagement.
  for (const index of teams) {
    const army = world.armies[index];
    const team = getTeam(state.roster,index);
    if (!attackers) {
      log.push(team.name+'待命 · 敌军已溃，全军 '+army.troops+' 人归营。');
      continue;
    }
    const deployed = army.troops;
    const enemy = {troops:attackers,level:attack.enemyLevel ?? world.enemy.level,style:attack.style,
      terrain:tile.terrain === 'city' ? 'plain' : tile.terrain,kind:'land'};
    log.push(team.name+'接战 · '+team.names.join('、')+'领兵 '+deployed+'，接敌 '+attackers+'。');
    const fightSeed = hash(seed+index+1);
    const snapshot = combatSnapshot(state.roster,index,deployed,enemy,'enemy',fightSeed);
    const trace=[];
    const combat = fight(state.roster,index,deployed,enemy,fightSeed,trace);
    army.troops = combat.survivors;
    attackers = combat.enemyLeft;
    log.push(...combat.log,team.name+'结算 · 损兵 '+(deployed-army.troops)+'，归营 '+army.troops+'，敌余 '+attackers+'。');
    engagements.push(awardEngagement(state,battleKey(world,attack,index),snapshot,enemy.troops-attackers,combat.divisions,log,trace));
  }
  let occupy = false;
  if (attackers) {
    const finalStand = garrisonBattle(attackers,local,tile.terrain,seed);
    tile.garrison = finalStand.remaining;
    occupy = !finalStand.held;
    log.push('驻军接战 · '+local+' 人接敌 '+attackers+'。',...finalStand.log);
    attackers = finalStand.attackers;
    if (finalStand.held && doctrine === 'relief') {
      tile.garrison += reliefSaved(local,tile.garrison,'line',log);
    }
  }
  let consequence = '';
  if (occupy && tile.wall > 0) {
    const damage = wallDamage(world,tile,Math.floor(attackers*.28)+42,log);
    tile.wall -= damage;
    occupy = tile.wall === 0;
    consequence = '城防减少 '+damage+'，剩余 '+tile.wall+'。';
  }
  const detached = occupy ? Math.min(110,Math.ceil(attackers*.27)) : 0;
  world.enemy.reserve += attackers-detached;
  const survivors = teams.reduce((sum,index)=>sum+world.armies[index].troops,tile.garrison);
  log.push('驻军 '+local+'，援军 '+(total-local)+'，守备余兵 '+survivors+
    '。敌军出战 '+attack.troops+'，余兵 '+attackers+'，其中 '+detached+' 人驻留。');
  const entry = report(world,occupy ? tile.name+'失守' : tile.name+'守备战',
    '敌军 '+attack.troops+' 人来攻。'+consequence+(occupy ? '敌军占领此地。' : '此地仍在原守军手中。'),log,engagements);
  entry.garrison = {owner:tile.owner, initial:local, survivors:tile.garrison};
  entry.site=tile.id;
  entry.battle={action:'defend',owner:tile.owner,style:attack.style,level:attack.enemyLevel??world.enemy.level,doctrine:DOCTRINES[doctrine].name,
    outcome:occupy?'失守':'守住',attack:[attack.troops,attackers],defense:[total,survivors]};
  if(approachLoss>0)entry.battle.approachLoss=approachLoss;
  linkOrderReport(entry,orders);
  world.appliedBattles[invasionKey] = true;
  const watched = tile.owner === 'player';
  if(watched || orders.length)entry.resultPending=true;
  if(watched)entry.orderUnread=true;
  if (occupy) capture(state,tile,'enemy',detached);
  if (watched) observe(world,tile);
}

export function advance(state,now = Date.now()) {
  const {world} = state;
  initialiseActionIds(world);
  const end = Math.trunc(now);
  if (!Number.isFinite(end)) return state;
  if (end <= world.now || world.status !== 'playing') return state;
  // Resolve identical timestamps in fixed order: buildings, army index, hostile arrival,
  // enemy mobilisation, then the season deadline. No per-second simulation is needed.
  while (world.now < end && world.status === 'playing') {
    const current = monthly(world) ? phaseAt(world) : null;
    const changeAt = current && current.end < MONTH_DAYS ? world.started+current.end*DAY : Infinity;
    let at = Math.min(end,world.endsAt,world.nextAiAt,world.construction?.at ?? Infinity,
      world.invasion?.at ?? Infinity,changeAt);
    for (const army of world.armies) if (army.busy) at = Math.min(at,army.busy.at);
    accrue(world,at);
    if (at===changeAt) {
      const stage = phaseAt(world);
      report(world,'军期 · '+stage.title,'第 '+stage.start+' 天。'+stage.currentObjective);
    }
    if (world.construction?.at === at) finishConstruction(world);
    for (let i = 0; i < world.armies.length && world.status === 'playing'; i++) {
      const job = world.armies[i].busy;
      if (job?.at === at && job.type !== 'defend') finishArmy(state,i);
    }
    if (world.status === 'playing' && world.invasion?.at === at) finishInvasion(state);
    if (world.status === 'playing' && world.nextAiAt === at) enemyTurn(world);
    if (world.status === 'playing' && world.endsAt === at) {
      endSeason(world,false,(monthly(world) ? '三十日' : '七日')+'军期已尽，赤旌府仍未攻克。');
    }
  }
  return state;
}
