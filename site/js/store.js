// ClueCheck by Saiefedine Nefzi. MIT licence.
// Settings and history live in this browser only. Storage can be blocked, so every access is guarded.
const KEY = 'cluecheck';
const blank = { lang: '', name: '', keep: true, history: [] };
// Anything damaged or edited by hand is dropped, so it cannot break the pages.
const valid = (h) => h && typeof h.id === 'string' && /^[\w-]{1,64}$/.test(h.id) && ['doc', 'img', 'vid', 'txt'].includes(h.tool) && ['none', 'unclear', 'some', 'many'].includes(h.level) && Number.isFinite(h.when) && Number.isFinite(h.ms) && Array.isArray(h.clues) && h.clues.every((c) => c && typeof c.id === 'string') && h.facts && typeof h.facts === 'object';
let data = { ...blank };
try { data = { ...blank, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; data.history = Array.isArray(data.history) ? data.history.filter(valid) : []; if (typeof data.name !== 'string') data.name = ''; } catch { /* start empty */ }

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage is full or blocked */ } };
export const get = (k) => data[k];
export const set = (k, v) => { data[k] = v; save(); };

export function remember(r) {
  // Identity checks are never written to storage.
  if (!data.keep || r.tool === 'id' || r.example) return;
  const { id, tool, name, when, ms, level, clues, facts } = r;
  data.history = [{ id, tool, name, when, ms, level, clues, facts }, ...data.history.filter((h) => h.id !== id)].slice(0, 200);
  save();
}
export const forget = (id) => { data.history = id ? data.history.filter((h) => h.id !== id) : []; save(); };
