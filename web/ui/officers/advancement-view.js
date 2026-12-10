import {advanceOfficer, allocateAttribute, advancementInfo, awakenOfficer, awakeningReason,
  attributeLimit, attributeEffect, ATTRIBUTES} from '../../domain/officers/advancement.js';

const sources={level:'本季等级点',rank:'永久进阶点'};

function selectedMaterials(ui,id) {
  return ui.awakening?.id===id ? ui.awakening.materials : ['',''];
}

function renderAwakening(ctx,general,all,p) {
  if (p.awakened || p.legacySecondSlot) {
    return '<div class="muster-detail"><h4>'+(p.awakened?'已觉醒':'旧档永久资格')+' · 第二战法格已开放</h4></div>';
  }
  const selected=selectedMaterials(ctx.ui,general.id);
  const owned=ctx.state.roster.owned;
  const candidates=Object.values(all).filter(g=>g.id!==general.id && g.stars>=general.stars && owned[g.id]?.copies>0);
  const choices=selected.map((value,slot)=>{
    const options=candidates.map(g=>{
      const short=selected[1-slot]===g.id && owned[g.id].copies===1 && value!==g.id;
      return '<option value="'+g.id+'"'+(g.id===value?' selected':'')+(short?' disabled':'')+'>'+g.name+' · '+g.stars+' 星 · 副本 '+owned[g.id].copies+' 张</option>';
    });
    return '<label class="muster-select">材料'+(slot+1)+'<select data-act="m-material" data-id="'+general.id+'" data-slot="'+slot+
      '"'+(p.busy?' disabled':'')+'><option value="">选一张副本</option>'+options.join('')+'</select></label>';
  });
  const reason=awakeningReason(ctx.state,general,selected.map(id=>all[id]));
  const deductions=reason ? '' : [...new Set(selected)].map(id=>{
    const n=selected.filter(material=>material===id).length;
    return all[id].name+' −'+n+' 张，余 '+(owned[id].copies-n)+' 张';
  }).join('；');
  return '<div class="muster-detail"><h4>觉醒 · 解锁第二战法格</h4><p class="muster-help">选择两张其他武将的副本，材料须达到 '+general.stars+
    ' 星。</p>'+choices.join('')+(deductions?'<p>目标 '+general.name+' · '+deductions+'</p>':'')+
    '<div class="muster-toolbar"><button type="button" class="btn" data-act="m-awaken" data-id="'+
    general.id+'"'+(reason?' disabled':'')+'>确认觉醒</button>'+(reason?'<small>'+reason+'</small>':'')+'</div></div>';
}

export function formatAttributeEffect(general,key,points) {
  const value=attributeEffect(general,key,points);
  switch(key){
    case 'might': return '直伤 +'+(value*100).toFixed(1)+'%';
    case 'intellect': return '通常固有发动 '+(value*100).toFixed(1)+'%';
    case 'command': return '接战减损 '+(value*100).toFixed(1)+'%';
    case 'speed': return '有效速度 '+value.toFixed(1);
  }
}

function renderAttribute(general,p,source,key,stat) {
  const assigned=p.attributes[key],space=attributeLimit(general,key)-assigned;
  const usable=Math.min(space,p.available[source]);
  const controls=[1,5,10].map(n=>{
    const preview=usable>=n ? formatAttributeEffect(general,key,assigned+n) : '';
    return '<button type="button" class="btn" data-act="m-allocate" data-id="'+general.id+
      '" data-stat="'+key+'" data-source="'+source+'" data-amount="'+n+'" aria-label="'+general.name+stat.name+
      '加'+n+'点"'+(p.busy || usable<n?' disabled':'')+' title="'+preview+'">+'+n+'</button>';
  });
  const preview=usable>0 ? '加 1 点后 · '+formatAttributeEffect(general,key,assigned+1) : space===0 ? '本项已到上限' : '所选来源暂无余点';
  return '<div class="muster-detail"><div class="muster-head"><b>'+stat.name+' +'+assigned+
    '</b><span>'+formatAttributeEffect(general,key,assigned)+'</span></div><small>等级投入 '+p.spent.level[key]+' · 进阶投入 '+p.spent.rank[key]+
    '</small><p class="muster-help">'+stat.description+'。'+preview+'。</p><div class="muster-toolbar">'+controls.join('')+'</div></div>';
}

export function renderAdvancement(ctx,general,all) {
  const p=advancementInfo(ctx.state,general);
  if (!p.owned) return '';
  const source=ctx.ui.pointSource==='rank'?'rank':'level';
  const accounts=Object.entries(sources).map(([key,label])=>'<button type="button" class="btn" data-act="m-point-source" data-id="'+
    general.id+'" data-source="'+key+'" aria-pressed="'+(source===key)+'">'+label+' · '+p.available[key]+'</button>').join('');
  const promoteDisabled=p.rank>=p.limit || p.copies<1 || p.busy;
  const promoteLabel=p.rank>=p.limit ? '已满阶' : '进阶 · 同名副本 1 张';
  const progress=p.level>=50?'已满级':p.xp+' / '+(p.level*15);
  return '<section class="muster-section" aria-label="'+general.name+'培养"><div class="muster-head"><h4>等级 '+p.level+
    ' · 经验 '+progress+'</h4><span>进阶 '+p.rank+' / '+p.limit+'</span></div>'+
    (p.level>=40 && p.level<50?'<p class="muster-help">NPC 战斗经验已达上限，后续升级需要真人 PvP。</p>':'')+
    '<div class="muster-toolbar"><button type="button" class="btn" data-act="m-promote" data-id="'+general.id+
    '"'+(promoteDisabled?' disabled':'')+'>'+promoteLabel+'</button><span>同名副本 '+p.copies+' 张</span></div>'+
    '<div class="muster-toolbar" aria-label="属性点来源">'+accounts+'</div><p class="muster-help">'+
    (p.busy?'军令执行中，归营后可培养。':source==='level'?'等级点及其投入在换季时收回。':'进阶点及其投入跨季继承。')+
    '当前待分配 '+p.available[source]+' 点。</p><div class="muster-grid">'+
    Object.entries(ATTRIBUTES).map(([key,stat])=>renderAttribute(general,p,source,key,stat)).join('')+'</div>'+
    renderAwakening(ctx,general,all,p)+'</section>';
}

export function handleAdvancement(ctx,action,el,all) {
  const data=el.dataset;
  const general=all[data.id];
  if (!general) return false;
  if(action==='m-point-source'){
    if(!Object.hasOwn(sources,data.source)) return false;
    ctx.ui.pointSource=data.source;ctx.render();return true;
  }
  if (action==='m-material') {
    if (!['0','1'].includes(data.slot)) return false;
    const materials=[...selectedMaterials(ctx.ui,general.id)];
    materials[Number(data.slot)]=el.value;
    ctx.ui.awakening={id:general.id,materials};
    ctx.render();
    return true;
  }
  ctx.act(state=>{
    if (action==='m-promote') advanceOfficer(state,general);
    else if (action==='m-awaken') {
      awakenOfficer(state,general,selectedMaterials(ctx.ui,general.id).map(id=>all[id]));
      ctx.ui.awakening=null;
    }
    else allocateAttribute(state,general,data.source,data.stat,Number(data.amount));
    ctx.ui.musterDrill=null;
  });
  return true;
}
