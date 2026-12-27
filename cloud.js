// الدخول ونقل الأرقام. الجوال هو الأصل: كل شيء يعمل بدون نت، والنقل يتم وحده عندما يتوفر.
import { cash, sales, savedMonths } from './logic.js';
import { store } from './store.js';

const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const API = LOCAL ? location.origin : 'https://zzslobbpcnqqgutohqjc.supabase.co';
// مفتاح عام مكانه التطبيق، والحماية في قاعدة البيانات نفسها.
const KEY = 'sb_publishable_P8Yx4GCNF2sQTJPvK0eaaA_NnDM7fHE';

/** يعيد الرد، أو { error: 'net' } لو لا يوجد نت. */
export async function call(name, body = {}, keepalive = false) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20000);
  try {
    const response = await fetch(`${API}/rest/v1/rpc/${name}`, {
      method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal, keepalive,
    });
    if (!response.ok) return { error: response.status >= 500 || response.status === 429 ? 'net' : 'data' };
    return await response.json().catch(() => ({})) ?? {};
  } catch { return { error: 'net' }; } finally { clearTimeout(timer); }
}

const json = (key) => { try { return JSON.parse(store.getItem(key)); } catch { return null; } };

export const me = { get: () => json('me'), set: (v) => store.setItem('me', JSON.stringify(v)) };

/** اسم صاحب الأرقام التي على الجوال، ويبقى معروفاً بعد الخروج. */
export const owner = () => json('owner')?.name || '';
const rowsHere = () => sales.rows().length + cash.rows().length;

/**
 * دخول أو تسجيل جديد. يعيد '' لو نجح، أو سبب الرفض.
 * isNew(name, rows): يُسأل قبل عمل حساب جديد. keep(name, rows): قبل إرسال أرقام موجودة لأول مرة.
 */
export async function login(boss, name, code, pin, { isNew, keep }) {
  const rows = rowsHere();
  // أرقام مندوب آخر على الجوال: لا يُعمل حساب جديد فوقها.
  const body = boss ? { p_name: name, p_code: code, p_pin: pin } : { p_name: name, p_pin: pin };
  const way = boss ? 'boss_login' : 'rep_login';
  let r = await call(way, { ...body, p_new: false });
  let agreed = false;
  if (r.new) {
    if (!boss && owner() && owner() !== r.name && rows) return 'other';
    if (!(await isNew(r.name, boss || owner() ? 0 : rows))) return 'cancel';
    agreed = true;
    r = await call(way, { ...body, p_new: true });
  }
  if (r.error || !r.token) return r.error || 'net';
  const refuse = (why) => { call('logout', { p_token: r.token }); return why; };
  if (!boss) {
    const before = json('owner');
    if (before && before.id !== r.id && rows) return refuse('other');
    if (!before && rows && !agreed && !(await keep(r.name, rows))) return refuse('cancel');
    if (before?.id !== r.id) {
      savedMonths('base_').forEach((id) => store.removeItem(baseKey(id)));
      ['shut', 'shut_new'].forEach((key) => store.removeItem(key));
    }
    store.setItem('owner', JSON.stringify({ id: r.id, name: r.name }));
  }
  me.set(r);
  store.removeItem('push');
  cloud.state = 'idle';
  return '';
}

/** الأرقام تبقى على الجوال، والدخول بنفس الاسم يكمل من مكانه. */
function leaveAccount() {
  if (me.get()?.role === 'boss') store.keys().filter((key) => key.startsWith('team_')).forEach((key) => store.removeItem(key));
  store.removeItem('me');
  parsed.clear();
}
export function logout() {
  const user = me.get();
  if (user?.token) call('logout', { p_token: user.token }, true);
  cloud.state = 'idle';
  leaveAccount();
}

// ---- المندوب ----

const EMPTY = { rev: 0, s: [], c: [] };
const baseKey = (id) => `base_${id}`;
const base = (id) => json(baseKey(id)) || EMPTY;
const same = (a, b) => a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n');
const local = (id) => ({ s: sales.raw(id), c: cash.raw(id) });
const months = () => [...new Set([...savedMonths('sales_'), ...savedMonths('cash_'), ...savedMonths('base_')])].sort((a, b) => a - b);
const dirty = (id) => { const [a, b] = [local(id), base(id)]; return !same(a.s, b.s) || !same(a.c, b.c); };

const count = (rows) => rows.reduce((m, r) => m.set(r, (m.get(r) || 0) + 1), new Map());

