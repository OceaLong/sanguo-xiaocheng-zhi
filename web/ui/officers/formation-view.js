import {officerPainting} from './officer-art.js';
import {GENERALS,STYLES,TACTICS,EFFECTS,FORMATIONS,ALLOCATIONS,factionCohesion} from '../../domain/officers/roster.js';
import {formatAttributeEffect} from './advancement-view.js';
import {advancementInfo,canUseTacticSlot,effectiveAttributes,ATTRIBUTES} from '../../domain/officers/advancement.js';

export const positionNames=['主将','副将一','副将二'];

function stars(n) {
  return '<span class="officer-stars" aria-label="'+n+' 星">'+'★'.repeat(n)+'</span>';
}
function portrait(id) {
  return '<img class="officer-portrait" data-officer="'+id+'" src="'+officerPainting(id)+'" alt="" decoding="async">';
}
export function formationCards(roster,team,strengths) {
  const cards=roster.teams[team].map((id,i)=>{
    const g=GENERALS[id];
    if(!g) return '<button class="division-card vacant" data-act="m-show-edit"><b>'+positionNames[i]+'</b><span>选择武将</span></button>';
    const card=roster.owned[id];
    return `<article class="division-unit"><button type="button" class="division-card" data-act="m-dossier" data-id="${g.id}" aria-label="查看${g.name}，${positionNames[i]}，${card.level??1}级，领${strengths[i]}兵">
      ${portrait(g.id)}<span class="division-ribbon">${positionNames[i]}</span>
      <span class="division-caption"><span class="division-id"><b>${g.name}</b>${stars(g.stars)}</span>
      <span class="division-stats">Lv.${card.level??1} · ${g.faction} · ${STYLES[g.style]}<strong>${strengths[i]} 兵</strong></span></span></button><button class="division-life" data-act="m-life" data-id="${id}" aria-label="阅读${g.name}列传">列传</button></article>`;
  });
  return '<div class="division-cards">'+cards.join('')+'</div>';
}

function skillSummary(card,slot) {
  if(!canUseTacticSlot(card,slot))return '待觉醒';
  return TACTICS[card.tactics[slot]]?.name || '未装备';
}
function skillDisclosure(name,condition,effect) {
  return '<details class="skill-condition"><summary>'+name+'</summary><small>'+condition+'</small><p>'+effect+'</p></details>';
}
function equippedDisclosure(card,slot) {
  const t=TACTICS[card.tactics[slot]];
  if(!t || !canUseTacticSlot(card,slot))return skillSummary(card,slot);
  return skillDisclosure(t.name,t.trigger+'。出手时独立判定 36%。',EFFECTS[t.effect]);
}
export function formationOverview(roster,team) {
  const lineup=roster.teams[team].map(id=>GENERALS[id]);
  const {count,bonus}=factionCohesion(lineup);
  const form=FORMATIONS[roster.formations?.[team]||'line'],split=ALLOCATIONS[roster.allocations?.[team]||'equal'];
  const leader=lineup[0];
  const rows=lineup.map((g,i)=>{
    if(!g) return '<tr><th>'+positionNames[i]+' · 空位</th><td>—</td><td>—</td><td>—</td></tr>';
    const card=roster.owned[g.id];
    const rate=(effectiveAttributes(g,card).signatureChance*100).toFixed(1)+'%';
    const condition=(i===0?'主将首回合必发，其后发动率 ':'行动时发动率 ')+rate+'。';
    return '<tr><th>'+g.name+'<small>'+positionNames[i]+'</small></th><td>'+skillDisclosure(g.signature,condition,EFFECTS[g.effect])+
      '</td><td>'+equippedDisclosure(card,0)+'</td><td>'+equippedDisclosure(card,1)+'</td></tr>';
  }).join('');
  return `<section class="panel formation-overview"><div class="muster-head"><h3>阵容总览</h3><button class="btn" data-act="m-close-inspection">返回队伍</button></div>
    <table class="formation-table"><thead><tr><th>武将</th><th>固有战法</th><th>选装一</th><th>选装二</th></tr></thead><tbody>${rows}</tbody></table>
    <h3>编成效果</h3><div class="formation-effects">
      <div><b>${form.name}</b><p>${form.description}</p></div>
      <div><b>同阵营 ${count} 人</b><p>攻势系数 +${bonus.toFixed(3)}。三将配齐后按人数最多的阵营结算。</p></div>
      <div><b>${split.name}</b><p>${split.shares.join('／')}，按主将、副将一、副将二分兵。</p></div>
      <div><b>${leader?STYLES[leader.style]+'领队':'主将空缺'}</b><p>主将决定全队的兵种克制和地形适性。主将首回合必发固有，其后依通常发动率。</p></div>
    </div></section>`;
}

export function officerHero(state,g) {
  const p=advancementInfo(state,g);
  const cap=p.level===50, max=cap?1:p.level*15;
  const current=cap?1:p.xp;
  const progress=cap?'满级':p.xp+' / '+max+' 经验'+(p.level>=40?' · NPC 经验已达 40 级上限':'');
  const card=state.roster.owned[g.id];
  return `<div class="dossier-hero"><div class="dossier-cover">${portrait(g.id)}<span>${g.faction}</span></div><div class="dossier-copy">
    <div class="muster-label">${STYLES[g.style]} · ${g.role} · 统御 ${g.cost}</div><h2>${g.name} ${stars(g.stars)}</h2>
    ${p.owned?`<div class="dossier-level"><b>Lv.${p.level}</b><span>${progress}</span></div>
      <progress max="${max}" value="${current}" aria-label="${g.name}经验进度"></progress>`:`<div class="muster-label">${g.id==='shendu'?'待招入':'待寻访'}</div>`}
    <div class="dossier-skills"><p><small>固有</small><b>${g.signature}</b> · ${EFFECTS[g.effect]}</p>
    ${card?`<p><small>选装一</small>${skillSummary(card,0)}　<small>选装二</small>${skillSummary(card,1)}</p>`:''}</div>
    </div></div>`;
}

export function attributeSources(state,g) {
  const p=advancementInfo(state,g);
  const lines=Object.entries(ATTRIBUTES).map(([key,row])=>'<tr><th>'+row.name+'</th><td>'+formatAttributeEffect(g,key,0)+'</td><td>+'+p.spent.level[key]+'</td><td>+'+
    p.spent.rank[key]+'</td><td>'+formatAttributeEffect(g,key,p.attributes[key])+'</td></tr>').join('');
  return `<details class="dossier-sources"><summary>属性来源</summary>
    <table class="formation-table"><thead><tr><th>属性</th><th>基础作用</th><th>等级点</th><th>进阶点</th><th>实战作用</th></tr></thead><tbody>${lines}</tbody></table>
    <p class="muster-help">原始统率 ${g.command} 决定攻势和通常固有发动率，原始速度 ${g.speed} 决定行动顺序。表内为阵型与临场战法生效前的数值。</p></details>`;
}
