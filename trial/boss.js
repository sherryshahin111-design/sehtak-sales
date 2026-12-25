// شاشات المشرف: الفريق، والمناديب، والتقرير. يشوف فقط ولا يغيّر رقماً.
import { bossCall, cloud, me, pullTeam, team } from './cloud.js';
import {
  SIZES, dayName, englishDigits, firstMonth, formatMoney, monthName, sameDay, sameMonth, sumCash, timeText, totals,
} from './logic.js';
import { drawTeam } from './teamreport.js';

export const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** أرقام كل مندوب في اليوم أو الشهر المفتوح، من الأعلى للأقل. */
export function ranking(date, byMonth) {
  const data = team(date);
  if (!data) return null;
  const inside = (x) => byMonth || sameDay(x.time, date);
  const rows = data.reps.map((r) => {
    const list = r.sales.filter(inside);
    const money = r.cash.filter(inside);
    return { ...r, list, money, t: totals(list), cash: sumCash(money), none: !list.length && !money.length };
  }).filter((r) => r.active || !r.none);
  rows.sort((a, b) => a.none - b.none || b.t.value - a.t.value || b.cash - a.cash);
  const all = rows.flatMap((r) => r.list);
  return { rows, list: all, t: totals(all), cash: rows.reduce((n, r) => n + r.cash, 0), at: data.at };
}

export const phoneDigits = (text) => {
  const d = englishDigits(text).replace(/\D/g, '').replace(/^00/, '');
  return /^05\d{8}$/.test(d) ? `966${d.slice(1)}` : /^01\d{9}$/.test(d) ? `20${d.slice(1)}` : d;
};

// "عبد الرحمن" و"أبو بكر" اسم واحد.
const JOINED = ['عبد', 'أبو', 'ابو', 'ابن', 'بن', 'آل', 'ال'];
export const fullName = (name) => name.trim().split(/\s+/).filter((w) => w.length > 1 && !JOINED.includes(w)).length >= 3;

