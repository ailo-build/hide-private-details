// The black boxes of each page: { x, y, width, height } from 0 to 1 of the page as it is seen, so turning or zooming never moves them.
export const LEAST = 0.004;
const lim = (v, a, b) => Math.min(b, Math.max(a, v));
/** From two corners, in any order and even outside the page. */
export function fromCorners(ax, ay, bx, by) { const x = lim(Math.min(ax, bx), 0, 1), y = lim(Math.min(ay, by), 0, 1); return { x, y, width: lim(Math.max(ax, bx), 0, 1) - x, height: lim(Math.max(ay, by), 0, 1) - y }; }
export const moved = (c, dx, dy) => ({ ...c, x: lim(c.x + dx, 0, 1 - c.width), y: lim(c.y + dy, 0, 1 - c.height) });
/** By one of its corners: 'nw', 'ne', 'sw', 'se'. The opposite one stays. */
export function resized(c, corner, x, y) { const ax = corner[1] === 'w' ? c.x + c.width : c.x, ay = corner[0] === 'n' ? c.y + c.height : c.y, r = fromCorners(ax, ay, x, y); return { ...r, width: Math.max(LEAST, r.width), height: Math.max(LEAST, r.height) }; }
export const same = (a, b) => Math.abs(a.x - b.x) < 0.002 && Math.abs(a.y - b.y) < 0.002 && Math.abs(a.width - b.width) < 0.004 && Math.abs(a.height - b.height) < 0.004;
/** Whole dots, always outwards: half a dot left out would let the edge of a letter through. */
export function dots(c, W, H) { const x = Math.max(0, Math.floor(c.x * W)), y = Math.max(0, Math.floor(c.y * H)); return { x, y, w: Math.min(W, Math.ceil((c.x + c.width) * W)) - x, h: Math.min(H, Math.ceil((c.y + c.height) * H)) - y }; }

/** Undo and redo over the whole document: what is kept is each page's list, which is never changed in place. */
export function history(pages) {
  let undo = [], redo = [], shot = pages.map((p) => p.covers);
  const take = () => pages.map((p) => p.covers), put = (s) => { pages.forEach((p, i) => { p.covers = s[i] ?? p.covers; }); shot = take(); };
  return {
    /** After a change. */
    mark() { undo.push(shot); if (undo.length > 200) undo.shift(); redo = []; shot = take(); },
    undo() { if (!undo.length) return false; redo.push(shot); put(undo.pop()); return true; },
    redo() { if (!redo.length) return false; undo.push(shot); put(redo.pop()); return true; },
    /** New pages came in: they aren't something to undo. */
    grown() { shot = take(); }, can: () => [undo.length > 0, redo.length > 0],
  };
}
