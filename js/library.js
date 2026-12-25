// Dosya defteri: arama, süzme, sıralama.
import { h, clear, span, num, fold, toast, levelMark, bar } from './ui.js';
import { getProgress, statusOf } from './store.js';
import { score, rankOf, totalScore } from './score.js';
import { library, LOCKED, LEVELS, sectionOf, collectionOf, unlock } from './data.js';

const f = { q: '', col: '', status: '', level: '', sort: 'file' }; // oturum boyunca durur
const ST = { new: 'Başlanmadı', open: 'Yarım kaldı', solved: 'Çözüldü' };
const hay = new Map();
const text = (c) => { if (!hay.has(c.id)) hay.set(c.id, fold([c.title, c.subtitle, c.tag, sectionOf(c), collectionOf(c).name, ...(c.roster ? [] : c.cats.flatMap((k) => k.items.map((i) => i.name)))].filter(Boolean).join(' '))); return hay.get(c.id); };

export function row(c, showCol) {
  const p = getProgress(c.id), s = statusOf(p);
  return h('li', null, h('a.row', { href: `#/vaka/${c.id}`, style: `--acc:${c.color}`, 'data-s': s },
    h('span.r-t', null, h('b', null, c.title), h('small', null, [showCol && sectionOf(c), c.tag !== sectionOf(c) && c.tag, c.subtitle].filter(Boolean).join(', '))),
    levelMark(c.level, LEVELS[c.level]),
    h('span.r-s', null, s === 'solved' ? [h('span.stamp', null, 'Çözüldü'), h('small', null, `${num(score(c, p).total)} puan`)] : s === 'open' ? [ST.open, h('small', null, p.revealedAt ? 'pes edildi' : span(p.elapsed))] : h('i', null, ST.new))));
}
export function lockCard(done) {
  const err = h('p.err', { id: 'lk-e', 'aria-live': 'polite' }), inp = h('input', { id: 'lk', type: 'password', autocomplete: 'current-password', autocapitalize: 'off', spellcheck: 'false', 'aria-describedby': 'lk-e', oninput: () => { err.textContent = ''; } });
  const btn = h('button.btn.main', { type: 'submit' }, 'Kilidi aç');
  return h('form.lock', { onsubmit: async (e) => { e.preventDefault(); if (!inp.value.trim()) { err.textContent = 'Önce parolayı yaz.'; return inp.focus(); } btn.disabled = true; btn.textContent = 'Açılıyor…';
    try { await unlock(inp.value); toast('Kitaplar açıldı.'); done(); } catch (x) { err.textContent = x.message; btn.disabled = false; btn.textContent = 'Kilidi aç'; inp.select(); } } },
    h('h2', null, 'Kilitli kitaplar'), h('p', null, LOCKED.map((l) => `${l.name} (${l.count} vaka)`).join(' ve ') + '. Parolayı bu cihazda bir kez girmen yeterli.'), h('div.lk-r', null, h('label', { for: 'lk' }, 'Parola'), inp, btn), err);
}

