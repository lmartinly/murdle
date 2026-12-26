// Vaka masası: dosya, ipuçları, tablo, notlar, çözüm.
import { h, clear, clock, span, day, toast, ask, sheet, levelMark, pct } from './ui.js';
import { deduce, sizesOf, progress, compare, explain, explainConflict, parseKey, cellKey, YES, NO } from './engine.js';
import { createGrid, createMini } from './grid.js';
import { state, blank, getProgress, saveProgress, dropProgress, savePrefs, statusOf } from './store.js';
import { score, usedJokers, targetOf, JOKERS } from './score.js';
import { library, collectionOf, sectionOf, LEVELS } from './data.js';

const ASK = { suspect: 'Kim?', weapon: 'Neyle?', place: 'Nerede?', motive: 'Neden?' };
const mqTab = matchMedia('(min-width: 760px)'), mqDesk = matchMedia('(min-width: 1240px)');

export function workspace(src, app) {
  const p = structuredClone(getProgress(src.id) || blank(src.id));
  if (!p.jokers) p.jokers = []; p.jokers = p.jokers.filter((x) => x.t !== 'lore'); // evren bilgisi artık joker değil
  p.given ||= [];
  // Bazı vakalarda şüpheli kartları boş gelir. Kartları oyuncu doldurur, tablo o isimlerle çalışır.
  const ro = src.roster; if (ro) p.names ||= src.cats[0].items.map(() => null);
  const c = ro ? { ...src, cats: [{ ...src.cats[0], items: src.cats[0].items.map((x, i) => (p.names[i] == null ? x : ro[p.names[i]])) }, ...src.cats.slice(1)] } : src;
  const sizes = sizesOf(c), col = collectionOf(src);
  const named = !ro || src.solution.rows.every((row) => p.names.includes(row[0])); // beş isim de doğru mu
  const sol = !ro ? c.solution : named ? { ...c.solution, rows: c.solution.rows.map((row) => [p.names.indexOf(row[0]), ...row.slice(1)]) } : null;
  const killerRow = src.solution.rows[src.solution.killer], person = (v) => (ro || c.cats[0].items)[v];
  const all = [...c.clues.map((x) => ({ kind: 'clue', ...x })), ...(c.statements || []).map((s, i) => ({ kind: 'st', n: i, ...s }))];
  let solOpen = !!(p.solvedAt || p.revealedAt), ded, wrong = null, tab = p.tab || 'dosya', dirty = false, dead = false, peek = Math.min(p.peek || 0, all.length - 1), block = p.block || null;
  const ac = new AbortController(), sig = { signal: ac.signal };

  /* ---------- kayıt ve süre ---------- */
  let saveT; const flush = () => { clearTimeout(saveT); saveT = 0; if (!dirty || !p.startedAt) return; dirty = false; p.updatedAt = new Date().toISOString(); return saveProgress(p); };
  function touch(now) { dirty = true; p.startedAt ||= new Date().toISOString(); if (now) flush(); else saveT ||= setTimeout(flush, 250); }
  let paused = false, from = performance.now();
  const running = () => !paused && !p.solvedAt && !p.revealedAt && document.visibilityState === 'visible';
  function tick() { const now = performance.now(); if (running()) { p.elapsed += Math.min(5, (now - from) / 1000); if (p.startedAt) dirty = true; } from = now; timerEl.textContent = clock(p.solvedElapsed ?? p.elapsed); }
  const timerEl = h('span.t-num'), pauseB = h('button.btn.quiet.sm', { onclick: () => { tick(); paused = !paused; drawTimer(); } });
  function drawTimer() { const stop = p.solvedAt || p.revealedAt; pauseB.hidden = !!stop; pauseB.textContent = paused ? 'Sürdür' : 'Durdur'; timerBox.classList.toggle('off', paused); timerBox.hidden = !state.prefs.showTimer; }
  const timerBox = h('span.timer', { 'aria-label': 'Süre' }, timerEl, pauseB);
  const iv = setInterval(tick, 1000), iv2 = setInterval(flush, 5000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { flush(); } from = performance.now(); }, sig);
  addEventListener('pagehide', flush, sig);

  /* ---------- işaretler ---------- */
  const undoB = h('button.btn.quiet', { onclick: () => step(p.undo, p.redo, 'f') }, 'Geri al'), redoB = h('button.btn.quiet', { onclick: () => step(p.redo, p.undo, 't') }, 'Yinele');
  const put = (k, v) => { if (p.given.includes(k)) return; if (v) p.marks[k] = v; else delete p.marks[k]; };
  function set(k, want) {
    if (p.given.includes(k)) { info(k); return toast('Bu eşleşmeyi joker koydu, değiştirilemez.'); }
    const cur = p.marks[k] || 0, auto = !cur && ded.cells[k]?.v;
    let v = want; if (want === 'cycle') v = cur === 0 ? (auto ? auto : NO) : cur === NO ? YES : 0; else if (want === cur) v = 0;
    if (v === cur) return; apply([{ k, f: cur, t: v }]); info(k);
  }
  function apply(op) { op.forEach((x) => put(x.k, x.t)); p.undo.push(op); if (p.undo.length > 300) p.undo.shift(); p.redo = []; wrong = null; touch(); refresh(); }
  function step(a, b, side) { const op = a.pop(); if (!op) return; op.forEach((x) => put(x.k, x[side])); b.push(op); wrong = null; touch(); refresh(); }
  const infoEl = h('p.ginfo', { 'aria-live': 'polite' });
  function info(k) {
    if (ded.conflict) return; const [a, i, b, j] = parseKey(k), d = ded.cells[k], x = c.cats[a].items[i].name, y = c.cats[b].items[j].name;
    infoEl.className = 'ginfo'; clear(infoEl, h('b', null, `${x}, ${y}: `), !d ? 'henüz boş.' : p.given.includes(k) ? 'eşleşiyor, joker koydu.' : p.marks[k] ? (d.v === YES ? 'eşleşiyor, sen işaretledin.' : 'eşleşmiyor, sen işaretledin.') : explain(c, d.why));
  }
  const grid = createGrid(c, { onSet: set, onInfo: (k) => info(k) }), mini = createMini(c, (b) => { block = p.block = b; dirty = true; grid.build(b); refresh(); });
  const autoSel = h('select', { 'aria-label': 'Otomatik eleme', onchange: (e) => { state.prefs.auto = +e.target.value; savePrefs(); refresh(); } }, [[0, 'Otomatik eleme: kapalı'], [1, 'Otomatik eleme: satır ve sütun'], [2, 'Otomatik eleme: tam']].map(([v, t]) => h('option', { value: v }, t)));
  autoSel.value = state.prefs.auto;
  const viewB = h('button.btn.quiet', { onclick: () => { state.prefs.phoneGrid = state.prefs.phoneGrid === 'block' ? 'full' : 'block'; savePrefs(); setGrid(); refresh(); } });
  const miniName = h('b.mini-name'), miniBox = h('div.minibox', null, mini.root, h('div', null, miniName, h('p', null, 'Bölüm seçmek için küçük tabloya dokun.')));
  // Tüm tablo sığdığında hücre parmakla dokunulamayacak kadar küçülüyorsa bölüm bölüm görünüm önerilir.
  const small = () => { if (c.cats.length < 4) return false; const w = (panels.tablo.clientWidth || innerWidth) - 44, n = sizes.reduce((x, y) => x + y, 0) - sizes[1]; return (w - 92) / n < 27; };
  function setGrid() { const one = small() && state.prefs.phoneGrid === 'block'; block = one ? block || p.block || grid.blocks[0] : null; grid.build(block); miniBox.hidden = !one; viewB.hidden = !small(); viewB.textContent = one ? 'Tüm tablo' : 'Bölüm bölüm'; }

  /* ---------- jokerler ---------- */
  const done = () => !!(p.solvedAt || p.revealedAt), left = () => JOKERS - usedJokers(p), rnd = (l) => l[Math.floor(Math.random() * l.length)];
  function spend(t, text) { p.jokers.push({ t, text }); touch(true); drawJokers(); drawVerdict(); }
  const J = {
    pair: { name: 'Bir eşleşme aç', desc: 'Tabloya doğru bir eşleşme koyar. O hücre artık değişmez.', run() {
      const S = src.solution, opts = [];
      S.rows.forEach((row, ri) => { for (let a = named ? 0 : 1; a < row.length; a++) for (let b2 = a + 1; b2 < row.length; b2++) { const k = cellKey(a, sol && a === 0 ? sol.rows[ri][0] : row[a], b2, row[b2]); if (p.marks[k] !== YES) opts.push({ k, key: ri === S.killer, sus: a === 0 }); } });
      if (!opts.length) return 'Açılacak eşleşme kalmadı.';
      const pool = [opts.filter((o) => !o.key && o.sus), opts.filter((o) => !o.key), opts].find((l) => l.length), { k } = rnd(pool), [a, i, x, j] = parseKey(k); // katilin satırı en son
      p.marks[k] = YES; p.given.push(k); wrong = null; spend('pair', `${c.cats[a].items[i].name} ile ${c.cats[x].items[j].name} eşleşiyor.`); refresh();
    } },
    wrong: { name: 'Yanlışlarımı göster', desc: 'Tablodaki hatalı işaretleri kırmızı çerçeveyle gösterir.', run() {
      if (ro && p.names.includes(null)) return 'Önce Dosya bölümündeki beş kartı doldur.';
      if (!named) { const ok = src.solution.rows.map((x) => x[0]), n = p.names.filter((x) => !ok.includes(x)).length; return void spend('wrong', `Kartlardaki ${n} isim yanlış.`); }
      const n = Object.keys(p.marks).length; if (!n) return 'Tabloda henüz işaretin yok.';
      const w = compare(sol, sizes, p.marks, ded.cells).wrong; wrong = new Set(w); spend('wrong', w.length ? `${n} işaretten ${w.length} tanesi yanlıştı.` : `O anki ${n} işaretin hepsi doğruydu.`); refresh();
    } },
    clear: !ro && !c.verdict && { name: 'Bir şüpheliyi akla', desc: 'Katil olmayan bir şüphelinin adını verir.', run() {
      const told = p.jokers.filter((x) => x.t === 'clear').map((x) => x.text), l = c.cats[0].items.filter((_, i) => i !== killerRow[0]).map((x) => `${x.name} katil değil.`).filter((t) => !told.includes(t));
      if (l.length < 2) return 'Geriye tek şüpheli kalır, bu joker artık kullanılamaz.'; spend('clear', rnd(l));
    } },
    step: src.solution.steps && { get name() { return p.jokers.some((x) => x.t === 'step') ? 'Sıradaki adım' : 'Başlangıç noktası'; }, desc: 'Çözüme hangi ipucundan devam edeceğini söyler.', run() {
      const S = src.solution.steps, n = p.jokers.filter((x) => x.t === 'step').length; if (n >= S.length) return 'Bütün adımlar açıldı.'; spend('step', S[n].text);
    } },
  };
  const jokerEl = h('section.jokers');
  function drawJokers() {
    const n = left();
    clear(jokerEl, h('div.j-top', null, h('h2', null, 'Jokerler'), h('span.j-pips', { role: 'img', 'aria-label': `${n} joker hakkın var` }, [1, 2, 3].map((i) => h('i', { class: i <= n ? 'on' : '' }))), !done() && h('button.btn', { disabled: n < 1, onclick: openJokers }, n ? 'Joker kullan' : 'Hakkın bitti')),
      p.jokers.length > 0 && h('ul.j-used', null, p.jokers.map((x) => h('li', null, x.text))));
    jokerEl.hidden = done() && !p.jokers.length;
  }
  function openJokers() {
    const cost = Math.round(c.level * 100 * 0.15 / 5) * 5;
    const d = sheet('Joker seç', h('p.note', null, `${left()} hakkın var. Her joker bu vakanın puanını ${cost} düşürür.`), h('ul.j-list', null, Object.values(J).filter(Boolean).map((j) => h('li', null, h('button', { type: 'button', onclick: () => { d.close(); const e = j.run(); if (e) toast(e); else jokerEl.scrollIntoView({ block: 'nearest' }); } }, h('b', null, j.name), h('span', null, j.desc))))));
  }
  async function giveUp() {
    const n = left();
    if (n > 0) { const y = await ask('Önce jokerlerini kullan', `${n} joker hakkın duruyor. Çözüm, jokerler bitince açılabilir.`, [{ label: 'Devam et', value: '' }, { label: 'Vakayı resetle', value: 'reset', kind: 'danger' }]); if (y === 'reset') resetCase(true); return; }
    const x = await ask('Pes ediyor musun?', 'Resmî çözüm açılır. Bu vakadan puan alamazsın ve vaka çözülmüş sayılmaz. Geri dönüşü yok.', [{ label: 'Devam et', value: '' }, { label: 'Pes et, çözümü aç', value: 'ok', kind: 'danger' }]);
    if (x !== 'ok') return; tick(); p.revealedAt = new Date().toISOString(); touch(true); solOpen = true; drawVerdict(); drawJokers(); drawTimer(); drawHead(); drawSolution(); show('cozum');
  }
  function clearGrid() { const op = Object.entries(p.marks).filter(([k]) => !p.given.includes(k)).map(([k, v]) => ({ k, f: v, t: 0 })); if (!op.length) return toast('Tablo zaten boş.'); apply(op); toast('Tablo temizlendi. Geri al ile dönebilirsin.'); }
  async function resetCase(sure) { // her an, koşulsuz
    if (sure !== true && await ask('Vaka resetlensin mi?', `Tablo, notlar, süre, denemeler ve jokerler sıfırlanır.${p.solvedAt ? ' Bu vakadan kazandığın puan da silinir.' : ''}`, [{ label: 'Vazgeç', value: '' }, { label: 'Resetle', value: 'ok', kind: 'danger' }]) !== 'ok') return;
    dirty = false; destroy(); await dropProgress(src.id); app.rerender(); scrollTo(0, 0); toast('Vaka sıfırdan başladı.');
  }

  /* ---------- ipuçları ---------- */
  const appendix = col.appendix || {};
  function rich(t) { return t.split(/((?:Ek|Delil) [A-G]\b)/).map((s) => (appendix[s] ? h('button.link', { type: 'button', onclick: () => openEk(s) }, s) : s)); }
  function openEk(x) {
    const alt = col.id === 'cilt1' ? { 'Ek A': 'Dedektif çantası ve Dedektif Şifresi: A harfi Z, B harfi Y olur, alfabe tersine döner.', 'Ek B': 'Burçlar, elementler, tarihler ve simya sembolleri.', 'Ek C': 'Antik harabelere kazınmış harfli labirent.', 'Ek D': 'Midnight Film Stüdyoları haritası.' }[x] : null;
    sheet(x, h('div.ek-tabs', null, Object.keys(appendix).map((k) => h('button.btn.quiet.sm', { 'aria-pressed': k === x, onclick: (e) => { e.target.closest('dialog').close(); openEk(k); } }, k))),
      appendix[x].map((u, i, l) => h('img.ek', { src: u, alt: `${x}${l.length > 1 ? `, sayfa ${i + 1}` : ''}. ${alt || 'Kitaptan taranmış sayfa.'}` })));
  }
  function toggle(i) { p.ticks = p.ticks.includes(i) ? p.ticks.filter((x) => x !== i) : [...p.ticks, i].sort((a, b) => a - b); touch(); drawClues(); }
  function setSt(n, v) { if (p.st[n] === v) delete p.st[n]; else { if (v === 'f') for (const k in p.st) if (p.st[k] === 'f') delete p.st[k]; p.st[n] = v; } touch(); drawClues(); }
  const cluesEl = h('div'), peekEl = h('div.peek');
  const quote = (s) => (c.col === 'evren' ? `“${s}”` : s);
  function clueBody(x) { return [h('span.ct', null, x.kind === 'st' ? [h('b', null, `${c.cats[0].items[x.by].name}: `), rich(quote(x.text))] : rich(x.text)), x.image && h('img.glyph', { src: x.image, alt: 'Sembollerle yazılmış mesaj. Ek B ile çözülür.' })]; }
  function clueRow(x, i) {
    const done = p.ticks.includes(i), liar = Object.entries(p.st).find(([, v]) => v === 'f')?.[0];
    return h('li.clue', { class: `${done ? 'done' : ''} ${x.body ? 'body' : ''}` },
      h('button.tick', { type: 'button', 'aria-pressed': done, 'aria-label': done ? 'Kullanıldı işaretini kaldır' : 'Kullanıldı olarak işaretle', onclick: () => toggle(i) }), h('div', null, clueBody(x),
        x.kind === 'st' && h('div.tf', { role: 'group', 'aria-label': 'İfade değerlendirmesi' }, [['t', 'Doğru'], ['f', 'Yalan']].map(([v, l]) => h('button.btn.sm', { type: 'button', class: v, 'aria-pressed': p.st[x.n] === v || (v === 't' && liar != null && +liar !== x.n), onclick: () => setSt(x.n, v) }, l)))));
  }
  // Evren bilgisi: ücretsiz, istenince açılıp kapanır, varsayılan kapalı.
  const loreRows = (src.solution.lore || '').split(/;\s+|(?<!\d)(?<=\.)\s+(?=[“"A-ZÇĞİÖŞÜ])/).map((t) => t.trim().replace(/\.$/, '')).filter(Boolean);
  function loreBox() {
    if (!src.solution.lore) return null; const on = !!p.loreOn;
    return h('section.lore', null, h('div.lore-t', null, h('h2', null, 'Evren bilgisi'), h('button.btn', { type: 'button', 'aria-expanded': on, 'aria-controls': 'lore', onclick: () => { p.loreOn = !on; dirty = true; drawClues(); cluesEl.querySelector('.lore .btn').focus({ preventScroll: true }); } }, on ? 'Gizle' : 'Spoiler: göster')),
      h('div', { id: 'lore' }, on ? h('ul', null, loreRows.map((t) => { const k = t.indexOf(': '); return h('li', null, k < 0 ? t : [h('span', null, `${t.slice(0, k)}: `), h('b', null, t.slice(k + 2))]); })) : h('p.note', null, 'İpuçlarındaki lakapların kime ait olduğu burada yazar. Puanı etkilemez.')));
  }
  function drawClues() {
    const nC = c.clues.length;
    clear(cluesEl, h('h2', null, 'İpuçları'), h('ul.clues', null, all.slice(0, nC).map((x, i) => clueRow(x, i))),
      c.statements && [h('h2', null, 'İfadeler'), h('p.note', null, c.statementNote), h('ul.clues', null, all.slice(nC).map((x, i) => clueRow(x, i + nC)))],
      loreBox(),
      Object.keys(appendix).length > 0 && h('p.eks', null, h('button.btn.quiet.sm', { onclick: () => openEk(Object.keys(appendix)[0]) }, 'Kitabın ekleri')));
    drawPeek();
  }
  function drawPeek() {
    const x = all[peek], done = p.ticks.includes(peek), go = (d) => { peek = (peek + d + all.length) % all.length; p.peek = peek; dirty = true; drawPeek(); };
    clear(peekEl, h('button.pk', { 'aria-label': 'Önceki ipucu', onclick: () => go(-1) }, '‹'), h('div.pk-t', { class: done ? 'done' : '' }, h('small', null, `${x.kind === 'st' ? 'İfade' : 'İpucu'} ${x.kind === 'st' ? x.n + 1 : peek + 1}, toplam ${x.kind === 'st' ? c.statements.length : c.clues.length}`, h('button.link', { onclick: () => toggle(peek) }, done ? 'Kullanıldı' : 'Kullanıldı say')), clueBody(x)), h('button.pk', { 'aria-label': 'Sonraki ipucu', onclick: () => go(1) }, '›'));
  }

  /* ---------- dosya ---------- */
  function pickName(i, v) { p.names[i] = v; p.verdict[0] = null; for (const k of [...p.given]) if (k.startsWith('0.')) { p.given.splice(p.given.indexOf(k), 1); delete p.marks[k]; } touch(true); app.rerender(); }
  const nameCard = (i) => h('label.namepick', null, h('span', null, `${i + 1}. kart`), (() => { const sel = h('select', { onchange: (e) => pickName(i, e.target.value === '' ? null : +e.target.value) }, h('option', { value: '' }, 'Kim olduğunu seç'), ro.map((x, j) => h('option', { value: j, disabled: p.names.includes(j) && p.names[i] !== j }, x.name))); sel.value = p.names[i] ?? ''; return sel; })());
  const dossier = [h('h2', null, 'Olay'), [c.story].flat().map((x) => h('p.story', null, rich(x))),
    c.cats.map((k, a) => [h('h2', null, k.heading || k.label), h('ul.ents', null, k.items.map((i, j) => h('li', null, ro && a === 0 ? nameCard(j) : h('h3', null, i.name), i.attr && h('p.attr', null, rich(i.attr.join(', '))), i.desc && h('p', null, rich(i.desc)))))]),
    h('p.src', null, `Kaynak: ${col.name}, PDF sayfası ${c.page}`)];

  /* ---------- notlar ---------- */
  const notes = h('textarea', { id: 'notes', rows: 12, placeholder: 'Şüphelerin, eşleştirmelerin, çözdüğün şifreler…', oninput: (e) => { p.notes = e.target.value; touch(); } }); notes.value = p.notes;

  /* ---------- karar ---------- */
  const verdictEl = h('section.verdict');
  function drawVerdict() {
    const killer = killerRow, V = c.verdict || {};
    if (p.solvedAt) return clear(verdictEl, h('div.stamp', null, 'Çözüldü'), h('p.v-line', null, c.cats.map((k, a) => (a ? k.items[killer[a]] : person(killer[0])).name).join(', ')), h('p', null, `${day(p.solvedAt)}, süre ${clock(p.solvedElapsed)}${p.attempts > 1 ? `, ${p.attempts}. denemede` : ', ilk denemede'}.`), scoreList(), nextLink());
    const sels = c.cats.map((k, a) => { const s = h('select', { id: `v${a}`, onchange: (e) => { p.verdict[a] = e.target.value === '' ? null : +e.target.value; if (a === 0 && p.verdict[0] != null) for (let b = 1; b < c.cats.length; b++) { if (p.verdict[b] != null) continue; const j = k && c.cats[b].items.findIndex((_, q) => ded.cells[cellKey(0, p.verdict[0], b, q)]?.v === YES); if (j >= 0) p.verdict[b] = j; } touch(); drawVerdict(); document.getElementById(`v${a}`)?.focus(); } }, h('option', { value: '' }, 'Seç'), k.items.map((i, j) => h('option', { value: j }, i.name))); s.value = p.verdict[a] ?? ''; return h('label', { for: `v${a}` }, h('span', null, k.ask || ASK[k.key] || k.label), s); });
    const ready = c.cats.every((_, a) => p.verdict[a] != null);
    clear(verdictEl, h('h2', null, V.title || 'Kararın'), h('div.vsel', null, sels), h('button.btn.main', { disabled: !ready, onclick: accuse }, V.button || 'Suçla'), p.revealedAt ? h('p.note', null, 'Pes ettiğin için bu vaka puan kazandırmaz.') : [h('p.note', null, `Şu an ${score(src, p).total} puan değerinde.${p.attempts ? ` ${p.attempts} deneme tutmadı.` : ''}`), h('button.link.giveup', { onclick: giveUp }, 'Pes et')]);
  }
  function scoreList() { const x = score(src, p); return h('dl.score', null, x.lines.map(([l, v]) => [h('dt', null, l), h('dd', null, v > 0 && l !== x.lines[0][0] ? `+${v}` : String(v).replace('-', '−'))]), h('dt.sum', null, 'Puan'), h('dd.sum', null, String(x.total))); }
  const ordered = () => library.cases.filter((x) => x.col === c.col);
  function nextCase() { const l = ordered(), i = l.indexOf(src); return [...l.slice(i + 1), ...l.slice(0, i)].find((x) => statusOf(getProgress(x.id)) !== 'solved'); }
  function nextLink() { const n = nextCase(); return n && h('a.btn', { href: `#/vaka/${n.id}` }, `Sıradaki: ${n.title}`); }
  function accuse() {
    const ok = killerRow.every((v, a) => (a === 0 && ro ? p.names[p.verdict[0]] : p.verdict[a]) === v);
    if (p.revealedAt) return toast(ok ? 'Doğru. Çözümü açtığın için kayda geçmedi.' : 'Tutmadı.');
    p.attempts++; tick();
    if (!ok) { touch(true); drawVerdict(); return toast('Dosya kapanmadı. Kararın en az bir parçası tutmuyor.'); }
    p.solvedAt = new Date().toISOString(); p.solvedElapsed = Math.round(p.elapsed); solOpen = true; touch(true); drawVerdict(); drawJokers(); place(); drawTimer(); drawSolution(); drawHead();
    toast(`Dosya kapandı. ${score(src, p).total} puan kazandın.`); verdictEl.scrollIntoView({ block: 'nearest' });
  }

  /* ---------- çözüm ---------- */
  const solEl = h('div'); let compareOn = false;
  const pair = (f) => f.map(([x, y]) => `${c.cats[x[0]].items[x[1]].name} ile ${c.cats[y[0]].items[y[1]].name}`).join(', ');
  function stepLi(s) { return h('li', null, s.text, s.facts && h('p.fact', null, `Kesinleşen: ${pair(s.facts)}`)); }
  function drawSolution() { clear(solEl, done() && [h('h2', null, 'Resmî çözüm'), fullSolution()]); }

  function fullSolution() {
    const S = src.solution, r = sol && compare(sol, sizes, p.marks, ded.cells), nMarks = Object.keys(p.marks).length;
    const cell = (v, a) => (a ? c.cats[a].items[v] : person(v)).name;
    const tbl = h('div.tscroll', { tabindex: '0', role: 'region', 'aria-label': 'Bütün eşleşmeler' }, h('table.sol', null, h('thead', null, h('tr', null, c.cats.map((x) => h('th', { scope: 'col' }, x.label)))), h('tbody', null, [S.killer, ...S.rows.keys()].filter((x, i, a) => a.indexOf(x) === i).map((i) => h('tr', { class: i === S.killer ? 'killer' : '' }, S.rows[i].map((v, a) => h('td', null, cell(v, a))))))));
    return [h('div.final', null, h('small', null, c.verdict?.who || 'Katil'), h('p', null, cell(killerRow[0], 0)), h('p.f2', null, killerRow.slice(1).map((v, a) => cell(v, a + 1)).join(', '))), tbl, S.note && h('p.note', null, `Kaynak notu: ${S.note}${/[.!?]$/.test(S.note) ? '' : '.'}`),
      h('div.gate', null, h('h3', null, 'Tablonla karşılaştır'), h('p', null, !sol ? 'Şüpheli kartlarındaki beş isim çözümle aynı değil, o yüzden tablo karşılaştırılamıyor.' : !nMarks ? 'Tabloda elle konmuş işaretin yok.' : r.wrong.length ? `${nMarks} işaretinden ${r.wrong.length} tanesi çözümle uyuşmuyor.` : r.missing ? `İşaretlerinin hepsi doğru. ${r.missing} eşleşme eksik kalmış.` : 'Tablon resmî çözümle birebir aynı.'),
        r?.wrong.length > 0 && [h('ul.wrongs', null, r.wrong.map((w) => { const [a, i, b, j] = parseKey(w); return h('li', null, `${c.cats[a].items[i].name}, ${c.cats[b].items[j].name}: sen ${p.marks[w] === YES ? 'eşleşir' : 'eşleşmez'} demişsin, tersi doğru.`); })), h('button.btn', { 'aria-pressed': compareOn, onclick: () => { compareOn = !compareOn; wrong = compareOn ? new Set(r.wrong) : null; grid.paint(p.marks, ded, wrong); drawSolution(); if (compareOn && !mqTab.matches) show('tablo'); } }, compareOn ? 'Tablodaki vurguyu kaldır' : 'Yanlışları tabloda göster')]),
      S.steps && [h('h2', null, 'Çözüm yolu'), h('ol.steps', null, S.steps.map(stepLi)), h('h2', null, 'Evren bilgisi'), h('p', null, S.lore)], S.page && h('p.src', null, `Kaynak: cevap PDF'i, sayfa ${S.page}`)];
  }

  /* ---------- yerleşim ---------- */
  const headR = h('div.w-meta'), progEl = h('span.w-prog');
  function drawHead() { clear(headR, levelMark(c.level, h('span', null, LEVELS[c.level], h('span.lv-x', null, c.levelText.slice(LEVELS[c.level].length)))), progEl, timerBox, h('button.btn.sm.reset', { onclick: resetCase }, 'Reset'), p.revealedAt && !p.solvedAt && h('span.tag', null, 'Pes edildi')); }
  const panels = {
    dosya: h('section.panel', { 'aria-label': 'Dosya' }, dossier), ipucu: h('section.panel', { 'aria-label': 'İpuçları' }, cluesEl),
    tablo: h('section.panel.p-grid', { 'aria-label': 'Tablo' }, h('div.tools', null, undoB, redoB, h('button.btn.quiet', { onclick: clearGrid }, 'Temizle')), h('div.tools.t2', null, viewB, autoSel), miniBox, grid.root, infoEl, h('p.legend', null, h('span', null, h('i.cell', { 'data-s': 'mn' }), 'senin'), h('span.lg-a', null, h('i.cell', { 'data-s': 'an' }), 'otomatik'), h('span', null, h('i.cell', { 'data-s': 'my' }), 'eşleşti'), h('span.lg-a', null, h('i.cell', { 'data-s': 'ay' }), 'otomatik eşleşti')), peekEl, jokerEl, verdictEl),
    not: h('section.panel', { 'aria-label': 'Notlar' }, h('h2', null, h('label', { for: 'notes' }, 'Notlar')), notes), cozum: h('section.panel', { 'aria-label': 'Çözüm' }, solEl) };
  const NAMES = { ipucu: 'İpuçları', tablo: 'Tablo', dosya: 'Dosya', not: 'Notlar', cozum: 'Çözüm' };
  const tabsEl = h('div.tabs', { role: 'tablist', 'aria-label': 'Vaka bölümleri' });
  const root = h('div.work', { style: `--acc:${c.color}` }, h('header.w-head', null, h('a.back', { href: '#/', 'aria-label': 'Kütüphaneye dön' }, '‹ Dosyalar'), h('div.w-title', null, h('small', null, [col.name, c.tag || sectionOf(src)].join(', ')), h('h1', null, c.title), c.subtitle && h('p', null, c.subtitle)), headR), h('div.desk', null, tabsEl, Object.values(panels)));
  function show(t) { tab = p.tab = t; dirty = true; place(); if (!mqTab.matches) scrollTo(0, 0); }
  function place() {
    const desk = mqDesk.matches, tabl = mqTab.matches; const list = desk ? ['dosya', 'not'] : tabl ? ['dosya', 'ipucu', 'not'] : ['dosya', 'ipucu', 'tablo', 'not'];
    if (done()) list.push('cozum'); // çözüm sekmesi dosya kapanınca gelir
    if (!list.includes(tab)) tab = list[0];
    clear(tabsEl, list.map((t) => h('button', { role: 'tab', type: 'button', 'aria-selected': t === tab, onclick: () => show(t) }, NAMES[t])));
    for (const t in panels) { panels[t].hidden = !(t === tab || (tabl && t === 'tablo') || (desk && t === 'ipucu')); panels[t].dataset.p = t === tab && t !== 'tablo' ? 'side' : t; }
    peekEl.hidden = tabl;
  }
  function refresh() {
    ded = deduce(sizes, p.marks, state.prefs.auto); grid.paint(p.marks, ded, wrong); mini.paint(p.marks, ded, block); if (block) miniName.textContent = mini.name(block);
    root.classList.toggle('no-auto', !state.prefs.auto); undoB.disabled = !p.undo.length; redoB.disabled = !p.redo.length; progEl.textContent = `Tablo ${pct(progress(sizes, ded.cells))}`;
    if (ded.conflict) { infoEl.className = 'ginfo conflict'; clear(infoEl, h('b', null, 'Çelişki: '), explainConflict(c, ded.conflict)); }
    else if (infoEl.classList.contains('conflict') || !infoEl.textContent) { infoEl.className = 'ginfo'; infoEl.textContent = 'Bir dokunuş ✕, ikinci dokunuş ● koyar, üçüncüsü siler. Basılı tutmak doğrudan ● koyar.'; }
    if (solOpen) drawSolution();
  }
  const relayout = () => { place(); setGrid(); refresh(); };
  let lastW = innerWidth; addEventListener('resize', () => { if (innerWidth !== lastW) { lastW = innerWidth; relayout(); } }, sig);
  mqTab.addEventListener('change', relayout, sig); mqDesk.addEventListener('change', relayout, sig);
  addEventListener('keydown', (e) => { if (!(e.ctrlKey || e.metaKey) || e.target.closest('textarea,input')) return; const z = e.key.toLowerCase(); if (z === 'z' && !e.shiftKey) { e.preventDefault(); undoB.click(); } else if (z === 'y' || (z === 'z' && e.shiftKey)) { e.preventDefault(); redoB.click(); } }, sig);
  function destroy() { if (dead) return; dead = true; tick(); clearInterval(iv); clearInterval(iv2); flush(); ac.abort(); }

  ded = deduce(sizes, p.marks, state.prefs.auto); drawHead(); drawClues(); drawJokers(); drawVerdict(); drawSolution(); place(); setGrid(); refresh(); tick(); drawTimer();
  return { root, destroy, title: c.title, mounted: relayout };
}
