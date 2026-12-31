// Lo privado se encuentra, se tapa entero y no queda en la copia. Los datos son inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PDFDocument, StandardFonts, degrees } from '../app/taller/vendor/pdf-lib.js';
import * as pdfjs from '../app/taller/vendor/pdfjs/pdf.mjs';
import { fontsOf, lettersOf, readLines } from '../app/tachar/core/letters.js';
import { fold, isCovered, isHalf, prepare, search, suggest, wordAt } from '../app/tachar/core/find.js';
import { dots, fromCorners, history, moved, resized } from '../app/tachar/core/covers.js';
import { blacken, isBlack, leftovers, pdfOf } from '../app/tachar/core/build.js';
import { findCodes } from '../app/tachar/core/qr.js';

const leer = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
async function doc(pages, more = () => {}) { const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica); for (const { turn = 0, say } of pages) { const p = d.addPage([600, 800]); p.setRotation(degrees(turn)); for (const [s, x, y, o] of say) p.drawText(s, { x, y, size: 12, font: f, ...o }); } await more(d, f); return d.save(); }
const open = (data) => pdfjs.getDocument({ data, verbosity: 0 }).promise;
async function read(pdf, n = 1) { const p = await pdf.getPage(n), v = p.getViewport({ scale: 1 }), ops = await p.getOperatorList(); await Promise.all(fontsOf(ops, pdfjs.OPS).map((x) => new Promise((ok) => p.commonObjs.get(x, ok)))); const l = lettersOf(ops, pdfjs.OPS, v, (x) => p.commonObjs.get(x)); return Object.assign(prepare(l, readLines(l), v), { raw: l }); }
const near = (a, b, d = 0.004) => assert.ok(Math.abs(a - b) < d, `${a} ≈ ${b}`);

