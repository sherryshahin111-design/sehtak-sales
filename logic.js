// الحسابات والحفظ. نفس قواعد نسخة الأندرويد.
export const PACKS_PER_CARTON = 2;

export const SIZES = { quarter: 'ربع', half: 'نص', riyal: 'ريال' };
export const UNITS = {
  carton: { one: 'كرتون', many: 'كراتين', sizes: ['quarter', 'half', 'riyal'] },
  pack: { one: 'شدة', many: 'شدات', sizes: ['quarter', 'half'] },
};

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو',
  'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export const sameDay = (a, b) => a.toDateString() === b.toDateString();
export const sameMonth = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
export const dayName = (d) => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
export const weekday = (d) => DAYS[d.getDay()];
export const isoDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** وقت العملية: اليوم المختار بساعة التسجيل الحالية. */
export function timeOn(day) {
  const now = new Date();
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(),
    now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
}
export const fullDay = (d) => `${dayName(d)} ${d.getFullYear()}`;
export const monthName = (d) => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const timeText = (d) =>
  `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'ص' : 'م'}`;

/** "1 كرتون" ، "5 كراتين" ، "12 كرتون" */
export function countText(n, unit) {
  const r = n % 100;
  return `${n} ${r >= 3 && r <= 10 ? UNITS[unit].many : UNITS[unit].one}`;
}

export const formatNumber = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/** كل الحساب بأعداد صحيحة (بوحدة الشدة) حتى لا تظهر أخطاء كسور. */
export function totals(sales, size) {
  let cartons = 0;
  let packs = 0;
  for (const s of sales) {
    if (size && s.size !== size) continue;
    if (s.unit === 'carton') cartons += s.quantity;
    else packs += s.quantity;
  }
  const inPacks = cartons * PACKS_PER_CARTON + packs;
  const cartonShare = inPacks ? Math.round((cartons * PACKS_PER_CARTON * 1000) / inPacks) : 0;
  const words = [
    cartons && countText(cartons, 'carton'),
    packs && countText(packs, 'pack'),
  ].filter(Boolean).join(' + ');
  return {
    cartons,
    packs,
    empty: inPacks === 0,
    value: inPacks / PACKS_PER_CARTON,
    text: formatNumber(inPacks / PACKS_PER_CARTON),
    packsText: formatNumber(packs / PACKS_PER_CARTON),
    words: words || '0',
    cartonPercent: formatNumber(cartonShare / 10),
    packPercent: formatNumber(inPacks ? (1000 - cartonShare) / 10 : 0),
  };
}

/** المبالغ بالهللة: 125050 تصبح "1,250.50" */
export function formatMoney(halalas) {
  const whole = String(Math.floor(halalas / 100)).replace(/\B(?=(\d{3})+$)/g, ',');
  const rest = halalas % 100;
  return rest ? `${whole}.${String(rest).padStart(2, '0')}` : whole;
}

/** الفاصلة قبل 3 أرقام للآلاف (1,250) ، وقبل أقل من ذلك عشرية (12,5). */
export function parseMoney(text) {
  const plain = text.replace(/^(\d+),(\d{3})(?=\.|$)/, '$1$2').replace(',', '.');
  const m = /^(\d*)(?:\.(\d{0,2}))?$/.exec(plain);
  return m ? Number(m[1] || 0) * 100 + Number((m[2] || '').padEnd(2, '0')) : 0;
}

export const sumCash = (list) => list.reduce((t, c) => t + c.halalas, 0);

/** ٥ و ۵ تصبح 5 */
export const englishDigits = (text) =>
  text.replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660)
    .replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 0x6f0);

export const cleanCount = (text) => englishDigits(text).replace(/\D/g, '').slice(0, 4);

export function cleanMoney(text, previous) {
  const t = englishDigits(text).replace(/٫/g, '.').replace(/،/g, ',').replace(/[^\d.,]/g, '');
  return /^\d{0,7}([.,]\d{0,2})?$/.test(t) || /^\d{1,4},\d{3}(\.\d{0,2})?$/.test(t) ? t : previous;
}

// ---- الحفظ على الجوال: كل شهر في خانة مستقلة ----

const monthId = (d) => d.getFullYear() * 100 + d.getMonth() + 1;

