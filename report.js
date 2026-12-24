// يرسم تقرير المشرف كصورة، بنفس محتوى نسخة الأندرويد.
import {
  SIZES, cash, countText, dayName, formatMoney, fullDay, monthName, repName, sales, statusText, sumCash, timeText, totals,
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
  const cardH = (name ? 2 : 1) * 66 + 8;
  const statusTop = cardTop + cardH + 10;
  const shift = (status ? statusTop + 42 : cardTop + cardH) + 28 - 184;
  const d = totals(daySales);
  const m = totals(monthSales);
  // ارتفاع كارت اليوم ثم كارت الإجمالي (الفاضي أقصر لأنه بدون صافي).
  const todayH = byMonth ? 0 : 114;
  const totalH = m.empty ? 114 : 186;
  const grow = todayH + (byMonth ? 0 : 12) + totalH - 104;
  const H = 668 + shift + grow;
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

  // كارت الاسم والتاريخ: تدرج بنفسجي إلى أزرق صحتك، بإطار منوّر وموج خفيف.
  const cw = W - 36;
  c.save();
  g = c.createLinearGradient(W - 18, 0, 18, 0);
  g.addColorStop(0, '#b59bff');
  g.addColorStop(0.5, '#ff7ea8');
  g.addColorStop(1, '#5cc8ff');
  c.shadowColor = 'rgba(123,63,242,.75)';
  c.shadowBlur = 26;
  c.fillStyle = g;
  c.beginPath();
  c.roundRect(18, cardTop, cw, cardH, 24);
  c.fill();
  c.shadowBlur = 0;
  c.beginPath();
  c.roundRect(20, cardTop + 2, cw - 4, cardH - 4, 22);
  c.clip();
  g = c.createLinearGradient(W - 18, cardTop, 18, cardTop + cardH);
  g.addColorStop(0, '#6d2ee6');
  g.addColorStop(0.55, '#42209e');
  g.addColorStop(1, '#0a5c8c');
  c.fillStyle = g;
  c.fillRect(18, cardTop, cw, cardH);
  const wave = (base, height, color) => {
    c.beginPath();
    c.moveTo(18, base);
    c.bezierCurveTo(18 + cw * 0.3, base - height, 18 + cw * 0.45, base + height, 18 + cw * 0.7, base);
    c.quadraticCurveTo(18 + cw * 0.86, base - height * 0.7, 18 + cw, base);
    c.lineTo(18 + cw, cardTop + cardH);
    c.lineTo(18, cardTop + cardH);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  wave(cardTop + cardH - 34, 26, 'rgba(92,200,255,.20)');
  wave(cardTop + cardH - 18, -18, 'rgba(181,155,255,.22)');
  c.restore();
  const info = (path, label, value, y, color) => {
    c.beginPath();
    c.arc(W - 52, y, 20, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,.18)';
    c.fill();
    c.save();
    c.translate(W - 64, y - 12);
    c.strokeStyle = '#fff';
    c.lineWidth = 2;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.stroke(new Path2D(path));
    c.restore();
    text(label, W - 84, y - 17, 14, { color: '#e3d8ff', align: 'right' });
    text(value, W - 84, y + 9, 27, { weight: 900, color, align: 'right', max: W - 84 - 36 });
  };
  if (name) {
    info('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.6 3.8-5.5 7.500-5.500s6.700 1.900 7.500 5.500', 'المندوب', name, cardTop + 38, '#fff');
    c.fillStyle = 'rgba(255,255,255,.2)';
    c.fillRect(36, cardTop + cardH / 2 - 0.5, W - 120, 1);
  }
  info('M5 6h14v14H5zM5 10.500h14M9 3.500v4M15 3.500v4', byMonth ? 'الشهر' : 'التاريخ',
    byMonth ? monthName(date) : fullDay(date), cardTop + cardH - 36, '#ffe08a');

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
    if (byMonth) panel(18, y, W - 36, h, ['تحصيل الشهر', ...month], rgb, true);
    else {
      panel(206, y, 176, h, day, rgb, true);
      panel(18, y, 176, h, ['الإجمالي حتى اليوم', ...month], rgb, false);
    }
  };

  title('المبيعات', 184, PURPLE);

  // رقم ووحدة في سطر واحد، يصغران معاً لو المكان ضيق.
  const amount = (words, x, y, max, size, unitSize, color, unitColor, align = 'center') => {
    const at = words.indexOf(' ');
    const parts = [[words.slice(0, at), 900, size], [words.slice(at + 1), 800, unitSize]];
    let k = 1;
    let widths;
    do {
      widths = parts.map(([value, weight, px]) => {
        c.font = `${weight} ${px * k}px ${FONT}`;
        return c.measureText(value).width;
      });
      k -= 0.03;
    } while (widths[0] + widths[1] + 7 > max && k > 0.3);
    k += 0.03;
    const all = widths[0] + widths[1] + 7;
    const right = align === 'center' ? x + all / 2 : x + all;
    text(parts[0][0], right, y, size * k, { weight: 900, color, align: 'right' });
    text(parts[1][0], right - widths[0] - 7, y + (size - unitSize) * k * 0.28, unitSize * k, { weight: 800, color: unitColor, align: 'right' });
  };
  // الكرتون أزرق والشدة بنفسجي، حتى لا يختلط الرقمان.
  const unitTile = (unit, n, x, y, w) => {
    const rgb = unit === 'carton' ? '92,200,255' : PURPLE;
    box(x, y, w, 60, 16, `rgba(${rgb},${n ? 0.16 : 0.05})`, `rgba(${rgb},${n ? 0.6 : 0.2})`, 1);
    amount(countText(n, unit), x + w / 2, y + 31, w - 20, 34, 19, n ? '#fff' : '#bdb8cc', n ? `rgb(${rgb})` : '#bdb8cc');
  };
  const salesCard = (y, h, head, when, strong) => {
    box(18, y, W - 36, h, 22, `rgba(${PURPLE},${strong ? 0.2 : 0.07})`, `rgba(${PURPLE},${strong ? 0.9 : 0.4})`);
    text(head, W - 32, y + 23, 17, { weight: 800, align: 'right' });
    text(when, 32, y + 23, 13, { weight: 500, color: '#dad5e8', align: 'left' });
  };
  const nothing = (y) => text('لا يوجد بيع', W / 2, y + 72, 22, { weight: 800, color: '#ffd98a' });

  // ما بيع في اليوم كما هو، كرتون أو شدة، بدون تحويل.
  let y0 = 204;
  if (!byMonth) {
    salesCard(y0, todayH, 'مبيعات اليوم', dayName(date), true);
    if (d.empty) nothing(y0);
    else if (d.cartons && d.packs) {
      unitTile('carton', d.cartons, 205, y0 + 42, 165);
      unitTile('pack', d.packs, 30, y0 + 42, 165);
    } else unitTile(d.packs ? 'pack' : 'carton', d.packs || d.cartons, 30, y0 + 42, 340);
    y0 += todayH + 12;
  }
  // كم كرتون وكم شدة من أول الشهر حتى يوم التقرير، ثم الصافي بالكرتون.
  const mo = date.getMonth() + 1;
  const range = byMonth ? monthName(date)
    : date.getDate() === 1 ? `1/${mo}` : `من 1/${mo} إلى ${date.getDate()}/${mo}`;
  salesCard(y0, totalH, byMonth ? 'إجمالي مبيعات الشهر' : 'إجمالي المبيعات حتى اليوم', range, byMonth);
  if (m.empty) nothing(y0);
  else {
    unitTile('carton', m.cartons, 205, y0 + 42, 165);
    unitTile('pack', m.packs, 30, y0 + 42, 165);
    const ny = y0 + 112;
    g = c.createLinearGradient(370, 0, 30, 0);
    g.addColorStop(0, 'rgba(255,200,87,.35)');
    g.addColorStop(1, 'rgba(255,200,87,.12)');
    box(30, ny, 340, 62, 16, g, '#ffc857');
    text('الصافي', 354, ny + 22, 21, { weight: 900, color: '#ffe08a', align: 'right' });
    text('كل شدتين = كرتون', 354, ny + 46, 12.5, { weight: 500, align: 'right' });
    amount(`${m.text} كرتون`, 46, ny + 32, 170, 36, 19, '#ffe08a', '#ffe08a', 'left');
  }
  c.translate(0, grow);

  // جدول الأحجام
  const ty = 322;
  box(18, ty, W - 36, 146, 18, '#14141b', 'rgba(255,255,255,.15)', 1);
  const cols = byMonth ? [330, null, 150] : [338, 226, 92];
  const row = (i) => ty + 19 + i * 36;
  text('الحجم', cols[0], row(0), 14, { color: '#bdb8cc' });
  if (!byMonth) text('اليوم', cols[1], row(0), 14, { color: '#bdb8cc' });
  text(byMonth ? 'الشهر' : 'الإجمالي', cols[2], row(0), 14, { color: '#bdb8cc' });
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
  text(`تطبيق مبيعات صحتك | ${dayName(now)} | ${timeText(now)}`, W / 2, 634, 13, { weight: 500, color: '#bdb8cc' });

  const blob = await new Promise((ok) => { canvas.toBlob(ok, 'image/png'); });
  const stamp = `${date.getFullYear()}-${date.getMonth() + 1}${byMonth ? '' : `-${date.getDate()}`}`;
  return new File([blob], `sehtak-report-${stamp}.png`, { type: 'image/png' });
}