test('la prueba del plan: la cuenta en dos páginas, y el correo solo se propone', async () => {
  const pdf = await open(await doc([{ say: [['Cuenta 4417-2210', 60, 700], ['rosa@example.com', 60, 660]] }, { say: [['Cuenta 4417-2210', 60, 700]] }])), pages = [await read(pdf, 1), await read(pdf, 2)];
  assert.deepEqual(pages.map((p) => search(p, '4417 2210').length), [1, 1]);
  assert.equal(search(pages[0], '4417 2210')[0].before.trim(), 'Cuenta');
  assert.deepEqual(suggest(pages[0]).map((s) => s.key), ['number:44172210', 'email:rosa@example.com']);
});
test('cada letra está donde se dibuja: suma lo mismo que pdf.js y no se mueve al girar la página', async () => {
  const pdf = await open(await doc([0, 90, 180, 270].map((turn) => ({ turn, say: [['Cuenta 4417-2210', 60, 700]] })))), items = (await (await pdf.getPage(1)).getTextContent()).items;
  const one = await read(pdf, 1); near(one.raw.reduce((n, l) => n + l.adv, 0), items[0].width, 0.01);
  const b = search(one, '44172210')[0].boxes[0], left = 60 + one.raw.slice(0, 7).reduce((n, l) => n + l.adv, 0);
  assert.ok(b.x * 600 < left && b.x * 600 > left - 2, 'empieza justo antes del primer 4'); assert.ok(b.y * 800 < 91 && (b.y + b.height) * 800 > 102, 'cubre la altura de la letra');
  for (const [n, to] of [[2, (r) => [1 - r.y - r.height, r.x]], [3, (r) => [1 - r.x - r.width, 1 - r.y - r.height]], [4, (r) => [r.y, 1 - r.x - r.width]]]) { const g = search(await read(pdf, n), '4417-2210')[0].boxes[0], [x, y] = to(b); near(g.x, x); near(g.y, y); }
});
test('lo escrito en un formulario también se encuentra', async () => {
  const p = await read(await open(await doc([{ say: [['Hola', 60, 700]] }], (d, f) => { const t = d.getForm().createTextField('a'); t.setText('ID 998877665'); t.addToPage(d.getPages()[0], { x: 60, y: 300, width: 200, height: 24, font: f }); })));
  const [s] = suggest(p); assert.equal(s.key, 'number:998877665'); near(s.boxes[0].y, 1 - 324 / 800, 0.02);
});
test('buscar ignora mayúsculas, acentos, espacios y guiones, y no junta pedazos de palabras', async () => {
  assert.equal(fold('José\u00a0Pérez–Ruiz'), 'joseperezruiz');
  const p = await read(await open(await doc([{ say: [['Pan amor de JOSÉ Pérez', 60, 700], ['Tel. (305) 555-0134', 60, 680], ['Factura 12-', 60, 660], ['3456 pagada', 60, 645]] }])));
  assert.equal(search(p, 'ana').length, 0); assert.equal(search(p, 'amo').length, 1); assert.equal(search(p, 'jose perez')[0].text, 'JOSÉ Pérez'); assert.equal(search(p, '3055550134').length, 1);
  assert.equal(search(p, '123456')[0].boxes.length, 2, 'cortado entre dos renglones: una caja en cada uno'); assert.equal(search(p, '  ').length, 0);
});
test('propone cuentas, teléfonos y claves; no fechas, importes ni años', async () => {
  const p = await read(await open(await doc([{ say: ['IBAN ES91 2100 0418 4502 0005 1332', 'Tarjeta **** **** 4417', 'Llama al 5512345678', 'RFC PEGA850101ABC', 'Fecha 12/05/2026 y 2026-05-12', 'Total 1,234,567.00 o $1.234.567,00', 'Periodo 2025-2026'].map((s, i) => [s, 60, 700 - i * 20]) }])));
  assert.deepEqual(suggest(p).map((s) => s.key), ['number:es9121000418450200051332', 'number:4417', 'phone:5512345678', 'number:pega850101abc']);
});
test('una letra dibujada (Type 3) con su propia escala se tapa entera', () => {
  const OPS = pdfjs.OPS, font = { isType3Font: true, fontMatrix: [0.01, 0, 0, 0.01, 0, 0], bbox: [0, 0, 2400, 2400] }, ops = { fnArray: [OPS.beginText, OPS.setFont, OPS.setTextMatrix, OPS.showText], argsArray: [null, ['f', 1], [[1, 0, 0, 1, 60, 700]], [[{ unicode: '4', width: 1440 }, { unicode: '1', width: 1440 }]]] };
  const view = { transform: [1, 0, 0, -1, 0, 800], width: 600, height: 800 }, l = lettersOf(ops, OPS, view, () => font), [s] = search(prepare(l, readLines(l), view), '41');
  assert.ok(s.boxes[0].height * 800 >= 24 && s.boxes[0].width * 600 >= 28.8);
});
test('un toque tapa la palabra entera, y lo tapado se reconoce', async () => {
  const p = await read(await open(await doc([{ say: [['Cuenta 4417-2210', 60, 700]] }]))), w = wordAt(p, 120 / 600, 96 / 800);
  assert.equal(w.text, '4417-2210'); assert.equal(wordAt(p, 0.9, 0.9), null); assert.equal(isCovered(w, w.boxes.map((b) => ({ ...b }))), true); assert.equal(isCovered(w, []), false);
  const [b] = w.boxes, half = [{ ...b, x: b.x + b.width / 2, width: b.width / 2 }], low = [{ ...b, y: b.y + b.height / 2, height: b.height / 2 }]; assert.deepEqual([isCovered(w, half), isHalf(w, half), isCovered(w, low), isHalf(w, low)], [false, true, false, false], 'a medias no está tapada');
  assert.equal(isCovered(w, [{ ...b, width: b.width * 0.55 }, { ...half[0] }]), true, 'entre dos cajas');
});
test('las cajas: puntos enteros hacia afuera, dentro de la página, con deshacer y rehacer', () => {
  assert.deepEqual(dots({ x: 0.101, y: 0.101, width: 0.1, height: 0.1 }, 100, 100), { x: 10, y: 10, w: 11, h: 11 });
  assert.deepEqual(fromCorners(1.2, 0.5, 0.75, -1), { x: 0.75, y: 0, width: 0.25, height: 0.5 });
  assert.equal(moved({ x: 0.8, y: 0, width: 0.2, height: 0.1 }, 1, -1).x, 0.8); assert.ok(resized({ x: 0.2, y: 0.2, width: 0.2, height: 0.2 }, 'nw', 0.4, 0.4).width > 0);
  const pages = [{ covers: [] }, { covers: [] }], past = history(pages); pages[0].covers = [1]; past.mark(); pages[1].covers = [2]; past.mark();
  past.undo(); assert.deepEqual(pages.map((p) => p.covers), [[1], []]); past.undo(); past.redo(); past.redo(); assert.deepEqual(pages.map((p) => p.covers), [[1], [2]]); assert.equal(past.redo(), false);
});
test('un código QR se ve por sus tres ojos, y un cuadro cualquiera no', () => {
  const N = 21, u = 5, W = 260, H = 260, d = new Uint8ClampedArray(W * H * 4).fill(255), on = (x, y) => { const eye = (a, b) => { const i = x - a, j = y - b; return i < 0 || j < 0 || i > 6 || j > 6 ? null : i === 0 || j === 0 || i === 6 || j === 6 || (i > 1 && i < 5 && j > 1 && j < 5); }; for (const [a, b] of [[0, 0], [14, 0], [0, 14]]) { const e = eye(a, b); if (e != null) return e; } return x < 8 && y < 8 ? false : (x > 12 && y < 8) || (x < 8 && y > 12) ? false : (x * 7 + y * 13) % 3 === 0; };
  for (let y = 0; y < N * u; y++) for (let x = 0; x < N * u; x++) if (on((x / u) | 0, (y / u) | 0)) d.fill(0, ((y + 60) * W + x + 80) * 4, ((y + 60) * W + x + 80) * 4 + 3);
  const [c, more] = findCodes(d, W, H); assert.ok(c && !more); assert.ok(c.x * W <= 81 && c.y * H <= 61 && (c.x + c.width) * W >= 184 && (c.y + c.height) * H >= 164);
  const plain = new Uint8ClampedArray(W * H * 4).fill(255); for (let y = 60; y < 160; y++) plain.fill(0, (y * W + 60) * 4, (y * W + 160) * 4); assert.equal(findCodes(plain, W, H).length, 0);
});
test('la copia solo lleva imágenes, y la revisión se niega si algo quedó', async () => {
  // El JPG más pequeño que vale: un punto.
  const jpg = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64'), pages = [{ covers: [] }, { covers: [] }];
  const bytes = await pdfOf(pages.map(() => ({ jpg, width: 300, height: 400 }))), text = Buffer.from(bytes).toString('latin1');
  assert.doesNotMatch(text, /\/Info|CreationDate|Producer|pdf-lib/); assert.equal(await leftovers(await open(bytes.slice()), pages), null);
  assert.equal((await leftovers(await open(await doc([{ say: [] }, { say: [] }])), pages)).what, 'info'); assert.equal((await leftovers(await open(bytes.slice()), pages.slice(1))).what, 'pages');
  const W = 40, H = 40, d = new Uint8ClampedArray(W * H * 4).fill(255), covers = [{ x: 0.25, y: 0.25, width: 0.5, height: 0.25 }]; assert.equal(isBlack(d, W, H, covers), false);
  blacken({ setTransform() {}, fillRect(x, y, w, h) { for (let j = y; j < y + h; j++) d.fill(0, (j * W + x) * 4, (j * W + x + w) * 4); } }, covers, W, H); assert.equal(isBlack(d, W, H, covers), true); d[(15 * W + 20) * 4] = 200; assert.equal(isBlack(d, W, H, covers), false);
});
test('nada del documento se guarda ni sale, y cada texto que se pide existe', () => {
  const files = ['', 'core/', 'ui/'].flatMap((d) => readdirSync(new URL('../app/tachar/' + d, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `app/tachar/${d}${f}`)), all = files.map(leer).join('\n');
  assert.doesNotMatch(all, /XMLHttpRequest|sendBeacon|WebSocket|FormData|indexedDB|localStorage|sessionStorage|keep\.set|innerHTML|insertAdjacentHTML|\bfetch\(|https?:\/\/(?!www\.w3\.org)/);
  const texts = new Map(Object.entries(JSON.parse(leer('app/tachar/textos.json'))).map(([id, x]) => ({ id: 'tachar.' + id, max: 400, ...x })).map((x) => [x.id.slice(7), x]));
  for (const [, id] of all.matchAll(/\bt\((?:[^()]*?\? )?'([a-z][\w.]*[\w])'/g)) assert.ok(texts.has(id) || id.endsWith('.'), id);
  for (const x of texts.values()) for (const l of ['es', 'en']) { assert.ok(x[l].length <= x.max, `${x.id} ${l}`); assert.doesNotMatch(x[l], /anónim|anonym/i); }
});
