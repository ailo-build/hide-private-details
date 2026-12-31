// Cover what is private on a PDF or a photo and take out a copy without it. Everything happens here, on the device, and nothing
// is kept: closing the page forgets it. The pages and the hand are in ui/desk.js, what finds is in ui/finder.js, and what opens,
// builds and checks the copy is in motor.js.
import { h, $, iconButton, toast, say, dialog, segment, pickFiles, download, canShare, weight } from '../taller/ui/dom.js';
import { icon } from '../taller/ui/icons.js';
import { PHOTOS } from '../taller/ui/photo.js';
import { t, loadTexts } from '../taller/ui/texts.js';
import { mark } from './ui/marks.js';

const app = $('#app'), main = $('.taller'), full = (on) => document.documentElement.classList.toggle('taller-lleno', on), touch = () => matchMedia('(pointer: coarse)').matches, busy = (on) => main.classList.toggle('busy', on);
let parts = null, pages = [], past = null, table = null, find = null, tab = 'cover', at = 0, sample = false, saved = '', asked = [], turn = 0, copy = null, scale = 0;
/** The heavy pieces, only when there is a document. */
const bring = async () => { if (parts) return parts; try { const [motor, desk, finder, covers, words] = await Promise.all([import('./motor.js'), import('./ui/desk.js'), import('./ui/finder.js'), import('./core/covers.js'), import('./core/find.js')]); return (parts = { ...motor, ...desk, ...finder, ...covers, ...words }); } catch (err) { console.error(err); throw Object.assign(new Error('pieces'), { code: 'NET' }); } };
const drawn = () => pages.reduce((n, p) => n + p.covers.length, 0), now = () => JSON.stringify(pages.map((p) => p.covers));
/** Is there work that would be lost? Nothing here is kept, so leaving asks first. */
const loose = () => !sample && drawn() > 0 && now() !== saved;
addEventListener('beforeunload', (e) => { if (loose()) e.preventDefault(); });

// ---- the first screen ----------------------------------------------------------------------------------------------------------------------
const kit = () => [iconButton('lock', t('privacy'), privacy)];
function door() {
  shut(); full(false); app.className = 'home'; app.dataset.at = 'door';
  const bar = (w, x) => h('i', { class: x ? 'x-negro' : '', style: { '--a': `${w}%`, '--n': x || 0 } });
  app.replaceChildren(h('div', { class: 'kit-tool' }, h('h1', {}, t('title')), kit()),
    h('div', { class: 'x-puerta' }, h('div', { class: 'x-papel', 'aria-hidden': 'true' }, bar(46), bar(78, 1), bar(64), h('hr'), bar(88), bar(52, 2), bar(80), bar(38)),
      h('div', {}, h('h2', {}, t('stage')), h('p', {}, t('stage.private'))),
      h('div', { class: 'x-dos' }, h('button', { type: 'button', class: 't-btn main', onclick: () => choose() }, icon('open'), t('open')), touch() && h('button', { type: 'button', class: 't-btn', onclick: () => choose({ accept: 'image/*', capture: 'environment', multiple: false }) }, mark('camera'), t('take'))),
      h('button', { type: 'button', class: 'x-otra', onclick: trial }, t('example'))));
}
function shut() { table?.end(); find?.end(); table = find = null; parts?.close(pages); pages = []; past = null; asked = []; turn++; at = 0; sample = false; saved = ''; tab = 'cover'; forget(); }
function forget() { for (const u of copy?.urls || []) URL.revokeObjectURL(u); copy = null; }
let line = Promise.resolve();
const later = (files) => (line = line.then(() => add([...files])).catch((err) => { busy(false); say(err); }));
const choose = async (o) => later(await pickFiles({ accept: `.pdf,application/pdf,${PHOTOS}`, multiple: true, ...o }));
async function trial() { if (app.dataset.at !== 'door') return; busy(true); try { await bring(); const { example } = await import('./example.js'), f = await example(); shut(); pages = await parts.openFile(f); sample = true; begin(); } catch (err) { say(err); } busy(false); }
async function add(files) {
  if (!files.length) return;
  busy(true); const fresh = []; let bad = null, wrong = 0;
  try {
    await bring(); if (sample) { door(); }
    for (const f of files) { try { fresh.push(...(await parts.openFile(f, password))); } catch (err) { console.warn(err); bad = err; wrong++; } }
    if (pages.length + fresh.length > parts.MOST) { parts.close(fresh); throw Object.assign(new Error('long'), { code: 'LONG', data: { n: pages.length + fresh.length, most: parts.MOST } }); }
  } finally { busy(false); }
  if (fresh.length) { const first = !pages.length, from = pages.length; pages.push(...fresh); if (first) begin(); else { past.grown(); screen(); table.see(from); scan(); } }
  if (bad) { if (wrong > 1) toast(t('error.some', { n: wrong }), 'error'); else say(bad); }
}
async function password(again) {
  const input = h('input', { type: 'password', autocomplete: 'off', id: 'x-clave' }); busy(false); if (again) toast(t('error.BAD_PASSWORD'), 'error');
  const v = await dialog(t('password'), [h('div', { class: 'field' }, h('label', { for: 'x-clave' }, t('password.label')), input), h('p', { class: 'small soft' }, t('password.note'))], [{ value: 'ok', label: t('open.it'), main: true }]);
  busy(true); return v === 'ok' ? input.value : '';
}
function begin() { past = parts.history(pages); saved = now(); screen(); scan(); }

