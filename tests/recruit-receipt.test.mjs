import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoster,recruit,verifyDraw} from '../web/domain/officers/roster.js';
import {handleMuster,renderMuster} from '../web/ui/officers/muster.js';
import {backFromReceipt} from '../web/ui/officers/recruit-receipt.js';

test('five visits spend five orders and match five singles across a pity threshold and save round trip',()=>{
  const batch=createRoster(246),single=structuredClone(batch);
  batch.sinceFamous=single.sinceFamous=28;
  const draws=recruit(batch,5);
  assert.deepEqual(draws,Array.from({length:5},()=>recruit(single,1)[0]));
  assert.ok(draws.every(verifyDraw));
  assert.equal(batch.tickets,7);
  assert.equal(batch.lastCount,5);
  assert.deepEqual(recruit(JSON.parse(JSON.stringify(batch)),1),recruit(single,1));
  batch.tickets=4;
  const before=structuredClone(batch);
  assert.throws(()=>recruit(batch,5),/招募令不足/);
  assert.deepEqual(before,batch);
});

test('revealing, returning and reopening a saved batch never reroll or debit it',()=>{
  const roster=createRoster(15);
  roster.sinceFamous=29;
  const ctx={state:{roster},ui:{},render(){},act(fn){return fn(this.state)}};
  const press=(action,dataset={})=>handleMuster(ctx,action,{dataset});
  press('m-draw',{count:'5'});
  assert.equal(ctx.ui.recruitFocus,roster.history[0].seq);
  assert.match(renderMuster(ctx,'recruit'),/class="receipt-feature grade-5"/);
  const committed=structuredClone(roster);
  press('m-draw',{count:'5',after:'0'});
  assert.ok(backFromReceipt(ctx.ui));
  let html=renderMuster(ctx,'recruit');
  assert.equal((html.match(/class="receipt-card /g)||[]).length,5);
  assert.ok(html.includes('至多 '+(30-roster.sinceFamous)+' 招'));
  press('m-receipt-card',{seq:String(roster.history[3].seq)});
  press('m-receipt-close');
  assert.match(renderMuster(ctx,'recruit'),/重看 5 人/);
  ctx.ui={};
  press('m-receipt-open');
  assert.equal(ctx.ui.recruitFocus,null);
  assert.deepEqual(roster,committed);
  press('m-draw',{count:'1',after:String(roster.total)});
  assert.equal(roster.tickets,committed.tickets-1);
  assert.equal(roster.history.length,6);
});

test('old visit receipts show recorded research rewards; a failed save cannot reveal an uncommitted visit',()=>{
  const roster=createRoster(13);
  const [draw]=recruit(roster,1);
  Object.assign(draw,{poolVersion:1,id:'liaohua',rarity:'common',duplicate:true,insight:2});
  delete draw.stars;delete draw.copies;
  const ctx={state:{roster},ui:{},render(){},act(){}};
  handleMuster(ctx,'m-draw',{dataset:{count:'5'}});
  assert.ok(!ctx.ui.recruitReceipt);
  handleMuster(ctx,'m-receipt-open',{dataset:{}});
  const html=renderMuster(ctx,'recruit');
  assert.match(html,/重逢，研习 \+2/);
  assert.match(html,/初版二十一将池/);
  assert.doesNotMatch(html,/同名副本|再访五人/);
});
