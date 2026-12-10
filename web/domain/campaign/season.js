// Every boundary is relative to the campaign clock, independent of civil time.
export const HOUR = 3600000;
export const DAY = 24 * HOUR;
export const MONTH_DAYS = 30;
export const NORTH_PASS = 8;
export const SOUTH_PASS = 21;
export const NORTH_GRAIN = 90;
export const SOUTH_WOOD = 60;
const phases = [
  {start:1, end:3, phase:'opening', title:'开荒', currentObjective:'侦察邻地，取得麦汀等产地，扩建军营并备兵。'},
  {start:4, end:10, phase:'gates', title:'夺关', currentObjective:'向紫檀关、梅坞关开路，用截粮、诱敌和攻城占领关口。'},
  {start:11, end:20, phase:'supply', title:'争补给', currentObjective:'守住紫檀关或梅坞关，借北道扰粮、南道破墙，准备决战。'},
  {start:21, end:MONTH_DAYS, phase:'final', title:'决战', currentObjective:'与赤旌府接壤后攻破城墙，留意栖鹭府的敌袭预警。'}
];

export function monthly(world) {
  return world.season === 'monthly';
}
function campaignDay(world) {
  const last = monthly(world) ? MONTH_DAYS : 7;
  return Math.max(1,Math.min(last,Math.floor((world.now-world.started)/DAY)+1));
}
export function phaseAt(world) {
  return phases.find(p=>campaignDay(world)<=p.end);
}
export function contestedPass(id) {
  return id===NORTH_PASS || id===SOUTH_PASS;
}
export function operationsLock(world,tile) {
  if (!monthly(world)) return '';
  const day = campaignDay(world);
  if (day<4 && contestedPass(tile.id)) return '第 4 天开放关城作战，可先侦察';
  if (day<21 && (tile.id===world.home || tile.id===world.enemyHome)) return '第 21 天开放都城作战，可先侦察';
  return '';
}
export function routesOpen(world) {
  return monthly(world) && campaignDay(world)>=11;
}
const routes = [
  {tile:NORTH_PASS,name:'北道',description:'每次敌军动员时耗粮 90，焚敌都仓粮至多 100，使至多 35 名守军离营，将本轮补粮和增援上限压至 20 粮、10 兵。'},
  {tile:SOUTH_PASS,name:'南道',description:'每次敌军动员时耗木 60，削减敌都城防至多 24 点（工事最低 120），并阻止本轮修墙。'}
];
export function seasonInfo(world) {
  const day = campaignDay(world);
  if (!monthly(world)) return {day,totalDays:7,phase:'legacy',title:'七日战役',label:'七日战役',
    currentObjective:world.ending || '七日内守住栖鹭府，攻克赤旌府。',nextAt:world.status==='playing' ? world.endsAt : null,benefits:[]};
  const {phase,title,end,currentObjective} = phaseAt(world);
  const playing = world.status==='playing';
  const benefits = routes.map(route=>{
    const held = world.tiles[route.tile].owner==='player';
    const funded = route.tile===NORTH_PASS ? world.resources.grain>=NORTH_GRAIN : world.resources.wood>=SOUTH_WOOD;
    return {...route,held,active:playing && held && funded && routesOpen(world)};
  });
  return {day,totalDays:MONTH_DAYS,phase,title,label:title,currentObjective:world.ending || currentObjective,
    nextAt:playing ? world.started+end*DAY : null,benefits};
}
