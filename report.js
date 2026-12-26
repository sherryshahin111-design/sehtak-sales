// يرسم تقرير المشرف كصورة، بنفس محتوى نسخة الأندرويد.
import { bothFiles, stamp } from './pdf.js';
import {
  cash, formatMoney, fullDay, monthName, repName, sales, statusText, sumCash, totals,
} from './logic.js';

const FONT = 'Readex, -apple-system, "SF Arabic", "Geeza Pro", system-ui, "Noto Sans Arabic", sans-serif';
const W = 540;
const GOLD = '#ffd36b';

// كل مربع صورة 3D جاهزة، وحولها هامش للظل. الأرقام والكلام تُرسم فوقها.
const MARGIN = 70;
const PARTS = [
  'empty', 'cash', 'num_green',
  'total', 'both', 'pack', 'carton', 'fig_net', 'fig_pack', 'fig_carton',
];
// مكان كل رقم وعرضه في شريط الأرقام المجسمة، بارتفاع 240.
const GLYPHS = {
  0: [0, 137], 1: [197, 105], 2: [362, 123], 3: [545, 126], 4: [731, 137], 5: [928, 132],
  6: [1120, 135], 7: [1315, 121], 8: [1496, 139], 9: [1695, 135], ',': [1890, 70], '.': [2020, 60],
};

// أرقام الكرتون والشدة والصافي: لكل رقم مكانه في الشريط وعرضه، وk كم نقطة في الشريط لكل نقطة في التقرير.
const FIGURES = {
  sale: {
    k: 4, pad: 32, h: 320, mid: 146, gap: -2,
    at: { ',': [1912, 53.7], '.': [2040, 52.2] }, digit: (n) => [32 + 188 * n, 115.5],
  },
  net: {
    k: 2, pad: 30, h: 294, mid: 154, gap: 8.6,
    at: { ',': [2080, 67.4], '.': [2207, 65.6] }, digit: (n) => [30 + 205 * n, 145.1],
  },
};

export const loadImage = (src) => new Promise((ok, fail) => {
  const image = new Image();
  image.onload = () => ok(image);
  image.onerror = fail;
  image.src = src;
});

