import {getTeam} from '../../domain/officers/roster.js';
import {invasionTitle,TERRAIN} from '../../domain/campaign/world.js';
import {actionNames,esc,icon,ownerName} from '../view.js';

const filters={all:'全境',player:'我军',enemy:'敌军',city:'城关',news:'军情'};
export function atlasEntries(state) {
  const {world,roster}=state;
  const news=new Map();
  for(const report of world.reports) {
    if(world.tiles[report.site] && !news.has(report.site))news.set(report.site,[report.title]);
  }
  world.armies.forEach((army,i)=>{
    const job=army.busy;
    if(job && world.tiles[job.tile]){
      const title=getTeam(roster,i).name+' · '+(actionNames[job.type]||'执行军令');
      news.set(job.tile,[title,...(news.get(job.tile)||[])]);
    }
  });
  const target=world.invasion?.tile;
  if(world.tiles[target])news.set(target,[...new Set([invasionTitle(world.tiles[target]),...(news.get(target)||[])])]);
  return world.tiles.map(tile=>({tile,news:news.get(tile.id)||[]}));
}
function matches({tile,news},filter){
  if(filter==='city')return tile.kind==='city';
  if(filter==='news')return news.length>0;
  return filter==='all'||tile.owner===filter;
}
function mapPin({tile,news},point,active,selected){
  const [x,y]=point,city=tile.kind==='city';
  const glow=selected?'<circle class="atlas-halo" r="30"/>':'';
  const shape=city?'<path class="atlas-fort" d="M-18 11v-19h6v5h7v-8h10v8h7v-5h6v19h-13v-7h-10v7Z"/>':'<circle class="atlas-dot" r="6"/>';
  const label=city||selected||news.length>0?`<text class="atlas-place" y="${y<100?43:-30}">${esc(tile.name)}</text>`:'';
  return `<g class="atlas-pin ${tile.owner} ${active?'':'dim'}" transform="translate(${x},${y})" data-act="tile" data-id="${tile.id}"><circle class="atlas-hit" r="30"/>${glow}${shape}${label}${news.length?'<circle class="atlas-news-dot" cx="17" cy="-13" r="5"/>':''}</g>`;
}
function atlasMap(state,ui,entries,points,regions,filter) {
  const w=state.world;
  const tiles=entries.map(entry=>`<polygon class="atlas-region ${entry.tile.owner} ${matches(entry,filter)?'':'dim'}" points="${regions[entry.tile.id]}" data-act="tile" data-id="${entry.tile.id}"/>`).join('');
  const pins=entries.map(entry=>mapPin(entry,points[entry.tile.id],matches(entry,filter),entry.tile.id===ui.tile)).join('');
  const route=(from,to,side)=>points[from]&&points[to]?`<path class="atlas-route ${side}" d="M${points[from].join(' ')}L${points[to].join(' ')}"/>`:'';
  const routes=w.armies.filter(a=>a.busy).map(a=>route(w.home,a.busy.tile,'player')).join('')+(w.invasion?route(w.invasion.from??w.enemyHome,w.invasion.tile,'enemy'):'');
  return `<div class="atlas-board"><svg viewBox="0 0 1600 900" class="atlas-map" aria-label="川陵三十地形势图"><image href="./art/campaign-relief.webp" width="1600" height="900" preserveAspectRatio="none"/>${tiles}${routes}${pins}</svg><div class="atlas-legend"><span class="player">我军</span><span class="enemy">敌军</span><span class="neutral">中立</span><span class="news">军情</span></div><span class="atlas-north" aria-hidden="true">北 ▴</span></div>`;
}
export function renderAtlas(state,ui,points,regions) {
  const entries=atlasEntries(state);
  const filter=Object.hasOwn(filters,ui.atlasFilter)?ui.atlasFilter:'all';
  const shown=entries.filter(entry=>matches(entry,filter));
  const tabs=Object.entries(filters).map(([key,label])=>`<button data-act="atlas-filter" data-filter="${key}" aria-pressed="${key===filter}">${label}</button>`).join('');
  const rows=shown.map(({tile:t,news})=>`<button class="atlas-entry ${t.owner}" data-act="tile" data-id="${t.id}"><i>${icon(t.kind==='city'?'fort':t.terrain==='mountain'?'hill':t.terrain,18)}</i><span><b>${esc(t.name)}</b><small>${esc(news[0]||ownerName(t.owner)+' · '+TERRAIN[t.terrain])}</small></span><em>${t.x},${t.y}</em>${icon('chevron',12)}</button>`).join('');
  const {width,height}=state.world;
  return `<main class="campaign-atlas"><header class="atlas-header"><span class="atlas-emblem">${icon('compass',26)}</span><div><h1>川陵形势图</h1><p>我军领地 ${entries.filter(e=>e.tile.owner==='player').length} 处　·　全境 ${entries.length} 处</p></div><button data-act="show-map">${icon('map',17)} 返回舆图</button></header><div class="atlas-body">${atlasMap(state,ui,entries,points,regions,filter)}<aside class="atlas-index"><div class="atlas-index-head"><h2>地点索引</h2><small>${shown.length} 处</small></div><div class="atlas-filters">${tabs}</div><div class="atlas-entries">${rows||'<p class="atlas-empty">当前没有可定位的军情。</p>'}</div><form class="atlas-coordinate" data-atlas-coordinate><label>横坐标<input aria-label="横坐标" placeholder="0–${width-1}" type="number" name="x" min="0" max="${width-1}" step="1" required></label><label>纵坐标<input aria-label="纵坐标" placeholder="0–${height-1}" type="number" name="y" min="0" max="${height-1}" step="1" required></label><button>定位</button></form></aside></div></main>`;
}
