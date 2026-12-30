// ClueCheck by Saiefedine Nefzi. MIT licence.
// Check digits of passports and ID cards (ICAO 9303) and of bank account numbers (IBAN, ISO 13616).

const value = (c) => (c === '<' ? 0 : /\d/.test(c) ? +c : c.charCodeAt(0) - 55);
export const checkDigit = (s) => [...s].reduce((sum, c, i) => sum + value(c) * [7, 3, 1][i % 3], 0) % 10;
const passes = (s, d) => (d === '<' ? /^<*$/.test(s) : String(checkDigit(s)) === d);

function date(yymmdd, future, now) {
  if (!/^\d{6}$/.test(yymmdd)) return null;
  const [y, m, d] = [0, 2, 4].map((i) => +yymmdd.slice(i, i + 2));
  const here = now.getUTCFullYear();
  let year = 2000 + y;
  if (!future && Date.UTC(year, m - 1, d) > now) year -= 100;
  if (future && year > here + 50) year -= 100;
  const out = new Date(Date.UTC(year, m - 1, d));
  return out.getUTCMonth() === m - 1 ? out : null;
}

export function readMrz(input, now = new Date()) {
  let lines = (input || '').toUpperCase().replace(/[«‹]/g, '<').split(/\n+/).map((l) => l.replace(/\s/g, '')).filter(Boolean);
  if (lines.length === 1 && lines[0].length === 88) lines = [lines[0].slice(0, 44), lines[0].slice(44)];
  if (lines.length === 1 && lines[0].length === 90) lines = [0, 30, 60].map((i) => lines[0].slice(i, i + 30));
  if (lines.some((l) => /[^A-Z0-9<]/.test(l))) return null;
  const shape = lines.map((l) => l.length).join();
  const bad = [];
  const test = (name, s, d) => { if (!passes(s, d)) bad.push(name); };
  let r;
  if (shape === '44,44' || shape === '36,36') {
    const [a, b] = lines;
    r = { kind: a[0] === 'P' ? 'passport' : a[0] === 'V' ? 'visa' : 'card', state: a.slice(2, 5), names: a.slice(5), number: b.slice(0, 9), nation: b.slice(10, 13), birth: b.slice(13, 19), sex: b[20], expiry: b.slice(21, 27) };
    test('number', r.number, b[9]); test('birth', r.birth, b[19]); test('expiry', r.expiry, b[27]);
    if (a[0] !== 'V') {
      if (shape === '44,44') { test('extra', b.slice(28, 42), b[42] === '<' && !/^<*$/.test(b.slice(28, 42)) ? 'x' : b[42]); test('all', b.slice(0, 10) + b.slice(13, 20) + b.slice(21, 43), b[43]); }
      else test('all', b.slice(0, 10) + b.slice(13, 20) + b.slice(21, 35), b[35]);
    }
  } else if (shape === '30,30,30') {
    const [a, b, c] = lines;
    r = { kind: 'card', state: a.slice(2, 5), names: c, number: a.slice(5, 14), nation: b.slice(15, 18), birth: b.slice(0, 6), sex: b[7], expiry: b.slice(8, 14) };
    let digit = a[14];
    if (digit === '<') { // numbers longer than nine characters continue in the optional field
      const rest = a.slice(15).split('<')[0];
      if (rest) { r.number += rest.slice(0, -1); digit = rest.at(-1); }
    }
    test('number', r.number, digit); test('birth', r.birth, b[6]); test('expiry', r.expiry, b[14]);
    test('all', a.slice(5, 30) + b.slice(0, 7) + b.slice(8, 15) + b.slice(18, 29), b[29]);
  } else return null;
  const [last, first = ''] = r.names.split('<<');
  return {
    kind: r.kind, state: r.state.replace(/</g, ''), nation: r.nation.replace(/</g, ''), number: r.number.replace(/</g, ''),
    last: last.replace(/</g, ' ').trim(), first: first.replace(/</g, ' ').trim(), sex: r.sex === '<' ? '' : r.sex,
    birth: date(r.birth, false, now), expiry: date(r.expiry, true, now), bad,
  };
}

