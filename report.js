// يرسم تقرير المشرف كصورة، بنفس محتوى نسخة الأندرويد.
import {
  SIZES, cash, countText, dayName, formatMoney, fullDay, monthName, repName, sales, statusText, sumCash, timeText, totals,
} from './logic.js';

const FONT = '-apple-system, "SF Arabic", "Geeza Pro", system-ui, "Noto Sans Arabic", sans-serif';
const W = 400;
const SOFT = '#b4afc4';
const GOLD = '#ffd36b';
const GREEN = '#4fe39a';
const LINE = 'rgba(255,255,255,.12)';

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
  const d = totals(daySales);
  const m = totals(monthSales);
  const sold = Object.keys(SIZES).filter((size) => !totals(monthSales, size).empty);

  // أقسام التقرير وارتفاعاتها، ومسافة واحدة بينها.
  const INFO = 104;
  const first = INFO + 76 + (status ? 34 : 0) + 14;
  const totalH = m.packs ? 148 : 122;
  const sizesH = sold.length ? 42 + sold.length * 34 : 0;
  let H = first;
  const place = (h) => { const y = H; H += h ? h + 12 : 0; return y; };
  const yToday = place(byMonth ? 0 : 122);
  const yTotal = place(totalH);
  const ySizes = place(sizesH);
  const yCash = place(122);
  H += 36;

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
  };

  c.fillStyle = '#08080d';
  c.fillRect(0, 0, W, H);

  // الرأس
  c.save();
  c.beginPath();
  c.rect(0, 0, W, 104);
  c.clip();
  c.drawImage(hero, 0, -34, W, (hero.height * W) / hero.width);
  let g = c.createLinearGradient(W, 0, 0, 0);
  g.addColorStop(0, 'rgba(8,8,13,.92)');
  g.addColorStop(0.5, 'rgba(8,8,13,.62)');
  g.addColorStop(1, 'rgba(8,8,13,.1)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, 104);
  g = c.createLinearGradient(0, 52, 0, 104);
  g.addColorStop(0, 'rgba(8,8,13,0)');
  g.addColorStop(1, '#08080d');
  c.fillStyle = g;
  c.fillRect(0, 52, W, 53);
  c.restore();
  const lh = 66;
  const lw = (logo.width * lh) / logo.height;
  c.drawImage(logo, W - 18 - lw, 19, lw, lh);
  c.shadowColor = '#000';
  c.shadowBlur = 8;
  text(byMonth ? 'تقرير شهري' : 'تقرير يومي', W - 18 - lw - 14, 53, 26, { weight: 900, align: 'right' });
  c.shadowBlur = 0;

  const cw = W - 36;
  // أعمدة متساوية بينها خط رفيع، من اليمين لليسار.
  const columns = (y, cells, line = LINE, inset = 16) => {
    const w = (cw - inset * 2) / cells.length;
    cells.forEach((cell, i) => {
      if (i) {
        c.fillStyle = line;
        c.fillRect(W - 18 - inset - i * w, y - 22, 1, 44);
      }
      cell(W - 18 - inset - (i + 0.5) * w, y, w - 14);
    });
  };

  // الاسم والتاريخ في سطر واحد: تدرج بنفسجي إلى أزرق صحتك بموج خفيف.
  c.save();
  g = c.createLinearGradient(W - 18, INFO, 18, INFO + 76);
  g.addColorStop(0, '#6d2ee6');
  g.addColorStop(0.55, '#42209e');
  g.addColorStop(1, '#0a5c8c');
  c.shadowColor = 'rgba(123,63,242,.55)';
  c.shadowBlur = 50;
  c.fillStyle = g;
  c.beginPath();
  c.roundRect(18, INFO, cw, 76, 20);
  c.fill();
  c.shadowBlur = 0;
  c.clip();
  const wave = (base, height, color) => {
    c.beginPath();
    c.moveTo(18, base);
    c.bezierCurveTo(18 + cw * 0.3, base - height, 18 + cw * 0.45, base + height, 18 + cw * 0.7, base);
    c.quadraticCurveTo(18 + cw * 0.86, base - height * 0.7, 18 + cw, base);
    c.lineTo(18 + cw, INFO + 76);
    c.lineTo(18, INFO + 76);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  wave(INFO + 50, 18, 'rgba(92,200,255,.20)');
  wave(INFO + 64, -12, 'rgba(181,155,255,.22)');
  c.restore();
  const info = (label, value, color) => (x, y, max) => {
    text(label, x, y - 15, 13, { weight: 500, color: '#e3d8ff' });
    text(value, x, y + 11, 19, { weight: 900, color, max });
  };
  columns(INFO + 38, [
    ...(name ? [info('المندوب', name, '#fff')] : []),
    info(byMonth ? 'الشهر' : 'التاريخ', byMonth ? monthName(date) : fullDay(date), '#ffe08a'),
  ], 'rgba(255,255,255,.25)', 0);
  if (status) text(status, W / 2, INFO + 76 + 24, 16, { weight: 800, color: GOLD, max: cw });

  // شكل واحد لكل الأقسام: عنوان، ثم أعمدة متساوية بدون مربعات داخلية.
  const card = (y, h) => {
    c.beginPath();
    c.roundRect(18.5, y + 0.5, cw - 1, h - 1, 20);
    c.fillStyle = '#15151d';
    c.fill();
    c.strokeStyle = LINE;
    c.lineWidth = 1;
    c.stroke();
  };
  const section = (y, h, title, note) => {
    card(y, h);
    text(title, W - 35, y + 25, 17, { weight: 800, align: 'right' });
    if (note) text(note, 35, y + 25, 13, { weight: 500, color: SOFT, align: 'left' });
  };
  const figure = (value, label, color) => (x, y, max) => {
    text(value, x, y - 10, 32, { weight: 900, color: color || '#fff', max });
    text(label, x, y + 21, 14, { weight: 600, color: color || SOFT, max });
  };
  const units = (unit, n) => figure(...countText(n, unit).split(' '));
  const none = (value) => (x, y, max) => text(value, x, y, 20, { weight: 800, color: GOLD, max });

  // ما بيع في اليوم كما هو، كرتون أو شدة، بدون تحويل.
  if (!byMonth) {
    section(yToday, 122, 'مبيعات اليوم');
    columns(yToday + 77, d.empty ? [none('لا يوجد بيع')] : [
      ...(d.cartons ? [units('carton', d.cartons)] : []),
      ...(d.packs ? [units('pack', d.packs)] : []),
    ]);
  }

  // كم كرتون وكم شدة من أول الشهر حتى يوم التقرير، ثم الصافي بالكرتون.
  const mo = date.getMonth() + 1;
  const range = date.getDate() === 1 ? `1/${mo}` : `من 1/${mo} إلى ${date.getDate()}/${mo}`;
  section(yTotal, totalH, byMonth ? 'إجمالي مبيعات الشهر' : 'إجمالي المبيعات حتى اليوم', byMonth ? '' : range);
  columns(yTotal + 77, m.empty ? [none('لا يوجد بيع')] : [
    units('carton', m.cartons), units('pack', m.packs), figure(m.text, 'الصافي بالكرتون', GOLD),
  ]);
  if (m.packs) text('كل شدتين = كرتون', W / 2, yTotal + 127, 12.5, { weight: 500, color: SOFT });

  // الأحجام المباعة فقط، حتى لا تظهر صفوف أصفار.
  if (sold.length) {
    card(ySizes, sizesH);
    const inner = cw - 34;
    const at = byMonth ? [0, 0.7] : [0, 0.4375, 0.8125];
    const row = (y, cells, head) => cells.forEach((value, i) => {
      const style = { weight: head ? 500 : 800, color: head ? SOFT : '#fff', max: inner * (byMonth ? 0.6 : 0.36) };
      text(value, W - 35 - inner * at[i], y, head ? 13 : 16, i ? style : { ...style, align: 'right' });
    });
    const words = (list, size) => totals(list, size).words.replace(/^0$/, '-') || '-';
    row(ySizes + 22, ['الحجم', ...(byMonth ? ['الشهر'] : ['اليوم', 'الإجمالي'])], true);
    sold.forEach((size, i) => row(ySizes + 51 + i * 34,
      [SIZES[size], ...(byMonth ? [] : [words(daySales, size)]), words(monthSales, size)]));
  }

  section(yCash, 122, 'التحصيل', 'بالريال');
  columns(yCash + 77, monthCash ? [
    ...(byMonth ? [] : [dayCash ? figure(formatMoney(dayCash), 'اليوم', GREEN) : none('لا يوجد')]),
    figure(formatMoney(monthCash), byMonth ? 'إجمالي الشهر' : 'الإجمالي حتى اليوم', GREEN),
  ] : [none('لا يوجد تحصيل')]);

  const now = new Date();
  text(`تطبيق مبيعات صحتك | ${dayName(now)} | ${timeText(now)}`, W / 2, H - 26, 12, { weight: 500, color: SOFT });

  const blob = await new Promise((ok) => { canvas.toBlob(ok, 'image/png'); });
  const stamp = `${date.getFullYear()}-${date.getMonth() + 1}${byMonth ? '' : `-${date.getDate()}`}`;
  return new File([blob], `sehtak-report-${stamp}.png`, { type: 'image/png' });
}
