// بيانات التجربة في خانات باسم مختلف، فلا تلمس بيانات التطبيق الأصلي أبداً.
const P = 'trial_';
export const store = {
  getItem: (key) => localStorage.getItem(P + key),
  setItem: (key, value) => localStorage.setItem(P + key, value),
  removeItem: (key) => localStorage.removeItem(P + key),
  keys: () => Object.keys(localStorage).filter((key) => key.startsWith(P)).map((key) => key.slice(P.length)),
  clear: () => store.keys().forEach((key) => store.removeItem(key)),
};
