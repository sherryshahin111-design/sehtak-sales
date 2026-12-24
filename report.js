// يرسم تقرير المشرف كصورة، بنفس محتوى نسخة الأندرويد.
import {
  SIZES, cash, countText, formatMoney, fullDay, monthName, repName, sales, statusText, sumCash, totals,
} from './logic.js';

const FONT = 'Readex, -apple-system, "SF Arabic", "Geeza Pro", system-ui, "Noto Sans Arabic", sans-serif';
const W = 540;
const GOLD = '#ffd36b';

// كل مربع صورة 3D جاهزة، وحولها هامش للظل. الأرقام والكلام تُرسم فوقها.
const MARGIN = 70;
const PARTS = [
  'pack_one', 'pack_two', 'carton_one', 'carton_two', 'net', 'empty', 'cash',
  'size_quarter', 'size_half', 'size_riyal', 'num_white', 'num_gold', 'num_green',
];
// مكان كل رقم وعرضه في شريط الأرقام المجسمة، بارتفاع 240.
const GLYPHS = {
  0: [0, 137], 1: [197, 105], 2: [362, 123], 3: [545, 126], 4: [731, 137], 5: [928, 132],
  6: [1120, 135], 7: [1315, 121], 8: [1496, 139], 9: [1695, 135], ',': [1890, 70], '.': [2020, 60],
};

const loadImage = (src) => new Promise((ok, fail) => {
  const image = new Image();
  image.onload = () => ok(image);
  image.onerror = fail;
  image.src = src;
});

let fonts;
const loadFonts = () => {
  fonts ??= Promise.all([400, 600, 700].map(async (weight) => {
    const face = new FontFace('Readex', `url(img/readex-${weight}.woff2)`, { weight: String(weight) });
    document.fonts.add(await face.load());
  })).catch(() => { fonts = undefined; });
  return fonts;
};

