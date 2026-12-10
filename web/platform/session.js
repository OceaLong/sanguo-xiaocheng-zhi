import {refreshMeritDay} from '../domain/campaign/merit.js';

export function openSession(store, clock, create, advance, upgradeSave) {
  let committed = store.read();
  const now = clock();
  let state = committed ? JSON.parse(committed) : create(now);
  const migration = committed && upgradeSave ? upgradeSave(state) : null;
  if (migration) state = migration.state;
  if (![1,2].includes(state?.version) || !Number.isFinite(state.world?.now) || !state.roster) {
    throw new Error('无法读取此版本的战局存档');
  }
  const offline = Math.max(0, now - state.world.now);
  function restore() {
    if (committed) state = JSON.parse(committed);
  }
  function persist() {
    const raw = JSON.stringify(state);
    if (raw === committed) return;
    try {
      if (!store.write(raw)) throw Error('存档写入失败，请检查手机存储空间');
      committed = raw;
    } catch (error) {
      restore();
      throw error;
    }
  }
  function progress(at) {
    const {serial, nextAiAt, invasion} = state.world;
    const meritDay=state.merit?.day;
    try {
      advance(state, at);
      refreshMeritDay(state,at);
    } catch (error) {
      restore();
      throw error;
    }
    return serial !== state.world.serial || nextAiAt !== state.world.nextAiAt || invasion !== state.world.invasion || meritDay!==state.merit?.day;
  }
  function tick() {
    if (progress(clock())) persist();
  }
  const events = progress(now);
  if (!committed || migration?.changed || events || offline > 0) persist();
  return {
    get state() { return state; },
    offline, tick, save:persist,
    act(fn) {
      tick();
      const before = JSON.stringify(state);
      let result;
      try {
        result = fn(state);
      } catch (error) {
        state = JSON.parse(before);
        throw error;
      }
      persist();
      return result;
    }
  };
}
