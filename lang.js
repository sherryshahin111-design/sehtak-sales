// لغة الشاشات: عربي أو إنجليزي، لكل جوال اختياره. التقرير والرسائل تبقى بالعربي دائماً.
import * as ar from './logic.js';
import { store } from './store.js';

export const english = () => store.getItem('lang') === 'en';

/** النص بلغة الشاشة. */
export const L = (arabic, inEnglish) => (english() ? inEnglish : arabic);

/** يضبط اتجاه الصفحة. يُنادى عند الفتح وعند تغيير اللغة. */
export function applyLang() {
  document.documentElement.lang = L('ar', 'en');
  document.documentElement.dir = L('rtl', 'ltr');
}
export function switchLang() {
  store.setItem('lang', L('en', 'ar'));
  applyLang();
}
applyLang();

/** زر "ع | EN". */
export const langButton = () => `<button type="button" class="lang" data-lang dir="ltr" aria-label="${L('Switch to English', 'التحويل للعربية')}">
  <b class="${L('', 'on')}">EN</b><b class="${L('on', '')}">ع</b></button>`;

// ---- نفس كتابة logic.js بلغة الشاشة ----

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SIZE = { quarter: 'Quarter', half: 'Half', riyal: 'Riyal' };
const UNIT = { carton: 'carton', pack: 'pack' };

export const weekday = (d) => L(ar.weekday(d), DAYS[d.getDay()]);
/** "Sun 27/12" */
export const dayName = (d) => L(ar.dayName(d), `${DAYS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`);
export const fullDay = (d) => `${dayName(d)}/${d.getFullYear()}`;
/** "Dec 2026" */
export const monthName = (d) => L(ar.monthName(d), `${MONTHS[d.getMonth()]} ${d.getFullYear()}`);
export const timeText = (d) => L(ar.timeText(d), ar.timeText(d).replace('ص', 'AM').replace('م', 'PM'));
export const sizeName = (size) => L(ar.SIZES[size], SIZE[size]);
export const unitName = (unit) => L(ar.UNITS[unit].one, unit === 'carton' ? 'Carton' : 'Pack');
/** "5 كراتين" أو "5 cartons" */
export const countText = (n, unit) => L(ar.countText(n, unit), `${n} ${UNIT[unit]}${n === 1 ? '' : 's'}`);
/** الكراتين في سطر والشدات في سطر. */
export const soldLines = (t) => [t.cartons && countText(t.cartons, 'carton'), t.packs && countText(t.packs, 'pack')].filter(Boolean);
