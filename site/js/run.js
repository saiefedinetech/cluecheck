// ClueCheck by Saiefedine Nefzi. MIT licence.
// Runs one check: reads the input, calls the right analysis and returns a result with its previews.
import { verdict, sha256, sniff, typeClue, extOf, latin1 } from './core/util.js';
import { analysePdf, findXmp, parseXmp, mixedFonts, pictures } from './core/pdf.js';
import { analyseOffice } from './core/office.js';
import { analyseImage, insideClues, correlation } from './core/image.js';
import { analyseContent } from './core/content.js';
import { readContainer, analyseVideo } from './core/video.js';
import { analyseText } from './core/text.js';
import { analyseIdentity } from './core/identity.js';
import exifr from '../vendor/exifr.mjs';

export const ACCEPT = {
  doc: { list: 'PDF, DOCX, XLSX, PPTX', ext: '.pdf,.docx,.xlsx,.pptx,.docm,.xlsm,.pptm', mb: 60, types: ['pdf', 'zip'] },
  img: { list: 'JPG, PNG, WebP, HEIC, AVIF, TIFF', ext: 'image/*,.heic,.heif,.avif,.tif,.tiff', mb: 40, types: ['jpg', 'png', 'webp', 'heic', 'avif', 'tif'] },
  vid: { list: 'MP4, MOV, WebM, MKV', ext: 'video/*,.mkv', mb: 2000, types: ['mp4', 'webm'] },
};

export class Problem extends Error { constructor(code, params) { super(code); this.code = code; this.params = params; } }

const finish = (tool, name, started, clues, facts, extra = {}) => ({
  id: crypto.randomUUID(), tool, name, when: Date.now(), ms: Math.max(1, Math.round(performance.now() - started)),
  level: verdict(clues), clues, facts, ...extra,
});

export async function runFile(tool, file) {
  const started = performance.now();
  const rule = ACCEPT[tool];
  if (file.size > rule.mb * 1048576) throw new Problem('size', { n: rule.mb });
  const head = new Uint8Array(await file.slice(0, 2048).arrayBuffer());
  const type = sniff(head);
  if (!rule.types.includes(type)) throw new Problem('type', { list: rule.list });
  // Very large videos are not loaded whole, so their fingerprint is left out.
  const bytes = tool === 'vid' && file.size > 300e6 ? null : new Uint8Array(await file.arrayBuffer());
  const common = { type: type === 'zip' ? extOf(file.name).toUpperCase() : type.toUpperCase(), size: file.size };
  let r;
  try {
    if (type === 'pdf') r = await pdf(bytes);
    else if (type === 'zip') r = await analyseOffice(bytes);
    else if (tool === 'img') r = await image(file, bytes, type);
    else r = await video(file, type);
  } catch (e) {
    if (e instanceof Problem) throw e;
    if (e?.message === 'unsupported') throw new Problem('type', { list: rule.list });
    console.error(e);
    throw new Problem('read');
  }
  const clues = [...typeClue(file.name, type), ...r.clues];
  return finish(tool, file.name, started, clues, { ...common, ...r.facts, hash: bytes ? await sha256(bytes) : '' }, { view: r.view });
}

