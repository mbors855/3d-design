// v92: het laatste werkstuk vanzelf bewaren op dit apparaat (IndexedDB), zodat een herladen of weggegooid tabblad op de
// telefoon geen werk kost. Er gaat niets naar een server. Eén plek: het nieuwste project vervangt het vorige.
const DB = 'ddcad-autosave', STORE = 'project', KEEP = 14 * 24 * 3600e3;
function tx(mode, fn) {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onerror = () => reject(r.error);
    r.onsuccess = () => { const db = r.result, t = db.transaction(STORE, mode), q = fn(t.objectStore(STORE)); t.oncomplete = () => { db.close(); resolve(q?.result); }; t.onerror = t.onabort = () => { db.close(); reject(t.error); }; };
  });
}
// info: { work, jaw, code, scanName } voor de knop 'Verder met …' zonder het hele project te lezen
export const putAutosave = (json, info) => tx('readwrite', s => { s.put(json, 'json'); return s.put({ ...info, at: Date.now(), size: json.length }, 'info'); }).catch(() => null);
export const autosaveInfo = () => tx('readonly', s => s.get('info')).then(i => i && Date.now() - i.at < KEEP ? i : null).catch(() => null);
export const getAutosave = () => tx('readonly', s => s.get('json')).catch(() => null);
export const clearAutosave = () => tx('readwrite', s => s.clear()).catch(() => null);