export const IBAN_LENGTH = { AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, BR: 29, BY: 28, CH: 21, CR: 22, CY: 28, CZ: 24, DE: 22, DK: 18, DO: 28, EE: 20, EG: 29, ES: 24, FI: 18, FO: 18, FR: 27, GB: 22, GE: 22, GI: 23, GL: 18, GR: 27, GT: 28, HR: 21, HU: 28, IE: 22, IL: 23, IQ: 23, IS: 26, IT: 27, JO: 30, KW: 30, KZ: 20, LB: 28, LC: 32, LI: 21, LT: 20, LU: 20, LV: 21, LY: 25, MC: 27, MD: 24, ME: 22, MK: 19, MR: 27, MT: 31, MU: 30, NL: 18, NO: 15, PK: 24, PL: 28, PS: 29, PT: 25, QA: 29, RO: 24, RS: 22, SA: 24, SE: 24, SI: 19, SK: 24, SM: 27, ST: 25, SV: 28, TN: 24, TR: 26, UA: 29, VA: 22, VG: 24, XK: 20 };

export function checkIban(input) {
  const s = (input || '').toUpperCase().replace(/[\s-]/g, '');
  const country = s.slice(0, 2);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{8,30}$/.test(s)) return { ok: false, reason: 'form', country };
  if (IBAN_LENGTH[country] && IBAN_LENGTH[country] !== s.length) return { ok: false, reason: 'length', country };
  let rest = 0;
  for (const c of s.slice(4) + s.slice(0, 4)) for (const d of String(/\d/.test(c) ? c : c.charCodeAt(0) - 55)) rest = (rest * 10 + +d) % 97;
  return { ok: rest === 1, reason: rest === 1 ? '' : 'digits', country };
}

/** Compare names without accents, order or the letters that travel documents spell out. */
const words = (s) => (s || '').toUpperCase().replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE').replace(/ß/g, 'SS').normalize('NFD').replace(/[^A-Z ]/g, (c) => (/[-'’]/.test(c) ? ' ' : '')).split(/\s+/).filter(Boolean);
export function sameName(typed, mrz) {
  const a = words(typed), b = words(mrz);
  if (!a.length) return true;
  const joined = b.join('');
  return a.every((w) => b.some((x) => x === w || (x.length >= 3 && w.startsWith(x))) || joined.includes(w));
}

export function analyseIdentity({ mrz = '', name = '', birth = '', number = '', iban = '' }, now = new Date()) {
  const clues = [], facts = {};
  if (mrz.trim()) {
    const r = readMrz(mrz, now);
    if (!r) throw new Error('mrz');
    if (r.bad.length) clues.push({ id: 'id_digits', level: 'strong', p: { fields: r.bad } });
    else clues.push({ id: 'id_digits_ok', level: 'good' });
    if (!r.birth || !r.expiry) clues.push({ id: 'id_date', level: 'medium' });
    if (r.expiry && r.expiry < now) clues.push({ id: 'id_expired', level: 'medium' });
    if (name && /[A-Za-zÀ-ÿ]/.test(name) && !sameName(name, `${r.last} ${r.first}`)) clues.push({ id: 'id_name', level: 'strong', p: { a: name, b: `${r.first} ${r.last}` } });
    if (birth && r.birth && birth !== r.birth.toISOString().slice(0, 10)) clues.push({ id: 'id_birth', level: 'strong' });
    if (number && number.toUpperCase().replace(/[^A-Z0-9]/g, '') !== r.number) clues.push({ id: 'id_number', level: 'strong' });
    Object.assign(facts, { holder: `${r.first} ${r.last}`.trim(), number: r.number, state: r.state, nation: r.nation, birth: r.birth, expiry: r.expiry });
  }
  if (iban.trim()) {
    const r = checkIban(iban);
    clues.push(r.ok ? { id: 'iban_ok', level: 'good', p: { country: r.country } } : { id: 'iban_bad', level: 'strong' });
    facts.iban = iban.toUpperCase().replace(/[\s-]/g, '').replace(/(.{4})(?=.)/g, '$1 ');
  }
  if (!clues.length) throw new Error('empty');
  return { clues, facts };
}
