// ClueCheck by Saiefedine Nefzi. MIT licence.
// Helpers shared by every check. Nothing here touches the page, so the tests can run in Node.

export const WEIGHT = { strong: 0.7, medium: 0.35, weak: 0.15, info: 0, good: 0 };

/** Independent clues add up but never reach 1. This is a rule-based level, not a probability. */
export function levelOf(clues) {
  let rest = 1;
  for (const c of clues) rest *= 1 - (WEIGHT[c.level] ?? 0);
  const score = 1 - rest;
  return score >= 0.65 ? 'many' : score > 0 ? 'some' : 'none';
}

/** These mean that the file holds too little to judge, which is not the same as clean. */
const BLIND = new Set(['pdf_scan', 'no_meta', 'img_stripped', 'img_hidden', 'vid_stripped']);
export function verdict(clues) {
  const level = levelOf(clues);
  return level === 'none' && clues.some((c) => BLIND.has(c.id)) ? 'unclear' : level;
}

/** Text of the first <name …>text</name>. Plain searching, because a pattern can be made to run for minutes. */
export function xmlText(xml, name) {
  let at = -1;
  while ((at = xml.indexOf(`<${name}`, at + 1)) >= 0) {
    if (!/[\s>/]/.test(xml[at + name.length + 1] || '')) continue;
    const open = xml.indexOf('>', at);
    if (open < 0) return '';
    if (xml[open - 1] === '/') continue;
    const close = xml.indexOf('<', open);
    return close > 0 && xml.startsWith(`</${name}`, close) ? xml.slice(open + 1, close).slice(0, 500) : '';
  }
  return '';
}

export const warnings = (clues) => clues.filter((c) => WEIGHT[c.level] > 0);

export const latin1 = (bytes) => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 32768) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return out;
};

export const utf8 = (bytes) => new TextDecoder('utf-8').decode(bytes);

export async function sha256(buffer) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const starts = (b, ...sig) => sig.every((v, i) => v === null || b[i] === v);

/** The real type of a file, read from its first bytes instead of its name. */
export function sniff(b) {
  if (latin1(b.subarray(0, 1024)).includes('%PDF-')) return 'pdf';
  if (starts(b, 0xff, 0xd8, 0xff)) return 'jpg';
  if (starts(b, 0x89, 0x50, 0x4e, 0x47)) return 'png';
  if (starts(b, 0x47, 0x49, 0x46, 0x38)) return 'gif';
  if (starts(b, 0x52, 0x49, 0x46, 0x46) && latin1(b.subarray(8, 12)) === 'WEBP') return 'webp';
  if (starts(b, 0x49, 0x49, 0x2a, 0) || starts(b, 0x4d, 0x4d, 0, 0x2a)) return 'tif';
  if (starts(b, 0x50, 0x4b, 3, 4)) return 'zip';
  if (starts(b, 0x1a, 0x45, 0xdf, 0xa3)) return 'webm';
  if (latin1(b.subarray(4, 8)) === 'ftyp') {
    const brand = latin1(b.subarray(8, 12));
    if (/^(heic|heix|hevc|mif1|msf1)/.test(brand)) return 'heic';
    if (/^avi[fs]/.test(brand)) return 'avif';
    return 'mp4';
  }
  if (/^(moov|mdat|wide|free|skip)$/.test(latin1(b.subarray(4, 8)))) return 'mp4';
  return '';
}

const SAME = { jpeg: 'jpg', jpe: 'jpg', jfif: 'jpg', tiff: 'tif', heif: 'heic', mov: 'mp4', m4v: 'mp4', '3gp': 'mp4', mkv: 'webm', docx: 'zip', xlsx: 'zip', pptx: 'zip', docm: 'zip', xlsm: 'zip', pptm: 'zip' };
export const extOf = (name) => (/\.([a-z0-9]{2,5})$/i.exec(name || '')?.[1] || '').toLowerCase();

export function typeClue(name, real) {
  const ext = extOf(name);
  if (!ext || !real || (SAME[ext] || ext) === real) return [];
  return [{ id: 'file_type', level: 'weak', p: { ext, real } }];
}

export function dateClues(created, modified, now = new Date()) {
  const out = [];
  const day = 864e5;
  const ok = (d) => d instanceof Date && !isNaN(d);
  // One day of tolerance, because many files leave out the time zone.
  if ((ok(created) && created - now > day) || (ok(modified) && modified - now > day)) out.push({ id: 'date_future', level: 'medium' });
  else if (ok(created) && ok(modified)) {
    if (created - modified > day) out.push({ id: 'date_reversed', level: 'medium' });
    else if (modified - created > day) out.push({ id: 'date_later', level: 'weak', p: { days: Math.round((modified - created) / day) } });
  }
  return out;
}

const AI_NAMES = /midjourney|dall[-·. ]?e|stable[ -]?diffusion|comfyui|automatic1111|invokeai|novelai|adobe firefly|firefly|imagen|gpt-?image|chatgpt|openai|sora\b|runway|leonardo\.ai|ideogram|flux\.1|black forest labs|bing image creator|made with google ai|gemini|grok|synthesia|heygen|pika labs|kling ai|luma dream|deepfacelab|faceswap|reface/i;
export const aiName = (text) => AI_NAMES.exec(text || '')?.[0] || '';

/** Look for provenance labels: the IPTC “digital source type” and a C2PA manifest (Content Credentials). */
export function provenance(raw) {
  const out = { c2pa: false, by: '', ai: '' };
  out.c2pa = raw.includes('jumb') && raw.includes('c2pa');
  if (/compositeWithTrainedAlgorithmicMedia|compositeSynthetic/.test(raw)) out.ai = 'edited';
  if (/(?:^|[^A-Za-z])trainedAlgorithmicMedia/.test(raw)) out.ai = 'made';
  if (out.c2pa) out.by = cborText(raw, 'claim_generator_info', 'name') || cborText(raw, 'claim_generator');
  return out;
}

function cborText(raw, key, inner) {
  let at = raw.indexOf(key);
  while (at >= 0) {
    let i = at + key.length;
    if (inner) {
      const j = raw.indexOf(inner, i);
      if (j < 0 || j - i > 80) return '';
      i = j + inner.length;
    }
    const head = raw.charCodeAt(i);
    let len = 0;
    if (head >= 0x60 && head < 0x78) { len = head - 0x60; i += 1; } else if (head === 0x78) { len = raw.charCodeAt(i + 1); i += 2; }
    const text = raw.slice(i, i + len);
    if (len > 1 && /^[\x20-\x7e]+$/.test(text)) return text.slice(0, 60);
    at = raw.indexOf(key, at + key.length);
  }
  return '';
}

export function provenanceClues(found) {
  const out = [];
  if (found.ai === 'made') out.push({ id: 'ai_label', level: 'strong', p: { by: found.by || '-' } });
  if (found.ai === 'edited') out.push({ id: 'ai_edit_label', level: 'strong', p: { by: found.by || '-' } });
  if (found.c2pa) out.push({ id: 'c2pa', level: 'info', p: { by: found.by || '-' } });
  return out;
}
