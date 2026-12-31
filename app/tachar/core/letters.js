// Where every letter of a PDF page is. pdf.js says how wide a line of text is, not where each letter sits, and covering «2210»
// needs its four digits exactly. So the page's own drawing orders are walked here, adding up each letter as it is drawn: the
// text of the page and what is written in the boxes of its form.
// Out: { list: [{ s, x, y, w, h, em, dir }] } with the box from 0 to 1 of the page as it is seen, in the order it is drawn.
const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const PLAIN = { font: null, size: 0, way: 1, char: 0, word: 0, wide: 1, rise: 0, lead: 0 };
const between = (v, a, b) => Math.min(b, Math.max(a, v));

/** The names of the fonts it asks for, so whoever calls can wait for them. */
export const fontsOf = ({ fnArray, argsArray }, OPS) => [...new Set(fnArray.flatMap((fn, i) => (fn === OPS.setFont ? [argsArray[i][0]] : fn === OPS.setGState ? argsArray[i][0].filter(([k]) => k === 'Font').map(([, v]) => v[0]) : [])))];

/** @param view { transform, width, height } of the page as it is seen, at any scale. @param font (name) => what pdf.js knows of it. */
export function lettersOf({ fnArray, argsArray }, OPS, view, font) {
  const list = [], stack = []; let m = view.transform, s = { ...PLAIN }, tm = [1, 0, 0, 1, 0, 0], x = 0, y = 0, lx = 0, ly = 0;
  const push = () => stack.push([m, s]), pop = () => { const was = stack.pop(); if (was) { m = was[0]; s = was[1]; } }, set = (more) => { s = { ...s, ...more }; };
  const setFont = ([name, size]) => set({ font: font(name), size: Math.abs(size), way: size < 0 ? -1 : 1 });
  const move = (dx, dy) => { x = lx += dx; y = ly += dy; };
  const show = (glyphs) => {
    const f = s.font; if (!f || !s.size) return;
    const fm = f.fontMatrix || [0.001, 0, 0, 0.001, 0, 0], tall = !!f.vertical && !f.isType3Font;
    // What the font says of its height is often zero or wild: accents and tails fit between these.
    let up = between(Math.abs(f.ascent) || 0.9, 0.8, 1), down = between(Math.abs(f.descent) || 0.24, 0.2, 0.3), tallest = 1;
    // A font made of drawings has its own scale: its height is in its own box, or a guess from its widest letter.
    if (f.isType3Font) { const k = fm[3] || Math.abs(fm[0]), [a, b] = [(f.bbox?.[1] || 0) * k, (f.bbox?.[3] || 0) * k].sort((p, q) => p - q), most = Math.max(0, ...glyphs.map((g) => (g?.width ? Math.abs(g.width * fm[0]) : 0))) * 1.7; up = b > 0 ? b : most || 1; down = b > 0 ? Math.max(0, -a) : up * 0.25; tallest = (up + down) / 1.2; }
    const at = mul(mul(m, tm), [s.way * s.wide, 0, 0, 1, x, y + s.rise]); let far = 0;
    for (const g of glyphs) {
      if (typeof g === 'number') { far += ((tall ? 1 : -1) * g * s.size) / 1000; continue; }
      if (!g) continue;
      const wide = (g.vmetric && tall ? g.vmetric[0] : g.width) * s.size * fm[0], extra = (g.isSpace ? s.word : 0) + s.char;
      if (g.unicode) {
        const box = tall ? [-s.size / 2, far - s.size, s.size / 2, far] : [far, -down * s.size, far + wide, up * s.size];
        const to = (a, b) => [at[0] * a + at[2] * b + at[4], at[1] * a + at[3] * b + at[5]], c = [to(box[0], box[1]), to(box[2], box[1]), to(box[0], box[3]), to(box[2], box[3])];
        const X = c.map((p) => p[0]), Y = c.map((p) => p[1]), l = Math.min(...X), t = Math.min(...Y), base = to(0, 0), next = to(1, 0), em = Math.hypot(at[2], at[3]) * s.size * tallest;
        if (Number.isFinite(l + t) && em > 0) {
          const turn = ((Math.round(Math.atan2(next[1] - base[1], next[0] - base[0]) / (Math.PI / 2)) % 4) + 4) % 4, foot = tall ? to(0, far) : to(far, 0);
          // The part of it that can be read, as a corner and two sides: whoever checks a box looks for this under it.
          const ink = tall ? [-s.size * 0.4, far - s.size * 0.9, s.size * 0.4, far - s.size * 0.1] : [far + wide * 0.12, 0, far + wide * 0.88, Math.min(0.66 * tallest, up * 0.8) * s.size], o = to(ink[0], ink[1]), r = to(ink[2], ink[1]), u = to(ink[0], ink[3]);
          list.push({ ink: [o[0] / view.width, o[1] / view.height, (r[0] - o[0]) / view.width, (r[1] - o[1]) / view.height, (u[0] - o[0]) / view.width, (u[1] - o[1]) / view.height], s: g.unicode, x: l / view.width, y: t / view.height, w: (Math.max(...X) - l) / view.width, h: (Math.max(...Y) - t) / view.height, em, dir: tall ? 4 : turn, fx: foot[0], fy: foot[1], adv: Math.hypot(at[0], at[1]) * Math.abs(wide) });
        }
      }
      far += tall ? wide - extra * s.way : wide + extra * s.way;
    }
    if (tall) y -= far; else x += far * s.wide * s.way;
  };
  for (let i = 0; i < fnArray.length; i++) {
    const a = argsArray[i];
    switch (fnArray[i]) {
      case OPS.save: push(); break;
      case OPS.restore: pop(); break;
      case OPS.transform: m = mul(m, a); break;
      case OPS.paintFormXObjectBegin: push(); if (a[0]) m = mul(m, a[0]); break;
      case OPS.paintFormXObjectEnd: pop(); break;
      case OPS.beginAnnotation: push(); s = { ...PLAIN }; m = view.transform; if (a[2]) m = mul(m, a[2]); if (a[3]) m = mul(m, a[3]); break;
      case OPS.endAnnotation: pop(); break;
      case OPS.beginText: tm = [1, 0, 0, 1, 0, 0]; x = y = lx = ly = 0; break;
      case OPS.setTextMatrix: tm = a.length === 1 ? [...a[0]] : [...a]; x = y = lx = ly = 0; break;
      case OPS.moveText: move(a[0], a[1]); break;
      case OPS.setLeading: set({ lead: -a[0] }); break;
      case OPS.setLeadingMoveText: set({ lead: a[1] }); move(a[0], a[1]); break;
      case OPS.nextLine: move(0, s.lead); break;
      case OPS.setCharSpacing: set({ char: a[0] }); break;
      case OPS.setWordSpacing: set({ word: a[0] }); break;
      case OPS.setHScale: set({ wide: a[0] / 100 }); break;
      case OPS.setTextRise: set({ rise: a[0] }); break;
      case OPS.setFont: setFont(a); break;
      case OPS.setGState: for (const [k, v] of a[0]) if (k === 'Font') setFont(v); break;
      case OPS.showText: show(a[0]); break;
      case OPS.showSpacedText: show(a[0]); break;
      case OPS.nextLineShowText: move(0, s.lead); show(a[0]); break;
      case OPS.nextLineSetSpacingShowText: set({ word: a[0], char: a[1] }); move(0, s.lead); show(a[2]); break;
    }
  }
  return list;
}

