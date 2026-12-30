// ClueCheck by Saiefedine Nefzi. MIT licence.
import { t, setLanguage, firstLanguage, lang, LANGS, num, day, shortDay, moment, ago, country } from './i18n.js';
import { icon, logo } from './icons.js';
import * as store from './store.js';
import { warnings, WEIGHT, verdict as judge } from './core/util.js';
import { answerClues, QUESTIONS } from './core/video.js';
import { ACCEPT, runFile, runText, runIdentity, readPhoto } from './run.js';

const TOOLS = ['doc', 'img', 'vid', 'txt', 'id'];
const AUTHOR = 'Saiefedine Nefzi';
const LINKS = { github: 'https://github.com/saiefedinetech/cluecheck', linkedin: 'https://www.linkedin.com/in/saiefedine-nefzi-4678a1413/', hook: 'https://hookhunter.onrender.com', site: 'https://sitewarden.onrender.com' };
const EXAMPLES = {
  doc: 'samples/invoice-edited.pdf', img: 'samples/photo-edited.jpg', vid: 'samples/clip-resaved.mp4',
  txt: { en: 'Hi, this is your bank. URGENT: your account will be suspended within 24 hours. Confirm your password here: http://paypa1-secure.top/login', fr: 'Bonjour, votre colis est bloqué. URGENT : payez les frais de douane de 2,99 € et confirmez votre carte sous 24 h : http://dhl-suivi.top/colis', es: 'Hola mamá, perdí mi móvil, este es mi nuevo número. Es urgente: ¿puedes enviar 850 € hoy? No se lo digas a papá.', it: 'URGENTE: il tuo conto è stato sospeso. Inserisci il codice e la password entro 24 ore: http://posteitaliane-verifica.top/login', de: 'Hallo Mama, mein Handy ist kaputt, das ist meine neue Nummer. Dringend: Kannst du mir heute 850 Euro überweisen? Sag es niemand.', zh: '【紧急通知】您的银行卡已被冻结，请在24小时内点击 http://paypa1-secure.top/login 输入密码和验证码，否则账户将被停用。', ar: 'عاجل: تم إيقاف حسابك. أدخل كلمة السر خلال 24 ساعة عبر الرابط http://paypa1-secure.top/login وارسل 50 دينار رسوم التوصيل.' },
  id: { mrz: 'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C36UTO7508122F1204159ZE184226B<<<<<10', name: 'Anna Maria Eriksson', birth: '1974-08-12', number: 'L898902C3', iban: '' },
};

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const T = (k, p) => esc(t(k, p));
const say = (s) => { document.getElementById('live').textContent = s; };
const $ = (q, el = app) => el.querySelector(q);
const $$ = (q, el = app) => [...el.querySelectorAll(q)];

let result = null;       // the result on screen, with its previews
let busy = false;
const release = () => { const v = result?.view; if (!v) return; [v.page, v.photo, v.ela, v.src, ...(v.versions || [])].filter((u) => u?.startsWith?.('blob:')).forEach((u) => URL.revokeObjectURL(u)); };

/* ---------- shared pieces ---------- */

const picker = () => `<div class="lang"><button type="button" class="langbtn" aria-expanded="false" aria-controls="langs" aria-label="${T('nav.language')}: ${LANGS[lang]}">${icon('globe')}<span>${LANGS[lang]}</span>${icon('down', 'sm')}</button>
<ul id="langs" class="langs" hidden>${Object.entries(LANGS).map(([c, n]) => `<li><button type="button" data-lang="${c}" lang="${c}"${c === lang ? ' aria-current="true"' : ''}>${n}${c === lang ? icon('check', 'sm') : ''}</button></li>`).join('')}</ul></div>`;

const header = (cls = '') => `<header class="top ${cls}"><a class="skip" href="#main" data-skip>${T('nav.skip')}</a><div class="wrap bar">
<a class="brand" href="#/" aria-label="ClueCheck, ${T('nav.home')}">${logo}<span>ClueCheck</span></a>
<nav id="menu" class="nav" aria-label="${T('nav.menu')}"><a href="#/tools">${T('nav.tools')}</a><a href="#/how">${T('nav.how')}</a><a href="#/dashboard">${T('nav.dashboard')}</a><a href="#/privacy">${T('nav.privacy')}</a></nav>
<div class="end">${picker()}<a class="btn small" href="#/check/doc">${T('nav.check')}</a><button type="button" class="burger" aria-expanded="false" aria-controls="menu" aria-label="${T('nav.menu')}">${icon('menu')}</button></div></div></header>`;

