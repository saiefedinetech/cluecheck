// ClueCheck by Saiefedine Nefzi. MIT licence.
// Message and link checks. Works offline: no link is ever opened.

const LETTERS = { а: 'a', в: 'b', с: 'c', ԁ: 'd', е: 'e', һ: 'h', і: 'i', ј: 'j', к: 'k', ӏ: 'l', м: 'm', о: 'o', р: 'p', ԛ: 'q', ѕ: 's', т: 't', у: 'y', х: 'x', ո: 'n', ν: 'v', ο: 'o', α: 'a', ε: 'e', ι: 'i', κ: 'k', ρ: 'p', τ: 't', υ: 'u', χ: 'x', η: 'n', ı: 'i', ɡ: 'g' };
const INVISIBLE = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufe00-\ufe0f\ufeff]/g;

/** Lower-case form without accents, invisible characters or look-alike letters. */
export const plain = (s) => [...(s || '').replace(INVISIBLE, '').normalize('NFKD').toLowerCase()].map((c) => LETTERS[c] || c).join('').replace(/\p{M}/gu, '').replace(/[أإآ]/g, 'ا').replace(/ـ/g, '');

const SHORT = new Set('bit.ly tinyurl.com t.co goo.gl is.gd ow.ly cutt.ly rb.gy rebrand.ly shorturl.at t.ly s.id tiny.cc buff.ly lnkd.in v.gd qrco.de'.split(' '));
const RISKY = new Set('click sbs cfd top xyz icu cyou buzz rest zip mov tk ml ga cf gq bond monster quest live online website space fun store beauty lol pw win work support vip hair skin cam bar su help'.split(' '));
const FREE = ['web.core.windows.net', 'workers.dev', 'pages.dev', 'page.link', 'r2.dev', 'firebaseapp.com', 'web.app', 'netlify.app', 'vercel.app', 'github.io', 'herokuapp.com', 'weebly.com', 'wixsite.com', 'glitch.me', 'blogspot.com', 'ipfs.io', 'duckdns.org', 'ddns.net', 'translate.goog', 'onrender.com'];
const DOWNLOAD = /\.(apk|exe|msi|scr|bat|cmd|js|vbs|jar|iso|dmg|hta|lnk)$/i;

export const baseDomain = (host) => {
  const p = host.split('.');
  const n = p.length > 2 && /^(co|com|org|net|gov|gouv|gob|ac|edu|or|ne|go|govt|nom)$/.test(p.at(-2)) && p.at(-1).length === 2 ? 3 : 2;
  return p.slice(-n).join('.');
};

