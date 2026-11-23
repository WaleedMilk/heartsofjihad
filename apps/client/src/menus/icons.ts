/** Inline SVG icons for the menus (stroke = currentColor). No emoji, no figures. */
const s = (body: string): string =>
  `<svg class="mn-ic" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICON = {
  back: s('<path d="M15 5l-7 7 7 7"/>'),
  play: s('<path d="M7 4.5l12 7.5-12 7.5z" fill="currentColor"/>'),
  globe: s('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.2 3.2 3.2 14.8 0 18M12 3c-3.2 3.2-3.2 14.8 0 18"/>'),
  book: s('<path d="M4 5.5c3-1 6-.8 8 1 2-1.8 5-2 8-1v13c-3-1-6-.8-8 1-2-1.8-5-2-8-1z"/><path d="M12 6.500v13"/>'),
  gear: s('<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="7" stroke-dasharray="3.5 2.6"/>'),
  close: s('<path d="M6 6l12 12M18 6L6 18"/>'),
  dice: s('<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.1" fill="currentColor"/><circle cx="15" cy="15" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/>'),
  ban: s('<circle cx="12" cy="12" r="8"/><path d="M6.5 6.500l11 11"/>'),
  drop: s('<path d="M12 3.500c3.5 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 2.5-6.5 6-11z"/>'),
  plateau: s('<path d="M3 19l5-9 3 4 3-6 7 11z"/>'),
  pyramid: s('<path d="M12 4l9 15H3z"/><path d="M12 4v15"/>'),
  boat: s('<path d="M3 15h18l-3 5H6z"/><path d="M12 3v12M12 4.500l6 9h-6"/>'),
  tree: s('<path d="M12 3l5 7h-3l4 6H6l4-6H7z"/><path d="M12 16v5"/>'),
  bridge: s('<path d="M3 17h18M5 17v-4a7 7 0 0 1 14 0v4"/>'),
  check: s('<path d="M5 12.500l4.5 4.500L19 7.5"/>'),
  star: s('<path d="M12 3.500l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.800l6-.8z" fill="currentColor"/>'),
  link: s('<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>'),
  sound: s('<path d="M4 9.500v5h4l5 4v-13l-5 4z"/><path d="M16.5 9a4 4 0 0 1 0 6M18.5 6.500a7.5 7.5 0 0 1 0 11"/>'),
  keys: s('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>'),
  screen: s('<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.500V20"/>'),
  lock: s('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
};

/** Eight-point star (two rotated squares): the one ornament the menus use. */
export const STAR = `<svg class="mn-star" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="9" y="9" width="30" height="30"/><rect x="9" y="9" width="30" height="30" transform="rotate(45 24 24)"/><circle cx="24" cy="24" r="6.5"/><circle cx="24" cy="24" r="2" fill="currentColor"/></svg>`;
