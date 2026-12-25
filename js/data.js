// Gömülü vaka kütüphanesi. Yalnız okunur.
import { openVault, deriveKey, saltOf } from './vault.js';
import { kvGet, kvSet, kvDel } from './store.js';
export const LEVELS = [null, 'Başlangıç', 'Orta', 'Zor', 'En zor'];
export const LOCKED = [{ id: 'cilt1', name: 'Murdle Cilt 1', count: 99 }, { id: 'noel', name: 'Murdle: Kayıp Noel Baba', count: 27 }];
const ORDER = ['cilt1', 'noel', 'evren']; // kitaplar üstte
export const library = { collections: [], cases: [], byId: new Map(), locked: true };

function add(col) {
  if (library.collections.some((c) => c.id === col.id)) return;
  library.collections.push(col); library.collections.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  for (const c of col.cases) { c.col = col.id; library.byId.set(c.id, c); }
  library.cases = library.collections.flatMap((k) => k.cases);
}
async function vaultFile() { const r = await fetch('data/kitaplar.enc'); if (!r.ok) throw new Error('Kitap paketi okunamadı.'); return r.arrayBuffer(); }

export async function loadLibrary() {
  const r = await fetch('data/evren.json'); if (!r.ok) throw new Error('Vaka verisi okunamadı.');
  add(await r.json());
  try { const key = await kvGet('vault-key'); if (key) { (await openVault(await vaultFile(), key)).collections.forEach(add); library.locked = false; } }
  catch { /* paket yeni parolayla kilitlenmiş olabilir: kilitli kalır */ }
}
export async function unlock(pass) {
  const buf = await vaultFile(), key = await deriveKey(pass, saltOf(buf));
  let o; try { o = await openVault(buf, key); } catch { throw new Error('Parola tutmadı.'); }
  o.collections.forEach(add); library.locked = false; await kvSet('vault-key', key).catch(() => {});
}
export async function lockAgain() { await kvDel('vault-key'); location.hash = '#/'; location.reload(); }
export const collectionOf = (c) => library.collections.find((x) => x.id === c.col);
export const sectionOf = (c) => c.series || (c.col === 'cilt1' ? LEVELS[c.level] : c.group);
