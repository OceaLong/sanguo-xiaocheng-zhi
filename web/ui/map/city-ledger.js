import {BUILDINGS,TERRAIN,buildingPlan,commandOptions,levyDuration,levyTerms,productionSources,storage} from '../../domain/campaign/world.js';
import {count,esc,icon,resourceNames,spanTime} from '../view.js';

import {cityOverview} from './city-overview.js';

const pages={overview:'府城',build:'城建',economy:'经济',lands:'领地',military:'军务'};
const resources=['grain','wood','iron'];
const siteNames={farm:'田垄与谷仓',works:'炉窑与工棚',barracks:'营帐与瞭望楼'};
function siteModel(key,described=false){
  return `<span class="city-site site-${key}" ${described?'role="img" aria-label="'+siteNames[key]+'"':'aria-hidden="true"'}></span>`;
}
const distanceToHome=(world,tile)=>Math.abs(tile.x-world.tiles[world.home].x)+Math.abs(tile.y-world.tiles[world.home].y);
const timer=(end,now)=>`<time data-until="${end}">${spanTime(end-now)}</time>`;

export function heldTerritories(world,ui) {
  const type=ui.cityType||'all',band=ui.cityDistance||'all';
  const rows=world.tiles.filter(t=>t.owner==='player').map(tile=>({tile,distance:distanceToHome(world,tile)})).filter(({tile,distance})=>
    (type==='all'||type===tile.kind||type===tile.terrain||type===tile.product) &&
    (!Number(ui.cityLevel)||tile.level===Number(ui.cityLevel)) &&
    (band==='all'||(band==='near' && distance<=1)||(band==='mid' && distance>=2 && distance<=3)||(band==='far' && distance>=4)));
  return rows.sort((a,b)=>{
    const diff=ui.citySort==='far'?b.distance-a.distance:ui.citySort==='level'?b.tile.level-a.tile.level:
      ui.citySort==='yield'?b.tile.yield-a.tile.yield:a.distance-b.distance;
    return diff||a.tile.id-b.tile.id;
  });
}

