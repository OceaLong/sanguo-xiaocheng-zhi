import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {visibleTerrain} from '../web/ui/map/terrain-detail.js';

test('the map loads near-view detail by visible region and uses its overview at low density',()=>{
  assert.deepEqual(visibleTerrain(920,518,0,0,800,450,1),[]);
  assert.deepEqual(visibleTerrain(1600,900,0,0,1600,900,2),[]);
  const nw=visibleTerrain(3600,2025,0,0,840,430,2);
  const se=visibleTerrain(3600,2025,2760,1595,840,430,2);
  assert.deepEqual(nw.map(t=>t.id),['0-0']);
  assert.deepEqual(se.map(t=>t.id),['2-3']);
  const seam=visibleTerrain(3600,2025,800,600,200,160,2);
  assert.deepEqual(seam.map(t=>t.id),['0-0','0-1','1-0','1-1']);
  assert.ok(seam[0].x+seam[0].w>seam[1].x);
  assert.ok(seam[0].y+seam[0].h>seam[2].y);
});

test('all near-view regions ship offline at the dimensions used by the camera',async()=>{
  for(let row=0;row<3;row++)for(let col=0;col<4;col++){
    const file=await readFile(new URL('../web/art/valley/'+row+'-'+col+'.webp',import.meta.url));
    assert.equal(file.toString('ascii',12,16),'VP8 ');
    assert.equal(file.readUInt16LE(26)&16383,900+Number(col>0)+Number(col<3));
    assert.equal(file.readUInt16LE(28)&16383,675+Number(row>0)+Number(row<2));
  }
});
