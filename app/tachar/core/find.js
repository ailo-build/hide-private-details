// Finding on a page what someone wants covered: the words they type, and what usually is private. It only finds: covering is up to them.
const MARKS = /[\p{M}\p{Cf}]/gu, JOINS = /[\s\p{Pd}\u2212\u00ad\u2043]/u;
/** As it is compared: no capitals, accents, spaces or hyphens. */
export const fold = (s) => [...s.normalize('NFKD').replace(MARKS, '').toLowerCase()].filter((c) => !JOINS.test(c)).join('');
const bare = (s) => s.replace(/[^\p{L}\p{N}]/gu, ''), digits = (s) => s.replace(/\D/g, '');
/** A number is the same one with or without its dots, slashes and brackets. */
const loose = (q) => digits(q).length >= 5 && digits(q).length >= bare(q).length * 0.6;

/** The box around some letters of one line, with a little air so nothing shows at its edges. */
export function boxOf(letters, view) {
  const all = letters.flatMap((l) => [l, ...(l.twin || [])]), em = Math.max(...all.map((l) => l.em)), ax = (em * 0.09) / view.width, ay = (em * 0.05) / view.height;
  const x = Math.min(...all.map((l) => l.x)) - ax, y = Math.min(...all.map((l) => l.y)) - ay, r = Math.max(...all.map((l) => l.x + l.w)) + ax, b = Math.max(...all.map((l) => l.y + l.h)) + ay;
  const X = Math.max(0, x), Y = Math.max(0, y); return { x: X, y: Y, width: Math.min(1, r) - X, height: Math.min(1, b) - Y };
}
/** One box per line it takes up. */
function boxes(letters, lineOf, view) { const by = new Map(); for (const l of letters) { const k = lineOf.get(l) ?? l; by.set(k, [...(by.get(k) || []), l]); } return [...by.values()].map((g) => boxOf(g, view)); }

const LIVE = /[\p{L}\p{N}]/u;
function edges(page, hit) {
  const a = page.wordOf.get(hit[0]), b = page.wordOf.get(hit.at(-1)); if (a === b) return true;
  const i = a.indexOf(hit[0]), j = b.indexOf(hit.at(-1)); return !LIVE.test(a[i - 1]?.s || '') && !LIVE.test(b[j + 1]?.s || '');
}
/** Every place where the page says it: [{ text, before, after, boxes, letters }]. `page` comes from prepare(). */
export function search(page, query) {
  let q = fold(query); if (!q) return [];
  const free = loose(q); if (free) q = bare(q); if (!q) return [];
  const out = [];
  for (const order of [page.read, page.drawn]) {
    let text = ''; const who = [];
    for (const [i, l] of order.entries()) for (const c of fold(l.s)) if (!free || bare(c)) { text += c; for (let k = 0; k < c.length; k++) who.push(i); }
    for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + 1)) {
      const a = who[i], b = who[i + q.length - 1], hit = order.slice(a, b + 1).filter((l) => l.s.trim());
      // Two columns side by side aren't one word: a wide gap in the middle cuts it, except where the line ends.
      if (hit.some((l, k) => k && page.lineOf.get(l) === page.lineOf.get(hit[k - 1]) && l.gap > 2.5)) continue;
      // «ana» isn't in «pan amor»: words only join when the match begins and ends where they do. In a number, anywhere.
      if (!/\d/.test(q) && !edges(page, hit)) continue;
      if (out.some((o) => o.letters.some((l) => hit.includes(l)) && (o.letters.length <= hit.length || hit.every((l) => o.letters.includes(l))))) continue;
      out.push(place(page, hit));
    }
  }
  return out.sort((a, b) => a.boxes[0].y - b.boxes[0].y || a.boxes[0].x - b.boxes[0].x);
}
/** Some letters of the page as a place that can be shown and covered. */
export function place(page, letters) {
  const line = page.lineOf.get(letters[0]), end = page.lineOf.get(letters.at(-1)), say = (ls) => ls.map((l) => (l.gap > 0.22 ? ' ' : '') + l.s).join('').replace(/\s+/g, ' ');
  const whole = page.lines.filter((x) => letters.some((q) => page.lineOf.get(q) === x)).map((x) => { const mine = letters.filter((q) => page.lineOf.get(q) === x), at = mine.map((q) => x.indexOf(q)); return say(x.slice(Math.min(...at), Math.max(...at) + 1)).trim(); }).join(' ');
  // Its neighbors, up to the next column.
  const l = line.slice(0, line.indexOf(letters[0]) + 1), r = end.slice(end.indexOf(letters.at(-1)) + 1), cut = l.findLastIndex((x) => x.gap > 2.5), stop = r.findIndex((x) => x.gap > 2.5);
  return { letters, text: whole, before: `${say(l.slice(Math.max(0, cut), -1))}${letters[0].gap > 0.22 ? ' ' : ''}`.slice(-28).trimStart(), after: say(stop < 0 ? r : r.slice(0, stop)).slice(0, 28).trimEnd(), boxes: boxes(letters, page.lineOf, page.view) };
}
/** The letters of a page, ready to be searched. */
export function prepare(list, { lines, words }, view) {
  const lineOf = new Map(); for (const line of lines) for (const l of line) lineOf.set(l, line);
  const wordOf = new Map(); for (const w of words) for (const l of w) wordOf.set(l, w);
  return { view, lines, words, lineOf, wordOf, read: lines.flat(), drawn: list.filter((l) => lineOf.has(l)) };
}
/** The word under a finger, or null. x and y from 0 to 1. */
export function wordAt(page, x, y, reach = 0) {
  let best = null, far = Infinity;
  for (const w of page.words) { const b = boxOf(w, page.view), dx = Math.max(b.x - x, 0, x - b.x - b.width) * page.view.width, dy = Math.max(b.y - y, 0, y - b.y - b.height) * page.view.height, d = Math.hypot(dx, dy); if (d <= reach && d < far) { far = d; best = w; } }
  return best && place(page, best);
}

