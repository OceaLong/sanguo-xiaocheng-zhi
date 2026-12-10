import {GENERALS,TACTICS,EFFECTS,STYLES} from '../../domain/officers/roster.js';
import {canUseTacticSlot,effectiveAttributes} from '../../domain/officers/advancement.js';
import {resourceNames,count,esc} from '../view.js';

const targetNames={enemy:'敌军',self:'本部',friendly:'友军',wall:'城防'};
const targetedEffects={
  enemy:'mark charge siege flank vanguard foresight cleave engine pin fire volley riposte pursuit breach fan caltrops ambush pincer outnumbered adapt laststand'.split(' '),
  self:'flank vanguard riposte pursuit challenge ambush pincer holdfast adapt massed laststand'.split(' '),
  friendly:'mark guard heal rally foresight signal supply cover breach triage challenge rescue holdfast barrier accord exploit laststand'.split(' '),
  wall:'siege engine cleave sap'.split(' '),
};
function targets(t) {
  return Object.keys(targetNames).filter(key=>targetedEffects[key].includes(t.effect));
}
function suggested(t) {
  return t.styles.map(s=>STYLES[s]).join('／');
}
const mechanisms=[...new Set(Object.values(TACTICS).map(t=>t.mechanic))];

function equipment(state,t,selectedKey) {
  const options=[],wearers=[];
  for(const [id,card] of Object.entries(state.roster.owned)){
    const g=GENERALS[id],team=state.roster.teams.findIndex(ids=>ids.includes(id));
    const busy=Boolean(state.world.armies[team]?.busy);
    for(const slot of [0,1]){
      const current=TACTICS[card.tactics[slot]],key=id+':'+slot,label=g.name+' · 第'+(slot+1)+'格';
      const locked=!canUseTacticSlot(card,slot);
      if(!locked && current===t)wearers.push(label);
      const repeated=canUseTacticSlot(card,1-slot) && card.tactics[1-slot]===t.id;
      const reason=locked?'待觉醒':busy?'出征中':repeated?'另一格已装':current===t?'已装此法':'';
      options.push({id,slot,key,current,reason,label});
    }
  }
  const usable=options.filter(o=>!o.reason);
  const selected=options.find(o=>o.key===selectedKey) || usable.find(o=>!o.current) || usable[0];
  const rows=options.map(o=>`<option value="${o.key}" ${o===selected?'selected':''} ${o.reason?'disabled':''}>${o.label} · ${o.reason||o.current?.name||'空位'}</option>`);
  return `<div class="manual-equip"><h4>装备到武将</h4><p class="muster-help">已装备　${wearers.join('、')||'无人'}</p>
    <div class="muster-toolbar"><label class="muster-select">武将与战法位<select data-act="m-manual-slot" ${selected?'':'disabled'}>${rows.join('')}</select></label>
    <button class="btn primary" data-act="m-apply-manual" data-id="${selected?.id||''}" data-slot="${selected?.slot??''}" ${!selected||selected.reason?'disabled':''}>${selected?.reason|| (selected?.current?'替换 '+selected.current.name:'装备此法')}</button></div></div>`;
}

function manualDetail(ctx,t) {
  const {roster}=ctx.state,known=roster.learned.includes(t.id);
  return `<section class="panel muster-section manual-shelf"><div class="muster-head"><h2>${t.name}</h2><button class="btn" data-act="m-close-inspection">返回战法库</button></div>
    <div class="muster-toolbar"><b>${t.mechanic}</b><span>作用对象　${targets(t).map(key=>targetNames[key]).join('／')}</span></div>
    <dl class="manual-data"><div><dt>发动条件</dt><dd>${t.trigger}</dd></div><div><dt>战斗效果</dt><dd>${EFFECTS[t.effect]}</dd></div>
    <div><dt>发动率</dt><dd>本部出手时独立判定 36%，按固有战法强度的 75% 结算。</dd></div>
    <div><dt>兵种适配</dt><dd>推荐${suggested(t)}，骑、盾、弓均可装备。</dd></div></dl>
    ${known?equipment(ctx.state,t,ctx.ui.manualSlot):`<div class="muster-head"><b>研习点 ${roster.insight} ／ 需要 ${t.cost}</b>
    <button class="btn primary" data-act="m-learn" data-id="${t.id}" ${roster.insight<t.cost?'disabled':''}>研习 · ${t.cost} 点</button></div>
    <p class="muster-help">首次占地与巡边可得研习点。掌握后可给多位武将装备。</p>`}</section>`;
}

export function officerTacticDetail(ctx,g,slot) {
  const card=ctx.state.roster.owned[g.id];
  const signature=slot===-1;
  const t=signature?{name:g.signature,effect:g.effect}:TACTICS[card?.tactics[slot]];
  if(!t)return '';
  const chance=signature?(effectiveAttributes(g,card).signatureChance*100).toFixed(1)+'%':'36%';
  const team=ctx.state.roster.teams.findIndex(ids=>ids.includes(g.id));
  const busy=Boolean(ctx.state.world.armies[team]?.busy);
  return `<section class="panel muster-section tactic-detail"><div class="muster-head"><h2>${t.name}</h2>
    <button class="btn" data-act="m-close-inspection">返回武将详情</button></div>
    <p>${g.name} · ${signature?'固有战法':'选装战法'+(slot+1)}</p>
    <table><thead><tr><th>发动率</th><th>作用对象</th><th>效果强度</th></tr></thead><tbody><tr>
    <td>${chance}</td><td>${targets(t).map(key=>targetNames[key]).join('／')}</td><td>${signature?'100%':'75%'}</td></tr></tbody></table>
    <h3>发动条件</h3><p>${signature?'本部行动时判定。担任主将时，首回合固有战法必定发动，其后按通常发动率判定。':t.trigger+'。本部出手时独立判定。'}</p>
    <h3>战斗效果</h3><p>${EFFECTS[t.effect]}</p>
    <p>${signature?'通常发动率受基础统率与已分配的智略点影响。':'骑军、盾军、弓军均可装备。同一武将的两个选装位不能装备相同战法。'}</p>
    ${!signature?`<button class="btn" data-act="m-clear-officer-tactic" data-id="${g.id}" data-slot="${slot}" ${busy?'disabled':''}>${busy?'归营后可卸下':'卸下此战法'}</button>`:''}</section>`;
}

