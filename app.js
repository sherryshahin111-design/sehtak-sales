import { bossScreens, esc } from './boss.js';
import { askOpen, awaited, changedLocally, cloud, login, logout, me, owner, shut, shutDay, sync, waiting } from './cloud.js';
import {
  backupTime, decodeBackup, encodeBackup, hooks, isBlank, restoreBackup,
  SIZES, UNITS, cash, cleanCount, cleanMoney, countText, dayName, englishDigits, firstMonth, formatMoney, fullDay,
  monthName, parseMoney, repName, sales, sameDay, sameMonth, sumCash, summaryText, timeOn, timeText, totals, weekday,
} from './logic.js';
import { drawReport } from './report.js';
import { store } from './store.js';

const $ = (selector, root = document) => root.querySelector(selector);
const frame = $('#screen');
if (!$('.pane', frame)) frame.innerHTML = '<main class="pane"></main>';
let screen = $('.pane', frame); // الشاشة المفتوحة، وأثناء السحب تكون الشاشة الجاية
const icon = (path, attrs = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${attrs}>${path}</svg>`;
const ICON = {
  lock: icon('<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  tick: icon('<path d="M5 12.5l4.5 4.5L19 7.5" stroke-width="3"/>', 'class="tick"'),
  bin: icon('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  money: icon('<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/>'),
  send: icon('<path d="M4 12L20 4l-4 16-5-6z"/>'),
  right: icon('<path d="M9 5l7 7-7 7"/>'),
  down: icon('<path d="M7 10l5 5 5-5"/>'),
  left: icon('<path d="M15 5l-7 7 7 7"/>'),
  photo: icon('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.500" cy="9.500" r="1.800"/><path d="M4 17.500l5-4.500 4 3.500 3-2.500 4.500 4"/>'),
  file: icon('<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>'),
  chat: icon('<path d="M4 20l1.300-4A8 8 0 1 1 8.500 19z"/>'),
  cloud: icon('<path d="M7 18a4.500 4.500 0 0 1-.5-9 6 6 0 0 1 11.500 1.500A3.800 3.800 0 0 1 17.500 18zM9.500 13.500l2 2 3.500-3.800"/>'),
  safe: icon('<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5"/>'),
  back: icon('<path d="M4 12a8 8 0 1 0 2.500-5.800M4 4v4.500h4.500M12 8v4.500l3 2"/>'),
};

const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const state = {
  tab: 'sell', unit: null, size: null, count: '', money: '',
  byMonth: false, date: new Date(), details: false,
  pastDay: null, // يوم فات يجري التسجيل عليه، والوضع العادي null = اليوم
};

// ---- أجزاء مشتركة ----

/** المشهد أعلى الشاشة. زر التاريخ يظهر في التسجيل والتحصيل لاختيار يوم فات. */
function sceneTop(small, day) {
  const name = day && dayName(day);
  return `<header class="scene ${small ? 'small' : ''} ${state.pastDay ? 'past' : ''}"><div class="art"></div>
    ${day ? `<button class="pill" id="day" aria-label="اختيار يوم فات، المختار ${name}">${name}${ICON.down}</button>` : ''}</header>`;
}

const backToToday = '<button class="back" id="today">رجوع للنهارده</button>';

function bindEntryHero() {
  const setDay = (day) => { state.pastDay = day && !sameDay(day, new Date()) ? day : null; render(); };
  $('#day').onclick = async () => {
    const now = new Date();
    const first = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
    const day = await pickDay(state.pastDay || now, first);
    if (day) setDay(day);
  };
  if ($('#today')) $('#today').onclick = () => setDay(null);
}

/** تقويم داخل التطبيق: الضغط على اليوم يختاره فوراً بدون زر تأكيد. */
function pickDay(selected, first) {
  const box = $('#dialog');
  const now = new Date();
  let month = new Date(selected.getFullYear(), selected.getMonth(), 1);
  const go = (step) => new Date(month.getFullYear(), month.getMonth() + step, 1);
  return new Promise((done) => {
    let chosen = null;
    const draw = () => {
      const [y, m] = [month.getFullYear(), month.getMonth()];
      const blanks = (month.getDay() + 1) % 7; // الأسبوع يبدأ السبت
      const days = Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => new Date(y, m, i + 1));
      box.innerHTML = `<h2>اختار اليوم</h2>
        <div class="months"><button id="before" aria-label="الشهر السابق" ${month <= first ? 'disabled' : ''}>${ICON.right}</button>
          <b>${monthName(month)}</b>
          <button id="after" aria-label="الشهر التالي" ${sameMonth(month, now) ? 'disabled' : ''}>${ICON.left}</button></div>
        <div class="days">${['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'].map((d) => `<i>${d}</i>`).join('')}${'<span></span>'.repeat(blanks)}
          ${days.map((d) => `<button data-pick="${d.getDate()}" aria-label="${dayName(d)}" ${d > now || d < first ? 'disabled' : ''}
            class="${sameDay(d, selected) ? 'on' : ''} ${sameDay(d, now) ? 'now' : ''}">${d.getDate()}</button>`).join('')}</div>
        <button class="link" id="close">إلغاء</button>`;
      $('#before').onclick = () => { month = go(-1); draw(); };
      $('#after').onclick = () => { month = go(1); draw(); };
      $('#close').onclick = () => box.close();
      box.querySelectorAll('[data-pick]').forEach((b) => {
        b.onclick = () => { chosen = new Date(y, m, Number(b.dataset.pick)); box.close(); };
      });
    };
    box.className = 'cal';
    box.onclick = (e) => { if (e.target === box) box.close(); };
    box.onclose = () => { box.className = ''; box.onclick = null; box.innerHTML = ''; done(chosen); };
    draw();
    box.showModal();
    $('.on', box)?.focus();
  });
}

// عرض كل رقم ذهبي مجسم، بارتفاع 240.
const GOLD = { 0: 137, 1: 105, 2: 123, 3: 126, 4: 137, 5: 132, 6: 135, 7: 121, 8: 139, 9: 135, '.': 60, ',': 70 };
const GOLD_FILE = { '.': 'd', ',': 'c' };
const SCENE = 253; // ارتفاع مشهد التسجيل لعرض 360
const SMALL = 192; // ومشهد التحصيل

/** رقم ذهبي مجسم منتصفه cx و cy، يصغر وحده كلما طال فلا يتعدى room. */
function gold(text, cx, cy, room, tall) {
  const width = [...text].reduce((w, ch) => w + GOLD[ch] / 240 - 0.04, 0);
  const h = Math.min(tall, room / width);
  let x = cx - (width * h) / 2;
  return [...text].map((ch) => {
    const image = `<image href="img/gold_${GOLD_FILE[ch] || ch}.webp" x="${x - 0.145 * h}" y="${cy - h / 2}" width="${((GOLD[ch] + 60) * h) / 240}" height="${(270 * h) / 240}"/>`;
    x += (GOLD[ch] / 240 - 0.04) * h;
    return image;
  }).join('');
}

const words = (text, x, y, size, color) => `<text x="${x}" y="${y}" font-size="${size}" fill="${color}">${text}</text>`;

/** قوس من الدايرة، والبداية من فوق. a و b من 0 إلى 1. */
function arc(cx, cy, r, a, b, stroke, width, more = '') {
  if (b - a >= 1) return `<circle cx="${cx}" cy="${cy}" r="${r}" stroke="${stroke}" stroke-width="${width}" ${more}/>`;
  const at = (t) => `${(cx + r * Math.sin(2 * Math.PI * t)).toFixed(2)} ${(cy - r * Math.cos(2 * Math.PI * t)).toFixed(2)}`;
  const to = Math.max(b, a + 0.004);
  return `<path d="M${at(a)}A${r} ${r} 0 ${to - a > 0.5 ? 1 : 0} 1 ${at(to)}" stroke="${stroke}" stroke-width="${width}" ${more}/>`;
}

/** الدايرة: الصافي في النص، والأزرق نصيب الكراتين، والبنفسجي نصيب الشدات. */
function ring(t, report, label) {
  const [cx, cy, r] = [270, 121, 59];
  const gap = 0.028;
  const share = t.empty ? 0 : t.cartons / t.value;
  const seen = Math.min(0.93, Math.max(0.07, share)); // النصيب الصغير جداً يظل ظاهراً
  const blue = ['#38bdff', '#07466f', 'url(#blue)'];
  const violet = ['#b06bff', '#3f1785', 'url(#violet)'];
  const parts = t.empty ? [[0, 1, ['#544d6e', '#1d1930', '#3d3754']]]
    : share === 1 ? [[0, 1, blue]] : share === 0 ? [[0, 1, violet]]
      : [[gap, seen - gap, blue], [seen + gap, 1 - gap, violet]];
  const all = (dy, color, more) => parts.map(([a, b, c]) => arc(cx, cy + dy, r, a, b, c[color], 13, more)).join('');
  return `<circle cx="${cx}" cy="${cy}" r="65.5" fill="#0e0b1e" fill-opacity=".95"/>
    ${t.empty ? '' : all(0, 0, 'filter="url(#glow)" opacity=".85"')}${all(5, 1)}${all(0, 2)}
    ${arc(cx, cy, r + 3.1, 0.03, 0.25, '#fff', 2.2, 'stroke-opacity=".7"')}
    ${report // "صافي كرتون" تكفي، فلا تتكرر الكلمة تحت الرقم
    ? words(label || 'صافي كرتون', cx, cy - 17, label ? 13 : 14, '#fff') + gold(t.text, cx, cy + 14, 94, 50)
    : words('إجمالي مبيعاتي', cx, cy - 22, 11.8, '#fff') + gold(t.text, cx, cy + 7, 89, 50) + words('كرتون', cx, cy + 40, 14, '#ffdf8f')}`;
}

function gem(name, count, x, y) {
  const size = Math.min(28, 60 / (String(count).length * 0.6));
  return `<image href="img/gem_${name}.webp" x="${x - 14}" y="${y - 14}" width="100" height="84"/>
    <text class="num" x="${x + 36}" y="${y + 29}" font-size="${size}" fill="#fff">${count}</text>`;
}

/** مشهد التسجيل ومبيعاتي: اللوجو والإزازة شمال، والدايرة والمربعين يمين. */
function drawScene(t, report, label) {
  const box = $('.scene');
  const width = box.clientWidth;
  // في مبيعاتي لا يوجد زر تاريخ، فترتفع الدايرة مكانه.
  const up = report ? 53 : 0;
  const design = SCENE - up;
  // المشهد يأخذ المساحة الباقية، بشرط أن يظهر زر الإضافة وآخر إضافة كاملين.
  const last = $('.line', screen) ? 0 : 55;
  const room = tallest() - navSpace - parseFloat(getComputedStyle(box).paddingTop) - $('.body').offsetHeight - last - 4;
  const k = report ? smallScale(width) : Math.max(tallest() <= 600 ? 0.66 : 0.76, Math.min(width / 360, 1.25, room / SCENE));
  // العمود اليمين على هامش الشاشة، والإزازة في منتصف الباقي.
  const column = width - 16 - 345 * k;
  const middle = (column + 195 * k) / 2;
  $('.art', box).innerHTML = `<svg width="${width}" height="${design * k}" role="img" aria-label="${report ? 'صافي' : 'إجمالي مبيعاتي'} ${t.text} كرتون: ${t.cartons} كرتون و ${t.packs} شدة">
    <defs><linearGradient id="blue" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="55" y2="187"><stop stop-color="#6fd3ff"/><stop offset="1" stop-color="#0c6fb8"/></linearGradient>
      <linearGradient id="violet" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="55" y2="187"><stop stop-color="#cfa0ff"/><stop offset="1" stop-color="#5a27b8"/></linearGradient>
      <filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter></defs>
    ${bottleAndLogo(middle, design * k, (k * design) / SCENE)}
    <g transform="translate(${column} ${-up * k}) scale(${k})">${ring(t, report, label)}${gem('carton', t.cartons, 273, 197)}${gem('pack', t.packs, 195, 197)}</g></svg>`;
  if (!report) placeDay(column + 270 * k);
}

/** مشهد التحصيل ومبيعاتي بعرض الشاشة، ويصغر على الجوالات القصيرة. */
const smallScale = (width) => Math.min(width / 360, tallest() <= 600 ? 0.8 : tallest() <= 700 ? 0.9 : 1.2);

/** الإزازة واقفة على bottom، واللوجو فوقها. */
function bottleAndLogo(middle, bottom, k) {
  const size = 0.84 * k;
  return `<image href="img/scene_bottle.webp" x="${middle - 104 * size}" y="${bottom - 367 * size}" width="${208 * size}" height="${370 * size}"/>${logo(middle, k)}`;
}

const logo = (middle, k) => `<image class="logo" href="img/logo.png" x="${middle - 22 * k}" y="0" width="${44 * k}" height="${45.6 * k}"/>`;

/** التاريخ أعلى الدايرة أو الإطار، في منتصفه. */
function placeDay(middle) {
  const day = $('.scene .pill');
  day.style.left = `${Math.min(middle - day.offsetWidth / 2, $('.scene').clientWidth - 16 - day.offsetWidth)}px`;
}

/** مشهد التحصيل: الفلوس شمال، والتاريخ والمجموع في إطار ذهبي يمين. */
function drawCash(label, text, note) {
  const box = $('.scene');
  const width = box.clientWidth;
  const k = smallScale(width);
  const column = width - 16 - 349 * k;
  const middle = (column + 191 * k) / 2;
  $('.art', box).innerHTML = `<svg width="${width}" height="${SMALL * k}" role="img" aria-label="${label} ${text} ريال، ${note}">
    <ellipse class="water" cx="${middle}" cy="${165 * k}" rx="${84 * k}" ry="${17 * k}"/><ellipse class="wave" cx="${middle}" cy="${165 * k}" rx="${80 * k}" ry="${15.5 * k}"/><ellipse class="wave" cx="${middle}" cy="${165 * k}" rx="${63 * k}" ry="${11.5 * k}"/>
    <image class="coins" href="img/coins.webp" x="${middle - 69 * k}" y="${68 * k}" width="${138 * k}" height="${99 * k}"/>${logo(middle, 0.86 * k)}
    <g transform="translate(${column}) scale(${k})"><image href="img/total_cash.webp" x="145" y="3" width="250" height="196"/>
      ${words(label, 270, 72, 15, '#fff')}${gold(text, 270, 107, 130, 58)}${words('ريال', 270, 143, 15, '#ffdf8f')}
      <rect x="218" y="164" width="104" height="23" rx="11.5" fill="#08080d" fill-opacity=".62"/>${words(note, 270, 180, 13, '#e6f8ff')}</g></svg>`;
  placeDay(column + 270 * k);
}

// لوحة المفاتيح تصغّر الشاشة في بعض المتصفحات، فنحتفظ بالارتفاع الكامل.
const full = { width: 0, height: 0 };
function tallest() {
  if (innerWidth !== full.width) Object.assign(full, { width: innerWidth, height: 0 });
  full.height = Math.max(full.height, innerHeight);
  return full.height;
}
let navSpace = 0;

const cashLines = (list, locked) => list.map((c, i) => `<div class="line"><b>${formatMoney(c.halalas)} ريال</b>
  <time>${timeText(c.time)}</time>${locked ? '' : `<button class="del" data-cash="${i}" aria-label="حذف التحصيل">${ICON.bin}</button>`}</div>`)
  .reverse().join('');

function notice(text, undo) {
  const box = $('#notice');
  box.innerHTML = `<span></span>${undo ? '<button>تراجع</button>' : ''}`;
  $('span', box).textContent = text;
  if (undo) $('button', box).onclick = () => { undo(); box.classList.remove('on'); render(); };
  box.classList.add('on');
  clearTimeout(notice.timer);
  notice.timer = setTimeout(() => box.classList.remove('on'), 3500);
}

function save(action) {
  try {
    action();
    navigator.storage?.persist?.();
    return true;
  } catch {
    notice('لم يُحفظ: ذاكرة المتصفح ممتلئة أو التصفح خاص');
    return false;
  }
}

function ask(html, who) {
  const box = $('#dialog');
  box.innerHTML = `<form method="dialog">${html}</form>`;
  if (who) $('.who', box).textContent = who;
  box.returnValue = '';
  box.showModal();
  return new Promise((done) => { box.onclose = () => done(box.returnValue === 'ok'); });
}

function removeWithUndo(store, item, text) {
  const index = store.remove(item);
  if (index < 0) return;
  render();
  notice(text, () => store.restore(index, item));
}

// ---- قفل اليوم ----

/** اليوم المعروض الآن: المختار في التسجيل، أو المفتوح في مبيعاتي. */
const openDay = () => (state.tab === 'report' ? (state.byMonth ? new Date() : state.date) : state.pastDay || new Date());

function markLock() {
  const b = $('#lock');
  if (!b) return;
  const done = Boolean(shut(openDay()));
  b.classList.toggle('done', done);
  b.innerHTML = done ? `${ICON.tick}<span>اتقفل</span>` : `${ICON.lock}<span>قفل اليوم</span>`;
}

const lockedLabel = (day) => (sameDay(day, new Date()) ? 'اليوم مقفول' : `${weekday(day)} مقفول`);

/** قفل اليوم بعد مراجعة أرقامه، أو طلب فتحه من المشرف. */
async function lockDay() {
  const day = openDay();
  const today = sameDay(day, new Date());
  if (!me.get()) {
    const yes = await ask(`<h2>سجّل دخولك الأول</h2><p>عشان أرقامك وقفل اليوم يوصلوا للمشرف.</p>
      <div class="acts"><button value="">بعدين</button><button class="ok" value="ok">دخول</button></div>`);
    if (yes) showLogin();
    return;
  }
  const done = shut(day);
  const sums = `<div class="sum"><p>المبيعات<b>${totals(sales.day(day)).text} كرتون</b></p>
    <p>التحصيل<b>${formatMoney(sumCash(cash.day(day)))} ريال</b></p></div>`;
  if (!done) {
    const yes = await ask(`<h2>تقفل ${today ? '' : 'يوم '}${dayName(day)}؟</h2>${sums}
      <p>راجع كويس. بعد القفل مش هتقدر تضيف أو تمسح، إلا لو المشرف فتحهولك.</p>
      <div class="acts"><button value="">لسه</button><button class="ok" value="ok">نعم، اقفل</button></div>`);
    if (!yes || shut(day)) return;
    let job;
    if (!save(() => { job = shutDay(day); })) return;
    render();
    await job;
    render();
    notice(!shut(day)?.sent ? 'اتقفل عندك، وهيوصل للمشرف أول ما النت يرجع' : today ? 'اليوم اتقفل ووصل للمشرف' : `${dayName(day)} اتقفل ووصل للمشرف`);
    return;
  }
  const more = !done.sent ? 'لسه ماوصلش للمشرف، مستني النت.'
    : done.asked ? 'طلبك وصل للمشرف. أول ما يفتحه هتقدر تعدّل.' : 'لو نسيت حاجة، المشرف بس اللي يقدر يفتحه.';
  const yes = await ask(`<h2>${today ? 'اليوم' : dayName(day)} اتقفل</h2>${sums}<p>قفلته الساعة ${timeText(done.at)}. ${more}</p>
    <div class="acts"><button value="">تمام</button><button class="ok" value="ok">${done.asked ? 'فكّره تاني' : 'اطلب فتحه'}</button></div>`);
  if (!yes) return;
  const error = await askOpen(day);
  render();
  notice(error ? 'الطلب ماوصلش، جرّب تاني والنت شغال' : shut(day) ? 'طلبك وصل للمشرف' : 'اتفتح، تقدر تعدّل دلوقتي');
}

// ---- شاشة التسجيل ----

function sellScreen() {
  const past = state.pastDay;
  const on = past || new Date();
  const locked = Boolean(shut(on));
  const last = sales.day(on).at(-1);
  // من أول الشهر حتى نفس اليوم المفتوح.
  const end = new Date(on.getFullYear(), on.getMonth(), on.getDate() + 1);
  const until = totals(sales.month(on).filter((s) => s.time < end));
  const tile = (kind, id, label) => {
    const picked = state[kind] === id;
    return `<button class="tile ${picked || !state[kind] ? '' : 'dim'}" data-${kind}="${id}" aria-pressed="${picked}"
      style="background-image:url(img/tile_${id}.jpg)">${picked ? ICON.tick : ''}<span>${label}</span></button>`;
  };
  const sizes = state.unit ? UNITS[state.unit].sizes : Object.keys(SIZES);
  screen.innerHTML = `${sceneTop(false, on)}
    <div class="body sell">
      <div class="day-row ${past ? 'past' : ''}"><p class="step" id="unit-step">${past ? 'بتسجل على يوم فات' : 'اختار النوع'}</p>
        ${past ? backToToday : ''}</div>
      <div class="row">${Object.keys(UNITS).map((u) => tile('unit', u, UNITS[u].one)).join('')}</div>
      <p class="step" id="size-step">اختار الحجم</p>
      <div class="row">${sizes.map((s) => tile('size', s, SIZES[s])).join('')}</div>
      <div class="stepper"><button class="glass" data-step="1" aria-label="زيادة">+</button>
        <input class="field" id="count" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" autocomplete="off" placeholder="اكتب العدد" aria-label="العدد">
        <button class="glass" data-step="-1" aria-label="إنقاص">−</button></div>
      <button class="glow" id="add"></button>
      ${last ? `<div class="line"><span class="grow">آخر إضافة: ${countText(last.quantity, last.unit)} ${SIZES[last.size]}</span>
        ${locked ? '' : '<button class="undo" id="undo">تراجع</button>'}</div>` : ''}
    </div>`;
  drawScene(until);
  bindEntryHero();
  const input = $('#count');
  const refresh = () => {
    const n = Number(state.count);
    if (input.value !== state.count) input.value = state.count;
    const missing = !state.unit ? 'اختار النوع' : !state.size ? 'اختار الحجم' : '';
    $('#add').textContent = locked ? lockedLabel(on) : !n ? 'إضافة' : missing || `إضافة ${countText(n, state.unit)} ${SIZES[state.size]}`;
    $('#add').classList.toggle('wait', locked || !n || Boolean(missing));
    // بعد كتابة العدد ينبّهك للخطوة الناقصة.
    $('#unit-step').classList.toggle('need', Boolean(n) && !state.unit);
    $('#size-step').classList.toggle('need', Boolean(n) && Boolean(state.unit) && !state.size);
    $('[data-step="-1"]').disabled = !n;
  };
  refresh();
  input.oninput = () => { state.count = cleanCount(input.value); input.value = state.count; refresh(); };
  // تحديد الرقم القديم لتكتب فوقه، إلا لو بدأت الكتابة فعلاً.
  input.onfocus = () => {
    const before = input.value;
    setTimeout(() => { if (input.value === before) input.setSelectionRange(0, 9); }, 0);
  };
  screen.querySelectorAll('[data-step]').forEach((b) => {
    b.onclick = () => {
      const n = Math.min(999999, Math.max(0, Number(state.count) + Number(b.dataset.step)));
      state.count = n ? String(n) : '';
      refresh();
    };
  });
  screen.querySelectorAll('[data-unit]').forEach((b) => {
    b.onclick = () => {
      state.unit = b.dataset.unit;
      if (!UNITS[state.unit].sizes.includes(state.size)) state.size = null;
      render();
    };
  });
  screen.querySelectorAll('[data-size]').forEach((b) => {
    b.onclick = () => { state.size = b.dataset.size; render(); };
  });
  $('#add').onclick = () => {
    if (shut(on)) { lockDay(); return; }
    const quantity = Number(state.count);
    if (!state.unit) { notice('اختار النوع: كرتون أو شدة'); return; }
    if (!state.size) { notice('اختار الحجم'); return; }
    if (!quantity) { input.focus(); return; }
    if (!save(() => sales.add({ size: state.size, unit: state.unit, quantity, time: past ? timeOn(past) : new Date() }))) return;
    // الخانة ترجع فاضية، فلا تُضاف كمية لم تُكتب.
    state.count = '';
    render();
  };
  if ($('#undo')) $('#undo').onclick = () => { sales.remove(last); render(); };
}

// ---- شاشة التحصيل ----

function cashScreen() {
  const past = state.pastDay;
  const now = new Date();
  const day = past || now;
  const today = cash.day(day);
  const locked = Boolean(shut(day));
  screen.innerHTML = `${sceneTop(true, day)}
    <div class="body">
      ${past ? `<div class="day-row past"><p class="step">بتسجل على يوم فات</p>${backToToday}</div>` : ''}
      <div class="money"><input class="field" id="money" inputmode="decimal" enterkeyhint="done" autocomplete="off"
        placeholder="اكتب المبلغ" aria-label="المبلغ"><span>ريال</span></div>
      <button class="glow" id="add"></button>
      <p class="total-cash">إجمالي تحصيل ${sameMonth(day, now) ? 'الشهر' : monthName(day)}: ${formatMoney(sumCash(cash.month(day)))} ريال</p>
      <div class="list">${cashLines(today, locked)}</div>
    </div>`;
  drawCash(past ? `تحصيل ${weekday(past)}` : 'تحصيل اليوم', formatMoney(sumCash(today)),
    today.length ? `عمليات: ${today.length}` : 'لا يوجد بعد');
  bindEntryHero();
  const input = $('#money');
  const refresh = () => {
    const amount = parseMoney(state.money);
    input.value = state.money;
    $('.money span').hidden = !state.money;
    $('#add').textContent = locked ? lockedLabel(day) : amount ? `إضافة ${formatMoney(amount)} ريال` : 'إضافة تحصيل';
    $('#add').classList.toggle('wait', locked || !amount);
  };
  refresh();
  input.oninput = () => { state.money = cleanMoney(input.value, state.money); refresh(); };
  $('#add').onclick = () => {
    if (shut(day)) { lockDay(); return; }
    const halalas = parseMoney(state.money);
    if (!halalas) { input.focus(); return; }
    if (!save(() => cash.add({ halalas, time: past ? timeOn(past) : new Date() }))) return;
    state.money = '';
    render();
  };
  bindCash(today);
}

function bindCash(list) {
  screen.querySelectorAll('[data-cash]').forEach((b) => {
    const item = list[b.dataset.cash];
    b.onclick = () => removeWithUndo(cash, item, `حُذف تحصيل ${formatMoney(item.halalas)} ريال`);
  });
}

// ---- شاشة مبيعاتي ----

function reportScreen() {
  const { byMonth, date } = state;
  const now = new Date();
  const list = byMonth ? sales.month(date) : sales.day(date);
  const money = byMonth ? cash.month(date) : cash.day(date);
  const t = totals(list);
  const hasData = list.length + money.length > 0;
  const current = byMonth ? sameMonth(date, now) : sameDay(date, now);
  const move = (step) => (byMonth
    ? new Date(date.getFullYear(), date.getMonth() + step, 1)
    : new Date(date.getFullYear(), date.getMonth(), date.getDate() + step));
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const hint = current ? (byMonth ? 'هذا الشهر' : 'اليوم') : !byMonth && sameDay(date, yesterday) ? 'أمس' : '';

  screen.innerHTML = `${sceneTop(true)}
    <div class="body">
      <div class="switch"><button data-month="" aria-pressed="${!byMonth}">يوم</button><button data-month="1" aria-pressed="${byMonth}">شهر</button></div>
      <div class="period"><button class="glass" id="prev" aria-label="السابق" ${move(-1) < firstMonth() ? 'disabled' : ''}>${ICON.right}</button>
        <${byMonth ? 'div' : 'button'} class="when">${hint ? `<small>${hint}</small>` : ''}${byMonth ? monthName(date) : dayName(date)}</${byMonth ? 'div' : 'button'}>
        <button class="glass" id="next" aria-label="التالي" ${current ? 'disabled' : ''}>${ICON.left}</button></div>
      <div class="row">${Object.keys(SIZES).map((s) => `<div class="tile tall" style="background-image:url(img/tile_${s}.jpg)">
        <span>${SIZES[s]}<small>${totals(list, s).words.split(' + ').map((w) => `<i ${w.length > 10 ? 'class="long"' : ''}>${w}</i>`).join('')}</small></span></div>`).join('')}</div>
      <div class="line cash-row">${ICON.money}التحصيل<b>${formatMoney(sumCash(money))} ريال</b></div>
      <button class="glow green" id="send">${ICON.send}إرسال للمشرف</button>
      <div class="cloud" id="cloud"></div>
      <div class="row">${hasData ? `<button class="link" id="more">${state.details ? 'إخفاء التفاصيل' : 'التفاصيل'}</button>` : ''}
        ${me.get() ? '' : `<button class="link" id="backup">${ICON.safe}نسخة احتياطية</button>`}</div>
        <div class="row links"><button class="link" id="out">${me.get() ? 'تسجيل خروج' : cloud.state === 'auth' ? 'الدخول انتهى، ادخل تاني' : 'تسجيل دخول (مندوب أو مشرف)'}</button></div>
      ${hasData && state.details ? details(list, money, t) : ''}
    </div>`;

  drawScene(t, true);
  screen.querySelectorAll('[data-month]').forEach((b) => {
    b.onclick = () => { state.byMonth = Boolean(b.dataset.month); render(); };
  });
  $('#prev').onclick = () => { state.date = move(-1); render(); };
  $('#next').onclick = () => { state.date = move(1); render(); };
  if (!byMonth) {
    $('.when').onclick = async () => {
      const day = await pickDay(date, firstMonth());
      if (day) { state.date = day; render(); }
    };
  }
  $('#send').onclick = () => openReport();
  if ($('#backup')) $('#backup').onclick = openBackup;
  $('#out').onclick = () => (me.get() ? leave() : showLogin());
  showCloud();
  if (!hasData) return;
  $('#more').onclick = () => { state.details = !state.details; render(); };
  if (!state.details) return;
  bindCash(money);
  $('#copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(summaryText(byMonth, date));
      notice('تم نسخ الملخص');
    } catch { notice('لم يتم النسخ'); }
  };
  screen.querySelectorAll('[data-sale]').forEach((b) => {
    const s = list[b.dataset.sale];
    b.onclick = () => removeWithUndo(sales, s, `حُذفت: ${countText(s.quantity, s.unit)} ${SIZES[s.size]}`);
  });
  screen.querySelectorAll('[data-day]').forEach((b) => {
    b.onclick = () => {
      state.date = new Date(date.getFullYear(), date.getMonth(), Number(b.dataset.day));
      state.byMonth = false;
      render();
      scrollTo(0, 0);
    };
  });
  if ($('#clear')) {
    $('#clear').onclick = async () => {
      const yes = await ask(`<h2>تصفير هذا اليوم؟</h2><p>ستُحذف كل عمليات بيع ${dayName(date)} (${list.length})
        بإجمالي ${t.text} كرتون، وتُخصم من إجمالي الشهر. التحصيل لا يُحذف. لا يمكن التراجع عن هذه الخطوة.</p>
        <div class="acts"><button value="">إلغاء</button><button class="bad" value="ok">نعم، صفّر</button></div>`);
      if (!yes) return;
      sales.clearDay(date);
      render();
      notice('تم التصفير');
    };
  }
}

function details(list, money, t) {
  const locked = !state.byMonth && Boolean(shut(state.date));
  const parts = [];
  if (list.length) {
    parts.push(`<div class="card"><h2>النسب</h2>
      <div class="share">${t.cartons ? `<i style="flex:${t.cartonPercent}"></i>` : ''}<i style="flex:${t.packPercent}"></i></div>
      <div class="row"><div class="part">كراتين فعلية<div><strong>${t.cartons}</strong><span dir="ltr">${t.cartonPercent}%</span></div></div>
        <div class="part pack">شدات فعلية<div><strong>${t.packs}</strong><span dir="ltr">${t.packPercent}%</span></div></div></div></div>`);
    const row = (label, x) => `<tr><td>${label}</td><td>${x.cartons}</td><td>${x.packs}</td><td>${x.text}</td></tr>`;
    parts.push(`<div class="card"><h2>تفصيل الأحجام</h2><table><tr><th>الحجم</th><th>كرتون</th><th>شدة</th><th>المكافئ</th></tr>
      ${Object.keys(SIZES).map((s) => row(SIZES[s], totals(list, s))).join('')}${row('الكل', t)}</table></div>`);
  }
  parts.push('<button class="outline" id="copy">نسخ الملخص</button>');
  if (state.byMonth) {
    const days = new Map();
    const day = (x) => days.get(x.time.getDate())
      || days.set(x.time.getDate(), { time: x.time, sales: [], cash: [] }).get(x.time.getDate());
    for (const x of list) day(x).sales.push(x);
    for (const x of money) day(x).cash.push(x);
    parts.push(`<h2>أيام الشهر</h2><div class="list">${[...days].sort((a, b) => b[0] - a[0])
      .map(([d, x]) => `<button class="line day" data-day="${d}">${dayName(x.time)}<b>${x.sales.length ? `${totals(x.sales).text} كرتون` : 'لا يوجد بيع'}
        <small>${x.cash.length ? `${formatMoney(sumCash(x.cash))} ريال` : 'لا يوجد تحصيل'}</small></b></button>`).join('')}</div>`);
    return parts.join('');
  }
  if (money.length) parts.push(`<h2>التحصيل (${money.length})</h2><div class="list">${cashLines(money, locked)}</div>`);
  if (list.length) {
    parts.push(`<div class="head"><h2>العمليات (${list.length})</h2>${locked ? '' : '<button id="clear">تصفير اليوم</button>'}</div>
      <div class="list">${list.map((s, i) => `<div class="line"><span class="tag ${s.unit}">${SIZES[s.size]}</span>
        <b>${countText(s.quantity, s.unit)}</b><time>${timeText(s.time)}</time>
        ${locked ? '' : `<button class="del" data-sale="${i}" aria-label="حذف العملية">${ICON.bin}</button>`}</div>`).reverse().join('')}</div>`);
  }
  return parts.join('');
}

// ---- تقرير المشرف ----

// ---- النسخة الاحتياطية ----

/** يختار ملف النسخة، ويعرض ما فيه، ثم يرجّع الناقص بعد الموافقة. */
function pickBackup() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.txt,.json,text/plain,application/json';
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    const backup = file.size < 2e7 ? decodeBackup(await file.text()) : null;
    const times = backup ? [...backup.sales, ...backup.cash].map((x) => x.time).sort((a, b) => a - b) : [];
    if (!times.length) { notice('الملف ده مش نسخة من مبيعات صحتك'); return; }
    const yes = await ask(`<h2>نرجّع البيانات دي؟</h2><p>عمليات بيع: ${backup.sales.length}<br>عمليات تحصيل: ${backup.cash.length}<br>
      من ${fullDay(times[0])}<br>لحد ${fullDay(times.at(-1))}</p><p>واللي عندك دلوقتي هيفضل زي ما هو.</p>
      <div class="acts"><button value="">إلغاء</button><button class="ok" value="ok">رجّعها</button></div>`);
    if (!yes) return;
    let added = 0;
    if (!save(() => { added = restoreBackup(backup); })) return;
    closeSheet();
    if ($('#login').hidden) render(); else enter();
    notice(added ? `رجعت بياناتك: ${added} عملية` : 'كل البيانات دي موجودة عندك بالفعل');
  };
  input.click();
}

function closeSheet() {
  $('#sheet').hidden = true;
  document.body.style.overflow = '';
}

function openBackup() {
  const sheet = $('#sheet');
  const saved = backupTime.get();
  sheet.innerHTML = `<header><button aria-label="رجوع">${ICON.right}</button>نسخة احتياطية</header>
    <div class="safe ${saved ? 'done' : ''}">${ICON.safe}<span>${saved ? `آخر نسخة بعتها: ${dayName(saved)}<br>الساعة ${timeText(saved)}` : 'لسه ماعملتش نسخة من بياناتك'}</span></div>
    ${isBlank() ? '' : `<button class="glow green" id="keep">${ICON.send}احفظ نسخة</button>`}
    <button class="glow" id="bring">${ICON.back}رجّع بياناتي من نسخة</button>
    <p class="hint">ابعتها لنفسك على واتساب، أو اختار «حفظ في الملفات».<br>اعملها كل أسبوع، وقبل ما تمسح التطبيق أو تغيّر الجوال.</p>`;
  sheet.hidden = false;
  document.body.style.overflow = 'hidden';
  $('header button', sheet).onclick = closeSheet;
  $('#bring').onclick = pickBackup;
  if (!$('#keep')) return;
  $('#keep').onclick = async () => {
    const d = new Date();
    const two = (n) => String(n).padStart(2, '0');
    const file = new File([encodeBackup()], `sehtak-backup-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.txt`, { type: 'text/plain' });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else {
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
    } catch (e) {
      if (e.name !== 'AbortError') notice('لم تُحفظ النسخة، حاول مرة أخرى');
      return;
    }
    backupTime.mark();
    openBackup();
  };
}

async function share(file) {
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else {
      const url = URL.createObjectURL(file);
      Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      notice('اتحفظ الملف، ابعته من واتساب');
    }
  } catch (e) {
    if (e.name !== 'AbortError') notice('لم تتم المشاركة، حاول مرة أخرى');
  }
}

/** صورة أو PDF. المشاركة تبدأ من نفس الضغطة، وإلا يرفضها الآيفون. */
function sendAs({ png, pdf }) {
  ask(`<h2>تبعته إزاي؟</h2><div class="kinds"><button value="" data-kind="png">${ICON.photo}<b>صورة</b><small>تتشاف على طول</small></button>
    <button value="" data-kind="pdf">${ICON.file}<b>PDF</b><small>للحفظ والطباعة</small></button></div>
    <button class="link" value="">إلغاء</button>`);
  $('[data-kind=png]').onclick = () => { share(png); };
  $('[data-kind=pdf]').onclick = () => { share(pdf); };
}

async function openReport() {
  const sheet = $('#sheet');
  const { byMonth, date } = state;
  sheet.innerHTML = `<header><button aria-label="رجوع">${ICON.right}</button>تقرير المشرف</header>
    <div class="shot"></div>${me.get() ? '' : '<button class="link" id="name"></button>'}
    <button class="glow green" id="share" disabled>${ICON.send}إرسال على واتساب</button>
    <p class="hint">اختار واتساب من القايمة، وبعدها اسم المشرف.</p>`;
  sheet.hidden = false;
  document.body.style.overflow = 'hidden';
  let files;
  let url;
  const draw = async () => {
    $('#share').disabled = true;
    if ($('#name')) $('#name').textContent = repName.get() ? `المندوب: ${repName.get()} (تعديل)` : 'أضف اسمك عشان يظهر في التقرير';
    // الصورة تُجهَّز قبل الضغط، لأن الآيفون لا يسمح بالمشاركة بعد انتظار.
    files = await drawReport(byMonth, date);
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(files.png);
    $('.shot', sheet).innerHTML = `<img src="${url}" alt="صورة التقرير">`;
    $('#share').disabled = false;
  };
  $('header button', sheet).onclick = () => {
    sheet.hidden = true;
    document.body.style.overflow = '';
    if (url) URL.revokeObjectURL(url);
  };
  if ($('#name')) {
    $('#name').onclick = async () => {
      const wait = ask(`<h2>اسمك في التقرير</h2><input class="field" id="rep" maxlength="45" autocomplete="name" aria-label="اسمك">
        <div class="acts"><button type="button" id="no">إلغاء</button><button class="ok" value="ok">حفظ</button></div>`);
      const input = $('#rep');
      input.value = repName.get();
      $('#no').onclick = () => $('#dialog').close('');
      if (!(await wait) || !save(() => repName.set(input.value))) return;
      try { await draw(); } catch { notice('تعذّر تجهيز الصورة، حاول مرة أخرى'); }
    };
  }
  $('#share').onclick = () => sendAs(files);
  try { await draw(); } catch { notice('تعذّر تجهيز الصورة، حاول مرة أخرى'); }
}

// ---- التشغيل ----

function markTab(tab) {
  document.querySelectorAll('#nav button').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

function render() {
  markTab(swipe && !swipe.go ? swipe.from : state.tab);
  ({ sell: sellScreen, cash: cashScreen, report: reportScreen, team: boss.team, reps: boss.reps, trep: boss.trep })[state.tab]();
  dot();
  markLock();
}

// الضغط في مكان فاضي من شاشة التسجيل يشيل علامات الصح.
// ولو لوحة المفاتيح مفتوحة فالضغطة تقفلها فقط، والاختيار يفضل.
let wasTyping = false;
frame.addEventListener('pointerdown', () => { wasTyping = document.activeElement?.id === 'count'; });
frame.addEventListener('click', (event) => {
  if (state.tab !== 'sell' || event.target.closest('button, input')) return;
  if (wasTyping) { document.activeElement?.blur(); return; }
  if (!state.unit && !state.size) return;
  state.unit = state.size = null;
  render();
});

const boss = bossScreens({ $, ICON, state, render, notice, ask, pickDay, sceneTop, drawScene, closeSheet, sendAs, leave, screen: () => screen, redraw });
// عند تدوير الجوال أو تغيّر المقاس، وليس أثناء الكتابة.
addEventListener('resize', () => {
  if (inside() && !['count', 'money'].includes(document.activeElement?.id)) render();
});

const NAV = {
  rep: [['sell', 'تسجيل', '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'], ['cash', 'التحصيل', '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/>'], ['report', 'مبيعاتي', '<path d="M6 19v-6M12 19V5M18 19v-9"/>']],
  boss: [['team', 'الفريق', '<circle cx="9" cy="8" r="3.500"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3 2.500 3 5.500"/>'], ['reps', 'المناديب', '<path d="M9 6h11M9 12h11M9 18h11M4 6h.5M4 12h.5M4 18h.5"/>'], ['trep', 'التقرير', '<path d="M6 3h8l4 4v14H6zM9 12h6M9 16h6"/>']],
};
let TABS = [];
const inside = () => $('#login').hidden && TABS.length > 0;

/** شاشات المندوب أو المشرف حسب الحساب. */
function enter(tab) {
  // من عنده أرقام من قبل يفتح عادي بدون دخول، ولا يُرسل منها شيء.
  const { role = 'rep', name } = me.get() || {};
  if (name && role === 'rep' && repName.get() !== name) repName.set(name);
  TABS = NAV[role].map(([id]) => id);
  $('#nav').innerHTML = NAV[role].map(([id, label, path]) => `<button data-tab="${id}">${icon(path)}<span>${label}</span></button>`).join('');
  $('#nav').classList.toggle('four', role === 'rep');
  if (role === 'rep') {
    $('#nav').insertAdjacentHTML('beforeend', '<button id="lock"></button>');
    $('#lock').onclick = () => { settle(); lockDay(); };
  }
  document.querySelectorAll('#nav [data-tab]').forEach((b) => {
    b.onclick = () => {
      settle();
      openTab(b.dataset.tab);
      render();
      scrollTo(0, 0);
    };
  });
  $('#login').hidden = true;
  $('#nav').hidden = false;
  navSpace = innerHeight - $('#nav').getBoundingClientRect().top;
  Object.assign(state, { tab: tab || TABS[0], byMonth: false, date: new Date(), pastDay: null, unit: null, size: null, count: '', money: '' });
  render();
  pull();
}

/** المندوب يرفع ويستلم، والمشرف يجيب الجديد. */
const pull = () => (!me.get() ? null : me.get().role === 'boss' ? boss.refresh() : sync());

/** إعادة رسم لا تقطع كتابة ولا سحباً ولا نافذة مفتوحة. */
function redraw() {
  if (!inside() || swipe || ['count', 'money'].includes(document.activeElement?.id)) return;
  const y = scrollY;
  render();
  scrollTo(0, y);
}

function showCloud() {
  const box = $('#cloud');
  if (!box) return;
  box.hidden = !me.get();
  if (box.hidden) return;
  const n = waiting();
  const at = cloud.at() && new Date(cloud.at());
  box.className = `cloud ${n ? 'wait' : 'ok'}`;
  box.innerHTML = `${ICON.cloud}<span>${n ? `${n === 1 ? 'عملية واحدة لسه ماوصلتش' : `${n} عمليات لسه ماوصلوش`}${cloud.state === 'net' ? '، مستني النت' : cloud.state === 'problem' ? '، فيه مشكلة' : ''}`
    : `كله وصل للمشرف${at ? ` · ${sameDay(at, new Date()) ? '' : `${dayName(at)} `}${timeText(at)}` : ''}`}</span>`;
}

/** نقطة صفرا على «مبيعاتي» لو فيه شيء لم يصل من فترة. */
function dot() {
  $('#nav [data-tab=report]')?.classList.toggle('pending', Boolean(me.get()) && cloud.state === 'net' && waiting() > 0);
}

hooks.changed = changedLocally;
cloud.onChange = (changed) => {
  if (changed) redraw();
  showCloud();
  dot();
};
cloud.onAuth = () => {
  closeSheet();
  if ($('#dialog').open) $('#dialog').close('');
  if (isBlank()) showLogin('الدخول انتهى، ادخل تاني');
  else { enter(); notice('الدخول انتهى. ادخل تاني من «مبيعاتي»، وأرقامك محفوظة'); }
};
cloud.onJoin = (names) => notice(names.length > 2 ? `${names.length} مناديب سجّلوا في التطبيق` : names.map((name) => `${name} سجّل في التطبيق`).join('، '));

async function leave() {
  const rep = me.get().role === 'rep';
  const n = rep ? waiting() : 0;
  const yes = await ask(`<h2>تسجيل خروج؟</h2><p>${n ? `<b class="warn">فيه ${n} لسه ماوصلوش للمشرف.</b><br>` : ''}${rep ? 'أرقامك هتفضل على الجوال، ومش هيوصل للمشرف جديد لحد ما تدخل تاني.' : 'أرقام الفريق محفوظة، وترجع لما تدخل تاني باسمك وأرقامك.'}</p>
    <div class="acts"><button value="">إلغاء</button><button class="bad" value="ok">خروج</button></div>`);
  if (!yes) return;
  logout();
  if (isBlank()) showLogin(); else enter();
}

// أندرويد: زر التثبيت يظهر عندما يسمح المتصفح.
let installer = null;
addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installer = event;
  if ($('#install-app')) $('#install-app').hidden = false;
});

/** الدخول أو التسجيل: مندوب أو مشرف. يظهر أول ما يفتح التطبيق، أو من «مبيعاتي». */
function showLogin(message = '') {
  const box = $('#login');
  const canGoBack = !isBlank();
  $('#nav').hidden = true;
  let bossSide = false;
  let typed = ''; // أرقام المشرف المكتوبة
  box.innerHTML = `<form autocomplete="off">${canGoBack ? `<button type="button" class="glass" id="leave-login" aria-label="رجوع">${ICON.right}</button>` : ''}
    <img src="img/logo.png" alt="صحتك"><h1>أهلًا بيك</h1><p id="why" role="status"></p>
    <div class="switch"><button type="button" data-boss="">مندوب</button><button type="button" data-boss="1">مشرف</button></div>
    <label for="who" id="who-label"></label><input class="field" id="who" name="username" lang="ar" maxlength="50" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="next" placeholder="زي: أحمد محمد علي">
    <label for="pin">رقم سري من اختيارك</label><input class="field" id="pin" name="password" type="password" inputmode="numeric" maxlength="6" autocomplete="off" enterkeyhint="go" placeholder="6 أرقام">
    <button class="glow" id="enter">دخول</button>
    ${canGoBack ? '' : `<button type="button" class="link" id="old">${ICON.back}رجّع نسختي الاحتياطية</button>`}
    <button type="button" class="outline" id="install-app" ${installer ? '' : 'hidden'}>ثبّته على الجوال</button></form>`;
  const [who, pin, why] = [$('#who'), $('#pin'), $('#why')];
  const say = (text, warn = true) => { why.innerHTML = text; why.classList.toggle('warn', warn); };
  const side = (next) => {
    bossSide = next;
    box.querySelectorAll('[data-boss]').forEach((b) => b.setAttribute('aria-pressed', Boolean(b.dataset.boss) === next));
    $('#who-label').textContent = next ? 'الاسم الثلاثي وبعده 3 أرقام' : 'الاسم الثلاثي';
    who.placeholder = next ? 'زي: محمد سعد خالد 482' : 'زي: أحمد محمد علي';
    say('أول مرة؟ اكتب اسمك واختار رقمك<br>وبعد كده ادخل بنفس الاسم والرقم', false);
  };
  box.querySelectorAll('[data-boss]').forEach((b) => { b.onclick = () => side(Boolean(b.dataset.boss)); });
  side(false);
  if (message) say(message);
  who.value = owner();
  box.hidden = false;
  box.scrollTop = 0;
  if (canGoBack) $('#leave-login').onclick = () => { document.activeElement?.blur(); enter('report'); };
  else $('#old').onclick = pickBackup;
  $('#install-app').onclick = async () => {
    installer?.prompt();
    await installer?.userChoice;
    installer = null;
    $('#install-app').hidden = true;
  };
  who.onkeydown = (event) => { if (event.key === 'Enter') { event.preventDefault(); pin.focus(); } };
  const isNew = (name, rows) => ask(`<h2>${bossSide ? 'حساب المشرف' : 'حساب جديد'}</h2><p class="who"></p><p>${bossSide
    ? 'احفظ الـ3 أرقام والرقم السري. هتدخل بيهم من أي جوال، ومحدش يعرفهم غيرك.' : `احفظ الرقم السري، محدش يعرفه غيرك.${rows ? `<br>وعندك ${rows} عملية هتتبعت للمشرف، وهتفضل على الجوال.` : ''}`}</p>
    <div class="acts"><button value="">إلغاء</button><button class="ok" value="ok">سجّلني</button></div>`, bossSide ? `${name} ${typed}` : name);
  const keep = (name, rows) => ask(`<h2>نبعت أرقامك؟</h2><p class="who"></p><p>على الجوال ${rows} عملية هتتبعت للمشرف باسمك، وهتفضل عندك زي ما هي.</p>
    <div class="acts"><button value="">إلغاء</button><button class="ok" value="ok">كمّل</button></div>`, name);
  $('form', box).onsubmit = async (event) => {
    event.preventDefault();
    // "محمد سعد خالد 482": الاسم، وبعده أرقام المشرف.
    const [, name, tail] = englishDigits(who.value.replace(/[\u200e\u200f\u061c]/g, '')).match(/^\s*(.*?)\s*([0-9 ]*)$/);
    const three = tail.replace(/ /g, '');
    const code = englishDigits(pin.value).replace(/\D/g, '');
    const asBoss = bossSide;
    if (!name) { say('اكتب اسمك الثلاثي'); who.focus(); return; }
    if (!asBoss && three) { say('الأرقام جنب الاسم للمشرف بس<br>لو إنت المشرف، اختار «مشرف»'); return; }
    if (/[0-9]/.test(name) || (asBoss && three.length !== 3)) { say('اكتب 3 أرقام بعد اسمك<br>زي: محمد سعد خالد 482'); who.focus(); return; }
    if (code.length !== 6) { say('الرقم السري 6 أرقام'); pin.focus(); return; }
    typed = three;
    const button = $('#enter');
    button.disabled = true;
    button.textContent = 'لحظة...';
    const before = isBlank();
    let error;
    try { error = await login(asBoss, name, three, code, { isNew, keep }); } catch { error = 'store'; }
    if (error) {
      button.disabled = false;
      button.textContent = 'دخول';
      say({
        bad: asBoss ? 'الـ3 أرقام أو الرقم السري غلط' : 'الاسم ده متسجّل، والرقم السري غلط', short: 'لازم الاسم ثلاثي، زي: أحمد محمد علي',
        closed: 'فيه مشرف مسجّل بالفعل<br>لو ده إنت، راجع اسمك', noboss: 'المشرف لسه ماسجّلش<br>لازم يسجّل الأول',
        taken: asBoss ? 'الاسم ده متسجّل مندوب' : 'الاسم ده متسجّل مشرف', weak: 'الرقم ده سهل، اختار رقم أصعب', full: 'الفريق وصل لأقصى عدد',
        other: `الجوال ده عليه أرقام ${esc(owner())}<br>ادخل باسمه`, locked: 'محاولات كتير غلط<br>استنى شوية وجرّب تاني', stopped: 'الحساب ده متوقف، كلّم المشرف',
        net: 'مفيش نت. النت مطلوب عند الدخول بس', store: 'ذاكرة المتصفح ممتلئة أو التصفح خاص', cancel: '',
      }[error] ?? 'حصلت مشكلة، جرّب تاني');
      return;
    }
    document.activeElement?.blur();
    navigator.storage?.persist?.();
    enter();
    if (me.get().role !== 'rep') { boss.wake(); return; }
    await sync();
    if (before && !isBlank()) notice('رجعت كل بياناتك');
  };
}

/** مبيعاتي تفتح دائماً على اليوم، سواء بالزر أو بالسحب. */
function openTab(tab) {
  state.tab = tab;
  if (tab === 'report') Object.assign(state, { byMonth: false, date: new Date() });
}

// ---- السحب يمين وشمال بين الشاشات ----
// الشاشة القديمة تبقى في مكانها تحت الإصبع حتى ينتهي السحب، والجديدة تُرسم بجانبها.

let touch = null; // إصبع نزل ولم يتحدد اتجاهه بعد
let swipe = null; // سحب بدأ فعلاً

const place = (x) => {
  swipe.old.style.transform = `translate3d(${x}px,0,0)`;
  swipe.next.style.transform = `translate3d(${x - swipe.way * swipe.width}px,0,0)`;
};

/** ينهي السحب فوراً: يثبت الشاشة المختارة ويشيل الثانية. */
function settle() {
  if (!swipe) return;
  const { old, next, from, go, timer } = swipe;
  clearTimeout(timer);
  swipe = null;
  screen = go ? next : old;
  (go ? old : next).remove();
  screen.removeAttribute('style');
  screen.className = 'pane';
  frame.classList.remove('swiping', 'gliding');
  if (go) scrollTo(0, 0);
  else state.tab = from;
}

function begin(way) {
  const to = TABS[TABS.indexOf(state.tab) + way];
  if (!to) return false;
  document.activeElement?.blur?.();
  const next = document.createElement('main');
  next.className = 'pane next';
  next.style.top = `${scrollY}px`;
  swipe = { old: screen, next, from: state.tab, way, width: frame.clientWidth, go: false };
  frame.classList.add('swiping');
  frame.prepend(next);
  screen = next;
  openTab(to);
  render();
  place(0);
  return true;
}

function release(go) {
  swipe.go = go;
  // الضغط أثناء الحركة يذهب للشاشة التي ستبقى.
  (go ? swipe.old : swipe.next).style.pointerEvents = 'none';
  frame.classList.add('gliding');
  place(go ? swipe.way * swipe.width : 0);
  markTab(go ? state.tab : swipe.from);
  swipe.timer = setTimeout(settle, 270);
}

frame.addEventListener('touchstart', (event) => {
  settle();
  const { clientX: x, clientY: y } = event.touches[0];
  touch = event.touches.length === 1 ? { x, y, x0: x, last: x, time: event.timeStamp, speed: 0 } : null;
}, { passive: true });

frame.addEventListener('touchmove', (event) => {
  if (!touch) return;
  const { clientX: x, clientY: y } = event.touches[0];
  if (!swipe) {
    const [dx, dy] = [x - touch.x, y - touch.y];
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    // سحب لأعلى وأسفل، أو أول شاشة وآخر شاشة: نتركه للمتصفح.
    if (Math.abs(dx) < Math.abs(dy) * 1.2 || !event.cancelable || !begin(dx > 0 ? 1 : -1)) { touch = null; return; }
    touch.x0 = x;
  }
  event.preventDefault();
  const span = event.timeStamp - touch.time;
  if (span > 0) touch.speed = (x - touch.last) / span;
  Object.assign(touch, { last: x, time: event.timeStamp });
  const moved = (x - touch.x0) * swipe.way;
  place(swipe.way * Math.max(0, Math.min(swipe.width, moved)));
  markTab(moved > swipe.width / 2 ? state.tab : swipe.from);
}, { passive: false });

const lift = (event) => {
  if (swipe && touch) {
    const moved = (touch.last - touch.x0) * swipe.way;
    const speed = event.timeStamp - touch.time > 80 ? 0 : touch.speed * swipe.way;
    release(event.type === 'touchend' && (speed > 0.3 || (speed > -0.3 && moved > swipe.width / 4)));
  }
  touch = null;
};
frame.addEventListener('touchend', lift);
frame.addEventListener('touchcancel', lift);

// صور الشاشات الأخرى جاهزة قبل أول سحبة.
const ready = ['coins', 'total_cash', 'scene_bg', 'scene_bottle', 'gem_carton', 'gem_pack'].map((name) => {
  const image = new Image();
  image.src = `img/${name}.webp`;
  return image;
});
ready.forEach((image) => image.decode?.().catch(() => {}));

// يوم جديد بدأ والتطبيق مفتوح: يبدأ العدّ من صفر.
let openedOn = new Date();
function checkNewDay() {
  if (document.hidden || swipe || !inside() || sameDay(openedOn, new Date())) return;
  // المشرف الفاتح على «النهارده» ينتقل لليوم الجديد.
  if (sameDay(state.date, openedOn)) state.date = new Date();
  openedOn = new Date();
  state.pastDay = null;
  render();
}
let leftAt = 0;
document.addEventListener('visibilitychange', () => {
  if (!inside()) return;
  settle();
  if (document.hidden) {
    if (me.get()?.role === 'rep' && (waiting() || awaited())) sync(true);
    leftAt = Date.now();
    // كل فتحة تبدأ بدون اختيار، إلا لو العدد مكتوب ولم يُضف بعد.
    if (!state.count && (state.unit || state.size)) {
      Object.assign(state, { unit: null, size: null });
      if (state.tab === 'sell') render();
    }
    return;
  }
  checkNewDay();
  pull();
  // لو طال الغياب يرجع التسجيل لليوم الحالي حتى لا يُنسى على يوم فات.
  if (state.pastDay && Date.now() - leftAt > 5 * 60000) { state.pastDay = null; render(); }
});
setInterval(checkNewDay, 20000);
addEventListener('online', pull);
// المشرف يتابع لحظة بلحظة، والمندوب يحاول فقط لو فيه شيء لم يصل أو يوم ينتظر الفتح.
setInterval(() => { if (!document.hidden && me.get() && inside() && (me.get().role === 'boss' || waiting() || awaited())) pull(); }, 20000);

/** على الآيفون يجب التثبيت أولاً: بيانات Safari لا تنتقل للتطبيق المثبّت. */
function installGuide() {
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!IPHONE || installed) return;
  // التسجيل يكون من التطبيق المثبّت، ومن له أرقام في Safari يفضل يوصل لها.
  const canSkip = Boolean(me.get()) || !isBlank();
  const step = (path, text) => `<li><i>${icon(path)}</i><span>${text}</span></li>`;
  const box = $('#install');
  box.innerHTML = `<div><img src="img/logo.png" alt="صحتك"><h1>ثبّت مبيعات صحتك</h1>
    <p>مرة واحدة بس، وبعدها تفتحه من الشاشة الرئيسية زي أي تطبيق ويشتغل من غير نت.</p>
    <ol>${step('<path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/>', 'من <b>Safari</b> دوس زرار <b>المشاركة</b>. لو مش ظاهر، دوس <b>•••</b> الأول')}
      ${step('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>', 'انزل بالقايمة واختار <b>إضافة إلى الشاشة الرئيسية</b>')}
      ${step('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'دوس <b>إضافة</b>، وافتح التطبيق من الأيقونة')}</ol>
    ${canSkip ? '<button class="link">افتح من غير تثبيت</button>' : ''}</div>`;
  box.hidden = false;
  if (canSkip) $('button', box).onclick = () => { box.hidden = true; };
}

// لوحة المفاتيح تغطي زر الإضافة، فنرفع الشاشة حتى يظهر كاملاً فوقها.
const view = window.visualViewport;
function showAddButton() {
  const field = document.activeElement;
  const typing = field?.matches?.('#count, #money');
  const keyboard = typing ? innerHeight - view.height : 0;
  frame.style.marginBottom = keyboard > 120 ? `${Math.round(keyboard)}px` : '';
  if (keyboard <= 120) return;
  const hidden = $('#add').getBoundingClientRect().bottom + 14 - (view.offsetTop + view.height);
  if (hidden > 0) scrollBy(0, hidden);
}
if (view) {
  view.addEventListener('resize', showAddButton);
  // الانتقال بين الخانات واللوحة مفتوحة لا يغيّر المقاس، فننتظر تحريك المتصفح ثم نضبط.
  document.addEventListener('focusin', () => setTimeout(showAddButton, 350));
  document.addEventListener('focusout', () => setTimeout(showAddButton, 50));
}
addEventListener('scroll', () => document.body.classList.toggle('scrolled', scrollY > 4), { passive: true });

if (me.get() || !isBlank()) enter(); else showLogin();
installGuide();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
