// Puts several files in one .zip, as they are (pictures are already compressed).
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zipStore(files) {
  const parts = [], index = [];
  let at = 0;
  const record = (sign, extra) => { const b = new DataView(new ArrayBuffer(extra)); b.setUint32(0, sign, true); return b; };
  for (const { name, bytes } of files) {
    const n = new TextEncoder().encode(name), sum = crc(bytes);
    const a = record(0x04034b50, 30), c = record(0x02014b50, 46);
    for (const [v, o] of [[a, 4], [c, 6]]) { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, sum, true); v.setUint32(o + 14, bytes.length, true); v.setUint32(o + 18, bytes.length, true); v.setUint16(o + 22, n.length, true); }
    c.setUint16(4, 20, true);
    c.setUint32(42, at, true);
    parts.push(new Uint8Array(a.buffer), n, bytes);
    index.push(new Uint8Array(c.buffer), n);
    at += 30 + n.length + bytes.length;
  }
  const size = index.reduce((s, p) => s + p.length, 0), end = record(0x06054b50, 22);
  end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  const all = [...parts, ...index, new Uint8Array(end.buffer)], out = new Uint8Array(at + size + 22);
  let i = 0;
  for (const p of all) { out.set(p, i); i += p.length; }
  return out;
}
