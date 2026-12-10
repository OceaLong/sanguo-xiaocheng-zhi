import {defineCampaignPlatform} from '../contracts/platform.js';

const saveKey = 'chuanling.campaign.1';

// Embedders may install CampaignPlatform before app.js starts. Native display
// events and commands use the separate presentation bridge.
export function platform(host) {
  if (host.CampaignPlatform !== undefined) {
    return defineCampaignPlatform(host.CampaignPlatform);
  }

  const native = host.NativeGame;
  if (native) {
    return defineCampaignPlatform({
      clock: () => Number(native.clock()),
      store: {read: () => native.readSave(), write: raw => native.writeSave(raw)},
    });
  }

  return defineCampaignPlatform({
    clock: () => Date.now(),
    store: {
      read: () => host.localStorage.getItem(saveKey),
      write(raw) {
        host.localStorage.setItem(saveKey, raw);
        return true;
      },
    },
  });
}
