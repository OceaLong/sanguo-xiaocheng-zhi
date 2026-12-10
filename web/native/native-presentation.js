import {campaignFieldSnapshot} from './native-campaign.js';
import {renderCity,renderReports,tilePanel,queues} from '../ui/map/campaign-view.js';
import {renderBattlefield,seasonPanel} from '../ui/map/battlefield.js';
import {renderMuster} from '../ui/officers/muster.js';
import {renderDuties} from '../ui/map/duties-view.js';
import {renderOrderPreview} from '../ui/map/order-preview.js';
import {advancePlayback} from '../ui/reports/battle-playback.js';
import {replayFrames} from '../domain/campaign/replay-data.js';
import {replayRecordFrameIndex} from '../ui/reports/report-book.js';
import {activeRecruitPool,GENERALS,poolWish} from '../domain/officers/roster.js';
import {lastVisit} from '../ui/officers/recruit-receipt.js';
import {nativeSections} from './native-sections.js';
import {esc} from '../ui/view.js';

const labels={map:'舆图',city:'城务',army:'军府',recruit:'访贤',report:'军报',duties:'任务'};
const pages={overview:'府城',build:'城建',economy:'经济',lands:'领地',military:'军务',formation:'编成',officers:'武将图鉴',manuals:'战法库',stores:'物资库',drill:'演兵',tile:'地块军情',preview:'行军预览',overviewMap:'全境形势',orders:'军令簿',season:'本季目标'};
function officer(roster,id){
  const g=GENERALS[id];
  return g?{id:g.id,name:g.name,unit:g.style,style:g.style,role:g.role,faction:g.faction,rarity:g.stars,level:roster.owned[id]?.level||1}:null;
}
export function stageFor(state,ui){
  const {world,roster}=state;
  const team=ui.tab==='army'?ui.musterTeam||0:ui.tab==='map'&&ui.fieldPanel==='preview'?ui.orderPreview?.team??0:ui.team||0;
  let ids=roster.teams[team],kind=ui.tab,mode=ui.tab,title=labels[ui.tab];
  let focusId,revealId,battle,recorded=null;
  if(ui.tab==='map'){
    mode=ui.fieldPanel||(world.status==='playing'?'field':'settlement');
    kind=mode==='preview'?'formation':'map';
    title=mode==='settlement'?'本季结算':mode==='overview'?pages.overviewMap:mode==='tile'?world.tiles[ui.tile].name:pages[mode]||title;
  }else if(ui.tab==='city'){
    mode=ui.cityPage||'build';title=pages[mode]||title;
  }else if(ui.tab==='army'){
    const section=ui.musterSection||'formation';
    focusId=ui.musterTactic?.id||ui.musterPainting||ui.musterLife||ui.musterDossier||ui.musterOfficer;
    mode=ui.musterTactic?'tactic':ui.musterPainting?'portrait':ui.musterLife?'biography':focusId?'officer':section;
    kind=focusId?'officer':({manuals:'tactics',stores:'stores',drill:'formation'})[section]||'formation';
    title=focusId?GENERALS[focusId]?.name:pages[section]||title;
    if(focusId)ids=[focusId];
  }else if(ui.tab==='recruit'){
    mode=ui.recruitReceipt?'receipt':'hall';
    if(ui.recruitReceipt){
      const draws=lastVisit(roster);
      const chosen=draws.find(d=>d.seq===ui.recruitFocus);
      revealId=chosen?.id||draws.reduce((best,d)=>d.stars>(best?.stars||0)?d:best,null)?.id;
      ids=chosen?[chosen.id]:draws.map(d=>d.id);
      title=chosen?GENERALS[chosen.id]?.name:'访贤结果';
    }else{
      const pool=activeRecruitPool(roster);
      const wish=poolWish(roster,pool);
      ids=wish?[wish]:ids.slice(0,1);
    }
  }else if(ui.tab==='report'){
    const r=world.reports.find(r=>r.id===ui.report);
    kind=r?.battle?'battle':'archive';
    mode=ui.playback?'playback':r?ui.reportTab||'overview':'archive';
    title=r?.title||'军报簿';
    if(r?.battle){
      const p=ui.playback;
      const frames=p?.frames||replayFrames(r);
      const index=p?p.index:mode==='replay'?replayRecordFrameIndex(r,ui.reportFrame,frames):frames.length-1;
      const frame=frames[index];
      const engagement=r.engagements?.find(e=>e.team===frame?.team)||r.engagements?.[0];
      recorded=engagement?.snapshot?.officers||[];
      ids=recorded.map(o=>o.id);
      const localStand=r.battle.action==='defend' && r.battle.owner==='neutral' && !r.engagements?.length;
      battle={id:r.id,frame:frame||null,index,playing:!!p?.playing,speed:p?.speed||1,
        enemyStyle:engagement?.snapshot?.enemy?.style||r.battle.style||'shield',outcome:r.battle.outcome,
        labels:localStand?['当地守军','来敌']:['我方','敌方'],
        attack:r.battle.attack,defense:r.battle.defense,defending:r.battle.action==='defend'};
      if(engagement?.snapshot)battle.waveStart=[engagement.snapshot.deployed,engagement.snapshot.enemy?.troops];
      if(engagement?.divisions?.length===3 && engagement.divisions.every((d,i)=>
        d.id && d.id===recorded[i]?.id && Number.isSafeInteger(d.left) && d.left>=0)){
        battle.waveEnd=engagement.divisions.map(d=>({id:d.id,troops:d.left}));
      }
    }
  }else if(ui.tab==='duties'){
    mode=ui.dutySection||'daily';title=mode==='ranks'?'名望等级':'任务';
  }
  if(ui.dialog){mode='dialog';title=ui.dialog==='restart'?'进入下一季':'战役指南';}
  const officers=ids.map((id,i)=>{
    const g=officer(roster,id);
    if(g && recorded)g.level=recorded[i].level??g.level;
    return g;
  }).filter(Boolean);
  return {mode,title,stage:{kind,mode,officers,focusId,revealId,
    zoomed:!!ui.musterZoomed,building:ui.cityBuilding||'farm',buildingLevel:ui.cityTier||Math.min(5,world.buildings[ui.cityBuilding||'farm']+1),buildings:{...world.buildings},battle}};
}
function playbackControls(p){
  const f=p.frames[p.index];
  const choices=p.rounds.map(r=>`<option value="${r.index}" ${r.index===p.index?'selected':''}>第 ${r.team+1} 军 · ${r.round?'第 '+r.round+' 回合':'接阵'}</option>`).join('');
  return `<h2>${esc(f.title)}</h2><p>${esc(f.detail||'')}</p><p>${f.friendly.map(o=>esc(o.name)+' '+o.troops).join('　')}　${esc(f.enemy.name)} ${f.enemy.troops}</p>
    <button data-act="battle-exit">返回军报</button><button data-act="${p.finished?'battle-restart':'battle-toggle'}">${p.finished?'重新观看':p.playing?'暂停':'继续'}</button>
    <button data-act="battle-prev">上一步</button><button data-act="battle-next">下一步</button>
    <label>选择回合<select data-act="battle-round">${choices}</select></label>
    ${[1,2,3].map(v=>`<button data-act="battle-speed" data-speed="${v}" aria-pressed="${p.speed===v}">${v} 倍速</button>`).join('')}
    <button data-act="battle-finish">查看结算</button>`;
}
function descriptors(ctx,extras){
  const {state,ui}=ctx,w=state.world;
  if(ui.dialog)return extras.dialog();
  if(ui.tab==='map'){
    switch(ui.fieldPanel){
      case 'tile':return tilePanel(state,ui);
      case 'preview':return ui.orderPreview?renderOrderPreview(state,ui.orderPreview,true):'';
      case 'overview':return renderBattlefield(state,ui,'','','');
      case 'orders':return queues(state);
      case 'season':return seasonPanel(w);
      default:return extras.ending()+extras.absence();
    }
  }
  if(ui.tab==='report' && ui.playback)return playbackControls(ui.playback);
  const page=ui.tab==='city'?renderCity(state,ui):ui.tab==='duties'?renderDuties(state,ui,ctx.clock()):
    ui.tab==='report'?renderReports(state,ui):renderMuster(ctx,ui.tab);
  return extras.ending()+page;
}