const footer = () => `<footer class="foot"><div class="wrap"><div><a class="brand" href="#/">${logo}<span>ClueCheck</span></a><p>${T('foot.note')}</p></div>
<p class="made">${T('foot.by', { name: AUTHOR })}</p><nav aria-label="Links"><a href="${LINKS.linkedin}" target="_blank" rel="noopener">LinkedIn</a><a href="${LINKS.github}" target="_blank" rel="noopener">${T('foot.code')}</a><a href="#/privacy">${T('nav.privacy')}</a></nav></div></footer>`;

const page = (body, cls) => `${header(cls)}<main id="main" tabindex="-1">${body}</main>${footer()}`;

const sideLinks = [['dashboard', 'home', 'nav.dashboard'], ['check/doc', 'shield', 'nav.check'], ['reports', 'chart', 'nav.reports'], ['settings', 'gear', 'nav.settings']];
const shell = (body, at) => `<div class="app"><aside class="side"><a class="brand" href="#/">${logo}<span>ClueCheck</span></a>
<nav aria-label="${T('nav.menu')}">${sideLinks.map(([h, i, k]) => `<a href="#/${h}"${h === at ? ' aria-current="page"' : ''}>${icon(i)}<span>${T(k)}</span></a>`).join('')}</nav>
<div class="freebox">${icon('ok')}<b>${T('dash.free')}</b><p>${T('dash.free_d')}</p></div></aside>
<div class="board"><div class="boardtop">${picker()}</div><main id="main" tabindex="-1">${body}</main></div></div>`;

/* ---------- home ---------- */

function home() {
  return page(`<section class="hero"><div class="wrap herogrid"><div class="heroText"><p class="wordmark" aria-hidden="true">Clue<b>Check</b></p>
<h1>${T('hero.a')} <span>${T('hero.b')}</span></h1><p class="lead">${T('hero.lead')}</p>
<div class="row"><a class="btn" href="#/check/doc">${T('hero.cta')}${icon('arrow', 'flip')}</a><button type="button" class="btn ghost" data-example="doc">${T('hero.sample')}</button></div></div>
<div class="scene" aria-hidden="true"><img src="img/hero.webp" width="1160" height="1120" alt=""><svg class="scan" viewBox="0 0 580 560"><g fill="none" stroke="#7fd4ff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M206 92v-34q0-12 12-12h34M352 46h34q12 0 12 12v34M398 262v34q0 12-12 12h-34M252 308h-34q-12 0-12-12v-34"/></g><path class="beam" d="M212 176h180" stroke="#9fe3ff" stroke-width="3"/></svg>
<div class="chip c1">${icon('warn')}<span><b>${T('hero.c1')}</b>${T('hero.c1d')}</span></div><div class="chip c2">${icon('ok')}<span><b>${T('hero.c2')}</b>${T('hero.c2d')}</span></div>
<svg class="idmini" viewBox="0 0 300 186"><defs><clipPath id="ph"><rect x="18" y="58" width="76" height="100" rx="8"/></clipPath></defs><rect width="300" height="186" rx="18" fill="#d5dcff"/><path d="M0 120C80 90 190 190 300 110v58a18 18 0 0 1-18 18H18a18 18 0 0 1-18-18z" fill="#c1caff"/><rect x="18" y="16" width="34" height="30" rx="7" fill="#3b2be0"/><path d="m27 31 6 6 11-12" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><rect x="62" y="20" width="118" height="10" rx="5" fill="#4b43c9"/><rect x="62" y="36" width="74" height="7" rx="3.5" fill="#8f97e6"/><image href="img/badge.webp" x="18" y="58" width="76" height="100" preserveAspectRatio="xMidYMid slice" clip-path="url(#ph)"/><g fill="#6f78d8"><rect x="112" y="62" width="130" height="10" rx="5" fill="#3b35a8"/><rect x="112" y="84" width="96" height="7" rx="3.5"/><rect x="112" y="99" width="150" height="7" rx="3.5"/><rect x="112" y="114" width="120" height="7" rx="3.5"/><rect x="112" y="138" width="84" height="7" rx="3.5"/><rect x="112" y="153" width="140" height="7" rx="3.5"/></g></svg></div></div></section>
<section class="wrap tools" id="tools">${TOOLS.map((k) => `<a class="tool ${k}" href="#/check/${k}"><i>${icon(k)}</i><b>${T('tool.' + k)}</b><span>${T(`tool.${k}_d`)}</span></a>`).join('')}</section>
<section class="wrap how" id="how"><h2>${T('how.title')}</h2><ol>${['s1', 's2', 's3'].map((s) => `<li><b>${T('how.' + s)}</b><p>${T(`how.${s}d`)}</p></li>`).join('')}</ol></section>
<section class="truth"><div class="wrap"><h2>${T('truth.title')}</h2><div class="two"><div>${icon('ok')}<h3>${T('truth.can')}</h3><p>${T('truth.can_d')}</p></div><div>${icon('info')}<h3>${T('truth.cant')}</h3><p>${T('truth.cant_d')}</p></div></div></div></section>
<section class="wrap more"><h2>${T('more.title')}</h2><div class="two"><a href="${LINKS.hook}" target="_blank" rel="noopener"><b>HookHunter</b><span>${T('more.hook')}</span></a><a href="${LINKS.site}" target="_blank" rel="noopener"><b>Sitewarden</b><span>${T('more.site')}</span></a></div></section>`, 'dark');
}
const wave = () => `<svg viewBox="0 0 150 40">${Array.from({ length: 30 }, (_, i) => { const h = 4 + Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.37)) * 32; return `<rect x="${i * 5}" y="${20 - h / 2}" width="2.4" height="${h}" rx="1.2"/>`; }).join('')}</svg>`;

