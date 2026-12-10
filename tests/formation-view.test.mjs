import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoster,GENERALS,RECRUIT_POOLS,recruit,commandUsed,COMMAND_LIMIT} from '../web/domain/officers/roster.js';
import {advance,createSeasonWorld,order} from '../web/domain/campaign/world.js';
import {renderMuster,handleMuster} from '../web/ui/officers/muster.js';
import {upgradeSave} from '../web/platform/save-migration.js';
import {beginNextSeason} from '../web/domain/campaign/succession.js';

function fixture(){
  const state={roster:createRoster(1),world:createSeasonWorld(1000,77)};
  const ctx={state,ui:{},render(){},act(fn){fn(state);}};
  return {ctx,page:()=>renderMuster(ctx,'army'),act:(action,data)=>handleMuster(ctx,action,{dataset:data})};
}

test('a returning player can enlist the guest once, deploy him, and keep him next season without changing draws',()=>{
  const {ctx,page,act}=fixture();
  const {roster}=ctx.state;
  const original=structuredClone(roster);
  assert.equal(GENERALS.shendu.name,'小城');
  assert.equal(GENERALS.shendu.stars,5);
  assert.equal(GENERALS.shendu.cost,5);
  for(const pool of Object.values(RECRUIT_POOLS))assert.ok(!pool.members.some(g=>g.id==='shendu'));
  assert.match(page(),/>客将小城</);
  act('m-dossier',{id:'shendu'});
  assert.match(page(),/招入麾下/);
  act('m-guest-enlist',{});
  const {shendu,...originalOfficers}=roster.owned;
  assert.equal(shendu.level,1);
  assert.deepEqual({...roster,owned:originalOfficers},original);
  act('m-guest-enlist',{});
  assert.equal(roster.owned.shendu,shendu);
  assert.doesNotMatch(page(),/招入麾下/);
  assert.deepEqual(recruit(roster,5),recruit(original,5));
  act('m-show-edit',{});
  assert.equal(ctx.ui.musterEditing,true);
  handleMuster(ctx,'m-slot',{dataset:{team:'0',slot:'0'},value:'shendu'});
  assert.ok(order(ctx.state,'march',{team:0,tile:13}).ok);
  advance(ctx.state,ctx.state.world.armies[0].busy.at);
  const report=ctx.state.world.reports.find(r=>r.engagements);
  assert.equal(report.engagements[0].snapshot.officers[0].id,'shendu');
  assert.match(report.log.join(' '),/系舟为垒/);
  assert.ok(roster.owned.shendu.level>1);
  const restored=upgradeSave(JSON.parse(JSON.stringify({version:2,...ctx.state}))).state;
  restored.world.status='won';
  beginNextSeason(restored,100000,17);
  assert.equal(restored.roster.teams[0][0],'shendu');
  assert.equal(restored.roster.owned.shendu.level,1);
  assert.equal(restored.roster.owned.shendu.tactics[0],'brace');
});

test('a 1.5.1 guest keeps his id, five-star promotion and all previous investments when reopened',()=>{
  const {ctx,act}=fixture();
  act('m-guest-enlist',{});
  const card=ctx.state.roster.owned.shendu;
  Object.assign(card,{level:40,xp:17,rank:4,copies:3,awakened:true,tactics:['brace','barrier']});
  card.spent.level.intellect=204;
  card.spent.rank.command=40;
  ctx.state.roster.teams[1][0]='shendu';
  const old=JSON.parse(JSON.stringify({version:2,...ctx.state}));
  const restored=upgradeSave(old).state;
  assert.deepEqual(restored.roster.owned.shendu,card);
  assert.equal(restored.roster.teams[1][0],'shendu');
  assert.equal(GENERALS.shendu.stars,5);
  assert.equal(Object.keys(restored.roster.owned).filter(id=>id==='shendu').length,1);
  assert.equal(Object.keys(restored.roster.owned).filter(id=>id==='xiaocheng').length,0);
});

test('a promoted guest preserves the command cost of an already legal 1.5.1 lineup',()=>{
  const {ctx,act}=fixture();
  act('m-guest-enlist',{});
  for(const id of ['zhugeliang','fazheng'])ctx.state.roster.owned[id]=structuredClone(ctx.state.roster.owned.shendu);
  ctx.state.roster.teams[0]=['shendu','zhugeliang','fazheng'];
  const restored=upgradeSave(JSON.parse(JSON.stringify({version:2,...ctx.state}))).state;
  assert.deepEqual(restored.roster.teams[0],ctx.state.roster.teams[0]);
  assert.equal(commandUsed(restored.roster,0),17);
  assert.ok(commandUsed(restored.roster,0)<=COMMAND_LIMIT);
  assert.equal(order(restored,'march',{team:0,tile:13}).ok,true);
});

