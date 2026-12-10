import {officerPainting} from './officer-art.js';
import {RECRUIT_POOLS,STAR_TIERS,activeRecruitPool,poolWish} from '../../domain/officers/roster.js';

function rateLine(roster) {
  if(roster.sinceFamous>=29)return '下招必出 5 星';
  if(roster.sinceGood>=9)return '下招保底 · 4 星 95% ／ 5 星 5%';
  return '下招使用基础概率';
}

function poolMembers(pool,roster,filter) {
  const tier=STAR_TIERS.some(row=>row.stars===filter)?filter:0;
  const filters=[0,...STAR_TIERS.map(row=>row.stars)].map(stars=>
    '<button class="btn" data-act="m-pool-stars" data-tier="'+stars+'" aria-pressed="'+(stars===tier)+'">'+(stars?stars+' 星':'全部')+'</button>');
  const members=(tier?pool.tiers[tier]:pool.members).map(g=>`<div class="roll-member"><span class="muster-seal" data-officer="${g.id}" aria-hidden="true"></span>
    <span><b>${g.name}</b><small>${g.faction} · ${g.stars} 星 · ${roster.owned[g.id]?'已入营':'待寻访'}</small></span></div>`);
  return `<section id="pool-members" class="panel muster-section"><div class="muster-head"><h3>${pool.name} · 武将名录</h3>
    <button class="btn" data-act="m-pool-members">收起名录</button></div><div class="muster-toolbar">${filters.join('')}<small>${members.length} 名</small></div>
    <div class="roll-library">${members.join('')}</div></section>`;
}

export function recruitCatalog(ctx) {
  const {roster}=ctx.state,pool=activeRecruitPool(roster),wish=poolWish(roster,pool);
  const choices=Object.values(RECRUIT_POOLS).map(entry=>{
    return `<button type="button" class="roll-pool" data-act="m-pool" data-id="${entry.id}" aria-pressed="${pool.id===entry.id}">
      <img class="roll-featured" data-officer="${poolWish(roster,entry)}" src="${officerPainting(poolWish(roster,entry))}" alt="" decoding="async"><span class="roll-pool-copy">
      <b>${entry.name}</b><small>${entry.factions.join(' · ')}</small></span></button>`;
  });
  const wishes=pool.tiers[5].map(g=>`<option value="${g.id}" ${g.id===wish?'selected':''}>5 星 · ${g.faction} · ${g.name}</option>`);
  const rates=STAR_TIERS.map(row=>`<span aria-label="${row.stars} 星 ${row.percent}%"><small>${row.stars} 星</small><b>${row.percent}%</b></span>`);
  return `<section class="panel roll-board"><header class="muster-head"><h2>访贤堂</h2><b>招募令 × ${roster.tickets}</b></header>
    <div class="roll-choices" aria-label="选择招募池">${choices.join('')}</div>
    <div class="roll-order"><button class="btn roll-browse" data-act="m-pool-members" aria-expanded="${Boolean(ctx.ui.recruitMembers)}">${pool.members.length} 名武将 · 名录</button>
    <div class="muster-toolbar"><button class="btn" data-act="m-draw" data-count="1" ${roster.tickets<1?'disabled':''}>寻访一次 · 1 令</button>
    <button class="btn" data-act="m-draw" data-count="5" ${roster.tickets<5?'disabled':''}>寻访五次 · 5 令</button>
    <button class="btn primary" data-act="m-draw" data-count="10" ${roster.tickets<10?'disabled':''}>寻访十次 · 10 令</button></div></div></section>
    ${ctx.ui.recruitMembers?poolMembers(pool,roster,ctx.ui.recruitTier):''}
    <section class="panel roll-rules"><div class="muster-head"><h3>${pool.name} · 招募规则</h3><b>${rateLine(roster)}</b></div>
    <div class="roll-rates" aria-label="各星级基础概率">${rates.join('')}</div>
    <div class="muster-tiles"><div><span class="muster-label">5 星保底</span><b>至多 ${30-roster.sinceFamous} 招</b></div>
    <div><span class="muster-label">4 星及以上保底</span><b>至多 ${10-roster.sinceGood} 招</b></div>
    <div><span class="muster-label">本池心愿</span><b>${roster.wishDue?'下位 5 星必中心愿':'5 星有五成机会中心愿'}</b></div></div>
    <label class="muster-select">心愿 5 星武将<select data-act="m-wish">${wishes.join('')}</select></label>
    <p class="muster-help">各池共用招募令、两档保底与心愿必中进度。每池记住自己的心愿。重逢给 1 张同名副本，可用于本将进阶或给其他武将觉醒。</p></section>`;
}
