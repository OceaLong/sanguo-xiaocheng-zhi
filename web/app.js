import {campaignBadges,campaignFieldSnapshot,fieldDestination} from './native/native-campaign.js';
import {nativePresenter} from './native/native-presentation.js';
import {upgradeSave} from './platform/save-migration.js';
import {bindFieldDrag,positionField,rememberField} from './ui/map/field-camera.js';
import {fieldPoints} from './ui/map/battlefield.js';
import {syncFieldModels,updateModelTime} from './ui/map/field-models.js';
import {updateFieldSprites} from './ui/map/field-sprites.js';
import {createSeasonWorld, seasonInfo, advance, order} from './domain/campaign/world.js';
import {handleRehearsal} from './ui/map/rehearsal.js';
import {offerBattleResults,closeResult} from './ui/reports/result-inbox.js';
import {firstMarchStep} from './ui/map/first-march.js';
import {renderDuties,handleDuties,openRewardSection} from './ui/map/duties-view.js';
import {meritOverview} from './domain/campaign/merit.js';
import {handleCity} from './ui/map/city-ledger.js';
import {handleReport,isBattleReport,marchNotice} from './ui/reports/report-book.js';
import {syncBattlePlayback,suspendPlayback} from './ui/reports/battle-playback.js';
import {beginNextSeason} from './domain/campaign/succession.js';
import {createRoster} from './domain/officers/roster.js';
import {backFromReceipt} from './ui/officers/recruit-receipt.js';
import {renderMuster,handleMuster,backFromMuster} from './ui/officers/muster.js';
import {platform} from './platform/host.js';
import {openSession} from './platform/session.js';
import {renderMap,renderCity,renderReports,updateMovements} from './ui/map/campaign-view.js';
import {openOrderPreview,previewOrders,submitOrderPreview,updatePreviewClock} from './ui/map/order-preview.js';
import {icon,count,esc,spanTime,resourceNames} from './ui/view.js';

window.GameBoot?.opening();
const root=document.getElementById('game');
const toastBox=document.getElementById('toast');
let system;
const tabs=[['map','舆图'],['city','城务'],['army','军府'],['recruit','访贤'],['report','军报'],['duties','任务']];
const defaults=()=>({tab:'map',tile:12,team:0,report:null,dialog:null,fieldPanel:null,focusTile:12,zoom:1});
const ui=defaults();
let session, toastTimer, lastSaved=0;
const bridge=window.NativeGame;
const wholeScene=document.documentElement.dataset.client==='godot';
ui.nativeScene=wholeScene;
let presentation, foreground=true;
const nativeMap=!wholeScene && typeof bridge?.fieldAvailable==='function' && bridge.fieldAvailable();
ui.hasNativeMap=nativeMap;
let preferNativeField=nativeMap;
let activeField='';
let initialField=nativeMap;

