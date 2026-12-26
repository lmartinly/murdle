// Kişisel veri IndexedDB'de durur. Vaka kütüphanesiyle karışmaz.
const DB = 'murdle-dava-dosyalari', VER = 1;
let dbp;
function db() {
  return dbp ||= new Promise((ok, no) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => { r.result.createObjectStore('progress', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; ok(r.result); };
    r.onerror = () => { dbp = null; no(r.error); };
  });
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction(store, mode), q = fn(t.objectStore(store));
    t.oncomplete = () => ok(q?.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
  });
}
export const DEFAULTS = { auto: 0, phoneGrid: 'block', showTimer: true, v: 2 };
export const state = { progress: new Map(), prefs: { ...DEFAULTS }, error: null };

export async function load() {
  try {
    for (const p of await tx('progress', 'readonly', (s) => s.getAll())) state.progress.set(p.id, p);
    const saved = await tx('kv', 'readonly', (s) => s.get('prefs'));
    if (saved) Object.assign(state.prefs, saved, saved.v === 2 ? {} : { auto: 0, v: 2 }); // otomatik eleme artık kapalı başlar
  } catch (e) { state.error = e; }
}
export const kvGet = (k) => tx('kv', 'readonly', (s) => s.get(k));
export const kvSet = (k, v) => tx('kv', 'readwrite', (s) => s.put(v, k));
export const kvDel = (k) => tx('kv', 'readwrite', (s) => s.delete(k));
export const savePrefs = () => kvSet('prefs', { ...state.prefs });

export const blank = (id) => ({ id, marks: {}, undo: [], redo: [], ticks: [], st: {}, notes: '', elapsed: 0, verdict: [], attempts: 0,
  jokers: [], given: [], revealedAt: null, startedAt: null, updatedAt: null, solvedAt: null, solvedElapsed: null });
export const getProgress = (id) => state.progress.get(id);
export async function saveProgress(p) {
  state.progress.set(p.id, p);
  try { await tx('progress', 'readwrite', (s) => s.put(structuredClone(p))); state.error = null; }
  catch (e) { state.error = e; dispatchEvent(new CustomEvent('store-error')); }
}
export async function dropProgress(id) { state.progress.delete(id); await tx('progress', 'readwrite', (s) => s.delete(id)); }
export async function resetAll() { state.progress.clear(); await tx('progress', 'readwrite', (s) => s.clear()); }
export const statusOf = (p) => p?.solvedAt ? 'solved' : p?.startedAt ? 'open' : 'new';

export function backup() {
  return { app: 'murdle-dava-dosyalari', version: 1, exportedAt: new Date().toISOString(), prefs: state.prefs, progress: [...state.progress.values()] };
}
export function validateBackup(o) {
  if (o?.app !== 'murdle-dava-dosyalari' || !Array.isArray(o.progress)) throw new Error('Bu dosya bu uygulamanın yedeği değil.');
  if (o.version > 1) throw new Error('Yedek daha yeni bir sürümden. Önce uygulamayı güncelle.');
  const num = (v) => (Number.isFinite(v) && v >= 0 ? v : 0), arr = (v) => (Array.isArray(v) ? v : []);
  const date = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);
  const op = (u) => u && Array.isArray(u) && u.every((x) => x && /^\d+\.\d+\|\d+\.\d+$/.test(x.k) && [0, 1, 2].includes(x.f) && [0, 1, 2].includes(x.t));
  return o.progress.filter((p) => p && typeof p.id === 'string').map((p) => ({ ...blank(p.id),
    marks: Object.fromEntries(Object.entries(p.marks || {}).filter(([k, v]) => /^\d+\.\d+\|\d+\.\d+$/.test(k) && (v === 1 || v === 2))),
    undo: arr(p.undo).filter(op), redo: arr(p.redo).filter(op), ticks: arr(p.ticks).filter(Number.isInteger),
    st: Object.fromEntries(Object.entries(p.st || {}).filter(([, v]) => v === 't' || v === 'f')), notes: typeof p.notes === 'string' ? p.notes : '',
    elapsed: num(p.elapsed), verdict: arr(p.verdict).map((x) => (Number.isInteger(x) ? x : null)), attempts: num(p.attempts), ...(Array.isArray(p.jokers) ? { jokers: p.jokers.filter((x) => x && ['pair', 'wrong', 'clear', 'step'].includes(x.t) && typeof x.text === 'string').slice(0, 3).map(({ t, text }) => ({ t, text })) } : { jokers: undefined, hints: num(p.hints) }),
    loreOn: !!p.loreOn, given: arr(p.given).filter((k) => /^\d+\.\d+\|\d+\.\d+$/.test(k)), names: Array.isArray(p.names) ? p.names.map((x) => (Number.isInteger(x) ? x : null)) : undefined, tab: ['ipucu', 'tablo', 'dosya', 'not', 'cozum'].includes(p.tab) ? p.tab : undefined, peek: num(p.peek),
    revealedAt: date(p.revealedAt), startedAt: date(p.startedAt), updatedAt: date(p.updatedAt),
    solvedAt: date(p.solvedAt), solvedElapsed: p.solvedElapsed == null ? null : num(p.solvedElapsed) }));
}
export async function restore(o) {
  const list = validateBackup(o); const d = await db();
  await new Promise((ok, no) => { // tek işlem: yarıda kalırsa eski veri durur
    const t = d.transaction('progress', 'readwrite'), s = t.objectStore('progress'); s.clear(); list.forEach((p) => s.put(p));
    t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error);
  });
  state.progress = new Map(list.map((p) => [p.id, p]));
  const pr = o.prefs || {};
  if ([0, 1, 2].includes(pr.auto)) state.prefs.auto = pr.auto;
  if (['block', 'full'].includes(pr.phoneGrid)) state.prefs.phoneGrid = pr.phoneGrid;
  if (typeof pr.showTimer === 'boolean') state.prefs.showTimer = pr.showTimer;
  await savePrefs(); return list.length;
}
