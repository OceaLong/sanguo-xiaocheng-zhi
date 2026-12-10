import {firstMarchStep,renderFirstMarch} from './first-march.js';
import {renderAtlas} from './atlas.js';
import {GENERALS,getTeam} from '../../domain/officers/roster.js';
import {invasionTitle,production,seasonInfo,TERRAIN,tileInfo} from '../../domain/campaign/world.js';
import {armyRoute,fieldFormations} from './field-models.js';
import {renderFieldSprites} from './field-sprites.js';
import {actionNames,count,esc,icon,ownerName,resourceNames,spanTime} from '../view.js';

// Landmarks on the baked terrain use a 1600 × 900 frame for both rendering paths.
export const fieldPoints=[
  [177,61],[408,84],[700,61],[969,65],[1239,102],[1508,84],
  [54,260],[473,190],[847,167],[987,259],[1196,264],[1370,242],
  [430,489],[715,495],[948,420],[1197,475],[1320,444],[1446,395],
  [155,670],[466,660],[722,620],[1017,635],[1354,587],[1504,627],
  [159,825],[448,792],[688,766],[931,810],[1240,793],[1491,796]
];
const WIDTH=1600, HEIGHT=900;
const clock=(at,now)=>`<time data-until="${at}">${spanTime(at-now)}</time>`;