function createState(now) {
  if(wholeScene)ui.introEligible=true;
  const seed=crypto.getRandomValues(new Uint32Array(1))[0];
  const world=createSeasonWorld(now,seed);
  world.firstMarch={active:true};
  return {version:2,world,roster:createRoster(seed^0x735b90f3)};
}
function advanceCampaign(state,now) {
  const w=state.world;
  const elapsed=now-w.now;
  if(elapsed<60000 || w.status!=='playing') return advance(state,now);
  const previous={serial:w.serial,resources:{...w.resources}};
  advance(state,now);
  const changes=Object.keys(w.resources).map(k=>{
    const delta=w.resources[k]-previous.resources[k];
    return resourceNames[k]+' '+(delta>=0?'+':'')+delta;
  });
  ui.absence={elapsed,reports:w.serial-previous.serial,changes:changes.join(' · ')};
  return state;
}
function absence(){
  const a=ui.absence;
  if(!a || ui.tab!=='map') return '';
  return `<section class="absence"><div>${icon('clock',19)}<span><b>离营 ${spanTime(a.elapsed)} · 新军报 ${a.reports} 封</b><small>${esc(a.changes)}</small></span></div><button class="btn" data-act="read-absence">查阅</button><button class="icon-btn" data-act="dismiss-absence" aria-label="收起离营军情">${icon('close',14)}</button></section>`;
}
function toast(message) {
  if(presentation){presentation.notify(message);return;}
  clearTimeout(toastTimer);
  toastBox.textContent=message;
  toastBox.classList.add('show');
  toastTimer=setTimeout(()=>toastBox.classList.remove('show'),3000);
}
function act(fn) {
  try {
    const value=session.act(fn);
    render();
    return value;
  } catch (error) {
    render();
    toast(error.message);
  }
}
const ctx={get state(){return session.state;},ui,act,render,toast,clock:()=>system.clock()};
function heading(w) {
  const {day,totalDays,title}=seasonInfo(w);
  return `<header class="mast"><div class="mast-inner"><button class="brand" data-act="nav" data-tab="map" aria-label="三国小城志，返回舆图"><i class="brand-seal">小<br>城</i><strong>三国小城志</strong></button>
  <div class="season"><i></i> ${w.status==='playing'?esc(title):'战役结算'} <b>·</b> 第 ${day} / ${totalDays} 日</div><button class="icon-btn" data-act="help" aria-label="战役指南">${icon('help',21)}</button></div></header>`;
}
function stock(state) {
  return `<div class="resource-bar"><div class="resource-inner">${Object.entries(resourceNames).map(([k,v])=>`<div class="resource"><i>${icon(k,20)}</i><span>${v}<b data-stat="${k}">${count(k==='tickets'?state.roster.tickets:state.world.resources[k])}</b></span></div>`).join('')}</div></div>`;
}
function nav(){
  const badges=campaignBadges(session.state,system.clock());
  return `<nav class="dock" aria-label="战役导航"><div class="dock-inner">${tabs.map(([k,v])=>`<button data-act="nav" data-tab="${k}" class="nav-item ${ui.tab===k?'current':''}" ${ui.tab===k?'aria-current="page"':''}>${icon(k,21)}<span>${v}</span>${badges[k]?`<b class="order-unread" aria-label="${badges[k]}${k==='duties'?' 项奖励可领':' 封回报待查'}">${badges[k]}</b>`:''}</button>`).join('')}</div></nav>`;
}
function dialog(){
  if(!ui.dialog) return '';
  const state=session.state;
  const transfer=state.world.status==='playing' && state.world.season!=='monthly';
  const canContinue=transfer || state.world.status!=='playing';
  const nextLabel=transfer?'转入月赛季':'进入下一季';
  let content, title;
  if(ui.dialog==='restart'){
    title=nextLabel+'？';
    content=`<p>武将等级回到 1，经验和本季所有等级点清零。保留进阶及其属性点、觉醒与第二格资格、武将、装备、编成、战法、研习点、招募令、心愿、保底与逐抽历史。新季地图、守军、兵力、库存和城建从开局值起算。</p><p>${transfer?'确认后本场七日战役提前结束，':'本季结果将记入历季记录，'}战场军报归档为一条结算摘要。</p><div class="dialog-actions"><button class="btn" data-act="close">留在本季</button><button class="btn primary" data-act="restart">确认${nextLabel}</button></div>`;
  } else {
    title='战役指南';
    content=`${state.world.status==='playing'?'<button class="btn guide-reopen" data-act="guide-start">打开初阵指引</button>':''}<ol class="instructions"><li><b>侦察麦汀</b>在舆图选择栖鹭府东侧的麦汀，选一支军队下达侦察令。倒计时结束后查看军报。</li><li><b>按兵种配将</b>军府可更换主副将和战法。骑克弓、弓克盾、盾克骑，注意出手速度和地形。</li><li><b>开辟粮道</b>出征接壤土地，占领后获得物产和首次攻克奖励。在城务征兵、提升产量和兵额。</li><li><b>招募与研习</b>在访贤堂选择心愿武将。重复武将留下同名副本，可用于进阶或给其他武将觉醒。首占与巡边获得研习点，可在军府解锁战法。</li><li><b>攻克赤旌府</b>先截粮或诱出守军，再攻城破墙。敌军也会出兵，收到来袭军报后可在目标地迎击。</li></ol>
    <div class="guide-time">${icon('clock',18)}<span>离开游戏后，双方按现实时间继续行动。${seasonInfo(state.world).totalDays===30?'本季共 30 天，第 4 天可攻关、第 11 天两关开始削弱敌都、第 21 天开放都城决战。':'本存档沿用七日军期。'}</span></div>
    ${state.pastSeasons?.length?`<details class="order-guide"><summary>历季记录（${state.pastSeasons.length}）</summary>${state.pastSeasons.map(s=>`<p>第 ${s.number} 季 · ${esc(s.reason)}</p>`).join('')}</details>`:''}
    ${canContinue?`<button class="text-btn" data-act="ask-restart">${nextLabel}</button>`:'<p>战役结算后进入下一季。武将、战法和招募进度随军继承。</p>'}`;
  }
  return `<div class="veil"><section class="sheet" role="dialog" aria-modal="true" aria-label="${title}"><div class="section-title"><h2>${title}</h2><button class="icon-btn" data-act="close" aria-label="关闭">${icon('close',19)}</button></div>${content}</section></div>`;
}
function endingPanel(w){
  return w.status==='playing'?'':`<section class="ending"><div><h2>${w.status==='won'?'川陵平定':'战役终结'}</h2><p>${esc(w.ending)}</p></div><button class="btn" data-act="ask-restart">进入下一季</button></section>`;
}
function render(){
  if(wholeScene?foreground:!document.hidden){
    try{offerBattleResults(session,ui);}catch(error){toast(error.message);}
  }
  if(presentation){presentation.publish();return;}
  const state=session.state, w=state.world;
  const priorFocus=document.activeElement?.dataset?.act;
  const field=ui.tab==='map';
  rememberField(root,ui);
  const ending=endingPanel(w);
  root.classList.toggle('field-mode',field);
  root.classList.toggle('atlas-mode',field && ui.fieldPanel==='overview');
  root.dataset.view=ui.tab;
  if(syncBattlePlayback(root,ctx))return;
  const fullResult=ui.tab==='report' && isBattleReport(w.reports.find(r=>r.id===ui.report));
  if(fullResult){
    root.innerHTML=renderReports(state,ui);
  }else if(field){
    root.innerHTML=renderMap(state,ui,ending+(ui.fieldPanel || w.firstMarch?.active?'':marchNotice(w,true))+absence())+nav()+dialog();
    positionField(root,ui);
  }else if(ui.tab==='recruit' && ui.recruitReceipt && state.roster.lastCount){
    root.innerHTML=renderMuster(ctx,'recruit')+dialog();
  }else{
    const page=ui.tab==='duties'?renderDuties(state,ui,system.clock()):ui.tab==='city'?renderCity(state,ui):ui.tab==='report'?renderReports(state,ui):renderMuster(ctx,ui.tab);
    root.innerHTML=heading(w)+stock(state)+`<main class="game-main">${ending}${page}</main>`+nav()+dialog();
  }
  syncFieldModels(field?root.querySelector('.landscape-world'):null,w,fieldPoints);
  if(ui.dialog && priorFocus!=='close') root.querySelector('.sheet [data-act="close"]')?.focus({preventScroll:true});
}
function navigate(tab){
  if(!tabs.some(t=>t[0]===tab)) return;
  if(tab==='report' && session.state.world.reports.some(r=>r.orderUnread||r.resultPending)){
    Object.assign(ui,{reportSite:null,reportFilter:'all',reportQuery:'',reportQueryDraft:''});
  }
  if(tab==='duties' && ui.tab!=='duties')ui.dutySection=openRewardSection(meritOverview(session.state,system.clock()),ui.dutySection);
  ui.tab=tab;
  ui.dialog=null;
  render();
  window.scrollTo(0,0);
}
function openCampaignField(focus='map'){
  if(!preferNativeField || activeField || document.hidden || ui.tab!=='map' || ui.dialog || session.state.world.status!=='playing')return false;
  try{
    session.tick();
    // A result due while another screen was open has priority over entering terrain.
    render();
    if(ui.tab!=='map' || session.state.world.status!=='playing')return false;
    session.save();
    const nonce=crypto.getRandomValues(new Uint32Array(2)).join('-');
    const snapshot=campaignFieldSnapshot(session.state,ui,nonce,focus);
    activeField=snapshot.session;
    if(bridge.openField(JSON.stringify(snapshot)))return true;
    activeField='';
    toast('立体舆图暂未打开，可在此继续调遣。');
  }catch(error){
    activeField='';
    toast(error.message);
  }
  return false;
}

