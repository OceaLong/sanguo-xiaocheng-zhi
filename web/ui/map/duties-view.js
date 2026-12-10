import {claimDaily,claimRank,meritOverview} from '../../domain/campaign/merit.js';
import {seasonInfo} from '../../domain/campaign/world.js';
import {esc} from '../view.js';

const labels={xp:'名望',tickets:'招募令',insight:'研习点'};
const rewards=value=>Object.entries(value).map(([key,n])=>labels[key]+' +'+n).join('　');
const sections={daily:'每日事务',ranks:'名望等级',season:'本季要务'};

export function openRewardSection(book,current){
  if(book.readyDaily)return 'daily';
  if(book.readyRanks)return 'ranks';
  return Object.hasOwn(sections,current)?current:'daily';
}

export function renderDuties(state,ui,now){
  const book=meritOverview(state,now),active=sections[ui.dutySection]?ui.dutySection:'daily';
  const current=book.ranks[book.level-1];
  const progress=book.next?(book.xp-current.xp)/(book.next.xp-current.xp):1;
  const summary='<aside class="duty-rank"><div><small>主将名望　·　第 '+book.level+' 阶</small><h2>'+esc(book.title)+'</h2><b>'+book.xp+' 名望</b><progress aria-label="本阶进度" value="'+progress+'" max="1"></progress><p>'+(book.next?'距「'+book.next.title+'」还差 '+(book.next.xp-book.xp)+' 名望':'已达最高名望等级')+'</p></div></aside>';
  const list=active==='daily'?book.tasks.map(t=>'<article><div><h3>'+esc(t.title)+' <small>'+t.done+' / '+t.goal+'</small></h3><p>'+t.description+'</p><em>'+rewards(t.reward)+'</em></div><button class="btn '+(t.canClaim?'primary':'')+'" data-act="duty-claim" data-day="'+book.day+'" data-id="'+t.id+'" '+(t.canClaim?'':'disabled')+'>'+(t.claimed?'已领取':t.canClaim?'领取':'进行中')+'</button></article>').join(''):
    active==='ranks'?book.ranks.map(r=>'<article><div><h3>'+r.title+' <small>'+r.xp+' 名望</small></h3><em>'+(r.level===1?'初始称号':rewards(r.reward))+'</em></div>'+(r.level===1?'':('<button class="btn '+(r.canClaim?'primary':'')+'" data-act="rank-claim" data-id="'+r.level+'" '+(r.canClaim?'':'disabled')+'>'+(r.claimed?'已领取':r.canClaim?'领取赏赐':'未达到')+'</button>'))+'</article>').join(''):
    seasonBrief(state);
  const tabs=Object.entries(sections).map(([key,name])=>{
    const ready=key==='daily'?book.readyDaily:key==='ranks'?book.readyRanks:0;
    return '<button data-act="duty-section" data-id="'+key+'" aria-pressed="'+(key===active)+'">'+name+(ready?' · '+ready+' 可领':'')+'</button>';
  }).join('');
  return '<header class="page-title"><h1>营中事务</h1></header><div class="duty-board" data-duty-day="'+book.day+'">'+summary+'<section class="duty-items"><div class="city-page-tabs">'+tabs+'</div><p class="duty-date">'+(active==='daily'?book.day+'　·　每日零时更新':active==='ranks'?'累计名望跨季保留，每阶赏赐可领一次。':'川陵战役 · 赛季进度')+'</p>'+list+'</section></div>';
}
function seasonBrief(state){
  const s=seasonInfo(state.world);
  return '<article><div><h3>'+esc(s.title)+' <small>第 '+s.day+' / '+s.totalDays+' 日</small></h3><p>'+esc(s.currentObjective)+'</p></div></article>'+s.benefits.map(b=>'<article><div><h3>'+b.name+' <small>'+(b.active?'已启用':b.held?'已占领':'未占领')+'</small></h3><p>'+b.description+'</p></div></article>').join('');
}
export function handleDuties(ctx,action,el){
  const d=el.dataset;
  if(action==='duty-section' && Object.hasOwn(sections,d.id)){
    ctx.ui.dutySection=d.id;ctx.render();return true;
  }
  if(action!=='duty-claim' && action!=='rank-claim')return false;
  const prize=ctx.act(s=>action==='duty-claim'?claimDaily(s,d.id,d.day,ctx.clock()):claimRank(s,Number(d.id),ctx.clock()));
  if(prize)ctx.toast('已领取　'+rewards(prize));
  return true;
}
