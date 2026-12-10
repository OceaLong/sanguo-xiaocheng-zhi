import {officerPainting} from '../officers/officer-art.js';
import {GENERALS} from '../../domain/officers/roster.js';
import {count,esc} from '../view.js';
import {syncReplayStage} from './replay-scene.js';

export function playbackRounds(frames) {
  const result=[];
  for(const [index,f] of frames.entries()){
    const previous=frames[index-1];
    if(!previous || previous.team!==f.team || previous.round!==f.round){
      result.push({index,team:f.team,round:f.round});
    }
  }
  return result;
}

export function createPlayback(report,frames) {
  if(!frames.length)return null;
  return {report,frames,rounds:playbackRounds(frames),index:0,playing:true,speed:1,verbose:false,finished:false};
}

export function advancePlayback(p) {
  if(!p.playing || p.finished)return;
  if(p.index<p.frames.length-1){p.index++;return;}
  p.finished=true;p.playing=false;
}

export function updatePlayback(p,action,value) {
  if(!p)return false;
  switch(action){
    case 'battle-toggle': if(!p.finished)p.playing=!p.playing;break;
    case 'battle-speed': if([1,2,3].includes(Number(value)))p.speed=Number(value);break;
    case 'battle-detail': p.verbose=!p.verbose;break;
    case 'battle-round': {
      const index=Number(value);
      if(p.rounds.some(entry=>entry.index===index)){p.index=index;p.finished=false;}
      break;
    }
    case 'battle-next': case 'battle-prev':
      p.index=Math.max(0,Math.min(p.frames.length-1,p.index+(action==='battle-next'?1:-1)));
      p.finished=false;p.playing=false;break;
    case 'battle-finish': p.index=p.frames.length-1;p.playing=false;p.finished=true;break;
    case 'battle-restart': p.index=0;p.finished=false;p.playing=true;break;
    default:return false;
  }
  return true;
}

function teamName(team) {
  return team===0?'第一军':team===1?'第二军':'我军';
}
function roundName(f) {
  return f.round>0?'第 '+f.round+' 回合':'接阵';
}
export function renderPlaybackFrame(f,verbose) {
  if(f.settlement){
    const {friendly,enemy,garrison}=f.settlement;
    return '<div class="battle-line"><b>全场结算</b><p>我方 '+count(friendly[0])+' → '+count(friendly[1])+'　敌方 '+count(enemy[0])+' → '+count(enemy[1])+
      (garrison?'　当地驻军 '+count(garrison.initial)+' → '+count(garrison.survivors):'')+'</p>'+(verbose?'<p>'+esc(f.detail)+'</p>':'')+'</div>';
  }
  const actor=GENERALS[f.actorId],show=Boolean(f.action && actor && f.skills?.length);
  const portrait=show?`<div class="battle-cutin"><img class="battle-face" data-officer="${esc(actor.id)}" src="${officerPainting(actor.id)}" alt="${esc(actor.name)}出阵" decoding="async">
    <div><small>${esc(actor.faction)} · ${esc(actor.name)}</small><strong>${esc(f.skills.join('、'))}</strong></div></div>`:'';
  return portrait+`<div class="battle-line"><b>${esc(show?actor.name+'发动战法':(actor?actor.name+' · ':'')+f.title)}</b>${(verbose || f.partial) && f.detail?'<p>'+esc(f.detail)+'</p>':''}</div>`;
}

export function renderPlaybackResult(report) {
  const b=report.battle;
  const side=(label,pair)=>`<div class="theater-result-side"><b>${label}</b><span>出战 ${count(pair[0])}</span><span>战后 ${count(pair[1])}</span><span>损兵 ${count(pair[0]-pair[1])}</span></div>`;
  return `<section class="theater-result" aria-label="战后结算"><small>战后结算</small><h2>${esc(b?.outcome || report.title)}</h2><p>${esc(report.text)}</p>
    ${Array.isArray(b?.attack)&&Array.isArray(b?.defense)?side('攻方',b.attack)+side('守方',b.defense):'<p>此报未记全场结算兵力，仅能查阅已留存的交锋记录。</p>'}
    <div><button class="btn" data-act="battle-restart">重新观看</button><button class="btn primary" data-act="battle-exit">返回军报</button></div></section>`;
}

