import {officerPainting} from './officer-art.js';
import {GENERALS, STYLES, divisionStrength} from '../../domain/officers/roster.js';
import {positionNames} from './formation-view.js';
import {esc} from '../view.js';

export const galleryFactions=['魏','蜀','吴','汉','群','川陵'];
const teamNumbers=['一','二'];

function assignment(state) {
  const positions=new Map();
  state.roster.teams.forEach((ids,team)=>{
    const troops=divisionStrength(state.roster,team,state.world.armies[team].troops);
    ids.forEach((id,slot)=>{
      if(id)positions.set(id,{team:teamNumbers[team],position:positionNames[slot],troops:troops[slot]});
    });
  });
  return positions;
}

function galleryCard(g,card,assigned,index) {
  const deployment=assigned?'第'+assigned.team+'军 · '+assigned.position:card?'未编队':g.id==='shendu'?'可招入':'待寻访';
  const service=assigned?assigned.troops+' 兵':STYLES[g.style];
  return `<button class="muster-entry" data-act="m-inspect" data-id="${g.id}" data-faction="${g.faction}" aria-label="查看${g.name}详情，${g.stars}星，${deployment}">
    <img class="gallery-painting" data-officer="${g.id}" src="${officerPainting(g.id)}" alt="" loading="${index<6?'eager':'lazy'}" decoding="async">
    <span class="gallery-rank">${g.faction}</span><span class="gallery-level">${card?'Lv.'+(card.level??1):'统御 '+g.cost}</span>
    <span class="gallery-caption"><span class="gallery-name"><strong>${g.name}</strong><i aria-label="${g.stars} 星">${'★'.repeat(g.stars)}</i></span>
    <span class="gallery-command"><span>${deployment}</span><b>${service}</b></span></span></button>`;
}

export function officerGallery(ctx,listFilter) {
  const {roster}=ctx.state,{ui}=ctx;
  const all=ui.musterAll===true,query=(ui.musterQuery||'').toLowerCase(),positions=assignment(ctx.state);
  const generals=Object.values(GENERALS).filter(g=>(all||roster.owned[g.id])
    && (!ui.musterFaction||g.faction===ui.musterFaction)
    && (!ui.musterRole||g.role===ui.musterRole)
    && (!ui.musterStars||String(g.stars)===ui.musterStars)
    && (!ui.musterPosted||positions.has(g.id))
    && (!query||[g.name,g.id,g.signature,g.role,STYLES[g.style]].some(value=>value.toLowerCase().includes(query))));
  const roles=[...new Set(Object.values(GENERALS).map(g=>g.role))];
  const entries=generals.map((g,index)=>galleryCard(g,roster.owned[g.id],positions.get(g.id),index));
  return `<section class="officer-gallery" aria-label="武将图鉴">
    <header class="gallery-bar"><button class="btn gallery-return" data-act="m-section" data-section="formation" aria-label="返回军府">‹ 军府</button>
      <h2>武将图鉴</h2><div class="gallery-scope"><button class="btn" data-act="m-catalog" data-filter="owned" aria-pressed="${!all}">在营 ${Object.keys(roster.owned).length}</button>
      <button class="btn" data-act="m-catalog" data-filter="all" aria-pressed="${all}">全录 ${Object.keys(GENERALS).length}</button></div>
      <form data-officer-search class="gallery-search"><input aria-label="检索武将" name="query" type="search" maxlength="80" placeholder="武将名／固有战法" value="${esc(ui.musterQuery||'')}">
      <button class="btn" type="submit">搜索</button></form></header>
    <div class="gallery-tools"><div class="gallery-factions" aria-label="按阵营浏览">${['',...galleryFactions].map(f=>`<button class="btn" data-act="m-gallery-faction" data-faction="${f}" aria-pressed="${(ui.musterFaction||'')===f}">${f||'全阵营'}</button>`).join('')}</div>
      <button class="btn gallery-posted" data-act="m-gallery-posted" aria-pressed="${Boolean(ui.musterPosted)}">已编队</button>
      <details class="gallery-filters" ${ui.musterGalleryFilters?'open':''}><summary data-act="m-gallery-options" aria-expanded="${Boolean(ui.musterGalleryFilters)}">筛选</summary><div>${listFilter(ui,'musterRole','定位',roles)}${listFilter(ui,'musterStars','星级',['1','2','3','4','5'])}
       <button class="btn" data-act="m-gallery-clear">重置筛选</button></div></details><small class="gallery-count" role="status">${entries.length} 名</small></div>
    ${entries.length?`<div class="muster-library" tabindex="0" aria-label="武将卡牌，左右滑动">${entries.join('')}</div>`:`<div class="gallery-empty"><p>没有符合条件的武将</p><button class="btn" data-act="m-gallery-clear">重置筛选</button></div>`}
    </section>`;
}

export function paintingRoom(ctx,g) {
  const card=ctx.state.roster.owned[g.id],posted=assignment(ctx.state).get(g.id);
  return `<section class="painting-room ${ctx.ui.musterZoomed?'painting-close':''}" role="dialog" aria-modal="true" aria-label="${g.name}原画">
    <div class="painting-vista" aria-hidden="true" style="background-image:url('${officerPainting(g.id)}')"></div>
    <div class="painting-stage"><img src="${officerPainting(g.id)}" alt="${g.name}原创人物全身像"></div>
    <div class="painting-info"><div><span>${g.faction} · ${STYLES[g.style]} · ${g.role}</span><h2>${g.name}</h2><div class="officer-stars" aria-label="${g.stars} 星">${'★'.repeat(g.stars)}</div></div>
      <div class="painting-facts"><small>固有战法</small><b>${g.signature}</b>
      ${card?`<small>本季</small><b>Lv.${card.level??1} · ${posted?'第'+posted.team+'军 '+posted.position+' · '+posted.troops+' 兵':'在营候命'}</b>`:`<small>${g.id==='shendu'?'待招入':'待寻访'}</small>`}</div>
      <div class="painting-actions"><button class="btn" data-act="m-paint-zoom" aria-pressed="${Boolean(ctx.ui.musterZoomed)}">${ctx.ui.musterZoomed?'看全幅':'看近景'}</button>
      <button class="btn" data-act="m-life" data-id="${g.id}">列传</button>
      <button class="btn" data-act="m-close-inspection">返回</button></div></div>
    </section>`;
}