// ---- covering --------------------------------------------------------------------------------------------------------------------------------
function screen() {
  table?.end(); find?.end(); forget(); full(true); app.className = 'open'; app.dataset.at = 'work';
  table = parts.desk(pages, { change: changed, tap, page: (i) => { at = i; pager(); } });
  find = parts.finder(pages, { cover: coverAll, show: (list) => { if (tab === 'find' || side()) table?.show(list); }, see: (i, b) => table.see(i, b), asked: (q) => { asked = [...asked.filter((x) => x !== q), q]; } });
  const tabs = h('div', { class: 'x-fichas', role: 'group', 'aria-label': t('tools') }, [['cover', mark('cover')], ['move', mark('move')], ['find', mark('find')]].map(([id, m]) => h('button', { type: 'button', data: { id }, onclick: () => go(id) }, m, h('span', {}, t(`tab.${id}`)))));
  const step = (d) => () => table.see(Math.min(pages.length - 1, Math.max(0, table.at() + d)));
  app.replaceChildren(h('header', { class: 'barra' }, iconButton('back', t('back'), leave), h('h1', { tabindex: '-1' }),
    iconButton('undo', t('undo'), () => undo('undo'), { class: 'x-undo' }), h('button', { type: 'button', class: 'ico x-redo', 'aria-label': t('redo'), title: t('redo'), onclick: () => undo('redo') }, mark('redo')), iconButton('plus', t('more'), () => choose(), { class: 'x-mas' }), kit()),
  h('div', { class: 'x-cuerpo' }, h('div', { class: 'x-izq' }, table.el, h('p', { class: 'sr', id: 'x-teclas' }, t('keys')),
    h('div', { class: 'x-flota' }, pages.length > 1 && [h('button', { type: 'button', class: 'ico', 'aria-label': t('page.prev'), title: t('page.prev'), onclick: step(-1) }, mark('prev')), h('button', { type: 'button', class: 'ico', 'aria-label': t('page.next'), title: t('page.next'), onclick: step(1) }, mark('next'))], iconButton('zoomin', t('zoom.in'), () => table.zoom(1.35), { class: 'x-lupa' }), iconButton('zoomout', t('zoom.out'), () => table.zoom(1 / 1.35), { class: 'x-lupa' }))),
  h('div', { class: 'x-der' }, h('p', { class: 'x-pista' }), find.el, h('div', { class: 'x-pie' }, tabs, h('button', { type: 'button', class: 't-btn main x-listo', onclick: finish }, t('ok'))))));
  go(tab, false); pager(); buttons();
}
const side = () => matchMedia('(min-width:900px)').matches;
function go(id, focus = true) {
  tab = id; app.dataset.tab = id; table.mode(id === 'move' ? 'move' : 'cover');
  for (const b of $('.x-fichas').children) b.setAttribute('aria-pressed', String(b.dataset.id === id));
  $('.x-pista').textContent = t(id === 'move' ? 'hint.move' : touch() ? 'hint.cover' : 'hint.cover.mouse'); table.show([]); find.draw(); if (id === 'find' && focus && !touch()) find.focus();
}
function pager() { const el = $('.barra h1'); if (el && app.dataset.at === 'work') el.textContent = t('page', { n: at + 1, m: pages.length }); }
function buttons() { const [a, b] = past.can(), u = $('.x-undo'), r = $('.x-redo'); if (!u) return; u.disabled = !a; r.disabled = !b; }
function changed() { past.mark(); buttons(); find.draw(); }
function undo(way) { if (!past?.[way]()) return; table.drop(); table.refresh(); buttons(); find.draw(); }
/** Adds boxes, except where there already is one. */
function put(page, boxes) { const more = boxes.filter((b) => !page.covers.some((c) => parts.same(b, c))); if (more.length) page.covers = [...page.covers, ...more]; return more.length; }
function coverAll(list) { let n = 0; for (const { page, place } of list) n += put(page, place.boxes); if (n) { table.refresh(); changed(); } }
/** A tap covers the whole word under it. */
async function tap(page, i, x, y) {
  const mine = turn; if (!page.text) { busy(true); await parts.read(page).catch(() => {}); busy(false); if (mine !== turn || !table) return; }
  const hit = page.text && parts.wordAt(page.text, x, y, touch() ? 9 : 4); if (!hit) { toast(t(page.wordless ? 'tap.photo' : 'tap.none')); return; }
  if (put(page, hit.boxes)) { table.refresh(); changed(); }
}
/** Reads every page little by little: so the search answers at once and what is usually private is already waiting. */
async function scan() { const mine = turn, f = find; await parts.readAll(pages, (n) => f === find && find.step(n), () => mine === turn && f === find); if (mine === turn && f === find) find.step(0); }
addEventListener('keydown', (e) => { if (!table || app.dataset.at !== 'work' || $('.taller dialog[open]') || !(e.ctrlKey || e.metaKey) || e.target.matches?.('input')) return; const k = e.key.toLowerCase(); if (k === 'z' || k === 'y') { e.preventDefault(); undo(k === 'y' || e.shiftKey ? 'redo' : 'undo'); } if (k === 'f') { e.preventDefault(); go('find'); find.focus(); } });
async function leave() { if (loose() && (await dialog(t('leave'), h('p', {}, t('leave.note')), [{ value: 'go', label: t('leave.go') }, { value: '', label: t('leave.stay'), main: true }])) !== 'go') return; door(); $('.x-dos .main')?.focus(); }