// A shared corner belongs to the two or four adjacent campaign squares.
// Bending the grid around landmarks preserves the same four neighbours the orders use.
const columns=6, rows=fieldPoints.length/columns;
function corner(col,row){
  const touching=[];
  for(const y of [row-1,row]){
    for(const x of [col-1,col]){
      if(x>=0 && x<columns && y>=0 && y<rows)touching.push(fieldPoints[y*columns+x]);
    }
  }
  const average=axis=>Math.round(touching.reduce((sum,point)=>sum+point[axis],0)/touching.length);
  const x=col===0?0:col===columns?WIDTH:average(0);
  const y=row===0?0:row===rows?HEIGHT:average(1);
  return [x,y].join(',');
}
const regions=fieldPoints.map((_,id)=>{
  const x=id%columns,y=Math.floor(id/columns);
  return [corner(x,y),corner(x+1,y),corner(x+1,y+1),corner(x,y+1)].join(' ');
});
function marches(state){
  const world=state.world;
  return fieldFormations(world,fieldPoints,world.now).filter(unit=>unit.route).map(unit=>{
    const {from:[x1,y1],to:[x2,y2],started,at}=unit.route;
    const angle=Math.atan2(y2-y1,x2-x1)*180/Math.PI;
    const arrowCount=Math.max(1,Math.floor(Math.hypot(x2-x1,y2-y1)/46));
    const arrows=Array.from({length:arrowCount},(_,i)=>{
      const f=(i+.5)/arrowCount;
      const x=x1+(x2-x1)*f,y=y1+(y2-y1)*f;
      return `<polygon class="march-chevron" points="-4,-3 4,0 -4,3 -2,0" transform="translate(${x} ${y}) rotate(${angle})"/>`;
    }).join('');
    const team=unit.side==='enemy'?'敌军':getTeam(state.roster,unit.company).name;
    const travel=[x1,y1,x2,y2,started,at].join(',');
    return `<g class="field-march ${unit.side}"><path d="M${x1} ${y1} L${x2} ${y2}"/>${arrows}<circle r="6" cx="${unit.point[0]}" cy="${unit.point[1]}" data-trip="${travel}"/><g class="march-tag" transform="translate(${unit.point[0]} ${unit.point[1]})" data-march-label="${travel}"><rect x="-56" y="-49" width="112" height="16" rx="2"/><text y="-37" text-anchor="middle">${esc(team)} · <tspan data-until="${at}">${spanTime(at-world.now)}</tspan></text></g></g>`;
  }).join('');
}
function draftRoute(w,ui){
  const draft=ui.fieldPanel==='preview'?ui.orderPreview:null;
  if(!draft)return '';
  const {from:[x,y],to:[tx,ty]}=armyRoute(w,fieldPoints,draft.team,draft.tile);
  return `<g class="draft-route"><line x1="${x}" y1="${y}" x2="${tx}" y2="${ty}"/><circle cx="${x}" cy="${y}" r="4"/><circle cx="${tx}" cy="${ty}" r="10"/></g>`;
}
function draftOverview(w,ui){
  const draft=ui.fieldPanel==='preview'?ui.orderPreview:null;
  if(!draft)return '';
  const home=w.tiles[w.home],target=w.tiles[draft.tile];
  if(Math.abs(target.x-home.x)+Math.abs(target.y-home.y)<2)return '';
  const {from:[x,y],to:[tx,ty]}=armyRoute(w,fieldPoints,draft.team,draft.tile);
  return `<div class="preview-inset" aria-label="全程路线：${esc(home.name)}至${esc(target.name)}"><svg viewBox="0 0 1600 900" aria-hidden="true"><image href="./art/chuanling-valley.webp" width="1600" height="900"/><rect width="1600" height="900" fill="#101b2190"/><line x1="${x}" y1="${y}" x2="${tx}" y2="${ty}" stroke="#ffe5a4" stroke-width="22"/><circle cx="${x}" cy="${y}" r="39" fill="#b9e6f5"/><circle cx="${tx}" cy="${ty}" r="44" fill="#eaa293" stroke="white" stroke-width="11"/></svg><span>${esc(home.name)} → ${esc(target.name)}</span></div>`;
}
export function updateFieldMovement(root,now){
  for(const node of root.querySelectorAll('[data-trip],[data-march-label]')){
    const [ax,ay,bx,by,start,end]=(node.dataset.trip||node.dataset.marchLabel).split(',').map(Number);
    const f=Math.max(0,Math.min(1,(now-start)/Math.max(1,end-start)));
    const x=ax+(bx-ax)*f,y=ay+(by-ay)*f;
    if(node.dataset.trip){node.setAttribute('cx',x);node.setAttribute('cy',y);}
    else node.setAttribute('transform',`translate(${x} ${y})`);
  }
}
function landscape(state,ui,guideTile){
  const w=state.world, intel=tileInfo(state,ui.tile);
  const pointButtons=w.tiles.map(t=>{
    const selected=t.id===ui.tile,[x,y]=fieldPoints[t.id];
    const capital=t.id===w.home||t.id===w.enemyHome;
    const subtitle=capital?(t.id===w.home?'本营':'敌都'):(t.kind==='city'?'关城':'');
    const name=esc(t.name);
    const showIntel=selected && (ui.fieldPanel==='tile' || capital);
    const strength=intel.troops==null?'待侦察':'守军 '+count(intel.troops);
    const line=showIntel?`<small class="pin-intel">${t.level} 级 · ${strength}</small>`:'';

    return `<button class="map-tile field-pin ${t.id===guideTile?'guide-target':''} ${t.kind} ${t.owner} ${capital?'capital':''} ${selected?'selected':''}" style="left:${100*x/WIDTH}%;top:${100*y/HEIGHT}%" data-act="tile" data-id="${t.id}" aria-pressed="${selected}" aria-label="${name}，${ownerName(t.owner)}，${TERRAIN[t.terrain]}">
      ${t.kind==='city'?`<i class="standard">${icon('fort',13)}</i>`:''}<span class="place-name">${!subtitle?'<i></i>':''}${name}${subtitle?`<small>${subtitle}</small>`:''}</span>${line}</button>`;
  }).join('');
  const polygons=w.tiles.map(t=>`<polygon class="area ${t.owner} ${ui.tile===t.id?'selected':''}" points="${regions[t.id]}" data-act="tile" data-id="${t.id}"/>`).join('');
  const [sx,sy]=fieldPoints[ui.tile];
  const selection=ui.fieldPanel==='tile'?`<g class="selected-map-landmark" pointer-events="none"><polygon points="${regions[ui.tile]}"/><ellipse cx="${sx}" cy="${sy+4}" rx="38" ry="13"/><path d="M${sx-46} ${sy+4} h12 m68 0 h12"/></g>`:'';
  const edges=w.tiles.filter(t=>t.owner!=='neutral').map(t=>`<polygon class="border-wash ${t.owner}" points="${regions[t.id]}"/>`).join('');
  return `<div class="landscape-scroll" tabindex="0" aria-label="川陵战场，可拖动查看全境"><div class="landscape-world"><div class="terrain-detail" aria-hidden="true"></div>${renderFieldSprites(w,fieldPoints)}
    <svg class="territory-lines" viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="none" aria-hidden="true"><g aria-hidden="true" class="territory-glow">${edges}</g>${polygons}${selection}${marches(state)}${draftRoute(w,ui)}</svg>
    ${pointButtons}</div></div>`;
}
function stocks(s){
  const rates=production(s.world);
  return Object.entries(resourceNames).map(([key,label])=>`<div class="field-stock ${key}"><i>${icon(key,20)}</i><span><small>${label}</small><b data-stat="${key}">${count(key==='tickets'?s.roster.tickets:s.world.resources[key])}</b></span>${rates[key]?`<em>+${count(rates[key])}/时</em>`:''}</div>`).join('');
}
function companies(s,ui){
  return s.world.armies.map((army,i)=>{
    const lead=GENERALS[s.roster.teams[i][0]],unit=getTeam(s.roster,i),job=army.busy;
    return `<button class="field-company ${ui.team===i?'chosen':''}" data-act="field-team" data-id="${i}" aria-pressed="${ui.team===i}">
      <span class="company-face" data-officer="${lead?.id||''}"></span><span class="company-lines"><b>${esc(unit.name)}</b><small>${esc(lead?.name||'将位空缺')} · ${count(army.troops)} 兵</small>
      <span class="company-status">${job?esc(actionNames[job.type]||'执行军令')+' '+clock(job.at,s.world.now):'驻营待命'}</span></span></button>`;
  }).join('');
}
function insetMap(w,selected){
  return `<svg viewBox="0 0 160 90" preserveAspectRatio="none" aria-hidden="true"><image href="./art/chuanling-valley.webp" width="160" height="90" preserveAspectRatio="none"/><rect width="160" height="90" fill="#081725" opacity=".44"/>${w.tiles.map(t=>{
    const [x,y]=fieldPoints[t.id]; const color=t.id===selected?'#fff5bc':t.owner==='player'?'#65cdff':t.owner==='enemy'?'#ff8877':'#b8c9c8';
    return `<circle cx="${x/WIDTH*160}" cy="${y/HEIGHT*90}" r="${t.id===selected?3.8:t.kind==='city'?2.5:1.3}" fill="${color}"/>`;
  }).join('')}<rect class="mini-viewport" x="0" y="0" width="160" height="90" fill="none" stroke="white" stroke-width="1.2"/></svg>`;
}
export function seasonPanel(w){
  const s=seasonInfo(w);
  return `<div class="field-brief"><h3>第 ${s.day} / ${s.totalDays} 日 · ${esc(s.title)}</h3><p>${esc(s.currentObjective)}</p>
    ${s.nextAt?`<p>${s.phase==='final'||s.phase==='legacy'?'军期剩余':'距下一阶段'}　${clock(s.nextAt,w.now)}</p>`:''}
    ${w.status==='playing' && w.nextAiAt<=w.endsAt?`<p>距敌军动员　${clock(w.nextAiAt,w.now)}</p>`:''}
    ${s.benefits.map(b=>`<div><b>${esc(b.name)} · ${b.active?'已启用':b.held?'已占领':'未占领'}</b><p>${esc(b.description)}</p></div>`).join('')}
    <button class="btn" data-act="help">查看战役指南</button></div>`;
}
const drawerTitles={tile:'地块军情',orders:'军令簿',season:'本季目标',preview:'行军预览'};
export function renderBattlefield(s,ui,detail,queue,alerts){
  if(ui.fieldPanel==='overview')return renderAtlas(s,ui,fieldPoints,regions);
  const w=s.world,t=w.tiles[ui.tile],season=seasonInfo(w),title=drawerTitles[ui.fieldPanel];
  const panel=title?({tile:detail,preview:detail,orders:queue,season:seasonPanel(w)})[ui.fieldPanel]:'';
  const tileOpen=ui.fieldPanel==='tile';
  const next=w.invasion,home=w.tiles[w.home],guide=firstMarchStep(s);
  const initialScout=w.status==='playing' && !w.tiles[13].intel && w.tiles[13].owner!=='player';
  return `<div class="field-shell ${guide?'guiding':''} ${next?'with-invasion':''} ${panel?'drawer-open':''} ${tileOpen?'tile-popover-open':''} ${ui.fieldPanel==='preview'?'preview-open':''}">${landscape(s,ui,guide?.tile)}<div class="field-shade"></div>
    <header class="field-bar"><button class="field-brand" data-act="panel" data-panel="season" aria-label="三国小城志，查看本季目标"><i class="valley-sigil" aria-hidden="true"><svg viewBox="0 0 32 36" width="28" height="32" fill="none"><path d="m3 24 7-15 5 9 6-14 8 19M6 27c7-6 15-1 19-9M9 31c5-5 12-4 16-8" stroke="currentColor" stroke-width="1.7"/></svg></i><span><strong>三国小城志</strong><small>第 ${season.day} / ${season.totalDays} 日 · ${esc(season.title)}</small></span></button>
      <div class="field-stocks">${stocks(s)}</div>${ui.hasNativeMap && w.status==='playing'?'<button class="field-guide field-mode-switch" data-act="native-field">立体舆图</button>':''}<button class="field-guide" data-act="help" aria-label="战役指南">${icon('help',19)}</button></header>
    <div class="field-side"><button class="field-mission" data-act="${next?'tile':initialScout?'tile':'panel'}" ${next?'data-id="'+next.tile+'"':initialScout?'data-id="13"':'data-panel="season"'}>
      ${icon(next?'army':'report',16)}<span>${next?invasionTitle(w.tiles[next.tile]):initialScout?'侦察麦汀':'本季目标'}</span>${icon('chevron',13)}</button>
      <section class="field-companies" aria-label="出战部队">${companies(s,ui)}</section></div>
    <aside class="field-tools"><button class="mini-region" data-act="panel" data-panel="overview" aria-label="打开川陵全境地点">${insetMap(w,ui.tile)}<span>全境形势 ${icon('compass',13)}</span></button>
      <div class="field-tool-row"><button data-act="zoom" data-step="-1" aria-label="缩小地图" ${(ui.zoom??1)<=0?'disabled':''}>−</button><button data-act="home" aria-label="定位本营">${icon('fort',16)}</button><button data-act="zoom" data-step="1" aria-label="放大地图" ${(ui.zoom??1)>=3?'disabled':''}>＋</button></div></aside>
    <div class="field-location"><span class="loc-diamond"></span><div><small>${esc(ownerName(t.owner))} · ${esc(TERRAIN[t.terrain])}　${t.level} 级</small><b>${esc(t.name)}</b></div></div>
    <div class="field-bottom-actions"><button class="march-book" data-act="panel" data-panel="orders">${icon('clock',16)} 军令簿</button><button class="field-command" data-act="tile" data-id="${t.id}">${icon('army',19)} 调遣</button></div>
    ${guide && !panel?renderFirstMarch(guide,w.now):''}${alerts?`<div class="field-alerts">${alerts}</div>`:''}${draftOverview(w,ui)}
    ${tileOpen?`<aside class="field-tile-popover" aria-label="地块军情"><div class="drawer-scroll">${detail}</div></aside>`:panel?`<aside class="field-drawer" aria-label="${title}"><header><span>${guide && ui.fieldPanel==='preview' && ui.orderPreview?.type==='march'?'初阵 2 / 3 · ':''}${esc(title)}</span><button data-act="show-map" aria-label="收起面板">${icon('close',18)}</button></header><div class="drawer-scroll">${panel}</div></aside>`:''}
    <span class="screen-reader">本营 ${esc(home.name)}</span></div>`;
}