export function bossScreens(ui) {
  const { $, ICON, state, render, notice, ask, pickDay } = ui;
  const now = () => new Date();

  const top = () => {
    const { byMonth, date } = state;
    const current = byMonth ? sameMonth(date, now()) : sameDay(date, now());
    const first = new Date(now().getFullYear() - 1, now().getMonth(), 1);
    const prev = byMonth ? new Date(date.getFullYear(), date.getMonth() - 1, 1) : new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
    return `<div class="switch"><button data-month="" aria-pressed="${!byMonth}">يوم</button><button data-month="1" aria-pressed="${byMonth}">شهر</button></div>
      <div class="period"><button class="glass" id="prev" aria-label="السابق" ${prev < first ? 'disabled' : ''}>${ICON.right}</button>
        <button class="when" ${byMonth ? 'disabled' : ''}>${current ? `<small>${byMonth ? 'هذا الشهر' : 'النهارده'}</small>` : ''}${byMonth ? monthName(date) : dayName(date)}</button>
        <button class="glass" id="next" aria-label="التالي" ${current ? 'disabled' : ''}>${ICON.left}</button></div>`;
  };

  const go = (date, byMonth = state.byMonth) => { Object.assign(state, { date, byMonth }); render(); refresh(); };
  const move = (step) => {
    const d = state.date;
    const next = state.byMonth ? new Date(d.getFullYear(), d.getMonth() + step, 1) : new Date(d.getFullYear(), d.getMonth(), d.getDate() + step);
    go(next > now() ? now() : next);
  };
  const bindTop = () => {
    ui.screen().querySelectorAll('[data-month]').forEach((b) => { b.onclick = () => go(state.byMonth && !b.dataset.month && sameMonth(state.date, now()) ? now() : state.date, Boolean(b.dataset.month)); });
    $('#prev').onclick = () => move(-1);
    $('#next').onclick = () => move(1);
    $('.when').onclick = async () => {
      const day = await pickDay(state.date, new Date(now().getFullYear() - 1, now().getMonth(), 1));
      if (day) go(day);
    };
  };

  /** يطلب الجديد من النت، ويرسم فقط لو تغيّر شيء. */
  async function refresh() {
    const { date } = state;
    if (await pullTeam(date) && sameMonth(date, state.date)) ui.redraw();
  }

  const status = (data) => {
    if (cloud.state === 'net') return `<p class="seen wait">مفيش نت${data ? `، دي أرقام ${sameDay(new Date(data.at), now()) ? '' : `${dayName(new Date(data.at))} `}${timeText(new Date(data.at))}` : ''}</p>`;
    return data ? `<p class="seen">آخر تحديث ${timeText(new Date(data.at))}</p>` : '<p class="seen">بيجيب الأرقام...</p>';
  };
  const title = (text) => `<header class="top"><img src="../img/logo.png" alt="صحتك"><h1>${text}</h1></header>`;
  const remind = (r) => `<button class="remind" data-remind="${r.id}">${ICON.chat}فكّره</button>`;

  function whatsapp(phone, text) {
    // من غير رقم يفتح واتساب ويختار الشخص بنفسه.
    open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }
  const bindRemind = (rows) => ui.screen().querySelectorAll('[data-remind]').forEach((b) => {
    const r = rows.find((x) => x.id === b.dataset.remind);
    const when = state.byMonth ? monthName(state.date) : sameDay(state.date, now()) ? 'النهارده' : `يوم ${dayName(state.date)}`;
    b.onclick = (e) => { e.stopPropagation(); whatsapp(r.phone, `السلام عليكم يا ${r.name}، ماتنساش تسجّل مبيعات ${when}`); };
  });

  function teamScreen() {
    const data = ranking(state.date, state.byMonth);
    const t = data?.t || totals([]);
    const missing = data?.rows.filter((r) => r.none && r.active) || [];
    const active = data?.rows.filter((r) => r.active) || [];
    ui.screen().innerHTML = `${ui.sceneTop(true)}<div class="body boss">${top()}
      <div class="row">${Object.keys(SIZES).map((s) => `<div class="tile tall" style="background-image:url(../img/tile_${s}.jpg)">
        <span>${SIZES[s]}<small>${totals(data?.list || [], s).words.split(' + ').map((w) => `<i ${w.length > 10 ? 'class="long"' : ''}>${w}</i>`).join('')}</small></span></div>`).join('')}</div>
      <div class="line cash-row">${ICON.money}التحصيل<b>${formatMoney(data?.cash || 0)} ريال</b></div>
      ${state.byMonth || !active.length ? '' : `<div class="logged"><b>${sameDay(state.date, now()) ? 'سجّلوا النهارده' : 'سجّلوا اليوم ده'}</b><span>${active.length - missing.length} من ${active.length}</span></div>
        <div class="dots">${active.map((r) => `<i class="${r.none ? '' : 'on'}"></i>`).join('')}</div>
        ${missing.map((r) => `<div class="miss"><em></em><b>${esc(r.name)}</b><small>لسه ماسجّلش</small>${remind(r)}</div>`).join('')}`}
      ${data && !active.length ? '<p class="seen">لسه مفيش مناديب. ضيفهم من صفحة «المناديب»</p>' : ''}
      ${status(data)}<button class="link" id="out">تسجيل خروج</button></div>`;
    ui.drawScene(t, true, 'مبيعات الفريق');
    bindTop();
    bindRemind(missing);
    $('#out').onclick = ui.leave;
  }

  function repsScreen() {
    const data = ranking(state.date, state.byMonth);
    const best = Math.max(1, ...(data?.rows || []).map((r) => r.t.value));
    ui.screen().innerHTML = `${title('المناديب')}<div class="body boss b2">${top()}
      <div class="reps">${(data?.rows || []).map((r, i) => `<div class="rep ${r.none ? 'no' : ''} ${r.active ? '' : 'off'}" data-rep="${r.id}" role="button" tabindex="0">
        <i>${r.none ? '!' : i + 1}</i><div><b>${esc(r.name)}</b>${r.none ? '<small>لسه ماسجّلش</small>' : `<u><s style="width:${Math.round((r.t.value / best) * 100)}%"></s></u>`}</div>
        ${r.none ? remind(r) : `<p><strong>${r.t.text} <small>كرتون</small></strong><span>${formatMoney(r.cash)} ريال</span></p>`}</div>`).join('')}</div>
      <button class="outline" id="new">+ إضافة مندوب</button>${status(data)}</div>`;
    bindTop();
    bindRemind(data?.rows || []);
    ui.screen().querySelectorAll('[data-rep]').forEach((b) => { b.onclick = () => openRep(b.dataset.rep); });
    $('#new').onclick = addRep;
  }

  let shot = 0;
  let url = '';
  function reportScreen() {
    const data = ranking(state.date, state.byMonth);
    ui.screen().innerHTML = `${title('التقرير')}<div class="body boss b2">${top()}
      <div class="team-shot">${data ? '' : status(null)}</div>
      <button class="glow green" id="send" disabled>${ICON.send}إرسال التقرير</button></div>`;
    bindTop();
    if (!data) return;
    const mine = ++shot;
    const pane = ui.screen();
    // الصورة تُجهَّز قبل الضغط، لأن الآيفون لا يسمح بالمشاركة بعد انتظار.
    drawTeam(data, state.byMonth, state.date).then((file) => {
      if (mine !== shot || !pane.isConnected) return;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(file);
      $('.team-shot', pane).innerHTML = `<img src="${url}" alt="تقرير الفريق">`;
      const send = $('#send', pane);
      send.disabled = false;
      send.onclick = () => ui.share(file, url);
    }).catch(() => notice('تعذّر تجهيز الصورة، حاول مرة أخرى'));
  }

  // ---- صفحة المندوب وإدارته ----

  function openRep(id) {
    const r = ranking(state.date, state.byMonth)?.rows.find((x) => x.id === id);
    if (!r) return;
    const sheet = $('#sheet');
    const row = (label, x) => `<tr><td>${label}</td><td>${x.cartons}</td><td>${x.packs}</td><td>${x.text}</td></tr>`;
    const at = r.at && new Date(r.at);
    sheet.innerHTML = `<header><button aria-label="رجوع">${ICON.right}</button><span></span></header><div class="scroll">
      <p class="seen">${state.byMonth ? monthName(state.date) : dayName(state.date)}</p>
      <div class="two"><div>صافي المبيعات<strong>${r.t.text}</strong>كرتون</div><div class="g">التحصيل<strong>${formatMoney(r.cash)}</strong>ريال</div></div>
      <div class="card"><table><tr><th>الحجم</th><th>كرتون</th><th>شدة</th><th>الصافي</th></tr>
        ${Object.keys(SIZES).map((s) => row(SIZES[s], totals(r.list, s))).join('')}${row('الكل', r.t)}</table></div>
      <p class="seen">${at ? `آخر مرة وصلت أرقامه: ${dayName(at)} ${timeText(at)}` : 'لسه مادخلش التطبيق'}</p>
      <button class="outline" id="phone">${r.phone ? `رقم الواتساب: <bdi dir="ltr">+${r.phone}</bdi>` : 'إضافة رقم الواتساب'}</button>
      <button class="outline" id="pin">رقم سري جديد</button>
      <button class="outline ${r.active ? 'bad' : ''}" id="stop">${r.active ? 'إيقاف المندوب' : 'رجوع المندوب للشغل'}</button></div>`;
    $('header span', sheet).textContent = r.name;
    sheet.hidden = false;
    document.body.style.overflow = 'hidden';
    $('header button', sheet).onclick = ui.closeSheet;
    const edit = async (action, more = {}) => {
      const a = await bossCall('rep_edit', { p_id: id, p_action: action, ...more });
      if (a.error) { problem(a.error); return null; }
      await refresh();
      return a;
    };
    $('#phone').onclick = async () => {
      const wait = ask(`<h2>رقم الواتساب</h2><input class="field" id="wa" inputmode="tel" dir="ltr" maxlength="20" placeholder="05xxxxxxxx" aria-label="رقم الواتساب">
        <div class="acts"><button type="button" id="no">إلغاء</button><button class="ok" value="ok">حفظ</button></div>`);
      const input = $('#wa');
      input.value = r.phone ? `+${r.phone}` : '';
      $('#no').onclick = () => $('#dialog').close('');
      if (!(await wait)) return;
      const phone = phoneDigits(input.value);
      if (phone && (phone.length < 9 || phone.length > 15)) { notice('الرقم مش كامل'); return; }
      if (await edit('phone', { p_phone: phone })) { openRep(id); notice('اتحفظ الرقم'); }
    };
    $('#pin').onclick = async () => {
      if (!(await ask(`<h2>رقم سري جديد لـ${esc(r.name)}؟</h2><p>الرقم القديم هيبطل، ولازم يدخل بالجديد. أرقامه المسجّلة مش هتتأثر.</p>
        <div class="acts"><button value="">إلغاء</button><button class="ok" value="ok">اعمل رقم</button></div>`))) return;
      const a = await edit('pin');
      if (a) showPin(a.name, a.pin, r.phone);
    };
    $('#stop').onclick = async () => {
      if (r.active && !(await ask(`<h2>إيقاف ${esc(r.name)}؟</h2><p>مش هيقدر يدخل التطبيق، وأرقامه القديمة هتفضل عندك. تقدر ترجّعه في أي وقت.</p>
        <div class="acts"><button value="">إلغاء</button><button class="bad" value="ok">إيقاف</button></div>`))) return;
      if (await edit(r.active ? 'stop' : 'start')) { ui.closeSheet(); notice(r.active ? 'تم الإيقاف' : 'رجع للشغل'); }
    };
  }

  const problem = (error) => notice({
    net: 'مفيش نت، جرّب تاني', taken: 'الاسم ده موجود بالفعل', full: 'وصلت لأقصى عدد مناديب', auth: 'ادخل تاني باسمك ورقمك السري',
  }[error] || 'حصلت مشكلة، راجع البيانات وجرّب تاني');

  async function showPin(name, pin, phone) {
    const send = await ask(`<h2>بيانات دخول ${esc(name)}</h2><p>الرقم السري:</p><p class="pin" dir="ltr">${pin}</p><p>ابعته له دلوقتي، لأنه مش هيظهر تاني.</p>
      <div class="acts"><button value="">تم</button><button class="ok" value="ok">واتساب</button></div>`);
    if (send) whatsapp(phone, `بيانات دخولك على تطبيق صحتك تجربة\nالاسم: ${name}\nالرقم السري: ${pin}\n${location.origin}${location.pathname}`);
  }

  async function addRep() {
    const wait = ask(`<h2>مندوب جديد</h2><input class="field" id="rep" maxlength="30" autocomplete="off" placeholder="الاسم الثلاثي" aria-label="اسم المندوب">
      <input class="field" id="wa" inputmode="tel" dir="ltr" maxlength="20" autocomplete="off" placeholder="رقم الواتساب (اختياري)" aria-label="رقم الواتساب">
      <div class="acts"><button type="button" id="no">إلغاء</button><button class="ok" value="ok">إضافة</button></div>`);
    const [name, wa] = [$('#rep'), $('#wa')];
    $('#no').onclick = () => $('#dialog').close('');
    if (!(await wait)) return;
    const phone = phoneDigits(wa.value);
    if (!fullName(name.value)) { notice('لازم الاسم ثلاثي، زي: أحمد محمد علي'); return; }
    if (phone && (phone.length < 9 || phone.length > 15)) { notice('رقم الواتساب مش كامل'); return; }
    const a = await bossCall('rep_add', { p_name: name.value, p_phone: phone });
    if (a.error) { problem(a.error); return; }
    await refresh();
    ui.redraw();
    showPin(a.name, a.pin, phone);
  }

  return { team: teamScreen, reps: repsScreen, trep: reportScreen, refresh, who: () => me.get()?.name };
}
