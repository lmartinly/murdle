// Vaka masası: dosya, ipuçları, tablo, notlar, çözüm.
import { h, clear, clock, span, day, toast, ask, sheet, levelMark, pct } from './ui.js';
import { deduce, sizesOf, progress, compare, explain, explainConflict, parseKey, cellKey, YES, NO } from './engine.js';
import { createGrid, createMini } from './grid.js';
import { state, blank, getProgress, saveProgress, dropProgress, savePrefs, statusOf } from './store.js';
import { library, collectionOf, sectionOf, LEVELS } from './data.js';

const ASK = { suspect: 'Kim?', weapon: 'Neyle?', place: 'Nerede?', motive: 'Neden?' };
const mqTab = matchMedia('(min-width: 760px)'), mqDesk = matchMedia('(min-width: 1240px)');

export function workspace(src, app) {
  const p = structuredClone(getProgress(src.id) || blank(src.id));
  // Bazı vakalarda şüpheli kartları boş gelir. Kartları oyuncu doldurur, tablo o isimlerle çalışır.
  const ro = src.roster; if (ro) p.names ||= src.cats[0].items.map(() => null);
  const c = ro ? { ...src, cats: [{ ...src.cats[0], items: src.cats[0].items.map((x, i) => (p.names[i] == null ? x : ro[p.names[i]])) }, ...src.cats.slice(1)] } : src;
  const sizes = sizesOf(c), col = collectionOf(src);
  const named = !ro || src.solution.rows.every((row) => p.names.includes(row[0])); // beş isim de doğru mu
  const sol = !ro ? c.solution : named ? { ...c.solution, rows: c.solution.rows.map((row) => [p.names.indexOf(row[0]), ...row.slice(1)]) } : null;
  const killerRow = src.solution.rows[src.solution.killer], person = (v) => (ro || c.cats[0].items)[v];
  const all = [...c.clues.map((x) => ({ kind: 'clue', ...x })), ...(c.statements || []).map((s, i) => ({ kind: 'st', n: i, ...s }))];
  let ded, wrong = null, tab = p.tab || 'ipucu', dirty = false, dead = false, peek = Math.min(p.peek || 0, all.length - 1), block = p.block || null;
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
  const put = (k, v) => { if (v) p.marks[k] = v; else delete p.marks[k]; };
  function set(k, want) {
    const cur = p.marks[k] || 0, auto = !cur && ded.cells[k]?.v;
    let v = want; if (want === 'cycle') v = cur === 0 ? (auto ? auto : NO) : cur === NO ? YES : 0; else if (want === cur) v = 0;
    if (v === cur) return; apply([{ k, f: cur, t: v }]); info(k);
  }
  function apply(op) { op.forEach((x) => put(x.k, x.t)); p.undo.push(op); if (p.undo.length > 300) p.undo.shift(); p.redo = []; wrong = null; touch(); refresh(); }
  function step(a, b, side) { const op = a.pop(); if (!op) return; op.forEach((x) => put(x.k, x[side])); b.push(op); wrong = null; touch(); refresh(); }
  const infoEl = h('p.ginfo', { 'aria-live': 'polite' });
  function info(k) {
    if (ded.conflict) return; const [a, i, b, j] = parseKey(k), d = ded.cells[k], x = c.cats[a].items[i].name, y = c.cats[b].items[j].name;
    infoEl.className = 'ginfo'; clear(infoEl, h('b', null, `${x}, ${y}: `), !d ? 'henüz boş.' : p.marks[k] ? (d.v === YES ? 'eşleşiyor, sen işaretledin.' : 'eşleşmiyor, sen işaretledin.') : explain(c, d.why));
  }
  const grid = createGrid(c, { onSet: set, onInfo: (k) => info(k) }), mini = createMini(c, (b) => { block = p.block = b; dirty = true; grid.build(b); refresh(); });
  const autoSel = h('select', { 'aria-label': 'Otomatik eleme', onchange: (e) => { state.prefs.auto = +e.target.value; savePrefs(); refresh(); } }, [[2, 'Otomatik: tam'], [1, 'Otomatik: satır ve sütun'], [0, 'Otomatik: kapalı']].map(([v, t]) => h('option', { value: v }, t)));
  autoSel.value = state.prefs.auto;
  const viewB = h('button.btn.quiet', { onclick: () => { state.prefs.phoneGrid = state.prefs.phoneGrid === 'block' ? 'full' : 'block'; savePrefs(); setGrid(); refresh(); } });
  const miniName = h('b.mini-name'), miniBox = h('div.minibox', null, mini.root, h('div', null, miniName, h('p', null, 'Bölüm seçmek için küçük tabloya dokun.')));
  const small = () => !mqTab.matches && c.cats.length > 3;
  function setGrid() { const one = small() && state.prefs.phoneGrid === 'block'; block = one ? block || p.block || grid.blocks[0] : null; grid.build(block); miniBox.hidden = !one; viewB.hidden = !small(); viewB.textContent = one ? 'Tüm tablo' : 'Bölüm bölüm'; }

  async function check() {
    if (ro && !named) return toast(p.names.includes(null) ? 'Önce Dosya bölümündeki beş kartı doldur.' : 'Kartlardaki isimlerden en az biri yanlış.');
    const r = await ask('Tablonu kontrol edelim mi?', 'Yalnız kaç işaretin yanlış olduğunu söylerim, hangileri olduğunu göstermem.', [{ label: 'Vazgeç', value: '' }, { label: 'Kontrol et', value: 'ok', kind: 'main' }]);
    if (r !== 'ok') return; const m = Object.keys(p.marks).length; if (!m) return toast('Tabloda elle konmuş işaret yok.');
    const w = compare(sol, sizes, p.marks, ded.cells).wrong.length; p.hints++; touch(); drawSolution();
    toast(w ? `${m} işaretinden ${w} tanesi yanlış.` : `${m} işaretin hepsi doğru.`);
  }
  async function reset() {
    const r = await ask('Neyi sıfırlayalım?', p.solvedAt ? 'Baştan başlatırsan bu vakanın çözüm kaydı ve süresi istatistiklerden de silinir.' : 'Baştan başlatmak tabloyu, notları, süreyi ve ipucu işaretlerini siler. Geri alınamaz.',
      [{ label: 'Vazgeç', value: '' }, { label: 'Yalnız tabloyu temizle', value: 'grid' }, { label: 'Vakayı baştan başlat', value: 'all', kind: 'danger' }]);
    if (r === 'grid') { const op = Object.entries(p.marks).map(([k, v]) => ({ k, f: v, t: 0 })); if (op.length) apply(op); toast('Tablo temizlendi. Geri al ile dönebilirsin.'); }
    if (r === 'all') { dirty = false; destroy(); await dropProgress(c.id); app.rerender(); }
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
  function drawClues() {
    const nC = c.clues.length;
    clear(cluesEl, h('h2', null, 'İpuçları'), h('ul.clues', null, all.slice(0, nC).map((x, i) => clueRow(x, i))),
      c.statements && [h('h2', null, 'İfadeler'), h('p.note', null, c.statementNote), h('ul.clues', null, all.slice(nC).map((x, i) => clueRow(x, i + nC)))],
      Object.keys(appendix).length > 0 && h('p.eks', null, h('button.btn.quiet.sm', { onclick: () => openEk(Object.keys(appendix)[0]) }, 'Kitabın ekleri')));
    drawPeek();
  }
  function drawPeek() {
    const x = all[peek], done = p.ticks.includes(peek), go = (d) => { peek = (peek + d + all.length) % all.length; p.peek = peek; dirty = true; drawPeek(); };
    clear(peekEl, h('button.pk', { 'aria-label': 'Önceki ipucu', onclick: () => go(-1) }, '‹'), h('div.pk-t', { class: done ? 'done' : '' }, h('small', null, `${x.kind === 'st' ? 'İfade' : 'İpucu'} ${x.kind === 'st' ? x.n + 1 : peek + 1}, toplam ${x.kind === 'st' ? c.statements.length : c.clues.length}`, h('button.link', { onclick: () => toggle(peek) }, done ? 'Kullanıldı' : 'Kullanıldı say')), clueBody(x)), h('button.pk', { 'aria-label': 'Sonraki ipucu', onclick: () => go(1) }, '›'));
  }

  /* ---------- dosya ---------- */
  function pickName(i, v) { p.names[i] = v; p.verdict[0] = null; touch(true); app.rerender(); }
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
    if (p.solvedAt) return clear(verdictEl, h('div.stamp', null, 'Çözüldü'), h('p.v-line', null, c.cats.map((k, a) => (a ? k.items[killer[a]] : person(killer[0])).name).join(', ')), h('p', null, `${day(p.solvedAt)}, süre ${clock(p.solvedElapsed)}${p.attempts > 1 ? `, ${p.attempts}. denemede` : ', ilk denemede'}.`), nextLink());
    const sels = c.cats.map((k, a) => { const s = h('select', { id: `v${a}`, onchange: (e) => { p.verdict[a] = e.target.value === '' ? null : +e.target.value; if (a === 0 && p.verdict[0] != null) for (let b = 1; b < c.cats.length; b++) { if (p.verdict[b] != null) continue; const j = k && c.cats[b].items.findIndex((_, q) => ded.cells[cellKey(0, p.verdict[0], b, q)]?.v === YES); if (j >= 0) p.verdict[b] = j; } touch(); drawVerdict(); document.getElementById(`v${a}`)?.focus(); } }, h('option', { value: '' }, 'Seç'), k.items.map((i, j) => h('option', { value: j }, i.name))); s.value = p.verdict[a] ?? ''; return h('label', { for: `v${a}` }, h('span', null, k.ask || ASK[k.key] || k.label), s); });
    const ready = c.cats.every((_, a) => p.verdict[a] != null);
    clear(verdictEl, h('h2', null, V.title || 'Kararın'), h('div.vsel', null, sels), h('button.btn.main', { disabled: !ready, onclick: accuse }, V.button || 'Suçla'), p.revealedAt ? h('p.note', null, 'Resmî çözümü açtığın için bu vaka çözülenlere sayılmaz.') : p.attempts > 0 && h('p.note', null, `${p.attempts} deneme tutmadı.`));
  }
  const ordered = () => library.cases.filter((x) => x.col === c.col);
  function nextCase() { const l = ordered(), i = l.indexOf(src); return [...l.slice(i + 1), ...l.slice(0, i)].find((x) => statusOf(getProgress(x.id)) !== 'solved'); }
  function nextLink() { const n = nextCase(); return n && h('a.btn', { href: `#/vaka/${n.id}` }, `Sıradaki: ${n.title}`); }
  function accuse() {
    const ok = killerRow.every((v, a) => (a === 0 && ro ? p.names[p.verdict[0]] : p.verdict[a]) === v);
    if (p.revealedAt) return toast(ok ? 'Doğru. Çözümü açtığın için kayda geçmedi.' : 'Tutmadı.');
    p.attempts++; tick();
    if (!ok) { touch(true); drawVerdict(); return toast('Dosya kapanmadı. Kararın en az bir parçası tutmuyor.'); }
    p.solvedAt = new Date().toISOString(); p.solvedElapsed = Math.round(p.elapsed); touch(true); drawVerdict(); drawTimer(); drawSolution(); drawHead();
    toast(`Dosya kapandı. Süre ${span(p.solvedElapsed)}.`); verdictEl.scrollIntoView({ block: 'nearest' });
  }

  /* ---------- çözüm ---------- */
  const solEl = h('div'); let compareOn = false, solOpen = false;
  const pair = (f) => f.map(([x, y]) => `${c.cats[x[0]].items[x[1]].name} ile ${c.cats[y[0]].items[y[1]].name}`).join(', ');
  function stepLi(s) { return h('li', null, s.text, s.facts && h('p.fact', null, `Kesinleşen: ${pair(s.facts)}`)); }
  function drawSolution() {
    const open = solOpen, S = src.solution.steps, shown = p.stepsShown || 0;
    clear(solEl, h('h2', null, 'Yardım'),
      S ? [h('div.gate', null, h('h3', null, 'Başlangıç noktası'), p.startOpened || open ? h('p', null, src.solution.start) : [h('p', null, 'İlk çıkarımın geleceği ipucunu gösterir. Cevabı söylemez.'), h('button.btn', { onclick: () => { p.startOpened = true; p.hints++; touch(); drawSolution(); } }, 'Başlangıç noktasını göster')]),
        !open && h('div.gate', null, h('h3', null, 'Adım adım'), h('p', null, 'Resmî çözüm yolunu tek tek açar. Her adım bir eşleşmeyi kesinleştirebilir.'), shown > 0 && h('ol.steps', null, S.slice(0, shown).map(stepLi)), shown < S.length ? h('button.btn', { onclick: () => { p.stepsShown = shown + 1; p.startOpened = true; p.hints++; touch(); drawSolution(); } }, shown ? `Sıradaki adım (${shown + 1}/${S.length})` : `İlk adımı aç (1/${S.length})`) : h('p.note', null, 'Bütün adımlar açık.')),
        !open && h('div.gate', null, h('h3', null, 'Evren bilgisi'), p.loreOpened ? h('p', null, src.solution.lore) : [h('p', null, 'İpuçlarındaki lakapların kime ait olduğunu söyler. Evreni bilmiyorsan işine yarar.'), h('button.btn', { onclick: () => { p.loreOpened = true; p.hints++; touch(); drawSolution(); } }, 'Evren bilgisini göster')])]
        : h('p.note', null, 'Kitabın kaynağında adım adım çözüm yok, yalnız final cevap var. Tablo araç çubuğundaki Kontrol et, yanlış işaret sayısını söyler.'),
      h('h2', null, 'Resmî çözüm'),
      !open ? h('div.gate.warn', null, h('h3', null, 'Dikkat: spoiler'), h('p', null, p.solvedAt ? 'Vakayı çözdün. Resmî cevabı ve tam eşleşmeleri açabilirsin.' : p.revealedAt ? 'Bu çözümü daha önce açtın.' : 'Burada katil, silah, yer ve bütün eşleşmeler yazıyor. Çözmeden açarsan vaka çözülenlere sayılmaz.'), h('button.btn.danger', { onclick: reveal }, 'Çözümü aç')) : fullSolution());
  }
  async function reveal() {
    if (!p.solvedAt && !p.revealedAt) {
      const r = await ask('Çözüm açılsın mı?', 'Bunu geri alamazsın. Vaka istatistiklerde çözülmüş sayılmaz, süre durur.', [{ label: 'Çözmeye devam', value: '' }, { label: 'Spoiler’ı göster', value: 'ok', kind: 'danger' }]);
      if (r !== 'ok') return; tick(); p.revealedAt = new Date().toISOString(); touch(true); drawVerdict(); drawTimer(); drawHead();
    }
    solOpen = true; drawSolution();
  }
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
  function drawHead() { clear(headR, levelMark(c.level, h('span', null, LEVELS[c.level], h('span.lv-x', null, c.levelText.slice(LEVELS[c.level].length)))), progEl, timerBox, p.revealedAt && !p.solvedAt && h('span.tag', null, 'Çözüm açıldı')); }
  const panels = {
    dosya: h('section.panel', { 'aria-label': 'Dosya' }, dossier), ipucu: h('section.panel', { 'aria-label': 'İpuçları' }, cluesEl),
    tablo: h('section.panel.p-grid', { 'aria-label': 'Tablo' }, h('div.tools', null, undoB, redoB, h('button.btn.quiet', { onclick: check }, 'Kontrol et'), h('button.btn.quiet', { onclick: reset }, 'Sıfırla')), h('div.tools.t2', null, viewB, autoSel), miniBox, grid.root, infoEl, h('p.legend', null, h('span', null, h('i.cell', { 'data-s': 'mn' }), 'senin'), h('span', null, h('i.cell', { 'data-s': 'an' }), 'otomatik'), h('span', null, h('i.cell', { 'data-s': 'my' }), 'eşleşti'), h('span', null, h('i.cell', { 'data-s': 'ay' }), 'otomatik eşleşti')), peekEl, verdictEl),
    not: h('section.panel', { 'aria-label': 'Notlar' }, h('h2', null, h('label', { for: 'notes' }, 'Notlar')), notes), cozum: h('section.panel', { 'aria-label': 'Çözüm' }, solEl) };
  const NAMES = { ipucu: 'İpuçları', tablo: 'Tablo', dosya: 'Dosya', not: 'Notlar', cozum: 'Çözüm' };
  const tabsEl = h('div.tabs', { role: 'tablist', 'aria-label': 'Vaka bölümleri' });
  const root = h('div.work', { style: `--acc:${c.color}` }, h('header.w-head', null, h('a.back', { href: '#/', 'aria-label': 'Kütüphaneye dön' }, '‹ Dosyalar'), h('div.w-title', null, h('small', null, [col.name, c.tag || sectionOf(src)].join(', ')), h('h1', null, c.title), c.subtitle && h('p', null, c.subtitle)), headR), h('div.desk', null, tabsEl, Object.values(panels)));
  function show(t) { tab = p.tab = t; dirty = true; place(); if (!mqTab.matches) scrollTo(0, 0); }
  function place() {
    const desk = mqDesk.matches, tabl = mqTab.matches; const list = desk ? ['dosya', 'not', 'cozum'] : tabl ? ['ipucu', 'dosya', 'not', 'cozum'] : ['ipucu', 'tablo', 'dosya', 'not', 'cozum'];
    if (!list.includes(tab)) tab = list[0];
    clear(tabsEl, list.map((t) => h('button', { role: 'tab', type: 'button', 'aria-selected': t === tab, onclick: () => show(t) }, NAMES[t])));
    for (const t in panels) { panels[t].hidden = !(t === tab || (tabl && t === 'tablo') || (desk && t === 'ipucu')); panels[t].dataset.p = t === tab && t !== 'tablo' ? 'side' : t; }
    peekEl.hidden = tabl;
  }
  function refresh() {
    ded = deduce(sizes, p.marks, state.prefs.auto); grid.paint(p.marks, ded, wrong); mini.paint(p.marks, ded, block); if (block) miniName.textContent = mini.name(block);
    undoB.disabled = !p.undo.length; redoB.disabled = !p.redo.length; progEl.textContent = `Tablo ${pct(progress(sizes, ded.cells))}`;
    if (ded.conflict) { infoEl.className = 'ginfo conflict'; clear(infoEl, h('b', null, 'Çelişki: '), explainConflict(c, ded.conflict)); }
    else if (infoEl.classList.contains('conflict') || !infoEl.textContent) { infoEl.className = 'ginfo'; infoEl.textContent = 'Bir dokunuş ✕, ikinci dokunuş ● koyar, üçüncüsü siler. Basılı tutmak doğrudan ● koyar.'; }
    if (solOpen) drawSolution();
  }
  const relayout = () => { place(); setGrid(); refresh(); };
  mqTab.addEventListener('change', relayout, sig); mqDesk.addEventListener('change', relayout, sig);
  addEventListener('keydown', (e) => { if (!(e.ctrlKey || e.metaKey) || e.target.closest('textarea,input')) return; const z = e.key.toLowerCase(); if (z === 'z' && !e.shiftKey) { e.preventDefault(); undoB.click(); } else if (z === 'y' || (z === 'z' && e.shiftKey)) { e.preventDefault(); redoB.click(); } }, sig);
  function destroy() { if (dead) return; dead = true; tick(); clearInterval(iv); clearInterval(iv2); flush(); ac.abort(); }

  ded = deduce(sizes, p.marks, state.prefs.auto); drawHead(); drawClues(); drawVerdict(); drawSolution(); place(); setGrid(); refresh(); tick(); drawTimer();
  return { root, destroy, title: c.title };
}
