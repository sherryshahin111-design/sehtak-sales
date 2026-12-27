// شاشات المشرف: الفريق، والمناديب، والتقرير. يشوف فقط ولا يغيّر رقماً.
import { bossCall, canPush, cloud, dayId, me, pullTeam, pushOn, startPush, team } from './cloud.js';
import {
  SIZES, countText, dayName, englishDigits, firstMonth, formatMoney, monthName, sameDay, sameMonth, sumCash, timeText, totals,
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
    const at = !byMonth && r.shut?.[dayId(date)]?.[0];
    return { ...r, list, money, t: totals(list), cash: sumCash(money), none: !list.length && !money.length, shutAt: at ? new Date(at) : null };
  }).filter((r) => r.active || !r.none);
  rows.sort((a, b) => a.none - b.none || b.t.value - a.t.value || b.cash - a.cash);
  const all = rows.flatMap((r) => r.list);
  return { rows, list: all, t: totals(all), cash: rows.reduce((n, r) => n + r.cash, 0), at: data.at };
}

/** كل بيع وتحصيل بوقته، والأحدث أولاً. */
export const operations = (rows) => rows.flatMap((r) => [
  ...r.list.map((x) => ({ name: r.name, time: x.time, tag: SIZES[x.size], unit: x.unit, text: countText(x.quantity, x.unit) })),
  ...r.money.map((x) => ({ name: r.name, time: x.time, tag: 'تحصيل', unit: 'cash', text: `${formatMoney(x.halalas)} ريال` })),
]).sort((a, b) => b.time - a.time);

export const phoneDigits = (text) => {
  const d = englishDigits(text).replace(/\D/g, '').replace(/^00/, '');
  return /^05\d{8}$/.test(d) ? `966${d.slice(1)}` : /^01\d{9}$/.test(d) ? `20${d.slice(1)}` : d;
};

