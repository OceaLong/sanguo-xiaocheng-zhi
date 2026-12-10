import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoster} from '../web/domain/officers/roster.js';
import {createSeasonWorld} from '../web/domain/campaign/world.js';
import {atlasEntries} from '../web/ui/map/atlas.js';
import {renderBattlefield} from '../web/ui/map/battlefield.js';

const state=()=>({roster:createRoster(4),world:createSeasonWorld(1,4)});
function render(state,filter) {
  return renderBattlefield(state,{tile:12,team:0,fieldPanel:'overview',atlasFilter:filter},'','','');
}
test('atlas filters live territories, city pins and empty intelligence on a new campaign',()=>{
  const s=state();
  const rows=filter=>[...render(s,filter).matchAll(/class="atlas-entry [^"]+" data-act="tile" data-id="(\d+)"/g)].map(m=>Number(m[1]));
  assert.equal(rows('all').length,30);
  assert.deepEqual(rows('player'),[s.world.home]);
  s.world.tiles[5].owner='player';
  assert.deepEqual(rows('player'),[5,s.world.home]);
  assert.deepEqual(rows('city'),[8,12,17,21]);
  assert.deepEqual(rows('news'),[]);
});
test('map indexes active orders, invasion and most recent located report including site zero',()=>{
  const s=state(),w=s.world;
  w.reports.unshift({title:'零号地回报',site:0},{title:'旧回报',site:0});
  w.armies[0].busy={type:'scout',tile:0,at:500};
  w.invasion={from:17,tile:0,at:1000};
  assert.deepEqual(atlasEntries(s)[0].news,['敌军动向','云麾军 · 侦察','零号地回报']);
  assert.match(renderBattlefield(s,{tile:12,team:0},'','',''),/<span>敌军动向<\/span>/);
  w.tiles[0].owner='player';
  assert.equal(atlasEntries(s)[0].news[0],'敌军来袭');
  assert.match(renderBattlefield(s,{tile:12,team:0},'','',''),/<span>敌军来袭<\/span>/);
  const html=render(s,'news');
  assert.match(html,/atlas-route player/);assert.match(html,/atlas-route enemy/);
  assert.match(html,/data-atlas-coordinate/);
  assert.match(html,/class="atlas-entry player" data-act="tile" data-id="0"/);
});