function read(key, parse) {
  let rows = [];
  try { rows = JSON.parse(localStorage.getItem(key)) || []; } catch { /* خانة تالفة */ }
  return rows.map((row) => parse(String(row).split(','))).filter(Boolean);
}

function write(key, rows) {
  if (rows.length) localStorage.setItem(key, JSON.stringify(rows));
  else localStorage.removeItem(key);
}

function box(prefix, parse, format) {
  const months = new Map();
  const load = (id) => {
    if (!months.has(id)) months.set(id, read(prefix + id, parse));
    return months.get(id);
  };
  const save = (id) => write(prefix + id, load(id).map(format));
  return {
    month: (d) => [...load(monthId(d))],
    day: (d) => load(monthId(d)).filter((x) => sameDay(x.time, d)),
    add(item) {
      const id = monthId(item.time);
      load(id).push(item);
      try { save(id); } catch (e) { load(id).pop(); throw e; }
    },
    remove(item) {
      const id = monthId(item.time);
      const i = load(id).indexOf(item);
      if (i >= 0) { load(id).splice(i, 1); save(id); }
      return i;
    },
    restore(i, item) {
      const id = monthId(item.time);
      load(id).splice(i, 0, item);
      save(id);
    },
    clearDay(d) {
      const id = monthId(d);
      months.set(id, load(id).filter((x) => !sameDay(x.time, d)));
      save(id);
    },
  };
}

const validTime = (text) => (Number(text) > 0 ? new Date(Number(text)) : null);

export const sales = box(
  'sales_',
  ([size, unit, quantity, time]) => {
    const t = validTime(time);
    return SIZES[size] && UNITS[unit] && Number(quantity) > 0 && t
      ? { size, unit, quantity: Number(quantity), time: t } : null;
  },
  (s) => [s.size, s.unit, s.quantity, s.time.getTime()].join(','),
);

export const cash = box(
  'cash_',
  ([halalas, time]) => {
    const t = validTime(time);
    return Number(halalas) > 0 && t ? { halalas: Number(halalas), time: t } : null;
  },
  (c) => [c.halalas, c.time.getTime()].join(','),
);

export function firstMonth() {
  let first = monthId(new Date());
  for (const key of Object.keys(localStorage)) {
    const m = /^(?:sales|cash)_(\d{6})$/.exec(key);
    if (m) first = Math.min(first, Number(m[1]));
  }
  return new Date(Math.floor(first / 100), (first % 100) - 1, 1);
}

export const repName = {
  get: () => localStorage.getItem('rep_name') || '',
  set: (v) => localStorage.setItem('rep_name', v.trim()),
};

/** يوضح للمشرف أن النقص حقيقي وليس نسياناً. فارغ لو فيه بيع وتحصيل. */
export function statusText(hasSales, hasCash, byMonth) {
  if (hasSales && hasCash) return '';
  const when = byMonth ? 'في هذا الشهر' : 'في هذا اليوم';
  if (hasSales) return `يوجد بيع، ولا يوجد تحصيل ${when}`;
  if (hasCash) return `يوجد تحصيل، ولا يوجد بيع ${when}`;
  return `لا يوجد بيع ولا تحصيل ${when}`;
}

export function summaryText(byMonth, date) {
  const list = byMonth ? sales.month(date) : sales.day(date);
  const money = sumCash(byMonth ? cash.month(date) : cash.day(date));
  const t = totals(list);
  const lines = [
    `*مبيعات صحتك - ${byMonth ? 'شهر' : 'يوم'}*`,
    byMonth ? monthName(date) : fullDay(date),
    '',
    `*الإجمالي المكافئ: ${t.text} كرتون*`,
    `كراتين فعلية: ${t.cartons} (${t.cartonPercent}%)`,
    `شدات فعلية: ${t.packs} (${t.packPercent}%)`,
    '',
    '*تفصيل الأحجام*',
    ...Object.keys(SIZES).map((size) => {
      const s = totals(list, size);
      return `• ${SIZES[size]}: ${s.empty ? 'لا يوجد' : s.words}`;
    }),
  ];
  lines.push('', money ? `*التحصيل: ${formatMoney(money)} ريال*` : '*التحصيل: لا يوجد*');
  return lines.join('\n');
}