export function manualLibrary(ctx,listFilter) {
  const {ui}=ctx,{roster}=ctx.state,selected=TACTICS[ui.musterManual];
  if(selected)return manualDetail(ctx,selected);
  const query=(ui.manualQuery||'').trim();
  const filtered=Object.values(TACTICS).filter(t=>
    (!ui.manualMechanic || t.mechanic===ui.manualMechanic) && (!ui.manualSuitable || t.styles.includes(ui.manualSuitable)) &&
    (!ui.manualTarget || targets(t).includes(ui.manualTarget)) && (!query || [t.name,t.mechanic,t.trigger,EFFECTS[t.effect],
      ...targets(t).map(key=>targetNames[key]),suggested(t)].some(text=>text.includes(query))));
  const entries=filtered.map(t=>`<button class="manual-row" data-act="m-manual" data-id="${t.id}"><span><strong>${t.name}</strong>
    <small>${t.mechanic} · 推荐${suggested(t)}</small><span>${t.trigger}</span></span><b>${roster.learned.includes(t.id)?'已掌握':t.cost+' 点'}</b></button>`);
  return `<section class="panel muster-section manual-shelf"><div class="muster-head"><h3>战法库</h3><b>研习点 ${roster.insight}</b></div>
    <form class="manual-find" data-manual-search role="search"><input name="query" type="search" maxlength="80" value="${esc(query)}" placeholder="战法名称、触发条件或效果" aria-label="检索战法"><button type="submit" class="btn">检索</button></form>
    <div class="muster-toolbar">${listFilter(ui,'manualMechanic','战法机制',mechanisms)}${listFilter(ui,'manualSuitable','推荐兵种',Object.keys(STYLES),STYLES)}
    ${listFilter(ui,'manualTarget','作用对象',Object.keys(targetNames),targetNames)}
    <button class="btn" data-act="m-reset-manuals">清除筛选</button><small>${entries.length} 卷</small></div>
    ${entries.length?'<div class="manual-library">'+entries.join('')+'</div>':'<p class="muster-help">没有符合条件的战法，可清除筛选后重新查找。</p>'}</section>`;
}

export function eligibleReceivers(state,material) {
  return Object.entries(state.roster.owned).filter(([id,card])=>{
    const team=state.roster.teams.findIndex(ids=>ids.includes(id));
    return id!==material.id && !canUseTacticSlot(card,1) && GENERALS[id].stars<=material.stars && !state.world.armies[team]?.busy;
  }).map(([id])=>GENERALS[id]);
}

const supplyPaintings={
  grain:'./art/supply-grain.webp', wood:'./art/supply-wood.webp', iron:'./art/supply-iron.webp',
  tickets:'./art/supply-tickets.webp', insight:'./art/supply-insight.webp'
};
export function stores(ctx) {
  const {roster,world}=ctx.state;
  const rows=[
    ['grain',count(world.resources.grain),'征兵、出征与巡边','city','前往城务'],
    ['wood',count(world.resources.wood),'营建、攻城器械','city','前往城务'],
    ['iron',count(world.resources.iron),'营建与征兵','city','前往城务'],
    ['tickets',count(roster.tickets),'寻访一人耗 1 令','recruit','前往访贤'],
    ['insight',count(roster.insight),'研习后全军可装配','manuals','前往战法库'],
  ].map(([id,amount,uses,page,link])=>`<div class="store-row"><div class="store-bin-top"><img class="supply-still" src="${supplyPaintings[id]}" alt="" decoding="async"><b ${id==='insight'?'':'data-stat="'+id+'"'}>${amount}</b></div><strong>${resourceNames[id]||'研习点'}</strong><span>${uses}</span>
    <button class="btn" ${page==='manuals'?'data-act="m-section" data-section="manuals"':'data-act="nav" data-tab="'+page+'"'}>${link}</button></div>`);
  const cards=Object.entries(roster.owned).filter(([,card])=>card.copies>0).map(([id,card])=>{
    const g=GENERALS[id],targets=eligibleReceivers(ctx.state,g);
    const choices=targets.map(target=>'<option value="'+target.id+'">'+target.name+' · '+target.stars+' 星</option>').join('');
    return `<article class="store-copy"><div class="muster-line"><span class="muster-seal" data-officer="${id}" aria-hidden="true"></span><div><b>${g.name} × ${card.copies}</b><small>${g.faction} · ${g.stars} 星</small></div></div>
      <button class="btn" data-act="m-store-officer" data-id="${id}">查看本将进阶</button><label class="muster-select">作为觉醒材料
      <select data-act="m-store-receiver" data-material="${id}" ${choices?'':'disabled'}><option value="">${choices?'选择其他武将':'暂无合适武将'}</option>${choices}</select></label></article>`;
  });
  return `<section class="panel muster-section"><div class="muster-head"><h3>物资库</h3></div>
    <div class="store-stock">${rows.join('')}</div><h3>武将同名副本</h3>
    ${cards.length?'<div class="muster-grid">'+cards.join('')+'</div>':'<p class="muster-help">尚无可用副本。重复招募到同一武将时入库。</p>'}</section>`;
}
