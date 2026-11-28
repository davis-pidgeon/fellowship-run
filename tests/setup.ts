import "@testing-library/jest-dom";

// Node 25+ defines globalThis.localStorage as undefined when --localstorage-file is omitted,
// which shadows jsdom's Storage in Vitest. Provide a clean in-memory fallback when missing.
if (typeof window !== "undefined" && typeof globalThis.localStorage === "undefined") {
  const store = new Map<string, string>();
  const memoryStorage: Storage = {
    get length() { return store.size; },
    clear: () => store.clear(),
    getItem: (k) => (store.has(k) ? store.get(k)! : null),
    key: (i) => Array.from(store.keys())[i] ?? null,
    removeItem: (k) => { store.delete(k); },
    setItem: (k, v) => { store.set(k, String(v)); },
  };
  Object.defineProperty(globalThis, "localStorage", { value: memoryStorage, configurable: true, writable: true });
  if (typeof window.localStorage === "undefined") {
    Object.defineProperty(window, "localStorage", { value: memoryStorage, configurable: true, writable: true });
  }
}

