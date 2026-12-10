import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoster} from '../web/domain/officers/roster.js';
import {createSeasonWorld} from '../web/domain/campaign/world.js';
import {renderMuster,handleMuster} from '../web/ui/officers/muster.js';
function open(section){
  const state={roster:createRoster(1),world:createSeasonWorld(10,77)};
  const ctx={state,ui:{musterSection:section},render(){},act(fn){return fn(state)}};
  return {ctx,page:()=>renderMuster(ctx,'army'),act:(a,d={},value='')=>handleMuster(ctx,a,{dataset:d,value})};
}
test('the manual library combines mechanics, recommendation, targets and keyword searches then researches and equips the real manual',()=>{
  const {ctx,page,act}=open('manuals');
  assert.equal((page().match(/data-act="m-manual"/g)||[]).length,36);
  ctx.state.roster.insight=16;
  act('m-filter',{key:'manualMechanic'},'攻城破甲');
  act('m-filter',{key:'manualSuitable'},'cavalry');
  act('m-filter',{key:'manualTarget'},'enemy');
  act('m-search',{},'破口');
  assert.equal((page().match(/data-act="m-manual"/g)||[]).length,1);
  act('m-manual',{id:'breach'});assert.match(page(),/该次|破甲|破口/);assert.match(page(),/36%/);
  act('m-learn',{id:'breach'});assert.equal(ctx.state.roster.insight,0);
  act('m-apply-manual',{id:'liaohua',slot:'0'});
  assert.equal(ctx.state.roster.owned.liaohua.tactics[0],'breach');
  ctx.state.world.armies[0].busy={type:'scout'};
  assert.throws(()=>act('m-apply-manual',{id:'zhaoyun',slot:'0'}),/归营/);
  act('m-close-inspection');act('m-reset-manuals');
  assert.equal((page().match(/data-act="m-manual"/g)||[]).length,36);
});
test('stores list real resources and duplicate copies and can carry a material into another officer’s awakening',()=>{
  const {ctx,page,act}=open('stores');const {roster}=ctx.state;
  roster.owned.huanggai.copies=2;roster.insight=11;
  assert.match(page(),/招募令/);assert.match(page(),/2,000/);assert.match(page(),/研习点/);assert.match(page(),/黄盖/);
  assert.match(page(),/data-tab="recruit"/);assert.match(page(),/data-tab="city"/);
  act('m-store-receiver',{material:'huanggai'},'liaohua');
  assert.equal(ctx.ui.musterDossier,'liaohua');
  assert.deepEqual(ctx.ui.awakening,{id:'liaohua',materials:['huanggai','']});
  assert.equal(roster.owned.huanggai.copies,2);
  act('m-material',{id:'liaohua',slot:'1'},'huanggai');
  act('m-awaken',{id:'liaohua'});
  assert.equal(roster.owned.liaohua.awakened,true);assert.equal(roster.owned.huanggai.copies,0);
  act('m-close-inspection');assert.match(page(),/尚无可用副本/);
});
