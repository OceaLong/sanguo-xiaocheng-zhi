import {GENERALS,STYLES,TACTICS} from '../officers/roster.js';

const sum=counts=>counts.reduce((n,x)=>n+x,0);
const forceCount=x=>Number.isInteger(x) && x>=0;

function waves(report){
  const entries=report?.engagements;
  if(!Array.isArray(entries) || !entries.length)return [];
  const complete=entries.every(e=>Array.isArray(e.trace) && e.divisions?.length===3 &&
    forceCount(e.snapshot?.enemy?.troops) && forceCount(e.snapshot.deployed) && e.snapshot?.officers?.length===3 &&
    e.divisions.every((d,i)=>d.id===e.snapshot.officers[i].id && forceCount(d.initial) && forceCount(d.left)) &&
    e.trace.every(a=>Array.isArray(a) && a.length>=7 && forceCount(a[0]) &&
      ['officer','enemy','heal','triage','burn'].includes(a[1]) && a[3]?.length===3 &&
      (['officer','enemy','triage'].includes(a[1]) ? [0,1,2].includes(a[2]) : a[2]===-1) &&
      a[3].every(forceCount) && forceCount(a[4]) && Array.isArray(a[5]) && forceCount(a[6])));
  return complete?entries:[];
}
function frame(e,round,actorId,title,detail,counts,enemy,skills=[]){
  return {round,actorId,title,detail,team:e.team,action:skills.length>0,skills:[...skills],
    friendly:e.divisions.map((d,i)=>({id:d.id,name:GENERALS[d.id]?.name||d.id,troops:counts[i]})),
    enemy:{name:STYLES[e.snapshot.enemy.style]||'敌方部队',troops:enemy}};
}
const initial=e=>e.divisions.map(d=>d.initial);
function openingLoss(e){return e.snapshot.deployed-sum(initial(e));}

function battlefieldSettlement(report){
  const battle=report.battle;
  const isPair=v=>Array.isArray(v) && v.length===2 && v.every(forceCount);
  if(!battle || !isPair(battle.attack) || !isPair(battle.defense))return null;
  const defending=battle.action==='defend';
  return {friendly:defending?battle.defense:battle.attack,enemy:defending?battle.attack:battle.defense,
    garrison:forceCount(report.garrison?.initial) && forceCount(report.garrison?.survivors)?report.garrison:null};
}

export function replayFrames(report){
  const out=[],entries=waves(report);
  for(const [index,e] of entries.entries()){
    let last=initial(e),enemy=e.snapshot.enemy.troops,round=0;
    const name=e.snapshot.name||'第 '+(e.team+1)+' 军',opening=openingLoss(e);
    out.push(frame(e,0,null,'列阵接敌',name+'出战 '+e.snapshot.deployed+' 人，'+(opening?'阵前损兵 '+opening+' 人，':'')+'接战 '+sum(last)+' 人。',last,enemy));
    for(const [r,event,slot,left,enemyLeft,skills,rescue] of e.trace){
      round=r;
      const id=e.divisions[slot]?.id,officer=GENERALS[id]?.name||'',damage=enemy-enemyLeft;
      const restored=sum(left)-sum(last);
      let title,detail;
      switch(event){
        case 'officer':
          title=skills.length?skills.join('、'):'常规出手';
          detail=officer+'出手，造成 '+damage+' 人损失。';
          break;
        case 'enemy':
          title='敌军进攻';detail='敌军攻向'+officer+'，我方损兵 '+(rescue-restored)+' 人。';
          if(rescue)detail+='援旗救回 '+rescue+' 人。';
          if(damage)detail+='敌军受反制损兵 '+damage+' 人。';
          break;
        case 'burn':
          title='余火追伤';detail='前轮留下的火势使敌军再损 '+damage+' 人。';break;
        case 'triage':
          title='伤兵诊治';detail=officer+'所部 '+restored+' 人归队。';break;
        case 'heal':
          title='战地救护';detail='本轮共有 '+restored+' 人回到各自队中。';break;
      }
      const step=frame(e,r,event==='officer'?id:null,title,detail,left,enemyLeft,skills);
      if(event==='enemy')step.targetId=id;
      out.push(step);
      last=left;enemy=enemyLeft;
    }
    const final=index===entries.length-1;
    const detail=name+'本部接战后余 '+sum(last)+' 人，本波敌军余 '+enemy+' 人。';
    const end=frame(e,Math.max(1,round),null,'本部收兵',detail,last,enemy);
    const totals=final && battlefieldSettlement(report);
    if(totals){
      end.title='全场结算';end.settlement=totals;
      end.friendly=[{id:'friendly-total',name:'我方全军',troops:totals.friendly[1]}];
      end.enemy={name:'敌方全军',troops:totals.enemy[1]};
      end.detail=detail+(report.text||'');
    }else if(final){
      end.partial=true;end.detail+='此报未记全场结算兵力。';
    }
    out.push(end);
  }
  return out;
}