const MONTH = 'ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|apr|aug|dec';
const DATE = new RegExp(`^(\\d{1,2}[-/. ]\\d{1,2}[-/. ](\\d{4}|\\d{2})|(19|20)\\d{2}[-/. ]?\\d{1,2}[-/. ]?\\d{1,2}|(19|20)\\d{2} ?[-/] ?(19|20)\\d{2}|\\d{1,2}[- ](${MONTH})[a-z]*[- ]\\d{2,4})$`, 'i');
const MONEY = /^\d{1,3}([.,]\d{3})+([.,]\d{1,2})?$|^\d+[.,]\d{1,2}$/;
const KINDS = [
  ['email', /[\p{L}\p{N}._%+'-]+ ?@ ?[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu],
  // An IBAN, a tax or personal id: capitals and digits together.
  ['number', /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b|\b(?=(?:[A-Z]*\d){5})(?=\d*[A-Z])[A-Z0-9]{8,24}\b/g],
  // The bank already hid a part: the end of the account is still there.
  ['number', /(?:[*•·xX#]{2,}[ -]?)+\d{2,}/g],
  ['digits', /(?<![\p{L}\p{N}.,$€£])(?:\+ ?|\()?\d(?:[\d ()./-]*\d)?(?![\p{L}\p{N}]|[.,]\d)/gu],
];
function phone(s, n, before) {
  if (/^\+/.test(s) && n >= 8 && n <= 15) return true;
  if (/(tel[eé]?fono|tel|phone|cel|m[oó]vil|mobile|whats ?app|fax|call|ll[aá]m[ae])(?:\W+\p{L}{1,3})?\W{0,12}$/iu.test(before) && n >= 7 && n <= 15) return true;
  return (/^\(\d{2,4}\)/.test(s) && n >= 7 && n <= 12) || /^\d{3}[-. ]\d{3}[-. ]\d{4}$/.test(s) || /^1[-. ]\d{3}[-. ]\d{3}[-. ]\d{4}$/.test(s);
}
/** What usually is private on a page: [{ kind: 'number' | 'email' | 'phone', key, text, boxes… }]. */
export function suggest(page) {
  const out = [];
  for (const line of page.lines) {
    let text = ''; const who = [];
    for (const l of line) { const s = (l.gap > 0.22 && !/\s$/.test(text) ? (l.gap > 2.5 ? '\t' : ' ') : '') + l.s.normalize('NFKC').replace(/[\p{Pd}\u2212]/gu, '-').replace(/[^\S\t]/gu, ' '); for (let i = 0; i < s.length; i++) who.push(l); text += s; }
    const taken = [];
    for (const [kind, rule] of KINDS) for (const m of text.matchAll(rule)) {
      let s = m[0], k = kind; const at = m.index;
      if (taken.some(([a, b]) => at < b && at + s.length > a)) continue;
      if (kind === 'digits') {
        const n = digits(s).length; if (n < 6 || DATE.test(s) || MONEY.test(s)) continue;
        // Several short things in a row (a date and an hour, a table of small numbers) aren't one long number.
        const parts = s.split(/[ ./()-]+/).filter(Boolean); if (parts.length > 2 && parts.every((p) => p.length < 3)) continue;
        if (/^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/.test(s) || (/ /.test(s) && parts.some((p) => p.length < 2) && !/^\+|\(/.test(s))) continue;
        k = phone(s, n, text.slice(0, at)) ? 'phone' : 'number';
      }
      taken.push([at, at + s.length]);
      const letters = [...new Set(who.slice(at, at + s.length))].filter((l) => l.s.trim());
      if (letters.length) out.push({ kind: k, key: `${k}:${k === 'email' ? fold(s) : bare(fold(s))}`, ...place(page, letters) });
    }
  }
  return out;
}
const STEPS = [0, 0.25, 0.5, 0.75, 1];
/** Is all that can be read of a letter under the boxes, even between two of them? */
const hidden = ({ ink: [x, y, rx, ry, ux, uy] }, covers) => STEPS.every((a) => STEPS.every((b) => { const px = x + rx * a + ux * b, py = y + ry * a + uy * b; return covers.some((c) => px >= c.x && px <= c.x + c.width && py >= c.y && py <= c.y + c.height); }));
/** Every letter of it, whole: with one left out, it is still there. */
export const isCovered = (place, covers) => covers.length > 0 && place.letters.every((l) => hidden(l, covers) && (l.twin || []).every((t) => hidden(t, covers)));
/** Some of its letters are covered and others can be read. */
export const isHalf = (place, covers) => covers.length > 0 && !isCovered(place, covers) && place.letters.some((l) => hidden(l, covers));
