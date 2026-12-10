import {GENERALS,STYLES} from '../../domain/officers/roster.js';
import {officerPainting} from '../officers/officer-art.js';
import {count,esc,icon} from '../view.js';

const officerByName=new Map(Object.values(GENERALS).map(g=>[g.name,g.id]));
const unitByName=new Map(Object.entries(STYLES).map(([id,name])=>[name,id]));
const unitPainting={shield:'./art/result-shield.webp',archer:'./art/result-archer.webp',cavalry:'./art/result-cavalry.webp'};
const knownPair=pair=>Array.isArray(pair) && pair.length===2 && pair.every(n=>Number.isSafeInteger(n)&&n>=0);

export function reportSite(world,entry){
  const recorded=world.tiles[entry.site];
  if(recorded)return recorded;
  // These locations were written into the title by the original combat logger.
  return world.tiles.find(t=>entry.title?.startsWith(t.name+' · ') ||
    entry.title===t.name+'失守' || entry.title===t.name+'守备战');
}

export function reportCoordinates(query){
  const exact=/^[（(]?\s*(\d+)\s*(?:[,，、]\s*|\s+)(\d+)\s*[)）]?$/.exec(query);
  return exact?exact.slice(1).map(Number):null;
}

export function legacyForces(r){
  const logs=r.log||[];
  const offense=logs.map(line=>/^我方出战 (\d+) 人，生还 (\d+) 人。守军 (\d+) → (\d+) 人。/.exec(line)).find(Boolean);
  const defense=logs.map(line=>/^驻军 (\d+)，援军 (\d+)，守备余兵 (\d+)。敌军出战 (\d+)，余兵 (\d+)/.exec(line)).find(Boolean);
  const defending=!!defense||!!r.garrison||/失守$|守备战$/.test(r.title);
  const lineup=(r.engagements||[]).map(e=>({name:e.snapshot?.name,officers:e.snapshot?.officers||[]}));
  if(!lineup.some(w=>w.officers.length)){
    for(const line of logs){
      const split=/分兵 ([^。]+)。/.exec(line);
      if(!split)continue;
      const officers=split[1].split('／').map(item=>({id:officerByName.get(item.replace(/\d+$/,''))})).filter(c=>c.id);
      if(officers.length)lineup.push({officers});
    }
  }
  const styleLine=logs.map(line=>/[· ](骑军|盾军|弓军)对(骑军|盾军|弓军)/.exec(line)).find(Boolean);
  const opponentStyle=r.engagements?.[0]?.snapshot?.enemy?.style??unitByName.get(styleLine?.[2]);
  const field={role:'攻方',label:defending?'敌方来军':'出征部队',ally:!defending,style:defending?opponentStyle:null,waves:defending?[]:lineup};
  const guard={role:'守方',label:defending?'当地守备':'当地驻军',ally:defending&&r.garrison?.owner==='player',style:defending?null:opponentStyle,waves:defending?lineup:[]};
  if(offense){
    field.pair=[+offense[1],+offense[2]];
    guard.pair=[+offense[3],+offense[4]];
  }else if(defense){
    field.pair=[+defense[4],+defense[5]];
    guard.pair=[+defense[1]+ +defense[2],+defense[3]];
  }
  let outcome='交战';
  if(defending)outcome=r.title?.endsWith('失守')?'失守':r.title?.endsWith('守备战')?'守住':'交战';
  else if(/ · 攻克$/.test(r.title))outcome='占领';
  else if(logs.some(line=>/^得胜 ·/.test(line)))outcome='得胜';
  else if(logs.some(line=>/^(败退|退兵|失利) ·/.test(line)))outcome='退兵';
  return {sides:[field,guard],outcome};
}

