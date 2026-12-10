import {commandOptions,order,tileInfo,TERRAIN} from '../../domain/campaign/world.js';
import {GENERALS,FORMATIONS,divisionStrength,getTeam} from '../../domain/officers/roster.js';
import {actionNames,count,esc,resourceNames,spanTime} from '../view.js';

export const previewOrders={march:'出征',siege:'攻城',defend:'迎击'};
const threatKey=attack=>attack?[attack.actionId??'',attack.tile,attack.from,attack.at].join('/'):'';
const roles=['主将','副将一','副将二'];
const troopStyles={shield:'盾阵',archer:'弓阵',cavalry:'骑阵'};

export function openOrderPreview(state,type,tile,team){
  if(!Object.hasOwn(previewOrders,type))throw Error('该军令无需行军预览');
  const {world}=state,target=world.tiles[tile];
  const choice=commandOptions(state,{tile,team}).find(candidate=>candidate.type===type);
  if(!target || !choice?.ok)throw Error(choice?.reason||'当前无法向该地发令');
  return {type,tile,team,season:world.started,owner:target.owner,threat:type==='defend'?threatKey(world.invasion):''};
}

function currentQuote(state,draft){
  const {world}=state,target=world.tiles[draft.tile];
  const quote=commandOptions(state,{tile:draft.tile,team:draft.team}).find(item=>item.type===draft.type);
  const result=quote||{type:draft.type,cost:{},duration:0,reason:'目标状态已经改变',ok:false};
  let reason='';
  if(draft.season!==world.started || world.status!=='playing')reason='本季战事已结束';
  else if(!target || target.owner!==draft.owner)reason='目标归属已变，请重新选择';
  else if(draft.type==='defend' && (!world.invasion || threatKey(world.invasion)!==draft.threat))reason='原敌袭已结束，请重新查看军情';
  return reason?{...result,ok:false,reason}:result;
}
export function describeOrderPreview(state,draft){
  const {world:w,roster}=state,team=draft.team,info=tileInfo(state,draft.tile);
  const army=w.armies[team],troops=divisionStrength(roster,team,army.troops);
  const officers=roster.teams[team].map((id,i)=>({id,general:GENERALS[id],level:roster.owned[id]?.level||1,troops:troops[i]}));
  const home=w.tiles[w.home],tile=w.tiles[draft.tile],quote=currentQuote(state,draft);
  return {officers,quote,info,distance:Math.abs(home.x-tile.x)+Math.abs(home.y-tile.y),
    eta:w.now+quote.duration,home,army,formation:FORMATIONS[roster.formations[team]]?.name||'平列阵'};
}
export function submitOrderPreview(state,draft){
  const q=currentQuote(state,draft);
  if(!q.ok)return {ok:false,message:q.reason};
  return order(state,draft.type,{tile:draft.tile,team:draft.team});
}
const pad=n=>String(n).padStart(2,'0');
function etaText(at,now){
  const d=new Date(at),today=new Date(now),clock=[d.getHours(),d.getMinutes(),d.getSeconds()].map(pad).join(':');
  return d.toDateString()===today.toDateString()?clock:((d.getMonth()+1)+'/'+d.getDate()+' '+clock);
}
export function updatePreviewClock(root,now){
  const el=root.querySelector('[data-order-eta]');
  if(el)el.textContent=etaText(el.dataset.fixedAt?Number(el.dataset.fixedAt):now+Number(el.dataset.orderEta),now);
}
export function renderOrderPreview(state,draft,native=false){
  const {world:w,roster}=state;
  const {officers,quote:q,info,distance,eta,home,army,formation}=describeOrderPreview(state,draft);
  const defend=draft.type==='defend',label=previewOrders[draft.type],known=info.troops!=null;
  const intel=known?[count(info.troops)+' 兵',troopStyles[info.style],info.doctrine,
    info.wall!=null && info.kind==='city'?'城防 '+count(info.wall):''].filter(Boolean).join(' · '):'待侦察';
  const cost=Object.entries(q.cost).map(([key,v])=>resourceNames[key]+' '+count(v)).join(' · ');
  const inbound=defend && w.invasion?.tile===draft.tile && threatKey(w.invasion)===draft.threat?w.invasion:null;
  if(native){
    const teams=w.armies.map((a,i)=>`<button data-act="preview-team" data-id="${i}" aria-pressed="${i===draft.team}">${esc(getTeam(roster,i).name)} · ${count(a.troops)}兵</button>`).join('');
    const rows=officers.map(({general,level,troops},i)=>`<tr><th>${roles[i]}</th><td>${esc(general?.name||'空缺')}</td><td>${general?level:'—'}</td><td>${count(troops)}</td></tr>`).join('');
    return `<h2>${esc(home.name)} → ${esc(info.name)}</h2><p>${esc(TERRAIN[info.terrain])} · ${info.level} 级 · ${distance} 格</p>
      ${teams}<p>${defend?'驻守':'守军'}　${esc(intel)}${inbound?'　敌军来袭 '+count(inbound.troops):''}</p>
      <p>${esc(cost||'无粮耗')}　·　${spanTime(q.duration)}　·　${etaText(eta,w.now)} 抵达</p>
      ${q.ok?'':'<p>'+esc(q.reason)+'</p>'}<button data-act="confirm-order" ${q.ok?'':'disabled'}>确认${label}</button><button data-act="cancel-order">取消</button>
      <h3>${esc(formation)} · ${count(army.troops)} 兵</h3><table><thead><tr><th>阵位</th><th>武将</th><th>等级</th><th>领兵</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  return `<section class="order-preview" aria-label="${label}军令预览">
    <div class="order-destination"><div><small>${esc(home.name)}　→　${distance} 格</small><h2>${esc(info.name)} <span>${esc(TERRAIN[info.terrain])} · ${info.level} 级</span></h2></div><em>${label}</em></div>
    <div class="preview-team-choice" aria-label="选择下令部队">${w.armies.map((a,i)=>`<button data-act="preview-team" data-id="${i}" aria-pressed="${draft.team===i}"><b>${esc(getTeam(roster,i).name)}</b><small>${a.busy?esc(actionNames[a.busy.type]||'执行军令'):count(a.troops)+' 兵'}</small></button>`).join('')}</div>
    <div class="order-scroll"><div class="preview-lineup"><small>${esc(formation)}</small><b>实兵 ${count(army.troops)}</b></div>
    <div class="preview-officers">${officers.map(({id,general,level,troops},i)=>general?`<div class="preview-officer"><i class="preview-portrait" data-officer="${esc(id)}"><small>Lv.${level}</small></i><div><b>${esc(general.name)}</b><span class="preview-stars" aria-label="${general.stars}星">${'★'.repeat(general.stars)}</span><small>${roles[i]} · ${count(troops)}兵</small></div></div>`:`<div class="preview-officer"><small>${roles[i]}空缺</small></div>`).join('')}</div>
    <div class="order-intel"><b>${defend?'驻守':'守军'}</b><span>${esc(intel)}${inbound?' · '+esc(w.tiles[inbound.from].name)+'来袭 '+count(inbound.troops)+' 兵':''}</span></div></div>
    <dl class="preview-estimate"><div><dt>消耗</dt><dd>${esc(cost||'—')}</dd></div><div><dt>${defend?'接敌倒计时':'行军用时'}</dt><dd ${defend && q.duration?'data-until="'+eta+'"':''}>${q.duration?spanTime(q.duration):'—'}</dd></div><div><dt>${defend?'接敌时刻':'预计抵达'}</dt><dd ${q.duration?'data-order-eta="'+q.duration+'"':''} ${defend?'data-fixed-at="'+eta+'"':''}>${q.duration?etaText(eta,w.now):'—'}</dd></div></dl>
    <div class="preview-commit">${q.ok?'':`<small role="status">${esc(q.reason)}</small>`}<div><button data-act="cancel-order">取消</button><button data-act="confirm-order" ${q.ok?'':'disabled'}>确认${label}</button></div></div>
  </section>`;
}
