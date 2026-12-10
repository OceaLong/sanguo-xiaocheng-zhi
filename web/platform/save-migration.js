import {GENERALS,TACTICS} from '../domain/officers/roster.js';
import {ATTRIBUTES,attributeLimit,createOfficerCard,emptyAttributes} from '../domain/officers/advancement.js';

const record=value=>value!==null && typeof value==='object' && !Array.isArray(value);
const integer=n=>Number.isSafeInteger(n) && n>=0;
const reject=()=>{throw Error('无法读取武将成长存档，请保留原战局');};

function checkLedger(ledger) {
  if (!record(ledger) || Object.keys(ledger).length!==4 ||
      !Object.keys(ATTRIBUTES).every(key=>integer(ledger[key]))) reject();
  return Object.values(ledger).reduce((total,n)=>total+n,0);
}

function checkCard(id,card) {
  const general=GENERALS[id];
  if (!general || !record(card) || !integer(card.level) || card.level<1 || card.level>50 ||
      !integer(card.xp) || card.xp>=(card.level===50 ? 1 : card.level*15) ||
      !integer(card.rank) || card.rank>general.stars || !integer(card.copies) ||
      typeof card.awakened!=='boolean' || typeof card.legacySecondSlot!=='boolean' ||
      !Array.isArray(card.tactics) || card.tactics.length!==2 ||
      !card.tactics.every(id=>id==='' || Object.hasOwn(TACTICS,id)) || !record(card.spent)) reject();
  if (checkLedger(card.spent.level)>(card.level-1)*10 || checkLedger(card.spent.rank)>card.rank*10) reject();
  for(const key of Object.keys(ATTRIBUTES)) {
    if(card.spent.level[key]+card.spent.rank[key]>attributeLimit(general,key)) reject();
  }
}

function migrateCard(old) {
  if (!record(old) || !Array.isArray(old.tactics) || old.tactics.length>2) reject();
  const card=createOfficerCard();
  Object.assign(card,{rank:old.rank ?? 0,copies:old.copies ?? 0,awakened:old.awakened ?? false,
    tactics:[old.tactics[0] ?? '',old.tactics[1] ?? '']});
  card.legacySecondSlot=Boolean(card.tactics[1]) && !card.awakened;
  if (old.attributes!==undefined) {
    if (!record(old.attributes)) reject();
    card.spent.rank={...emptyAttributes(),...old.attributes};
  }
  return card;
}

export function upgradeSave(input) {
  if (![1,2].includes(input?.version) || !Number.isFinite(input.world?.now) || !record(input.roster?.owned)) {
    throw Error('无法读取此版本的战局存档');
  }
  if(input.version===2){
    for(const [id,card] of Object.entries(input.roster.owned)) checkCard(id,card);
    return {state:input,changed:false};
  }
  const state=JSON.parse(JSON.stringify(input));
  for(const [id,old] of Object.entries(state.roster.owned)){
    const card=migrateCard(old);
    checkCard(id,card);
    state.roster.owned[id]=card;
  }
  state.version=2;
  return {state,changed:true};
}
