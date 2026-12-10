import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,buildingPlan,createSeasonWorld,order,production,productionSources} from '../web/domain/campaign/world.js';
import {createRoster} from '../web/domain/officers/roster.js';
import {heldTerritories,handleCity,renderCityLedger} from '../web/ui/map/city-ledger.js';

const newState=()=>({version:2,world:createSeasonWorld(1000,77),roster:createRoster(77)});
test('economic contributions reconcile with accrual and the territory ledger links back to the same tile',()=>{
  const s=newState(),w=s.world,ui={},tile=w.tiles[13];
  tile.owner='player';w.tiles[8].owner='player';
  const sources=productionSources(w);
  assert.deepEqual(sources.buildings,{grain:360,wood:170,iron:110});
  assert.equal(sources.territory.grain,340);
  assert.deepEqual(sources.total,production(w));
  const found=heldTerritories(w,{cityType:'plain',cityLevel:'1',cityDistance:'near',citySort:'yield'});
  assert.deepEqual(found.map(row=>row.tile.id),[13]);
  assert.deepEqual(heldTerritories(w,{citySort:'far'}).map(row=>row.tile.id),[8,13,12]);
  let rendered=0;const ctx={state:s,ui,render(){rendered++}};
  handleCity(ctx,'city-jump',{dataset:{id:'13'}});assert.equal(ui.tab,'map');assert.equal(ui.focusTile,13);
  assert.equal(ui.fieldPanel,'tile');assert.equal(rendered,1);
  ui.cityPage='economy';assert.match(renderCityLedger(s,ui),/城建时产/);
});
test('a support building gates higher economic upgrades and existing construction can finish from an older save',()=>{
  const s=newState(),w=s.world;
  Object.assign(w.resources,{wood:10000,iron:10000});w.buildings.farm=3;
  const plan=buildingPlan(w,'farm',4);assert.deepEqual(plan.cost,{wood:525,iron:255});
  const before=structuredClone(w.resources);assert.equal(order(s,'upgrade',{building:'farm'}).ok,false);
  assert.deepEqual(w.resources,before);
  w.buildings.works=2;
  assert.equal(order(s,'upgrade',{building:'farm',level:3}).ok,false);
  assert.deepEqual(w.resources,before);
  assert.ok(order(s,'upgrade',{building:'farm'}).ok);
  assert.equal(w.construction.at,w.now+plan.duration);
  w.buildings.works=1;
  const restored=structuredClone(s);advance(restored,restored.world.construction.at);
  assert.equal(restored.world.buildings.farm,4);
  assert.equal(productionSources(restored.world).buildings.grain,1440);
});
