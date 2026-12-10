import {officerPainting} from './officer-art.js';
import {recordMeritAction} from '../../domain/campaign/merit.js';
import {
  GENERALS, TACTICS, STYLES, EFFECTS, getTeam, setSlot, equipTactic,
  learnTactic, setWish, recruit, verifyDraw, setRecruitPool, FORMATIONS, setFormation, fight, enlistShendu,
  COMMAND_LIMIT, commandUsed, ALLOCATIONS, setAllocation, divisionStrength,
} from '../../domain/officers/roster.js';
import {canUseTacticSlot} from '../../domain/officers/advancement.js';
import {formationCards,formationOverview,officerHero,attributeSources,positionNames} from './formation-view.js';
import {manualLibrary,stores,eligibleReceivers,officerTacticDetail} from './armory.js';
import {recruitCatalog} from './recruit-catalog.js';
import {drawGrade,drawReward,lastVisit,receiptLink,receiptPoolName,renderReceipt} from './recruit-receipt.js';
import {galleryFactions,officerGallery,paintingRoom} from './officer-gallery.js';
import {renderOfficerLife} from './officer-lives.js';
import {handleAdvancement, renderAdvancement} from './advancement-view.js';

const teamNumbers = ['一', '二'];


function selectOption(value, label, active, blocked = false) {
  return `<option value="${value}"${active ? ' selected' : ''}${blocked ? ' disabled' : ''}>${label}</option>`;
}

function stamp(general) {
  return `<span class="muster-seal stars-${general.stars}" data-officer="${general.id}" aria-hidden="true">${general.faction}</span>`;
}

function identity(general) {
  return `<div class="muster-line">${stamp(general)}<div class="muster-identity">
    <strong class="muster-name">${general.name}</strong>
    <span class="muster-label">${general.stars} 星 · ${general.faction} · ${STYLES[general.style]} · ${general.role}</span>
  </div></div>`;
}

function officerStats(general) {
  return `<div class="muster-stats"><span>基础统率 <b>${general.command}</b></span><span>基础速度 <b>${general.speed}</b></span><span>统御 <b>${general.cost}</b></span></div>
    <p class="muster-info"><b>固有 · ${general.signature}</b><br>${EFFECTS[general.effect]}</p>`;
}

function tacticSelector(roster, general, slot, busy) {
  const card=roster.owned[general.id];
  if (!canUseTacticSlot(card,slot)) return '<div class="muster-select"><span>战法二 · 待觉醒</span><button class="btn" data-act="m-officer-growth" data-id="'+general.id+'">查看觉醒条件</button></div>';
  const tactics = card.tactics;
  const equipped = TACTICS[tactics[slot]];
  const options = roster.learned.map(id => selectOption(id, TACTICS[id].name, tactics[slot] === id, canUseTacticSlot(card,1-slot) && tactics[1-slot] === id));
  return `<label class="muster-select"><span>战法${slot ? '二' : '一'}</span>
    <select aria-label="${general.name}战法${slot+1}" data-act="m-equip" data-id="${general.id}" data-slot="${slot}" ${busy ? 'disabled' : ''}>
    ${selectOption('', '未装备', !tactics[slot])}${options.join('')}</select></label>
    ${equipped ? `<p class="muster-help">${equipped.trigger}</p><button class="btn" data-act="m-officer-tactic" data-id="${general.id}" data-slot="${slot}">查看${equipped.name}</button>` : ''}`;
}