let pdfjs;
async function pdf(bytes) {
  pdfjs ||= await import('../vendor/pdfjs/pdf.min.mjs');
  const at = (p) => new URL(`../vendor/pdfjs/${p}`, import.meta.url).href;
  pdfjs.GlobalWorkerOptions.workerSrc = at('pdf.worker.min.mjs');
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, cMapUrl: at('cmaps/'), cMapPacked: true, standardFontDataUrl: at('standard_fonts/'), wasmUrl: at('wasm/') }).promise;
  } catch (e) {
    throw new Problem(e?.name === 'PasswordException' ? 'password' : 'read');
  }
  const info = (await doc.getMetadata().catch(() => ({}))).info || {};
  const annotations = [], fontMix = [];
  let textPages = 0, words = '';
  const last = Math.min(doc.numPages, 100);
  for (let n = 1; n <= last; n++) {
    const page = await doc.getPage(n);
    for (const a of await page.getAnnotations()) annotations.push(a.subtype);
    const { items } = await page.getTextContent();
    if (items.some((i) => i.str?.trim())) textPages++;
    if (n <= 20) words += linesOf(items) + '\n';
    await page.getOperatorList(); // loads the fonts, so their real names are known
    const name = (id) => { try { const f = page.commonObjs.get(id); return f?.name || f?.loadedName || id; } catch { return id; } };
    const cells = items.filter((i) => i.str?.trim()).map((i) => ({ str: i.str, font: name(i.fontName), x: i.transform[4], y: i.transform[5], w: i.width, h: i.height || 12 }));
    fontMix.push(...mixedFonts(cells).map((c) => ({ ...c, text: c.str.trim(), page: n })));
  }
  const scripts = await doc.getJSActions().catch(() => null);
  const files = await doc.getAttachments().catch(() => null);
  const r = analysePdf(bytes, {
    info, xmp: parseXmp(findXmp(bytes)), annotations, textPages, pages: doc.numPages, fontMix,
    hasScript: !!scripts || /\/S\s*\/(JavaScript|Launch)\b/.test(latin1(bytes)),
    attachments: files ? (files.size ?? Object.keys(files).length) : 0,
  });
  const seen = new Set(r.clues.map((c) => c.id));
  for (const jpg of pictures(bytes)) {
    const copy = jpg.slice();
    for (const c of insideClues(copy, (await exifr.parse(copy.buffer, META).catch(() => null)) || {})) if (!seen.has(c.id)) { seen.add(c.id); r.clues.push(c); }
  }
  if (doc.numPages > last) r.clues.push({ id: 'pdf_part', level: 'info', p: { n: last } });
  const page = await doc.getPage(fontMix[0]?.page || 1);
  const size = page.getViewport({ scale: 1 });
  const view = page.getViewport({ scale: Math.min(1100 / size.width, 3000 / size.height) });
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(view.width)), height: Math.max(1, Math.round(view.height)) });
  await page.render({ canvas, viewport: view }).promise;
  const marks = fontMix.filter((f) => f.page === page.pageNumber).map((f) => {
    const [x1, y1] = view.convertToViewportPoint(f.x, f.y - f.h * 0.25);
    const [x2, y2] = view.convertToViewportPoint(f.x + f.w, f.y + f.h * 0.95);
    return { x: Math.min(x1, x2) / view.width, y: Math.min(y1, y2) / view.height, w: Math.abs(x2 - x1) / view.width, h: Math.abs(y2 - y1) / view.height };
  });
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/webp', 0.9));
  let extra = {};
  if (textPages) r.clues.push(...analyseContent(words));
  else {
    // A page that is only a picture: read it, then look at it the way a photo is looked at.
    const big = Object.assign(document.createElement('canvas'), { width: Math.round(view.width * 2), height: Math.round(view.height * 2) });
    await page.render({ canvas: big, viewport: page.getViewport({ scale: view.scale * 2 }) }).promise;
    const text = await readText(big);
    r.clues.push(...analyseContent(text, { read: true }));
    const found = await copiesIn(canvas, canvas.width, canvas.height);
    if (found.areas.length) r.clues.push({ id: 'img_copy', level: 'medium' });
    extra = { text, ela: await compressionMap(big, canvas.width, canvas.height), copies: found };
  }
  doc.loadingTask?.destroy?.();
  return { ...r, view: { kind: 'pdf', ...extra, page: URL.createObjectURL(blob), marks, versions: r.versions.slice(0, -1).map((end) => URL.createObjectURL(new Blob([bytes.subarray(0, end)], { type: 'application/pdf' }))) } };
}

