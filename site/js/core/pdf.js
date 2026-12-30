// ClueCheck by Saiefedine Nefzi. MIT licence.
// PDF structure checks on the raw bytes, plus font checks on text positions supplied by PDF.js.
import { latin1, utf8, dateClues, xmlText } from './util.js';

const EDITORS = /ilovepdf|sejda|smallpdf|pdfescape|pdffiller|dochub|pdf24|foxit (?:phantom|pdf editor)|phantompdf|nitro|pdfelement|wondershare|pdf-?xchange|soda ?pdf|master pdf|pdf expert|xodo|pdfsam|pdf candy|pdf2go|inkscape|libreoffice draw|pymupdf|pypdf|pdf-lib|qpdf|itext ?sharp|pdftk/i;
const DESIGN = /photoshop|illustrator|gimp|canva|coreldraw|affinity|figma|pixelmator|paint\.net|photopea|imagemagick/i;

// Software that turns whatever is on the screen into a PDF. The first group is not used by scanners.
const PRINTERS = /microsoft: print to pdf|cutepdf|dopdf|novapdf|bullzip|pdfcreator|primopdf|img2pdf|imagetopdf|jpg ?to ?pdf|image ?to ?pdf|convertapi|pdf24 creator/i;
const SYSTEM = /quartz pdfcontext|skia\/pdf|android|chromium/i;

/** JPEG pictures stored in the file exactly as they were added, with their own details. */
export function pictures(bytes, raw = latin1(bytes), limit = 12) {
  const out = [];
  for (let at = raw.indexOf('/DCTDecode'); at >= 0 && out.length < limit; at = raw.indexOf('/DCTDecode', at + 10)) {
    const start = raw.indexOf('stream', at);
    if (start < 0 || start - at > 2000) continue;
    const from = raw.indexOf('\xff\xd8\xff', start);
    const end = raw.indexOf('endstream', start);
    if (from < 0 || end < 0 || from > start + 12) continue;
    out.push(bytes.subarray(from, end));
  }
  return out;
}

