// ClueCheck by Saiefedine Nefzi. MIT licence.
// Settings and history live in this browser only. Storage can be blocked, so every access is guarded.
const KEY = 'cluecheck';
const blank = { lang: '', name: '', keep: true, history: [] };
let data = { ...blank };
try { data = { ...blank, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; if (!Array.isArray(data.history)) data.history = []; } catch { /* start empty */ }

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