/** المحلي + ما أضافه الجهاز الآخر − ما حذفه. السطر المتكرر يُحسب بعدده. */
export function merge3(old, mine, other) {
  const [o, m, t] = [old, mine, other].map(count);
  const out = [];
  for (const row of new Set([...mine, ...other])) {
    const n = Math.max(0, (m.get(row) || 0) + (t.get(row) || 0) - (o.get(row) || 0));
    for (let i = 0; i < n; i += 1) out.push(row);
  }
  const time = (row) => Number(row.slice(row.lastIndexOf(',') + 1));
  return out.sort((a, b) => time(a) - time(b));
}

/** عدد العمليات التي لم تصل بعد (إضافة أو حذف). */
export function waiting() {
  let n = 0;
  for (const id of months()) {
    const [a, b] = [local(id), base(id)];
    for (const k of ['s', 'c']) {
      const [x, y] = [count(a[k]), count(b[k])];
      for (const row of new Set([...a[k], ...b[k]])) n += Math.abs((x.get(row) || 0) - (y.get(row) || 0));
    }
  }
  return n;
}

// ---- قفل اليوم: المندوب يقفل، والمشرف وحده يفتح ----

/** 20261227 */
export const dayId = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
// shut: ما عند السيرفر {يوم: [وقت القفل, طلب فتحه؟]} ، وshut_new: قفل لم يصل بعد {يوم: وقت}.
const unsent = () => json('shut_new') || {};

/** null لو اليوم مفتوح. */
export function shut(day) {
  const id = dayId(day);
  const mine = unsent()[id];
  if (mine) return { at: new Date(mine), sent: false, asked: false };
  const [at, asked] = json('shut')?.[id] || [];
  return at ? { at: new Date(at), sent: true, asked } : null;
}

export function shutDay(day) {
  store.setItem('shut_new', JSON.stringify({ ...unsent(), [dayId(day)]: Date.now() }));
  return sync();
}

/** يعيد '' لو وصل الطلب للمشرف. */
export async function askOpen(day) {
  await sync();
  if (!shut(day)) return '';
  const r = await call('day_ask', { p_token: me.get()?.token, p_day: dayId(day) });
  await sync();
  return r.error || '';
}

/** قفل لم يصل، أو يوم ينتظر المشرف يفتحه. */
export const awaited = () => Object.keys(unsent()).length > 0 || Object.values(json('shut') || {}).some(([, asked]) => asked);

export const cloud = { state: 'idle', at: () => Number(store.getItem('synced_at')) || 0, onChange: () => {}, onAuth: () => {}, onJoin: () => {} };
let running = null;
let again = false;

function apply(doc) {
  const before = base(doc.m);
  const mine = local(doc.m);
  const s = merge3(before.s, mine.s, doc.s);
  const c = merge3(before.c, mine.c, doc.c);
  const added = !same(s, mine.s) || !same(c, mine.c);
  if (!same(s, mine.s)) sales.put(doc.m, s);
  if (!same(c, mine.c)) cash.put(doc.m, c);
  store.setItem(baseKey(doc.m), JSON.stringify({ rev: doc.rev, s: doc.s, c: doc.c }));
  return added;
}

async function run(keepalive) {
  const user = me.get();
  if (user?.role !== 'rep' || !user.token) return false;
  let changed = false;
  for (let round = 0; round < 6; round += 1) {
    const push = months().filter(dirty).slice(0, 50).map((id) => ({ m: id, rev: base(id).rev, ...local(id) }));
    const known = Object.fromEntries(savedMonths('base_').map((id) => [id, base(id).rev]));
    const closing = unsent();
    const body = { p_token: user.token, p_push: push, p_known: known, p_shut: Object.entries(closing).map(([d, at]) => ({ d: Number(d), at })) };
    const r = await call('sync', body, keepalive && JSON.stringify(body).length < 60000);
    if (me.get()?.token !== user.token) return changed; // خرج أثناء النقل
    if (r.error || !r.saved) {
      cloud.state = r.error === 'auth' ? 'auth' : r.error === 'data' ? 'problem' : 'net';
      if (r.error === 'auth') { leaveAccount(); cloud.onAuth(); }
      return changed;
    }
    for (const doc of push) {
      if (r.saved[doc.m]) store.setItem(baseKey(doc.m), JSON.stringify({ rev: r.saved[doc.m], s: doc.s, c: doc.c }));
    }
    for (const doc of r.changed) changed = apply(doc) || changed;
    if (r.shut) {
      changed = changed || JSON.stringify(r.shut) !== store.getItem('shut');
      store.setItem('shut', JSON.stringify(r.shut));
      store.setItem('shut_new', JSON.stringify(Object.fromEntries(Object.entries(unsent()).filter(([d]) => !closing[d]))));
    }
    cloud.state = 'ok';
    store.setItem('synced_at', Date.now());
    if (!months().some(dirty)) break;
  }
  return changed;
}