/** The same letters as a person reads them: { lines: [[letter…]], words: [[letter…]] }. A letter drawn twice to look bold counts once. */
export function readLines(list) {
  const lines = [], words = [];
  for (const dir of [0, 1, 2, 3, 4]) {
    // Along the line and across it, whichever way the text runs.
    const side = dir % 2 === 0 && dir < 4, sign = dir === 1 || dir === 0 || dir === 4 ? 1 : -1;
    const all = list.filter((l) => l.dir === dir).map((l) => ({ l, u: (side ? l.fx : l.fy) * sign, v: side ? l.fy : l.fx })).sort((a, b) => a.v - b.v || a.u - b.u), rows = [];
    for (const p of all) {
      // Bigger letters on the same line sit on the same foot; a small one a bit above or below belongs too.
      let row = null; for (let i = rows.length - 1; i >= 0 && i > rows.length - 8; i--) if (Math.abs(rows[i].v - p.v) < Math.min(rows[i].em, p.l.em) * 0.35) { row = rows[i]; break; }
      if (row) { row.items.push(p); row.em = Math.max(row.em, p.l.em); } else rows.push({ v: p.v, em: p.l.em, items: [p] });
    }
    for (const row of rows) {
      const line = []; let word = [], last = null; const close = () => { if (word.length) words.push(word); word = []; };
      for (const p of row.items.sort((a, b) => a.u - b.u)) {
        if (last && last.l.s === p.l.s && Math.abs(last.u - p.u) < p.l.em * 0.12 && p.l.s.trim()) { last.l.twin = [...(last.l.twin || []), p.l]; continue; }
        const gap = last ? p.u - (last.u + last.l.adv) : 0;
        if (!p.l.s.trim()) { close(); p.l.gap = gap / p.l.em; line.push(p.l); last = p; continue; }
        if (gap > p.l.em * 0.22) close();
        p.l.gap = gap / p.l.em; word.push(p.l); line.push(p.l); last = p;
      }
      close(); if (line.some((l) => l.s.trim())) lines.push(line);
    }
  }
  return { lines, words };
}