function verdict(outcome,r,sides){
  if(outcome==='失守'||outcome==='守住'){
    const detached=sides[1].ally || r.engagements?.length;
    return detached?(outcome==='守住'?'胜':'负'):(outcome==='守住'?'守胜':'攻胜');
  }
  if(['占领','诱敌得胜','破阵','得胜'].includes(outcome))return '胜';
  if(outcome==='退兵')return '负';
  return '战';
}
function strength(pair){
  if(!knownPair(pair))return '<span class="clash-strength unknown">未记全军兵数</span>';
  const [before,after]=pair,percent=before?Math.min(100,100*after/before):0;
  return `<span class="clash-strength"><small>余兵 / 出战</small><span><b>${count(after)}</b> / ${count(before)}</span></span><span class="clash-bar" aria-hidden="true"><i style="width:${percent}%"></i></span>`;
}
function officerStrip(wave){
  const officers=wave.officers.filter(c=>Object.hasOwn(GENERALS,c.id));
  if(!officers.length)return '';
  return `<span class="clash-gallery">${officers.map(c=>`<span class="clash-portrait" data-officer="${esc(c.id)}"><img src="${esc(officerPainting(c.id))}" alt="" loading="lazy" decoding="async"><b>${esc(GENERALS[c.id].name)}</b>${c.level?`<small>Lv.${esc(c.level)}</small>`:''}</span>`).join('')}</span>`;
}
function renderSide(side){
  const art=side.waves.map(officerStrip).join('');
  const recordedStyle=Object.hasOwn(STYLES,side.style);
  const label=recordedStyle?STYLES[side.style]:side.label;
  const unit=recordedStyle?`<img src="${unitPainting[side.style]}" alt="" loading="lazy" decoding="async">`:icon('army',32);
  return `<span class="clash-side ${side.ally?'is-ally':'is-rival'}"><span class="clash-side-heading"><small>${side.role}</small><b>${esc(side.label)}</b></span>${art||`<span class="clash-standard ${recordedStyle?'has-painting':''}">${unit}<b>${esc(label)}</b></span>`}${strength(side.pair)}</span>`;
}

export function battleListCard(world,r,time,recordedSides,native=false){
  const record=recordedSides?{sides:recordedSides.map(s=>({...s,waves:s.waves.map(e=>e.snapshot).filter(s=>s?.officers?.length)})),outcome:r.battle.outcome}:legacyForces(r);
  const tile=reportSite(world,r),symbol=verdict(record.outcome,r,record.sides);
  const place=tile?`<button type="button" class="clash-site" data-act="report-site" data-site="${esc(tile.id)}" aria-label="筛选${esc(tile.name)}的军报">${icon('compass',14)}<b>${esc(tile.name)}</b><span>(${tile.x}, ${tile.y})</span></button>`:'<span class="clash-no-site">地点未记</span>';
  if(native){
    const parties=record.sides.map(s=>{
      const names=s.waves.flatMap(w=>w.officers.map(o=>GENERALS[o.id]?.name)).filter(Boolean);
      const troops=knownPair(s.pair)?`　${count(s.pair[0])} → ${count(s.pair[1])}`:'';
      return esc(s.role+'　'+(names.join('、')||STYLES[s.style]||s.label)+troops);
    });
    return `<button data-act="report" data-id="${esc(r.id)}"><strong>${esc(r.title)} · ${esc(symbol)}</strong><span>${parties.join('　／　')}</span><small>${esc(time)}${r.favorite?'　已收藏':''}</small></button>${place}`;
  }
  return `<article class="clash-card"><header>${place}<time>${esc(time)}</time>${r.favorite?'<span class="clash-favorite" aria-label="已收藏">★</span>':''}</header>
    <button type="button" class="report-row clash-open" data-act="report" data-id="${esc(r.id)}" aria-label="查看${esc(r.title)}详情">
      ${renderSide(record.sides[0])}<span class="clash-outcome ${symbol==='负'?'is-loss':''}"><strong>${symbol}</strong><small>${esc(record.outcome)}</small></span>${renderSide(record.sides[1])}
    </button></article>`;
}