function returnFromField(){
  if(!nativeMap || !session || document.hidden)return false;
  const raw=bridge.consumeFieldAction();
  if(!raw)return false;
  const expected=activeField;
  activeField='';
  initialField=false;
  let target;
  try{
    session.tick();
    target=fieldDestination(session.state,JSON.parse(raw),expected);
  }catch(error){toast(error.message);}
  if(!target){render();return true;}
  if(target.action==='back')preferNativeField=false;
  // Resolve elapsed orders before routing a tap made with an older snapshot.
  render();
  if(ui.tab==='report' && ui.report!=null || session.state.world.status!=='playing')return true;
  switch(target.action){
    case 'nav':
      ui.report=null;ui.fieldPanel=null;
      navigate(target.tab);
      break;
    case 'preview':
      ui.tile=target.tile;ui.team=target.team;
      dispatch({dataset:{act:'tile',id:String(target.tile)}});
      dispatch({dataset:{act:'order',type:target.type,params:JSON.stringify({tile:target.tile,team:target.team})}});
      break;
    case 'tile':
      ui.team=target.team;
      dispatch({dataset:{act:'tile',id:String(target.tile)}});
      break;
    case 'guide':dispatch({dataset:{act:'guide-next'}});break;
    case 'help':dispatch({dataset:{act:'help'}});break;
    case 'atlas':ui.fieldPanel='overview';render();break;
    case 'refresh':
      // A scout or construction may finish without opening a battle result.
      // Preserve the current map, with fresh intel and updated command availability.
      openCampaignField();
      break;
    case 'back':ui.fieldPanel=null;render();break;
  }
  return true;
}