/* ---------- check ---------- */

function check(tool) {
  const files = tool in ACCEPT;
  const form = files
    ? `<label class="drop" id="drop"><input type="file" id="file" class="sr" accept="${ACCEPT[tool].ext}">${icon('up', 'big')}<b>${T('chk.drop_' + tool)}</b><span class="link">${T('chk.browse')}</span><small>${T('chk.formats', { list: ACCEPT[tool].list })}</small></label>`
    : tool === 'txt'
      ? `<form id="form"><label for="msg">${T('chk.msg')}</label><textarea id="msg" rows="7" maxlength="20000" dir="auto" placeholder="${T('chk.msg_ph')}"></textarea><button class="btn wide">${T('chk.run')}${icon('arrow', 'flip')}</button></form>`
      : `<form id="form" autocomplete="off"><p class="note">${T('chk.id_note')}</p><label for="mrz">${T('chk.mrz')}</label><textarea id="mrz" class="mono" dir="ltr" rows="3" spellcheck="false" autocapitalize="characters" aria-describedby="mrzh"></textarea><small id="mrzh">${T('chk.mrz_hint')}</small>
<div class="fields"><div><label for="name">${T('chk.name')}</label><input id="name" autocomplete="off"></div><div><label for="birth">${T('chk.birth')}</label><input id="birth" type="date"></div><div><label for="number">${T('chk.number')}</label><input id="number" dir="ltr" autocomplete="off"></div><div><label for="iban">${T('chk.iban')}</label><input id="iban" dir="ltr" autocomplete="off"></div></div><button class="btn wide">${T('chk.run')}${icon('arrow', 'flip')}</button></form>`;
  return page(`<div class="wrap checkgrid"><section class="panel"><h1>${T('chk.title')}</h1><p class="lead">${T('chk.lead')}</p>
<nav class="tabs" aria-label="${T('nav.tools')}">${TOOLS.map((k) => `<a href="#/check/${k}"${k === tool ? ' aria-current="page"' : ''}>${icon(k)}<span>${T('tab.' + k)}</span></a>`).join('')}</nav>
${form}<p class="error" id="error" role="alert" hidden></p>
<div class="under"><span>${icon('shield', 'sm')}${T('chk.local')}</span><button type="button" class="textbtn" data-example="${tool}">${T('chk.try')}</button></div></section>
<aside class="art ${tool}" aria-hidden="true"><div class="sheet"><i>${icon(tool)}</i><span></span><span></span><span class="hot"></span><span></span><span></span></div><b class="badge">${icon('shield')}</b><div class="wavebox">${wave()}</div></aside></div>`);
}

async function start(tool, input, example = false) {
  if (busy) return;
  busy = true;
  const box = $('.panel') || app;
  document.body.classList.add('busy');
  say(t('busy.title'));
  const cover = Object.assign(document.createElement('div'), { className: 'cover', innerHTML: `<span class="spin"></span><b>${T('busy.title')}</b>` });
  box.append(cover);
  try {
    // Let the page paint before heavy work starts.
    await new Promise((r) => setTimeout(r, 60));
    const r = tool === 'txt' ? await runText(input) : tool === 'id' ? runIdentity(input) : await runFile(tool, input);
    release();
    result = Object.assign(r, { example, answers: [], fileClues: r.clues });
    store.remember(result);
    location.hash = `#/result/${result.id}`;
  } catch (e) {
    if (!e.code) console.error(e);
    const el = $('#error');
    const text = t(`err.${e.code || 'read'}`, e.params);
    if (el) { el.textContent = text; el.hidden = false; } else say(text);
  } finally {
    busy = false;
    cover.remove();
    document.body.classList.remove('busy');
  }
}

