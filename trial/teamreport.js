// صورة تقرير الفريق: الإجمالي وجدول كل المناديب.
import { formatMoney, fullDay, monthName } from './logic.js';
import { loadFonts, loadImage } from './report.js';

const W = 540;

export async function drawTeam(data, byMonth, date) {
  const [bg, logo] = await Promise.all([loadImage('../img/scene_bg.webp'), loadImage('../img/logo.png'), loadFonts()]);
  const rows = data.rows;
  const line = 42;
  const table = 258;
  const H = table + 40 + line * (rows.length + 1) + 56;
  const canvas = document.createElement('canvas');
  canvas.width = W * 2;
  canvas.height = H * 2;
  const c = canvas.getContext('2d');
  c.scale(2, 2);
  c.direction = 'rtl';
  c.fillStyle = '#0d0d14';
  c.fillRect(0, 0, W, H);

  const text = (value, x, y, size, color = '#fff', { align = 'center', weight = 700, max } = {}) => {
    const font = (s) => { c.font = `${weight} ${s}px Readex, system-ui, "Noto Sans Arabic", sans-serif`; };
    font(size);
    const wide = c.measureText(value).width;
    if (max && wide > max) font((size * max) / wide);
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(value, x, y);
  };
  const box = (x, y, w, h, r, fill) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fillStyle = fill; c.fill(); };

  // الرأس
  c.save();
  c.beginPath();
  c.rect(0, 0, W, 104);
  c.clip();
  const h = (W / bg.width) * bg.height;
  c.drawImage(bg, 0, (104 - h) / 2, W, h);
  c.fillStyle = 'rgba(3,24,34,.42)';
  c.fillRect(0, 0, W, 104);
  c.restore();
  c.drawImage(logo, 28, 18, (68 * logo.width) / logo.height, 68);
  text('تقرير الفريق', W - 28, 48, 29, '#fff', { align: 'right' });
  text(byMonth ? monthName(date) : fullDay(date), W - 28, 80, 19, '#d8f4ff', { align: 'right', weight: 600 });

  // الإجمالي
  const total = (x, fill, label, value, unit, color) => {
    box(x, 122, 238, 116, 20, fill);
    text(label, x + 119, 151, 17, '#dfe6f5', { weight: 600 });
    text(value, x + 119, 197, 42, color, { max: 210 });
    text(unit, x + 119, 224, 17, '#dfe6f5', { weight: 600 });
  };
  total(278, '#1a2a4a', 'صافي المبيعات', data.t.text, 'كرتون', '#ffe08a');
  total(24, '#123524', 'التحصيل', formatMoney(data.cash), 'ريال', '#4fe39a');

  // الجدول
  const cols = [[W - 28, 'right', 150], [326, 'center', 64], [250, 'center', 56], [170, 'center', 74], [72, 'center', 100]];
  const put = (cells, y, size, colors, weight) => cells.forEach((v, i) => text(v, cols[i][0], y, size, colors[i] || colors[0], { align: cols[i][1], max: cols[i][2], weight }));
  put(['المندوب', 'كرتون', 'شدة', 'الصافي', 'ريال'], table + 26, 15.5, ['#b9b4c8'], 600);
  let y = table + 40;
  for (const r of rows) {
    c.fillStyle = 'rgba(255,255,255,.12)';
    c.fillRect(20, y, W - 40, 1);
    const color = r.none ? '#ffc857' : '#fff';
    put([r.name, String(r.t.cartons), String(r.t.packs), r.t.text, formatMoney(r.cash)], y + 28, 19, [color, color, color, color, r.none ? '#ffc857' : '#4fe39a']);
    y += line;
  }
  box(14, y, W - 28, line, 12, '#33275a');
  put(['الكل', String(data.t.cartons), String(data.t.packs), data.t.text, formatMoney(data.cash)], y + 28, 20, ['#fff', '#fff', '#fff', '#ffe08a', '#4fe39a']);
  text('تطبيق صحتك تجربة', W / 2, H - 20, 14, '#a9a3bb', { weight: 400 });

  const blob = await new Promise((ok) => { canvas.toBlob(ok, 'image/png'); });
  const stamp = `${date.getFullYear()}-${date.getMonth() + 1}${byMonth ? '' : `-${date.getDate()}`}`;
  return new File([blob], `sehtak-team-${stamp}.png`, { type: 'image/png' });
}