function resumeCampaign(){
  if(!session || (!wholeScene && document.hidden))return;
  if(returnFromField())return;
  tick();
  render();
  if(initialField){
    initialField=false;
    openCampaignField();
  }
}

function leavePreview(){
  ui.orderPreview=null;ui.fieldPanel='tile';ui.resetDrawer=true;
}
function dispatch(el){
  const {act:action,id,tab}=el.dataset;
  if(ui.fieldPanel==='preview' && !['confirm-order','preview-team','help','close','zoom'].includes(action)){
    leavePreview();
    if(action==='cancel-order' || action==='show-map'){render();return;}
  }
  switch(action){
    case 'nav':
      if(wholeScene && ui.tab==='report' && ui.report!=null)closeResult(ui,session.state.world,tab);
      if(tab==='report')ui.report=null;
      if(tab==='map')ui.fieldPanel=null;
      navigate(tab);
      if(tab==='map')openCampaignField();
      return;
    case 'native-field':preferNativeField=nativeMap;openCampaignField();return;
    case 'result-close':handleReport(ctx,action,el);if(ui.tab==='map')openCampaignField();return;
    case 'read-absence': ui.absence=null;ui.report=null;ui.reportSite=null;ui.reportFilter='all';ui.reportQuery='';ui.reportQueryDraft='';navigate('report');return;
    case 'dismiss-absence': ui.absence=null;render();return;
    case 'guide-start':
      if(session.state.world.status!=='playing')return;
      Object.assign(ui,{tab:'map',dialog:null,fieldPanel:null,orderPreview:null,focusTile:13,resetDrawer:true});
      act(s=>{s.world.firstMarch={active:true};});
      return;
    case 'guide-skip': act(s=>{if(s.world.firstMarch)s.world.firstMarch.active=false;});return;
    case 'guide-next': {
      const step=firstMarchStep(session.state);
      if(!step?.button)return;
      if(step.report!=null){dispatch({dataset:{act:'open-order-report',id:String(step.report)}});return;}
      if(step.at){ui.fieldPanel='orders';render();return;}
      ui.tile=step.tile;ui.focusTile=step.tile;ui.resetDrawer=true;ui.rehearsal=null;
      if(!step.type){ui.fieldPanel='tile';render();return;}
      ui.team=step.team;ui.fieldPanel=null;
      dispatch({dataset:{act:'order',type:step.type,params:JSON.stringify({team:step.team,tile:step.tile})}});
      return;
    }
    case 'help': ui.dialog='help';render();return;
    case 'ask-restart': ui.dialog='restart';render();return;
    case 'close': ui.dialog=null;render();return;
    case 'restart': {
      try {
        session.act(state=>beginNextSeason(state,system.clock(),crypto.getRandomValues(new Uint32Array(1))[0]));
        for(const key of Object.keys(ui)) delete ui[key];
        Object.assign(ui,defaults(),{hasNativeMap:nativeMap,nativeScene:wholeScene});
        navigate('map');openCampaignField();
      } catch(error){ toast(error.message); }
      return;
    }
    case 'tile':
      if(!session.state.world.tiles[Number(id)])return;
      if(ui.tile!==Number(id))ui.rehearsal=null;
      ui.tile=Number(id);ui.focusTile=ui.tile;ui.fieldPanel='tile';ui.resetDrawer=true;render();return;
    case 'show-map': ui.fieldPanel=null;ui.resetDrawer=true;render();openCampaignField();return;
    case 'atlas-filter': ui.atlasFilter=el.dataset.filter;render();return;
    case 'panel': ui.fieldPanel=ui.fieldPanel===el.dataset.panel?null:el.dataset.panel;ui.resetDrawer=true;render();return;
    case 'zoom': ui.zoom=Math.max(0,Math.min(3,(ui.zoom??1)+Number(el.dataset.step)));render();return;
    case 'home': ui.tile=session.state.world.home;ui.focusTile=ui.tile;ui.fieldPanel=null;ui.rehearsal=null;render();return;
    case 'field-team': {
      ui.team=Number(id);
      const army=session.state.world.armies[ui.team];
      if(army.busy){ui.tile=army.busy.tile;ui.focusTile=ui.tile;ui.fieldPanel='orders';}
      else {ui.fieldPanel='tile';ui.focusTile=ui.tile;}
      ui.resetDrawer=true;render();return;
    }
    case 'rehearsal-toggle':
    case 'rehearsal-set': handleRehearsal(session.state,ui,el);render();return;
    case 'team': ui.team=Number(id);render();return;
    case 'preview-team': {
      const team=Number(id);
      if(!ui.orderPreview || !session.state.world.armies[team])return;
      ui.team=team;ui.orderPreview={...ui.orderPreview,team};render();return;
    }
    case 'confirm-order': {
      const draft=ui.orderPreview;
      if(!draft || ui.fieldPanel!=='preview')return;
      try{
        const message=session.act(state=>{
          const result=submitOrderPreview(state,draft);
          if(!result.ok)throw Error(result.message);
          const job=state.world.armies[draft.team].busy;
          if(draft.type==='march' && state.world.firstMarch?.active)state.world.firstMarch.orderId ??= job.actionId;
          return state.world.tiles[draft.tile].name+' · '+(draft.type==='defend'?'已列阵，距接敌 ':'已出发，距抵达 ')+spanTime(job.at-state.world.now);
        });
        ui.orderPreview=null;ui.fieldPanel=null;ui.resetDrawer=true;render();toast(message);
        openCampaignField('march');
      }catch(error){render();toast(error.message);}
      return;
    }
    case 'order': {
      const params=JSON.parse(el.dataset.params);
      if(Object.hasOwn(previewOrders,el.dataset.type)){
        try{
          ui.orderPreview=openOrderPreview(session.state,el.dataset.type,params.tile,params.team);
          ui.fieldPanel='preview';ui.focusTile=params.tile;ui.resetDrawer=true;render();
        }catch(error){toast(error.message);}
        return;
      }
      const reply=act(state=>{
        const result=order(state,el.dataset.type,params);
        if(!result.ok) throw Error(result.message);
        return result.message;
      });
      if(reply){
        toast(reply);
        if(preferNativeField && ui.tab==='map'){
          ui.fieldPanel=null;
          openCampaignField();
        }
      }
      return;
    }
    default: if(!handleDuties(ctx,action,el) && !handleCity(ctx,action,el) && !handleReport(ctx,action,el)) handleMuster(ctx,action,el);
  }
}
bindFieldDrag(root,ui);
root.addEventListener('click',event=>{
  const el=event.target.closest('[data-act]');
  if(el && el.tagName!=='SELECT' && !el.disabled) {
    dispatch(el);
    window.GameBoot?.interaction?.();
  }
});
root.addEventListener('submit',event=>{
  if(event.target.matches('[data-officer-search]')){
    event.preventDefault();
    handleMuster(ctx,'m-officer-search',event.target.elements.query);
  }
  if(event.target.matches('[data-atlas-coordinate]')){
    event.preventDefault();
    const {x,y}=event.target.elements;
    const tile=session.state.world.tiles.find(t=>t.x===x.valueAsNumber && t.y===y.valueAsNumber);
    if(tile)dispatch({dataset:{act:'tile',id:tile.id}});
  }
  if(event.target.matches('[data-manual-search]')){
    event.preventDefault();
    handleMuster(ctx,'m-search',event.target.elements.query);
  }
});
root.addEventListener('change',event=>{
  if(event.target.matches('select[data-act]')) dispatch(event.target);
});
root.addEventListener('input',event=>{
  if(event.target.matches('[data-report-search] input')) ui.reportQueryDraft=event.target.value;
});
root.addEventListener('submit',event=>{
  if(!event.target.matches('[data-report-search]'))return;
  event.preventDefault();
  ui.reportQuery=event.target.elements.q.value.trim();
  ui.reportQueryDraft=ui.reportQuery;
  render();
});
window.gameBack=()=>{
  if(ui.dialog){ui.dialog=null;render();return true;}
  if(ui.tab==='report' && ui.playback){ui.playback=null;render();return true;}
  if(ui.tab==='report' && ui.report!=null){closeResult(ui,session.state.world);render();if(ui.tab==='map')openCampaignField();return true;}
  if(ui.tab==='recruit' && backFromReceipt(ui)){render();return true;}
  if(ui.tab==='army' && backFromMuster(ui)){render();return true;}
  if(ui.tab!=='map'){navigate('map');openCampaignField();return true;}
  if(ui.fieldPanel==='preview'){leavePreview();render();return true;}
  if(ui.fieldPanel){ui.fieldPanel=null;ui.resetDrawer=true;render();openCampaignField();return true;}
  return false;
};
window.addEventListener('keydown',event=>{if(event.key==='Escape') window.gameBack();});

