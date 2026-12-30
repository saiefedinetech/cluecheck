// ClueCheck by Saiefedine Nefzi. MIT licence.
// Word, Excel and PowerPoint files are ZIP archives of XML. This reads the few parts that record editing history.
import { utf8, dateClues, aiName, xmlText } from './util.js';

export async function unzip(bytes, want) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  const stop = Math.max(0, end - 65536);
  while (end >= stop && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < stop || end < 0) throw new Error('unreadable');
  const total = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const names = [];
  const files = {};
  for (let i = 0; i < total && at + 46 <= bytes.length; i++) {
    if (view.getUint32(at, true) !== 0x02014b50) break;
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const full = view.getUint32(at + 24, true);
    const nameLen = view.getUint16(at + 28, true);
    const skip = view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = utf8(bytes.subarray(at + 46, at + 46 + nameLen));
    names.push(name);
    if (want.test(name)) {
      // A part that is too big is refused. Skipping it would look like a clean result.
      if (full > 60e6) throw new Error('unreadable');
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.subarray(start, start + size);
      files[name] = method === 0 ? utf8(data) : await inflate(data);
    }
    at += 46 + nameLen + skip;
  }
  return { names, files };
}

async function inflate(data) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 60e6) { await reader.cancel(); throw new Error('unreadable'); } // stop zip bombs
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return utf8(all);
}

const unescape = (s) => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e]);
const tag = (xml, name) => unescape(xmlText(xml || '', name)).trim();

export async function analyseOffice(bytes) {
  const { names, files } = await unzip(bytes, /^(docProps\/(core|app)\.xml|word\/(document|settings)\.xml|xl\/workbook\.xml|\[Content_Types\]\.xml)$/);
  if (!names.includes('[Content_Types].xml')) throw new Error('unsupported');
  const core = files['docProps/core.xml'];
  const app = files['docProps/app.xml'];
  const doc = files['word/document.xml'] || '';
  const author = tag(core, 'dc:creator');
  const editor = tag(core, 'cp:lastModifiedBy');
  const date = (n) => { const d = new Date(tag(core, n)); return isNaN(d) ? null : d; };
  const created = date('dcterms:created');
  const modified = date('dcterms:modified');
  const clues = [];
  const changes = (doc.match(/<w:(ins|del|moveFrom|moveTo) /g) || []).length;
  if (changes) clues.push({ id: 'off_tracked', level: 'medium', p: { n: changes } });
  if (/<w:vanish\s*\/>|<w:vanish w:val="(1|true)"/.test(doc) || /state="(hidden|veryHidden)"/.test(files['xl/workbook.xml'] || '')) clues.push({ id: 'off_hidden', level: 'medium' });
  if (names.some((n) => /vbaProject\.bin$/.test(n))) clues.push({ id: 'off_macro', level: 'medium' });
  if (author && editor && author !== editor) clues.push({ id: 'off_author', level: 'weak', p: { a: author, b: editor } });
  clues.push(...dateClues(created, modified));
  const comments = names.some((n) => /comments\d*\.xml$/.test(n));
  if (comments) clues.push({ id: 'off_comments', level: 'info' });
  const ai = aiName(`${author} ${editor} ${tag(app, 'Application')}`);
  if (ai) clues.push({ id: 'ai_name', level: 'medium', p: { name: ai } });
  if (!core || (!author && !editor && !created)) clues.push({ id: 'no_meta', level: 'info' });
  return { clues, facts: { created, modified, author, editor, creator: tag(app, 'Application'), company: tag(app, 'Company'), revision: tag(core, 'cp:revision') } };
}
