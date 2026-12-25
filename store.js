// خانات التطبيق على الجوال. بيانات «صحتك تجربة» في نفس المتصفح لا تُقرأ ولا تُمس.
export const store = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: (key) => localStorage.removeItem(key),
  keys: () => Object.keys(localStorage).filter((key) => !key.startsWith('trial_')),
};