function officerSlot(roster, team, slot, busy, strength) {
  const id = roster.teams[team][slot];
  const general = GENERALS[id];
  const options = Object.keys(roster.owned).map(candidate => {
    const assigned = roster.teams.findIndex(ids => ids.includes(candidate));
    const occupied = assigned >= 0 && candidate !== id;
    const tooHeavy = commandUsed(roster,team) - (general?.cost||0) + GENERALS[candidate].cost > COMMAND_LIMIT;
    const reason = occupied ? ' · 第' + teamNumbers[assigned] + '军在任' : tooHeavy ? ' · 超出统御' : '';
    return selectOption(candidate, GENERALS[candidate].name + ' · ' + GENERALS[candidate].stars + ' 星' + reason, candidate === id, occupied || tooHeavy);
  });
  return `<article class="muster-officer">
    <label class="muster-select"><span class="muster-label">${positionNames[slot]}</span>
    <select aria-label="第${teamNumbers[team]}军${positionNames[slot]}" data-act="m-slot" data-team="${team}" data-slot="${slot}" ${busy ? 'disabled' : ''}>
    ${selectOption('', '空位 · 卸任', !id)}${options.join('')}</select></label>
    ${general ? '<div class="muster-label">本部领兵 '+strength+'</div>' + identity(general) + officerStats(general) + tacticSelector(roster, general, 0, busy) + tacticSelector(roster, general, 1, busy) : '<p class="muster-help">选择一位在营武将领兵。</p>'}
  </article>`;
}

function listFilter(ui, key, label, values, names = {}) {
  return `<label class="muster-select">${label}<select data-act="m-filter" data-key="${key}">
    ${selectOption('','全部',!ui[key])}${values.map(id=>selectOption(id,names[id] || id,ui[key]===id)).join('')}</select></label>`;
}

function dossier(ctx,g) {
  const roster=ctx.state.roster,card=roster.owned[g.id];
  const team=roster.teams.findIndex(ids=>ids.includes(g.id));
  const busy=Boolean(ctx.state.world?.armies?.[team]?.busy);
  const guestAction = g.id === 'shendu' ? `<p>川陵渡口校尉 · 原创客将</p>${card?
    '<button class="btn" data-act="m-show-edit">安排将位</button>':
    '<button class="btn primary" data-act="m-guest-enlist">招入麾下</button><small>免费入营 · 保留当前编队</small>'}` : '';
  return `<article class="panel dossier" id="officer-detail">
    <header class="muster-head"><h3>武将详情</h3><div class="muster-toolbar">
      <button class="btn" data-act="m-painting" data-id="${g.id}">人物全幅</button>
      <button class="btn" data-act="m-life" data-id="${g.id}" aria-label="阅读${g.name}列传">列传</button>
      <button class="btn" data-act="m-close-inspection">${ctx.ui.musterSection==='officers'?'返回图鉴':ctx.ui.musterSection==='stores'?'返回物资库':'返回队伍'}</button></div></header>
    ${guestAction}${officerHero(ctx.state,g)}<button class="btn" data-act="m-officer-tactic" data-id="${g.id}" data-slot="-1">查看固有战法 · ${g.signature}</button>${ctx.ui.nativeScene?`<table><thead><tr><th>基础统率</th><th>基础速度</th><th>统御</th></tr></thead><tbody><tr><td>${g.command}</td><td>${g.speed}</td><td>${g.cost}</td></tr></tbody></table>`:''}${attributeSources(ctx.state,g)}
    ${card?`<section class="dossier-loadout"><h3>装备战法</h3><div class="muster-grid">
      <div>${tacticSelector(roster,g,0,busy)}</div><div>${tacticSelector(roster,g,1,busy)}</div></div></section>
      ${renderAdvancement(ctx,g,GENERALS)}`:''}</article>`;
}

const drillFields = {plain:'平原', hill:'丘陵', forest:'林地', water:'水泽', city:'城关'};
const drillStrengths = {'400':'斥候营 · 400', '600':'校尉营 · 600', '800':'精兵营 · 800'};

function drillScenario(ui) {
  return {terrain:ui.musterField || 'plain', style:ui.musterEnemyStyle || 'archer',
    troops:Number(ui.musterStrength || 600), level:3, kind:ui.musterField === 'city' ? 'city' : 'land'};
}

