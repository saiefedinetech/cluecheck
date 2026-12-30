// ClueCheck by Saiefedine Nefzi. MIT licence.
const P = {
  doc: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="2.500"/><path d="m4 17 5-5 4 4 3-3 4 4"/><circle cx="15.500" cy="8.500" r="1.200"/>',
  vid: '<rect x="3" y="4" width="18" height="16" rx="2.500"/><path d="m10 9 5 3-5 3z"/>',
  txt: '<path d="M4 4h16v12h-9l-5 4v-4H4z"/><path d="M8 8.500h8M8 12h5"/>',
  id: '<rect x="3" y="5" width="18" height="14" rx="2.500"/><circle cx="8.500" cy="11" r="2"/><path d="M5.500 16c.6-1.600 5.400-1.600 6 0M14.500 10H18M14.500 14H18"/>',
  home: '<path d="m4 11 8-7 8 7v9h-5v-6H9v6H4z"/>', chart: '<path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6"/>', shield: '<path d="M12 3 20 6v6c0 4.500-3.300 7.500-8 9-4.700-1.500-8-4.500-8-9V6z"/><path d="m8.500 12 2.500 2.500 4.500-5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M18.400 5.600l-2.200 2.200M7.800 16.200l-2.200 2.200"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', down: '<path d="m6 9 6 6 6-6"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  up: '<path d="M12 16V5M7 10l5-5 5 5M4 16v4h16v-4"/>', save: '<path d="M12 4v11M7 10l5 5 5-5M4 16v4h16v-4"/>', warn: '<path d="M12 4 22 20H2z"/><path d="M12 10v4.500M12 17.300v.2"/>', ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.800v.2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', redo: '<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>', prev: '<path d="M17 5v14L8 12zM6 5v14"/>', next: '<path d="M7 5v14l9-7zM18 5v14"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>', check: '<path d="m5 12 5 5 9-10"/>',
};
export const icon = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name]}</svg>`;
export const logo = '<svg class="mark" viewBox="0 0 40 44" aria-hidden="true"><path d="M20 2 37 8v13c0 10.500-7 17.500-17 21C10 38.500 3 31.500 3 21V8z" fill="#6d55ff"/><path d="M20 7.500 32 11.800V21c0 7.500-4.700 12.600-12 15.500C12.700 33.600 8 28.500 8 21v-9.200z" class="mark-in"/><path d="m13.500 21.500 4.700 4.700 8.600-9.200" fill="none" stroke="#6d55ff" stroke-width="3.600" stroke-linecap="round" stroke-linejoin="round"/></svg>';
