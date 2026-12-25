// Etkileşimli çıkarım tablosu. Boyutu vakanın kategorilerinden hesaplar.
import { h, clear } from './ui.js';
import { layout, cellKey, parseKey, YES, NO } from './engine.js';

export function createGrid(c, { onSet, onInfo }) {
  const root = h('div.gridwrap'), n = c.cats.length, L = layout(n);
  let cells = new Map(), only = null, last = null;
  const nm = (a, i) => c.cats[a].items[i];

  function head(a, i, cls, st) { return h(`div.${cls}`, { style: st, title: nm(a, i).name }, h('span', null, nm(a, i).short)); }
  function build(block) {
    only = block; cells = new Map();
    const blocks = block ? [{ ...block, ri: 0, ci: 0 }] : L.blocks;
    const rows = block ? [block.r] : L.rows, cols = block ? [block.c] : L.cols;
    const rc = (a) => c.cats[a].items.length;
    const colStart = [], rowStart = []; let x = 2, y = 3;
    cols.forEach((a) => { colStart.push(x); x += rc(a); }); rows.forEach((a) => { rowStart.push(y); y += rc(a); });
    const g = h('div.grid', { role: 'grid', 'aria-label': 'Çıkarım tablosu', class: block ? 'one' : '', style: `--n:${x - 2}` });
    cols.forEach((a, ci) => {
      g.append(h('div.gcat', { style: `grid-row:1;grid-column:${colStart[ci]}/span ${rc(a)}` }, c.cats[a].label));
      for (let i = 0; i < rc(a); i++) g.append(head(a, i, i === rc(a) - 1 ? 'gcol.e' : 'gcol', `grid-row:2;grid-column:${colStart[ci] + i}`));
    });
    rows.forEach((a, ri) => { for (let i = 0; i < rc(a); i++) g.append(head(a, i, i === rc(a) - 1 ? 'grow.e' : 'grow', `grid-column:1;grid-row:${rowStart[ri] + i}`)); });
    for (const b of blocks) for (let i = 0; i < rc(b.r); i++) for (let j = 0; j < rc(b.c); j++) {
      const k = cellKey(b.r, i, b.c, j), gr = rowStart[b.ri] + i, gc = colStart[b.ci] + j;
      const el = h('button.cell', { type: 'button', role: 'gridcell', 'data-k': k, 'data-r': gr, 'data-c': gc, tabindex: '-1',
        class: `${j === 0 ? 'l' : ''} ${j === rc(b.c) - 1 ? 'r' : ''} ${i === 0 ? 't' : ''} ${i === rc(b.r) - 1 ? 'b' : ''}`, style: `grid-row:${gr};grid-column:${gc}` });
      cells.set(k, el); g.append(el);
    }
    cells.values().next().value.tabIndex = 0;
    clear(root, g); wire(g); if (last) paint(...last);
  }
  function wire(g) {
    let timer, held = false;
    const cell = (e) => e.target.closest('.cell');
    g.addEventListener('pointerdown', (e) => { const el = cell(e); held = false; clearTimeout(timer); if (el && e.button === 0) timer = setTimeout(() => { held = true; onSet(el.dataset.k, YES); }, 450); });
    for (const t of ['pointerup', 'pointerleave', 'pointercancel']) g.addEventListener(t, () => clearTimeout(timer));
    g.addEventListener('pointermove', (e) => { if (Math.hypot(e.movementX, e.movementY) > 6) clearTimeout(timer); });
    g.addEventListener('click', (e) => { const el = cell(e); if (!el) return; if (held) { held = false; return; } onSet(el.dataset.k, 'cycle'); });
    g.addEventListener('contextmenu', (e) => { const el = cell(e); if (!el) return; e.preventDefault(); if (!held && e.pointerType !== 'touch') onSet(el.dataset.k, YES); });
    g.addEventListener('pointerover', (e) => { const el = cell(e); cross(el); if (el && e.pointerType === 'mouse') onInfo(el.dataset.k); });
    g.addEventListener('pointerleave', () => cross(null));
    g.addEventListener('focusin', (e) => { const el = cell(e); if (!el) return; for (const x of cells.values()) x.tabIndex = -1; el.tabIndex = 0; cross(el); onInfo(el.dataset.k); });
    g.addEventListener('keydown', (e) => {
      const el = cell(e); if (!el) return; const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      if (d) { e.preventDefault(); const to = g.querySelector(`[data-r="${+el.dataset.r + d[0]}"][data-c="${+el.dataset.c + d[1]}"]`); to?.focus(); return; }
      if (e.ctrlKey || e.metaKey) return; const q = e.key.toLocaleLowerCase('tr');
      if (q === 'x') onSet(el.dataset.k, NO); else if (q === 'v') onSet(el.dataset.k, YES); else if (e.key === 'Backspace' || e.key === 'Delete') onSet(el.dataset.k, 0); else return; e.preventDefault();
    });
  }
  function cross(el) {
    for (const x of root.querySelectorAll('.hl')) x.classList.remove('hl');
    if (!el) return; const { r, c: q } = el.dataset;
    for (const x of root.querySelectorAll('.grow,.gcol')) { const s = x.style; if ((x.classList.contains('grow') && s.gridRowStart === r) || (x.classList.contains('gcol') && s.gridColumnStart === q)) x.classList.add('hl'); }
  }
  function paint(marks, ded, wrong) {
    last = [marks, ded, wrong]; const bad = new Set(ded.conflict ? conflictKeys(ded.conflict) : []);
    for (const [k, el] of cells) {
      const d = ded.cells[k], v = d?.v || 0, s = !v ? '' : (marks[k] ? 'm' : 'a') + (v === YES ? 'y' : 'n');
      if (el.dataset.s !== s) el.dataset.s = s;
      el.classList.toggle('bad', bad.has(k)); el.classList.toggle('wrong', !!wrong?.has(k));
      const [a, i, b, j] = parseKey(k);
      el.setAttribute('aria-label', `${nm(a, i).name}, ${nm(b, j).name}: ${!v ? 'boş' : v === YES ? 'eşleşiyor' : 'eşleşmiyor'}${v && !marks[k] ? ', otomatik' : ''}${bad.has(k) ? ', çelişki' : ''}`);
    }
  }
  const conflictKeys = (x) => x.rule === 'double' ? [cellKey(...x.at), cellKey(x.at[0], x.at[1], ...x.other)] : x.rule === 'empty' ? c.cats[x.at[2]].items.map((_, j) => cellKey(x.at[0], x.at[1], x.at[2], j)) : [cellKey(...x.at)];
  return { root, build, paint, blocks: L.blocks, get only() { return only; }, focusKey: (k) => cells.get(k)?.focus() };
}

