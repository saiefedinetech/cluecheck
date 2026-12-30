// ClueCheck by Saiefedine Nefzi. MIT licence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, openAsBlob } from 'node:fs';
import exifr from '../site/vendor/exifr.mjs';
import { levelOf, verdict, sniff, typeClue, provenance, dateClues, xmlText } from '../site/js/core/util.js';
import { analysePdf, pictures, revisions, mixedFonts, parsePdfDate, parseXmp, findXmp } from '../site/js/core/pdf.js';
import { analyseOffice } from '../site/js/core/office.js';
import { analyseImage, correlation } from '../site/js/core/image.js';
import { readContainer, analyseVideo, answerClues } from '../site/js/core/video.js';
import { analyseText, checkLink, findLinks, imitates, baseDomain } from '../site/js/core/text.js';
import { analyseContent, checkSum, findDates, luhn } from '../site/js/core/content.js';
import { readMrz, checkIban, sameName, analyseIdentity } from '../site/js/core/identity.js';

const bin = (p) => new Uint8Array(readFileSync(new URL(p, import.meta.url)));
const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const ids = (r) => r.clues.map((c) => c.id);
const sets = { phrases: json('../site/data/phrases.json'), brands: json('../site/data/brands.json') };
// Specimen published in ICAO Doc 9303.
const PASS = 'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C36UTO7408122F1204159ZE184226B<<<<<10';
const CARD = 'I<UTOD231458907<<<<<<<<<<<<<<<\n7408122F1204159UTO<<<<<<<<<<<6\nERIKSSON<<ANNA<MARIA<<<<<<<<<<';
const NOW = new Date('2026-12-30T12:00:00Z');

test('level follows the weight of the clues', () => {
  assert.equal(levelOf([]), 'none');
  assert.equal(levelOf([{ level: 'info' }, { level: 'good' }]), 'none');
  assert.equal(levelOf([{ level: 'weak' }]), 'some');
  assert.equal(levelOf([{ level: 'medium' }]), 'some');
  assert.equal(levelOf([{ level: 'strong' }]), 'many');
});

test('file type comes from the content, not the name', () => {
  assert.equal(sniff(bin('files/clean.pdf')), 'pdf');
  assert.equal(sniff(bin('files/photo.jpg')), 'jpg');
  assert.equal(typeClue('scan.jpeg', 'jpg').length, 0);
  assert.equal(typeClue('scan.png', 'jpg')[0].id, 'file_type');
});

test('PDF: untouched file has no warning, edited file shows its versions', () => {
  const clean = bin('files/clean.pdf');
  const info = { Creator: 'Billing Suite 4', Producer: 'Billing Suite 4', CreationDate: 'D:20260303091500Z', ModDate: 'D:20260303091500Z' };
  assert.deepEqual(ids(analysePdf(clean, { info, pages: 1, textPages: 1 })), []);
  const edited = bin('../site/samples/invoice-edited.pdf');
  const r = analysePdf(edited, { info: { ...info, Producer: 'iLovePDF', ModDate: 'D:20260319221000Z' }, pages: 1, textPages: 1 });
  assert.deepEqual(ids(r), ['pdf_versions', 'pdf_editor', 'date_later']);
  assert.equal(r.versions[0], clean.length);
});

test('PDF: changes after a signature are strong, validation data is not', () => {
  const enc = (s) => new TextEncoder().encode(s);
  const base = '%PDF-1.7\n/ByteRange [0 20 40 60]\n'.padEnd(100, ' ');
  assert.ok(ids(analysePdf(enc(base + '\n5 0 obj<</Type /Page /Contents 9 0 R>>endobj'.repeat(3)))).includes('pdf_after_sign'));
  assert.ok(!ids(analysePdf(enc(base + '\n5 0 obj<</DSS 6 0 R /VRI 7 0 R>>endobj'.repeat(3)))).includes('pdf_after_sign'));
});

test('PDF: web-optimised files are not counted as edited', () => {
  const raw = '%PDF-1.5\n1 0 obj<</Linearized 1/L 900>>endobj\nstartxref\n0\n%%EOF\n' + 'x'.repeat(5000) + '\nstartxref\n116\n%%EOF\n';
  assert.equal(revisions(raw).length, 1);
});

