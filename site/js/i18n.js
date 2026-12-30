// ClueCheck by Saiefedine Nefzi. MIT licence.
export const LANGS = { en: 'English', fr: 'Français', es: 'Español', it: 'Italiano', de: 'Deutsch', zh: '中文', ar: 'العربية' };
let texts = {}, base = {};
export let lang = 'en';

const load = async (code) => (await fetch(`i18n/${code}.json`)).json();

export function firstLanguage(saved) {
  const asked = new URLSearchParams(location.search).get('lang');
  return [asked, saved, ...(navigator.languages || []).map((l) => l.slice(0, 2).toLowerCase())].find((l) => Object.hasOwn(LANGS, l || '')) || 'en';
}

export async function setLanguage(code) {
  if (!Object.keys(base).length) base = await load('en');
  if (!Object.hasOwn(LANGS, code)) code = 'en';
  texts = code === 'en' ? base : await load(code).catch(() => { code = 'en'; return base; });
  lang = code;
  document.documentElement.lang = code === 'zh' ? 'zh-Hans' : code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
}

export function t(key, params = {}) {
  const text = texts[key] ?? base[key] ?? key;
  // Isolate inserted values, so a Latin file name does not scramble an Arabic sentence.
  return text.replace(/\{(\w+)\}/g, (_, k) => (lang === 'ar' ? `\u2068${params[k] ?? ''}\u2069` : params[k] ?? ''));
}

const locale = () => (lang === 'ar' ? 'ar-TN' : lang);
export const num = (n, o) => new Intl.NumberFormat(locale(), o).format(n);
export const day = (d) => new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(d));
export const shortDay = (d) => new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' }).format(new Date(d));
export const moment = (d) => new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d));
export const country = (code) => { try { return new Intl.DisplayNames([locale()], { type: 'region' }).of(code) || code; } catch { return code; } };
export function ago(d) {
  const s = (new Date(d) - Date.now()) / 1000;
  const f = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
  for (const [unit, n] of [['day', 86400], ['hour', 3600], ['minute', 60]]) if (Math.abs(s) >= n) return f.format(Math.round(s / n), unit);
  return f.format(0, 'minute');
}