/** Telefonda blok seçici: basamaklı tablonun küçük hali. */
export function createMini(c, onPick) {
  const L = layout(c.cats.length), one = (a) => c.cats[a].label.replace(/(ler|lar)$/, '');
  const btns = L.blocks.map((b) => {
    const dots = []; const box = h('span.mini-b', { style: `--k:${c.cats[b.c].items.length}`, 'aria-hidden': 'true' });
    c.cats[b.r].items.forEach((_, i) => c.cats[b.c].items.forEach((_, j) => { const d = h('i'); dots.push([cellKey(b.r, i, b.c, j), d]); box.append(d); }));
    const el = h('button.mini', { type: 'button', style: `grid-row:${b.ri + 1};grid-column:${b.ci + 1}`, 'aria-label': `${one(b.r)} ve ${one(b.c)}`, onclick: () => onPick(b) }, box);
    return { b, el, dots };
  });
  const root = h('div.minis', { role: 'group', 'aria-label': 'Tablo bölümü' }, btns.map((x) => x.el));
  return { root, name: (b) => `${one(b.c)} ve ${one(b.r)}`, paint(marks, ded, cur) {
    for (const x of btns) { x.el.setAttribute('aria-pressed', x.b.r === cur?.r && x.b.c === cur?.c); for (const [k, d] of x.dots) { const v = ded.cells[k]?.v; d.className = v === YES ? 'y' : v === NO ? 'n' : ''; } }
  } };
}
