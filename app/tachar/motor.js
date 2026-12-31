// What the tool does with a document, without its screens: open it, paint a page, read where its words are, make the copy and check it.
import * as pdfjs from '../taller/vendor/pdfjs/pdf.mjs';
import { openPdf } from '../firmar/ui/pdf.js';
import { Fail } from '../firmar/core/fail.js';
import { openPhoto } from '../taller/ui/photo.js';
import { fontsOf, lettersOf, readLines } from './core/letters.js';
import { fold, isCovered, isHalf, prepare, search, suggest } from './core/find.js';
import { findCodes } from './core/qr.js';
import { blacken, isBlack, leftovers, pdfOf } from './core/build.js';

export const MOST = 200, DPI = 200;
const LONG = 3600, DOTS = 14e6;
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const stopped = () => Object.assign(new Error('stopped'), { code: 'STOP' });
const breathe = () => new Promise((ok) => setTimeout(ok, 0));
export const isPdf = (f, head) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name || '') || /%PDF-/.test(head || '');

/** The pages of a file: [{ kind, width, height, covers }] with its size in points as it is seen. `ask(again)` gets the password, which isn't kept. */
export async function openFile(file, ask) {
  const head = await file.slice(0, 1024).text().catch(() => '');
  if (!isPdf(file, head)) return [await photoPage(file)];
  const bytes = new Uint8Array(await file.arrayBuffer()); let pdf = null, word;
  for (;;) { try { pdf = await openPdf(bytes, word); break; } catch (err) { if (!/PASSWORD/.test(err.code)) throw err; word = await ask(err.code === 'BAD_PASSWORD'); if (!word) return []; } }
  if (pdf.numPages > MOST) { const n = pdf.numPages; pdf.destroy?.(); throw new Fail('LONG', { n, most: MOST }); }
  const out = [], doc = { left: pdf.numPages, pdf };
  for (let n = 1; n <= pdf.numPages; n++) { const page = await pdf.getPage(n), v = page.getViewport({ scale: 1 }); out.push({ kind: 'pdf', page, doc, width: v.width, height: v.height, rotation: page.rotate, covers: [] }); }
  return out;
}
async function photoPage(file) {
  let im; try { im = await openPhoto(file); } catch { throw new Fail('DAMAGED'); }
  const k = Math.min(1, LONG / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
  // Kept packed: unpacked, a few photos would fill a phone. Its name, date and place stay out from here on.
  const c = canvas(w, h), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h); im.close?.();
  const blob = await packed(c, 0.95); c.width = 0;
  return { kind: 'photo', blob, w, h, width: (w * 72) / DPI, height: (h * 72) / DPI, rotation: 0, covers: [] };
}
const packed = async (c, q) => { const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q)); if (!b) throw new Fail('MEMORY'); return b; };
export function close(pages) { for (const p of pages) if (p.doc && --p.doc.left === 0) p.doc.pdf.destroy?.(); }

/** Draws a page `width` dots wide on a canvas of its own. Never its covers. */
export function draw(page, width) {
  const k = Math.min(width / page.width, Math.sqrt(DOTS / (page.width * page.height)));
  if (page.kind === 'photo') { let gone = false; return { stop: () => { gone = true; }, done: (async () => { const im = await createImageBitmap(page.blob); if (gone) { im.close(); throw stopped(); } const c = canvas(page.width * k, page.height * k), x = c.getContext('2d', { alpha: false }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); im.close(); return c; })() }; }
  const viewport = page.page.getViewport({ scale: k }), c = canvas(viewport.width, viewport.height);
  const task = page.page.render({ canvas: c, canvasContext: c.getContext('2d', { alpha: false }), viewport, background: '#ffffff', annotationMode: pdfjs.AnnotationMode.ENABLE });
  return { stop: () => task.cancel(), done: task.promise.then(() => c, (err) => { c.width = 0; throw err?.name === 'RenderingCancelledException' ? stopped() : new Fail('DAMAGED'); }) };
}
/** The words of a page and what usually is private on it. Read once and kept with the page. */
export function read(page) { return (page.reading ||= reading(page).catch((err) => { page.reading = null; throw err; })); }
async function reading(page) {
  let text = prepare([], { lines: [], words: [] }, page), codes = [];
  if (page.kind === 'pdf') {
    const p = page.page, view = p.getViewport({ scale: 1 }), ops = await p.getOperatorList({ annotationMode: pdfjs.AnnotationMode.ENABLE }), kept = new Map();
    // Its fonts come after its orders. One that never comes doesn't stop the rest.
    await Promise.all(fontsOf(ops, pdfjs.OPS).map((name) => new Promise((ok) => { const late = setTimeout(ok, 6000); (name.startsWith('g_') ? p.commonObjs : p.objs).get(name, (f) => { clearTimeout(late); kept.set(name, f); ok(); }); })));
    const list = lettersOf(ops, pdfjs.OPS, view, (name) => kept.get(name)); text = prepare(list, readLines(list), view);
  }
  try { const c = await draw(page, page.width > page.height ? 1500 : 1100).done; codes = findCodes(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height); c.width = 0; } catch (err) { console.warn(err); }
  return Object.assign(page, { text, wordless: !text.words.length, found: [...suggest(text), ...codes.map((b) => ({ kind: 'code', key: 'code', text: '', letters: [], boxes: [b] }))] });
}
export async function readAll(pages, step = () => {}, alive = () => true) { for (const [i, p] of pages.entries()) { if (!alive()) return false; step(i + 1); await read(p).catch((err) => console.warn(err)); await breathe(); } return alive(); }