export function libraryView(app) {
  const list = h('div.ledger'), count = h('p.count', { 'aria-live': 'polite' });
  const match = (c) => (!f.col || c.col === f.col) && (!f.status || statusOf(getProgress(c.id)) === f.status) && (!f.level || c.level === +f.level) && fold(f.q).split(/\s+/).every((w) => text(c).includes(w));
  function draw() {
    const r = library.cases.filter(match), P = (c) => getProgress(c.id) || {}, any = f.q || f.status || f.level || f.col;
    const sorts = { name: (a, b) => a.title.localeCompare(b.title, 'tr'), easy: (a, b) => a.level - b.level, hard: (a, b) => b.level - a.level, recent: (a, b) => (P(b).updatedAt || '').localeCompare(P(a).updatedAt || ''), points: (a, b) => (P(b).solvedAt ? score(b, P(b)).total : -1) - (P(a).solvedAt ? score(a, P(a)).total : -1), fast: (a, b) => (P(a).solvedElapsed ?? 1e9) - (P(b).solvedElapsed ?? 1e9) };
    if (sorts[f.sort]) r.sort(sorts[f.sort]);
    count.textContent = any ? `${r.length} vaka` : '';
    if (!r.length) return clear(list, h('div.empty', null, h('p', null, 'Bu aramaya uyan dosya yok.'), h('button.btn', { onclick: () => { Object.assign(f, { q: '', col: '', status: '', level: '' }); app.rerender(); } }, 'Süzgeçleri temizle')));
    if (sorts[f.sort]) return clear(list, h('ul.rows', null, r.map((c) => row(c, true))));
    clear(list, library.collections.filter((k) => r.some((c) => c.col === k.id)).map((k) => {
      const mine = r.filter((c) => c.col === k.id), secs = [...new Set(mine.map(sectionOf))], done = k.cases.filter((c) => statusOf(getProgress(c.id)) === 'solved').length;
      return h('section', null, h('header.col-h', null, h('h2', null, k.name), h('span', null, `${done} / ${k.cases.length}`), bar(done / k.cases.length, `${k.cases.length} vakadan ${done} tanesi çözüldü`)),
        secs.map((s) => [h('h3', null, s), h('ul.rows', null, mine.filter((c) => sectionOf(c) === s).map((c) => row(c)))]));
    }));
  }
  const sel = (key, label, opts) => { const s = h('select', { 'aria-label': label, onchange: (e) => { f[key] = e.target.value; draw(); } }, opts.map(([v, t]) => h('option', { value: v }, t))); s.value = f[key]; return s; };
  const q = h('input', { type: 'search', placeholder: 'Vaka, evren veya şüpheli ara', 'aria-label': 'Vaka ara', value: f.q, oninput: (e) => { f.q = e.target.value; draw(); } });
  const open = library.cases.filter((c) => statusOf(getProgress(c.id)) === 'open' && !getProgress(c.id).revealedAt).sort((a, b) => getProgress(b.id).updatedAt.localeCompare(getProgress(a.id).updatedAt));
  const solved = library.cases.filter((c) => statusOf(getProgress(c.id)) === 'solved').length;
  const pts = totalScore(library.cases, getProgress), rk = rankOf(pts);
  draw();
  return { title: 'Dava Dosyaları', root: h('div.page.lib', null,
    h('header.p-head', null, h('h1', null, 'Dava Dosyaları'), h('p', null, solved ? `${library.cases.length} dosyadan ${solved} tanesi kapandı.` : `${library.cases.length} açık dosya seni bekliyor.`)),
    h('p.rank', null, h('b', null, rk.name), h('span', null, `${num(pts)} puan`), h('small', null, rk.next ? `${rk.next} için ${num(rk.need)} puan daha` : 'En üst rütbe'), bar(rk.part, 'Sonraki rütbeye ilerleme')),
    library.locked && lockCard(() => app.rerender()),
    open.length > 0 && h('section.resume', null, h('h2', null, 'Yarım kalanlar'), h('ul.rows', null, open.slice(0, 3).map((c) => row(c, true))), open.length > 3 && h('button.btn.quiet', { onclick: () => { f.status = 'open'; f.sort = 'recent'; app.rerender(); } }, `Hepsini göster (${open.length})`)),
    h('div.filters', null, q, sel('col', 'Koleksiyon', [['', 'Bütün koleksiyonlar'], ...library.collections.map((k) => [k.id, k.name])]), sel('status', 'Durum', [['', 'Bütün durumlar'], ...Object.entries(ST)]), sel('level', 'Zorluk', [['', 'Bütün zorluklar'], ...LEVELS.slice(1).map((l, i) => [i + 1, l])]), sel('sort', 'Sıralama', [['file', 'Dosya sırası'], ['name', 'Ada göre'], ['easy', 'Kolaydan zora'], ['hard', 'Zordan kolaya'], ['recent', 'Son açılan'], ['fast', 'En hızlı çözülen'], ['points', 'En çok puan']])),
    count, list) };
}
