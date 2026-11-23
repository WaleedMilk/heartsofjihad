/** One inline-SVG icon set for the whole HUD (tinted by CSS `color`), so nothing depends on the OS emoji font. */
const svg = (body: string, extra = ""): string => `<svg class="ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;

export const ICON = {
  coin: `<svg class="ic" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#f2c230" stroke="#8a6508" stroke-width="1.5"/><circle cx="12" cy="12" r="5.6" fill="none" stroke="#b8860b" stroke-width="1.4"/><path d="M9 8.4 12 6.6l3 1.8" stroke="#fff3a8" stroke-width="1.2" fill="none" stroke-linecap="round"/></svg>`,
  wood: svg(`<rect x="3" y="8" width="18" height="8" rx="4" fill="#9a6a3a" stroke="#4a2e14"/><circle cx="17.2" cy="12" r="2.4" fill="#d9b27a" stroke="#4a2e14"/><path d="M6 10.5h7M6 13.5h5" stroke="#4a2e14" stroke-width="1.2"/>`),
  people: svg(`<circle cx="9" cy="8" r="3"/><path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 14.2a4.6 4.6 0 0 1 4.5 4.6V20"/>`),
  clock: svg(`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>`),
  wind: svg(`<path d="M3 9h11a3 3 0 1 0-3-3"/><path d="M3 14h15a3 3 0 1 1-3 3"/>`),
  sword: svg(`<path d="M14.5 4.5 20 4l-.5 5.5L8.5 20.5 3.5 20l-.5-5z" fill="currentColor" fill-opacity=".15"/><path d="m7 13 4 4M5 19l-2 2"/>`),
  pick: svg(`<path d="M5 8c3-3 9-3 14 0"/><path d="M12 6 6 21"/><path d="M12 6l2 2"/>`),
  zzz: svg(`<path d="M5 6h6L5 13h6M13 12h5l-5 6h5"/>`),
  flame: svg(`<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z" fill="currentColor" fill-opacity=".2"/>`),
  gear: svg(`<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>`),
  pause: svg(`<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/>`),
  play: svg(`<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>`),
  help: svg(`<circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a3 3 0 1 1 4.2 2.7c-.9.5-1.4 1-1.4 2"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>`),
  flag: svg(`<path d="M5 21V4"/><path d="M5 5h13l-3 4 3 4H5" fill="currentColor" fill-opacity=".2"/>`),
  skull: svg(`<path d="M5 12a7 7 0 1 1 14 0c0 2-1 3-2 3.5V19H7v-3.5C6 15 5 14 5 12z"/><circle cx="9.3" cy="12" r="1.3" fill="currentColor"/><circle cx="14.7" cy="12" r="1.3" fill="currentColor"/>`),
  stop: svg(`<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" fill-opacity=".2"/>`),
  formation: svg(`<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>`),
  star: svg(`<path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" fill="currentColor" fill-opacity=".2"/>`),
  road: svg(`<path d="M8 21 10 3M16 21 14 3"/><path d="M12 6v3M12 12v3M12 18v2"/>`),
  trash: svg(`<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v6M14 11v6"/>`),
  x: svg(`<path d="m6 6 12 12M18 6 6 18"/>`),
  // units
  settler: svg(`<path d="M5 8c3-3 9-3 14 0"/><path d="M12 6 6 21"/><path d="M12 6l2 2"/>`),
  infantry: svg(`<path d="M12 3 4.5 6v6c0 4 3 7 7.5 9 4.5-2 7.5-5 7.5-9V6z" fill="currentColor" fill-opacity=".2"/><path d="M12 7v10M8 11h8"/>`),
  archer: svg(`<path d="M7 3c8 2 8 16 0 18"/><path d="M7 12h13M17 9l3 3-3 3"/>`),
  cavalry: svg(`<path d="M4 20c0-6 2-9 6-11l2-4 2 3c3 1 6 3 6 8"/><path d="M10 9 8 12M14 8h.01"/>`),
  knight: svg(`<path d="M4 20c0-6 2-9 6-11l2-4 2 3c3 1 6 3 6 8" fill="currentColor" fill-opacity=".2"/><path d="M10 9 8 12M14 8h.01M3 21h18"/>`),
  spearman: svg(`<path d="M5 20 19 4M16 3l5 0 0 5"/><circle cx="7" cy="17" r="3"/>`),
  mangonel: svg(`<path d="M3 20h18M6 20l4-9M18 20l-3-9M5 7l9 4"/><circle cx="5" cy="6" r="2" fill="currentColor"/>`),
  boat: svg(`<path d="M3 15h18l-3 5H6z" fill="currentColor" fill-opacity=".2"/><path d="M12 15V4l6 8"/>`),
  // buildings
  citadel: svg(`<path d="M4 21V9l3-2v3l3-2v3l2-3 2 3V8l3 2V7l3 2v12z" fill="currentColor" fill-opacity=".2"/><path d="M10 21v-5h4v5"/>`),
  barracks: svg(`<path d="M3 20 12 5l9 15z" fill="currentColor" fill-opacity=".2"/><path d="M10 20v-5h4v5"/>`),
  stable: svg(`<path d="M3 20V10l9-5 9 5v10z" fill="currentColor" fill-opacity=".2"/><path d="M8 20v-6h8v6M12 10v4"/>`),
  archerTower: svg(`<path d="M8 21V10h8v11M6 10V6h2v2h2V6h4v2h2V6h2v4z" fill="currentColor" fill-opacity=".2"/>`),
  watchtower: svg(`<path d="M9 21 10 8h4l1 13M7 8h10l-1-4H8z" fill="currentColor" fill-opacity=".2"/>`),
  palisade: svg(`<path d="M4 20V8l2-2 2 2v12M10 20V8l2-2 2 2v12M16 20V8l2-2 2 2v12"/>`),
  workshop: svg(`<circle cx="10" cy="12" r="4"/><path d="M10 6v2M10 16v2M4 12h2M14 12h2"/><path d="M15 17l5-8"/>`),
  dock: svg(`<circle cx="12" cy="6" r="2"/><path d="M12 8v13M7 12h10M5 17c1 3 4 4 7 4s6-1 7-4"/>`),
  bridge: svg(`<path d="M2 14h20M4 14V9M8 14V9M12 14V9M16 14V9M20 14V9M2 9h20M5 18c2-2 4-2 7 0s5 2 7 0"/>`),
} as const;
export type IconName = keyof typeof ICON;
export const icon = (n: string): string => (ICON as Record<string, string>)[n] ?? ICON.star;
