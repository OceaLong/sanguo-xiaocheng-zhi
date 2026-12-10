import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,createSeasonWorld,order} from '../web/domain/campaign/world.js';
import {createRoster} from '../web/domain/officers/roster.js';
import {renderMap} from '../web/ui/map/campaign-view.js';
import {handleReport,reportsMatching} from '../web/ui/reports/report-book.js';

const campaign=()=>({version:2,world:createSeasonWorld(1700000000000,77),roster:createRoster(77)});
const ui=tile=>({tab:'map',tile,team:0,fieldPanel:'tile'});
const panel=(s,t)=>renderMap(s,ui(t)).split('<aside class="field-tile-popover"')[1].split('</aside>')[0];

test('selecting a city keeps the map and marked region, using only observed walls and troops',()=>{
  const s=campaign(),t=s.world.tiles[8];
  const first=renderMap(s,ui(t.id)),unknown=panel(s,t.id);
  assert.match(first,/selected-map-landmark/);
  assert.doesNotMatch(first,/<aside class="field-drawer"/);
  assert.match(unknown,/驻军<\/span><b>待侦察/);
  assert.match(unknown,/城墙<\/span><b>待侦察/);
  assert.ok(unknown.includes('('+t.x+', '+t.y+')'));
  assert.ok(unknown.includes('+'+t.yield));
  assert.match(unknown,/tile-primary[^>]+data-type="siege"/);
  assert.match(unknown,/class="tile-strategies"[^>]+><summary>调兵与策略/);
  s.world.tiles[14].owner='player';
  assert.ok(order(s,'scout',{tile:t.id,team:1}).ok);
  advance(s,s.world.armies[1].busy.at);
  const intel=t.intel,observed=panel(s,t.id);
  assert.ok(observed.includes(intel.troops+' 兵'));
  assert.ok(observed.includes(intel.wall+' / '+t.maxWall));
  t.garrison+=100;t.wall=t.wall-17;
  assert.ok(panel(s,t.id).includes(intel.wall+' / '+t.maxWall));
  advance(s,t.scoutedUntil);
  assert.match(panel(s,t.id),/城墙<\/span><b>待侦察/);
});

test('owned land keeps its command set, and the site history action shows that location only',()=>{
  const s=campaign(),w=s.world,t=w.tiles[13];
  assert.ok(order(s,'scout',{tile:t.id,team:1}).ok);
  advance(s,w.armies[1].busy.at);
  assert.ok(order(s,'march',{tile:t.id,team:0}).ok);
  advance(s,w.armies[0].busy.at);
  assert.equal(t.owner,'player');
  const html=panel(s,t.id);
  assert.match(html,/tile-primary[^>]+data-type="patrol"/);
  assert.match(html,/营垒驻防/);
  const view=ui(t.id);
  view.reportFilter='favorites';view.reportQuery='赵云';
  handleReport({state:s,ui:view,render(){}},'tile-report-history',{dataset:{site:'13'}});
  assert.equal(view.tab,'report');
  assert.equal(view.reportSite,13);
  assert.ok(reportsMatching(w,view).length>=2);
  assert.ok(reportsMatching(w,view).every(r=>r.site===13));
});