const same = (a, b) => { const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x), h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y); return w > a.width * 0.8 && h > a.height * 0.8; };
export const covered = (page, place) => (place.letters.length ? isCovered(place, page.covers) : place.boxes.every((b) => page.covers.some((c) => same(b, c))));
const alike = (s) => fold(s).replace(/[^\p{L}\p{N}]/gu, '');
/** What was covered in one place, even only in part, and can still be read in another: [{ text, places: [{ page, place }] }]. `asked`: what they searched. */
export function stillThere(pages, asked = []) {
  const texts = new Map(); for (const p of pages) for (const f of p.found || []) if (f.letters.length && (covered(p, f) || isHalf(f, p.covers))) texts.set(f.key, f.text);
  for (const q of asked) if (![...texts.values()].some((x) => alike(x) === alike(q)) && pages.some((p) => p.text && search(p.text, q).some((x) => covered(p, x) || isHalf(x, p.covers)))) texts.set(q, q);
  const all = [...texts.values()].map((text) => ({ text, places: pages.flatMap((page) => (page.text ? search(page.text, text).filter((x) => !covered(page, x)).map((place) => ({ page, place })) : [])) }));
  return { texts: [...texts.values()], still: all.filter((x) => x.places.length) };
}

/** The copy: { pdf: Uint8Array, pictures: [Blob] }, already checked. `skip` is only for the test that proves the check works. */
export async function make(pages, { step = () => {}, alive = () => true, skip = false } = {}) {
  const pictures = [], sheets = [];
  for (const [i, p] of pages.entries()) {
    if (!alive()) throw stopped(); step(i + 1);
    // 200 dots per inch; a page that says it is tiny still comes out sharp.
    const wide = p.kind === 'photo' ? p.w : p.width * Math.min(4, Math.max(1, 1000 / ((Math.min(p.width, p.height) * DPI) / 72))) * (DPI / 72);
    const c = await draw(p, wide).done; if (!skip) blacken(c.getContext('2d'), p.covers, c.width, c.height);
    const blob = await packed(c, 0.88); c.width = 0; pictures.push(blob); sheets.push({ jpg: new Uint8Array(await blob.arrayBuffer()), width: p.width, height: p.height }); await breathe();
  }
  const pdf = await pdfOf(sheets); await prove(pdf, pages, alive); return { pdf, pictures };
}
/** Opens the copy like anyone would and looks for what was covered: words, extras, and that every box is black. Throws LEAK with the page. */
export async function prove(bytes, pages, alive = () => true) {
  const pdf = await openPdf(bytes);
  try {
    const more = await leftovers(pdf, pages); if (more) throw new Fail('LEAK', { n: more.page, what: more.what });
    for (const [i, p] of pages.entries()) {
      if (!alive()) throw stopped();
      const page = await pdf.getPage(i + 1), words = (await page.getTextContent()).items.some((t) => t.str?.trim()), notes = (await page.getAnnotations()).length;
      if (words || notes) throw new Fail('LEAK', { n: i + 1, what: words ? 'words' : 'notes' });
      if (!p.covers.length) continue;
      const c = await draw({ kind: 'pdf', page, width: p.width, height: p.height }, Math.min(1600, p.width * 3)).done, ok = isBlack(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height, p.covers); c.width = 0;
      if (!ok) throw new Fail('LEAK', { n: i + 1, what: 'black' });
      await breathe();
    }
  } finally { pdf.destroy?.(); }
}