let fonts;
export const loadFonts = () => {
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

  // رقم التحصيل المجسم. x هو حافته الشمال.
  const numberWidth = (value, h) => [...value].reduce((w, ch) => w + (GLYPHS[ch][1] * h) / 240 - 0.04 * h, 0);
  const number = (value, x, y, h, { max }) => {
    const full = numberWidth(value, h);
    const size = full > max ? (h * max) / full : h;
    const k = size / 240;
    const top = y + (h - size) / 2;
    let left = x;
    words.push(() => {
      for (const ch of value) {
        const [at, w] = GLYPHS[ch];
        c.drawImage(images.num_green, at, 0, w + 60, 270, left - 0.02 * size - 30 * k, top, (w + 60) * k, 270 * k);
        left += w * k - 0.04 * size;
      }
    });
    return Math.min(full, max ?? full);
  };
  // الرقم يمين ووحدته شمال، والاثنان في منتصف العمود.
  const amount = (value, unit, x, y, h, size, max) => {
    const uw = measure(unit, size, 600);
    const room = max - uw - 12;
    const nw = Math.min(numberWidth(value, h), room);
    const left = x - (uw + 12 + nw) / 2;
    text(unit, left, y + h / 2 + size * 0.375, size, { weight: 600, align: 'left' });
    number(value, left + uw + 12, y, h, { max: room });
  };

  // الرأس: الاسم والتاريخ.
  const info = (label, value, x, max, color) => {
    text(label, x, 140, 17, { weight: 400, color: '#e4dcff' });
    text(value, x, 165, 21, { color, max });
  };
  const when = [byMonth ? 'الشهر' : 'التاريخ', byMonth ? monthName(date) : fullDay(date)];
  if (name) {
    info('المندوب', name, 400, 212, '#fff');
    info(...when, 154, 240, '#ffe08f');
    rule(283, 123, 47, 0.35);
  } else {
    info(...when, W / 2, 460, '#ffe08f');
  }

  let y = 183;
  if (status) {
    text(status, W / 2, y + 44, 19, { weight: 600, color: GOLD, max: W - 48 });
    y += 36;
  }

  const heading = (title, note = '') => {
    text(title, W - 28, y + 50, 24, { weight: 600, align: 'right' });
    if (note) text(note, 28, y + 50, 16.5, { weight: 400, color: '#cfc4ee', align: 'left' });
    y += 56;
  };
  const nothing = (message) => {
    slab('empty', 24, y + 24);
    text(message, W / 2, y + 74, 22, { weight: 600, color: GOLD });
    y += 108;
  };
  // المنتجات على قواعدها الزجاج، والصافي تحتها. الخلفية صورة بعرض التقرير تبدأ من خلف العنوان.
  const scene = (part) => {
    const top = y - 58;
    slabs.push(() => {
      const image = images[part];
      c.globalCompositeOperation = 'lighten';
      c.drawImage(image, 0, top, image.width / 2, image.height / 2);
      c.globalCompositeOperation = 'source-over';
    });
  };
  // رقم في منتصف x، وmiddle هو منتصف ارتفاعه. الرقم الطويل يصغر ليناسب العرض.
  const figure = (part, value, x, middle, max, scale = 1) => {
    const { k, pad, h, mid, gap, at, digit } = FIGURES[part === 'net' ? 'net' : 'sale'];
    const cells = [...value].map((ch) => at[ch] ?? digit(Number(ch)));
    const wide = (cells.reduce((w, [, cell]) => w + cell + gap, 0) - gap) / k;
    const z = Math.min(scale, max / wide) / k;
    let left = x - (wide * z * k) / 2;
    words.push(() => {
      for (const [from, cell] of cells) {
        c.drawImage(images[`fig_${part}`], from - pad, 0, cell + pad * 2, h, left - pad * z, middle - mid * z, (cell + pad * 2) * z, h * z);
        left += (cell + gap) * z;
      }
    });
  };
  // مبيعات اليوم والإجمالي بنفس الحجم، فالكرتون تحت الكرتون والشدة تحت الشدة.
  const sale = (part, value, x, middle, max) => {
    const unit = part === 'pack' ? 'شدة' : 'كرتون', uw = measure(unit, 23, 600), room = max - uw - 8;
    const wide = Math.min(room, [...value].length * 28.4 - 1);
    const left = x - (uw + 8 + wide) / 2;
    text(unit, left, middle + 13, 23, { weight: 600, align: 'left', color: part === 'pack' ? '#d9c0ff' : '#a5eef6' });
    figure(part, value, left + uw + 8 + wide / 2, middle, room);
  };
  const sold = (t) => {
    const both = t.cartons && t.packs;
    const add = (part, count, x) => sale(part, String(count), both ? x : W / 2, y + 176, both ? 236 : 440);
    scene(both ? 'both' : t.cartons ? 'carton' : 'pack');
    if (t.cartons) add('carton', t.cartons, 402);
    if (t.packs) add('pack', t.packs, 138);
    y += 189;
  };
  const total = (t) => {
    scene('total');
    sale('carton', String(t.cartons), 402, y + 176, 236);
    sale('pack', String(t.packs), 138, y + 176, 236);
    figure('net', t.text, W / 2, y + 379, 304, 0.88);
    y += 436;
  };

  // ما بيع في اليوم كما هو، كرتون أو شدة، بدون تحويل. واليوم بدون بيع مكتوب في السطر الذي فوق.
  if (!byMonth && !d.empty) {
    heading('مبيعات اليوم');
    sold(d);
  }

  // كم كرتون وكم شدة من أول الشهر حتى يوم التقرير، ثم الصافي بالكرتون.
  const mo = date.getMonth() + 1;
  const range = date.getDate() === 1 ? `1/${mo}` : `من 1/${mo} إلى ${date.getDate()}/${mo}`;
  heading(byMonth ? 'إجمالي مبيعات الشهر' : 'إجمالي المبيعات حتى اليوم', byMonth ? '' : range);
  if (m.empty) nothing('لا يوجد بيع');
  else total(m);

  heading('التحصيل');
  if (monthCash) {
    y += 26;
    slab('cash', 24, y);
    const column = (label, value, x, h, max) => {
      text(label, x, y + 41, 22);
      amount(formatMoney(value), 'ريال', x, y + 89.5 - h / 2, h, 20, max);
    };
    if (byMonth) column('إجمالي الشهر', monthCash, W / 2, 66, 440);
    else {
      // الرقمان بنفس الحجم: الأطول يحدد حجم الاثنين.
      const room = 212 - 12 - measure('ريال', 20, 600);
      const h = Math.min(57, ...[dayCash, monthCash].map((v) => (57 * room) / numberWidth(formatMoney(v), 57)));
      column('تحصيل اليوم', dayCash, 393, h, 212);
      column('الإجمالي حتى اليوم', monthCash, 147, h, 212);
      rule(270, y + 26, 96, 0.4);
    }
    y += 134;
  } else nothing('لا يوجد تحصيل');

  canvas.width = W * 2;
  canvas.height = (y + 29) * 2;
  c.scale(2, 2);
  c.direction = 'rtl';
  c.fillStyle = '#08080d';
  c.fillRect(0, 0, W, y + 29);
  c.drawImage(images.head, 0, 0, W, images.head.height / 2);
  slabs.forEach((draw) => draw());
  words.forEach((draw) => draw());

  const who = repName.get().replace(/[^\p{L}\p{M}\p{N} ]/gu, '').trim();
  return bothFiles(canvas, `تقرير ${who || 'المبيعات'} ${stamp(date, byMonth)}`);
}