/** Put the pieces of a page back into lines, from top to bottom. */
function linesOf(items) {
  const rows = [];
  for (const i of items) {
    if (!i.str?.trim()) continue;
    const y = i.transform[5], x = i.transform[4];
    const row = rows.find((r) => Math.abs(r.y - y) < 3);
    if (row) row.cells.push([x, i.str]); else rows.push({ y, cells: [[x, i.str]] });
  }
  return rows.sort((a, b) => b.y - a.y).map((r) => r.cells.sort((a, b) => a[0] - b[0]).map((c) => c[1]).join(' ')).join('\n');
}

let reader;
/** Text recognition for Latin letters. The engine and its data come from this site, and the picture stays here. */
export async function readText(canvas) {
  const at = (p) => new URL(`../vendor/tesseract/${p}`, import.meta.url).href;
  try {
    reader ||= import('../vendor/tesseract/tesseract.esm.min.js').then((m) => (m.createWorker || m.default.createWorker)('eng', 1, { workerPath: at('worker.min.js'), corePath: at('tesseract-core-simd-lstm.wasm.js'), langPath: at('').replace(/\/$/, ''), workerBlobURL: false, cacheMethod: 'none' }));
    const { data } = await (await reader).recognize(canvas);
    return data.confidence >= 45 ? data.text : '';
  } catch (e) { console.warn('Text recognition is not available', e); reader = null; return ''; }
}

export async function readPhoto(src) {
  const picture = await createImageBitmap(await (await fetch(src)).blob());
  const scale = Math.min(3, 2200 / Math.max(picture.width, picture.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
  c.getContext('2d').drawImage(picture, 0, 0, c.width, c.height);
  const text = await readText(c);
  return { text, clues: analyseContent(text, { read: true }) };
}

const META = { tiff: true, exif: true, gps: true, xmp: true, iptc: true, jfif: false, icc: false, userComment: true, mergeOutput: true };

const greyOf = (source, w, h) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
  return out;
};

async function image(file, bytes, type) {
  const meta = (await exifr.parse(bytes.buffer, META).catch(() => null)) || {};
  const r = analyseImage(bytes, meta, { type });
  let picture = null;
  try { picture = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* the browser cannot show this format */ }
  if (!picture) r.clues.push({ id: 'img_hidden', level: 'info' });
  if (!picture) return { ...r, view: { kind: 'img', photo: '' } };
  r.facts.dimensions = `${picture.width} × ${picture.height}`;

  // A preview stored by the camera should show the same scene as the photo itself.
  const small = await exifr.thumbnail(bytes.buffer).catch(() => null);
  if (small) {
    const a = await createImageBitmap(new Blob([small], { type: 'image/jpeg' })).catch(() => null);
    const b = await createImageBitmap(file, { imageOrientation: 'none' }).catch(() => null);
    if (a && b && Math.abs(a.width / a.height - b.width / b.height) < 0.03 && correlation(greyOf(a, 32, 32), greyOf(b, 32, 32)) < 0.8) r.clues.push({ id: 'img_thumb', level: 'medium' });
  }

  const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
  const w = Math.round(picture.width * scale), h = Math.round(picture.height * scale);
  const copies = await copiesIn(picture, w, h);
  if (copies.areas.length) r.clues.push({ id: 'img_copy', level: 'medium' });
  return { ...r, view: { kind: 'img', photo: URL.createObjectURL(new Blob([bytes], { type: `image/${type === 'jpg' ? 'jpeg' : type === 'tif' ? 'tiff' : type}` })), ela: await compressionMap(picture, w, h), copies } };
}

/** Copied areas, with their position as a share of the picture. */
async function copiesIn(picture, w, h) {
  const found = await new Promise((ok) => {
    const worker = new Worker(new URL('./core/copies.worker.js', import.meta.url), { type: 'module' });
    const end = (v) => { worker.terminate(); ok(v); };
    worker.onmessage = (e) => end(e.data);
    worker.onerror = () => end({ skipped: true, areas: [] });
    const grey = greyOf(picture, w, h);
    worker.postMessage({ grey, w, h }, [grey.buffer]);
  });
  return { skipped: found.skipped, areas: found.areas.map((a) => ({ x: a.x / w, y: a.y / h, w: a.w / w, h: a.h / h })) };
}

/** Save the picture once more as JPEG and show how much each area changes. */
async function compressionMap(picture, w, h) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.drawImage(picture, 0, 0, w, h);
  const first = g.getImageData(0, 0, w, h);
  const again = await createImageBitmap(await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9)));
  g.drawImage(again, 0, 0);
  const second = g.getImageData(0, 0, w, h);
  const diff = new Uint8ClampedArray(w * h * 3);
  const bins = new Uint32Array(256);
  for (let i = 0, k = 0; i < first.data.length; i += 4) for (let j = 0; j < 3; j++) { const v = Math.abs(first.data[i + j] - second.data[i + j]); diff[k++] = v; bins[v]++; }
  let top = 255, seen = 0;
  while (top > 4 && (seen += bins[top]) < diff.length * 0.002) top--;
  for (let i = 0, k = 0; i < second.data.length; i += 4) { for (let j = 0; j < 3; j++) second.data[i + j] = Math.min(255, (diff[k++] * 255) / top); second.data[i + 3] = 255; }
  g.putImageData(second, 0, 0);
  return URL.createObjectURL(await new Promise((ok) => c.toBlob(ok, 'image/webp', 0.85)));
}

