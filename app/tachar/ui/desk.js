// The document on the table: its pages, the black boxes and the hand that draws them. One finger covers, two move the page.
import { h, $, iconButton } from '../../taller/ui/dom.js';
import { t } from '../../taller/ui/texts.js';
import { draw } from '../motor.js';
import { fromCorners, moved, resized } from '../core/covers.js';

/** @param on { change(), tap(page, i, x, y), page(i) } */
export function desk(pages, on) {
  let mode = 'cover', zoom = 1, picked = null, hand = null, two = null, shown = [], at = -1, timer = 0, dead = false, quiet = false;
  const sheets = h('div', { class: 'x-hojas' }), table = h('div', { class: 'x-mesa' }, sheets), els = [], state = pages.map(() => ({ job: null, wide: 0 }));
  pages.forEach((p, i) => {
    const el = h('section', { class: 'x-hoja', tabindex: '0', 'aria-label': t('page', { n: i + 1, m: pages.length }), 'aria-describedby': 'x-teclas', data: { i }, style: { '--r': `${p.width} / ${p.height}` } }, h('canvas', { 'aria-hidden': 'true' }), h('div', { class: 'x-marcas', 'aria-hidden': 'true' }), h('div', { class: 'x-tapas' }));
    els.push(el); sheets.append(el);
  });
  const room = () => Math.max(200, Math.min(table.clientWidth - 24, 860)), wide = () => Math.round(room() * zoom);
  function size() { sheets.style.setProperty('--w', `${wide()}px`); clearTimeout(timer); timer = setTimeout(sweep, 180); }

  // ---- painting only what is near, and not while the page flies by ----
  const near = new Set(), eye = new IntersectionObserver((all) => { for (const e of all) { const i = +e.target.dataset.i; if (e.isIntersecting) near.add(i); else { near.delete(i); drop(i); } } clearTimeout(timer); timer = setTimeout(sweep, 90); }, { root: table, rootMargin: '80% 0px' });
  function drop(i) { const s = state[i]; s.job?.stop(); s.job = null; if (s.wide) { const c = $('canvas', els[i]); c.width = c.height = 0; s.wide = 0; } }
  async function sweep() {
    if (dead) return; const w = wide() * Math.min(2.5, devicePixelRatio || 1);
    for (const i of near) {
      const s = state[i]; if (s.job || Math.abs(s.wide - w) < 2) continue;
      const job = s.job = draw(pages[i], w);
      job.done.then((c) => { if (s.job !== job || dead) { c.width = 0; return; } const to = $('canvas', els[i]); to.width = c.width; to.height = c.height; to.getContext('2d').drawImage(c, 0, 0); c.width = 0; s.wide = w; s.job = null; els[i].classList.add('x-lista'); sweep(); }, (err) => { if (s.job !== job) return; s.job = null; if (err.code !== 'STOP') { s.wide = w; console.warn(err); } });
    }
  }
  els.forEach((el) => eye.observe(el));
  const watch = new ResizeObserver(() => size()); watch.observe(table);
  function where() { const mid = table.getBoundingClientRect().top + table.clientHeight * 0.4; let i = els.findIndex((el) => el.getBoundingClientRect().bottom > mid); if (i < 0) i = els.length - 1; if (i !== at) { at = i; on.page(i); } }
  table.addEventListener('scroll', () => requestAnimationFrame(where), { passive: true });

  // ---- the boxes ----
  const css = (r) => ({ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.width * 100}%`, height: `${r.height * 100}%` });
  const put = (el, r) => { for (const [k, v] of Object.entries(css(r))) el.style.setProperty(k, v); return el; };
  function cover(i, k) {
    const c = pages[i].covers[k], sel = picked?.i === i && picked.k === k;
    const el = put(h('div', { class: `x-tapa ${sel ? 'on' : ''}`, role: 'button', tabindex: '0', data: { k }, 'aria-label': t('box', { n: k + 1, p: i + 1 }), 'aria-pressed': String(sel) }), c);
    el.addEventListener('focus', () => { if (!sel && !quiet && el.matches(':focus-visible')) pick(i, k, true); });
    if (sel) { for (const corner of ['nw', 'ne', 'sw', 'se']) el.append(h('i', { class: `x-esq x-${corner}`, data: { corner } })); el.append(iconButton('trash', t('box.remove'), (e) => { e.stopPropagation(); remove(); }, { class: `x-quita ${c.y + c.height > 0.93 ? 'x-arriba' : ''}` })); }
    return el;
  }
  function paint(i) { const list = pages[i].covers.map((_, k) => cover(i, k)), box = $('.x-tapas', els[i]), had = box.contains(document.activeElement) && document.activeElement.closest('.x-tapa')?.dataset.k; box.replaceChildren(...list); if (had) { quiet = true; (list[had] || els[i]).focus({ preventScroll: true }); quiet = false; } $('.x-marcas', els[i]).replaceChildren(...shown.filter((s) => s.i === i).flatMap((s) => s.boxes.map((b) => put(h('i', { class: s.on ? 'on' : '' }), b)))); }
  const refresh = () => pages.forEach((_, i) => paint(i));
  function pick(i, k, focus) { const was = picked; picked = i == null ? null : { i, k }; if (was) paint(was.i); if (picked) { paint(i); if (focus) $(`[data-k="${k}"]`, els[i])?.focus({ preventScroll: true }); } }
  const swap = (i, k, c) => { pages[i].covers = pages[i].covers.map((x, n) => (n === k ? c : x)); };
  function remove() { if (!picked) return; const { i, k } = picked; pages[i].covers = pages[i].covers.filter((_, n) => n !== k); picked = null; paint(i); on.change(); els[i].focus({ preventScroll: true }); }

  // ---- the hand ----
  const spot = (i, e) => { const r = els[i].getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  function drop_() { if (!hand) return; const was = hand; hand = null; if (was.before) pages[was.i].covers = was.before; if (was.i != null) paint(was.i); }
  sheets.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary || two || e.target.closest('button')) return;
    const el = e.target.closest('.x-hoja');
    if (mode === 'move') { if (e.pointerType === 'mouse') { hand = { kind: 'pan', x: e.clientX, y: e.clientY, l: table.scrollLeft, t: table.scrollTop }; table.setPointerCapture(e.pointerId); table.classList.add('x-agarra'); } return; }
    if (!el) { pick(null); return; }
    const i = +el.dataset.i, box = e.target.closest('.x-tapa'), k = box ? +box.dataset.k : -1, [x, y] = spot(i, e), before = pages[i].covers;
    hand = { i, x, y, k, cx: e.clientX, cy: e.clientY, before, first: before[k], kind: e.target.dataset.corner ? 'size' : box ? 'move' : 'draw', corner: e.target.dataset.corner, far: false };
    table.setPointerCapture(e.pointerId); e.preventDefault();
  });
  table.addEventListener('pointermove', (e) => {
    if (!hand || !e.isPrimary) return;
    if (hand.kind === 'pan') { table.scrollLeft = hand.l - (e.clientX - hand.x); table.scrollTop = hand.t - (e.clientY - hand.y); return; }
    if (!hand.far && Math.hypot(e.clientX - hand.cx, e.clientY - hand.cy) < (e.pointerType === 'mouse' ? 4 : 8)) return;
    const { i, k } = hand, [x, y] = spot(i, e);
    if (!hand.far) { hand.far = true; if (hand.kind === 'draw') { pick(null); hand.k = pages[i].covers.length; } }
    if (hand.kind === 'draw') pages[i].covers = [...hand.before, fromCorners(hand.x, hand.y, x, y)];
    else swap(i, k, hand.kind === 'size' ? resized(hand.first, hand.corner, x, y) : moved(hand.first, x - hand.x, y - hand.y));
    const el = $(`[data-k="${hand.k}"]`, els[i]); if (el) put(el, pages[i].covers[hand.k]); else paint(i);
  });
  table.addEventListener('pointerup', (e) => {
    if (!hand || !e.isPrimary) return; const was = hand; hand = null; table.classList.remove('x-agarra'); if (was.kind === 'pan') return;
    if (!was.far) { if (was.k >= 0) pick(was.i, was.k, true); else if (picked) pick(null); else { els[was.i].focus({ preventScroll: true }); on.tap(pages[was.i], was.i, was.x, was.y); } return; }
    const c = pages[was.i].covers[was.k]; if (was.kind === 'draw' && (c.width * els[was.i].clientWidth < 4 || c.height * els[was.i].clientHeight < 4)) { pages[was.i].covers = was.before; paint(was.i); return; }
    if (was.kind !== 'draw') pick(was.i, was.k, true); else paint(was.i); on.change();
  });
  table.addEventListener('pointercancel', () => { drop_(); table.classList.remove('x-agarra'); });
  const pair = (e) => { const [a, b] = e.touches; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; };
  table.addEventListener('touchstart', (e) => { if (e.touches.length !== 2) return; e.preventDefault(); drop_(); two = { ...pair(e), z: zoom }; }, { passive: false });
  table.addEventListener('touchmove', (e) => { if (!two || e.touches.length !== 2) return; e.preventDefault(); const p = pair(e); near_(two.z * (p.d / two.d), two.x2 ?? two.x, two.y2 ?? two.y); table.scrollLeft -= p.x - (two.x2 ?? two.x); table.scrollTop -= p.y - (two.y2 ?? two.y); two.x2 = p.x; two.y2 = p.y; }, { passive: false });
  for (const x of ['touchend', 'touchcancel']) table.addEventListener(x, (e) => { if (!e.touches.length) two = null; });
  table.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); near_(zoom * Math.exp(-e.deltaY / 240), e.clientX, e.clientY); }, { passive: false });
  /** Closer or farther, with the same point under the fingers. */
  function near_(z, x, y) {
    z = Math.min(6, Math.max(0.5, z)); if (Math.abs(z - zoom) < 0.001) return;
    const i = els.findIndex((el) => el.getBoundingClientRect().bottom > y), el = els[i < 0 ? els.length - 1 : i], a = el.getBoundingClientRect(), px = (x - a.left) / a.width, py = (y - a.top) / a.height;
    zoom = z; size(); const b = el.getBoundingClientRect(); table.scrollLeft += b.left + px * b.width - x; table.scrollTop += b.top + py * b.height - y;
  }

  // ---- the keys: Enter puts a box in the middle of what is seen, the arrows move it, with Shift they change its size ----
  sheets.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('button')) return; const el = e.target.closest('.x-hoja'); if (!el) return;
    const i = +el.dataset.i, box = e.target.closest('.x-tapa');
    if (!box) {
      if (e.key !== 'Enter') return; e.preventDefault(); const r = el.getBoundingClientRect(), m = table.getBoundingClientRect(), y = Math.min(0.95, Math.max(0.05, (Math.max(r.top, m.top) + Math.min(r.bottom, m.bottom)) / 2 / r.height - r.top / r.height));
      pages[i].covers = [...pages[i].covers, fromCorners(0.35, y - 0.012, 0.65, y + 0.012)]; pick(i, pages[i].covers.length - 1, true); on.change(); return;
    }
    const k = +box.dataset.k, way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); picked = { i, k }; return remove(); }
    if (e.key === 'Escape') { e.preventDefault(); pick(null); el.focus({ preventScroll: true }); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i, k, true); return; }
    if (!way) return; e.preventDefault(); const c = pages[i].covers[k], dx = way[0] * 0.006, dy = (way[1] * 0.006 * pages[i].width) / pages[i].height;
    swap(i, k, e.shiftKey ? resized(c, 'se', c.x + c.width + dx, c.y + c.height + dy) : moved(c, dx, dy)); put(box, pages[i].covers[k]); clearTimeout(box.late); box.late = setTimeout(on.change, 400);
  });

  const see = (i, b) => { const m = table.getBoundingClientRect(), r = els[i].getBoundingClientRect(); table.scrollTo({ top: table.scrollTop + r.top - m.top + (b ? (b.y + b.height / 2) * r.height - m.height / 2 : -12), left: b ? table.scrollLeft + r.left - m.left + (b.x + b.width / 2) * r.width - m.width / 2 : table.scrollLeft, behavior: 'smooth' }); };
  size(); refresh();
  return {
    el: table, refresh, see, sweep, at: () => Math.max(0, at), zoom: (k) => { const m = table.getBoundingClientRect(); near_(zoom * k, m.left + m.width / 2, m.top + m.height / 2); },
    mode(m) { mode = m; table.dataset.modo = m; if (m === 'move') pick(null); }, drop: () => pick(null),
    /** Places to point at, not covered yet: [{ i, boxes, on }]. */
    show(list) { shown = list; refresh(); },
    end() { dead = true; clearTimeout(timer); eye.disconnect(); watch.disconnect(); state.forEach((_, i) => drop(i)); },
  };
}
