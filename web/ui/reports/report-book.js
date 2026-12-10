import {FORMATIONS,GENERALS,ALLOCATIONS,STYLES,TACTICS} from '../../domain/officers/roster.js';
import {acknowledgeReport,closeResult,resultSequence,selectReport} from './result-inbox.js';
import {battleListCard,legacyForces,reportCoordinates,reportSite} from './battle-list-card.js';
import {guideBattle} from '../map/first-march.js';
import {officerPainting} from '../officers/officer-art.js';
import {seasonInfo,setReportFavorite} from '../../domain/campaign/world.js';
import {replayFrames} from '../../domain/campaign/replay-data.js';
import {createPlayback,updatePlayback} from './battle-playback.js';
import {renderReportStats} from './report-statistics.js';
import {actionNames,count,esc,icon,localTime,spanTime} from '../view.js';

const filters={all:'全部',battle:'交战',scout:'侦察',news:'军情',favorites:'收藏'};
const detailTabs={overview:'战况',lineup:'阵容',stats:'统计',replay:'战斗记录'};
function groupName(entry){
  if(entry.battle || entry.engagements?.length || entry.garrison)return 'battle';
  if(entry.title==='斥候回报')return 'scout';
  // Version 1 stored both officer engagements and garrison-only defenses as text.
  const combatLine=/^第\d+回合 · |^我方出战 \d+ 人，生还 \d+ 人。守军 |^驻军 \d+，援军 \d+，守备余兵 \d+。敌军出战 /;
  return entry.log?.some(line=>combatLine.test(line))?'battle':'news';
}
export const isBattleReport=r=>!!r && groupName(r)==='battle';
const teamTitle=e=>e.snapshot?.name || (Number.isInteger(e.team)?'第 '+(e.team+1)+' 军':'参战分队');

export function reportsMatching(w,ui){
  const query=String(ui.reportQuery||'').trim().toLowerCase();
  const coordinate=reportCoordinates(query);
  return w.reports.filter(r=>{
    const tile=reportSite(w,r);
    if(Number.isInteger(ui.reportSite) && tile?.id!==ui.reportSite)return false;
    if(ui.reportFilter==='favorites' && !r.favorite)return false;
    if(['battle','scout','news'].includes(ui.reportFilter) && groupName(r)!==ui.reportFilter)return false;
    if(!query)return true;
    if(coordinate)return tile?.x===coordinate[0] && tile?.y===coordinate[1];
    const terms=[r.title,r.text,tile?.name];
    for(const e of r.engagements||[]) {
      terms.push(teamTitle(e));
      for(const card of e.snapshot?.officers||[])terms.push(GENERALS[card.id]?.name);
    }
    return terms.join(' ').toLowerCase().includes(query);
  });
}