function tick(){
  if(!session || (wholeScene?!foreground:document.hidden)) return;
  let w=session.state.world;
  const serial=w.serial;
  const oldStatus=w.status;
  const oldNow=w.now;
  const oldDay=seasonInfo(w).day;
  const oldMerit=session.state.merit?.day;
  try { session.tick(); } catch(error) { ui.absence=null;render();toast(error.message);return; }
  w=session.state.world;
  if(presentation){
    if(w.serial!==serial || w.status!==oldStatus || seasonInfo(w).day!==oldDay || oldMerit!==session.state.merit?.day ||
      (w.tiles[ui.tile]?.scoutedUntil>oldNow && w.tiles[ui.tile].scoutedUntil<=w.now) ||
      (!ui.playback && Math.floor(w.now/30000)!==Math.floor(oldNow/30000))) render();
    if(w.now-lastSaved>30000)checkpoint();
    return;
  }
  const displayedDay=root.querySelector('[data-duty-day]')?.dataset.dutyDay;
  const localDate=new Date(system.clock());
  const nextDay=[localDate.getFullYear(),String(localDate.getMonth()+1).padStart(2,'0'),String(localDate.getDate()).padStart(2,'0')].join('-');
  const dutyRefresh=displayedDay && nextDay>displayedDay;
  const infoExpired=ui.tab==='map' && w.tiles[ui.tile]?.scoutedUntil>oldNow && w.tiles[ui.tile].scoutedUntil<=w.now;
  if(dutyRefresh || w.serial!==serial || w.status!==oldStatus || seasonInfo(w).day!==oldDay || infoExpired) {
    checkpoint();
    render();
  } else {
    if(ui.tab==='map'){
      updateMovements(root,w.now);
      updateModelTime(w.now);
      updateFieldSprites(root,w.now);
      if(ui.fieldPanel==='preview')updatePreviewClock(root,w.now);
    }
    for(const el of root.querySelectorAll('[data-until]')) el.textContent=spanTime(Number(el.dataset.until)-w.now);
    for(const el of root.querySelectorAll('b[data-stat]')){
      const k=el.dataset.stat;
      el.textContent=count(k==='tickets'?session.state.roster.tickets:w.resources[k]);
    }
    // Resource-gated actions can become affordable without a queue event.
    const resourceActionsVisible=ui.tab==='city' || (ui.tab==='map' && (ui.fieldPanel==='tile' || ui.fieldPanel==='preview'));
    if(resourceActionsVisible && !ui.dialog && !document.activeElement?.matches('select') &&
       Math.floor(w.now/30000)!==Math.floor(oldNow/30000)) render();
  }
  if(w.now-lastSaved>30000) checkpoint();
}
function checkpoint(){
  if(!session) return;
  try { session.save();lastSaved=session.state.world.now; } catch(error){ toast(error.message); }
}
function pause(){suspendPlayback(ui);if(session){try{session.tick();checkpoint();}catch(error){toast(error.message);}}}
document.addEventListener('visibilitychange',()=>{if(!wholeScene){if(document.hidden) pause(); else resumeCampaign();}});
window.addEventListener('pagehide',pause);
window.addEventListener('gamepause',()=>{foreground=false;pause();});
window.addEventListener('gameresume',()=>{foreground=true;resumeCampaign();});
window.addEventListener('gamepulse',()=>{if(wholeScene)tick();});
try {
  system=platform(window);
  session=openSession(system.store,system.clock,createState,advanceCampaign,upgradeSave);
  if(wholeScene){
    presentation=nativePresenter(ctx,{bridge,dispatch,dialog,ending:()=>endingPanel(session.state.world),absence,save:()=>session.save()});
    window.CampaignNative={input:event=>presentation.input(event)};
    setInterval(()=>{if(foreground && ui.playback)presentation.tick();},100);
  }
  if(!returnFromField())render();
  window.GameBoot?.ready();
  if(initialField && !document.hidden){
    initialField=false;
    setTimeout(()=>openCampaignField(),0);
  }
  setInterval(tick,1000);
} catch(error) {
  if(wholeScene)bridge.publishFrame(JSON.stringify({revision:'error-start',error:'战局未能载入：'+error.message}));
  root.innerHTML=`<main class="loading"><h1>战局暂未打开</h1><p>${esc(error.message)}</p><p>原存档已保留。</p></main>`;
  window.GameBoot?.failed(error.message);
}

window.addEventListener('resize',()=>{if(session && ui.tab==='map')positionField(root,ui);});