function scaffold(p) {
  const options=p.rounds.map(r=>`<option value="${r.index}">${teamName(r.team)} · ${roundName(r)}</option>`).join('');
  return `<main class="battle-theater" aria-label="动态战斗回放"><div class="replay-terrain"></div>
    <header class="theater-strip"><button class="battle-key" data-act="battle-exit" aria-label="退出回放返回军报">‹ 军报</button>
      <div class="theater-side ally"><small data-friendly-label></small><b data-friendly-total></b></div>
      <div class="theater-loc"><small>${esc(p.report.title)}</small><strong data-round-title></strong></div>
      <div class="theater-side foe"><small data-enemy-label></small><b data-enemy-total></b></div>
      <button class="battle-key" data-act="battle-finish">战后结算</button></header>
    <section class="theater-story" data-frame-story aria-live="polite"></section>
    <footer class="theater-controls"><div class="theater-seek"><select aria-label="跳转回合" data-act="battle-round">${options}</select>
      <small data-step-count></small></div><div class="theater-transport"><button class="battle-key" data-act="battle-prev" aria-label="上一步">‹</button>
      <button class="battle-key play-switch" data-act="battle-toggle">暂停</button><button class="battle-key" data-act="battle-next" aria-label="下一步">›</button></div>
      <div class="theater-rates" aria-label="回放速度">${[1,2,3].map(n=>`<button data-act="battle-speed" data-speed="${n}" aria-label="${n}倍速">${n}×</button>`).join('')}</div>
      <button class="battle-key" data-act="battle-detail" aria-pressed="false">详文</button></footer>
    <div class="theater-end" hidden></div></main>`;
}

let mounted=null,timer=null;
function stopTimer(){
  if(timer!==null)clearTimeout(timer);
  timer=null;
}
function unmount(){
  stopTimer();
  if(mounted)mounted.stage(null,null,false);
  mounted=null;
}
export function suspendPlayback(ui){
  if(ui.playback)ui.playback.playing=false;
  stopTimer();
}

export function syncBattlePlayback(root,ctx,stage=syncReplayStage) {
  const p=ctx.ui.playback;
  if(ctx.ui.tab!=='report' || !p){if(mounted)unmount();return false;}
  if(mounted?.p!==p || !root.contains(mounted?.terrain || null)){
    unmount();
    root.innerHTML=scaffold(p);
    mounted={p,stage,terrain:root.querySelector('.replay-terrain'),index:-1,playing:null,verbose:null,finished:null,schedule:''};
  }
  const f=p.frames[p.index], changed=mounted.index!==p.index;
  if(changed || mounted.playing!==p.playing || mounted.speed!==p.speed)stage(mounted.terrain,f,p.playing,p.speed);
  if(changed){
    root.querySelector('[data-friendly-label]').textContent=f.settlement?'我方 · 全场':'我方 · '+teamName(f.team);
    root.querySelector('[data-friendly-total]').textContent=count(f.friendly.reduce((n,g)=>n+g.troops,0));
    root.querySelector('[data-enemy-label]').textContent=f.settlement?'敌方 · 全场':'敌方 · '+f.enemy.name;
    root.querySelector('[data-enemy-total]').textContent=count(f.enemy.troops);
    root.querySelector('[data-round-title]').textContent=f.settlement?'全场结算':roundName(f);
    root.querySelector('[data-step-count]').textContent=(p.index+1)+' / '+p.frames.length;
    const starts=p.rounds.filter(r=>r.index<=p.index),start=starts[starts.length-1];
    root.querySelector('[data-act="battle-round"]').value=String(start.index);
    root.querySelector('[data-act="battle-prev"]').disabled=p.index===0;
    root.querySelector('[data-act="battle-next"]').disabled=p.index===p.frames.length-1;
  }
  if(changed || mounted.verbose!==p.verbose)root.querySelector('[data-frame-story]').innerHTML=renderPlaybackFrame(f,p.verbose);
  root.querySelector('[data-act="battle-toggle"]').textContent=p.playing?'暂停':'继续';
  root.querySelector('[data-act="battle-detail"]').setAttribute('aria-pressed',String(p.verbose));
  for(const b of root.querySelectorAll('[data-act="battle-speed"]'))b.setAttribute('aria-pressed',String(Number(b.dataset.speed)===p.speed));
  if(mounted.finished!==p.finished){
    const el=root.querySelector('.theater-end');
    el.hidden=!p.finished;el.innerHTML=p.finished?renderPlaybackResult(p.report):'';
    root.querySelector('.battle-theater').classList.toggle('battle-finished',p.finished);
    if(p.finished)el.querySelector('[data-act="battle-exit"]').focus({preventScroll:true});
  }
  Object.assign(mounted,{index:p.index,playing:p.playing,speed:p.speed,verbose:p.verbose,finished:p.finished});
  const schedule=[p.index,p.playing,p.speed,p.finished].join(',');
  if(schedule!==mounted.schedule){
    stopTimer();mounted.schedule=schedule;
    if(p.playing && !p.finished && !globalThis.document?.hidden)timer=setTimeout(()=>{
      if(ctx.ui.playback!==p || ctx.ui.tab!=='report')return;
      if(globalThis.document?.hidden){suspendPlayback(ctx.ui);return;}
      advancePlayback(p);ctx.render();
    },(f.action?1950:1350)/p.speed);
  }
  return true;
}
