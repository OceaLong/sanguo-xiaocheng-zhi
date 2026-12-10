import {commandOptions, production, seasonInfo, storage, tileInfo} from '../domain/campaign/world.js';
import {firstMarchStep} from '../ui/map/first-march.js';
import {GENERALS, getTeam} from '../domain/officers/roster.js';
import {previewOrders} from '../ui/map/order-preview.js';
import {meritOverview} from '../domain/campaign/merit.js';

const sections=['map','city','army','recruit','report','duties'];
const seasonKey=world=>world.started+'-'+(world.seed??0)+'/';

export function campaignBadges(state,now){
  const book=meritOverview(state,now);
  return {duties:book.readyDaily+book.readyRanks,report:state.world.reports.filter(r=>r.orderUnread||r.resultPending).length};
}

export function campaignFieldSnapshot(state, ui, nonce, focus='map', now=state.world.now){
  const {world,roster}=state;
  const team=world.armies[ui.team]?ui.team:0;
  const season=seasonInfo(world);
  const armies=world.armies.map((army,i)=>({
    team:i,name:getTeam(roster,i).name,troops:army.troops,capacity:army.capacity,
    officers:roster.teams[i].map(id=>({id,name:GENERALS[id]?.name||'空位'})),
    busy:army.busy?{...army.busy}:null
  }));
  const tiles=world.tiles.map(tile=>{
    const intel=tileInfo(state,tile.id);
    const commandsByTeam=armies.map(army=>commandOptions(state,{tile:tile.id,team:army.team})
      .map(({type,label,ok,reason,cost,duration})=>({type,label,ok,reason,cost,duration})));
    return {...intel,x:tile.x,y:tile.y,commandsByTeam,commands:commandsByTeam[team]};
  });
  const deadlines=[world.endsAt,world.nextAiAt,world.construction?.at,world.invasion?.at,season.nextAt,
    world.started+season.day*86400000,...armies.map(a=>a.busy?.at),...tiles.map(t=>t.scoutedUntil)]
    .filter(at=>Number.isFinite(at)&&at>world.now);
  const badges=campaignBadges(state,now);
  return {schema:1,session:seasonKey(world)+nonce,now:world.now,capturedAt:Date.now(),home:world.home,enemyHome:world.enemyHome,
    selected:world.tiles[ui.tile]?.id??world.home,team,day:season.day,season,status:world.status,focus,
    tiles,armies,resources:{...world.resources,tickets:roster.tickets},rates:production(world),storage:storage(world),
    invasion:world.invasion,construction:world.construction,reports:world.reports.length,
    unread:badges.report,badges,guide:firstMarchStep(state),
    nextEventAt:world.status==='playing'&&deadlines.length?Math.min(...deadlines):null};
}

// Android checks the action against its launch request before delivery. A cold WebView
// can then verify the saved season, even if the in-memory request token was lost.
export function fieldDestination(state,message,expected){
  if(typeof message?.session!=='string' || !message.session.startsWith(seasonKey(state.world)))return null;
  if(expected && expected!==message.session)return null;
  const {action,tab,tile,type,team}=message;
  if(action==='nav')return sections.includes(tab)?{action,tab}:null;
  if(['atlas','help','guide','back','refresh'].includes(action))return {action};
  if(!Number.isInteger(tile)||!state.world.tiles[tile])return null;
  if(action==='tile')return {action,tile,team:state.world.armies[team]?Number(team):0};
  if(action==='preview' && Object.hasOwn(previewOrders,type) && Number.isInteger(team) && state.world.armies[team]){
    return {action,tile,team,type};
  }
  return null;
}
