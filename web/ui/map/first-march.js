import {commandOptions} from '../../domain/campaign/world.js';
import {esc,spanTime} from '../view.js';

const wheat=13;
const firstAttack=r=>r.battle?.action==='march' && r.engagements?.length;

export function guideBattle(world){
  if(!world.firstMarch?.active)return null;
  const recorded=world.reports.find(r=>firstAttack(r) && r.orders?.some(o=>o.actionId===world.firstMarch.orderId));
  return recorded || [...world.reports].reverse().find(firstAttack);
}
function availableOrder(state,type,targets){
  const {world}=state;
  for(const tile of targets){
    for(let team=0;team<world.armies.length;team++){
      if(commandOptions(state,{tile,team}).some(q=>q.type===type && q.ok))return {tile,team};
    }
  }
  return null;
}

export function firstMarchStep(state){
  const w=state.world;
  if(!w.firstMarch?.active || w.status!=='playing')return null;
  const battle=guideBattle(w);
  if(battle)return {step:3,title:'首战军报已送达',text:battle.title,button:'查看战报',report:battle.id,tile:battle.site};
  const moving=w.armies.map(a=>a.busy).filter(Boolean);
  const march=moving.find(j=>j.type==='march' && j.actionId===w.firstMarch.orderId) || moving.find(j=>j.type==='march');
  if(march)return {step:3,title:'部队正前往'+w.tiles[march.tile].name,text:'接敌后送达战报，距抵达',button:'军令进度',at:march.at,tile:march.tile};
  const target=w.tiles[wheat];
  const scout=moving.find(j=>j.type==='scout' && j.tile===wheat);
  if(scout)return {step:1,title:'斥候已前往麦汀',text:'距回报',at:scout.at,tile:wheat};
  const scouted=target.intel || target.owner==='player';
  const type=scouted?'march':'scout',step=scouted?2:1;
  const targets=target.owner==='player'?w.tiles.filter(t=>t.kind==='land' && t.owner!=='player').map(t=>t.id):[wheat];
  const order=availableOrder(state,type,targets);
  if(!order)return {step,title:scouted?'准备首次出征':'准备侦察麦汀',text:'查看军队、补给及可用军令。',button:'查看地块',tile:targets[0]??w.home};
  const tile=w.tiles[order.tile];
  const intel=tile.intel && tile.scoutedUntil>w.now;
  return {step,type,...order,title:scouted?'向'+tile.name+'出征':'侦察麦汀',
    text:scouted?(intel?'斥候回报守军 '+tile.intel.troops+' 人。':'')+'核对阵容和军粮后下令。':'先派斥候探明守军兵种和人数。',
    button:scouted?'出征预览':'派出斥候'};
}

export function renderFirstMarch(step,now){
  if(!step)return '';
  return `<section class="first-march" aria-label="初阵指引"><div class="first-march-copy"><small>初阵指引　${step.step} / 3</small><strong>${esc(step.title)}</strong><span>${esc(step.text)}${step.at?` <time data-until="${step.at}">${spanTime(step.at-now)}</time>`:''}</span></div><div class="first-march-actions">${step.button?`<button data-act="guide-next">${step.button}</button>`:''}<button data-act="guide-skip">跳过</button></div></section>`;
}
