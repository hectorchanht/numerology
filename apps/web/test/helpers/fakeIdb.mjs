// 極簡 in-memory IndexedDB shim(put/get 走 structuredClone,同真 IDB 一樣按值存),測試共用。
function req() {
  return { result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
}
const later = (fn) => setTimeout(fn, 0);

export function makeFakeIdb() {
  const dbs = new Map(); // name -> Map(storeName -> Map(key -> value))
  return {
    dbs,
    open(name) {
      const r = req();
      later(() => {
        const isNew = !dbs.has(name);
        if (isNew) dbs.set(name, new Map());
        const stores = dbs.get(name);
        const db = {
          objectStoreNames: { contains: (s) => stores.has(s) },
          createObjectStore: (s) => { stores.set(s, new Map()); },
          close() {},
          transaction(storeName) {
            const t = { oncomplete: null, onerror: null };
            const data = stores.get(storeName);
            if (!data) throw new Error(`NotFoundError: ${storeName}`);
            const op = (fn) => {
              const q = req();
              later(() => {
                q.result = fn();
                q.onsuccess?.();
                later(() => t.oncomplete?.());
              });
              return q;
            };
            t.objectStore = () => ({
              get: (k) => op(() => (data.has(k) ? structuredClone(data.get(k)) : undefined)),
              getAll: () => op(() => [...data.values()].map((v) => structuredClone(v))),
              put: (v) => op(() => { data.set(v.id, structuredClone(v)); return v.id; }),
              delete: (k) => op(() => { data.delete(k); }),
              clear: () => op(() => { data.clear(); }),
            });
            return t;
          },
        };
        r.result = db;
        if (isNew) r.onupgradeneeded?.();
        r.onsuccess?.();
      });
      return r;
    },
  };
}
