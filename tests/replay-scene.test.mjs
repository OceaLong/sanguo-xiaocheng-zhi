import test from 'node:test';
import assert from 'node:assert/strict';
import {replayCompanies} from '../web/ui/reports/replay-scene.js';
import {battleFormationGeometry} from '../web/ui/map/field-model-geometry.js';

test('replay battalions use the recorded strengths and retain defeated divisions without inventing enemy officers',()=>{
  const frame={actorId:'zhaoyun',friendly:[
    {id:'zhaoyun',name:'赵云',troops:147},{id:'fazheng',name:'法正',troops:100},{id:'liaohua',name:'廖化',troops:0}],
    enemy:{name:'弓军',troops:39}};
  const units=replayCompanies(frame);
  assert.deepEqual(units.map(u=>u.troops),[147,100,0,39]);
  assert.equal(units.filter(u=>u.active).length,1);
  assert.equal(units[0].style,'cavalry');
  assert.equal(units[3].style,'archer');
  assert.equal(units[3].id,'npc');
  assert.deepEqual(replayCompanies(null),[]);
});
test('each battle troop type is a complete and distinct 3D triangle mesh',()=>{
  const lengths=['shield','archer','cavalry'].map(type=>{
    const mesh=battleFormationGeometry(type);
    assert.equal(mesh.length%42,0);
    assert.ok(mesh.every(Number.isFinite));
    return mesh.length;
  });
  assert.equal(new Set(lengths).size,3);
});
