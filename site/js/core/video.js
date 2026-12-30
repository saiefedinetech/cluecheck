// ClueCheck by Saiefedine Nefzi. MIT licence.
// Video container checks (MP4, MOV, WebM). Reads only the index of the file, so large videos stay fast.
import { latin1, utf8, aiName, provenance, provenanceClues, dateClues } from './util.js';

const EDITORS = /capcut|premiere|final cut|davinci|resolve|imovie|filmora|kinemaster|inshot|after effects|vegas|camtasia|vn video|viva ?video|shotcut|openshot|kdenlive|clipchamp|canva|tiktok/i;
const ENCODERS = /lavf[\d.]*|handbrake[ \d.]*|ffmpeg|x264|mencoder|gpac/i;
const EPOCH = Date.UTC(1904, 0, 1);
const LIMIT = 48e6;

const slice = async (file, a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());

export async function readContainer(file) {
  const head = await slice(file, 0, 64);
  if (head[0] === 0x1a) return readWebm(await slice(file, 0, Math.min(file.size, 262144)));
  const out = { tracks: [], tags: {}, extra: '' };
  for (let at = 0, guard = 0; at + 8 <= file.size && guard < 4000; guard++) {
    const h = await slice(file, at, at + 16);
    const v = new DataView(h.buffer);
    let size = v.getUint32(0);
    const type = latin1(h.subarray(4, 8));
    if (size === 1 && h.length === 16) size = Number(v.getBigUint64(8));
    if (size === 0) size = file.size - at;
    if (size < 8) break;
    if (type === 'moov' && size < LIMIT) walk(await slice(file, at, at + size), 8, size, out, null);
    else if ((type === 'uuid' || type === 'meta' || type === 'udta') && size < LIMIT) out.extra += latin1(await slice(file, at, at + size));
    at += size;
  }
  return out;
}

const PARENTS = new Set(['trak', 'mdia', 'minf', 'stbl', 'udta', 'ilst', 'edts']);

function walk(b, at, end, out, track) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  while (at + 8 <= end) {
    const size = v.getUint32(at);
    const type = latin1(b.subarray(at + 4, at + 8));
    if (size < 8 || at + size > end) break;
    const p = at + 8, stop = at + size;
    if (type === 'mvhd' || type === 'mdhd') {
      const long = b[p] === 1;
      const n = (o) => (long ? Number(v.getBigUint64(o)) : v.getUint32(o));
      const w = long ? 8 : 4;
      const made = n(p + 4), changed = n(p + 4 + w), scale = v.getUint32(p + 4 + 2 * w), length = n(p + 8 + 2 * w);
      if (type === 'mvhd') {
        if (made > 2e9) out.created = new Date(EPOCH + made * 1000);
        if (changed > 2e9) out.modified = new Date(EPOCH + changed * 1000);
        out.seconds = scale ? length / scale : 0;
      } else if (track) track.seconds = scale ? length / scale : 0;
    } else if (type === 'hdlr' && track && !track.kind) track.kind = latin1(b.subarray(p + 8, p + 12));
    else if (type === 'stsd' && track) {
      track.codec = latin1(b.subarray(p + 12, p + 16));
      if (track.kind === 'vide' && stop - p > 42) { track.w = v.getUint16(p + 40); track.h = v.getUint16(p + 42); }
    } else if (type === 'trak') { const t = {}; out.tracks.push(t); walk(b, p, stop, out, t); }
    else if (type === 'meta') {
      out.extra += latin1(b.subarray(p, Math.min(stop, p + 400000)));
      const full = latin1(b.subarray(p + 4, p + 8)) !== 'hdlr';
      readMeta(b, v, full ? p + 4 : p, stop, out);
    } else if (/^\xa9/.test(type) && track === null) out.tags[type.slice(1)] = utf8(b.subarray(p + 4, stop)).replace(/\0/g, '').trim();
    else if (PARENTS.has(type)) walk(b, p, stop, out, track);
    at = stop;
  }
}

