import {
  SIZES, UNITS, cash, cleanCount, cleanMoney, countText, dayName, firstMonth, formatMoney, formatNumber,
  monthName, parseMoney, repName, sales, sameDay, sameMonth, sumCash, summaryText, timeOn, timeText, totals, weekday,
} from './logic.js';
import { drawReport } from './report.js';

const $ = (selector, root = document) => root.querySelector(selector);
const screen = $('#screen');
const icon = (path, attrs = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${attrs}>${path}</svg>`;
const ICON = {
  tick: icon('<path d="M5 12.5l4.5 4.5L19 7.5" stroke-width="3"/>', 'class="tick"'),
  bin: icon('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  money: icon('<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/>'),
  send: icon('<path d="M4 12L20 4l-4 16-5-6z"/>'),
  right: icon('<path d="M9 5l7 7-7 7"/>'),
  down: icon('<path d="M7 10l5 5 5-5"/>'),
  left: icon('<path d="M15 5l-7 7 7 7"/>'),
};

const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const state = {
  tab: 'sell', unit: null, size: null, count: '', money: '',
  byMonth: false, date: new Date(), details: false,
  pastDay: null, // يوم فات يجري التسجيل عليه، والوضع العادي null = اليوم
};
const shown = {}; // آخر رقم ظهر في كل شاشة، لحركة العدّ

// ---- أجزاء مشتركة ----

function hero(question, value) {
  return `<header class="hero">
    <div class="bar"><img src="img/logo.png" alt="صحتك"><div class="pill">${dayName(new Date())}</div></div>
    <h1>${question}</h1>${value}</header>`;
}

/** رأس التسجيل والتحصيل: التاريخ فيه زر لاختيار يوم فات. */
function entryHero(question, value) {
  const past = state.pastDay;
  const day = dayName(past || new Date());
  return `<header class="hero ${past ? 'past' : ''}">
    <div class="bar"><img src="img/logo.png" alt="صحتك"><button class="pill" id="day" aria-label="اختيار يوم فات، المختار ${day}">${day}${ICON.down}</button></div>
    ${past ? `<div class="back-row"><h1>بتسجل على ${day}</h1><button class="back" id="today">رجوع للنهارده</button></div>` : `<h1>${question}</h1>`}${value}</header>`;
}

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

function valueBar(key, title, note, amount, format, unit) {
  const text = format(amount);
  return `<div class="value" data-key="${key}" data-amount="${amount}"><div>
    <svg class="wave" viewBox="0 0 400 34" preserveAspectRatio="none">
      <path d="M0 14Q50 0 100 12T200 12T300 12T400 10V34H0Z"/><path d="M0 22Q50 30 100 20T200 20T300 20T400 22V34H0Z"/></svg>
    <div class="side"><small>${title}</small><b>${note}</b></div>
    <div class="big ${text.length > 6 ? 'long' : ''}"><strong>${text}</strong>${unit}</div></div></div>`;
}

/** عند تغيّر الرقم يعدّ صعوداً ويتحرك الموج مرة واحدة. */
function animateValue() {
  const bar = $('.value');
  const { key, amount } = bar.dataset;
  const to = Number(amount);
  const from = shown[key];
  shown[key] = to;
  if (from === undefined || from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const format = key === 'cash' ? (v) => formatMoney(Math.round(v)) : (v) => formatNumber(Math.round(v * 2) / 2);
  const out = $('strong', bar);
  const start = performance.now();
  bar.classList.add('bump');
  (function step(now) {
    const t = Math.min(1, (now - start) / 900);
    out.textContent = format(from + (to - from) * (1 - (1 - t) ** 3));
    if (t < 1 && out.isConnected) requestAnimationFrame(step);
  }(start));
}

const salesBar = (key, title, t) =>
  valueBar(key, title, t.empty ? 'لا يوجد بعد' : t.words, t.value, formatNumber, 'كرتون');

/** كارت شاشة التسجيل: اليوم والإجمالي جنب بعض. */
function sellSummary(day, today, until) {
  const part = (title, t) => `<section><small>${title}</small><p><strong>${t.text}</strong> كرتون</p><b>${t.empty ? 'لا يوجد بعد' : t.words}</b></section>`;
  return `<div class="value two" data-key="sell" data-amount="${today.value}"><div>${part(`بعت ${day}`, today)}${part(`الإجمالي حتى ${day}`, until)}</div></div>`;
}

const cashLines = (list) => list.map((c, i) => `<div class="line"><b>${formatMoney(c.halalas)} ريال</b>
  <time>${timeText(c.time)}</time><button class="del" data-cash="${i}" aria-label="حذف التحصيل">${ICON.bin}</button></div>`)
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

function ask(html) {
  const box = $('#dialog');
  box.innerHTML = `<form method="dialog">${html}</form>`;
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

// ---- شاشة التسجيل ----

function sellScreen() {
  const past = state.pastDay;
  const today = sales.day(past || new Date());
  const last = today.at(-1);
  // من أول الشهر حتى نفس اليوم المفتوح.
  const on = past || new Date();
  const end = new Date(on.getFullYear(), on.getMonth(), on.getDate() + 1);
  const until = totals(sales.month(on).filter((s) => s.time < end));
  const tile = (kind, id, label) => {
    const on = state[kind] === id;
    return `<button class="tile ${on || !state[kind] ? '' : 'dim'}" data-${kind}="${id}" aria-pressed="${on}"
      style="background-image:url(img/tile_${id}.jpg)">${on ? ICON.tick : ''}<span>${label}</span></button>`;
  };
  const sizes = state.unit ? UNITS[state.unit].sizes : Object.keys(SIZES);
  screen.innerHTML = `${entryHero('بعت إيه النهارده؟', sellSummary(past ? weekday(past) : 'اليوم', totals(today), until))}
    <div class="body">
      <p class="step" id="unit-step">اختار النوع</p>
      <div class="row">${Object.keys(UNITS).map((u) => tile('unit', u, UNITS[u].one)).join('')}</div>
      <p class="step" id="size-step">اختار الحجم</p>
      <div class="row">${sizes.map((s) => tile('size', s, SIZES[s])).join('')}</div>
      <div class="stepper"><button class="glass" data-step="1" aria-label="زيادة">+</button>
        <input class="field" id="count" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" autocomplete="off" placeholder="اكتب العدد" aria-label="العدد">
        <button class="glass" data-step="-1" aria-label="إنقاص">−</button></div>
      <button class="glow" id="add"></button>
      ${last ? `<div class="line"><span class="grow">آخر إضافة: ${countText(last.quantity, last.unit)} ${SIZES[last.size]}</span>
        <button class="undo" id="undo">تراجع</button></div>` : ''}
    </div>`;
  bindEntryHero();
  const input = $('#count');
  const refresh = () => {
    const n = Number(state.count);
    if (input.value !== state.count) input.value = state.count;
    const missing = !state.unit ? 'اختار النوع' : !state.size ? 'اختار الحجم' : '';
    $('#add').textContent = !n ? 'إضافة' : missing || `إضافة ${countText(n, state.unit)} ${SIZES[state.size]}`;
    $('#add').classList.toggle('wait', !n || Boolean(missing));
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
      const n = Math.min(9999, Math.max(0, Number(state.count) + Number(b.dataset.step)));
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
    const quantity = Number(state.count);
    if (!state.unit) { notice('اختار النوع: كرتون أو شدة'); return; }
    if (!state.size) { notice('اختار الحجم'); return; }
    if (!quantity) { input.focus(); return; }
    if (!save(() => sales.add({ size: state.size, unit: state.unit, quantity, time: past ? timeOn(past) : new Date() }))) return;
    // الخانة ترجع فاضية، فلا تُضاف كمية لم تُكتب.
    state.count = '';
    render();
  };
  if (last) $('#undo').onclick = () => { sales.remove(last); render(); };
}

// ---- شاشة التحصيل ----

function cashScreen() {
  const past = state.pastDay;
  const now = new Date();
  const day = past || now;
  const today = cash.day(day);
  screen.innerHTML = `${entryHero('حصّلت كام النهارده؟',
    valueBar('cash', past ? `تحصيل ${weekday(past)}` : 'تحصيل اليوم', today.length ? `عمليات: ${today.length}` : 'لا يوجد بعد', sumCash(today), formatMoney, 'ريال'))}
    <div class="body">
      <div class="money"><input class="field" id="money" inputmode="decimal" enterkeyhint="done" autocomplete="off"
        placeholder="اكتب المبلغ" aria-label="المبلغ"><span>ريال</span></div>
      <button class="glow" id="add"></button>
      <p class="total-cash">إجمالي تحصيل ${sameMonth(day, now) ? 'الشهر' : monthName(day)}: ${formatMoney(sumCash(cash.month(day)))} ريال</p>
      <div class="list">${cashLines(today)}</div>
    </div>`;
  bindEntryHero();
  const input = $('#money');
  const refresh = () => {
    const amount = parseMoney(state.money);
    input.value = state.money;
    $('.money span').hidden = !state.money;
    $('#add').textContent = amount ? `إضافة ${formatMoney(amount)} ريال` : 'إضافة تحصيل';
    $('#add').classList.toggle('wait', !amount);
  };
  refresh();
  input.oninput = () => { state.money = cleanMoney(input.value, state.money); refresh(); };
  $('#add').onclick = () => {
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

  screen.innerHTML = `${hero(byMonth ? 'بعت كام الشهر ده؟' : 'بعت كام اليوم ده؟', salesBar('report', 'المجموع', t))}
    <div class="body">
      <div class="switch"><button data-month="" aria-pressed="${!byMonth}">يوم</button><button data-month="1" aria-pressed="${byMonth}">شهر</button></div>
      <div class="period"><button class="glass" id="prev" aria-label="السابق" ${move(-1) < firstMonth() ? 'disabled' : ''}>${ICON.right}</button>
        <${byMonth ? 'div' : 'button'} class="when">${hint ? `<small>${hint}</small>` : ''}${byMonth ? monthName(date) : dayName(date)}</${byMonth ? 'div' : 'button'}>
        <button class="glass" id="next" aria-label="التالي" ${current ? 'disabled' : ''}>${ICON.left}</button></div>
      <div class="row">${Object.keys(SIZES).map((s) => `<div class="tile tall" style="background-image:url(img/tile_${s}.jpg)">
        <span>${SIZES[s]}<small>${totals(list, s).words}</small></span></div>`).join('')}</div>
      <div class="line cash-row">${ICON.money}التحصيل<b>${formatMoney(sumCash(money))} ريال</b></div>
      <button class="glow green" id="send">${ICON.send}إرسال للمشرف</button>
      ${hasData ? `<button class="link" id="more">${state.details ? 'إخفاء التفاصيل' : 'التفاصيل'}</button>` : ''}
      ${hasData && state.details ? details(list, money, t) : ''}
    </div>`;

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
  if (money.length) parts.push(`<h2>التحصيل (${money.length})</h2><div class="list">${cashLines(money)}</div>`);
  if (list.length) {
    parts.push(`<div class="head"><h2>العمليات (${list.length})</h2><button id="clear">تصفير اليوم</button></div>
      <div class="list">${list.map((s, i) => `<div class="line"><span class="tag ${s.unit}">${SIZES[s.size]}</span>
        <b>${countText(s.quantity, s.unit)}</b><time>${timeText(s.time)}</time>
        <button class="del" data-sale="${i}" aria-label="حذف العملية">${ICON.bin}</button></div>`).reverse().join('')}</div>`);
  }
  return parts.join('');
}

// ---- تقرير المشرف ----

async function openReport() {
  const sheet = $('#sheet');
  const { byMonth, date } = state;
  sheet.innerHTML = `<header><button aria-label="رجوع">${ICON.right}</button>تقرير المشرف</header>
    <div class="shot"></div><button class="link" id="name"></button>
    <button class="glow green" id="share" disabled>${ICON.send}إرسال على واتساب</button>
    <p class="hint">اختار واتساب من القايمة، وبعدها اسم المشرف.</p>`;
  sheet.hidden = false;
  document.body.style.overflow = 'hidden';
  let file;
  let url;
  const draw = async () => {
    $('#share').disabled = true;
    $('#name').textContent = repName.get() ? `المندوب: ${repName.get()} (تعديل)` : 'أضف اسمك عشان يظهر في التقرير';
    // الصورة تُجهَّز قبل الضغط، لأن الآيفون لا يسمح بالمشاركة بعد انتظار.
    file = await drawReport(byMonth, date);
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(file);
    $('.shot', sheet).innerHTML = `<img src="${url}" alt="صورة التقرير">`;
    $('#share').disabled = false;
  };
  $('header button', sheet).onclick = () => {
    sheet.hidden = true;
    document.body.style.overflow = '';
    if (url) URL.revokeObjectURL(url);
  };
  $('#name').onclick = async () => {
    const wait = ask(`<h2>اسمك في التقرير</h2><input class="field" id="rep" maxlength="30" autocomplete="name" aria-label="اسمك">
      <div class="acts"><button type="button" id="no">إلغاء</button><button class="ok" value="ok">حفظ</button></div>`);
    const input = $('#rep');
    input.value = repName.get();
    $('#no').onclick = () => $('#dialog').close('');
    if (!(await wait) || !save(() => repName.set(input.value))) return;
    try { await draw(); } catch { notice('تعذّر تجهيز الصورة، حاول مرة أخرى'); }
  };
  $('#share').onclick = async () => {
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else {
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        a.click();
        notice('تم حفظ الصورة، أرسلها من واتساب');
      }
    } catch (e) {
      if (e.name !== 'AbortError') notice('لم تتم المشاركة، حاول مرة أخرى');
    }
  };
  try { await draw(); } catch { notice('تعذّر تجهيز الصورة، حاول مرة أخرى'); }
}

// ---- التشغيل ----

function render() {
  document.querySelectorAll('#nav button').forEach((b) => {
    if (b.dataset.tab === state.tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  ({ sell: sellScreen, cash: cashScreen, report: reportScreen })[state.tab]();
  animateValue();
}

document.querySelectorAll('#nav button').forEach((b) => {
  b.onclick = () => {
    state.tab = b.dataset.tab;
    if (state.tab === 'report') Object.assign(state, { byMonth: false, date: new Date() });
    render();
    scrollTo(0, 0);
  };
});

// يوم جديد بدأ والتطبيق مفتوح: يبدأ العدّ من صفر.
let openedOn = new Date();
function checkNewDay() {
  if (document.hidden || sameDay(openedOn, new Date())) return;
  openedOn = new Date();
  state.pastDay = null;
  render();
}
let leftAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    leftAt = Date.now();
    // كل فتحة تبدأ بدون اختيار، إلا لو العدد مكتوب ولم يُضف بعد.
    if (!state.count && (state.unit || state.size)) {
      Object.assign(state, { unit: null, size: null });
      if (state.tab === 'sell') render();
    }
    return;
  }
  checkNewDay();
  // لو طال الغياب يرجع التسجيل لليوم الحالي حتى لا يُنسى على يوم فات.
  if (state.pastDay && Date.now() - leftAt > 5 * 60000) { state.pastDay = null; render(); }
});
setInterval(checkNewDay, 20000);

/** على الآيفون يجب التثبيت أولاً: بيانات Safari لا تنتقل للتطبيق المثبّت. */
function installGuide() {
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!IPHONE || installed) return;
  const step = (path, text) => `<li><i>${icon(path)}</i><span>${text}</span></li>`;
  const box = $('#install');
  box.innerHTML = `<div><img src="img/logo.png" alt="صحتك"><h1>ثبّت مبيعات صحتك</h1>
    <p>مرة واحدة بس، وبعدها تفتحه من الشاشة الرئيسية زي أي تطبيق ويشتغل من غير نت.</p>
    <ol>${step('<path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/>', 'من <b>Safari</b> دوس زرار <b>المشاركة</b>. لو مش ظاهر، دوس <b>•••</b> الأول')}
      ${step('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>', 'انزل بالقايمة واختار <b>إضافة إلى الشاشة الرئيسية</b>')}
      ${step('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'دوس <b>إضافة</b>، وافتح التطبيق من الأيقونة')}</ol>
    <button class="link">تجربة سريعة بدون تثبيت</button></div>`;
  box.hidden = false;
  $('button', box).onclick = () => { box.hidden = true; };
}

// لوحة المفاتيح تغطي زر الإضافة، فنرفع الشاشة حتى يظهر كاملاً فوقها.
const view = window.visualViewport;
function showAddButton() {
  const field = document.activeElement;
  const typing = field?.matches?.('#count, #money');
  const keyboard = typing ? innerHeight - view.height : 0;
  screen.style.marginBottom = keyboard > 120 ? `${Math.round(keyboard)}px` : '';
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

render();
installGuide();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