/** نقل واحد فقط في كل وقت، ومن يطلب أثناءه ينتظر دورة جديدة. */
export function sync(keepalive = false) {
  if (running) { again = true; return running; }
  running = (async () => {
    let changed = false;
    do {
      again = false;
      try { changed = await run(keepalive) || changed; } catch { cloud.state = 'net'; }
    } while (again && cloud.state === 'ok');
    running = null;
    cloud.onChange(changed);
    return changed;
  })();
  return running;
}

let soon;
export function changedLocally() {
  clearTimeout(soon);
  soon = setTimeout(sync, 700);
}

// ---- المشرف ----

const monthOf = (d) => d.getFullYear() * 100 + d.getMonth() + 1;
const parsed = new Map(); // شهر → مناديب بعد القراءة

export function team(date) {
  const id = monthOf(date);
  if (!parsed.has(id)) {
    const saved = json(`team_${id}`);
    if (!saved) return null;
    parsed.set(id, { at: saved.at, reps: saved.reps.map((r) => ({ ...r, sales: sales.parse(r.s), cash: cash.parse(r.c) })) });
  }
  return parsed.get(id);
}

/** true لو وصل جديد. */
export async function pullTeam(date) {
  const user = me.get();
  if (user?.role !== 'boss') return false;
  const id = monthOf(date);
  const old = json(`team_${id}`)?.reps || [];
  const r = await call('team', { p_token: user.token, p_month: id, p_known: Object.fromEntries(old.map((x) => [x.id, x.rev])) });
  if (me.get()?.token !== user.token) return false;
  if (r.error || !r.reps) {
    const before = cloud.state;
    cloud.state = r.error === 'auth' ? 'auth' : 'net';
    if (r.error === 'auth') { leaveAccount(); cloud.onAuth(); }
    return before !== cloud.state;
  }
  const reps = r.reps.map((x) => (x.s ? x : { ...x, s: old.find((o) => o.id === x.id)?.s || [], c: old.find((o) => o.id === x.id)?.c || [] }));
  const news = cloud.state !== 'ok' || JSON.stringify(reps.map((x) => ({ ...x, at: 0 }))) !== JSON.stringify(old.map((x) => ({ ...x, at: 0 })));
  cloud.state = 'ok';
  // مندوب لم يظهر من قبل = سجّل الآن.
  const seen = json('team_seen');
  const fresh = seen ? reps.filter((x) => !seen.includes(x.id)) : [];
  if (!seen || fresh.length) store.setItem('team_seen', JSON.stringify(reps.map((x) => x.id)));
  if (fresh.length) cloud.onJoin(fresh.map((x) => x.name));
  try { store.setItem(`team_${id}`, JSON.stringify({ at: Date.now(), reps })); } catch { /* الذاكرة ممتلئة، نكمل من الذاكرة الحية */ }
  parsed.set(id, { at: Date.now(), reps: reps.map((x) => ({ ...x, sales: sales.parse(x.s), cash: cash.parse(x.c) })) });
  return news;
}

export const forget = () => parsed.clear();
export const bossCall = (name, body) => call(name, { p_token: me.get()?.token, ...body });

// ---- إشعار المشرف ----

export const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushOn = () => canPush() && Notification.permission === 'granted' && store.getItem('push') === me.get()?.id;

/** يطلب الإذن ثم يسجّل الجوال. يعيد '' لو نجح. لازم يبدأ من ضغطة. */
export async function startPush() {
  if (await Notification.requestPermission() !== 'granted') return 'denied';
  const { key, error } = await bossCall('push_add');
  if (!key) return error || 'net';
  const reg = await navigator.serviceWorker.ready;
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const old = await reg.pushManager.getSubscription();
  const same = old && String(new Uint8Array(old.options.applicationServerKey || [])) === String(bytes);
  if (old && !same) await old.unsubscribe();
  const sub = (same ? old : await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })).toJSON();
  const r = await bossCall('push_add', { p_endpoint: sub.endpoint, p_p256dh: sub.keys.p256dh, p_auth: sub.keys.auth });
  if (r.error) return r.error;
  store.setItem('push', me.get().id);
  return '';
}