// ---- the copy: made, checked and looked at before it is saved -------------------------------------------------------------------------------
async function finish() {
  if (!drawn()) return toast(t('empty'), 'error');
  let on = true; const p = h('p', { role: 'status' }, t('making', { a: 1, b: pages.length })), bar = h('i'), d = h('div', { class: 'x-hace' }, p, h('span', { class: 'x-raya' }, bar)), wait = dialog(t('making.title'), d).then(() => { on = false; }), mine = turn;
  try {
    const made = await parts.make(pages, { alive: () => on && mine === turn, step: (a) => { p.textContent = t('making', { a, b: pages.length }); bar.style.setProperty('--p', `${(a / pages.length) * 90}%`); } });
    if (!on || mine !== turn) return; await parts.readAll(pages, () => {}, () => on);
    copy = { ...made, ...parts.stillThere(pages, asked), urls: made.pictures.map((b) => URL.createObjectURL(b)), state: now() }; $('dialog[open]', main)?.close(''); await wait; review();
  } catch (err) { $('dialog[open]', main)?.close(''); if (err.code === 'STOP') return; console.error(err); if (err.code === 'LEAK') { table?.see(err.data.n - 1); toast(t('error.LEAK', err.data), 'error'); } else toast(t(err.code === 'NET' ? 'error.NET' : 'error.SAVE'), 'error'); }
}
const FORMATS = () => (pages.every((p) => p.kind === 'photo') ? 'jpg' : 'pdf');
let format = 'pdf';
function review(pick = FORMATS()) {
  format = pick; scale = scrollTop(); table?.end(); find?.end(); table = find = null; app.dataset.at = 'review'; app.className = 'open x-repaso';
  const many = pages.length > 1, photo = pages.some((p) => p.kind === 'photo'), { still } = copy, texts = copy.texts.filter((x) => !still.some((s) => s.text === x));
  const note = h('p', { class: 'small soft x-peso' }), tellIt = () => { note.textContent = format === 'pdf' ? t('format.pdf', { w: weight(copy.pdf.length) }) : t(many ? 'format.jpgs' : 'format.jpg', { w: weight(copy.pictures.reduce((n, b) => n + b.size, 0)) }); label(); };
  const phone = touch() && canShare([new File([new Uint8Array(1)], 'a.jpg', { type: 'image/jpeg' })]), save = h('button', { type: 'button', class: 't-btn main', onclick: () => give(phone) }), label = () => save.replaceChildren(icon(phone ? 'share' : 'down'), t(phone ? 'share' : 'save'));
  app.replaceChildren(h('header', { class: 'barra' }, iconButton('back', t('again'), again), h('h1', { tabindex: '-1' }, t('review'))),
    h('div', { class: 'x-cuerpo' }, h('div', { class: 'x-izq' }, h('div', { class: 'x-mesa', tabindex: '0', role: 'group', 'aria-label': t('copy') }, h('div', { class: 'x-hojas' }, copy.urls.map((src, i) => h('img', { class: 'x-hoja', src, alt: t('copy.page', { n: i + 1, m: pages.length }), loading: 'lazy', decoding: 'async', style: { '--r': `${pages[i].width} / ${pages[i].height}` } }))))),
      h('div', { class: 'x-der' }, h('div', { class: 'x-dice' },
        h('div', { class: `x-bien ${still.length ? 'x-falta' : ''}` }, still.length ? icon('eye') : mark('check'), h('div', {}, h('h2', {}, t('gone')), texts.length ? texts.slice(0, 3).map((x) => h('p', { class: 'small' }, t('gone.searched', { x }))) : h('p', { class: 'small' }, t('gone.boxes')))),
        still.length ? h('div', { class: 'x-ojo-caja' }, still.slice(0, 3).map((s) => { const n = [...new Set(s.places.map((x) => pages.indexOf(x.page) + 1))]; return h('p', {}, t(n.length === 1 ? 'still' : 'still.many', { x: s.text, n: n.join(', ') })); }), h('button', { type: 'button', class: 't-btn', onclick: () => { const list = still.flatMap((s) => s.places); again(); coverAll(list); finish(); } }, t('still.cover'))) : null,
        h('p', { class: 'x-mira' }, icon('eye'), h('span', {}, t(many ? 'look' : 'look.one'), photo ? ` ${t('look.photo')}` : ''))),
      h('div', { class: 'x-saca' }, segment(t('format'), [['pdf', 'PDF'], ['jpg', t(many ? 'images' : 'image')]], format, (v) => { format = v; tellIt(); }), note, h('div', { class: 'x-botones' }, save, phone && iconButton('down', t('save'), () => give(false), { class: 'x-baja' }), h('button', { type: 'button', class: 't-btn', onclick: again }, t('again')))))));
  tellIt(); $('.barra h1').focus({ preventScroll: true });
}
const scrollTop = () => $('.x-mesa')?.scrollTop || 0;
function again() { const y = scale; tab = tab === 'find' ? 'cover' : tab; screen(); $('.x-mesa').scrollTop = y; scan(); }
async function give(share) {
  const name = t('file.name'), n = copy.pictures.length; let files;
  try {
    if (format === 'pdf') files = [new File([copy.pdf], `${name}.pdf`, { type: 'application/pdf' })];
    else { files = copy.pictures.map((b, i) => new File([b], n > 1 ? `${name}-${i + 1}.jpg` : `${name}.jpg`, { type: 'image/jpeg' }));
      if (n > 1 && !(share && n <= 10 && canShare(files))) { const { zipStore } = await import('../firmar/core/zip.js'); files = [new File([zipStore(await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))))], `${name}.zip`, { type: 'application/zip' })]; } }
    if (share && canShare(files)) { try { await navigator.share({ files }); } catch (err) { if (err.name === 'AbortError') return; throw err; } } else for (const f of files) download(f, f.name, f.type);
    saved = copy.state; toast(t('saved'));
  } catch (err) { console.error(err); toast(t('error.SAVE'), 'error'); }
}
async function privacy() { await dialog(t('privacy'), [h('p', {}, t('privacy.site')), h('p', {}, t('privacy.kept'))], [{ value: '', label: t('ok'), main: true }]); }

// ---- start -----------------------------------------------------------------------------------------------------------------------------------
let deep = 0; const free = () => app.dataset.at !== 'review' && !$('.taller dialog[open]');
addEventListener('dragenter', (e) => { if (e.dataTransfer?.types.includes('Files')) { deep++; main.classList.add('over'); } });
addEventListener('dragleave', () => { if (--deep <= 0) { deep = 0; main.classList.remove('over'); } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); deep = 0; main.classList.remove('over'); if (free()) later(e.dataTransfer?.files || []); });
addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length && free()) later(f); });
await loadTexts(new URL('./textos.json', import.meta.url));
door();
addEventListener('idioma', () => { const where = app.dataset.at; $('.taller dialog[open]')?.close(''); if (where === 'door') door(); else if (where === 'review') review(format); else { screen(); scan(); } });
