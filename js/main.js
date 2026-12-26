import { h, clear, toast } from './ui.js';
import { load, state } from './store.js';
import { loadLibrary, library } from './data.js';
import { libraryView } from './library.js';
import { statsView } from './stats.js';
import { settingsView } from './settings.js';
import { workspace } from './workspace.js';

const main = document.getElementById('app'), shell = document.getElementById('shell');
let view, scrolls = {}, cur;
const NAV = [['#/', 'Dosyalar'], ['#/istatistik', 'İstatistik'], ['#/ayarlar', 'Ayarlar']];
const nav = h('nav.nav', { 'aria-label': 'Ana menü' }, h('a.brand', { href: '#/' }, 'Murdle'), NAV.map(([u, t]) => h('a', { href: u }, t))); shell.append(nav);
const app = { rerender: () => render(true) };
function render(keep) {
  const hash = location.hash || '#/', y = scrollY; if (cur && !keep) scrolls[cur] = y;
  view?.destroy?.(); const id = /^#\/vaka\/([\w-]+)$/.exec(hash)?.[1], c = id && library.byId.get(id);
  if (id && !c) view = { title: 'Dosya bulunamadı', root: h('div.page', null, h('header.p-head', null, h('h1', null, library.locked ? 'Bu dosya kilitli' : 'Dosya bulunamadı'), h('p', null, library.locked ? 'Kitap vakaları için önce Dosyalar sayfasının altından kilidi aç.' : 'Bağlantı eski olabilir.')), h('a.btn', { href: '#/' }, 'Dosyalara dön')) };
  else view = c ? workspace(c, app) : hash === '#/istatistik' ? statsView() : hash === '#/ayarlar' ? settingsView(app) : libraryView(app);
  document.body.classList.toggle('in-case', !!c); clear(main, view.root); view.mounted?.(); document.title = c ? `${view.title}, Murdle` : `Murdle: ${view.title}`;
  for (const a of nav.querySelectorAll('a:not(.brand)')) a.getAttribute('href') === hash ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  scrollTo(0, keep ? y : c ? 0 : scrolls[hash] || 0); cur = hash;
}
addEventListener('hashchange', () => { render(); main.focus({ preventScroll: true }); });
addEventListener('store-error', () => toast('Kayıt yazılamadı. Cihazda yer kalmamış olabilir, Ayarlar’dan yedek al.'));

(async () => {
  try { await load(); await loadLibrary(); render(); if (state.error) toast('Bu pencerede kayıt tutulamıyor. Gizli sekmedeysen normal sekmede aç.'); }
  catch (e) { console.error(e); clear(main, h('div.page', null, h('h1', null, 'Dosyalar açılamadı'), h('p', null, 'İnternete bağlanıp yeniden dene.'), h('button.btn.main', { onclick: () => location.reload() }, 'Yeniden dene'))); return; }
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller; let asked = false;
    const offer = (w) => { if (!had || asked) return; asked = true; const b = h('div.update', { role: 'status' }, 'Yeni sürüm hazır.', h('button.btn.sm', { onclick: () => { view?.destroy?.(); w.postMessage('go'); } }, 'Yenile')); document.body.append(b); };
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); });
    const r = await navigator.serviceWorker.register('sw.js').catch(() => null); if (!r) return;
    if (r.waiting) offer(r.waiting); r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); }); });
  }
})();
