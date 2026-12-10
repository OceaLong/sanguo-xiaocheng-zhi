import test from 'node:test';
import assert from 'node:assert/strict';
import {battleCue,companyMotion} from '../web/ui/reports/replay-effects.js';
import {replayCompanies} from '../web/ui/reports/replay-scene.js';
import {replayFrames} from '../web/domain/campaign/replay-data.js';
import {createRoster,fight} from '../web/domain/officers/roster.js';

const frame={round:1,actorId:'zhaoyun',friendly:[
  {id:'zhaoyun',name:'赵云',troops:170},{id:'fazheng',name:'法正',troops:152},{id:'liaohua',name:'廖化',troops:160}
],enemy:{name:'盾军',troops:130},title:'常规出手',skills:[]};
const units=replayCompanies(frame),[zhao,fa,liao,npc]=units;

test('recorded attacks select the correct company and theatrical movement returns to formation',()=>{
  assert.equal(battleCue({...frame,round:0},units),null);
  const cue=battleCue(frame,units);assert.equal(cue.kind,'charge');assert.equal(cue.target,npc);
  assert.deepEqual(companyMotion(cue,zhao,0),zhao.position);
  assert.deepEqual(companyMotion(cue,zhao,1),zhao.position);
  assert.deepEqual(companyMotion(cue,liao,.45),liao.position);
  assert.ok(companyMotion(cue,zhao,.45)[0]>zhao.position[0]+.2);
  assert.ok(companyMotion(cue,zhao,.45)[0]<npc.position[0]);
  assert.equal(battleCue({...frame,actorId:'fazheng'},units).kind,'arrows');
  assert.equal(battleCue({...frame,actorId:'fazheng',skills:['隔岸传烽']},units).kind,'fire');
  assert.equal(battleCue({...frame,actorId:null,title:'余火追伤'},units).kind,'embers');
  assert.equal(battleCue({...frame,actorId:null,title:'战地救护'},units),null);
  assert.equal(battleCue({...frame,actorId:null,title:'敌军进攻'},units),null);
  assert.equal(battleCue({...frame,actorId:null,title:'敌军进攻',targetId:fa.id},units).target,fa);
});

test('enemy contact targets are recovered from each combat trace for current and earlier reports',()=>{
  const roster=createRoster(3),enemy={troops:600,style:'cavalry',level:3,terrain:'plain',kind:'land'},trace=[];
  const result=fight(roster,0,510,enemy,53,trace);
  const encounter={team:0,snapshot:{deployed:510,enemy,officers:roster.teams[0].map(id=>({id}))},divisions:result.divisions,trace};
  const enemyTargets=trace.filter(row=>row[1]==='enemy').map(row=>result.divisions[row[2]].id);
  assert.ok(enemyTargets.length);
  for(const traceRows of [trace,trace.map(row=>row.slice(0,7))]){
    const events=replayFrames({engagements:[{...encounter,trace:traceRows}]});
    assert.deepEqual(events.filter(f=>f.title==='敌军进攻').map(f=>f.targetId),enemyTargets);
  }
});