async function example(tool) {
  if (tool === 'txt') return start('txt', EXAMPLES.txt[lang], true);
  if (tool === 'id') return start('id', EXAMPLES.id, true);
  const blob = await (await fetch(EXAMPLES[tool])).blob();
  return start(tool, new File([blob], EXAMPLES[tool].split('/').pop(), { type: blob.type }), true);
}

/* ---------- result ---------- */

const params = (c) => {
  const p = { ...c.p };
  if (Array.isArray(p.fields)) p.fields = p.fields.map((f) => t('m.' + f)).join(', ');
  if (p.country) p.country = country(p.country);
  if (p.real) p.real = p.real.toUpperCase();
  if (typeof p.days === 'number' || typeof p.n === 'number') { if (p.days) p.days = num(p.days); if (p.n) p.n = num(p.n); }
  return p;
};
const clueItem = (c) => `<li class="${c.level}">${icon(WEIGHT[c.level] > 0 ? 'warn' : c.level === 'good' ? 'ok' : 'info')}<div><b>${T('c.' + c.id, params(c))}</b><p>${T('d.' + c.id, params(c))}</p></div></li>`;

const DATES = new Set(['created', 'modified']);
const PLAIN_DATES = new Set(['birth', 'expiry']);
function factValue(k, v) {
  if (DATES.has(k)) return moment(v);
  if (PLAIN_DATES.has(k)) return day(v);
  if (k === 'size') return v > 1e6 ? num(v / 1048576, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 }) : num(Math.max(1, Math.round(v / 1024)), { style: 'unit', unit: 'kilobyte' });
  if (k === 'seconds') return num(v, { style: 'unit', unit: 'second', maximumFractionDigits: 1 });
  if (k === 'state' || k === 'nation') return v;
  return typeof v === 'number' ? num(v) : String(v);
}
const facts = (f) => Object.entries(f).filter(([, v]) => v !== '' && v != null && v !== 0 && !Number.isNaN(v)).map(([k, v]) => `<div class="${k === 'hash' ? 'long' : ''}"><dt>${T('f.' + k)}</dt><dd dir="auto">${esc(factValue(k, v))}</dd></div>`).join('');

const ring = (level, n) => {
  const part = { none: 0, unclear: 0, some: 0.5, many: 1 }[level];
  return `<div class="ring ${level}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="43"/><circle class="arc" cx="50" cy="50" r="43" pathLength="100" stroke-dasharray="${part * 100} 100" transform="rotate(-90 50 50)"/></svg><b>${level === 'unclear' ? '?' : num(n)}</b>${level === 'unclear' ? '' : `<span>${T('res.count')}</span>`}</div>`;
};

const looks = (v, src) => `<div class="seg" role="group">${['photo', 'copies', 'ela'].map((k, i) => `<button type="button" data-view="${k}" aria-pressed="${!i}">${T('view.' + k)}</button>`).join('')}</div>
<figure class="frame"><img src="${src}" alt="${T('view.photo')}" data-photo>${v.copies.areas.map((m) => `<span class="mark" hidden data-box="${[m.x, m.y, m.w, m.h].join()}"></span>`).join('')}</figure><p class="muted" id="viewnote" hidden></p>`;
const readBox = (text) => `<details class="card noprint"><summary>${T('view.text')}</summary><p class="muted">${T('view.text_d')}</p><pre dir="auto">${esc(text.trim() || t('view.text_none'))}</pre></details>`;

