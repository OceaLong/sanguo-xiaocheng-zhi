import {replayStats} from '../../domain/campaign/replay-data.js';
import {count,esc} from '../view.js';

function officerTable(wave) {
  return `<div class="stat-table-scroll"><table class="stat-table"><thead><tr><th>武将</th><th>出手</th><th>直接伤害</th>${wave.hasAttribution?'<th>普攻基线</th><th>战法增伤</th>':'<th>无新招整击</th><th>发动时整击</th>'}<th>净损兵</th><th>受治疗</th></tr></thead><tbody>
    ${wave.officers.map(o=>`<tr><th><span class="stat-officer"><i data-officer="${esc(o.id)}" aria-hidden="true"></i>${esc(o.name)}</span></th>
      ${[o.attacks,o.directDamage,wave.hasAttribution?o.baseDamage:o.plainHitDamage,wave.hasAttribution?o.skillDamage:o.skillHitDamage,o.losses,o.recovered].map(n=>'<td>'+count(n)+'</td>').join('')}</tr>`).join('')}</tbody></table></div>
    <p>${wave.hasAttribution?'普攻基线按同一击、同一随机值，保留兵力、兵种、属性与阵形计算。敌方余兵先计入基线，剩余实损计为战法增伤。':'这份旧记录保存了整击伤害和发动次数，可查有无新发动战法时的出手合计。'}</p>`;
}

function skillTable(wave) {
  const rows=wave.officers.flatMap(o=>o.skills.map(s=>`<tr><th>${esc(o.name)}</th><td>${esc(s.name)}</td><td>${s.triggers?count(s.triggers)+' 次':'0 次 · 未发动'}</td>
    ${wave.hasAttribution?'<td>'+count(s.damage)+'</td><td>'+count(s.healing)+'</td>':''}</tr>`));
  return `<div class="stat-table-scroll"><table class="stat-table"><thead><tr><th>施放武将</th><th>固有 / 装备战法</th><th>发动</th>${wave.hasAttribution?'<th>实伤</th><th>救回</th>':''}</tr></thead><tbody>
    ${rows.join('')}</tbody></table></div>
    ${wave.hasAttribution?`<p>协同与叠加 · 实伤 ${count(wave.sharedDamage)}，救回 ${count(wave.sharedHealing)}。多项效果共同造成且无法分给单一战法的数值合并在此。</p>`:''}`;
}
function opponentRow(o) {
  return `<div class="stat-table-scroll"><table class="stat-table"><thead><tr><th>对阵部队</th><th>出手</th><th>对我直接损兵</th><th>本波接敌</th><th>结算余兵</th></tr></thead>
    <tbody><tr><th>对阵部队 · ${esc(o.style)}</th><td>${count(o.attacks)} 次</td><td>${count(o.damage)}</td><td>${count(o.initial)}</td><td>${count(o.remaining)}</td></tr></tbody></table></div>
    <p>我方援旗救回 ${count(o.allyRescued)} 人　对方战后救回 ${count(o.recovered)} 人。直接损兵按敌方出手时、援旗救回前的实际损失计算。</p>`;
}

export function renderReportStats(report,mode) {
  const waves=replayStats(report),skills=mode==='skills';
  if(!waves.length)return '<p class="report-message">这封军报未记录可归属到武将的逐行动统计。</p>';
  return `<div class="report-statistics"><div class="report-stat-tabs"><button class="btn" data-act="report-stat-kind" data-kind="officers" aria-pressed="${!skills}">武将</button>
    <button class="btn" data-act="report-stat-kind" data-kind="skills" aria-pressed="${skills}">战法</button></div>
    ${waves.map(wave=>`<section class="report-stat-wave"><h3>第${wave.team===0?'一':'二'}军</h3>${skills?skillTable(wave):officerTable(wave)}${opponentRow(wave.opponent)}
    <small>全队阵前损兵 ${count(wave.openingLoss)}　持续伤害 ${count(wave.ongoingDamage)}　反制伤害 ${count(wave.counterDamage)}　净歼敌 ${count(wave.opponentNetLoss)}</small></section>`).join('')}</div>`;
}
