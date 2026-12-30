// ClueCheck by Saiefedine Nefzi. MIT licence.
// Checks on what a document says: numbers with a check digit, dates, totals. The text comes from the
// file itself or from text recognition, which can misread a character. Findings from recognition stay "medium".
import { readMrz, checkIban, IBAN_LENGTH } from './identity.js';

export const luhn = (digits) => [...digits].reverse().reduce((sum, c, i) => { const n = +c * (i % 2 ? 2 : 1); return sum + (n > 9 ? n - 9 : n); }, 0) % 10 === 0;

/** Rebuild machine-readable lines from recognised text, where fillers are often lost or doubled. */
export function findMrz(text, now) {
  const lines = text.split('\n').map((l) => l.toUpperCase().replace(/[«‹]/g, '<').replace(/[^A-Z0-9<]/g, '')).filter((l) => l.length >= 26 && l.length <= 50);
  const digits = (s) => s.replace(/[OQD]/g, '0').replace(/[IL]/g, '1').replace(/Z/g, '2').replace(/S/g, '5').replace(/B/g, '8').replace(/G/g, '6');
  const fill = (l, n) => (l.length >= n ? l.slice(0, n) : l + '<'.repeat(n - l.length));
  const parts = (l, ranges) => ranges.reduce((s, [a, b]) => s.slice(0, a) + digits(s.slice(a, b)) + s.slice(b), l);
  for (let i = 0; i < lines.length - 1; i++) {
    const [a, b, c] = lines.slice(i, i + 3);
    if (/^P[A-Z<]/.test(a) && a.includes('<') && b.length >= 42 && b.length <= 46) {
      const r = readMrz(fill(a, 44) + '\n' + parts(fill(b, 44), [[9, 10], [13, 20], [21, 28], [42, 44]]), now);
      if (r?.birth) return r;
    }
    if (c && /^[ACI][A-Z<]/.test(a) && b.length >= 28 && b.length <= 32 && a.length >= 28 && c.includes('<<')) {
      const r = readMrz([parts(fill(a, 30), [[14, 15]]), parts(fill(b, 30), [[0, 7], [8, 15], [29, 30]]), fill(c, 30)].join('\n'), now);
      if (r?.birth) return r;
    }
  }
  return null;
}

