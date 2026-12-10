import {createWorld, advance, order} from '../web/domain/campaign/world.js';
import {createRoster, fight, FORMATIONS, setFormation} from '../web/domain/officers/roster.js';

const start = 1720000000000;
const seeds = Array.from({length: 1000}, (_, i) => i + 1);

function fresh(seed) {
  return {world: createWorld(start, seed), roster: createRoster(seed ^ 0x735b90f3)};
}

// Send each order at the previous order's completion, with no time spent in menus.
function complete(state, type, tile, team = 0) {
  const result = order(state, type, {tile, team});
  if (!result.ok) throw new Error(`${type} / ${tile} / ${team}: ${result.message}`);
  advance(state, state.world.armies[team].busy.at);
}

function refill(state) {
  const army = state.world.armies[0];
  while (army.troops < army.capacity) complete(state, 'recruit', state.world.home);
}

function playRoute(seed) {
  const state = fresh(seed);
  const {world} = state;
  for (const tile of [13, 14, 15, 16]) {
    if (world.armies[0].troops < 600) refill(state);
    complete(state, 'march', tile);
  }
  complete(state, 'blockade', world.enemyHome, 1);
  refill(state);
  complete(state, 'lure', world.enemyHome);
  for (let i = 0; i < 5 && world.status === 'playing'; i++) {
    if (world.armies[0].troops < 450) refill(state);
    if (world.tiles[16].owner !== 'player') complete(state, 'march', 16);
    complete(state, 'siege', world.enemyHome);
  }
  return state;
}

function leaveCamp(seed) {
  const state = fresh(seed);
  advance(state, state.world.endsAt);
  return state;
}

function measure(label, simulate, meetsOutcome) {
  const times = [];
  let example;
  for (const seed of seeds) {
    const state = simulate(seed);
    if (meetsOutcome(state.world)) times.push((state.world.now - start) / 1000);
    if (seed === 77) example = state;
  }
  times.sort((a, b) => a - b);
  console.log(`${label}，达到条件 ${times.length}/${seeds.length} 局`);
  if (times.length) {
    const lo = Math.floor((times.length - 1) / 2);
    const hi = Math.floor(times.length / 2);
    console.log(`游戏秒数  最小 ${times[0]}  第${lo + 1}个 ${times[lo]}  第${hi + 1}个 ${times[hi]}  中位数 ${(times[lo] + times[hi]) / 2}  最大 ${times.at(-1)}`);
  }
  const {world, roster} = example;
  console.log(`种子 77  ${world.status}  游戏秒数 ${(world.now - start) / 1000}  军粮 ${world.resources.grain}  招募令 ${roster.tickets}\n`);
}

console.log('战局种子 1–1000，使用默认兵将、阵型与战法。');
measure('沿中路攻克赤旌府', playRoute, world => world.status === 'won');
measure('不下令直至栖鹭府失守', leaveCamp, world => world.tiles[world.home].owner === 'enemy');

const approach = fresh(77);
refill(approach);
complete(approach, 'march', 13);
complete(approach, 'march', 14);
refill(approach);
const approachSeconds = (approach.world.now - start) / 1000;
console.log(`种子 77，第 ${approachSeconds} 秒起攻打紫檀关，起始军粮 ${approach.world.resources.grain}，各方案均按顺序等上一步完成。`);
for (const [label, orders] of [
  ['直接攻城', [['siege', 0]]],
  ['云麾军诱敌后攻城', [['lure', 0], ['siege', 0]]],
  ['横江军截粮后云麾军攻城', [['blockade', 1], ['siege', 0]]],
]) {
  const state = structuredClone(approach);
  for (const [type, team] of orders) complete(state, type, 8, team);
  const {world} = state;
  const city = world.tiles[8];
  if (city.owner !== 'player') throw new Error(`${label}攻城未竟`);
  const mobile = world.armies[0].troops;
  const casualties = approach.world.armies[0].troops - mobile - city.garrison;
  const seconds = (world.now - approach.world.now) / 1000;
  console.log(`${label}  用时 ${seconds} 秒  实损 ${casualties}  驻军 ${city.garrison}  云麾军归营 ${mobile}  期末军粮 ${world.resources.grain}`);
}

console.log('\n校场种子 1946，横江军原班三将 600 兵，城关对三级盾军 800 兵，只换阵型。');
const enemy = {terrain: 'city', kind: 'city', level: 3, style: 'shield', troops: 800};
for (const formation of ['line', 'sappers', 'ring']) {
  const roster = fresh(77).roster;
  setFormation(roster, 1, formation);
  const result = fight(roster, 1, 600, enemy, 1946);
  console.log(`${FORMATIONS[formation].name}  ${result.log[1]}  ${result.log.at(-1)}`);
}