function readMeta(b, v, at, end, out) {
  const keys = [];
  while (at + 8 <= end) {
    const size = v.getUint32(at), type = latin1(b.subarray(at + 4, at + 8)), stop = at + size;
    if (size < 8 || stop > end) break;
    if (type === 'keys') for (let k = at + 16; k + 8 <= stop;) { const n = v.getUint32(k); if (n < 8) break; keys.push(utf8(b.subarray(k + 8, k + n))); k += n; }
    if (type === 'ilst') for (let k = at + 8; k + 8 <= stop;) {
      const n = v.getUint32(k);
      if (n < 8) break;
      const name = latin1(b.subarray(k + 4, k + 8));
      const key = name.startsWith('\xa9') ? name.slice(1) : keys[v.getUint32(k + 4) - 1] || name;
      if (n > 24 && v.getUint32(k + 16) === 1) out.tags[key.split('.').pop()] = utf8(b.subarray(k + 24, k + n)).trim();
      k += n;
    }
    at = stop;
  }
}

function readWebm(b) {
  const out = { tracks: [], tags: {}, extra: latin1(b) };
  const grab = (a, c) => {
    for (let i = 0; i < b.length - 4; i++) {
      if (b[i] === a && b[i + 1] === c && b[i + 2] > 0x80) {
        const s = utf8(b.subarray(i + 3, i + 3 + (b[i + 2] & 0x7f)));
        if (/^[\x20-\x7e]{3,}$/.test(s)) return s;
      }
    }
    return '';
  };
  out.tags.too = [grab(0x57, 0x41), grab(0x4d, 0x80)].filter(Boolean).join(' | ');
  return out;
}

export function analyseVideo(box) {
  const t = box.tags;
  const found = provenance(box.extra);
  const clues = provenanceClues(found);
  const device = [t.make || t.mak, t.model || t.mod].filter(Boolean).join(' ');
  const software = [t.software || t.swr, t.too, t.encoder].filter(Boolean).join(' | ');
  const words = [software, t.cmt, t.comment, t.des, t.description, t.nam, t.title, t.artist, t.ART].filter(Boolean).join(' | ');
  if (!found.ai && aiName(words)) clues.push({ id: 'ai_name', level: 'strong', p: { name: aiName(words) } });
  const editor = EDITORS.exec(words);
  const encoder = ENCODERS.exec(software);
  if (editor) clues.push({ id: 'vid_editor', level: 'medium', p: { name: editor[0] } });
  else if (encoder) clues.push({ id: 'vid_encoder', level: 'info', p: { name: encoder[0].trim() } });
  clues.push(...dateClues(box.created, box.modified));
  const video = box.tracks.find((x) => x.kind === 'vide');
  const audio = box.tracks.find((x) => x.kind === 'soun');
  if (video && !audio) clues.push({ id: 'vid_silent', level: 'info' });
  if (video?.seconds && audio?.seconds) {
    const gap = Math.abs(video.seconds - audio.seconds);
    if (gap > Math.max(0.5, video.seconds * 0.02)) clues.push({ id: 'vid_length', level: 'weak', p: { s: gap.toFixed(1) } });
  }
  if (device) clues.push({ id: 'vid_device', level: 'info', p: { name: device } });
  if (!device && !software && !box.created) clues.push({ id: 'vid_stripped', level: 'info' });
  return {
    clues,
    facts: { created: box.created, modified: box.modified, device, creator: software, codec: box.tracks.map((x) => x.codec).filter(Boolean).join(', '), gps: t.ISO6709 || t.xyz || '' },
  };
}

/** What a person can see and hear that a file check cannot. */
export const QUESTIONS = ['lips', 'edges', 'light', 'blink', 'teeth', 'voice', 'urgent'];
export const answerClues = (picked) => QUESTIONS.filter((q) => picked.includes(q)).map((q) => ({ id: `see_${q}`, level: q === 'urgent' ? 'medium' : q === 'light' || q === 'blink' ? 'weak' : 'medium' }));
