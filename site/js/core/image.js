// ClueCheck by Saiefedine Nefzi. MIT licence.
// Photo checks: metadata, provenance labels, embedded preview and copied areas.
import { latin1, utf8, aiName, provenance, provenanceClues, dateClues } from './util.js';

const EDITORS = /photoshop|lightroom|gimp|affinity|pixelmator|paint\.net|picsart|snapseed|canva|facetune|faceapp|meitu|photopea|pixlr|luminar|capture one|coreldraw|photoscape|befunky|vsco|remini|airbrush|inpaint|cleanup\.pictures|photoroom/i;

/** Text stored in PNG chunks, where several image generators keep their settings. */
export function pngText(b) {
  const out = {};
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let at = 8; at + 12 <= b.length;) {
    const len = view.getUint32(at);
    const type = latin1(b.subarray(at + 4, at + 8));
    const data = b.subarray(at + 8, at + 8 + Math.min(len, 200000));
    const nul = data.indexOf(0);
    if (type === 'tEXt' && nul > 0) out[latin1(data.subarray(0, nul))] = latin1(data.subarray(nul + 1));
    if (type === 'iTXt' && nul > 0 && data[nul + 1] === 0) {
      const a = data.indexOf(0, nul + 3);
      const c = data.indexOf(0, a + 1);
      out[latin1(data.subarray(0, nul))] = utf8(data.subarray(c + 1));
    }
    if (type === 'IEND') break;
    at += 12 + len;
  }
  return out;
}

const text = (v) => (v && typeof v === 'object' && 'value' in v ? v.value : v);

/** Only the clues that still mean something for a picture placed inside a document. */
export const insideClues = (bytes, meta) => analyseImage(bytes, meta, { type: 'jpg' }).clues.filter((c) => /^(ai_|c2pa|img_editor)/.test(c.id));

export function analyseImage(bytes, meta = {}, { type = '' } = {}) {
  const raw = latin1(bytes);
  const chunks = type === 'png' ? pngText(bytes) : {};
  const found = provenance(raw);
  const clues = provenanceClues(found);
  const make = [meta.Make, meta.Model].filter(Boolean).map(String).join(' ').trim();
  const software = [meta.Software, meta.CreatorTool, meta.ProcessingSoftware, chunks.Software].filter(Boolean).map(String).join(' | ');
  const strings = [software, meta.Artist, text(meta.ImageDescription), text(meta.description), meta.Credit, chunks.Description, chunks.Comment, make].filter((s) => typeof s === 'string').join(' | ');

  if (!found.ai) {
    const settings = /\bSteps: \d+.*\bSampler/s.test(chunks.parameters || text(meta.UserComment) || '') || /"class_type"|"inputs"/.test(chunks.prompt || chunks.workflow || '') || chunks['sd-metadata'] || chunks.Dream;
    const name = aiName(strings);
    if (settings) clues.push({ id: 'ai_settings', level: 'strong' });
    else if (name) clues.push({ id: 'ai_name', level: 'strong', p: { name } });
  }
  const editor = EDITORS.exec(software) || (/<photoshop:|Photoshop 3\.0\0/.test(raw.slice(0, 200000)) && /photoshop/i.exec(raw.includes('Adobe Photoshop') ? 'Photoshop' : ''));
  if (editor) clues.push({ id: 'img_editor', level: 'medium', p: { name: editor[0] } });

  const taken = meta.DateTimeOriginal || meta.CreateDate;
  const changed = meta.ModifyDate || meta.MetadataDate;
  clues.push(...dateClues(taken, changed));
  if (make) clues.push({ id: 'img_camera', level: 'info', p: { name: make } });
  if (Number.isFinite(meta.latitude) && Number.isFinite(meta.longitude)) clues.push({ id: 'img_gps', level: 'info' });
  if (!make && !software && !taken && !found.c2pa && !found.ai && !clues.length) clues.push({ id: 'img_stripped', level: 'info' });

  const gps = Number.isFinite(meta.latitude) && Number.isFinite(meta.longitude) ? `${meta.latitude.toFixed(5)}, ${meta.longitude.toFixed(5)}` : '';
  return { clues, facts: { device: make, creator: software, created: taken, modified: changed, gps } };
}

/** Similarity of two equal-sized grey pictures, from -1 to 1. */
export function correlation(a, b) {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 1;
}