function drillPage(ctx, team, teamTabs) {
  const roster = ctx.state.roster;
  const enemy = drillScenario(ctx.ui);
  const result = ctx.ui.musterDrill;
  const inputs = [
    ['地形', 'musterField', drillFields, enemy.terrain],
    ['敌方兵种', 'musterEnemyStyle', STYLES, enemy.style],
    ['敌方编制', 'musterStrength', drillStrengths, String(enemy.troops)],
  ].map(([label,key,choices,value]) => `<label class="muster-select">${label}<select data-act="m-drill-set" data-key="${key}">
    ${Object.entries(choices).map(([id,title])=>selectOption(id,title,value===id)).join('')}</select></label>`);
  const formation = FORMATIONS[roster.formations?.[team] || 'line'];
  return `<section class="panel muster-section"><div class="muster-head"><h3>校场演练</h3><div class="muster-toolbar muster-teams">${teamTabs.join('')}</div></div>
    <div class="muster-head"><b>${getTeam(roster,team).name} · ${formation.name}</b><span>演练编制 600</span></div>
    <p class="muster-help">校场固定军势与初始兵力。调整阵型、战法后可复演比较，演练不消耗部队与物资。</p>
    <div class="muster-grid">${inputs.join('')}</div>
    <div><button class="btn primary" data-act="m-drill-run" ${getTeam(roster,team).ready ? '' : 'disabled'}>推演交锋</button></div>
    ${result ? `<article class="muster-detail" aria-live="polite"><h4>${result.won ? '演练得胜' : '演练退兵'}</h4>
        ${result.log.map(line=>`<p class="muster-info">${line}</p>`).join('')}</article>` : ''}</section>`;
}

function armyView(ctx) {
  const roster = ctx.state.roster;
  const team = ctx.ui.musterTeam === 1 ? 1 : 0;
  const info = getTeam(roster, team);
  const army = ctx.state.world.armies[team];
  const leader = GENERALS[roster.teams[team][0]];
  const sections = [['formation', '队伍编成'], ['manuals', '战法库'], ['officers', '武将图鉴'], ['drill', '校场演练'], ['stores','物资库']];
  const section = ctx.ui.musterSection || 'formation';
  const tabs = sections.map(([id, title]) => `<button class="btn" aria-pressed="${id === section}" data-act="m-section" data-section="${id}">${title}</button>`);
  const teamTabs = roster.teams.map((_, i) => `<button class="btn" data-act="m-team" data-team="${i}" aria-pressed="${team === i}">第${teamNumbers[i]}军 · ${getTeam(roster,i).name}</button>`);
  const header=`<section class="panel muster-sections"><h2>军府</h2><div class="muster-toolbar muster-teams">${tabs.join('')}</div></section>`;
  if(GENERALS[ctx.ui.musterTactic?.id])return header+officerTacticDetail(ctx,GENERALS[ctx.ui.musterTactic.id],ctx.ui.musterTactic.slot);
  if(GENERALS[ctx.ui.musterPainting])return paintingRoom(ctx,GENERALS[ctx.ui.musterPainting]);
  const life=GENERALS[ctx.ui.musterLife];
  if(life)return header+`<section class="panel dossier dossier-life"><header class="muster-head"><h3>${life.name}列传</h3>
      <button class="btn" data-act="m-close-inspection">返回武将详情</button></header><div class="life-layout">
      <button class="life-portrait" data-officer="${life.id}" data-act="m-painting" data-id="${life.id}" aria-label="查看${life.name}完整人物画"><img src="${officerPainting(life.id)}" alt=""><span>人物全幅</span></button>${renderOfficerLife(life.id)}</div></section>`;
  if(GENERALS[ctx.ui.musterDossier])return header+dossier(ctx,GENERALS[ctx.ui.musterDossier]);
  if(section==='formation' && ctx.ui.musterOverview)return header+formationOverview(roster,team);
  if(section==='manuals')return header+manualLibrary(ctx,listFilter);
  if(section==='officers')return GENERALS[ctx.ui.musterOfficer]?header+dossier(ctx,GENERALS[ctx.ui.musterOfficer]):officerGallery(ctx,listFilter);
  if(section==='stores')return header+stores(ctx);
  if(section==='drill')return header+drillPage(ctx,team,teamTabs);
  const stance = roster.formations?.[team] || 'line';
  const stances = Object.entries(FORMATIONS).map(([id,form])=>selectOption(id,form.name,stance===id));
  const allocation = roster.allocations?.[team] || 'equal';
  const allotments = Object.entries(ALLOCATIONS).map(([id,entry])=>selectOption(id,entry.name+' · '+entry.shares.join('／'),allocation===id));
  const strengths = divisionStrength(roster,team,army.troops);
  const formation = `<section class="panel formation-sheet"><div class="formation-top"><div class="muster-toolbar muster-teams">${teamTabs.join('')}</div>
      <div class="muster-toolbar"><button class="btn" data-act="m-overview">阵容总览</button>
      <button class="btn" data-act="m-dossier" data-id="shendu">客将小城</button>
      <button class="btn" data-act="m-show-edit" aria-expanded="${Boolean(ctx.ui.musterEditing)}">${ctx.ui.musterEditing?'收起调整':'调整编成'}</button></div></div>
    ${formationCards(roster,team,strengths)}
    <div class="formation-strength"><span>兵力 <b>${army.troops} ／ ${army.capacity}</b></span><span>统御 <b>${commandUsed(roster,team)} ／ ${COMMAND_LIMIT}</b></span>
      <span>${leader?STYLES[leader.style]+'领队':'主将空缺'}</span><b>${army.busy?'执行军令中':info.ready?'驻营待命':'待补将位'}</b></div>
    <div class="formation-controls"><label class="muster-select">阵型<select aria-label="队伍阵型" data-act="m-formation" data-team="${team}" ${army.busy?'disabled':''}>${stances.join('')}</select></label>
      <label class="muster-select">分兵<select aria-label="分兵比例" data-act="m-allocation" data-team="${team}" ${army.busy?'disabled':''}>${allotments.join('')}</select></label></div>
    <section class="formation-editor" ${ctx.ui.musterEditing?'':'hidden'}><h3>调整将位与战法</h3>
      <p class="muster-help">${army.busy?'部队执行任务中，归营后可调整。':'跨队调将时，先在原队卸任。'}</p>
      <div class="muster-grid">${roster.teams[team].map((_,slot)=>officerSlot(roster,team,slot,army.busy,strengths[slot])).join('')}</div></section></section>`;
  return header+formation;
}

