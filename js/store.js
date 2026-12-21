// Безопасная обёртка над localStorage (в некоторых режимах он недоступен).
const mem = new Map();
export const store = {
  get(k, def = null) {
    try {
      const v = localStorage.getItem('kubik:' + k);
      return v === null ? def : JSON.parse(v);
    } catch (e) { return mem.has(k) ? mem.get(k) : def; }
  },
  set(k, v) {
    try { localStorage.setItem('kubik:' + k, JSON.stringify(v)); } catch (e) { mem.set(k, v); }
  },
};
