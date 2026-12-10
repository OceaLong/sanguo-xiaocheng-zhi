import {resetSeasonGrowth} from '../officers/advancement.js';
import {createSeasonWorld} from './world.js';

export function beginNextSeason(state, now, seed) {
  const previous=state.world;
  const transfer=previous.status==='playing';
  if(transfer && previous.season==='monthly') throw Error('本季仍在进行，战役结算后可进入下一季。');
  const number=state.seasonNumber || 1;
  const next=createSeasonWorld(now,seed);
  const summary={number,started:previous.started,ended:transfer?now:previous.now,
    reason:transfer?'七日存档已转入月赛季。':previous.ending,status:transfer?'transferred':previous.status};
  state.pastSeasons=[...(state.pastSeasons || []),summary];
  state.seasonNumber=number+1;
  for (const card of Object.values(state.roster.owned)) resetSeasonGrowth(card);
  state.world=next;
}