const DATE = /(?<![\d/.-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?![\d/-])|(?<![\d/.-])(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?![\d/.-])/g;

export function findDates(text) {
  const out = [];
  for (const m of text.matchAll(DATE)) {
    let [y, mo, d] = m[3] ? [+m[3], +m[2], +m[1]] : [+m[4], +m[5], +m[6]];
    if (y < 1900 || y > 2100) continue;
    if (mo > 12 && d <= 12) [mo, d] = [d, mo]; // month first
    const date = new Date(Date.UTC(y, mo - 1, d));
    out.push({ text: m[0], at: m.index, date: date.getUTCMonth() === mo - 1 && date.getUTCDate() === d ? date : null });
  }
  return out;
}

const LABELS = {
  birth: /(date of birth|birth ?date|\bdob\b|date de naissance|n[ée]e? le|fecha de nacimiento|data di nascita|geburtsdatum|出生日期|تاريخ (الميلاد|الولادة))/i,
  issue: /(date of issue|issu(e|ing) date|issued on|date de d[ée]livrance|fecha de (emisi[óo]n|expedici[óo]n)|data di (rilascio|emissione)|ausstellungsdatum|签发日期|تاريخ (الإصدار|الاصدار))/i,
  expiry: /(date of expiry|expiry date|expir(es|ation)( date| on)?|valid until|date d.expiration|valable jusqu|fecha de (caducidad|vencimiento)|data di scadenza|scadenza|g[üu]ltig bis|ablaufdatum|有效期至|تاريخ (الانتهاء|الإنتهاء))/i,
};

/** The date printed right after a label, on the same line or the next one. Two labels in between make it unsafe to say. */
export function labelled(text, dates, kind) {
  const m = LABELS[kind].exec(text);
  if (!m) return null;
  const from = m.index + m[0].length;
  const next = dates.find((d) => d.at >= from);
  if (!next || next.at - from > 40) return null;
  const between = text.slice(from, next.at);
  return Object.values(LABELS).some((r) => r.test(between)) ? null : next.date;
}

const TAX = /\b(vat|tax|tva|iva|mwst|ust|discount|remise|descuento|sconto|rabatt|shipping|delivery|livraison|env[ií]o|spedizione|versand|deposit|acompte|balance|timbre)\b|ضريبة|خصم|税|折扣/i;
const TOTAL = /^\W*(grand total|total( due| amount| ttc)?|montant total|importe total|totale|gesamt(betrag)?|summe|合计|总计|المجموع|الإجمالي)/i;
const money = (s) => { const t = s.replace(/[\s'’]/g, ''); return +(/,\d{2}$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')); };
const AMOUNT = /(\d{1,3}(?:[ ,.'’]\d{3})*|\d+)[.,]\d{2}(?=\D*$)/;

/** Add up the lines above a total. Only answers for simple bills, without tax, discount or delivery. */
export function checkSum(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const at = lines.findIndex((l) => TOTAL.test(l) && AMOUNT.test(l));
  if (at < 3 || TAX.test(text) || /sub-?total|sous-total|zwischensumme|subtotale/i.test(text)) return null;
  const items = [];
  for (let i = at - 1; i >= 0; i--) {
    const m = AMOUNT.exec(lines[i]);
    if (!m) break;
    items.push(money(m[0]));
  }
  if (items.length < 3) return null;
  const sum = Math.round(items.reduce((a, b) => a + b, 0) * 100) / 100;
  const total = money(AMOUNT.exec(lines[at])[0]);
  return { sum, total, ok: Math.abs(sum - total) < 0.011 };
}

const OFFICIAL = /residence (permit|card|visa)|resident identity|identity card|national id\b|passport|entry permit|return permit|driv(ing|er.?s) licen[cs]e|birth certificate|carte (nationale )?d.identit|titre de s[ée]jour|passeport|permis de (conduire|s[ée]jour)|documento nacional de identidad|permiso de residencia|pasaporte|carta d.identit|permesso di soggiorno|passaporto|personalausweis|aufenthaltstitel|reisepass|身份证|护照|居留证|بطاقة (الهوية|تعريف)|جواز سفر|إقامة/i;

export function analyseContent(text, { read = false } = {}, now = new Date()) {
  const clues = [];
  const add = (id, level, p) => clues.push({ id, level, p });
  if (!text.trim()) return clues;

  if (/\b(specimen|sample|void|not valid|template|spécimen|muestra|muster|campione)\b|样本|نموذج/i.test(text) && OFFICIAL.test(text)) add('txt_sample', 'medium');

  const mrz = findMrz(text, now);
  if (mrz) mrz.bad.length ? add('mrz_bad', read ? 'medium' : 'strong', { fields: mrz.bad }) : add('mrz_ok', 'good');

  const uae = /(?<!\d)784[-\s.]?(\d{4})[-\s.]?(\d{7})[-\s.]?(\d)(?!\d)/.exec(text);
  if (uae) luhn(uae[0].replace(/\D/g, '')) ? add('uae_ok', 'good') : add('uae_bad', read ? 'medium' : 'strong');

  for (const m of text.matchAll(/\b([A-Z]{2})\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g)) {
    const size = IBAN_LENGTH[m[1]];
    const value = m[0].replace(/ /g, '');
    if (!size || value.length < size) continue;
    if (!checkIban(value.slice(0, size)).ok) { add('iban_text', 'medium'); break; }
  }

  const dates = findDates(text);
  const wrong = dates.find((d) => !d.date);
  if (wrong) add('date_wrong', 'medium', { text: wrong.text });
  const [birth, issue, expiry] = ['birth', 'issue', 'expiry'].map((k) => labelled(text, dates, k));
  if (issue && expiry && expiry < issue) add('date_order', 'medium');
  else if (birth && issue && issue < birth) add('date_order', 'medium');
  const differs = (a, b) => a && b && a.getTime() !== b.getTime();
  if (mrz && !mrz.bad.length && (differs(birth, mrz.birth) || differs(expiry, mrz.expiry))) add('mrz_differs', read ? 'medium' : 'strong');
  const official = OFFICIAL.test(text) || !!mrz || !!uae;
  if (official && (mrz?.expiry || expiry) && (mrz?.expiry || expiry) < now) add('id_expired', 'weak');

  const sum = checkSum(text);
  if (sum) add(sum.ok ? 'sum_ok' : 'sum_bad', sum.ok ? 'good' : read ? 'medium' : 'strong', { sum: sum.sum.toFixed(2), total: sum.total.toFixed(2) });

  if (official) add(uae || /united arab emirates|\bUAE\b|الإمارات/i.test(text) ? 'official_uae' : 'official', 'info');
  return clues;
}
