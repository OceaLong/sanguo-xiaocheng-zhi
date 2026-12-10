import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeasonWorld, order} from '../web/domain/campaign/world.js';
import {createRoster} from '../web/domain/officers/roster.js';
import {renderBattlefield, fieldPoints, updateFieldMovement} from '../web/ui/map/battlefield.js';
const state=()=>({world:createSeasonWorld(1000000,77),roster:createRoster(1)});
test('the landscape opens on the home city with all thirty accessible places, both officers and actual stocks',()=>{
  const s=state(), html=renderBattlefield(s,{tile:12,team:0},'','','');
  assert.equal(fieldPoints.length,30);
  assert.equal((html.match(/class="map-tile /g)||[]).length,30);
  for(const word of ['栖鹭府','麦汀','赵云','黄盖','云麾军','横江军','2,000','490','军令簿'])assert.ok(html.includes(word),word);
  assert.ok(!html.includes('class="field-drawer"'));
});
test('map orders, selected detail and command-route position use the current world',()=>{
  const s=state();assert.ok(order(s,'scout',{tile:13,team:1}).ok);
  const html=renderBattlefield(s,{tile:13,team:1,fieldPanel:'tile'},'<section>selected intel</section>','','');
  assert.ok(html.includes('selected intel'));
  assert.ok(html.includes('侦察'));
  assert.ok(html.includes('data-trip='));
  const attrs={};const [a,b]=fieldPoints.slice(12,14);
  updateFieldMovement({querySelectorAll:()=>[{dataset:{trip:[...a,...b,1000,2000].join(',')},setAttribute:(k,v)=>attrs[k]=v}]},1500);
  assert.equal(+attrs.cx,(a[0]+b[0])/2);assert.equal(+attrs.cy,(a[1]+b[1])/2);
});
test('each drawn border separates exactly the same neighbours as the campaign map',()=>{
  const s=state(), html=renderBattlefield(s,{tile:12,team:0},'','','');
  const cells=[...html.matchAll(/<polygon class="area [^"]*" points="([^"]+)" data-act="tile" data-id="(\d+)"/g)];
  assert.equal(cells.length,30);
  const ownersByEdge=new Map();
  const cross=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
  for(const [,points,id] of cells){
    const corners=points.split(' ');
    assert.equal(corners.length,4);
    const center=fieldPoints[Number(id)];
    for(let i=0;i<corners.length;i++){
      const a=corners[i],b=corners[(i+1)%4], edge=[a,b].sort().join(':');
      assert.ok(cross(a.split(',').map(Number),b.split(',').map(Number),center)>0,'place inside its tile '+id);
      if(!ownersByEdge.has(edge))ownersByEdge.set(edge,[]);
      ownersByEdge.get(edge).push(s.world.tiles[Number(id)]);
    }
  }
  const shared=[...ownersByEdge.values()].filter(list=>list.length===2);
  assert.equal(shared.length,49);
  for(const [a,b] of shared) assert.equal(Math.abs(a.x-b.x)+Math.abs(a.y-b.y),1);
});
test('the selected map marker respects reconnaissance and shows known garrisons',()=>{
  const s=state(), ui={tile:13,team:0,fieldPanel:'tile'};
  assert.match(renderBattlefield(s,ui,'detail','',''),/class="pin-intel">[^<]*待侦察/);
  const t=s.world.tiles[13];
  t.intel={at:s.world.now,troops:236,style:'shield',doctrine:t.doctrine};
  t.scoutedUntil=s.world.now+1000;
  assert.match(renderBattlefield(s,ui,'detail','',''),/class="pin-intel">[^<]*守军 236/);
});