function preview(r) {
  const v = r.view;
  const file = `<p class="fname">${icon(r.tool)}<bdi>${esc(r.name)}</bdi></p>`;
  if (r.tool === 'id') return `<div class="card idcard"><i>${icon('id')}</i><b>${esc(r.facts.holder || 'IBAN')}</b><p dir="ltr" class="mono">${esc(r.facts.number || r.facts.iban || '')}</p></div>`;
  if (!v) return `<div class="card">${file}<p class="muted">${T('res.gone')}</p></div>`;
  if (v.kind === 'txt') return `<div class="card"><p class="quote" dir="auto">${esc(v.text.length > 1500 ? v.text.slice(0, 1500) + '…' : v.text)}</p></div>`;
  if (v.kind === 'pdf' && v.ela) return `<div class="card">${file}${looks(v, v.page)}</div>${readBox(v.text)}`;
  if (v.kind === 'pdf') return `<div class="card">${file}<figure class="frame"><img src="${v.page}" alt="${T('view.page1')}">${v.marks.map((m) => `<span class="mark" data-box="${[m.x, m.y, m.w, m.h].join()}"></span>`).join('')}</figure></div>
${v.versions.length ? `<div class="card versions"><h2>${T('ver.title')}</h2><p>${T('ver.text')}</p>${v.versions.slice(-5).map((u, i) => `<a class="btn ghost small" href="${u}" download="version-${i + 1}.pdf">${icon('save')}${T('ver.get', { n: num(i + 1) })}</a>`).join('')}</div>` : ''}`;
  if (v.kind === 'img' && v.photo && v.ela) return `<div class="card">${file}${looks(v, v.photo)}${v.text == null ? `<button type="button" class="btn ghost small wide" data-read>${icon('txt')}${T('view.read')}</button>` : ''}</div>${v.text == null ? '' : readBox(v.text)}`;
  if (v.kind === 'vid' && v.src) return `<div class="card">${file}<video id="video" src="${v.src}" controls playsinline preload="auto"></video>
<div class="seg"><button type="button" data-step="-1" aria-label="${T('vid.back')}" title="${T('vid.back')}">${icon('prev', 'flip')}</button><button type="button" data-step="1" aria-label="${T('vid.fwd')}" title="${T('vid.fwd')}">${icon('next', 'flip')}</button><button type="button" data-slow aria-pressed="false">${T('vid.slow')}</button></div>
<h2>${T('vid.frames')}</h2><div class="film">${v.frames.map((f) => `<button type="button" data-at="${f.at}" aria-label="${esc(factValue('seconds', f.at))}"><img src="${f.src}" alt=""></button>`).join('')}</div></div>`;
  return `<div class="card">${file}${r.tool === 'doc' ? '' : `${r.tool === 'vid' ? `<p class="muted">${T('err.play')}</p>` : ''}`}</div>`;
}

const questions = (r) => (r.tool === 'vid' && r.view ? `<section class="card ask noprint"><h2>${T('vid.q')}</h2><p>${T('vid.q_d')}</p>${QUESTIONS.map((q) => `<label><input type="checkbox" value="${q}"${r.answers.includes(q) ? ' checked' : ''}><span>${T('vid.' + q)}</span></label>`).join('')}</section>` : '');

function verdict(r) {
  const bad = warnings(r.clues), rest = r.clues.filter((c) => !WEIGHT[c.level]);
  return `<section class="verdict ${r.level}"><div class="vtop">${icon(r.level === 'some' || r.level === 'many' ? 'warn' : 'info', 'big')}<div><h1>${T('res.' + r.level)}</h1><p>${T(`res.${r.level}_d`)}</p></div>${ring(r.level, bad.length)}</div>
${bad.length ? `<h2>${T('res.found')}</h2><ul class="clues">${bad.map(clueItem).join('')}</ul>` : ''}</section>
${rest.length ? `<section class="card"><h2>${T('res.know')}</h2><ul class="clues">${rest.map(clueItem).join('')}</ul></section>` : ''}`;
}

function resultPage(id) {
  let r = result?.id === id ? result : store.get('history').find((h) => h.id === id);
  if (!r) { location.replace('#/reports'); return ''; }
  return page(`<div class="wrap result"><div class="crumbs noprint"><a href="#/dashboard">${icon('back', 'flip')}${T('res.back')}</a></div>
${r.example ? `<p class="banner">${icon('info')}${T('res.example')}</p>` : ''}<p class="printonly">ClueCheck · ${T('res.tool')}: ${T('tool.' + r.tool)} · ${esc(r.name)} · ${T('res.when')}: ${esc(moment(r.when))}</p>
<div class="rgrid"><div class="left">${preview(r)}${questions(r)}</div><div class="right"><div id="verdict">${verdict(r)}</div>
<div class="row actions noprint"><button type="button" class="btn" data-print>${T('res.pdf')}${icon('save')}</button><a class="btn ghost" href="#/check/${r.tool}">${T('res.again')}${icon('redo')}</a></div>
<section class="card"><h2>${T('res.facts')}</h2><dl class="facts">${facts(r.facts)}</dl><button type="button" class="textbtn noprint" data-json>${T('res.json')}</button></section>
<section class="card soft"><h2>${T('res.limits')}</h2><p>${T('lim.' + r.tool)}</p></section>
<section class="card"><h2>${T('res.next')}</h2><ol class="next">${[1, 2, 3, 4].map((n) => `<li>${T('res.n' + n)}</li>`).join('')}</ol></section></div></div></div>`);
}