export function nativePresenter(ctx,extras){
  let revision=0,handlers=new Map(),opened=new Map(),screen='',lastFrame=null,playingUntil=0,playKey='';
  let notice='';
  const dispatch=(act,data={},value)=>extras.dispatch({dataset:{act,...data},value});
  function publish(){
    const {ui,state}=ctx;
    const model=stageFor(state,ui);
    const key=[ui.tab,model.mode,ui.tile,ui.report,model.stage.focusId,ui.musterManual,ui.musterTactic?.slot].join('/');
    if(screen!==key){notice='';opened.clear();screen=key;}
    const next=new Map();
    const formAction=(form,values)=>{
      if(form==='data-officer-search')dispatch('m-officer-search',{},values.query);
      else if(form==='data-manual-search')dispatch('m-search',{},values.query);
      else if(form==='data-report-search'){ui.reportQuery=ui.reportQueryDraft=String(values.q??'').trim();ctx.render();}
      else if(form==='data-atlas-coordinate'){
        if(!/^\d+$/.test(values.x)||!/^\d+$/.test(values.y)){ctx.toast('请输入两个坐标');return;}
        const t=state.world.tiles.find(t=>t.x===Number(values.x)&&t.y===Number(values.y));
        if(t)dispatch('tile',{id:String(t.id)});else ctx.toast('坐标超出舆图范围');
      }
    };
    const closing=ui.dialog==='exit-game';
    const sections=closing?[{title:'退出游戏',rows:[
      {kind:'text',label:'军令已保存，离营期间会继续执行。'},
      {kind:'action',id:'stay',label:'继续游戏'},{kind:'action',id:'quit',label:'保存并退出'}
    ]}]:nativeSections(descriptors(ctx,extras),next,opened,el=>extras.dispatch(el),formAction,ctx.render);
    if(closing){
      model.title='退出游戏';
      next.set('stay',()=>dispatch('close'));
      next.set('quit',()=>{extras.save();ui.exitRequested=true;ctx.render();});
    }
    const world=campaignFieldSnapshot(state,ui,'live','map',ctx.clock());
    let nav=[];
    if(!ui.dialog && !ui.playback){
      nav=Object.entries(labels).map(([tab,label])=>{
        const id='nav:'+tab;
        next.set(id,()=>dispatch('nav',{tab}));
        const badge=world.badges[tab];
        return {id,label:badge?label+' · '+badge:label,active:ui.tab===tab};
      });
    }
    next.set('back',()=>{if(!window.gameBack()){ui.dialog='exit-game';ctx.render();}});
    if(!ui.dialog)next.set('help',()=>dispatch('help'));
    if(ui.tab==='map'&&!ui.dialog){
      next.set('guide',()=>dispatch('guide-next'));
      next.set('atlas',()=>{ui.fieldPanel='overview';ctx.render();});
      next.set('orders',()=>dispatch('panel',{panel:'orders'}));
      next.set('season',()=>dispatch('panel',{panel:'season'}));
      for(const army of world.armies)next.set('team:'+army.team,()=>dispatch(army.busy?'field-team':'team',{id:String(army.team)}));
      for(const t of world.tiles){
        next.set('tile:'+t.id,()=>dispatch('tile',{id:String(t.id)}));
        for(const army of world.armies)for(const q of t.commandsByTeam[army.team]){
          if(q.ok)next.set(['mapOrder',q.type,t.id,army.team].join(':'),()=>{
            ui.tile=ui.focusTile=t.id;ui.team=army.team;
            dispatch('order',{type:q.type,params:JSON.stringify({tile:t.id,team:army.team})});
          });
        }
      }
    }
    const p=ui.playback;
    const token=p?[ui.report,p.index,p.speed,p.playing,p.finished].join('/'):'';
    if(token!==playKey){playKey=token;playingUntil=p?.playing?performance.now()+(p.frames[p.index].action?1950:1350)/p.speed:0;}
    handlers=next;
    lastFrame={revision:String(++revision),view:ui.tab,...model,world,nav,sections,notice,introEligible:!!ui.introEligible,exitRequested:!!ui.exitRequested};
    extras.bridge.publishFrame(JSON.stringify(lastFrame));
  }
  return {
    publish,
    input(message){
      if(!message||message.revision!==lastFrame?.revision)return;
      const run=handlers.get(message.id);
      if(run){notice='';run(message.value);}
    },
    notify(message){notice=String(message);publish();},
    tick(){
      if(ctx.ui.playback && playingUntil && performance.now()>=playingUntil){advancePlayback(ctx.ui.playback);ctx.render();}
    }
  };
}