export function parsePdfDate(text) {
  const m = /(\d{4})-?(\d\d)?-?(\d\d)?[T ]?(\d\d)?:?(\d\d)?:?(\d\d)?(?:\.\d+)?(?:(Z)|([+-])(\d\d)'?:?(\d\d)?)?/.exec(text || '');
  if (!m) return null;
  let t = Date.UTC(+m[1], (m[2] || 1) - 1, +(m[3] || 1), +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  if (m[8]) t -= (m[8] === '+' ? 1 : -1) * (+m[9] * 60 + +(m[10] || 0)) * 6e4;
  return new Date(t);
}

/** Split the file into the versions saved inside it. Each entry is the byte length of one version. */
export function revisions(raw) {
  const ends = [];
  const re = /startxref\s+(\d+)\s+%%EOF[\r\n]{0,2}/g;
  for (let m; (m = re.exec(raw));) ends.push({ end: m.index + m[0].length, xref: +m[1] });
  // A “fast web view” file has a second marker near the start that is not a saved version.
  if (ends.length > 1 && /\/Linearized\s+\d/.test(raw.slice(0, 2048)) && (ends[0].xref === 0 || ends[0].end < 4096)) ends.shift();
  return ends.map((e) => e.end);
}

export function signatures(raw) {
  const out = [];
  const re = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
  for (let m; (m = re.exec(raw));) out.push(+m[3] + +m[4]);
  return out.sort((a, b) => a - b);
}

/** info: { Title, Producer, Creator, CreationDate, ModDate }, xmp: { create, modify, producer, tool } */
export function analysePdf(bytes, { info = {}, xmp = {}, annotations = [], textPages = 0, pages = 0, hasScript = false, attachments = 0, fontMix = [] } = {}) {
  const raw = latin1(bytes);
  const clues = [];
  const versions = revisions(raw);
  const signed = signatures(raw);
  const lastSigned = signed.at(-1) || 0;

  if (signed.length) {
    clues.push({ id: 'pdf_signed', level: 'info', p: { n: signed.length } });
    const tail = raw.slice(lastSigned);
    // Long-term validation data and time stamps are added after signing without changing the pages.
    const harmless = /\/DSS\b|\/DocTimeStamp|\/VRI\b/.test(tail) && !/\/Type\s*\/Page\b|\/Contents\b|\/Annot\b/.test(tail);
    if (tail.trim().length > 64 && !harmless) clues.push({ id: 'pdf_after_sign', level: 'strong' });
  }
  const extra = versions.length - 1 - signed.length;
  if (extra > 0) clues.push({ id: 'pdf_versions', level: 'medium', p: { n: extra } });

  const software = [info.Creator, info.Producer, xmp.tool, xmp.producer].filter(Boolean).join(' | ');
  const design = DESIGN.exec(software);
  const editor = EDITORS.exec(software);
  if (design) clues.push({ id: 'pdf_design', level: 'medium', p: { name: design[0] } });
  else if (editor) clues.push({ id: 'pdf_editor', level: 'medium', p: { name: editor[0] } });

  const created = parsePdfDate(info.CreationDate) || parsePdfDate(xmp.create);
  const modified = parsePdfDate(info.ModDate) || parsePdfDate(xmp.modify);
  clues.push(...dateClues(created, modified));
  const c2 = info.CreationDate && parsePdfDate(xmp.create);
  const m2 = info.ModDate && parsePdfDate(xmp.modify);
  // Whole-hour gaps are time zone differences, so only a gap above a day counts.
  if ((c2 && Math.abs(c2 - created) > 864e5) || (m2 && Math.abs(m2 - modified) > 864e5)) clues.push({ id: 'pdf_mismatch', level: 'medium' });

  const cover = annotations.filter((a) => /^(FreeText|Stamp|Square|Redact|Ink)$/.test(a));
  if (cover.length) clues.push({ id: 'pdf_overlay', level: 'medium', p: { n: cover.length } });
  if (fontMix.length) clues.push({ id: 'pdf_fonts', level: 'medium', p: { text: fontMix.slice(0, 3).map((f) => f.text).join(', ') } });
  if (hasScript) clues.push({ id: 'pdf_script', level: 'medium' });
  if (attachments) clues.push({ id: 'pdf_attach', level: 'info', p: { n: attachments } });
  if (pages && !textPages) {
    const tool = PRINTERS.exec(software) || SYSTEM.exec(software);
    if (tool) clues.push({ id: 'pdf_print', level: PRINTERS.test(software) ? 'medium' : 'weak', p: { name: tool[0], who: info.Author || '-' } });
    clues.push({ id: 'pdf_scan', level: 'info' });
  }
  if (!software && !created && !modified) clues.push({ id: 'no_meta', level: 'info' });

  return {
    clues,
    versions,
    facts: { pages, created, modified, creator: info.Creator, producer: info.Producer, author: info.Author, versions: versions.length || 1, signatures: signed.length },
  };
}

export function parseXmp(text) {
  const attribute = (tag) => { const at = text.indexOf(`${tag}="`); return at < 0 ? '' : text.slice(at + tag.length + 2, at + tag.length + 502).split('"')[0]; };
  const get = (tag) => xmlText(text, tag) || attribute(tag);
  return { create: get('xmp:CreateDate'), modify: get('xmp:ModifyDate'), producer: get('pdf:Producer'), tool: get('xmp:CreatorTool') };
}
export const findXmp = (bytes) => {
  const raw = latin1(bytes);
  const a = raw.lastIndexOf('<x:xmpmeta');
  const b = a < 0 ? -1 : raw.indexOf('</x:xmpmeta>', a);
  return b < 0 ? '' : utf8(bytes.subarray(a, b));
};

/**
 * Find amounts and dates printed in a rare font next to text in the usual one.
 * items: [{ str, font, x, y, w, h }] for one page. Bold and regular cuts of one family count as the same font.
 */
export function mixedFonts(items) {
  const family = (n) => (n || '').replace(/^[A-Z]{6}\+/, '').replace(/[-, ]?(regular|bold|italic|oblique|semi|demi|extra|light|medium|black|heavy|book|roman|mt|ps|std|pro|\d+)+/gi, '').replace(/[^a-z]/gi, '').toLowerCase();
  const isValue = (s) => /\d/.test(s) && /^[\s\d.,:/\-€$£¥%()+A-Z]{2,24}$/.test(s.trim());
  const values = items.filter((i) => isValue(i.str));
  if (values.length < 4) return [];
  const count = {};
  for (const v of values) count[family(v.font)] = (count[family(v.font)] || 0) + 1;
  const [main, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  if (!main || n < values.length * 0.7) return [];
  return values.filter((v) => family(v.font) && family(v.font) !== main && count[family(v.font)] <= Math.max(2, values.length * 0.15));
}
