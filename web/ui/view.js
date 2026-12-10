export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

const shapes = {
  duties:'<path d="M5 4h14v17H5zM9 4V2h6v2M8 10l2 2 5-5m-7 9h8"/>',
  map:'<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"/>',
  city:'<path d="M3 20h18M5 19v-8h14v8M3 10l3-2h12l3 2M6 7l6-4 6 4M12 2v2M10 19v-4a2 2 0 0 1 4 0v4"/>',
  army:'<path d="M5 21V4m0 0c5-5 8 4 15 0l-3 5 3 4c-6 4-10-5-15 0"/>',
  recruit:'<path d="M12 20V9m0 4C6 13 4 10 4 5c5 0 8 3 8 8Zm0 2c0-5 3-8 8-8 0 5-3 8-8 8ZM7 21h10"/>',
  report:'<path d="M6 3h12v15a3 3 0 0 1-3 3H6a2 2 0 0 1-2-2V7h2m1-4v15h8v1a2 2 0 0 0 2 2M9 7h6m-6 4h6"/>',
  grain:'<path d="m4 21 15-16M7 16c-5 0-5-3-4-6 4 0 5 3 4 6Zm4-4c-4-1-4-4-3-7 4 1 4 4 3 7Zm3-4c-1-4 1-6 4-7 2 4-1 6-4 7ZM8 16c4-3 7-2 10 0-3 3-7 3-10 0Zm5-6c4-3 7-2 9 0-3 3-6 3-9 0Z"/>',
  wood:'<path d="m12 2-6 7h4l-6 7h6v5h4v-5h6l-6-7h4z"/>',
  iron:'<path d="m3 16 4-9h9l5 9-3 3H6zM7 7l3 6h10m-10 0-4 6"/>',
  tickets:'<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zm11 1v2m0 2v2m0 2v2"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m16 7-2 7-7 3 3-7z"/>',
  fort:'<path d="M2 20h20M4 19V8h3v3h3V8h4v3h3V8h3v11M10 20v-4a2 2 0 0 1 4 0v4"/>',
  hill:'<path d="m2 19 7-12 4 7 3-5 6 10zM7 11l2 1 2-1"/>',
  plain:'<path d="M3 18c5 0 7-4 9-4s5 4 9 4M7 15l1-5 2 3m4 0 1-6 2 4"/>',
  forest:'<path d="m8 4-5 7h3l-4 5h5v4h2v-4h5l-4-5h3zm10 3-3 5 3 4h-2v3h3v-3h3l-3-4h2z"/>',
  water:'<path d="M2 8q3-4 7 0t7 0 6 0M2 13q3-4 7 0t7 0 6 0M2 18q3-4 7 0t7 0 6 0"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 8a2.7 2.7 0 0 1 5.3.5c0 2-3 2.3-3 4.5m0 3h.1"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  close:'<path d="m5 5 14 14m0-14L5 19"/>'
};
export function icon(id, size=20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[id] || shapes.army}</svg>`;
}
export const count = n => Math.floor(n || 0).toLocaleString('zh-CN');
export function spanTime(ms) {
  const seconds=Math.max(0,Math.ceil(ms/1000));
  if(seconds>=86400) return `${Math.floor(seconds/86400)}天${Math.floor(seconds%86400/3600)}时`;
  if(seconds>=3600) return `${Math.floor(seconds/3600)}时${Math.floor(seconds%3600/60)}分`;
  if(seconds>=60) return `${Math.floor(seconds/60)}分${seconds%60}秒`;
  return `${seconds}秒`;
}
export const localTime = at => new Date(at).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
export const ownerName = owner => ({player:'我军',enemy:'敌军',neutral:'中立'}[owner] || '中立');
export const resourceNames = {grain:'军粮',wood:'木材',iron:'生铁',tickets:'招募令'};
export const actionNames = {scout:'侦察',march:'出征',siege:'攻城',blockade:'截粮',lure:'诱敌',recruit:'征兵',upgrade:'营建',defend:'增援',patrol:'巡边',return:'回营'};
