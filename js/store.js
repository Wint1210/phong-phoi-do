// Lưu tủ đồ trong IndexedDB của trình duyệt. Hỏng hoặc bị chặn thì vẫn chạy, chỉ là không lưu.
const store = (() => {
  const open = new Promise(ok => {
    try {
      const q = indexedDB.open('phong-phoi-do', 1);
      q.onupgradeneeded = () => { q.result.createObjectStore('items', { keyPath: 'id' }); q.result.createObjectStore('kv'); };
      q.onsuccess = () => ok(q.result); q.onerror = q.onblocked = () => ok(null);
    } catch { ok(null); }
  });
  const run = async (name, mode, fn) => {
    const db = await open; if (!db) return undefined;
    return new Promise((ok, no) => { const t = db.transaction(name, mode), r = fn(t.objectStore(name)); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); });
  };
  return {
    items: () => run('items', 'readonly', s => s.getAll()),
    put: it => { const { m, el, v, ...o } = it; return run('items', 'readwrite', s => s.put(o)); },
    del: id => run('items', 'readwrite', s => s.delete(id)),
    get: k => run('kv', 'readonly', s => s.get(k)),
    set: (k, v) => run('kv', 'readwrite', s => s.put(v, k)),
  };
})();