export function replayStats(report){
  return waves(report).map(e=>{
    const hasAttribution=e.trace.length>0 && e.trace.every(a=>a[7] && (a[1]!=='officer' || forceCount(a[7].base)));
    const skillRecord=name=>({name,triggers:0,damage:0,healing:0});
    const officers=e.snapshot.officers.map((o,i)=>{
      const g=GENERALS[o.id],d=e.divisions[i];
      const skillNames=[g?.signature,...(o.tactics||[]).map(id=>TACTICS[id]?.name)].filter(Boolean);
      return {id:o.id,name:g?.name||o.id,attacks:0,directDamage:0,plainHitDamage:0,skillHitDamage:0,baseDamage:0,skillDamage:0,losses:d.initial-d.left,recovered:0,
        skills:Array.from(new Set(skillNames),skillRecord)};
    });
    function getSkill(slot,name){
      const list=officers[slot].skills,known=list.find(s=>s.name===name);
      if(known)return known;
      const skill=skillRecord(name);list.push(skill);return skill;
    }
    let enemy=e.snapshot.enemy.troops,last=initial(e),ongoingDamage=0,counterDamage=0;
    const opponent={style:STYLES[e.snapshot.enemy.style]||'敌军',attacks:0,damage:0,allyRescued:0,initial:enemy,remaining:enemy,recovered:0};
    for(const [,event,slot,left,enemyLeft,skills,rescue,metric] of e.trace){
      const amount=enemy-enemyLeft;
      if(event==='officer'){
        const o=officers[slot];
        o.attacks++;o.directDamage+=amount;
        if(hasAttribution){o.baseDamage+=metric.base;o.skillDamage+=amount-metric.base;}
        if(skills.length)o.skillHitDamage+=amount;else o.plainHitDamage+=amount;
        for(const name of skills)getSkill(slot,name).triggers++;
      }else if(event==='burn')ongoingDamage+=amount;
      else if(event==='enemy'){
        opponent.attacks++;
        opponent.damage+=sum(last)-sum(left)+rescue;
        opponent.allyRescued+=rescue;
        counterDamage+=amount;officers[slot].recovered+=rescue;
      }
      else left.forEach((n,i)=>{officers[i].recovered+=n-last[i];});
      if(hasAttribution){
        for(const key of ['damage','healing'])for(const [source,name,n] of metric[key]||[]){
          getSkill(source,name)[key]+=n;
        }
      }
      enemy=enemyLeft;last=left;
    }
    const gross=e.snapshot.enemy.troops-enemy;
    const opponentNetLoss=forceCount(e.netKills)?e.netKills:gross;
    opponent.recovered=Math.max(0,gross-opponentNetLoss);
    opponent.remaining=enemy+opponent.recovered;
    const named=officers.flatMap(o=>o.skills);
    const sharedDamage=ongoingDamage+counterDamage+sum(officers.map(o=>o.skillDamage))-sum(named.map(s=>s.damage));
    const sharedHealing=sum(officers.map(o=>o.recovered))-sum(named.map(s=>s.healing));
    return {team:e.team,officers,opponent,hasAttribution,sharedDamage,sharedHealing,ongoingDamage,counterDamage,openingLoss:openingLoss(e),
      enemyRecovered:opponent.recovered,opponentNetLoss};
  });
}