function history(ctx) {
  const roster = ctx.state.roster;
  if (!roster.history.length) return `<section class="panel muster-section"><h3>招募记录</h3><p class="muster-help">尚无来访记录。</p></section>`;
  const pages = Math.ceil(roster.history.length / 10);
  const page = Math.min(ctx.ui.musterPage || 0, pages-1);
  const end = roster.history.length - page * 10;
  const rows = roster.history.slice(Math.max(0,end-10),end).reverse();
  const audit = ctx.ui.musterAudit === true;
  const entries = rows.map(draw => {
    const g = GENERALS[draw.id];
    return `<div class="muster-record"><span class="muster-label">第 ${draw.seq} 招</span><strong>${g.name}</strong>
      <span>${receiptPoolName(draw)} · ${drawGrade(draw)} · ${draw.reason}${g.stars === 5 && g.id === draw.wish ? ' · 心愿' : ''}</span>
      <small>${drawReward(draw)}</small>
      ${audit ? `<code>${verifyDraw(draw) ? '复算相符' : '复算异常'} · 第${draw.poolVersion || 1}版 · ${draw.before.toString(16).padStart(8,'0')} → ${draw.after.toString(16).padStart(8,'0')}</code>` : ''}</div>`;
  });
  return `<section class="panel muster-section"><div class="muster-head"><h3>招募记录</h3>
      <button class="btn" data-act="m-audit" aria-pressed="${audit}">${audit ? '收起复算' : '复算本页'}</button></div>
    ${audit ? '<p class="muster-help">按每招留存的随机状态、保底与心愿记录重算。十六进制数为招募前后的随机状态。</p>' : ''}
    <div>${entries.join('')}</div>
    ${pages > 1 ? `<div class="muster-toolbar"><button class="btn" data-act="m-page" data-page="${page-1}" ${page===0?'disabled':''}>较新</button>
      <small>${page+1} ／ ${pages}</small><button class="btn" data-act="m-page" data-page="${page+1}" ${page+1===pages?'disabled':''}>较早</button></div>` : ''}
    </section>`;
}

function recruitView(ctx) {
  if(ctx.ui.recruitReceipt && ctx.state.roster.lastCount)return renderReceipt(ctx.state.roster,ctx.ui);
  return recruitCatalog(ctx)+receiptLink(ctx.state.roster)+history(ctx);
}