test('all officer dossiers expose actual signature and equipped tactic details with safe unload',()=>{
  const {ctx,page,act}=fixture();
  for(const g of Object.values(GENERALS)){
    act('m-dossier',{id:g.id});
    assert.match(page(),/查看固有战法/);
    act('m-officer-tactic',{id:g.id,slot:'-1'});
    assert.ok(page().includes(g.signature));
    assert.match(page(),/担任主将时，首回合固有战法必定发动/);
    assert.doesNotMatch(page(),/卸下此战法/);
    act('m-close-inspection',{});
    assert.match(page(),/id="officer-detail"/);
  }
  act('m-dossier',{id:'zhaoyun'});
  act('m-officer-tactic',{id:'zhaoyun',slot:'0'});
  assert.match(page(),/36%/);
  assert.match(page(),/75%/);
  assert.match(page(),/卸下此战法/);
  ctx.state.world.armies[0].busy={type:'scout'};
  assert.match(page(),/归营后可卸下/);
  assert.throws(()=>act('m-clear-officer-tactic',{id:'zhaoyun',slot:'0'}),/归营/);
  ctx.state.world.armies[0].busy=null;
  act('m-clear-officer-tactic',{id:'zhaoyun',slot:'0'});
  assert.equal(ctx.state.roster.owned.zhaoyun.tactics[0],'');
  assert.match(page(),/id="officer-detail"/);
});
test('army opens on three real portrait commands and the second team uses its own troops and loadout',()=>{
  const {ctx,page,act}=fixture();
  assert.equal((page().match(/class="division-card" data-act="m-dossier"/g)||[]).length,3);
  assert.match(page(),/177 兵/);
  act('m-team',{team:'1'});
  assert.match(page(),/129 兵/);
  act('m-overview',{});
  assert.match(page(),/蒙舟破栅/);assert.match(page(),/联盾徐行/);assert.match(page(),/三将同阵营|同阵营 3 人/);
  assert.match(page(),/攻势系数 \+0\.090/);
  ctx.state.roster.owned.huanggai.tactics[1]='rush';
  assert.match(page(),/待觉醒/);
  ctx.state.roster.owned.huanggai.awakened=true;
  assert.match(page(),/短兵急袭/);
  assert.equal(ctx.state.world.armies[1].troops,380);
});
test('dossier displays actual level, both invested ledgers and battle rates, including the NPC cap',()=>{
  const {ctx,page,act}=fixture();
  const card=ctx.state.roster.owned.zhaoyun;
  Object.assign(card,{level:40,xp:0,rank:1});
  card.spent.level.might=5;card.spent.rank.might=2;
  act('m-dossier',{id:GENERALS.zhaoyun.id});
  assert.match(page(),/赵云/);assert.match(page(),/NPC.*40|NPC 战斗经验已达上限/);
  assert.match(page(),/属性来源/);
  assert.match(page(),/直伤 \+2\.8%/);
  assert.match(page(),/data-act="m-equip" data-id="zhaoyun"/);
  act('m-close-inspection',{});
  assert.equal((page().match(/class="division-card" data-act="m-dossier"/g)||[]).length,3);
});

test('owned and unowned catalog entries each open their biography and return to the same officer', async()=>{
  const {renderOfficerLife}=await import('../web/ui/officers/officer-lives.js');
  const {ctx,page,act}=fixture();
  act('m-section',{section:'officers'});
  for(const [id,filter] of [['zhaoyun','owned'],['zhugeliang','all']]){
    act('m-catalog',{filter});
    assert.ok(page().includes('data-act="m-inspect" data-id="'+id+'"'));
    act('m-inspect',{id});
    assert.ok(page().includes('aria-label="阅读'+GENERALS[id].name+'列传"'));
    act('m-life',{id});
    const life=renderOfficerLife(id);
    assert.match(life,/<article class="officer-life">.*<h3>[^<]+<\/h3>.*<p>[^<]+<\/p>/s);
    assert.ok(page().includes(life));
    assert.match(page(),new RegExp('class="life-portrait" data-officer="'+id+'"'));
    act('m-close-inspection',{});
    assert.ok(page().includes('id="officer-detail"'));
    assert.equal(ctx.ui.musterOfficer,id);
    act('m-close-inspection',{});
    assert.ok(page().includes('class="muster-library"'));
  }
});
