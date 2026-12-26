import { h, toast, ask } from './ui.js';
import { state, savePrefs, backup, restore, resetAll, validateBackup } from './store.js';
import { library, lockAgain } from './data.js';
import { lockCard } from './library.js';
import { RULES } from './score.js';

async function exportFile() {
  const name = `dava-dosyalari-yedek-${new Date().toLocaleDateString('sv')}.json`, file = new File([JSON.stringify(backup(), null, 1)], name, { type: 'application/json' });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const u = URL.createObjectURL(file); const a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); toast('Yedek indirildi.');
}
async function importFile(f, app) {
  let o, list; try { o = JSON.parse(await f.text()); list = validateBackup(o); } catch (e) { return toast(e instanceof SyntaxError ? 'Dosya okunamadı. Bir JSON yedeği seç.' : e.message); }
  const r = await ask('Yedek geri yüklensin mi?', `Yedekte ${list.length} vakanın kaydı var. Bu cihazdaki ${state.progress.size} kaydın yerine geçer.`, [{ label: 'Vazgeç', value: '' }, { label: 'Geri yükle', value: 'ok', kind: 'danger' }]);
  if (r !== 'ok') return; try { const n = await restore(o); toast(`${n} vakanın kaydı geri yüklendi.`); app.rerender(); } catch { toast('Geri yükleme tamamlanamadı, eski kayıtların duruyor.'); }
}
export function settingsView(app) {
  const pick = (k, name, opts) => h('fieldset', null, h('legend', null, name), opts.map(([v, t, d]) => h('label.opt', null, h('input', { type: 'radio', name: k, checked: state.prefs[k] === v, onchange: () => { state.prefs[k] = v; savePrefs(); } }), h('span', null, h('b', null, t), d && h('small', null, d)))));
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: (e) => { const x = e.target.files[0]; e.target.value = ''; if (x) importFile(x, app); } });
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  return { title: 'Ayarlar', root: h('div.page.sets', null, h('header.p-head', null, h('h1', null, 'Ayarlar')),
    h('h2', null, 'Tablo'), pick('auto', 'Otomatik eleme', [[0, 'Kapalı', 'Her işareti sen koyarsın. Çelişkiler yine gösterilir.'], [2, 'Tam', 'Satır ve sütunu eler, kategoriler arası zincirleri de kurar.'], [1, 'Satır ve sütun', 'Bir eşleşme koyduğunda yalnız aynı satır ve sütunu eler.']]),
    pick('phoneGrid', 'Dar ekranda dört kategorili tablo', [['block', 'Bölüm bölüm', 'Büyük hücreler, her seferinde bir bölüm.'], ['full', 'Tüm tablo', 'Hepsi bir arada, hücreler küçük.']]), pick('showTimer', 'Süre', [[true, 'Vaka ekranında göster'], [false, 'Gizle, arka planda say']]),
    h('h2', null, 'Reset'), h('p', null, 'Bütün vakaları sıfırdan başlatır: ilerleme, puan, notlar ve istatistikler silinir. Kitaplar açık, ayarların aynı kalır. Tek bir vaka için vakanın üstündeki Reset düğmesini kullan.'), h('button.btn.danger', { onclick: async () => { const r = await ask('Her şey resetlensin mi?', `${state.progress.size} vakanın kaydı silinecek. Geri alınamaz.`, [{ label: 'Vazgeç', value: '' }, { label: 'Resetle', value: 'ok', kind: 'danger' }]); if (r === 'ok') { await resetAll(); toast('Her şey resetlendi.'); app.rerender(); } } }, 'Her şeyi resetle'),
    h('h2', null, 'Puanlama'), h('ul.plist', null, ['Başlangıç 100, Orta 200, Zor 300, En zor 400 puan.', `Her joker %${RULES.joker}, her yanlış suçlama %${RULES.wrong} düşürür. Çözülen vaka en az %${RULES.floor} kazandırır.`, `Süre hedefinin altında bitirmek %${RULES.fast} bonus. Hedefler seviyeye göre 6, 12, 20 ve 30 dakika.`, 'Pes edilen vaka puan kazandırmaz. Pes etmek için önce üç jokerin bitmesi gerekir.'].map((t) => h('li', null, t))),
    h('h2', null, 'Yedek'), h('p', null, 'Kayıtların yalnız bu cihazda duruyor. Başka cihaza geçerken veya tarayıcı verisini silmeden önce yedek al.'), h('div.btns', null, h('button.btn.main', { onclick: exportFile }, 'Yedek al'), h('button.btn', { onclick: () => file.click() }, 'Yedekten geri yükle'), file),
    !standalone && [h('h2', null, 'Ana ekrana ekle'), h('p', null, 'iPhone ve iPad: sayfayı Safari’de aç, Paylaş menüsünden "Ana Ekrana Ekle"yi seç. Bilgisayar: Chrome veya Edge’de adres çubuğundaki yükle düğmesine bas. İlk açılıştan sonra internetsiz de çalışır.')],
    h('h2', null, 'Kitaplar'), library.locked ? lockCard(() => app.rerender()) : [h('p', null, 'Kitap vakaları bu cihazda açık.'), h('button.btn', { onclick: async () => { if (await ask('Kitaplar kilitlensin mi?', 'İlerlemen silinmez. Yeniden açmak için parola gerekir.', [{ label: 'Vazgeç', value: '' }, { label: 'Kilitle', value: 'ok', kind: 'main' }]) === 'ok') lockAgain(); } }, 'Yeniden kilitle')],
    h('h2', null, 'Kaynak notları'), library.collections.map((k) => h('details', null, h('summary', null, `${k.name}, ${k.cases.length} vaka`), h('ul', null, k.notes.map((n) => h('li', null, n)))))) };
}
