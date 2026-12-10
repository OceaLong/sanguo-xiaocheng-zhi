// Daily records follow the device's local calendar. Rank claims belong to the
// commander and survive a season change together with the cumulative renown.
const tasks = [
  {id:'attendance',title:'到营点卯',description:'今日到访川陵。',goal:1,reward:{xp:10,tickets:1}},
  {id:'scout',title:'探听军情',description:'成功下达一次侦察军令。',goal:1,reward:{xp:15,insight:4}},
  {id:'order',title:'调度诸军',description:'成功下达两道军令，城务与侦察也计入。',goal:2,reward:{xp:15,insight:6}},
  {id:'visit',title:'访贤招士',description:'从任一访贤池寻访一人。',goal:1,reward:{xp:10,insight:4}}
];
const ranks = [
  {level:1,title:'乡里初识',xp:0,reward:{}},
  {level:2,title:'一县闻名',xp:30,reward:{tickets:1,insight:6}},
  {level:3,title:'郡中重望',xp:90,reward:{tickets:2,insight:12}},
  {level:4,title:'名动州府',xp:180,reward:{tickets:3,insight:18}},
  {level:5,title:'海内知名',xp:300,reward:{tickets:5,insight:30}}
];

function localDay(time) {
  const date=new Date(time);
  if(!Number.isFinite(date.getTime()))throw Error('无法确定当前日期');
  return [String(date.getFullYear()).padStart(4,'0'),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}

function ledgerFor(state,now) {
  const day=localDay(Math.max(now,state.world.now));
  const old=state.merit;
  if(old && old.day>=day)return old;
  return {day,xp:old?.xp??0,counts:{scout:0,order:0,visit:0},claimed:[],rankClaims:old?.rankClaims??[]};
}

// Once rewards or actions have been saved, advancing the calendar also saves
// the date watermark, even when today's board has not been opened yet.
export function refreshMeritDay(state,now) {
  if(state.merit)state.merit=ledgerFor(state,now);
}

function completedCount(ledger,id) {
  return id==='attendance'?1:ledger.counts[id];
}

export function meritOverview(state,now=state.world.now) {
  const ledger=ledgerFor(state,now);
  const levels=ranks.map(rank=>{
    const unlocked=ledger.xp>=rank.xp;
    const claimed=rank.level===1 || ledger.rankClaims.includes(rank.level);
    return {...rank,reward:{...rank.reward},unlocked,claimed,canClaim:unlocked&&!claimed};
  });
  const current=levels.filter(rank=>rank.unlocked).pop();
  const next=levels.find(rank=>!rank.unlocked);
  const daily=tasks.map(task=>{
    const done=completedCount(ledger,task.id),claimed=ledger.claimed.includes(task.id);
    return {...task,reward:{...task.reward},done,claimed,canClaim:!claimed&&done>=task.goal};
  });
  return {
    day:ledger.day,xp:ledger.xp,level:current.level,title:current.title,
    next:next?{level:next.level,title:next.title,xp:next.xp}:null,ranks:levels,tasks:daily,
    readyDaily:daily.filter(task=>task.canClaim).length,readyRanks:levels.filter(rank=>rank.canClaim).length
  };
}

// Call only in the transaction that accepted the order or recruitment.
export function recordMeritAction(state,action,count=1,now=state.world.now) {
  if(!['scout','order','visit'].includes(action) || !Number.isSafeInteger(count) || count<1)return;
  const ledger=ledgerFor(state,now);
  for(const task of tasks){
    if(task.id===action || (action==='scout' && task.id==='order')){
      ledger.counts[task.id]=Math.min(task.goal,ledger.counts[task.id]+count);
    }
  }
  state.merit=ledger;
}

function award(state,ledger,reward) {
  if(reward.xp)ledger.xp+=reward.xp;
  if(reward.tickets)state.roster.tickets+=reward.tickets;
  if(reward.insight)state.roster.insight+=reward.insight;
  state.merit=ledger;
  return {...reward};
}

export function claimDaily(state,id,day,now=state.world.now) {
  const ledger=ledgerFor(state,now),task=tasks.find(entry=>entry.id===id);
  if(ledger.day!==day)throw Error('每日任务已刷新，请领取当日奖励');
  if(!task)throw Error('没有这项日常任务');
  if(ledger.claimed.includes(id))throw Error('今日奖励已领取');
  if(completedCount(ledger,id)<task.goal)throw Error('此项日常任务尚未完成');
  ledger.claimed.push(id);
  return award(state,ledger,task.reward);
}

export function claimRank(state,level,now=state.world.now) {
  const ledger=ledgerFor(state,now),rank=ranks.find(entry=>entry.level===Number(level));
  if(!rank || rank.level===1)throw Error('该等级没有名望赏赐');
  if(ledger.xp<rank.xp)throw Error('名望尚未达到此等级');
  if(ledger.rankClaims.includes(rank.level))throw Error('此等级赏赐已领取');
  ledger.rankClaims.push(rank.level);
  return award(state,ledger,rank.reward);
}