export function renderMuster(ctx, tab) {
  return `<div class="muster-view">${tab === 'recruit' ? recruitView(ctx) : armyView(ctx)}</div>`;
}

function assertIdle(world, index) {
  if (!world.armies[index] || world.armies[index].busy) throw new Error('军令执行中，归营后可调整');
}

export function backFromMuster(ui) {
  if(ui.musterTactic){ui.musterTactic=null;return true;}
  if(ui.musterPainting){ui.musterPainting=null;ui.musterZoomed=false;return true;}
  if(ui.musterLife){ui.musterLife=null;return true;}
  if(ui.musterDossier){ui.musterDossier=null;return true;}
  if(ui.musterOverview){ui.musterOverview=false;return true;}
  if(ui.musterManual){ui.musterManual=null;ui.manualSlot=null;return true;}
  if(ui.musterEditing){ui.musterEditing=false;return true;}
  if(ui.musterSection==='officers' && ui.musterOfficer){
    ui.musterOfficer=null;
    globalThis.requestAnimationFrame?.(()=>{
      const library=globalThis.document?.querySelector('.officer-gallery .muster-library');
      if(library)library.scrollLeft=ui.musterGalleryOffset||0;
    });
    return true;
  }
  if(ui.musterSection==='officers'){ui.musterSection='formation';return true;}
  return false;
}

