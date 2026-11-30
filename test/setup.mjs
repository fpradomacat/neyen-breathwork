// Test setup — loaded with `node --test --import ./test/setup.mjs`.
// The app modules run in the browser; for unit tests localStorage is an
// in-memory Map.

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};
