import {GENERALS,RARITIES,RECRUIT_POOLS,STYLES} from '../../domain/officers/roster.js';
import {officerPainting} from './officer-art.js';
import {esc,icon} from '../view.js';

const historicalPools={1:'初版二十一将池',2:'二版六十将池',3:'三版固定星级池',4:'五方会盟'};

export function receiptPoolName(draw) {
  return RECRUIT_POOLS[draw.poolId]?.name || historicalPools[draw.poolVersion || 1];
}

export function drawGrade(draw) {
  const general=GENERALS[draw.id];
  return draw.poolVersion>=3 ? draw.stars+' 星' : general.stars+' 星 · 旧池'+RARITIES[draw.rarity];
}

export function drawReward(draw) {
  if(!draw.duplicate)return '新将入营';
  return draw.poolVersion>=4 ? '重逢，同名副本 +'+draw.copies : '重逢，研习 +'+draw.insight;
}

export function lastVisit(roster) {
  return roster.lastCount>0 ? roster.history.slice(-roster.lastCount) : [];
}

export function receiptLink(roster) {
  const draws=lastVisit(roster);
  if(!draws.length)return '';
  const copies=draws.reduce((sum,draw)=>sum+(draw.copies || 0),0);
  const insight=draws.reduce((sum,draw)=>sum+(draw.insight || 0),0);
  const summary=[draws.filter(draw=>!draw.duplicate).length+' 位新将'];
  if(copies)summary.push('同名副本 +'+copies);
  if(insight)summary.push('研习 +'+insight);
  return `<section class="panel muster-section" id="recruit-result"><div class="muster-head">
    <div><h3>上次来访</h3><p class="muster-help">${esc(receiptPoolName(draws[0]))} · ${summary.join(' · ')}</p></div>
    <button class="btn" data-act="m-receipt-open">重看 ${draws.length} 人</button></div></section>`;
}

function batchCard(draw,index) {
  const g=GENERALS[draw.id],stars=draw.stars??g.stars;
  return `<button class="receipt-card grade-${stars}" data-act="m-receipt-card" data-seq="${draw.seq}" style="--entry:${index}" aria-label="查看${g.name}，${drawGrade(draw)}，${drawReward(draw)}">
    <img src="${officerPainting(g.id)}" alt="" decoding="async">
    <span class="receipt-origin">${g.faction}</span>
    <span class="receipt-caption"><span aria-hidden="true" class="receipt-stars">${'★'.repeat(stars)}</span><strong>${g.name}</strong>
    <small>${drawReward(draw)}</small></span></button>`;
}

function featured(draw,draws) {
  const g=GENERALS[draw.id],stars=draw.stars??g.stars;
  const next=draws.slice(draws.indexOf(draw)+1).find(item=>item.stars===5);
  return `<div class="receipt-feature grade-${stars}">
    <div class="receipt-painting"><img src="${officerPainting(g.id)}" alt="${g.name}人物全幅" decoding="async"></div>
    <div class="receipt-profile"><p>${g.faction}　/　${STYLES[g.style]}</p><h2>${g.name}</h2>
    <span class="receipt-stars" aria-label="${drawGrade(draw)}">${'★'.repeat(stars)}</span>
    <dl><dt>固有战法</dt><dd>${g.signature}</dd><dt>招募所得</dt><dd>${drawReward(draw)}</dd></dl>
    <div class="receipt-focus-actions"><button class="btn" data-act="m-receipt-overview">查看本次结果</button>
    ${next?`<button class="btn" data-act="m-receipt-card" data-seq="${next.seq}">下一位五星</button>`:''}</div></div></div>`;
}

export function renderReceipt(roster,ui) {
  const draws=lastVisit(roster);
  if(!draws.length)return '';
  const picked=draws.find(draw=>draw.seq===ui.recruitFocus);
  const pool=receiptPoolName(draws[0]);
  const canRepeat=draws[0].poolVersion>=4 && (draws[0].poolId||'all')===(roster.recruitPool||'all');
  const range=draws.length===1?'第 '+draws[0].seq+' 招':'第 '+draws[0].seq+'–'+draws[draws.length-1].seq+' 招';
  const repeat=(n,label)=>`<button class="btn" data-act="m-draw" data-count="${n}" data-after="${roster.total}" ${roster.tickets<n?'disabled':''}>${label} · ${n} 令</button>`;
  const body=picked?featured(picked,draws):`<div class="receipt-list-scroll"><div class="receipt-gallery ${draws.length===1?'solo':''}" aria-label="本次获将">${draws.map(batchCard).join('')}</div></div>`;
  return `<main class="recruit-receipt" aria-label="访贤结果"><header class="receipt-header">
    <div><p>${esc(pool)}　/　${range}</p><h1>${picked?'人物揭晓':'本次来访'}</h1></div>
    <button class="btn" data-act="m-receipt-close">返回访贤堂</button></header>
    ${body}
    <footer class="receipt-footer"><div class="receipt-pity"><small>五星保底</small><b>至多 ${30-roster.sinceFamous} 招</b>
    <span class="pity-track" aria-hidden="true"><i style="width:${100*roster.sinceFamous/30}%"></i></span></div>
    <span class="receipt-balance">${icon('tickets',17)} 剩余 ${roster.tickets} 令</span>
    <div class="receipt-repeat">${!picked && canRepeat?repeat(1,'再访一人')+repeat(5,'再访五人'):''}</div></footer></main>`;
}

export function backFromReceipt(ui) {
  if(!ui.recruitReceipt)return false;
  if(ui.recruitFocus!=null)ui.recruitFocus=null;
  else ui.recruitReceipt=false;
  return true;
}
