import {fight, FORMATIONS, getTeam, STYLES} from '../../domain/officers/roster.js';
import {TERRAIN, tileInfo} from '../../domain/campaign/world.js';
import {esc, localTime} from '../view.js';

const SEED = 1946;
const STRENGTH = 600;
const labels = ['甲','乙'];

function unavailable(info) {
  if (!info || info.owner==='player') return '请选择一处敌方或中立地块。';
  if (!info.scouted || info.troops==null || !info.style) {
    return info.reportAt==null ? '先派斥候侦察此地。' : '军情已过期，请重新侦察。';
  }
  return '';
}

function runComparison(roster,info,plans) {
  const reason = unavailable(info);
  if (reason) return {ok:false,reason};
  if (plans?.length!==2) return {ok:false,reason:'请选择两套方案。'};
  for (const [i,plan] of plans.entries()) {
    if (!plan || !Number.isInteger(plan.team) || !roster.teams[plan.team] || !Object.hasOwn(FORMATIONS,plan.formation))
      return {ok:false,reason:'方案'+labels[i]+'需要选择军队与阵形。'};
    if (!getTeam(roster,plan.team).ready)
      return {ok:false,reason:'方案'+labels[i]+'的军队需在军府编满三名武将。'};
  }
  const enemy = {kind:info.kind,terrain:info.terrain,level:info.level,style:info.style,troops:info.troops};
  const sides = plans.map(({team,formation})=>{
    const formations = [...(roster.formations || [])];
    formations[team] = formation;
    const result = fight({...roster,formations},team,STRENGTH,enemy,SEED);
    return {team,formation,won:result.won,firstRound:result.log.find(line=>line.startsWith('第1回合')) || '',
      loss:STRENGTH-result.survivors,enemyLoss:enemy.troops-result.enemyLeft,wall:enemy.kind==='city' ? result.siege : 0};
  });
  const [a,b] = sides;
  return {ok:true,seed:SEED,enemy,sides,delta:{loss:b.loss-a.loss,enemyLoss:b.enemyLoss-a.enemyLoss,wall:b.wall-a.wall}};
}

export function compareRehearsal(state,tile,plans) {
  return runComparison(state.roster,tileInfo(state,tile),plans);
}

function initialPlans(state,ui,info) {
  const team = ui.team===1 ? 1 : 0;
  const current = state.roster.formations?.[team] || 'line';
  const alternate = info.kind==='city' ? 'sappers' : 'wedge';
  return [{team,formation:current},{team,formation:current===alternate ? 'ring' : alternate}];
}

export function handleRehearsal(state,ui,el) {
  const {act,side,field} = el.dataset;
  const open = ui.rehearsal?.tile===ui.tile;
  if (act==='rehearsal-toggle' && open) { ui.rehearsal=null; return; }
  const info = tileInfo(state,ui.tile);
  if (unavailable(info)) return;
  if (act==='rehearsal-toggle') {
    ui.rehearsal={tile:ui.tile,plans:initialPlans(state,ui,info)};
    return;
  }
  if (act!=='rehearsal-set' || !open || !['0','1'].includes(side)) return;
  const plan = ui.rehearsal.plans[Number(side)];
  if (field==='team' && ['0','1'].includes(el.value)) plan.team=Number(el.value);
  if (field==='formation' && Object.hasOwn(FORMATIONS,el.value)) plan.formation=el.value;
}

function select(side,field,label,items,current) {
  const name = '方案'+labels[side]+label;
  const options = items.map(([value,title])=>'<option value="'+esc(value)+'"'+(value===current ? ' selected' : '')+'>'+esc(title)+'</option>');
  return '<label class="muster-select">'+label+'<select data-act="rehearsal-set" data-side="'+side+'" data-field="'+field+'" aria-label="'+name+'">'+options.join('')+'</select></label>';
}

function planInputs(roster,plan,side) {
  const teams = roster.teams.map((_,index)=>[index,getTeam(roster,index).name]);
  const formations = Object.entries(FORMATIONS).map(([id,form])=>[id,form.name]);
  return '<div class="muster-detail"><b>方案'+labels[side]+'</b><div class="muster-grid">'+
    select(side,'team','队伍',teams,plan.team)+select(side,'formation','阵形',formations,plan.formation)+'</div><p class="muster-info">'+
    esc(getTeam(roster,plan.team).names.join('、') || '尚未编成')+'</p></div>';
}

function planResult(side,index,city) {
  const firstLoss = side.firstRound.match(/敌损\d+，(?:我损|我军净回补)\d+/)?.[0];
  return '<article class="muster-detail"><b>方案'+labels[index]+' · '+(side.won ? '得胜' : '退兵')+
    '</b><p class="muster-info">'+(firstLoss ? '首回合'+esc(firstLoss)+'。' : '')+
    '我军总损 '+side.loss+' 人 · 守军总损 '+side.enemyLoss+' 人'+(city ? ' · 理论破墙 '+side.wall+' 点' : '')+
    '</p><details class="order-guide"><summary>查看方案'+labels[index]+'首回合</summary><p>'+esc(side.firstRound || '守军为零，双方未接战。')+'</p></details></article>';
}

const signed = n => n>0 ? '+'+n : String(n);
export function renderRehearsal(state,ui) {
  const info = tileInfo(state,ui.tile);
  if (!info || info.owner==='player') return '';
  const reason = unavailable(info);
  const open = !reason && ui.rehearsal?.tile===ui.tile;
  const toggle = '<button type="button" class="btn" data-act="rehearsal-toggle" aria-expanded="'+Boolean(open)+'"'+
    (reason ? ' disabled' : '')+'>'+(open ? '收起对照演武' : '军情对照演武')+'</button>';
  if (!open) return '<section class="muster-section">'+toggle+(reason ? '<p class="muted">'+esc(reason)+'</p>' : '')+'</section>';
  const plans = ui.rehearsal.plans;
  const result = runComparison(state.roster,info,plans);
  const city = info.kind==='city';
  let outcome = '<p class="muted">'+esc(result.reason)+'</p>';
  if (result.ok) {
    const d = result.delta;
    outcome = result.sides.map((s,i)=>planResult(s,i,city)).join('')+
      '<p class="doctrine"><b>方案乙相对方案甲</b> · 我军总损 '+signed(d.loss)+' 人，守军总损 '+signed(d.enemyLoss)+' 人'+
      (city ? '，理论破墙 '+signed(d.wall)+' 点' : '')+'。</p>';
  }
  return '<section class="muster-section">'+toggle+'<p class="muster-help">'+esc(info.name)+' · '+esc(localTime(info.reportAt))+
    '军情。'+esc(TERRAIN[info.terrain])+' '+info.level+' 级，'+esc(STYLES[info.style])+' '+info.troops+' 人。两案各用 '+STRENGTH+' 兵，种子 '+SEED+
    '，沿用队内武将、分兵与战法。演武免费。</p>'+plans.map((plan,i)=>planInputs(state.roster,plan,i)).join('')+
    '<div aria-live="polite">'+outcome+'</div><p class="muster-help">推演从两军接战开始。开战前的伏击与拒马、到达时的增援、城粮与守法对实际破墙的影响，在正式军令抵达时结算。</p></section>';
}