test('PDF dates and XMP', () => {
  assert.equal(parsePdfDate("D:20260303101500+01'00'").toISOString(), '2026-03-03T09:15:00.000Z');
  assert.equal(parsePdfDate('2026-03-03T10:15:00+01:00').toISOString(), '2026-03-03T09:15:00.000Z');
  assert.equal(parsePdfDate('nothing'), null);
  assert.equal(parseXmp('<xmp:CreateDate>2026-01-01</xmp:CreateDate>').create, '2026-01-01');
  assert.equal(findXmp(new TextEncoder().encode('no metadata')), '');
});

test('PDF: one amount in another font stands out, bold does not', () => {
  const item = (str, font) => ({ str, font });
  const rows = ['400.00', '240.00', '180.00', '350.00', '80.00'].map((s) => item(s, 'ABCDEF+Helvetica'));
  assert.deepEqual(mixedFonts([...rows, item('9,250.00', 'Times-Roman')]).map((i) => i.str), ['9,250.00']);
  assert.equal(mixedFonts([...rows, item('1,250.00', 'Helvetica-Bold')]).length, 0);
});

test('dates: later, reversed and in the future', () => {
  const d = (s) => new Date(s);
  assert.equal(dateClues(d('2026-01-01'), d('2026-01-01T05:00'), NOW).length, 0);
  assert.equal(dateClues(d('2026-01-01'), d('2026-02-01'), NOW)[0].id, 'date_later');
  assert.equal(dateClues(d('2026-02-01'), d('2026-01-01'), NOW)[0].id, 'date_reversed');
  assert.equal(dateClues(d('2027-02-01'), null, NOW)[0].id, 'date_future');
});

test('Word: tracked changes and a different last editor', async () => {
  const r = await analyseOffice(bin('files/contract.docx'));
  assert.deepEqual(ids(r), ['off_tracked', 'off_author', 'date_later']);
  await assert.rejects(analyseOffice(bin('files/clean.pdf')));
});

test('photo: editing software and dates are read from the file', async () => {
  const file = bin('../site/samples/photo-edited.jpg');
  const r = analyseImage(file, await exifr.parse(Buffer.from(file), true), { type: 'jpg' });
  assert.deepEqual(ids(r), ['img_editor', 'date_later', 'img_camera']);
  assert.deepEqual(ids(analyseImage(bin('files/photo.jpg'), {}, { type: 'jpg' })), ['img_stripped']);
});

test('photo: AI labels and generator settings', () => {
  assert.ok(ids(analyseImage(bin('files/ai.png'), {}, { type: 'png' })).includes('ai_settings'));
  assert.ok(ids(analyseImage(bin('files/ai-label.jpg'), {}, { type: 'jpg' })).includes('ai_label'));
  assert.equal(provenance('digitalsourcetype/compositeWithTrainedAlgorithmicMedia').ai, 'edited');
  const c2pa = provenance('jumb c2pa claim_generator_info\xa1dnamekPhotoTool X');
  assert.deepEqual([c2pa.c2pa, c2pa.by], [true, 'PhotoTool X']);
  assert.equal(correlation([1, 2, 3], [2, 4, 6]).toFixed(3), '1.000');
});

test('video: container, encoder and track lengths', async () => {
  const file = await openAsBlob(new URL('../site/samples/clip-resaved.mp4', import.meta.url));
  const box = await readContainer(file);
  assert.equal(box.created.toISOString(), '2026-05-04T10:00:00.000Z');
  assert.deepEqual(box.tracks.map((t) => t.kind), ['vide', 'soun']);
  assert.deepEqual(ids(analyseVideo(box)), ['vid_encoder', 'vid_length']);
  assert.deepEqual(ids({ clues: answerClues(['lips', 'light']) }), ['see_lips', 'see_light']);
});