function economicEffects(w,key,level){
  if(key==='barracks'){
    const terms=levyTerms(level),current=levyTerms(w.buildings.barracks);
    return [['每军兵额',count(w.armies[0].capacity+terms.capacityBonus-current.capacityBonus)],['单次征兵上限',count(terms.batch)],['征 200 兵用时',spanTime(levyDuration(w,level,200))]];
  }
  const planned={...w,buildings:{...w.buildings,[key]:level}};
  const contribution=productionSources(planned).buildings,caps=storage(planned);
  return (key==='farm'?['grain']:['wood','iron']).flatMap(r=>[[resourceNames[r]+'时产','+'+count(contribution[r])],[resourceNames[r]+'仓容',count(caps[r])]]);
}
function buildScreen(state,ui) {
  const w=state.world,key=Object.hasOwn(BUILDINGS,ui.cityBuilding)?ui.cityBuilding:'farm';
  const current=w.buildings[key],tier=ui.cityTier||Math.min(5,current+1),plan=buildingPlan(w,key,tier);
  const next=tier===current+1,complete=tier<=current;
  const q=commandOptions(state,{building:key})[0];
  const rows=Object.entries(BUILDINGS).map(([k,b])=>`<div class="city-branch"><label class="city-building-name" for="city-${k}-${Math.min(5,w.buildings[k]+1)}">${siteModel(k)}<b>${b.name}</b></label><div class="tier-track">${[1,2,3,4,5].map(l=>{
    const done=l<=w.buildings[k],active=w.construction?.building===k && l===w.buildings[k]+1;
    return `<button id="city-${k}-${l}" data-act="city-tier" data-building="${k}" data-level="${l}" aria-pressed="${key===k && tier===l}" aria-label="${b.name} ${l} 级${done?'，已建成':active?'，施工中':''}" class="${done?'built':''} ${active?'running':''}">${l}</button>`;
  }).join('')}</div></div>`).join('');
  const wanted=plan.requirements.map(r=>`<span class="${w.buildings[r.building]>=r.level?'met':'unmet'}">${w.buildings[r.building]>=r.level?'✓':'○'} ${BUILDINGS[r.building].name} ${r.level}级</span>`).join('');
  const effects=economicEffects(w,key,tier);
  const previous=tier>1?economicEffects(w,key,tier-1):null;
  const effectsView=effects.map(([name,val],i)=>`<div><small>${name}</small><b>${previous?'<i>'+esc(previous[i][1])+' → </i>':''}${esc(val)}</b></div>`).join('');
  const gated=complete?'该级已建成':!next?'须先完成前一级':q.reason;
  if(ui.nativeScene){
    const controls=Object.entries(BUILDINGS).map(([id,branch])=>
      `<button data-act="city-tier" data-building="${id}" data-level="${Math.min(5,w.buildings[id]+1)}" aria-pressed="${id===key}">${branch.name}</button>`).join('');
    const tiers=[1,2,3,4,5].map(l=>
      `<button data-act="city-tier" data-building="${key}" data-level="${l}" aria-pressed="${l===tier}">${l} 级</button>`).join('');
    const actual=economicEffects(w,key,current);
    const comparison=effects.map(([name,val],i)=>`<tr><th>${name}</th><td>${actual[i][1]}</td><td>${val}</td></tr>`).join('');
    const levels=[1,2,3,4,5].map(l=>{
      const spec=buildingPlan(w,key,l);
      return `<tr><th>${l} 级</th><td>${count(spec.cost.wood)}</td><td>${count(spec.cost.iron)}</td><td>${spanTime(spec.duration)}</td><td>${economicEffects(w,key,l)[0][1]}</td></tr>`;
    }).join('');
    return `<h2>${BUILDINGS[key].name} · 现为 ${current} 级</h2>${controls}<h3>查看等级</h3>${tiers}
      <table><thead><tr><th>设施效果</th><th>当前 ${current} 级</th><th>所选 ${tier} 级</th></tr></thead><tbody>${comparison}</tbody></table>
      ${wanted?'<p>前置　'+wanted+'</p>':''}<p>${complete?'该级已建成':`木材 ${count(plan.cost.wood)}　生铁 ${count(plan.cost.iron)}　用时 ${spanTime(plan.duration)}`}</p>
      <button data-act="order" data-type="upgrade" data-params="${esc(JSON.stringify({building:key,level:tier}))}" ${next&&q.ok?'':'disabled'}>${next&&q.ok?'扩建'+BUILDINGS[key].name:esc(gated)}</button>
      ${w.construction?'<p>'+BUILDINGS[w.construction.building].name+'施工中 · '+timer(w.construction.at,w.now)+'</p>':''}
      <details><summary>各级消耗与效果</summary><table><thead><tr><th>等级</th><th>木材</th><th>生铁</th><th>工时</th><th>${effects[0][0]}</th></tr></thead><tbody>${levels}</tbody></table></details>`;
  }
  return `<div class="city-columns"><section class="panel city-tree"><h2>营建次第</h2>${rows}
    <p class="city-work">${icon('clock',15)} ${w.construction?BUILDINGS[w.construction.building].name+'施工中 · '+timer(w.construction.at,w.now):'工匠待命 · 一处施工位'}</p></section>
    <section class="panel build-detail"><div class="selected-building"><div class="city-model-card"><h2>${BUILDINGS[key].name} <small>${tier}级</small></h2>${siteModel(key,true)}</div><div class="city-effect">${effectsView}</div></div>
    ${wanted?`<div class="city-conditions"><b>前置</b>${wanted}</div>`:''}
    <div class="build-order">${complete?'':`<p class="build-bill">木材 ${count(plan.cost.wood)}　生铁 ${count(plan.cost.iron)}　·　${spanTime(plan.duration)}</p>`}
    <button class="btn primary" data-act="order" data-type="upgrade" data-params="${esc(JSON.stringify({building:key,level:tier}))}" ${next && q.ok?'':'disabled'}>${next && q.ok?'扩建'+BUILDINGS[key].name:esc(gated)}</button></div></section></div>`;
}

