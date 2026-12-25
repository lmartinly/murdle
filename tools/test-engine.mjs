// node tools/test-engine.mjs [kitap.json]
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { deduce, cellKey, progress, truth, compare, YES, NO, sizesOf, layout, parseKey } from '../js/engine.js';
const cols = [JSON.parse(await readFile(new URL('../data/evren.json', import.meta.url)))];
if (process.argv[2]) cols.push(...JSON.parse(await readFile(process.argv[2])).collections);
// 1. Kaba kuvvetle karşılaştırma: çıkarılan her işaret, elle konan işaretlere uyan bütün dünyalarda doğru olmalı.
const perms = (k) => { const o = []; const f = (p, r) => r.length ? r.forEach((x, i) => f([...p, x], r.filter((_, y) => y !== i))) : o.push(p); f([], [...Array(k).keys()]); return o; };
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
let checked = 0, contradictions = 0;
for (const [n, k, runs] of [[3, 3, 400], [4, 3, 200], [4, 4, 60]]) {
  const P = perms(k), worlds = []; const rec = (w) => { if (w.length === n) return worlds.push(w); P.forEach((p) => rec([...w, p])); }; rec([perms(k)[0]]);
  const val = (w, a, i, b, j) => { const inv = w[a].indexOf(i); return w[b][inv] === j ? YES : NO; };
  for (let t = 0; t < runs; t++) {
    const marks = {}, sol = worlds[Math.floor(rnd() * worlds.length)], noisy = t % 3 === 0;
    for (let m = 0; m < 2 + Math.floor(rnd() * 8); m++) {
      const a = Math.floor(rnd() * n), b = Math.floor(rnd() * n); if (a === b) continue;
      const i = Math.floor(rnd() * k), j = Math.floor(rnd() * k);
      marks[cellKey(a, i, b, j)] = noisy && rnd() < .3 ? 1 + Math.floor(rnd() * 2) : val(sol, a, i, b, j);
    }
    const ok = worlds.filter((w) => Object.entries(marks).every(([q, v]) => val(w, ...parseKey(q)) === v));
    for (const lv of [0, 1, 2]) {
      const r = deduce(Array(n).fill(k), marks, lv);
      if (r.conflict) { contradictions++; assert.equal(ok.length, 0, 'yanlış çelişki alarmı'); continue; }
      for (const q in r.cells) if (r.cells[q].auto && ok.length) { checked++; assert.ok(ok.every((w) => val(w, ...parseKey(q)) === r.cells[q].v), 'gerekçesiz çıkarım'); }
    }
  }
}
// 2. Farklı büyüklükte kategoriler: 3 şüpheli, 4 silah. Boşta kalan silah olabilir.
{ const r = deduce([3, 4], { '0.0|1.0': 2, '0.1|1.0': 2, '0.2|1.0': 2 }); assert.equal(r.conflict, null);
  const e = deduce([3, 4], { '0.0|1.0': 2, '0.0|1.1': 2, '0.0|1.2': 2 }); assert.equal(e.cells['0.0|1.3'].v, YES); }
// 3. Her vaka
let N = 0, stepCases = 0;
for (const col of cols) for (const c of col.cases) {
  if (c.roster) { assert.ok(c.solution.rows.every((r) => c.roster[r[0]])); c.solution.rows.forEach((r, i) => { r[0] = i; }); } // boş kartlı vaka
  N++; const s = sizesOf(c), n = s.length; assert.ok(new Set(s).size === 1);
  c.solution.rows.forEach((r) => assert.equal(r.length, n));
  for (let a = 0; a < n; a++) assert.equal(new Set(c.solution.rows.map((r) => r[a])).size, s[a], c.id);
  const marks = {}; for (const r of c.solution.rows) for (let b = 1; b < n; b++) marks[cellKey(0, r[0], b, r[b])] = YES;
  const d = deduce(s, marks); assert.equal(d.conflict, null); assert.equal(progress(s, d.cells), 1);
  assert.deepEqual(compare(c.solution, s, marks, d.cells), { wrong: [], missing: 0 });
  for (const q in d.cells) assert.equal(d.cells[q].v, truth(c.solution, ...parseKey(q)), c.id);
  assert.equal(layout(n).blocks.length, n * (n - 1) / 2);
  if (c.solution.steps) { stepCases++; const m2 = {};
    for (const st of c.solution.steps) for (const [x, y] of st.facts || []) m2[cellKey(...x, ...y)] = YES;
    const e = deduce(s, m2); assert.equal(e.conflict, null, c.id); assert.equal(progress(s, e.cells), 1, c.id + ' adımlar tabloyu bitirmiyor'); }
}
console.log(`Tamam. ${N} vaka, ${stepCases} vakada adımlar tabloyu bitiriyor, ${checked} otomatik işaret kaba kuvvetle doğrulandı, ${contradictions} çelişki yakalandı.`);
