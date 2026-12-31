// The panel that finds: what they type, shown place by place before covering it, and what usually is private.
import { h, $ } from '../../taller/ui/dom.js';
import { icon } from '../../taller/ui/icons.js';
import { t } from '../../taller/ui/texts.js';
import { search } from '../core/find.js';
import { covered, readAll } from '../motor.js';
import { mark } from './marks.js';

const ORDER = ['number', 'email', 'phone', 'code'];
/** @param on { cover(list of { page, place }), show(places), see(i, box), asked(text) } */
export function finder(pages, on) {
  let query = '', hits = null, round = 0, reading = 0, dead = false;
  const input = h('input', { type: 'search', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '80', 'aria-label': t('find.label'), placeholder: t('find.label') });
  const list = h('div', { class: 'x-lista-sitios' }), form = h('form', { class: 'x-busca' }, input, h('button', { type: 'submit', class: 't-btn' }, t('find.go'))), el = h('div', { class: 'x-hallar' }, form, list);
  form.addEventListener('submit', (e) => { e.preventDefault(); input.blur(); look(input.value); });
  input.addEventListener('input', () => { if (!input.value.trim() && hits) { query = ''; hits = null; draw(); } });
  const many = (n) => t(n === 1 ? 'place' : 'places', { n });
  async function look(text) {
    query = text.trim(); const mine = ++round; hits = null; if (!query) return draw();
    list.replaceChildren(h('p', { class: 'soft small', role: 'status' }, t('reading', { a: 1, b: pages.length })));
    if (!(await readAll(pages, (a) => { const p = $('[role=status]', list); if (p) p.textContent = t('reading', { a, b: pages.length }); }, () => !dead && mine === round))) return;
    hits = pages.flatMap((page, i) => (page.text ? search(page.text, query).map((place) => ({ page, i, place, on: true })) : [])); on.asked(query); draw(); const first = hits.find((x) => !covered(x.page, x.place)); if (first) on.see(first.i, first.place.boxes[0]);
  }
  const blind = () => { const n = pages.map((p, i) => (p.wordless ? i + 1 : 0)).filter(Boolean); return n.length ? h('p', { class: 'small x-ojo' }, n.length === pages.length ? t('blind.all') : n.length === 1 ? t('blind.one', { n: n[0] }) : t('blind', { x: n.slice(0, 8).join(', ') + (n.length > 8 ? '…' : '') })) : null; };
  function marks() { on.show((hits || groups().flatMap((g) => g.places)).filter((x) => !covered(x.page, x.place)).map((x) => ({ i: x.i, boxes: x.place.boxes, on: x.on !== false }))); }
  function groups() { const by = new Map(); pages.forEach((page, i) => { for (const place of page.found || []) { const g = by.get(place.key) || { kind: place.kind, text: place.text, places: [] }; g.places.push({ page, i, place }); by.set(place.key, g); } }); return [...by.values()].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.places.length - a.places.length); }
  function draw() {
    if (dead) return; const focus = document.activeElement?.closest?.('.x-lista-sitios') && document.activeElement.dataset.f;
    list.replaceChildren(...(query && hits ? results() : ideas()).filter(Boolean)); marks(); if (focus) $(`[data-f="${CSS.escape(focus)}"]`, list)?.focus({ preventScroll: true });
  }
  function results() {
    if (!hits.length) return [h('p', { role: 'status' }, t('none', { x: query })), blind(), !blind() && h('p', { class: 'small soft' }, t('none.tip'))];
    const free = hits.filter((x) => !covered(x.page, x.place)), chosen = () => free.filter((x) => x.on);
    const go = h('button', { type: 'button', class: 't-btn main', data: { f: 'go' }, onclick: () => { on.cover(chosen()); draw(); } }), name = () => { const n = chosen().length; go.textContent = n === 1 ? t('cover.one') : t('cover.n', { n }); go.disabled = !n; }; name();
    return [h('div', { class: 'x-cuantos' }, h('p', { role: 'status' }, many(hits.length)), free.length ? go : h('span', { class: 'x-ya' }, mark('check'), t('done.covered'))),
      h('ul', {}, hits.map((x, n) => { const done = !free.includes(x); return h('li', {}, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: done || x.on, disabled: done, data: { f: `h${n}` }, onchange: (e) => { x.on = e.target.checked; name(); marks(); on.see(x.i, x.place.boxes[0]); } }), h('span', {}, h('small', {}, t('page.short', { n: x.i + 1 })), h('span', { class: 'x-frase' }, x.place.before, h('b', {}, x.place.text), x.place.after)))); })), blind()];
  }
  function ideas() {
    const all = groups(), wait = reading && reading <= pages.length;
    return [wait ? h('p', { class: 'soft small', role: 'status' }, t('reading', { a: reading, b: pages.length })) : null,
      all.length ? h('h2', {}, t('ideas')) : !wait && h('p', { class: 'soft' }, t('ideas.none')),
      all.length ? h('ul', {}, all.slice(0, 60).map((g) => {
        const free = g.places.filter((x) => !covered(x.page, x.place)), name = g.text || t('kind.code');
        return h('li', { class: 'x-idea' }, h('button', { type: 'button', class: 'x-ver', data: { f: `v${g.kind}${g.text}` }, onclick: () => { const x = free[0] || g.places[0]; on.see(x.i, x.place.boxes[0]); } }, h('b', {}, name), h('small', {}, g.text ? `${t(`kind.${g.kind}`)} · ${many(g.places.length)}` : many(g.places.length))),
          free.length ? h('button', { type: 'button', class: 't-btn', data: { f: `c${g.kind}${g.text}` }, 'aria-label': t('cover.this', { x: name }), onclick: () => { on.cover(free); draw(); } }, t('cover')) : h('span', { class: 'x-ya' }, mark('check'), t('done.covered')));
      })) : null, blind(), !wait && h('p', { class: 'small x-ojo' }, icon('eye'), t('ideas.careful'))];
  }
  draw();
  return { el, draw, focus: () => input.focus({ preventScroll: true }), step(n) { reading = n; if (!query) draw(); }, look: (s) => { input.value = s; return look(s); }, end() { dead = true; } };
}