function economy(w) {
  const rates=productionSources(w),caps=storage(w);
  return `<section class="panel city-economy"><table><thead><tr><th>资源</th><th>库存 / 仓容</th><th>城建时产</th><th>领地时产</th><th>合计 / 时</th><th>距满仓</th></tr></thead><tbody>${resources.map(key=>{
    const missing=Math.max(0,caps[key]-w.resources[key]);
    const wait=Math.ceil((missing*3600000-w.fractions[key])/rates.total[key]);
    return `<tr><th>${icon(key,17)} ${resourceNames[key]}</th><td><b data-stat="${key}">${count(w.resources[key])}</b> / ${count(caps[key])}</td><td>+${count(rates.buildings[key])}</td><td>+${count(rates.territory[key])}</td><td><b>+${count(rates.total[key])}</b></td><td>${missing?timer(w.now+wait,w.now):'已满仓'}</td></tr>`;
  }).join('')}</tbody></table><p>距满仓按当前领地、建筑和库存计算。</p></section>`;
}

function filterMenu(label,action,options,active){
  return `<label>${label}<select data-act="city-filter" data-filter="${action}">${options.map(([key,text])=>`<option value="${key}" ${String(active)===String(key)?'selected':''}>${text}</option>`).join('')}</select></label>`;
}
function lands(w,ui){
  const list=heldTerritories(w,ui),owned=w.tiles.filter(t=>t.owner==='player').length;
  return `<section class="panel city-lands"><div class="city-filters">
    ${filterMenu('类型','cityType',[['all','全部'],['land','全部土地'],...Object.entries(TERRAIN),...resources.map(k=>[k,resourceNames[k]+'产地'])],ui.cityType||'all')}
    ${filterMenu('地级','cityLevel',[['0','全部'],...[1,2,3,4,5].map(n=>[n,n+'级'])],ui.cityLevel||'0')}
    ${filterMenu('距本营','cityDistance',[['all','全部'],['near','0–1格'],['mid','2–3格'],['far','4格以上']],ui.cityDistance||'all')}
    ${filterMenu('排序','citySort',[['near','由近到远'],['far','由远到近'],['level','地级优先'],['yield','时产优先']],ui.citySort||'near')}</div>
    <div class="city-list-count">已持有 ${owned} 处 · 当前显示 ${list.length} 处</div>
    ${list.length?list.map(({tile:t,distance})=>`<button class="held-land" data-act="city-jump" data-id="${t.id}" aria-label="${esc(t.name)}，定位舆图"><span><b>${esc(t.name)}</b><small>${TERRAIN[t.terrain]} · ${t.level}级</small></span><span>${resourceNames[t.product]} +${count(t.yield)}/时</span><span>${distance}格</span><span class="land-coordinates">(${t.x}, ${t.y})　↗</span></button>`).join(''):'<p>当前筛选下没有领地。</p>'}
  </section>`;
}
export function renderCityLedger(state,ui,military=''){
  const w=state.world,page=Object.hasOwn(pages,ui.cityPage)?ui.cityPage:'build';
  const body=page==='overview'?cityOverview(state):page==='build'?buildScreen(state,ui):page==='economy'?economy(w):page==='lands'?lands(w,ui):military;
  return `<div class="city-ledger-head"><header class="page-title city-title"><div class="eyebrow">${esc(w.tiles[w.home].name)} · 内政</div><h1>城务营建</h1></header><div class="city-page-tabs" aria-label="城务分类">${Object.entries(pages).map(([id,label])=>`<button data-act="city-page" data-page="${id}" aria-pressed="${page===id}">${label}</button>`).join('')}</div></div>${body}`;
}
export function handleCity(ctx,action,el){
  const {ui}=ctx,d=el.dataset;
  switch(action){
    case 'city-page': if(Object.hasOwn(pages,d.page))ui.cityPage=d.page;break;
    case 'city-company':
      if(ctx.state.world.armies[Number(d.id)]){ui.team=Number(d.id);ui.cityPage='military';}
      break;
    case 'city-tier':
      if(!Object.hasOwn(BUILDINGS,d.building)||![1,2,3,4,5].includes(Number(d.level)))return true;
      ui.cityBuilding=d.building;ui.cityTier=Number(d.level);break;
    case 'city-filter':
      if(['cityType','cityLevel','cityDistance','citySort'].includes(d.filter))ui[d.filter]=el.value;
      break;
    case 'city-jump': {
      const tile=ctx.state.world.tiles[Number(d.id)];
      if(!tile || tile.owner!=='player')return true;
      Object.assign(ui,{tab:'map',tile:tile.id,focusTile:tile.id,fieldPanel:'tile',resetDrawer:true,rehearsal:null,orderPreview:null,dialog:null});
      break;
    }
    default:return false;
  }
  ctx.render();return true;
}
