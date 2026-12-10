import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldFormations,fieldGarrisons} from '../web/ui/map/field-models.js';
import {fieldPoints,renderBattlefield} from '../web/ui/map/battlefield.js';
import {advance,createSeasonWorld,order} from '../web/domain/campaign/world.js';
import {createRoster} from '../web/domain/officers/roster.js';

test('garrison structures follow actual land occupation, recapture and the saved map',()=>{
  const world=createSeasonWorld(1000,77),state={world,roster:createRoster(77)};
  const sites=()=>fieldGarrisons(world,fieldPoints);
  assert.deepEqual(sites().map(({id,side})=>[id,side]),[[23,'enemy']]);
  assert.equal(order(state,'march',{team:0,tile:13}).ok,true);
  assert.equal(sites().some(site=>site.id===13),false);
  advance(state,world.armies[0].busy.at);
  const saved=JSON.stringify(world);
  assert.equal(sites().find(site=>site.id===13).side,'player');
  assert.deepEqual(fieldGarrisons(JSON.parse(saved),fieldPoints),sites());
  world.tiles[14].owner='enemy';
  world.invasion={actionId:100,from:14,tile:13,started:world.now,at:world.now+1000,troops:800,style:'shield'};
  advance(state,world.invasion.at);
  assert.equal(sites().find(site=>site.id===13).side,'enemy');
  assert.equal(sites().filter(site=>site.id===13).length,1);
  assert.ok(sites().every(({id})=>world.tiles[id].kind==='land'));
});

test('each field camp sits within its own selectable territory',()=>{
  const world=createSeasonWorld(1000,77);
  for(const t of world.tiles)t.owner='player';
  const hud=renderBattlefield({world,roster:createRoster(77)},{tile:12},'','','');
  const sites=fieldGarrisons(world,fieldPoints);
  assert.equal(sites.length,26);
  for(const {id,point:[x,y]} of sites){
    const coords=hud.match(new RegExp('points="([^"]+)" data-act="tile" data-id="'+id+'"'))[1];
    const corners=coords.split(' ').map(p=>p.split(',').map(Number));
    for(const [i,[ax,ay]] of corners.entries()){
      const [bx,by]=corners[(i+1)%4];
      const distance=((bx-ax)*(y-ay)-(by-ay)*(x-ax))/Math.hypot(bx-ax,by-ay);
      assert.ok(distance>15,'footing crosses tile '+id);
    }
  }
});

test('the deployed formations follow campaign time and idle armies occupy distinct camp positions',()=>{
  const world=createSeasonWorld(1000,1);
  const snapshot=JSON.stringify(world);
  const camps=fieldFormations(world,fieldPoints,world.now);
  assert.equal(camps.length,2);
  assert.notDeepEqual(camps[0].point,camps[1].point);
  assert.ok(camps.every(unit=>!unit.marching && unit.point[0]>fieldPoints[world.home][0]));
  assert.equal(JSON.stringify(world),snapshot);

  const army=world.armies[1];
  army.busy={type:'scout',tile:13,started:1000,at:9000};
  const at=t=>fieldFormations(world,fieldPoints,t)[1];
  const origin=at(1000).point, end=at(9000).point;
  assert.deepEqual(origin,camps[1].point);
  assert.ok(Math.hypot(end[0]-fieldPoints[13][0],end[1]-fieldPoints[13][1])<42);
  assert.deepEqual(at(5000).point,origin.map((v,i)=>(v+end[i])/2));
  assert.deepEqual(at(0).point,origin);
  assert.deepEqual(at(12000).point,end);
  assert.equal(at(5000).marching,true);
  assert.deepEqual(at(5000).route,{from:origin,to:end,started:1000,at:9000});
  assert.equal(camps[0].route,undefined);
});

test('levies remain at camp, absent troops have no figurines, and enemy marches use the recorded origin',()=>{
  const world=createSeasonWorld(1000,1);
  world.armies[0].troops=0;
  world.armies[1].busy={type:'recruit',tile:world.home,started:1000,at:12000};
  world.invasion={from:17,tile:13,troops:680,started:1000,at:9000};
  const units=fieldFormations(world,fieldPoints,5000);
  assert.equal(units.length,2);
  assert.equal(units[0].marching,false);
  assert.equal(units[1].side,'enemy');
  const expected=fieldPoints[17].map((v,i)=>(v+fieldPoints[13][i])/2);
  assert.ok(Math.hypot(...expected.map((v,i)=>v-units[1].point[i]))<42);
  assert.equal(units[1].marching,true);
});
