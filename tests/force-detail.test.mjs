import {test} from 'node:test';
import assert from 'node:assert/strict';
import {battleFormationGeometry} from '../web/ui/map/field-model-geometry.js';
import {companyTier,companyAtlasPosition} from '../web/ui/reports/replay-scene.js';
import {forcePixelRatio,packForceVertices} from '../web/ui/map/field-models.js';

test('an army expands in three cohorts without duplicating its flag or changing the combat count',()=>{
 for(const type of ['archer','shield','cavalry']){
   const mesh=battleFormationGeometry(type),tiers=mesh.cohortEnds;
   assert.equal(tiers.length,3);assert.deepEqual(tiers.map(n=>n%3),[0,0,0]);
   assert.ok(tiers[0]>0 && tiers[0]<tiers[1] && tiers[1]<tiers[2]);
   assert.equal(tiers[2],mesh.length/14);
   for(let v=tiers[0];v<tiers[2];v++)assert.equal(mesh[v*14+11],0);
   assert.equal(packForceVertices(mesh).byteLength,28*mesh.length/14);
 }
 assert.deepEqual([1,41,42,149,150].map(companyTier),[0,0,1,1,2]);
 assert.equal(new Set(['archer','shield','cavalry'].flatMap(style=>[0,1,2].map(tier=>companyAtlasPosition(style,tier,'player')))).size,9);
});
test('retina screens gain supersampling within a finite color/depth buffer ceiling',()=>{
 for(const [w,h] of [[844,390],[3840,2160],[720,180]]){
   const d=forcePixelRatio(w,h,3);assert.ok(w*h*d*d<=2300001 && d<=2.5);
 }
 assert.ok(forcePixelRatio(844,390,3)>2);
});
