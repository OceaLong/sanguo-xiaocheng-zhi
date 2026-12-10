import {BUILDINGS, TERRAIN, commandOptions, tileInfo} from '../../domain/campaign/world.js';
import {renderBattlefield} from './battlefield.js';
export {updateFieldMovement as updateMovements} from './battlefield.js';
import {renderRehearsal} from './rehearsal.js';
import {renderOrderPreview} from './order-preview.js';
import {renderCityLedger} from './city-ledger.js';
import {getTeam} from '../../domain/officers/roster.js';
import {esc, icon, count, spanTime, localTime, ownerName, resourceNames, actionNames} from '../view.js';

const styles = {shield:'盾阵',archer:'弓阵',cavalry:'骑阵'};
const typeIcon = t => t.kind==='city' ? 'fort' : ({mountain:'hill',river:'water'}[t.terrain] || t.terrain);
export const countdown = (at,now) => `<time data-until="${at}">${spanTime(at-now)}</time>`;
function orderButton(option, primary=false) {
  const cost=Object.entries(option.cost||{}).filter(([,v])=>v>0).map(([k,v])=>(resourceNames[k]||k)+' '+v).join(' · ');
  const note=option.ok?[cost,option.duration?spanTime(option.duration):''].filter(Boolean).join(' · '):option.reason;
  return `<button class="order-button${primary?' tile-primary':''}" title="${esc(option.description)}" data-act="order" data-type="${esc(option.type)}" data-params="${esc(JSON.stringify(option.params))}" ${option.ok?'':'disabled'}><span><strong>${esc(option.label)}</strong><small>${esc(note||'即时')}</small></span>${icon('arrow',15)}</button>`;
}
function optionsFor(state,place) {
  return commandOptions(state,place).map(option=>orderButton(option)).join('');
}
function armySelector(state,ui) {
  return `<div class="team-picker" aria-label="选择执行军队">${state.world.armies.map((a,i)=>`<button aria-pressed="${ui.team===i}" data-act="team" data-id="${i}" class="team ${ui.team===i?'active':''}"><span>${icon('army',15)} ${esc(getTeam(state.roster,i).name)}</span><small>${a.busy?esc(actionNames[a.busy.type]||'执行中'):count(a.troops)+' 兵'}</small></button>`).join('')}</div>`;
}
export function tilePanel(state,ui) {
  const world=state.world,t=world.tiles[ui.tile],info=tileInfo(state,t.id), isCity=t.kind==='city';
  const terrain=TERRAIN[t.terrain]||t.terrain;
  const stationed=(isCity || t.owner==='player')?world.armies.flatMap((a,i)=>{
    const team=getTeam(state.roster,i).name,job=a.busy;
    if(job?.tile===t.id)return [`<li><b>${esc(team)}</b> ${job.type==='defend'?'迎击':esc(actionNames[job.type])} · ${countdown(job.at,world.now)}</li>`];
    if(!job && t.id===world.home && a.troops)return [`<li><b>${esc(team)}</b> 驻营 · ${count(a.troops)} 兵</li>`];
    return [];
  }):[];
  const defense=stationed.length || (t.owner==='player' && !isCity)?`<div class="garrison-detail"><b>${isCity?'驻防与调动':'营垒驻防'}</b>${stationed.length?'<ul>'+stationed.join('')+'</ul>':'<span>当地驻军守备</span>'}</div>`:'';
  const options=commandOptions(state,{tile:t.id,team:ui.team});
  const primary=options.find(o=>['march','siege','defend'].includes(o.type))||options[0];
  const scout=options.find(o=>o.type==='scout' && o!==primary);
  const remaining=options.filter(o=>o!==primary && o!==scout);
  const force=info.troops==null?'待侦察':count(info.troops)+' 兵'+(styles[info.style]?' · '+styles[info.style]:'');
  return `<section class="tile-panel"><header class="tile-heading"><div class="tile-seal ${esc(t.owner)}">${icon(typeIcon(t),23)}</div><div><small>${esc(terrain)} · ${t.level} 级</small><h2>${esc(t.name)} <span>(${t.x}, ${t.y})</span></h2></div><button class="tile-dismiss" data-act="show-map" aria-label="收起地块军情">${icon('close',17)}</button></header>
    <div class="tile-facts"><span>归属</span><b>${esc(ownerName(t.owner))}</b><span>时产</span><b>${esc(resourceNames[info.product])} +${count(info.yield)}</b>
      <span>${isCity?'驻军':'守军'}</span><b>${esc(force)}</b>${isCity?`<span>城墙</span><b>${info.wall==null?'待侦察':count(info.wall)+' / '+count(info.maxWall)}</b>`:''}</div>
    <div class="orders tile-quick-orders">${primary?orderButton(primary,true):''}${scout?orderButton(scout):''}</div>
    <div class="tile-report-link"><button data-act="tile-report-history" data-site="${t.id}">${icon('report',13)} 本地军报</button></div>
    <details class="tile-strategies" data-site="${t.id}" ${ui.tileStrategySite===t.id || ui.rehearsal?.tile===t.id?'open':''}><summary>调兵与策略</summary>
      <div class="tile-strategy-body">${armySelector(state,ui)}${remaining.length?`<div class="orders">${remaining.map(o=>orderButton(o)).join('')}</div>`:''}
      ${isCity && info.grain!=null?`<p>城内存粮 ${count(info.grain)}</p>`:''}
      ${t.owner!=='player' && info.reportAt!=null?`<p>${info.scouted?'最近军情':'上次军情已过期'} · ${localTime(info.reportAt)}</p>`:''}
      ${info.blockadedUntil>world.now?'<p>粮道封锁中</p>':''}
      ${info.doctrine?`<p><b>${esc(info.doctrine)}</b> · ${esc(info.doctrineText||'')}</p>`:''}${defense}
      <details class="order-guide"><summary>军令说明</summary>${options.map(o=>'<p><b>'+esc(o.label)+'</b> · '+esc(o.description)+'</p>').join('')}</details>
      ${renderRehearsal(state,ui)}</div></details></section>`;

}
export function queues(state) {
  const w=state.world;
  const entries=w.armies.flatMap((a,i)=>a.busy?[{name:getTeam(state.roster,i).name,task:actionNames[a.busy.type]||'执行军令',at:a.busy.at,target:w.tiles[a.busy.tile]?.name,combat:['march','siege','defend'].includes(a.busy.type)}]:[]);
  if(w.construction) entries.push({name:'营造司',task:'升级',target:BUILDINGS[w.construction.building]?.name,at:w.construction.at});
  if(w.invasion) entries.push({name:'敌军来袭',task:'进攻',target:w.tiles[w.invasion.tile]?.name,at:w.invasion.at});
  entries.sort((a,b)=>a.at-b.at);
  const arrivals=w.reports.filter(r=>r.orders?.length).slice(0,3);
  const letters=arrivals.map(r=>{
    const status=r.battle?'交战战报':'军令回报';
    return `<button class="report-row" data-act="open-order-report" data-id="${r.id}"><strong>${esc(r.title)}</strong><small>${status} · ${localTime(r.at)}${r.orderUnread?' · 未读':''}</small></button>`;
  }).join('');
  return `<section class="panel queue"><div class="section-title"><h3>${icon('clock',18)} 执行中</h3><span>${entries.length} 项</span></div>
    ${entries.length?entries.map(x=>`<div class="queue-entry"><span><b>${esc(x.name)}</b> · ${esc(x.task)} ${esc(x.target||'')}</span>${countdown(x.at,w.now)}</div>`).join(''):'<p class="muted">暂无执行中的军令。</p>'}
    ${entries.some(x=>x.combat)?'<p>接敌后会送来战报。目标归属若有变化，可在此查阅军令回报。</p>':''}
    ${letters?'<h3>最近回报</h3>'+letters:''}</section>`;
}
export function renderMap(state,ui,alerts='') {
  const detail=ui.fieldPanel==='preview' && ui.orderPreview?renderOrderPreview(state,ui.orderPreview):ui.fieldPanel==='tile'?tilePanel(state,ui):'';
  return renderBattlefield(state,ui,detail,ui.fieldPanel==='orders'?queues(state):'',alerts);
}
export function renderCity(state,ui) {
  const w=state.world;
  const military=ui.cityPage==='military'?`<div class="city-columns"><section class="panel"><h2>征募兵员</h2>${armySelector(state,ui)}
    <p class="muted">当前兵力 ${count(w.armies[ui.team].troops)} / ${count(w.armies[ui.team].capacity)}</p>
    ${optionsFor(state,{team:ui.team})}</section>${queues(state)}</div>`:'';
  return renderCityLedger(state,ui,military);
}
export {renderReportBook as renderReports} from '../reports/report-book.js';