export function handleMuster(ctx, action, el) {
  const {roster} = ctx.state;
  const data = el.dataset;
  switch (action) {
    case 'm-promote': case 'm-allocate': case 'm-awaken': case 'm-material': case 'm-point-source':
      return handleAdvancement(ctx,action,el,GENERALS);
    case 'm-dossier':
      if(!GENERALS[data.id])return false;
      Object.assign(ctx.ui,{musterDossier:data.id,musterSection:'formation',musterLife:null,musterOverview:false,musterEditing:false,musterTactic:null});
      break;
    case 'm-officer-tactic': {
      const slot=Number(data.slot),g=GENERALS[data.id],card=roster.owned[data.id];
      if(!g || ![-1,0,1].includes(slot) || slot!==-1 && (!canUseTacticSlot(card,slot) || !TACTICS[card.tactics[slot]]))return false;
      if(!ctx.ui.musterDossier && !ctx.ui.musterOfficer)ctx.ui.musterDossier=data.id;
      ctx.ui.musterTactic={id:data.id,slot};
      break;
    }
    case 'm-clear-officer-tactic': {
      const slot=Number(data.slot);
      if(![0,1].includes(slot) || ctx.ui.musterTactic?.id!==data.id || ctx.ui.musterTactic.slot!==slot)return false;
      ctx.act(({world,roster})=>{
        const team=roster.teams.findIndex(ids=>ids.includes(data.id));
        if(team>=0)assertIdle(world,team);
        equipTactic(roster,data.id,slot,'');
        ctx.ui.musterTactic=null;
      });
      return true;
    }
    case 'm-painting':
      if(!GENERALS[data.id])return false;
      ctx.ui.musterPainting=data.id;ctx.ui.musterZoomed=false;break;
    case 'm-paint-zoom': ctx.ui.musterZoomed=!ctx.ui.musterZoomed;break;
    case 'm-life':
      if(!GENERALS[data.id])return false;
      ctx.ui.musterPainting=null;ctx.ui.musterZoomed=false;
      ctx.ui.musterLife=data.id;
      if(ctx.ui.musterSection==='officers')ctx.ui.musterOfficer=data.id;
      else ctx.ui.musterDossier=data.id;
      break;
    case 'm-overview': ctx.ui.musterOverview=true;ctx.ui.musterDossier=null;ctx.ui.musterEditing=false;break;
    case 'm-guest-enlist':
      ctx.act(({roster})=>enlistShendu(roster));
      return true;
    case 'm-show-edit':
      if(ctx.ui.musterDossier || ctx.ui.musterOfficer){
        Object.assign(ctx.ui,{musterSection:'formation',musterDossier:null,musterOfficer:null,musterEditing:true});
      }else ctx.ui.musterEditing=!ctx.ui.musterEditing;
      break;
    case 'm-close-inspection': backFromMuster(ctx.ui);break;
    case 'm-officer-growth':
      if(ctx.ui.musterSection!=='officers' && ctx.ui.musterSection!=='stores'){
        Object.assign(ctx.ui,{musterSection:'formation',musterDossier:data.id,musterLife:null,musterEditing:false});
      }
      break;
    case 'm-team':
      Object.assign(ctx.ui,{musterTeam:Number(data.team),musterDrill:null,musterDossier:null,musterLife:null,musterEditing:false,musterOverview:false,musterTactic:null});
      break;
    case 'm-section':
      Object.assign(ctx.ui,{musterSection:data.section,musterGalleryFilters:false,musterPainting:null,musterZoomed:false,musterManual:null,manualSlot:null,musterOfficer:null,musterDossier:null,musterLife:null,musterOverview:false,musterEditing:false,musterTactic:null});break;
    case 'm-gallery-faction':
      if(data.faction!=='' && !galleryFactions.includes(data.faction))return false;
      ctx.ui.musterGalleryFilters=false;ctx.ui.musterFaction=data.faction;break;
    case 'm-gallery-options': ctx.ui.musterGalleryFilters=!ctx.ui.musterGalleryFilters;break;
    case 'm-gallery-posted': ctx.ui.musterGalleryFilters=false;ctx.ui.musterPosted=!ctx.ui.musterPosted;break;
    case 'm-officer-search': ctx.ui.musterQuery=el.value.trim().slice(0,80);break;
    case 'm-gallery-clear': Object.assign(ctx.ui,{musterQuery:'',musterPosted:false,musterGalleryFilters:false,musterRole:'',musterStars:'',musterFaction:''});break;
    case 'm-catalog': ctx.ui.musterAll = data.filter === 'all'; break;
    case 'm-filter':
      if (!['manualMechanic','manualSuitable','manualTarget','musterFaction','musterRole','musterStars'].includes(data.key)) return false;
      if(data.key==='musterRole'||data.key==='musterStars')ctx.ui.musterGalleryFilters=true;
      ctx.ui[data.key] = el.value;
      break;
    case 'm-manual':
      if(!Object.hasOwn(TACTICS,data.id))return false;
      ctx.ui.musterManual=data.id;ctx.ui.manualSlot=null;break;
    case 'm-manual-slot': ctx.ui.manualSlot=el.value;break;
    case 'm-search': ctx.ui.manualQuery=el.value.trim().slice(0,80);break;
    case 'm-reset-manuals':
      Object.assign(ctx.ui,{manualQuery:'',manualSuitable:'',manualTarget:'',manualMechanic:''});break;
    case 'm-store-officer':
      if(!roster.owned[data.id])return false;
      ctx.ui.musterDossier=data.id;break;
    case 'm-store-receiver': {
      const material=GENERALS[data.material],target=GENERALS[el.value];
      if(!material || !target || !roster.owned[material.id]?.copies || !eligibleReceivers(ctx.state,material).includes(target))return false;
      ctx.ui.musterDossier=target.id;
      ctx.ui.awakening={id:target.id,materials:[material.id,'']};break;
    }
    case 'm-inspect':
      if(!GENERALS[data.id])return false;
      ctx.ui.musterTactic=null;
      ctx.ui.musterGalleryOffset=el.closest?.('.muster-library')?.scrollLeft||0;
      ctx.ui.musterOfficer=data.id;break;
    case 'm-audit': ctx.ui.musterAudit = !ctx.ui.musterAudit; break;
    case 'm-page': ctx.ui.musterPage = Math.max(0, Number(data.page)); break;
    case 'm-drill-set':
      if (!['musterField','musterEnemyStyle','musterStrength'].includes(data.key)) return false;
      ctx.ui[data.key] = el.value;
      ctx.ui.musterDrill = null;
      break;
    case 'm-drill-run': {
      const team = ctx.ui.musterTeam === 1 ? 1 : 0;
      ctx.ui.musterDrill = fight(roster,team,600,drillScenario(ctx.ui),1946);
      break;
    }
    case 'm-allocation':
      ctx.act(({world,roster}) => {
        assertIdle(world,Number(data.team));
        setAllocation(roster,Number(data.team),el.value);
        ctx.ui.musterDrill = null;
      });
      return true;
    case 'm-formation':
      ctx.act(({world,roster}) => {
        assertIdle(world, Number(data.team));
        setFormation(roster, Number(data.team), el.value);
        ctx.ui.musterDrill = null;
      });
      return true;
    case 'm-slot':
      ctx.act(({world,roster}) => {
        assertIdle(world, Number(data.team));
        setSlot(roster, Number(data.team), Number(data.slot), el.value);
        ctx.ui.musterDrill = null;
      });
      return true;
    case 'm-equip': case 'm-apply-manual':
      ctx.act(({world,roster}) => {
        const team = roster.teams.findIndex(ids => ids.includes(data.id));
        if (team >= 0) assertIdle(world,team);
        const tactic=action==='m-apply-manual'?ctx.ui.musterManual:el.value;
        if(action==='m-apply-manual' && !Object.hasOwn(TACTICS,tactic))throw Error('请先选择战法');
        equipTactic(roster,data.id,Number(data.slot),tactic);
        if(action==='m-apply-manual')ctx.ui.manualSlot=data.id+':'+data.slot;
        ctx.ui.musterDrill = null;
      });
      return true;
    case 'm-learn': ctx.act(({roster}) => learnTactic(roster, data.id)); return true;
    case 'm-pool':
      ctx.act(({roster})=>{setRecruitPool(roster,data.id);ctx.ui.recruitMembers=false;ctx.ui.recruitTier=0;});
      return true;
    case 'm-pool-stars': ctx.ui.recruitTier=Number(data.tier);break;
    case 'm-pool-members': ctx.ui.recruitMembers=!ctx.ui.recruitMembers;break;
    case 'm-wish': ctx.act(({roster}) => setWish(roster, el.value)); return true;
    case 'm-receipt-open':
      if(!lastVisit(roster).length)return false;
      ctx.ui.recruitReceipt=true;ctx.ui.recruitFocus=null;break;
    case 'm-receipt-card': {
      const draw=lastVisit(roster).find(row=>row.seq===Number(data.seq));
      if(!ctx.ui.recruitReceipt || !draw)return false;
      ctx.ui.recruitFocus=draw.seq;break;
    }
    case 'm-receipt-overview': ctx.ui.recruitFocus=null;break;
    case 'm-receipt-close': ctx.ui.recruitReceipt=false;ctx.ui.recruitFocus=null;break;
    case 'm-draw': {
      // Only a button from the current receipt may start another batch here.
      if(ctx.ui.recruitReceipt && Number(data.after)!==roster.total)return true;
      const previous=roster.total;
      ctx.act(state=>{
        const draws=recruit(state.roster,Number(data.count));
        if(Number.isFinite(state.world?.now))recordMeritAction(state,'visit',draws.length,ctx.clock?.()??state.world.now);
        return draws;
      });
      if(ctx.state.roster.total===previous)return true;
      const recent=lastVisit(ctx.state.roster);
      ctx.ui.musterPage=0;
      ctx.ui.recruitReceipt=true;
      ctx.ui.recruitFocus=recent.find(draw=>draw.stars===5)?.seq??null;
      break;
    }
    default: return false;
  }
  ctx.render();
  if(action==='m-pool-members'){
    if(ctx.ui.recruitMembers)globalThis.document?.getElementById('pool-members')?.scrollIntoView({block:'start'});
    else globalThis.window?.scrollTo(0,0);
  }
  if(action==='m-show-edit' && ctx.ui.musterEditing)globalThis.document?.querySelector('.formation-controls')?.scrollIntoView({block:'start'});
  if(['m-dossier','m-life','m-overview','m-close-inspection','m-section','m-team','m-inspect','m-manual','m-store-officer'].includes(action))globalThis.window?.scrollTo(0,0);
  if(action==='m-store-receiver')globalThis.document?.querySelector('#officer-detail [data-act="m-material"]')?.closest('.muster-detail')?.scrollIntoView({block:'start'});
  if(action==='m-officer-growth' || action==='m-store-officer')globalThis.document?.querySelector('#officer-detail [aria-label$="培养"]')?.scrollIntoView({block:'start'});
  return true;
}
