// يرسم تقرير المشرف كصورة، بنفس محتوى نسخة الأندرويد.
import {
  SIZES, cash, dayName, formatMoney, fullDay, monthName, repName, sales, statusText, sumCash, timeText, totals,
} from './logic.js';

const FONT = '-apple-system, "SF Arabic", "Geeza Pro", system-ui, "Noto Sans Arabic", sans-serif';
const W = 400;
const PURPLE = '181,155,255';
const GREEN = '79,227,154';

const loadImage = (src) => new Promise((ok, fail) => {
  const image = new Image();
  image.onload = () => ok(image);
  image.onerror = fail;
  image.src = src;
});

export async function drawReport(byMonth, date) {
  const [hero, logo] = await Promise.all([loadImage('img/hero.jpg'), loadImage('img/logo.png')]);
  // إجمالي الشهر في التقرير اليومي يتوقف عند يوم التقرير.
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  const upTo = (list) => list.filter((x) => byMonth || x.time < end);
  const monthSales = upTo(sales.month(date));
  const daySales = sales.day(date);
  const monthCash = sumCash(upTo(cash.month(date)));
  const dayCash = sumCash(cash.day(date));

  const name = repName.get();
  const hasSales = (byMonth ? monthSales : daySales).length > 0;
  const hasCash = (byMonth ? monthCash : dayCash) > 0;
  const status = statusText(hasSales, hasCash, byMonth);
  // الارتفاع حسب المحتوى: كارت الاسم والتاريخ، ثم سطر الحالة لو فيه نقص.
  const cardTop = 124;
  const cardH = (name ? 2 : 1) * 52 + 8;
  const statusTop = cardTop + cardH + 10;
  const shift = (status ? statusTop + 42 : cardTop + cardH) + 28 - 184;
  const H = 668 + shift;
  const canvas = document.createElement('canvas');
  canvas.width = W * 3;
  canvas.height = H * 3;
  const c = canvas.getContext('2d');
  c.scale(3, 3);
  c.direction = 'rtl';
  c.textBaseline = 'middle';

  const text = (value, x, y, size, { weight = 700, color = '#fff', align = 'center', max } = {}) => {
    c.fillStyle = color;
    c.textAlign = align;
    let s = size;
    c.font = `${weight} ${s}px ${FONT}`;
    while (max && c.measureText(value).width > max && s > 8) {
      s -= 0.5;
      c.font = `${weight} ${s}px ${FONT}`;
    }
    c.fillText(value, x, y);
    return c.measureText(value).width;
  };
  const box = (x, y, w, h, r, fill, stroke, line = 1.5) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = stroke;
    c.lineWidth = line;
    c.stroke();
  };

  c.fillStyle = '#08080d';
  c.fillRect(0, 0, W, H);

  // الرأس
  const scale = W / hero.width;
  c.save();
  c.beginPath();
  c.rect(0, 0, W, 164);
  c.clip();
  c.drawImage(hero, 0, -34, W, hero.height * scale);
  let g = c.createLinearGradient(W, 0, 0, 0);
  g.addColorStop(0, 'rgba(8,8,13,.92)');
  g.addColorStop(0.5, 'rgba(8,8,13,.62)');
  g.addColorStop(1, 'rgba(8,8,13,.1)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, 164);
  g = c.createLinearGradient(0, 88, 0, 164);
  g.addColorStop(0, 'rgba(8,8,13,0)');
  g.addColorStop(1, '#08080d');
  c.fillStyle = g;
  c.fillRect(0, 88, W, 77);
  c.restore();
  const lh = 78;
  const lw = (logo.width * lh) / logo.height;
  c.drawImage(logo, W - 18 - lw, 28, lw, lh);
  c.shadowColor = '#000';
  c.shadowBlur = 8;
  text(byMonth ? 'تقرير شهري' : 'تقرير يومي', W - 18 - lw - 16, 68, 30, { weight: 900, align: 'right' });
  c.shadowBlur = 0;

  // كارت أبيض: أوضح مكان في الصورة للاسم والتاريخ.
  box(18, cardTop, W - 36, cardH, 18, '#fff', '#fff', 1);
  const info = (label, value, y) => {
    text(label, W - 34, y, 15, { color: '#6a6280', align: 'right' });
    text(value, W - 102, y, 23, { weight: 900, color: '#1a1030', align: 'right', max: W - 136 });
  };
  if (name) {
    info('المندوب', name, cardTop + 30);
    c.fillStyle = '#e4e0ee';
    c.fillRect(34, cardTop + cardH / 2 - 0.5, W - 68, 1);
  }
  info(byMonth ? 'الشهر' : 'التاريخ', byMonth ? monthName(date) : fullDay(date), cardTop + cardH - 30);

  if (status) {
    box(18, statusTop, W - 36, 42, 14, 'rgba(255,200,87,.16)', '#ffc857', 1.5);
    text(status, W / 2, statusTop + 21, 17, { weight: 800, color: '#ffd98a', max: W - 60 });
  }
  c.translate(0, shift);

  const title = (value, y, rgb) => {
    c.beginPath();
    c.roundRect(W - 24, y - 11, 6, 22, 3);
    c.fillStyle = `rgb(${rgb})`;
    c.fill();
    text(value, W - 34, y, 21, { weight: 900, color: `rgb(${rgb})`, align: 'right' });
  };
  const panel = (x, y, w, h, [head, value, unit, note], rgb, strong) => {
    box(x, y, w, h, 20, `rgba(${rgb},${strong ? 0.2 : 0.07})`, `rgba(${rgb},${strong ? 0.9 : 0.35})`);
    const mid = x + w / 2;
    text(head, mid, y + 22, 15, { weight: 500, color: '#dad5e8' });
    if (!unit) {
      text(value, mid, y + (h + 26) / 2, 22, { weight: 800, color: '#ffd98a', max: w - 20 });
      return;
    }
    c.font = `700 15px ${FONT}`;
    const uw = c.measureText(unit).width;
    let size = 34;
    do {
      c.font = `900 ${size}px ${FONT}`;
      size -= 1;
    } while (c.measureText(value).width + uw + 7 > w - 24 && size > 12);
    const vw = c.measureText(value).width;
    const right = mid + (vw + uw + 7) / 2;
    c.fillStyle = '#fff';
    c.textAlign = 'right';
    c.fillText(value, right, y + 53);
    text(unit, right - vw - 7, y + 58, 15, { align: 'right' });
    if (note) text(note, mid, y + 84, 14, { weight: 500, max: w - 20 });
  };
  const pair = (y, h, day, month, rgb) => {
    if (byMonth) panel(18, y, W - 36, h, ['إجمالي الشهر', ...month], rgb, true);
    else {
      panel(206, y, 176, h, day, rgb, true);
      panel(18, y, 176, h, ['إجمالي الشهر', ...month], rgb, false);
    }
  };

  title('المبيعات', 184, PURPLE);
  const d = totals(daySales);
  const m = totals(monthSales);
  const sold = (t) => (t.empty ? ['لا يوجد بيع'] : [t.text, 'كرتون', t.words]);
  pair(204, 104, ['مبيعات اليوم', ...sold(d)], sold(m), PURPLE);

  // جدول الأحجام
  const ty = 322;
  box(18, ty, W - 36, 146, 18, '#14141b', 'rgba(255,255,255,.15)', 1);
  const cols = byMonth ? [330, null, 150] : [338, 226, 92];
  const row = (i) => ty + 19 + i * 36;
  text('الحجم', cols[0], row(0), 14, { color: '#bdb8cc' });
  if (!byMonth) text('اليوم', cols[1], row(0), 14, { color: '#bdb8cc' });
  text('الشهر', cols[2], row(0), 14, { color: '#bdb8cc' });
  Object.keys(SIZES).forEach((size, i) => {
    c.fillStyle = 'rgba(255,255,255,.13)';
    c.fillRect(28, row(i + 1) - 18, W - 56, 1);
    text(SIZES[size], cols[0], row(i + 1), 16, { weight: 800 });
    if (!byMonth) text(totals(daySales, size).words, cols[1], row(i + 1), 15, { weight: 800, max: 128 });
    text(totals(monthSales, size).words, cols[2], row(i + 1), 15, { weight: 600, max: byMonth ? 220 : 124 });
  });

  title('التحصيل', 494, GREEN);
  const money = (v) => (v ? [formatMoney(v), 'ريال', ''] : ['لا يوجد تحصيل']);
  pair(514, 86, ['تحصيل اليوم', ...money(dayCash)], money(monthCash), GREEN);
  const now = new Date();
  text(`تطبيق مبيعات صحتك | ${dayName(now)} ${timeText(now)}`, W / 2, 634, 13, { weight: 500, color: '#bdb8cc' });

  const blob = await new Promise((ok) => { canvas.toBlob(ok, 'image/png'); });
  const stamp = `${date.getFullYear()}-${date.getMonth() + 1}${byMonth ? '' : `-${date.getDate()}`}`;
  return new File([blob], `sehtak-report-${stamp}.png`, { type: 'image/png' });
}