export function findLinks(text) {
  const out = new Set();
  const clean = (text || '').replace(INVISIBLE, '');
  for (const m of clean.matchAll(/\bhttps?:\/\/[^\s<>"'\])}،。，]+/gi)) out.add(m[0].replace(/[.,;:!?]+$/, ''));
  const rest = clean.replace(/\bhttps?:\/\/\S+/gi, ' ').replace(/\S+@\S+/g, ' ');
  for (const m of rest.matchAll(/(?<![\p{L}\d.-])(?:[\p{L}\d](?:[\p{L}\d-]*[\p{L}\d])?\.)+(?:com|net|org|info|biz|io|co|me|app|dev|tn|fr|de|es|it|uk|cn|ru|eu|ly|gl|gd|at|click|top|xyz|icu|online|site|shop|live|store|website|support|vip|help|link|cc|tk|ml|ga|cf|gq|win|work|zip)(?:\/[^\s<>"']*)?(?![\p{L}\d-])/giu)) out.add('http://' + m[0].replace(/[.,;:!?]+$/, ''));
  return [...out].slice(0, 50);
}

function distance(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 9;
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}

const swap = (s) => s.replace(/0/g, 'o').replace(/[1|]/g, 'l').replace(/3/g, 'e').replace(/5/g, 's').replace(/rn/g, 'm').replace(/vv/g, 'w');

/** The company a host name imitates, or an empty string. */
export function imitates(host, brands) {
  const base = baseDomain(host);
  const all = new Set(Object.values(brands).flat());
  if (all.has(base) || all.has(host) || [...all].some((d) => host.endsWith('.' + d))) return '';
  const seen = plain(host);
  const labels = seen.split('.').slice(0, -1).flatMap((l) => [l, ...l.split('-')]);
  for (const brand of Object.keys(brands)) {
    for (const l of labels) {
      const s = swap(l);
      if (l === brand || s === brand) return brand;
      if (brand.length >= 6 && brand !== 'orange' && (l.includes(brand) || s.includes(brand) || distance(s, brand) === 1)) return brand;
    }
  }
  return '';
}

export function checkLink(link, brands, original = link) {
  const clues = [];
  let url;
  try { url = new URL(link); } catch { return { link, host: '', clues: [{ id: 'url_broken', level: 'medium', p: { host: link.slice(0, 60) } }] }; }
  const shown = (/^https?:\/\/([^/?#]+)/i.exec(original)?.[1] || url.host).replace(/^.*@/, '').replace(/:\d+$/, '').toLowerCase();
  const host = url.hostname.replace(/\.$/, '');
  const p = { host: shown };
  const add = (id, level, more) => clues.push({ id, level, p: { ...p, ...more } });
  const isIp = /^[\d.]+$/.test(host) || host.startsWith('[');
  if (isIp) add('url_ip', 'medium');
  if (url.username) add('url_at', 'strong', { host });
  const brand = isIp ? '' : imitates(/[^\x00-\x7f]/.test(shown) ? shown : host, brands);
  if (brand) add('url_brand', 'strong', { brand });
  else if (host.includes('xn--')) add('url_puny', 'medium');
  if (SHORT.has(host.replace(/^www\./, ''))) add('url_short', 'medium');
  if (RISKY.has(host.split('.').at(-1))) add('url_ending', 'medium', { end: host.split('.').at(-1) });
  if (FREE.some((f) => host.endsWith('.' + f))) add('url_free', 'weak');
  if (DOWNLOAD.test(url.pathname)) add('url_file', 'strong');
  if (host.split('.').length > 5 || (host.match(/-/g) || []).length > 2) add('url_long', 'weak');
  if (url.port && !/^(80|443)$/.test(url.port)) add('url_port', 'weak');
  if (/^http:/i.test(original) && original === link && !isIp) add('url_http', 'weak');
  return { link, host: shown, clues };
}

export function analyseText(text, { phrases, brands }) {
  const clean = plain(text);
  const clues = [];
  const level = { secret: 'medium', money: 'medium', urgent: 'weak', reward: 'medium', hush: 'medium' };
  for (const [kind, langs] of Object.entries(phrases)) {
    const seen = new Set();
    for (const list of Object.values(langs)) for (const re of list) {
      const m = new RegExp(re, 'u').exec(clean);
      if (m) seen.add(m[0].replace(/\s+/g, ' ').slice(0, 60));
    }
    if (seen.size) clues.push({ id: `txt_${kind}`, level: level[kind], p: { text: [...seen].slice(0, 3).join(' · ') } });
  }
  if (/[^\W\d_][\u200b\u2060\u00ad]/u.test(text) || /[a-z][а-яα-ω]|[а-яα-ω][a-z]/iu.test(text)) clues.push({ id: 'txt_hidden', level: 'strong' });
  const links = findLinks(text).map((l) => checkLink(l, brands, text.includes(l) ? l : l.replace('http://', 'https://')));
  const seen = new Set();
  for (const c of links.flatMap((l) => l.clues)) {
    const key = c.id + c.p.host;
    if (!seen.has(key)) { seen.add(key); clues.push(c); }
  }
  return { clues, facts: { links: links.map((l) => l.host).filter(Boolean).join(', '), length: [...text].length } };
}