const SCAMS = {
  en: 'URGENT: your account will be suspended within 24 hours. Confirm your password at http://paypa1-secure.top/login',
  fr: 'Urgent : votre colis est bloqué. Payez les frais de douane de 2,99 € et confirmez votre carte sous 24 h.',
  es: 'Urgente: su cuenta está suspendida. Verifique sus datos bancarios y pague 20 euros.',
  it: 'Urgente: il tuo conto è stato sospeso. Inserisci il codice e la password entro 24 ore. Hai vinto un premio.',
  de: 'Dringend: Ihr Konto wurde gesperrt. Bitte geben Sie Ihr Passwort sofort ein und überweisen Sie 50 Euro.',
  zh: '紧急通知：您的银行卡已被冻结，请立即输入密码和验证码，并转账到安全账户。',
  ar: 'عاجل: تم إيقاف حسابك. أدخل كلمة السر خلال 24 ساعة وارسل 50 دينار.',
};
const NORMAL = {
  en: 'Hi Sam, lunch on Friday still works for me. I booked a table for one o’clock. See you there!',
  fr: 'Bonjour, la réunion de lundi est déplacée à 14 heures. Bonne journée, Claire',
  es: 'Hola Ana, ¿quedamos mañana en el parque a las seis? Un abrazo.',
  it: 'Ciao Marco, ci vediamo domani alla stazione alle otto. A presto!',
  de: 'Hallo Jonas, das Treffen am Montag beginnt um neun. Bis dann!',
  zh: '你好，明天下午三点在图书馆见面，好吗？',
  ar: 'مرحبا، موعد الاجتماع يوم الاثنين على الساعة العاشرة. شكرا',
};
for (const lang of Object.keys(SCAMS)) test(`message in ${lang}: scam is caught, normal text is not`, () => {
  assert.notEqual(levelOf(analyseText(SCAMS[lang], sets).clues), 'none');
  assert.deepEqual(ids(analyseText(NORMAL[lang], sets)), []);
});

test('links: imitation, disguise and real sites', () => {
  const l = (u) => checkLink(u, sets.brands).clues.map((c) => c.id);
  assert.ok(l('https://paypa1.com/login').includes('url_brand'));
  assert.ok(l('https://netflix-billing.shop').includes('url_brand'));
  assert.ok(l('https://www.apple.com@203.0.113.7/x').includes('url_at'));
  assert.ok(l('https://bit.ly/abc').includes('url_short'));
  assert.ok(l('https://files.example.org/update.apk').includes('url_file'));
  for (const u of ['https://www.paypal.com/signin', 'https://www.amazon.co.uk/x', 'https://wikipedia.org', 'https://apply.com', 'https://www.gov.uk/tax']) assert.deepEqual(l(u), [], u);
  assert.equal(imitates('аррӏе.com', sets.brands), 'apple');
  assert.equal(baseDomain('login.bank.com.tn'), 'bank.com.tn');
  assert.deepEqual(findLinks('see www.example.com/a. mail me@site.com'), ['http://www.example.com/a']);
});

test('identity: check digits, names and dates', () => {
  const p = readMrz(PASS, NOW);
  assert.deepEqual([p.bad.length, p.last, p.first, p.number], [0, 'ERIKSSON', 'ANNA MARIA', 'L898902C3']);
  assert.equal(readMrz(CARD, NOW).bad.length, 0);
  assert.ok(readMrz(PASS.replace('7408122', '7508122'), NOW).bad.includes('birth'));
  assert.equal(readMrz('hello'), null);
  assert.ok(sameName('Anna Maria Eriksson', 'ERIKSSON ANNA MARIA'));
  assert.ok(sameName('Jürgen Groß', 'GROSS JUERGEN'));
  assert.ok(!sameName('Anna Schmidt', 'ERIKSSON ANNA MARIA'));
  assert.deepEqual(ids(analyseIdentity({ mrz: PASS, name: 'Eva Eriksson', birth: '1974-08-12' }, NOW)), ['id_digits_ok', 'id_expired', 'id_name']);
});
test('IBAN', () => {
  assert.ok(checkIban('GB82 WEST 1234 5698 7654 32').ok);
  assert.ok(checkIban('TN59 1000 6035 1835 9847 8831').ok);
  assert.ok(!checkIban('GB82 WEST 1234 5698 7654 33').ok);
  assert.equal(checkIban('DE89 3704 0044 0532 0130').reason, 'length');
});

test('hostile input: no pattern can freeze the page', () => {
  const start = performance.now();
  parseXmp('<xmp:CreateDate '.repeat(60000));
  parseXmp('<xmp:CreateDate>'.repeat(60000));
  analyseText('a'.repeat(20000), sets);
  analyseText('a.'.repeat(10000), sets);
  revisions('startxref' + ' '.repeat(200000));
  assert.ok(performance.now() - start < 5000);
  assert.equal(xmlText('<a:b x="1">two</a:b>', 'a:b'), 'two');
});

test('ordinary messages and unrelated sites raise no alarm', () => {
  for (const m of ['Your verification code is 482913. Do not share it with anyone.', 'Merci pour le virement, bien reçu.', 'He pagado la cena, me debes 15 euros.', 'Ihr Termin ist am Montag um 9 Uhr.', '您的验证码是 482913，请勿告诉他人。', 'تم توصيل طلبك، شكرا لك.']) assert.deepEqual(ids(analyseText(m, sets)), [], m);
  for (const u of ['https://orangetheory.com', 'https://pineapple.com', 'https://unsplash.com']) assert.deepEqual(checkLink(u, sets.brands).clues, [], u);
});

