// The copy: every page is a picture with the black already in it, in a new file that has nothing else. No text under the boxes, no
// comments, no attachments, no form, no author and no dates, because none of that is ever copied.
import { PDFDocument } from '../../taller/vendor/pdf-lib.js';
import { dots } from './covers.js';

/** @param pictures [{ jpg: Uint8Array, width, height }] with the size of each page in points, as it is seen. */
export async function pdfOf(pictures) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  for (const p of pictures) { const im = await doc.embedJpg(p.jpg), page = doc.addPage([p.width, p.height]); page.drawImage(im, { x: 0, y: 0, width: p.width, height: p.height }); }
  return doc.save({ addDefaultPage: false });
}
/** Paints the boxes on a page's dots: solid, whole dots, before anything is saved. */
export function blacken(ctx, covers, W, H) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = '#000000'; for (const c of covers) { const r = dots(c, W, H); ctx.fillRect(r.x, r.y, r.w, r.h); } }
/** Is every box really black in these dots (RGBA)? Its very edge is left out: a JPG blurs it by a dot or two. */
export function isBlack(d, W, H, covers) {
  for (const c of covers) {
    const r = dots(c, W, H), e = Math.min(3, Math.floor((Math.min(r.w, r.h) - 1) / 2));
    for (let y = r.y + e; y < r.y + r.h - e; y++) for (let x = r.x + e; x < r.x + r.w - e; x++) { const i = (y * W + x) * 4; if (d[i] > 40 || d[i + 1] > 40 || d[i + 2] > 40) return false; }
  }
  return true;
}
/** What a finished PDF still carries besides its pictures. `pdf` is the copy, opened again. Returns '' or what was found and where. */
export async function leftovers(pdf, pages) {
  if (pdf.numPages !== pages.length) return { what: 'pages', page: 1 };
  const { info, metadata } = await pdf.getMetadata();
  if (metadata || ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate', 'Custom'].some((k) => info?.[k])) return { what: 'info', page: 1 };
  if (await pdf.getAttachments() || await pdf.getFieldObjects() || await pdf.getOutline()) return { what: 'extras', page: 1 };
  return null;
}
