import test from 'node:test';
import assert from 'node:assert/strict';
import {openSession} from '../web/platform/session.js';

function fixture() {
  let raw = '';
  let clock = 100;
  let writable = true;
  const store = {read: () => raw, write: value => { if (writable) raw = value; return writable; }};
  const open = () => openSession(store, () => clock, t => ({version:1, world:{now:t}, roster:{tickets:5}}),
    (state, t) => {state.world.now = Math.max(state.world.now,t);});
  return {open, time: t => {clock=t;}, fail: () => {writable=false;}, corrupt: () => {raw='broken';}, raw: () => raw};
}

test('orders and the corresponding resolved time survive reopening', () => {
  const f = fixture(), s = f.open();
  f.time(150);
  s.act(state => {state.roster.tickets--;});
  f.time(300);
  const reopened = f.open();
  assert.equal(reopened.state.roster.tickets,4);
  assert.equal(reopened.offline,150);
  assert.equal(reopened.state.world.now,300);
});

test('a failed disk commit or rejected command leaves the last accepted state intact', () => {
  const f=fixture(), s=f.open();
  assert.throws(() => s.act(state => {state.roster.tickets=0;throw Error('无效军令');}));
  assert.equal(s.state.roster.tickets,5);
  f.fail();
  assert.throws(() => s.act(state=>{state.roster.tickets=0;}));
  assert.equal(s.state.roster.tickets,5);
  assert.equal(f.open().state.roster.tickets,5);
});

test('invalid save is preserved for recovery', () => {
  const f=fixture();
  f.corrupt();
  assert.throws(f.open);
  assert.equal(f.raw(),'broken');
});

test('migration precedes catch-up and the resulting event and new schema are committed exactly once', () => {
  const original=JSON.stringify({version:1,world:{now:10,serial:0},roster:{tickets:5}});
  let raw=original,writable=false,writes=0;
  const store={read:()=>raw,write:value=>{writes++;if(writable)raw=value;return writable;}};
  function migrate(s) {
    if(s.version===2) return {state:s,changed:false};
    s.version=2;
    s.roster.migrated=true;
    return {state:s,changed:true};
  }
  const open=()=>openSession(store,()=>30,()=>{},
    (s,t)=>{
      assert.ok(s.roster.migrated);
      if(s.world.now<20 && t>=20){s.world.serial++;s.roster.tickets++;}
      s.world.now=t;
    },migrate);
  assert.throws(open,/存档写入失败/);
  assert.equal(raw,original);
  writable=true;
  const first=open();
  assert.equal(first.state.roster.tickets,6);
  assert.equal(JSON.parse(raw).version,2);
  assert.equal(writes,2);
  assert.deepEqual(open().state,first.state);
  assert.equal(writes,2);
});

test('idle ticks avoid disk traffic; a failed battle write rewinds the clock and awards on retry once', () => {
  let t=0,raw='',writable=true,writes=0;
  const store={read:()=>raw,write:value=>{writes++;if(writable)raw=value;return writable;}};
  const create=()=>({version:2,world:{now:0,serial:0},roster:{xp:0}});
  const advance=(s,at)=>{
    if(s.world.now<100 && at>=100){s.roster.xp+=50;s.world.serial++;}
    s.world.now=at;
  };
  const session=openSession(store,()=>t,create,advance);
  t=80;session.tick();
  assert.equal(writes,1);
  t=101;writable=false;
  assert.throws(()=>session.tick(),/存档写入失败/);
  assert.deepEqual(session.state,JSON.parse(raw));
  assert.equal(session.state.world.now,0);
  writable=true;session.tick();
  assert.equal(session.state.roster.xp,50);
  assert.equal(JSON.parse(raw).world.serial,1);
  assert.deepEqual(openSession(store,()=>t,create,advance).state,session.state);
});
