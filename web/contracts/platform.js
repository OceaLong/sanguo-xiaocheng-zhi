/**
 * A local host supplies a millisecond clock and atomic, synchronous save storage.
 * A missing save may be null or the empty string. A failed write must preserve
 * the previous snapshot and return false or throw. No network round trip is
 * supported by this contract. Hosts retain ownership of their storage objects.
 * @param {{clock: () => number, store: {read: () => (string|null), write: (raw: string) => boolean}}} host
 */
export function defineCampaignPlatform(host) {
  if (typeof host?.clock !== 'function' || typeof host.store?.read !== 'function' ||
      typeof host.store.write !== 'function') {
    throw new TypeError('战役宿主需要提供 clock、store.read 和 store.write');
  }

  return {
    clock() {
      const now = host.clock();
      if (!Number.isSafeInteger(now) || now < 0) {
        throw new TypeError('战役宿主时钟需要同步返回毫秒时间戳');
      }
      return now;
    },
    store: {
      read() {
        const raw = host.store.read();
        if (raw !== null && typeof raw !== 'string') {
          throw new TypeError('战役宿主读取存档需要同步返回字符串或 null');
        }
        return raw;
      },
      write(raw) {
        const stored = host.store.write(raw);
        if (typeof stored !== 'boolean') {
          throw new TypeError('战役宿主写入存档需要同步返回布尔值');
        }
        return stored;
      },
    },
  };
}