/**
 * Copy-move search: find an area that was duplicated inside the same picture.
 * Every textured 16x16 block gets a coarse fingerprint. Blocks with the same fingerprint vote for the
 * distance between them, and the winning distance is then confirmed pixel by pixel.
 */
export function findCopies(grey, W, H) {
  const B = 16, C = 4;
  if (W < 96 || H < 96) return { skipped: true, areas: [] };
  const I = new Float64Array((W + 1) * (H + 1));
  const S = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let r = 0, s = 0;
    for (let x = 0; x < W; x++) {
      const v = grey[y * W + x];
      r += v; s += v * v;
      I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + r;
      S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + s;
    }
  }
  const box = (T, x, y, n) => T[(y + n) * (W + 1) + x + n] - T[y * (W + 1) + x + n] - T[(y + n) * (W + 1) + x] + T[y * (W + 1) + x];
  const textured = (x, y) => { const m = box(I, x, y, B) / 256; return box(S, x, y, B) / 256 - m * m > 60; };

  const buckets = new Map();
  let flat = 0, all = 0;
  for (let y = 0; y + B <= H; y++) {
    for (let x = 0; x + B <= W; x++) {
      all++;
      if (!textured(x, y)) { flat++; continue; }
      const mean = box(I, x, y, B) / 256;
      let h1 = Math.round(mean / 8), h2 = 7;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const q = Math.round((box(I, x + i * C, y + j * C, C) / 16 - mean) / 7) + 40;
        h1 = (Math.imul(h1, 31) + q) | 0;
        h2 = (Math.imul(h2, 131) ^ q) | 0;
      }
      const key = (h1 >>> 0) * 1048576 + (h2 & 1048575);
      const list = buckets.get(key);
      if (!list) buckets.set(key, [y * W + x]);
      else if (list.length < 6) list.push(y * W + x);
    }
  }
  // Screenshots and drawings repeat letters and icons by nature, so the result would mean nothing.
  if (flat / all > 0.75) return { skipped: true, areas: [] };

  const votes = new Map();
  for (const list of buckets.values()) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const dx = (list[j] % W) - (list[i] % W), dy = Math.floor(list[j] / W) - Math.floor(list[i] / W);
      if (dx * dx + dy * dy < 48 * 48) continue;
      const k = dy * 8192 + dx;
      votes.set(k, (votes.get(k) || 0) + 1);
    }
  }
  const top = [...votes].sort((a, b) => b[1] - a[1]).slice(0, 12);
  if (!top.length || top[0][1] < 60) return { skipped: false, areas: [] };
  // A regular pattern (tiles, windows, fabric) gives many equal distances. One clear winner points to a copy.
  const dxOf = (k) => k - Math.round(k / 8192) * 8192, dyOf = (k) => Math.round(k / 8192);
  const [best, n] = top[0];
  const rival = top.find(([k]) => Math.hypot(dxOf(k) - dxOf(best), dyOf(k) - dyOf(best)) > 6);
  if (rival && rival[1] > n * 0.5) return { skipped: false, areas: [] };

  const dx = dxOf(best), dy = dyOf(best);
  const G = 8, gw = Math.floor(W / G), gh = Math.floor(H / G);
  const hit = new Uint8Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const x = gx * G, y = gy * G;
    if (x + B > W || y + B > H || x + dx < 0 || x + dx + B > W || y + dy < 0 || y + dy + B > H || !textured(x, y)) continue;
    let d = 0;
    for (let j = 0; j < B; j += 2) for (let i = 0; i < B; i += 2) d += Math.abs(grey[(y + j) * W + x + i] - grey[(y + dy + j) * W + x + dx + i]);
    if (d / 64 < 7) hit[gy * gw + gx] = 1;
  }
  const area = largest(hit, gw, gh);
  if (!area || area.cells < 12) return { skipped: false, areas: [] };
  const a = { x: area.x * G, y: area.y * G, w: area.w * G + G, h: area.h * G + G };
  return { skipped: false, areas: [a, { ...a, x: a.x + dx, y: a.y + dy }] };
}

function largest(hit, w, h) {
  let best = null;
  const seen = new Uint8Array(hit.length);
  for (let s = 0; s < hit.length; s++) {
    if (!hit[s] || seen[s]) continue;
    const stack = [s];
    seen[s] = 1;
    let cells = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p / w) | 0;
      cells++;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (a < 0 || b < 0 || a >= w || b >= h) continue;
        const q = b * w + a;
        if (hit[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
      }
    }
    if (!best || cells > best.cells) best = { cells, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  return best;
}
