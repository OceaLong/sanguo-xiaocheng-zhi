export function npcXp(netKills, enemyLevel) {
  if (!Number.isSafeInteger(netKills) || netKills < 0 ||
      !Number.isSafeInteger(enemyLevel) || enemyLevel < 1) throw Error('守军战果无效');
  return Math.floor(netKills * (2 + enemyLevel) / 6);
}

export function settleOfficerXp(card, offered, cap) {
  const before = {level:card.level ?? 1, xp:card.xp ?? 0};
  if (!Number.isSafeInteger(offered) || offered < 0 || ![40,50].includes(cap)) throw Error('经验结算参数无效');
  if (!Number.isInteger(before.level) || before.level < 1 || before.level > 50 ||
      !Number.isInteger(before.xp) || before.xp < 0 || before.xp >= before.level*15) throw Error('武将等级记录无效');

  let {level,xp} = before;
  let remaining = offered;
  while (remaining > 0 && level < cap) {
    const needed = level*15 - xp;
    if (remaining < needed) {
      xp += remaining;
      remaining = 0;
    } else {
      remaining -= needed;
      level++;
      xp = 0;
    }
  }
  return {before, after:{level,xp}, credited:offered-remaining, discarded:remaining,
    pointsGranted:(level-before.level)*10};
}

// The campaign world owns this season's idempotency keys. The short report list can expire independently.
export function settleNpcEngagement(state, {battleId, enemyLevel, netKills, divisions}) {
  const ledger = state.world.appliedBattles ??= {};
  if (Object.hasOwn(ledger,battleId)) return [];
  const offered = npcXp(netKills,enemyLevel);
  const receipts = divisions.filter(division => division.initial > 0).map(({id}) => ({
    id, ...settleOfficerXp(state.roster.owned[id], offered, 40)
  }));
  for (const {id,after} of receipts) Object.assign(state.roster.owned[id],after);
  ledger[battleId] = true;
  return receipts;
}
