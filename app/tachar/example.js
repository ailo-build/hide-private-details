// A made-up statement of two pages to try it with: an account on both, an email and a phone on the first. Nobody's.
import { PDFDocument, StandardFonts, rgb } from '../taller/vendor/pdf-lib.js';
import { t } from '../taller/ui/texts.js';
export async function example() {
  const doc = await PDFDocument.create(), a = await doc.embedFont(StandardFonts.Helvetica), b = await doc.embedFont(StandardFonts.HelveticaBold), ink = rgb(0.13, 0.17, 0.23), soft = rgb(0.42, 0.47, 0.54), blue = rgb(0.1, 0.36, 0.62), line = rgb(0.84, 0.87, 0.9);
  const rows = [['04/03', 1, '-86.40'], ['04/06', 2, '1,250.00'], ['04/09', 3, '-42.15'], ['04/14', 4, '-310.00'], ['04/21', 5, '-18.90'], ['04/28', 6, '1,250.00']];
  for (let n = 1; n <= 2; n++) {
    const p = doc.addPage([612, 792]), say = (s, x, y, size = 11, font = a, color = ink) => p.drawText(s, { x, y, size, font, color }), rule = (y) => p.drawLine({ start: { x: 56, y }, end: { x: 556, y }, thickness: 0.8, color: line });
    p.drawRectangle({ x: 0, y: 772, width: 612, height: 20, color: blue }); say(t('example.bank'), 56, 722, 20, b, blue); say(t('example.title'), 56, 700, 11, a, soft);
    say(`${t('example.account')} 4417-2210`, 380, 722, 12, b); say(t('example.page', { n }), 380, 704, 10, a, soft); rule(684);
    if (n === 1) { say(t('example.name'), 56, 656, 12, b); say(t('example.street'), 56, 640); say('rosa.ejemplo@example.com', 56, 624); say(`${t('example.phone')} 305-555-0134`, 56, 608); }
    let y = n === 1 ? 560 : 650; say(t('example.date'), 56, y, 10, b, soft); say(t('example.what'), 130, y, 10, b, soft); say(t('example.sum'), 500, y, 10, b, soft); rule(y - 8);
    for (const [d, k, s] of n === 1 ? rows : rows.slice(0, 3)) { y -= 28; say(d, 56, y); say(t(`example.row.${k}`), 130, y); say(s, 556 - a.widthOfTextAtSize(s, 11), y); rule(y - 9); }
  }
  return new File([await doc.save()], 'example.pdf', { type: 'application/pdf' });
}