test('a file with nothing to go on is "unclear", not clean', () => {
  assert.equal(verdict([{ id: 'pdf_scan', level: 'info' }]), 'unclear');
  assert.equal(verdict([{ id: 'img_stripped', level: 'info' }]), 'unclear');
  assert.equal(verdict([]), 'none');
  const page = new TextEncoder().encode('%PDF-1.7');
  const r = analysePdf(page, { info: { Producer: 'Microsoft: Print To PDF', Author: 'PC' }, pages: 1, textPages: 0 });
  assert.deepEqual(ids(r), ['pdf_print', 'pdf_scan']);
  assert.ok(!ids(analysePdf(page, { info: { Producer: 'Microsoft: Print To PDF' }, pages: 1, textPages: 1 })).includes('pdf_print'));
});

test('content: totals', () => {
  const bill = (t) => `Item Amount\nDesign 400.00\nHosting, 12 months 240.00\nSupport 180.00\nTotal ${t}`;
  assert.equal(checkSum(bill('820.00')).ok, true);
  assert.equal(checkSum(bill('9,820.00')).ok, false);
  assert.equal(checkSum(bill('1.820,00')).total, 1820);
  assert.equal(checkSum(bill('984.00').replace('Total', 'VAT 20% 164.00\nTotal')), null);
  assert.equal(checkSum('Total 10.00'), null);
});

test('content: ID numbers, dates and machine-readable lines', () => {
  const c = (t, o) => analyseContent(t, o, NOW).map((x) => x.id);
  const base = '78419800000000';
  const good = [...'0123456789'].map((d) => base + d).find(luhn);
  const show = (n) => `${n.slice(0, 3)}-${n.slice(3, 7)}-${n.slice(7, 14)}-${n[14]}`;
  const bad = base + ((+good[14] + 1) % 10);
  assert.deepEqual(c(`Resident ${show(good)}`), ['uae_ok', 'official_uae']);
  assert.ok(c(`Resident ${show(bad)}`).includes('uae_bad'));
  assert.ok(c('Identity Card\nIssuing Date 05/03/2026\nExpiry Date 04/03/2024').includes('date_order'));
  assert.ok(c('Meeting on 31/02/2026').includes('date_wrong'));
  assert.deepEqual(c('Meeting on 12/25/2026 and 2026-01-31'), []);
  assert.equal(findDates('phone 12.34.5678.90').length, 0);
  // Recognition often loses fillers and mixes up 0 and O.
  const read = PASS.replace('<<<<<<<<<<<<<<<<<<<', '<<<<<<<<<<<<<<').replace('7408122', '74O8122');
  assert.ok(c('PASSPORT\n' + read).includes('mrz_ok'));
  assert.ok(c('PASSPORT\nDate of birth 13/08/1974\n' + PASS).includes('mrz_differs'));
  assert.ok(!c('PASSPORT\nDate of birth 12/08/1974\n' + PASS).includes('mrz_differs'));
  assert.ok(c('PASSPORT\n' + PASS.replace('7408122', '7508122')).includes('mrz_bad'));
  assert.ok(c('Pay to IBAN GB82 WEST 1234 5698 7654 33').includes('iban_text'));
  assert.deepEqual(c('Pay to IBAN GB82 WEST 1234 5698 7654 32'), []);
  assert.deepEqual(c('The sample rate of the audio is high.'), []);
});

test('PDF: pictures stored inside are found', () => {
  const jpg = '\xff\xd8\xffdata';
  const raw = Uint8Array.from(`<</Filter/DCTDecode/Length 9>>stream\n${jpg}\nendstream`, (x) => x.charCodeAt(0));
  assert.equal(pictures(raw).length, 1);
});

test('every language has every text, with the same placeholders', () => {
  const en = json('../site/i18n/en.json');
  const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const lang of ['fr', 'es', 'it', 'de', 'zh', 'ar']) {
    const t = json(`../site/i18n/${lang}.json`);
    assert.deepEqual(Object.keys(t).sort(), Object.keys(en).sort(), lang);
    for (const k of Object.keys(en)) { assert.ok(t[k].trim(), `${lang} ${k}`); assert.equal(holes(t[k]), holes(en[k]), `${lang} ${k}`); }
  }
});