export async function drawReport(byMonth, date) {
  const images = {};
  await Promise.all([
    loadFonts(),
    ...['head', ...PARTS].map(async (part) => {
      const file = part === 'head' ? `head_${byMonth ? 'month' : 'day'}` : part;
      images[part] = await loadImage(`img/rep_${file}.webp`);
    }),
  ]);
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

  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  // الكلام فوق كل المربعات، فلا يغطيه ظل مربع مجاور.
  const slabs = [];
  const words = [];

  const slab = (part, x, y) => slabs.push(() => {
    const image = images[part];
    c.drawImage(image, x - MARGIN, y - MARGIN, image.width / 2, image.height / 2);
  });
  const font = (size, weight) => { c.font = `${weight} ${size}px ${FONT}`; };
  const measure = (value, size, weight) => { font(size, weight); return c.measureText(value).width; };
  // y هو خط الكتابة، والكلام الطويل يصغر ليناسب العرض.
  const text = (value, x, y, size, { weight = 700, color = '#fff', align = 'center', max } = {}) => words.push(() => {
    const wide = max ? measure(value, size, weight) : 0;
    font(wide > max ? (size * max) / wide : size, weight);
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(value, x, y);
  });
  const rule = (x, y, h, alpha) => words.push(() => {
    c.fillStyle = `rgba(255,255,255,${alpha})`;
    c.fillRect(x - 0.75, y, 1.5, h);
  });

  // رقم مجسم. x هو حافته الشمال، أو اليمين لو right.
  const numberWidth = (value, h) => [...value].reduce((w, ch) => w + (GLYPHS[ch][1] * h) / 240 - 0.04 * h, 0);
  const number = (value, x, y, h, { ink = 'white', max, right } = {}) => {
    const full = numberWidth(value, h);
    const size = full > max ? (h * max) / full : h;
    const k = size / 240;
    const top = y + (h - size) / 2;
    let left = right ? x - numberWidth(value, size) : x;
    words.push(() => {
      for (const ch of value) {
        const [at, w] = GLYPHS[ch];
        c.drawImage(images[`num_${ink}`], at, 0, w + 60, 270, left - 0.02 * size - 30 * k, top, (w + 60) * k, 270 * k);
        left += w * k - 0.04 * size;
      }
    });
    return Math.min(full, max ?? full);
  };
  // الرقم يمين ووحدته شمال، والاثنان في منتصف العمود.
  const amount = (value, unit, x, y, h, size, max, ink) => {
    const uw = measure(unit, size, 600);
    const room = max - uw - 5;
    const nw = Math.min(numberWidth(value, h), room);
    const left = x - (uw + 5 + nw) / 2;
    text(unit, left, y + h / 2 + size * 0.375, size, { weight: 600, align: 'left' });
    number(value, left + uw + 5, y, h, { ink, max: room });
  };

  // الرأس: الاسم والتاريخ.
  const info = (label, value, x, max, color) => {
    text(label, x, 212, 17, { weight: 400, color: '#e4dcff' });
    text(value, x, 237, 21, { color, max });
  };
  const when = [byMonth ? 'الشهر' : 'التاريخ', byMonth ? monthName(date) : fullDay(date)];
  if (name) {
    info('المندوب', name, 400, 212, '#fff');
    info(...when, 154, 240, '#ffe08f');
    rule(283, 195, 47, 0.35);
  } else {
    info(...when, W / 2, 460, '#ffe08f');
  }

  let y = 255;
  if (status) {
    text(status, W / 2, y + 44, 19, { weight: 600, color: GOLD, max: W - 48 });
    y += 36;
  }

  const heading = (title, note = '') => {
    text(title, W - 28, y + 62, 24, { weight: 600, align: 'right' });
    if (note) text(note, 28, y + 62, 16.5, { weight: 400, color: '#cfc4ee', align: 'left' });
    y += 68;
  };
  const nothing = (message) => {
    slab('empty', 24, y + 24);
    text(message, W / 2, y + 74, 22, { weight: 600, color: GOLD });
    y += 108;
  };
  const tiles = (t, both) => {
    y += 52;
    if (both || (t.cartons && t.packs)) {
      slab('carton_two', 278, y);
      number(String(t.cartons), 288, y + 78, 62, { max: 132 });
      slab('pack_two', 24, y);
      number(String(t.packs), 34, y + 78, 62, { max: 158 });
    } else {
      slab(t.cartons ? 'carton_one' : 'pack_one', 24, y);
      number(String(t.cartons || t.packs), 502, y + 8, 96, { right: true, max: 190 });
    }
    y += 142;
  };

  // ما بيع في اليوم كما هو، كرتون أو شدة، بدون تحويل.
  if (!byMonth) {
    heading('مبيعات اليوم');
    if (d.empty) nothing('لا يوجد بيع'); else tiles(d, false);
  }

  // كم كرتون وكم شدة من أول الشهر حتى يوم التقرير، ثم الصافي بالكرتون.
  const mo = date.getMonth() + 1;
  const range = date.getDate() === 1 ? `1/${mo}` : `من 1/${mo} إلى ${date.getDate()}/${mo}`;
  heading(byMonth ? 'إجمالي مبيعات الشهر' : 'إجمالي المبيعات حتى اليوم', byMonth ? '' : range);
  if (m.empty) nothing('لا يوجد بيع');
  else {
    tiles(m, true);
    y += 26;
    slab('net', 24, y);
    number(m.text, 110, y + 3, 84, { ink: 'gold', max: 262 });
    y += 84;
  }

  // الأحجام المباعة فقط، حتى لا تظهر صفوف أصفار.
  const sold = Object.keys(SIZES).filter((size) => !totals(monthSales, size).empty);
  if (sold.length) heading('المبيعات بالحجم');
  sold.forEach((size, i) => {
    y += i ? 40 : 36;
    slab(`size_${size}`, 24, y);
    const column = (label, t, x, max) => {
      const parts = [[t.cartons, 'carton'], [t.packs, 'pack']].filter(([n]) => n);
      if (!parts.length) parts.push([0, 'carton']);
      const two = parts.length > 1;
      text(label, x, y + (two ? 27 : 34), 16, { weight: 400, color: '#eef4ff' });
      parts.forEach(([n, unit], j) => amount(
        ...countText(n, unit).split(' '), x, y + (two ? 33 + j * 30 : 38), two ? 34 : 46, two ? 16 : 18, max,
      ));
    };
    if (byMonth) column('الشهر', totals(monthSales, size), 184, 300);
    else {
      column('اليوم', totals(daySales, size), 264, 154);
      column('الإجمالي', totals(monthSales, size), 104, 154);
      rule(184, y + 20, 64, 0.25);
    }
    y += 104;
  });

  heading('التحصيل');
  if (monthCash) {
    y += 36;
    slab('cash', 24, y);
    const column = (label, value, x, max) => {
      text(label, x, y + 51.5, 18, { weight: 600 });
      amount(formatMoney(value), 'ريال', x, y + 56.5, 66, 19, max, 'green');
    };
    if (byMonth) column('إجمالي الشهر', monthCash, W / 2, 440);
    else {
      column('تحصيل اليوم', dayCash, 393, 224);
      column('الإجمالي حتى اليوم', monthCash, 147, 224);
      rule(270, y + 26, 96, 0.4);
    }
    y += 134;
  } else nothing('لا يوجد تحصيل');
  text('تطبيق مبيعات صحتك', W / 2, y + 54, 16, { weight: 400, color: '#a9a3bb' });

  canvas.width = W * 2;
  canvas.height = (y + 80) * 2;
  c.scale(2, 2);
  c.direction = 'rtl';
  c.fillStyle = '#08080d';
  c.fillRect(0, 0, W, y + 80);
  c.drawImage(images.head, 0, 0, W, 300);
  slabs.forEach((draw) => draw());
  words.forEach((draw) => draw());

  const blob = await new Promise((ok) => { canvas.toBlob(ok, 'image/png'); });
  const stamp = `${date.getFullYear()}-${date.getMonth() + 1}${byMonth ? '' : `-${date.getDate()}`}`;
  return new File([blob], `sehtak-report-${stamp}.png`, { type: 'image/png' });
}
