import test from 'node:test';
import assert from 'node:assert/strict';
import {GENERALS,STAR_TIERS,createRoster,recruit,verifyDraw,activeRecruitPool,setRecruitPool,setWish,poolWish,RECRUIT_POOLS} from '../web/domain/officers/roster.js';
import {renderMuster,handleMuster} from '../web/ui/officers/muster.js';

test('optional regional pools share live pity, spend the same orders and remember distinct valid wishes',()=>{
  const roster=createRoster(1);
  const original=structuredClone(roster);
  setRecruitPool(roster,'river');
  assert.equal(roster.rng,original.rng);assert.equal(roster.tickets,12);
  assert.equal(activeRecruitPool(roster).members.length,45);
  setWish(roster,'zhouyu');
  assert.throws(()=>setWish(roster,'guanyu'));
  setRecruitPool(roster,'north');setWish(roster,'guanyu');
  setRecruitPool(roster,'all');
  assert.equal(poolWish(roster),'zhugeliang');
  assert.deepEqual(recruit(roster,1),recruit(original,1));
  const shared=roster.rng;
  setRecruitPool(roster,'river');assert.equal(poolWish(roster),'zhouyu');
  assert.equal(roster.rng,shared);roster.sinceFamous=29;roster.wishDue=true;
  const [receipt]=recruit(roster,1);
  assert.equal(receipt.id,'zhouyu');assert.equal(receipt.poolId,'river');assert.equal(receipt.poolVersion,5);
  assert.ok(verifyDraw(receipt));assert.equal(verifyDraw({...receipt,poolId:'north'}),false);
  assert.equal(verifyDraw({...receipt,poolId:'none'}),false);
  setRecruitPool(roster,'north');assert.equal(poolWish(roster),'guanyu');
  assert.deepEqual([roster.sinceFamous,roster.sinceGood,roster.wishDue,roster.tickets],[0,0,false,10]);
});
test('every regional tier has candidates and ten equivalent singles remain reproducible through JSON',()=>{
  for(const id of ['north','river']){
    const roster=createRoster(997);setRecruitPool(roster,id);const singles=JSON.parse(JSON.stringify(roster));
    const pool=RECRUIT_POOLS[id];
    for(const tier of STAR_TIERS)assert.ok(pool.members.some(g=>g.stars===tier.stars));
    const draws=recruit(roster,10);assert.deepEqual(draws,Array.from({length:10},()=>recruit(singles,1)[0]));
    assert.ok(draws.every(row=>pool.members.includes(GENERALS[row.id]) && verifyDraw(row)));
    assert.ok(draws.every(row=>row.copies===Number(row.duplicate) && !row.insight));
    assert.throws(()=>setRecruitPool(roster,'bogus'));
  }
});
test('pool controls show the real member list and tell players when a guarantee overrides base chances',()=>{
  const roster=createRoster(18),state={roster},ctx={state,ui:{},render(){},act(fn){fn(state)}};
  const act=(a,d)=>handleMuster(ctx,a,{dataset:d});
  act('m-pool',{id:'north'});
  let html=renderMuster(ctx,'recruit');assert.match(html,/关河访士/);assert.match(html,/30 名武将/);
  assert.match(html,/1 星 15%/);assert.match(html,/寻访十次 · 10 令/);
  act('m-pool-members',{});html=renderMuster(ctx,'recruit');
  assert.equal((html.match(/class="roll-member"/g)||[]).length,30);
  assert.match(html,/诸葛亮/);assert.doesNotMatch(html,/周瑜/);
  roster.sinceFamous=29;roster.wishDue=true;act('m-pool-members',{});
  assert.match(renderMuster(ctx,'recruit'),/下招必出 5 星/);
  act('m-draw',{count:'10'});assert.ok(roster.history.every(r=>r.poolId==='north'&&verifyDraw(r)));assert.equal(roster.tickets,2);
});
