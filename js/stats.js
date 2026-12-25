// İstatistikler her açılışta kayıtlı ilerlemeden hesaplanır.
import { h, num, pct, clock, span, day, bar } from './ui.js';
import { state, statusOf, getProgress } from './store.js';
import { library, LEVELS, sectionOf } from './data.js';
import { row } from './library.js';
import { score, rankOf, totalScore, usedJokers } from './score.js';

export function compute() {
  const all = library.cases.map((c) => ({ c, p: getProgress(c.id) })), solved = all.filter((x) => statusOf(x.p) === 'solved').sort((a, b) => b.p.solvedAt.localeCompare(a.p.solvedAt));
  const open = all.filter((x) => statusOf(x.p) === 'open'), time = all.reduce((s, x) => s + (x.p ? x.p.solvedElapsed ?? x.p.elapsed : 0), 0), st = solved.reduce((s, x) => s + x.p.solvedElapsed, 0);
  return { all, solved, open, time, avg: solved.length ? st / solved.length : null, fast: solved.reduce((m, x) => (!m || x.p.solvedElapsed < m.p.solvedElapsed ? x : m), null) };
}
function milestones(s) {
  const asc = [...s.solved].reverse(), nth = (n, t) => ({ t, at: asc[n - 1]?.p.solvedAt, have: Math.min(n, asc.length), need: n }), first = (t, fn) => ({ t, at: asc.find(fn)?.p.solvedAt });
  const secs = new Map(); for (const x of s.all) { const k = `${x.c.col}/${sectionOf(x.c)}`; (secs.get(k) || secs.set(k, []).get(k)).push(x); }
  const full = [...secs.values()].filter((l) => l.length > 1 && l.every((x) => statusOf(x.p) === 'solved')).map((l) => l.map((x) => x.p.solvedAt).sort().at(-1)).sort()[0];
  return [nth(1, 'İlk dosya kapandı'), first('İlk denemede doğru cevap', (x) => x.p.attempts === 1), first('Joker kullanmadan çözüm', (x) => !usedJokers(x.p)), first('Bir "En zor" vaka', (x) => x.c.level === 4), first('On dakikanın altında bir "Zor" vaka', (x) => x.c.level >= 3 && x.p.solvedElapsed < 600), { t: 'Bir seriyi baştan sona bitirmek', at: full }, nth(10, '10 dosya'), nth(25, '25 dosya'), nth(50, '50 dosya'), nth(100, '100 dosya')];
}
export function statsView() {
  const s = compute(), T = s.all.length, S = s.solved.length, fig = (v, l) => h('div', null, h('dt', null, l), h('dd', null, v));
  const prog = (l, a) => { const d = a.filter((x) => statusOf(x.p) === 'solved').length; return h('li', null, h('span', null, l), h('span', null, `${d} / ${a.length}`), bar(d / a.length, `${l}: ${a.length} vakadan ${d}`)); };
  const M = milestones(s), pts = totalScore(library.cases, getProgress), rk = rankOf(pts), best = s.solved.reduce((m, x) => { const v = score(x.c, x.p).total; return !m || v > m.v ? { v, c: x.c } : m; }, null);
  return { title: 'İstatistik', root: h('div.page.stats', null, h('header.p-head', null, h('h1', null, 'İstatistik'), h('p', null, S ? `Son çözdüğün: ${s.solved[0].c.title}, ${day(s.solved[0].p.solvedAt)}.` : 'İlk vakanı çözdüğünde burası dolmaya başlar.')),
    h('dl.figs', null, fig(rk.name, 'Rütbe'), fig(num(pts), 'Toplam puan'), fig(best ? num(best.v) : '–', 'En yüksek puan'), fig(num(T), 'Toplam vaka'), fig(num(S), 'Çözülen'), fig(num(s.open.length), 'Yarım kalan'), fig(pct(S / T), 'Tamamlanan'), fig(s.time ? span(s.time) : '–', 'Toplam süre'), fig(s.avg != null ? clock(s.avg) : '–', 'Ortalama çözüm'), fig(s.fast ? clock(s.fast.p.solvedElapsed) : '–', 'En hızlı çözüm')),
    s.fast && h('p.note', null, 'En hızlı çözülen: ', h('a', { href: `#/vaka/${s.fast.c.id}` }, s.fast.c.title)),
    h('div.two', null, h('section', null, h('h2', null, 'Zorluğa göre'), h('ul.progs', null, [1, 2, 3, 4].map((l) => [l, s.all.filter((x) => x.c.level === l)]).filter(([, a]) => a.length).map(([l, a]) => prog(LEVELS[l], a)))),
      h('section', null, h('h2', null, 'Koleksiyona göre'), h('ul.progs', null, library.collections.map((k) => prog(k.name, s.all.filter((x) => x.c.col === k.id)))), library.locked && h('p.note', null, 'Kilitli kitaplar sayılmıyor.'))),
    h('h2', null, 'Dönüm noktaları'), h('ul.miles', null, M.map((m) => h('li', { class: m.at ? 'got' : '' }, h('span', null, m.t), h('small', null, m.at ? day(m.at) : m.need ? `${m.have} / ${m.need}` : 'henüz değil')))),
    h('h2', null, 'Çözüm geçmişi'), S ? h('ul.rows', null, s.solved.map((x) => row(x.c, true))) : h('p.note', null, 'Henüz kapanan dosya yok.')) };
}
