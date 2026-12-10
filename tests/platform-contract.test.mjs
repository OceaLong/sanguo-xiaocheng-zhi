import assert from 'node:assert/strict';
import test from 'node:test';
import {defineCampaignPlatform} from '../web/contracts/platform.js';
import {advance, createSeasonWorld, order} from '../web/domain/campaign/world.js';
import {createRoster} from '../web/domain/officers/roster.js';
import {platform} from '../web/platform/host.js';
import {openSession} from '../web/platform/session.js';

function createCampaign(now) {
  return {version: 2, world: createSeasonWorld(now, 77), roster: createRoster(77)};
}

const adapters = {
  injected: (clock, store) => ({CampaignPlatform: {clock, store}}),
  android: (clock, store) => ({NativeGame: {clock, readSave: store.read, writeSave: store.write}}),
  browser: (_clock, store) => ({
    localStorage: {
      getItem(key) {
        assert.equal(key, 'chuanling.campaign.1');
        return store.read();
      },
      setItem(key, raw) {
        assert.equal(key, 'chuanling.campaign.1');
        if (!store.write(raw)) throw new Error('Storage quota exceeded');
      },
    },
  }),
};

for (const [name, host] of Object.entries(adapters)) {
  test(`${name} host preserves failed orders and resolves an offline arrival exactly once`, t => {
    let now = 1700000000000;
    let raw = null;
    let writable = true;
    const clock = () => now;
    t.mock.method(Date, 'now', clock);
    const backing = {
      read: () => raw,
      write(value) {
        if (writable) raw = value;
        return writable;
      },
    };
    const start = () => {
      const port = platform(host(clock, backing));
      return openSession(port.store, port.clock, createCampaign, advance);
    };

    const session = start();
    const scout = state => order(state, 'scout', {team: 0, tile: 13});
    const before = raw;
    writable = false;
    assert.throws(() => session.act(scout));
    assert.equal(raw, before);
    assert.deepEqual(session.state, JSON.parse(before));

    writable = true;
    assert.ok(session.act(scout).ok);
    now = session.state.world.armies[0].busy.at;
    const resumed = start();
    assert.equal(resumed.state.world.now, now);
    assert.equal(resumed.state.world.armies[0].busy, null);
    assert.equal(resumed.state.world.reports.filter(report => report.title === '斥候回报').length, 1);
    const settled = raw;
    start().tick();
    assert.equal(raw, settled);
  });
}

test('explicit local host takes precedence and preserves method receivers', () => {
  const injected = {
    now: 700,
    clock() { return this.now; },
    store: {
      raw: '',
      read() { return this.raw; },
      write(raw) { this.raw = raw; return true; },
    },
  };
  const port = platform({CampaignPlatform: injected, NativeGame: {}});
  assert.equal(port.clock(), 700);
  assert.equal(port.store.read(), '');
  assert.equal(port.store.write('snapshot'), true);
  assert.equal(port.store.read(), 'snapshot');
});

test('incomplete and asynchronous ports fail without treating pending data as committed', () => {
  assert.throws(() => platform({CampaignPlatform: null, NativeGame: {}}), TypeError);
  const port = defineCampaignPlatform({
    clock: async () => 700,
    store: {read: async () => 'snapshot', write: async () => true},
  });
  assert.throws(() => port.clock(), TypeError);
  assert.throws(() => port.store.read(), TypeError);
  assert.throws(() => port.store.write('snapshot'), TypeError);
});
