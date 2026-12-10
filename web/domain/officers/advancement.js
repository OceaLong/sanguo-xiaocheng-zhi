export const POINTS_PER_RANK = 10;
export const ATTRIBUTES = {
  might:{name:'武力',description:'每点使本部直接伤害提高 0.4%'},
  intellect:{name:'智略',description:'每点使固有战法发动率提高 0.2 个百分点'},
  command:{name:'统率',description:'每点使本部分摊的接战损兵减少 0.3%'},
  speed:{name:'速度',description:'每点使本部有效速度提高 0.2'}
};
export function emptyAttributes() {
  return {might:0,intellect:0,command:0,speed:0};
}
export function createOfficerCard() {
  return {level:1,xp:0,rank:0,copies:0,awakened:false,legacySecondSlot:false,
    spent:{level:emptyAttributes(),rank:emptyAttributes()},tactics:['','']};
}
export function canUseTacticSlot(card,slot) {
  return Boolean(card && (slot===0 || (slot===1 && (card.awakened===true || card.legacySecondSlot===true))));
}
export function attributeLimit(general,key) {
  // Base signature chance is 32% plus 0.2 percentage points per command.
  // The original guest could invest up to 204 intellect before his five-star promotion.
  const baseCommand = general.id === 'shendu' ? 86 : general.command;
  return key==='intellect' ? 290-baseCommand : 150;
}
export function officerAttributes(card) {
  const totals=emptyAttributes();
  for (const key of Object.keys(totals)) {
    totals[key]=(card?.spent?.level?.[key] || 0)+(card?.spent?.rank?.[key] || 0);
  }
  return totals;
}
export function attributeEffect(general,key,points) {
  switch(key) {
    case 'might': return Math.min(.60,points*.004);
    case 'intellect': return Math.min(.90,.32 + general.command/500 + points*.002);
    case 'command': return Math.min(.45,points*.003);
    case 'speed': return general.speed + Math.min(30,points*.2);
  }
}
export function effectiveAttributes(general,card) {
  const points=officerAttributes(card);
  return {damageBonus:attributeEffect(general,'might',points.might),
    signatureChance:attributeEffect(general,'intellect',points.intellect),
    lossReduction:attributeEffect(general,'command',points.command),
    speed:attributeEffect(general,'speed',points.speed)};
}

export function advancementInfo(state,general) {
  const card=state.roster.owned[general.id];
  const rank=card?.rank || 0, level=card?.level || 1;
  const spent=card?.spent || {level:emptyAttributes(),rank:emptyAttributes()};
  const used=ledger=>Object.values(ledger).reduce((sum,n)=>sum+n,0);
  const available={level:(level-1)*10-used(spent.level),rank:rank*POINTS_PER_RANK-used(spent.rank)};
  const team=state.roster.teams.findIndex(ids=>ids.includes(general.id));
  const busy=Boolean(state.world?.armies?.[team]?.busy);
  return {owned:Boolean(card),rank,level,xp:card?.xp || 0,limit:general.stars,copies:card?.copies || 0,
    awakened:card?.awakened===true,legacySecondSlot:card?.legacySecondSlot===true,
    attributes:officerAttributes(card),spent,available,busy};
}
export function resetSeasonGrowth(card) {
  card.level=1;
  card.xp=0;
  card.spent.level=emptyAttributes();
}

function editable(state,general) {
  const info=advancementInfo(state,general);
  if (!info.owned) throw Error('尚未招募这位武将');
  if (info.busy) throw Error('军令执行中，归营后可培养');
  return info;
}

export function advanceOfficer(state,general) {
  const info=editable(state,general);
  if (info.rank>=info.limit) throw Error('武将已满阶');
  if (info.copies<1) throw Error('需要一张同名副本');
  const card=state.roster.owned[general.id];
  card.copies=info.copies-1;
  card.rank=info.rank+1;
}

export function allocateAttribute(state,general,source,key,amount) {
  const info=editable(state,general);
  if (!['level','rank'].includes(source) || !Object.hasOwn(ATTRIBUTES,key) ||
      !Number.isSafeInteger(amount) || amount<1) throw Error('请选择有效的点数来源、属性及正整数点数');
  if (info.available[source]<amount) throw Error('所选来源的可分配属性点不足');
  const space=attributeLimit(general,key)-info.attributes[key];
  if (amount>space) throw Error('该属性效果已受上限约束，最多还能投入 '+Math.max(0,space)+' 点');
  const card=state.roster.owned[general.id];
  card.spent[source][key]+=amount;
}

export function awakeningReason(state,general,materials) {
  const info=advancementInfo(state,general);
  if (!info.owned) return '尚未招募这位武将';
  if (info.busy) return '军令执行中，归营后可觉醒';
  if (info.awakened) return '武将已觉醒';
  if (info.legacySecondSlot) return '旧档已永久开放第二格';
  if (materials.length!==2 || materials.some(material=>!material)) return '请手动选择两份副本';
  for (const material of materials) {
    if (material.id===general.id) return '觉醒需要其他武将的副本';
    if (material.stars<general.stars) return '材料星级需达到本将星级';
    const required=materials.filter(m=>m.id===material.id).length;
    if ((state.roster.owned[material.id]?.copies || 0)<required) return material.name+'的副本不足';
  }
  return '';
}

export function awakenOfficer(state,general,materials) {
  const reason=awakeningReason(state,general,materials);
  if (reason) throw Error(reason);
  for (const material of materials) state.roster.owned[material.id].copies--;
  state.roster.owned[general.id].awakened=true;
}