export function replaySegments(log=[]){
  const result=[];
  let hasRound=false,unit='';
  for(const line of log){
    const opening=/^([^ ·]+军)接战 · /.exec(line);
    if(opening){unit=opening[1];hasRound=false;}
    const round=/^(第\d+回合)/.exec(line);
    if(round){
      result.push({title:round[1],unit,lines:[line]});
      hasRound=true;
    }else{
      const title=hasRound?'战后记录':'交战记录';
      const last=result[result.length-1];
      if(last?.title===title && last.unit===unit)last.lines.push(line);
      else result.push({title,unit,lines:[line]});
    }
  }
  return result;
}
// The reading view groups actions by round. Replay frames instead contain
// individual attacks, recovery and wave boundaries, including both armies.
export function replayRecordFrameIndex(report,segmentIndex,frames){
  if(!frames.length)return -1;
  const segments=replaySegments(report.log);
  const segment=segments[Math.max(0,Math.min(Number(segmentIndex)||0,segments.length-1))];
  if(!segment)return -1;
  const wave=segment.unit?report.engagements?.find(e=>teamTitle(e)===segment.unit):report.engagements?.[0];
  if(!wave)return -1;
  const opening=frames.findIndex(f=>f.team===wave.team);
  if(opening<0)return -1;
  let end=opening;
  while(end+1<frames.length && frames[end+1].team===wave.team)end++;
  if(segment.title==='交战记录')return opening;
  if(segment.title==='战后记录')return end;
  const round=Number(/^第(\d+)回合$/.exec(segment.title)?.[1]);
  for(let i=end-1;i>opening;i--){
    if(frames[i].round===round)return i;
  }
  return -1;
}
function timestamp(w,r){
  const day=Math.min(seasonInfo(w).totalDays,Math.max(1,1+Math.floor((r.at-w.started)/86400000)));
  return '第 '+day+' 日 · '+localTime(r.at);
}
function approachLoss(e){
  const n=e?.snapshot?.deployed,divisions=e?.divisions;
  if(!Number.isSafeInteger(n) || !divisions?.length || divisions.length!==e.snapshot.officers?.length ||
     divisions.some(d=>!Number.isSafeInteger(d.initial)))return null;
  return Math.max(0,n-divisions.reduce((sum,d)=>sum+d.initial,0));
}
function sides(r) {
  const b=r.battle, incoming=b.action==='defend', waves=r.engagements||[];
  const guard=b.owner==='player'?'我军驻防':b.owner==='neutral'?'中立驻军':'敌方守军';
  const named=waves.map(teamTitle).join('、');
  return [
    {role:'攻方',label:incoming?'敌方来军':named||'我军出征',pair:b.attack,waves:incoming?[]:waves,style:incoming?b.style:null,approachLoss:b.approachLoss??(!incoming?approachLoss(waves[0]):null),level:incoming?b.level:null,doctrine:incoming?b.doctrine:null,ally:!incoming},
    {role:'守方',label:incoming && named?guard+' · '+named:guard,pair:b.defense,waves:incoming?waves:[],style:incoming?null:b.style,level:incoming?null:b.level,doctrine:incoming?null:b.doctrine,ally:b.owner==='player'||(incoming && waves.length>0)}
  ];
}
function strengthBar(pair){
  const [before,after]=pair,ratio=before?Math.max(0,Math.min(100,100*after/before)):0;
  return `<span class="strength-bar" aria-hidden="true"><i style="width:${ratio}%"></i></span>`;
}
function listRow(w,r,native){
  if(groupName(r)==='battle'){
    const seconds=String(new Date(r.at).getSeconds()).padStart(2,'0');
    return battleListCard(w,r,timestamp(w,r)+':'+seconds,r.battle?sides(r):null,native);
  }
  const favorite=r.favorite?' <i aria-label="已收藏">★</i>':'';
  return `<button class="report-row" data-act="report" data-id="${esc(r.id)}"><span class="report-type ${groupName(r)}">${filters[groupName(r)]}</span><span class="report-row-copy"><strong>${esc(r.title)}${favorite}</strong><small>${esc(r.text)}</small></span><time>${timestamp(w,r)}</time>${icon('chevron',14)}</button>`;
}
export function marchNotice(w,compact=false){
  const arrivals=w.reports.filter(r=>r.orderUnread);
  const marching=w.status==='playing'?w.armies.flatMap(a=>a.busy && ['march','siege','defend'].includes(a.busy.type)?[a.busy]:[]).sort((a,b)=>a.at-b.at):[];
  if(!arrivals.length && !marching.length)return '';
  const rows=arrivals.slice(0,1).map(r=>`<button class="march-notice-row" data-act="open-order-report" data-id="${r.id}">${icon('report',18)}<span><strong>${esc(r.title)}</strong><small>${r.battle?'战报送达':'军令回报 · 未交战'}</small></span><b>查看 ›</b></button>`);
  for(const job of marching){
    const defend=job.type==='defend';
    rows.push(`<div class="march-notice-row">${icon('clock',18)}<span><strong>${esc(w.tiles[job.tile]?.name)} · ${defend?'等待迎击':actionNames[job.type]+'途中'}</strong><small>${defend?'距敌军抵达':'距部队抵达'} <time data-until="${job.at}">${spanTime(job.at-w.now)}</time></small></span></div>`);
  }
  return `<section class="march-notices" aria-label="军令进度">${compact?rows[0]:rows.join('')}</section>`;
}
function siteControl(w,ui){
  const countBySite=new Map();
  for(const entry of w.reports){
    const tile=reportSite(w,entry);
    if(tile)countBySite.set(tile.id,(countBySite.get(tile.id)||0)+1);
  }
  if(Number.isInteger(ui.reportSite) && w.tiles[ui.reportSite] && !countBySite.has(ui.reportSite)){
    countBySite.set(ui.reportSite,0);
  }
  if(!countBySite.size)return '';
  const locations=w.tiles.filter(tile=>countBySite.has(tile.id)).map(tile=>
    `<option value="${tile.id}" ${tile.id===ui.reportSite?'selected':''}>${esc(tile.name)} (${tile.x}, ${tile.y}) · ${countBySite.get(tile.id)} 封</option>`);
  return `<label class="clash-site-picker">${icon('compass',15)}<select data-act="report-select-site" aria-label="按地点与坐标筛选军报"><option value="">全部地点</option>${locations.join('')}</select></label>`;
}
function listPage(w,ui){
  const filter=ui.reportFilter||'all',rows=reportsMatching(w,ui);
  return `<header class="page-title report-title"><div><div class="eyebrow">战役记录</div><h1>前线军报</h1></div><form class="report-search" role="search" data-report-search><input type="search" name="q" value="${esc(ui.reportQueryDraft??ui.reportQuery??'')}" placeholder="输入武将、地名或坐标" aria-label="搜索军报" maxlength="100"><button type="submit" class="btn">查找</button></form></header>
    <div class="report-filters" aria-label="军报分类">${Object.entries(filters).map(([k,label])=>`<button data-act="report-filter" data-filter="${k}" aria-pressed="${filter===k}">${label}</button>`).join('')}<small>${rows.length} 封</small></div>
    <div class="clash-locations">${siteControl(w,ui)}${Number.isInteger(ui.reportSite)||reportCoordinates(ui.reportQuery||'')?'<button type="button" class="text-btn" data-act="report-clear-site">清除地点</button>':''}</div>
    ${filter==='all' && !ui.reportQuery && !Number.isInteger(ui.reportSite)?marchNotice(w):''}<section class="report-list">${rows.length?rows.map(r=>listRow(w,r,ui.nativeScene)).join(''):'<div class="panel empty-reports">当前条件下没有军报。</div>'}</section>`;
}
function combatantCards(side) {
  return side.waves.filter(e=>e.snapshot?.officers?.length).map(e=>{
    const cards=e.snapshot.officers.map((c,i)=>{
      const general=GENERALS[c.id],division=e.divisions?.find(d=>d.id===c.id);
      const receipt=e.receipts?.find(x=>x.id===c.id);
      return `<div class="combatant" ${general?'data-officer="'+esc(c.id)+'"':''}>${general?`<img src="${esc(officerPainting(c.id))}" alt=""><i class="combatant-rank">${esc(general.faction)} · ${esc(STYLES[general.style])}</i>`:''}<span><small>${['主将','副将一','副将二'][i]}${c.level?' · Lv.'+esc(c.level):''}</small><b>${esc(general?.name||c.id)}</b>${division?`<small>余 ${count(division.left)} / 入阵 ${count(division.initial)}</small>`:''}${receipt?.credited>0?`<small class="combatant-xp">经验 +${count(receipt.credited)}</small>`:''}</span></div>`;
    }).join('');
    return `<div class="combatant-wave">${side.waves.length>1?`<small>${esc(teamTitle(e))}</small>`:''}<div class="combatant-row">${cards}</div></div>`;
  }).join('');
}
function resultForce(side){
  const [before,after]=side.pair||[],unit=STYLES[side.style];
  const art=combatantCards(side) || `<div class="guard-standard ${unit?'guard-'+esc(side.style):'guard-local'}"><div><small>${side.role}部队${side.level?' · Lv.'+esc(side.level):''}</small><b>${esc(unit||side.label)}</b>${side.doctrine?'<small>守法 · '+esc(side.doctrine)+'</small>':''}</div></div>`;
  return `<section class="result-force ${side.ally?'friendly':'opposing'}"><header><small>${side.role}</small><b>${esc(side.label)}</b></header>${art}${side.pair?`<div class="result-counts"><div><small>剩余 / 战前</small><b>${count(after)} <i>/ ${count(before)}</i></b></div><span>损兵 <b>${count(before-after)}</b>${side.approachLoss>0?'（含阵前 '+count(side.approachLoss)+'）':''}</span></div>${strengthBar(side.pair)}`:'<div class="result-counts">全军兵数未记</div>'}</section>`;
}
function resultHeading(b){
  const ownDefense=b.action==='defend';
  if(ownDefense && b.owner!=='player')return b.outcome;
  return (ownDefense?b.outcome==='守住':b.outcome!=='退兵')?'胜利':'战败';
}
function rewardSummary(w,r){
  const receipts=(r.engagements||[]).flatMap(e=>e.receipts||[]);
  const xp=receipts.reduce((n,x)=>n+x.credited,0),items=[];
  if(receipts.length)items.push('武将经验合计 +'+count(xp));
  if(r.battle?.rewards){
    const {tickets,insight}=r.battle.rewards;
    items.push('招募令 +'+count(tickets),'研习点 +'+count(insight));
  }else if(r.battle?.outcome==='占领'){
    const award=w.reports.find(a=>a.id===r.id+1 && a.at===r.at && a.title==='开疆授赏');
    if(award)items.push(award.text);
  }
  return items.length?`<div class="result-rewards">${items.map(t=>'<span>'+esc(t)+'</span>').join('')}</div>`:'';
}
function overview(r){
  const g=r.garrison;
  return `<p class="report-message">${esc(r.text)}</p>${g?`<p>当地驻军 ${count(g.initial)} → ${count(g.survivors)} 人</p>`:''}${r.log?.length && !r.engagements?.length?`<div class="battle-log">${r.log.map(l=>`<div>${esc(l)}</div>`).join('')}</div>`:''}`;
}
function lineup(r){
  const battle=r.battle;
  const entries=(r.engagements||[]).filter(e=>e.snapshot?.officers?.length);
  if(!entries.length)return '<p class="report-message">'+(battle?'当地驻军接战，此役没有武将部队交锋。':'这封军报没有留下武将阵容。')+'</p>';
  return entries.map(e=>{
    const s=e.snapshot,afterApproach=e.divisions?.reduce((n,d)=>n+d.initial,0);
    return `<section class="report-lineup"><header><b>${esc(teamTitle(e))}</b>　${esc(FORMATIONS[s.formation]?.name)} · ${esc(ALLOCATIONS[s.allocation]?.name)}<small>出战 ${count(s.deployed)}${Number.isFinite(afterApproach) && afterApproach<s.deployed?' · 进场前损兵 '+count(s.deployed-afterApproach):''} · 接敌 ${count(s.enemy?.troops)} 人</small></header><div class="historical-divisions">${s.officers.map((card,i)=>{
      const g=GENERALS[card.id],d=e.divisions?.find(d=>d.id===card.id);
      const techniques=[g?.signature,...(card.tactics||[]).map(id=>TACTICS[id]?.name)].filter(Boolean);
      return `<article><i class="historical-portrait" data-officer="${esc(card.id)}" aria-hidden="true"></i><section><small>${['主将','副将一','副将二'][i]} · Lv.${card.level}</small><b>${esc(g?.name||card.id)} <em>${'★'.repeat(g?.stars||0)}</em></b><small>${d?'接战 '+count(d.initial)+' → '+count(d.left)+' 人':'分部兵力未记'}</small></section><p>${esc(techniques.join(' · '))}</p></article>`;
    }).join('')}</div></section>`;
  }).join('');
}
function replay(r,idx,native=false){
  const frames=replaySegments(r.log);
  if(!frames.length)return '<p class="report-message">本报没有逐段战斗记录。</p>';
  const i=Math.max(0,Math.min(Number(idx)||0,frames.length-1)),frame=frames[i];
  const picker=native && frames.length>1?`<label>跳至记载<select data-act="report-segment">${frames.map((item,j)=>`<option value="${j}" ${j===i?'selected':''}>${j+1} · ${item.unit?esc(item.unit)+' · ':''}${esc(item.title)}</option>`).join('')}</select></label>`:'';
  return `${picker}<div class="replay-controls"><button class="btn" data-act="report-frame" data-frame="${i-1}" ${i===0?'disabled':''}>上一段</button><b>${frame.unit?esc(frame.unit)+' · ':''}${esc(frame.title)} <small>${i+1} / ${frames.length}</small></b><button class="btn" data-act="report-frame" data-frame="${i+1}" ${i===frames.length-1?'disabled':''}>下一段</button></div><div class="battle-log" aria-live="polite">${frame.lines.map(l=>`<div>${esc(l)}</div>`).join('')}</div>`;
}
function fullResult(w,r,ui,tab,watch){
  const b=r.battle,legacy=b?null:legacyForces(r),sequence=resultSequence(w,ui),index=sequence.indexOf(r.id),tile=reportSite(w,r);
  const forces=b?sides(r):legacy.sides.map(side=>({...side,waves:side.waves.map(snapshot=>({snapshot}))}));
  const verdict=b?resultHeading(b):({'占领':'胜利','得胜':'胜利','退兵':'战败'}[legacy.outcome]||legacy.outcome);
  const outcome=b?b.outcome:legacy.outcome;
  const sequenceNav=index>=0 && sequence.length>1?`<div class="result-paging"><button aria-label="上一封战果" data-act="result-turn" data-id="${sequence[index-1]??''}" ${index<=0?'disabled':''}>‹</button><small>${index+1} / ${sequence.length}</small><button aria-label="下一封战果" data-act="result-turn" data-id="${sequence[index+1]??''}" ${index>=sequence.length-1?'disabled':''}>›</button></div>`:'';
  if(ui.nativeScene){
    const totals=forces.map(side=>{
      const pair=side.pair;
      return `<tr><th>${esc(side.label)}</th><td>${pair?count(pair[0]):'未记'}</td><td>${pair?count(pair[1]):'未记'}</td><td>${pair?count(pair[0]-pair[1]):'未记'}</td></tr>`;
    }).join('');
    const details=tab==='overview'?`<table><thead><tr><th>参战部队</th><th>战前</th><th>余兵</th><th>损失</th></tr></thead><tbody>${totals}</tbody></table><p>${esc(r.text)}</p>${rewardSummary(w,r)}`:tab==='lineup'?lineup(r):tab==='stats'?renderReportStats(r,ui.reportStatKind):replay(r,ui.reportFrame,true);
    return `<h2>${esc(verdict)} · ${esc(outcome)}</h2><p>${timestamp(w,r)}　${tile?esc(tile.name)+' ('+tile.x+', '+tile.y+')':''}</p>
      ${Object.entries(detailTabs).map(([id,name])=>`<button data-act="report-detail-tab" data-tab="${id}" aria-pressed="${tab===id}">${id==='replay'?'逐回合':name}</button>`).join('')}
      ${watch?'<button data-act="battle-watch">战况回放</button>':''}${details}${sequenceNav}
      <button data-act="report-list">军报簿</button><button data-act="report-favorite" data-id="${r.id}" data-value="${r.favorite?'0':'1'}">${r.favorite?'取消收藏':'收藏'}</button>
      ${tile?`<button data-act="report-jump" data-id="${r.id}">定位战场</button>`:''}<button data-act="result-close">关闭战果</button>`;
  }
  const content=tab==='overview'?`<div class="result-match">${forces.map(resultForce).join('')}</div><div class="result-afterword"><p>${esc(r.text)}${r.garrison?' 当地驻军 '+count(r.garrison.initial)+' → '+count(r.garrison.survivors)+'。':''}</p>${rewardSummary(w,r)}</div>`:tab==='lineup'?lineup(r):tab==='stats'?renderReportStats(r,ui.reportStatKind):replay(r,ui.reportFrame);
  return `<article class="battle-result-screen report-sheet" aria-label="交战结果"><header class="result-hero"><div class="verdict ${verdict==='战败'?'defeat':''}"><b>${esc(verdict)}</b><small>${esc(outcome)}</small></div><div class="report-heading"><small>${timestamp(w,r)}</small><h1>${esc(r.title)}</h1>${tile?`<button class="result-site" data-act="report-jump" data-id="${r.id}">${esc(tile.name)}　(${tile.x}, ${tile.y}) ↗</button>`:''}</div><div class="result-head-actions">${sequenceNav}<button class="report-favorite" data-act="report-favorite" data-id="${r.id}" data-value="${r.favorite?'0':'1'}" aria-pressed="${!!r.favorite}" aria-label="${r.favorite?'取消收藏':'收藏'}">${r.favorite?'★':'☆'}</button><button class="result-close" data-act="result-close" aria-label="关闭战果">${icon('close',18)}</button></div></header>
    <section class="result-reading" aria-label="${detailTabs[tab]}">${content}</section><footer class="result-dock"><button data-act="report-list">军报簿</button><div>${Object.entries(detailTabs).map(([id,title])=>`<button data-act="report-detail-tab" data-tab="${id}" aria-pressed="${tab===id}">${id==='replay'?'逐回合':title}</button>`).join('')}</div>${watch?'<button class="watch-fight" data-act="battle-watch">▷ 回放</button>':''}</footer></article>`;
}
export function renderReportBook(state,ui){
  const w=state.world,r=w.reports.find(r=>r.id===ui.report);
  if(!r)return listPage(w,ui);
  const watch=(r.engagements||[]).some(e=>e.trace?.length) && replayFrames(r).length>0;
  const tile=w.tiles[r.site],tab=Object.hasOwn(detailTabs,ui.reportTab)?ui.reportTab:'overview';
  if(isBattleReport(r))return fullResult(w,r,ui,tab,watch);
  return `<article class="report-sheet"><header class="page-title"><div class="report-back"><button class="text-btn" data-act="report-list">‹ 军报簿</button><small>${timestamp(w,r)}</small></div><div class="report-heading"><h1>${esc(r.title)}</h1>${r.battle?`<span class="war-result">${esc(r.battle.outcome)}</span>`:''}<button class="report-favorite" data-act="report-favorite" data-id="${r.id}" data-value="${r.favorite?'0':'1'}" aria-pressed="${!!r.favorite}">${r.favorite?'★ 已收藏':'☆ 收藏'}</button></div></header>
    <div class="report-tools"><div class="report-filters">${Object.entries(detailTabs).map(([id,title])=>`<button data-act="report-detail-tab" data-tab="${id}" aria-pressed="${tab===id}">${title}</button>`).join('')}</div>${watch?'<button class="btn watch-fight" data-act="battle-watch">观看回放</button>':''}${tile?`<button class="text-btn" data-act="report-jump" data-id="${r.id}">${esc(tile.name)} (${tile.x}, ${tile.y}) ↗</button>`:''}</div>
    <section class="panel report-body">${tab==='overview'?overview(r):tab==='lineup'?lineup(r):tab==='stats'?renderReportStats(r,ui.reportStatKind):replay(r,ui.reportFrame)}</section></article>`;
}
export function handleReport(ctx,action,el){
  const {ui}=ctx,{dataset:d}=el;
  switch(action){
    case 'result-turn':
    case 'open-order-report':
    case 'report': {
      const report=ctx.state.world.reports.find(r=>r.id===Number(d.id));
      if(!report)break;
      if(action!=='result-turn'){
        ui.resultOrigin=ui.tab;
        ui.resultBatch=[report.id];
      }else{
        ui.resultBatch=resultSequence(ctx.state.world,ui);
      }
      selectReport(ui,report.id);
      if(report.resultPending || report.orderUnread || guideBattle(ctx.state.world)?.id===report.id){
        ctx.act(s=>acknowledgeReport(s.world,report.id));
        return true;
      }
      break;
    }
    case 'result-close':closeResult(ui,ctx.state.world);break;
    case 'report-list':closeResult(ui,ctx.state.world,'report');break;
    case 'tile-report-history': {
      const tile=ctx.state.world.tiles.find(t=>t.id===Number(d.site));
      if(tile)Object.assign(ui,{tab:'report',report:null,reportSite:tile.id,reportFilter:'all',reportQuery:'',reportQueryDraft:''});
      break;
    }
    case 'report-site':
    case 'report-select-site': {
      const raw=action==='report-site'?d.site:el.value;
      if(raw==='')ui.reportSite=null;
      else if(ctx.state.world.tiles.some(tile=>tile.id===Number(raw)))ui.reportSite=Number(raw);
      break;
    }
    case 'report-clear-site':
      ui.reportSite=null;
      if(reportCoordinates(ui.reportQuery||''))ui.reportQuery=ui.reportQueryDraft='';
      break;
    case 'report-filter':
      if(Object.hasOwn(filters,d.filter))ui.reportFilter=d.filter;
      break;
    case 'report-detail-tab':if(Object.hasOwn(detailTabs,d.tab))ui.reportTab=d.tab;break;
    case 'battle-watch': {
      const report=ctx.state.world.reports.find(r=>r.id===ui.report);
      if(report){const playback=createPlayback(report,replayFrames(report));if(playback)ui.playback=playback;}
      break;
    }
    case 'battle-exit': ui.playback=null;break;
    case 'report-stat-kind': if(['officers','skills'].includes(d.kind))ui.reportStatKind=d.kind;break;
    case 'report-frame':ui.reportFrame=Number(d.frame);break;
    case 'report-segment': {
      const index=Number(el.value),report=ctx.state.world.reports.find(r=>r.id===ui.report);
      if(report && Number.isInteger(index) && replaySegments(report.log)[index])ui.reportFrame=index;
      break;
    }
    case 'report-favorite':
      ctx.act(s=>setReportFavorite(s.world,Number(d.id),d.value==='1'));return true;
    case 'report-jump': {
      const r=ctx.state.world.reports.find(r=>r.id===Number(d.id)),tile=r?reportSite(ctx.state.world,r):null;
      if(!tile)return true;
      Object.assign(ui,{tab:'map',focusTile:tile.id,tile:tile.id,fieldPanel:'tile',resetDrawer:true,orderPreview:null,rehearsal:null,dialog:null});
      break;
    }
    default:if(!updatePlayback(ui.playback,action,action==='battle-speed'?d.speed:el.value))return false;
  }
  ctx.render();return true;
}