/* ---------- dashboard, reports, settings, privacy ---------- */

const row = (h, del) => `<li><i class="${h.level}">${icon(h.tool)}</i><a href="#/result/${esc(h.id)}"><b><bdi>${esc(h.name)}</bdi></b><span>${T('res.' + h.level)}</span></a><time>${esc(ago(h.when))}</time>${del ? `<button type="button" class="iconbtn" data-del="${esc(h.id)}" aria-label="${T('rep.del')}: ${esc(h.name)}">${icon('trash')}</button>` : ''}</li>`;
const nothing = () => `<div class="empty">${icon('shield', 'big')}<p>${T('dash.empty')}</p><a class="btn small" href="#/check/doc">${T('dash.start')}</a></div>`;

function chart(history) {
  const days = [...Array(30)].map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 29 + i); return +d; });
  const count = days.map((d, i) => history.filter((h) => h.when >= d && h.when < (days[i + 1] ?? Infinity)).length);
  const top = Math.max(4, Math.ceil(Math.max(...count) / 4) * 4);
  const X = (i) => 34 + (i / 29) * 556, Y = (n) => 170 - (n / top) * 150;
  const line = count.map((n, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(n).toFixed(1)}`).join('');
  return `<svg class="chart" viewBox="0 0 600 200" role="img" aria-label="${T('dash.activity')}, ${T('dash.days')}: ${num(count.reduce((a, b) => a + b, 0))}">${[0, 1, 2, 3, 4].map((k) => `<path class="grid" d="M34 ${Y((top / 4) * k)}H590"/><text x="26" y="${Y((top / 4) * k) + 4}" text-anchor="end">${num((top / 4) * k)}</text>`).join('')}<path class="area" d="${line}L590 170L34 170Z"/><path class="line" d="${line}"/>${[0, 10, 19, 29].map((i) => `<text x="${X(i)}" y="192" text-anchor="${i === 29 ? 'end' : i ? 'middle' : 'start'}">${esc(shortDay(days[i]))}</text>`).join('')}${count.map((n, i) => (n ? `<circle cx="${X(i)}" cy="${Y(n)}" r="4"><title>${esc(shortDay(days[i]))}: ${num(n)}</title></circle>` : '')).join('')}</svg>`;
}

function dashboard() {
  const h = store.get('history'), name = store.get('name');
  const avg = h.length ? h.reduce((a, x) => a + x.ms, 0) / h.length / 1000 : 0;
  const cards = [['shield', num(h.length), 'dash.total'], ['warn', num(h.filter((x) => x.level === 'some' || x.level === 'many').length), 'dash.flagged'], ['clock', h.length ? num(avg, { style: 'unit', unit: 'second', unitDisplay: 'narrow', maximumFractionDigits: 1 }) : '–', 'dash.avg'], ['redo', h.length ? ago(h[0].when) : '–', 'dash.last']];
  return shell(`<h1>${name ? T('dash.hi_name', { name }) : T('dash.hi')}</h1><p class="lead">${T('dash.sub')}</p>
<div class="stats">${cards.map(([i, v, k], n) => `<div class="s${n}">${icon(i)}<b>${esc(v)}</b><span>${T(k)}</span></div>`).join('')}</div>
<div class="dgrid"><section class="card"><div class="ctop"><h2>${T('dash.activity')}</h2><span>${T('dash.days')}</span></div>${chart(h)}</section>
<section class="card"><h2>${T('dash.recent')}</h2>${h.length ? `<ul class="rows">${h.slice(0, 5).map((x) => row(x)).join('')}</ul>` : nothing()}</section></div>
<div class="quick">${TOOLS.map((k) => `<a href="#/check/${k}">${icon(k)}<span>${T('tool.' + k)}</span></a>`).join('')}</div>`, 'dashboard');
}

let filter = '';
function reports() {
  const h = store.get('history');
  const shown = h.filter((x) => !filter || x.tool === filter);
  return shell(`<h1>${T('rep.title')}</h1><p class="lead">${T('rep.lead')}</p>${h.length ? `<div class="seg">${['', 'doc', 'img', 'vid', 'txt'].map((k) => `<button type="button" data-filter="${k}" aria-pressed="${filter === k}">${k ? T('tab.' + k) : T('rep.all')}</button>`).join('')}</div>` : ''}
<section class="card">${shown.length ? `<ul class="rows">${shown.map((x) => row(x, true)).join('')}</ul>` : nothing()}</section>`, 'reports');
}

const settings = () => shell(`<h1>${T('set.title')}</h1><section class="card form"><label for="who">${T('set.name')}</label><input id="who" maxlength="40" value="${esc(store.get('name'))}" autocomplete="given-name"><small>${T('set.name_d')}</small></section>
<section class="card form"><label for="sel">${T('set.lang')}</label><select id="sel">${Object.entries(LANGS).map(([c, n]) => `<option value="${c}"${c === lang ? ' selected' : ''}>${n}</option>`).join('')}</select></section>
<section class="card form"><label class="switch"><input type="checkbox" id="keep"${store.get('keep') ? ' checked' : ''}><span></span><b>${T('set.keep')}</b></label><small>${T('set.keep_d')}</small>
<div class="row"><button type="button" class="btn ghost small" data-export>${icon('save')}${T('set.export')}</button><button type="button" class="btn ghost small danger" data-clear>${icon('trash')}${T('set.clear')}</button></div><div id="ask" class="askbox" hidden><p>${T('set.clear_ask')}</p><div class="row"><button type="button" class="btn small red" data-yes>${T('set.yes')}</button><button type="button" class="btn ghost small" data-no>${T('set.no')}</button></div></div></section>`, 'settings');

const privacy = () => page(`<article class="wrap prose"><h1>${T('priv.title')}</h1>${['a', 'b', 'c', 'd'].map((k) => `<h2>${T('priv.' + k)}</h2><p>${T(`priv.${k}_d`)}</p>`).join('')}</article>`);

/* ---------- routing and events ---------- */

const download = (name, data) => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
};

let first = true;
function draw(keep = false) {
  const [, name = '', arg = ''] = location.hash.split('/');
  const views = { check: () => check(TOOLS.includes(arg) ? arg : 'doc'), result: () => resultPage(arg), dashboard, reports, settings, privacy };
  const title = { check: 'chk.title', result: 'res.tool', dashboard: 'nav.dashboard', reports: 'rep.title', settings: 'set.title', privacy: 'priv.title' }[name];
  const html = (views[name] || home)();
  if (!html) return;
  document.title = title ? `${t(title)} · ClueCheck` : `ClueCheck · ${t('hero.a')} ${t('hero.b')}`;
  document.querySelector('meta[name=description]').content = t('hero.meta');
  document.body.className = name ? 'v-' + name : 'v-home';
  app.innerHTML = html;
  place();
  if (keep) return;
  if (name === 'tools' || name === 'how') document.getElementById(name).scrollIntoView();
  else scrollTo(0, 0);
  if (!first) document.getElementById('main')?.focus({ preventScroll: true });
  first = false;
}
const place = () => $$('[data-box]').forEach((el) => { const [x, y, w, h] = el.dataset.box.split(',').map((n) => +n * 100); Object.assign(el.style, { left: x - 0.6 + '%', top: y - 0.4 + '%', width: w + 1.2 + '%', height: h + 0.8 + '%' }); });

async function changeLanguage(code) {
  await setLanguage(code);
  store.set('lang', code);
  draw(true);
  $('.langbtn')?.focus();
}
const closeMenus = () => { const l = $('#langs'); if (l) l.hidden = true; $('.langbtn')?.setAttribute('aria-expanded', 'false'); };

app.addEventListener('click', (e) => {
  const hit = (q) => e.target.closest(q);
  let b;
  if ((b = hit('.langbtn'))) { const l = $('#langs'); l.hidden = !l.hidden; b.setAttribute('aria-expanded', String(!l.hidden)); if (!l.hidden) $('[aria-current]', l)?.focus(); return; }
  if ((b = hit('[data-lang]'))) return changeLanguage(b.dataset.lang);
  closeMenus();
  if ((b = hit('[data-skip]'))) { e.preventDefault(); $('#main').focus(); return; }
  if ((b = hit('.burger'))) { const open = $('.top').classList.toggle('open'); b.setAttribute('aria-expanded', String(open)); return; }
  if ((b = hit('.nav a'))) { $('.top').classList.remove('open'); if (b.hash === location.hash) draw(); }
  if ((b = hit('[data-example]'))) return example(b.dataset.example);
  if (hit('[data-print]')) return print();
  if (hit('[data-json]')) { const { view, fileClues, answers, ...r } = result?.id === location.hash.split('/')[2] ? result : store.get('history').find((h) => h.id === location.hash.split('/')[2]); return download('cluecheck-result.json', r); }
  if ((b = hit('[data-view]'))) return showView(b.dataset.view);
  if ((b = hit('[data-read]'))) return readNow(b);
  if ((b = hit('[data-step]'))) { const v = $('#video'); v.pause(); v.currentTime = Math.max(0, v.currentTime + b.dataset.step / 25); return; }
  if ((b = hit('[data-slow]'))) { const v = $('#video'); const on = b.getAttribute('aria-pressed') !== 'true'; v.playbackRate = on ? 0.25 : 1; b.setAttribute('aria-pressed', String(on)); return; }
  if ((b = hit('[data-at]'))) { const v = $('#video'); v.pause(); v.currentTime = +b.dataset.at; return; }
  if ((b = hit('[data-del]'))) { store.forget(b.dataset.del); draw(true); return; }
  if ((b = hit('[data-filter]'))) { filter = b.dataset.filter; draw(true); return $(`[data-filter="${filter}"]`)?.focus(); }
  if (hit('[data-export]')) return download('cluecheck-history.json', store.get('history'));
  if (hit('[data-clear]')) { $('#ask').hidden = false; return $('[data-no]').focus(); }
  if (hit('[data-no]')) { $('#ask').hidden = true; return $('[data-clear]').focus(); }
  if (hit('[data-yes]')) { store.forget(); $('#ask').hidden = true; say(t('set.done')); $('[data-clear]').focus(); }
});

async function readNow(button) {
  const r = result;
  button.disabled = true;
  button.textContent = t('view.reading');
  say(t('view.reading'));
  const found = await readPhoto(r.view.photo).catch(() => ({ text: '', clues: [] }));
  r.view.text = found.text;
  r.clues = [...r.clues, ...found.clues];
  r.level = judge(r.clues);
  store.remember(r);
  if (result === r && location.hash.endsWith(r.id)) { draw(true); say(t('res.' + r.level)); }
}

function showView(k) {
  $$('[data-view]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.view === k)));
  const v = result.view;
  $('[data-photo]').src = k === 'ela' ? v.ela : v.photo || v.page;
  $$('.frame .mark').forEach((m) => { m.hidden = k !== 'copies'; });
  const note = $('#viewnote');
  note.hidden = k === 'photo';
  note.textContent = k === 'ela' ? t('view.ela_note') : k === 'copies' ? t(v.copies.skipped ? 'view.copies_skip' : v.copies.areas.length ? 'view.copies_yes' : 'view.copies_no') : '';
}

app.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'file' && el.files[0]) { const tool = location.hash.split('/')[2]; start(tool in ACCEPT ? tool : 'doc', el.files[0]).then(() => { el.value = ''; }); }
  if (el.id === 'sel') changeLanguage(el.value);
  if (el.id === 'keep') store.set('keep', el.checked);
  if (el.id === 'who') store.set('name', el.value.trim());
  if (el.closest('.ask')) {
    result.answers = $$('.ask input:checked').map((i) => i.value);
    result.clues = [...result.fileClues, ...answerClues(result.answers)];
    result.level = judge(result.clues);
    store.remember(result);
    $('#verdict').innerHTML = verdict(result);
    say(t('res.' + result.level));
  }
});

app.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = (id) => document.getElementById(id).value;
  if (document.getElementById('msg')) start('txt', val('msg'));
  else start('id', { mrz: val('mrz'), name: val('name').trim(), birth: val('birth'), number: val('number').trim(), iban: val('iban') });
});

for (const type of ['dragenter', 'dragover', 'dragleave', 'drop']) addEventListener(type, (e) => {
  e.preventDefault();
  const zone = $('#drop');
  zone?.classList.toggle('over', type === 'dragover' || type === 'dragenter');
  if (type === 'drop' && zone && e.dataTransfer.files[0]) { const tool = location.hash.split('/')[2]; start(tool in ACCEPT ? tool : 'doc', e.dataTransfer.files[0]); }
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#langs')?.hidden) { closeMenus(); $('.langbtn')?.focus(); } });
document.addEventListener('click', (e) => { if (!app.contains(e.target)) closeMenus(); });
addEventListener('hashchange', () => draw());

// Another site must not show this page inside its own, where clicks could be hijacked.
if (window.top !== window.self) {
  app.textContent = 'ClueCheck';
  throw new Error('ClueCheck does not run inside another page.');
}

await setLanguage(firstLanguage(store.get('lang')));
draw();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