async function video(file, kind) {
  const box = await readContainer(file);
  const r = analyseVideo(box);
  // The type is set here, because a file can claim to be a web page.
  const src = URL.createObjectURL(file.slice(0, file.size, kind === 'webm' ? 'video/webm' : 'video/mp4'));
  const shot = await frames(src).catch(() => null);
  if (shot) { r.facts.dimensions = `${shot.w} × ${shot.h}`; r.facts.seconds = shot.seconds; } else if (box.seconds) r.facts.seconds = box.seconds;
  return { ...r, view: { kind: 'vid', src: shot ? src : '', frames: shot?.list || [] } };
}

function frames(src) {
  return new Promise((ok, fail) => {
    const v = Object.assign(document.createElement('video'), { muted: true, preload: 'auto', playsInline: true, src });
    const stop = setTimeout(() => fail(new Error('slow')), 15000);
    v.onerror = () => { clearTimeout(stop); fail(new Error('format')); };
    v.onloadeddata = async () => {
      const seconds = Number.isFinite(v.duration) ? v.duration : 0;
      const w = 240, h = Math.round((240 * v.videoHeight) / v.videoWidth) || 135;
      const list = [];
      const n = seconds ? 8 : 1;
      for (let i = 0; i < n; i++) {
        const at = seconds * ((i + 0.5) / n);
        if (seconds) { v.currentTime = at; await new Promise((r) => { v.onseeked = r; }); }
        const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
        c.getContext('2d').drawImage(v, 0, 0, w, h);
        list.push({ at, src: c.toDataURL('image/jpeg', 0.8) });
      }
      clearTimeout(stop);
      ok({ w: v.videoWidth, h: v.videoHeight, seconds, list });
    };
  });
}

let sets;
export async function runText(text) {
  if (!text.trim()) throw new Problem('text');
  const started = performance.now();
  if (!sets) {
    const [phrases, brands] = await Promise.all(['phrases', 'brands'].map(async (n) => (await fetch(`data/${n}.json`)).json()));
    sets = { phrases, brands };
  }
  const input = text.slice(0, 20000);
  const r = analyseText(input, sets);
  const label = input.replace(/\s+/g, ' ').trim();
  return finish('txt', label.length > 48 ? label.slice(0, 47) + '…' : label, started, r.clues, r.facts, { view: { kind: 'txt', text: input } });
}

export function runIdentity(form) {
  const started = performance.now();
  try {
    const r = analyseIdentity(form);
    return finish('id', r.facts.holder || 'IBAN', started, r.clues, r.facts);
  } catch (e) { throw new Problem(e.message === 'mrz' ? 'mrz' : 'empty'); }
}