export function bossScreens(ui) {
  const { $, ICON, state, render, notice, ask, pickDay } = ui;
  const NONE = 'لسه مفيش مناديب.<br>كل مندوب يسجّل نفسه، ويظهر هنا لوحده';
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
  const title = (text) => `<header class="top"><img src="img/logo.png" alt="صحتك"><h1>${text}</h1></header>`;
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

  const opLines = (list, named) => `<div class="list">${list.map((x) => `<div class="line op"><span class="tag ${x.unit}">${x.tag}</span>
    <div><b>${x.text}</b>${named ? `<small>${esc(x.name)}</small>` : ''}</div><time>${timeText(x.time)}</time></div>`).join('')}</div>`;

  /** كل عمليات اليوم لكل المناديب. */
  function openOperations() {
    const list = operations(ranking(state.date, false)?.rows || []);
    const sheet = $('#sheet');
    sheet.innerHTML = `<header><button aria-label="رجوع">${ICON.right}</button><span>عمليات اليوم (${list.length})</span></header><div class="scroll">
      <p class="seen">${dayName(state.date)}</p>${opLines(list, true)}</div>`;
    sheet.hidden = false;
    document.body.style.overflow = 'hidden';
    $('header button', sheet).onclick = ui.closeSheet;
  }

  /** المشرف وحده يفتح يوماً مقفولاً. */
  async function openDay(r, day) {
    const a = await bossCall('day_open', { p_id: r.id, p_day: day });
    if (a.error) { problem(a.error); return false; }
    await refresh();
    notice(`اتفتح لـ${r.name}، ويقدر يعدّل دلوقتي`);
    return true;
  }
  const dayOf = (id) => new Date(Math.floor(id / 10000), (Math.floor(id / 100) % 100) - 1, id % 100);

  /** من قفل يومه ومن لسه. */
  function closings(active) {
    const today = sameDay(state.date, now());
    const order = [...active].sort((a, b) => (b.shutAt || 0) - (a.shutAt || 0) || a.none - b.none);
    return `<div class="logged"><b>${today ? 'قفّلوا اليوم' : 'قفّلوا اليوم ده'}</b><span>${active.filter((r) => r.shutAt).length} من ${active.length}</span></div>
      <div class="closings">${order.map((r) => (r.shutAt
    ? `<div class="end on"><em>✓</em><div><b>${esc(r.name)}</b><small>${r.none ? 'مفيش بيع ولا تحصيل' : `${r.t.text} كرتون · ${formatMoney(r.cash)} ريال`}</small></div><time>${timeText(r.shutAt)}</time></div>`
    : `<div class="end"><em></em><div><b>${esc(r.name)}</b><small>${r.none ? (today ? 'لسه ماسجّلش' : 'ماسجّلش') : today ? 'لسه شغال' : 'ماقفلش'}</small></div>${r.none ? remind(r) : ''}</div>`)).join('')}</div>`;
  }

  function teamScreen() {
    const data = ranking(state.date, state.byMonth);
    const t = data?.t || totals([]);
    const missing = data?.rows.filter((r) => r.none && r.active) || [];
    const active = data?.rows.filter((r) => r.active) || [];
    const ops = state.byMonth ? [] : operations(data?.rows || []);
    const asks = (team(state.date)?.reps || []).filter((r) => r.active).flatMap((r) => (r.asks || []).map((day) => ({ r, day })));
    ui.screen().innerHTML = `${ui.sceneTop(true)}<div class="body boss">${top()}
      <div class="row">${Object.keys(SIZES).map((s) => `<div class="tile tall" style="background-image:url(img/tile_${s}.jpg)">
        <span>${SIZES[s]}<small>${totals(data?.list || [], s).words.split(' + ').map((w) => `<i ${w.length > 10 ? 'class="long"' : ''}>${w}</i>`).join('')}</small></span></div>`).join('')}</div>
      <div class="line cash-row">${ICON.money}التحصيل<b>${formatMoney(data?.cash || 0)} ريال</b></div>
      ${asks.map(({ r, day }, i) => `<div class="asks"><div><b>${esc(r.name)}</b><small>قفل ${sameDay(dayOf(day), now()) ? 'اليوم' : dayName(dayOf(day))} وعاوز يعدّل</small></div><button data-ask="${i}">افتحله</button></div>`).join('')}
      ${ops.length ? `<div class="head"><h2>آخر العمليات</h2>${ops.length > 3 ? `<button id="ops">الكل (${ops.length})</button>` : ''}</div>${opLines(ops.slice(0, 3), true)}` : ''}
      ${state.byMonth || !active.length ? '' : closings(active)}
      ${!canPush() || pushOn() ? '' : Notification.permission === 'denied' ? '<p class="seen">الإشعارات مقفولة من إعدادات الجوال</p>'
    : '<button class="outline" id="bell">فعّل الإشعارات</button>'}
      ${data && !active.length ? `<p class="seen">${NONE}</p>` : ''}
      ${status(data)}<button class="link" id="out">تسجيل خروج</button></div>`;
    ui.drawScene(t, true, 'مبيعات الفريق');
    bindTop();
    bindRemind(missing);
    $('#out').onclick = ui.leave;
    if ($('#ops')) $('#ops').onclick = openOperations;
    ui.screen().querySelectorAll('[data-ask]').forEach((b) => {
      const { r, day } = asks[b.dataset.ask];
      b.onclick = async () => { b.disabled = true; if (!(await openDay(r, day))) b.disabled = false; };
    });
    if ($('#bell')) {
      $('#bell').onclick = () => told(startPush());
    }
  }

  function repsScreen() {
    const data = ranking(state.date, state.byMonth);
    const best = Math.max(1, ...(data?.rows || []).map((r) => r.t.value));
    ui.screen().innerHTML = `${title('المناديب')}<div class="body boss b2">${top()}
      <div class="reps">${(data?.rows || []).map((r, i) => `<div class="rep ${r.none ? 'no' : ''} ${r.active ? '' : 'off'}" data-rep="${r.id}" role="button" tabindex="0">
        <i>${r.none ? '!' : i + 1}</i><div><b>${esc(r.name)}</b>${r.none ? '<small>لسه ماسجّلش</small>' : `<u><s style="width:${Math.round((r.t.value / best) * 100)}%"></s></u>`}</div>
        ${r.none ? remind(r) : `<p><strong>${r.t.text} <small>كرتون</small></strong><span>${formatMoney(r.cash)} ريال</span></p>`}</div>`).join('')}</div>
      ${data && !data.rows.length ? `<p class="seen">${NONE}</p>` : ''}${status(data)}</div>`;
    bindTop();
    bindRemind(data?.rows || []);
    ui.screen().querySelectorAll('[data-rep]').forEach((b) => { b.onclick = () => openRep(b.dataset.rep); });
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
    drawTeam(data, state.byMonth, state.date).then((files) => {
      if (mine !== shot || !pane.isConnected) return;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(files.png);
      $('.team-shot', pane).innerHTML = `<img src="${url}" alt="تقرير الفريق">`;
      const send = $('#send', pane);
      send.disabled = false;
      send.onclick = () => ui.sendAs(files);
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
      ${state.byMonth || r.none ? '' : `<h2>العمليات (${r.list.length + r.money.length})</h2>${opLines(operations([r]), false)}`}
      ${r.shutAt ? `<div class="shut">${ICON.lock}<div><b>اليوم مقفول</b><small>قفله الساعة ${timeText(r.shutAt)}</small></div><button id="undo-shut">افتحله اليوم</button></div>` : ''}
      <p class="seen">${at ? `آخر مرة وصلت أرقامه: ${dayName(at)} ${timeText(at)}` : 'لسه مادخلش التطبيق'}</p>
      <button class="outline" id="phone">${r.phone ? `رقم الواتساب: <bdi dir="ltr">+${r.phone}</bdi>` : 'إضافة رقم الواتساب'}</button>
      <button class="outline" id="open">نسي رقمه السري؟ افتحله الحساب</button>
      <button class="outline ${r.active ? 'bad' : ''}" id="stop">${r.active ? 'إيقاف المندوب' : 'رجوع المندوب للشغل'}</button></div>`;
    $('header span', sheet).textContent = r.name;
    sheet.hidden = false;
    document.body.style.overflow = 'hidden';
    $('header button', sheet).onclick = ui.closeSheet;
    if ($('#undo-shut')) {
      $('#undo-shut').onclick = async () => {
        $('#undo-shut').disabled = true;
        if (await openDay(r, dayId(state.date))) openRep(id); else $('#undo-shut').disabled = false;
      };
    }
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
    $('#open').onclick = async () => {
      if (!(await ask(`<h2>نفتح حساب ${esc(r.name)}؟</h2><p>الرقم القديم هيبطل، وأول ما يدخل باسمه يختار رقم جديد بنفسه. أرقامه المسجّلة مش هتتأثر.</p>
        <div class="acts"><button value="">إلغاء</button><button class="ok" value="ok">افتحه</button></div>`))) return;
      const a = await edit('open');
      if (!a) return;
      if (await ask(`<h2>الحساب اتفتح</h2><p>قوله يدخل دلوقتي باسمه ويختار رقم سري جديد.</p>
        <div class="acts"><button value="">تم</button><button class="ok" value="ok">واتساب</button></div>`)) whatsapp(r.phone, `افتح مبيعات صحتك وادخل باسمك: ${a.name}\nواختار رقم سري جديد من 6 أرقام`);
    };
    $('#stop').onclick = async () => {
      if (r.active && !(await ask(`<h2>إيقاف ${esc(r.name)}؟</h2><p>مش هيقدر يدخل التطبيق، وأرقامه القديمة هتفضل عندك. تقدر ترجّعه في أي وقت.</p>
        <div class="acts"><button value="">إلغاء</button><button class="bad" value="ok">إيقاف</button></div>`))) return;
      if (await edit(r.active ? 'stop' : 'start')) { ui.closeSheet(); notice(r.active ? 'تم الإيقاف' : 'رجع للشغل'); }
    };
  }

  const problem = (error) => notice({
    net: 'مفيش نت، جرّب تاني', auth: 'ادخل تاني باسمك وأرقامك',
  }[error] || 'حصلت مشكلة، راجع البيانات وجرّب تاني');

  /** نتيجة التفعيل. الإذن نفسه يُطلب في لحظة الضغط، وإلا يرفضه الآيفون. */
  async function told(job) {
    let error;
    try { error = await job; } catch { error = 'net'; }
    ui.redraw();
    notice(!error ? 'تمام، هيوصلك إشعار بكل جديد' : error === 'denied' ? 'الإشعارات مقفولة. افتحها من إعدادات الجوال' : 'ماتفعّلتش، جرّب تاني والنت شغال');
  }

  /** بعد كل دخول: يسأل عن الإشعار، ولو الإذن موجود من قبل يرجع وحده. */
  async function wake() {
    if (!canPush() || Notification.permission === 'denied') return;
    if (Notification.permission === 'granted') {
      try { await startPush(); } catch { return; }
      ui.redraw();
      return;
    }
    ask(`<h2>الإشعارات</h2><p>نبعتلك إشعار مع كل بيع وتحصيل، ولما مندوب يقفل اليوم؟<br>دوس «موافق»، وبعدها «سماح».</p>
      <div class="acts"><button value="">بعدين</button><button class="ok" value="ok">موافق</button></div>`);
    $('#dialog .ok').onclick = () => { told(startPush()); };
  }

  return { wake, team: teamScreen, reps: repsScreen, trep: reportScreen, refresh, who: () => me.get()?.name };
}
