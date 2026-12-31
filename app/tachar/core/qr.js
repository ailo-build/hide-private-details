// QR codes on a page, by the three square eyes in their corners: dark, light, dark, light, dark in 1:1:3:1:1. It doesn't read them.
/** @param d the dots (RGBA) @returns [{ x, y, width, height }] from 0 to 1, with a little air */
export function findCodes(d, W, H) {
  const dark = new Uint8Array(W * H), B = 24, bw = Math.ceil(W / B), bh = Math.ceil(H / B), lo = new Uint8Array(bw * bh).fill(255), hi = new Uint8Array(bw * bh), g = new Uint8Array(W * H);
  for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 151 + d[i * 4 + 2] * 28) >> 8;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = ((y / B) | 0) * bw + ((x / B) | 0), v = g[y * W + x]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  // Each zone with its own light, so a photo with a shadow works too.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const cx = (x / B) | 0, cy = (y / B) | 0; let a = 255, b = 0;
    for (let j = Math.max(0, cy - 1); j <= Math.min(bh - 1, cy + 1); j++) for (let i = Math.max(0, cx - 1); i <= Math.min(bw - 1, cx + 1); i++) { const k = j * bw + i; if (lo[k] < a) a = lo[k]; if (hi[k] > b) b = hi[k]; }
    dark[y * W + x] = b - a > 60 && g[y * W + x] < (a + b) / 2 ? 1 : 0;
  }
  const eye = (r) => { const u = (r[0] + r[1] + r[2] + r[3] + r[4]) / 7; return u >= 1 && [1, 1, 3, 1, 1].every((n, i) => Math.abs(r[i] - n * u) <= Math.max(1, n * u * 0.5)); };
  /** From a dark dot in the middle, the same five stripes along another way. Gives the middle and the size, or null. */
  const across = (x, y, dx, dy) => {
    const run = (sx, sy) => { const r = [0, 0, 0]; let k = 0, px = x, py = y; while (px >= 0 && py >= 0 && px < W && py < H) { const is = dark[py * W + px]; if (is !== (k % 2 ? 0 : 1)) { k++; if (k > 2) break; } r[k]++; px += sx; py += sy; } return k >= 2 ? r : null; };
    const a = run(-dx, -dy), b = run(dx, dy); if (!a || !b) return null;
    const r = [a[2], a[1], a[0] + b[0] - 1, b[1], b[2]]; return eye(r) ? { off: (b[0] - a[0]) / 2, size: r.reduce((n, v) => n + v, 0) } : null;
  };
  const eyes = [];
  for (let y = 0; y < H; y += 1) {
    const r = [0, 0, 0, 0, 0]; let was = 0, n = 0;
    const seen = (x) => {
      if (!was || !eye(r)) return;
      let cx = Math.round(x - r[4] - r[3] - r[2] / 2); const v = across(cx, y, 0, 1); if (!v) return;
      const cy = Math.round(y + v.off), h = across(cx, cy, 1, 0); if (!h || h.size > v.size * 1.6 || v.size > h.size * 1.6) return;
      cx = Math.round(cx + h.off); const size = (v.size + h.size) / 2, near = eyes.find((e) => Math.hypot(e.x - cx, e.y - cy) < size * 0.4);
      if (near) { near.x = (near.x * near.n + cx) / (near.n + 1); near.y = (near.y * near.n + cy) / (near.n + 1); near.size = (near.size * near.n + size) / (near.n + 1); near.n++; } else eyes.push({ x: cx, y: cy, size, n: 1 });
    };
    for (let x = 0; x <= W; x++) { const is = x < W ? dark[y * W + x] : 2; if (is === was) { n++; continue; } r.shift(); r.push(n); seen(x); was = is; n = 1; }
  }
  const good = eyes.filter((e) => e.n > 1).slice(0, 60), used = new Set(), out = [];
  for (const a of good) for (const b of good) for (const c of good) {
    if (a === b || a === c || b === c || used.has(a) || used.has(b) || used.has(c)) continue;
    const s = (a.size + b.size + c.size) / 3; if ([a, b, c].some((e) => Math.abs(e.size - s) > s * 0.35)) continue;
    const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - a.x, vy = c.y - a.y, u = Math.hypot(ux, uy), v = Math.hypot(vx, vy);
    if (u < s * 1.6 || u > s * 26 || Math.abs(u - v) > u * 0.2 || ux * vy - uy * vx <= 0 || Math.abs(ux * vx + uy * vy) > u * v * 0.2) continue;
    // The eyes' middles are half an eye inside the code.
    const k = (s * 0.72) / u, at = (p, q) => [a.x + ux * p + vx * q, a.y + uy * p + vy * q], C = [at(-k, -k), at(1 + k, -k), at(-k, 1 + k), at(1 + k, 1 + k)], X = C.map((p) => p[0]), Y = C.map((p) => p[1]);
    const x = Math.max(0, Math.min(...X)), y = Math.max(0, Math.min(...Y)); out.push({ x: x / W, y: y / H, width: (Math.min(W, Math.max(...X)) - x) / W, height: (Math.min(H, Math.max(...Y)) - y) / H });
    used.add(a).add(b).add(c);
  }
  return out;
}
