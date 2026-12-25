// Saf mantık. DOM yok, vaka boyutu hakkında varsayım yok.
// İşaretler: anahtar "a.i|b.j" (a<b kategori sırası, i/j öğe sırası), değer 1=eşleşir, 2=eşleşmez.
export const YES = 1, NO = 2;
export function cellKey(a, i, b, j) { return a < b ? `${a}.${i}|${b}.${j}` : `${b}.${j}|${a}.${i}`; }
export function parseKey(k) { return k.split('|').flatMap((p) => p.split('.').map(Number)); }
export const sizesOf = (c) => c.cats.map((x) => x.items.length);

/** Tablo düzeni: basamaklı bloklar. Sütunlar 0, n-1 … 2; satırlar 1 … n-1. */
export function layout(n) {
  const cols = [0]; for (let c = n - 1; c >= 2; c--) cols.push(c);
  const rows = []; for (let r = 1; r < n; r++) rows.push(r);
  const blocks = [];
  rows.forEach((r, ri) => cols.forEach((c, ci) => { if (ri + ci <= n - 2) blocks.push({ r, c, ri, ci }); }));
  return { rows, cols, blocks };
}

/**
 * level 0: çıkarım yok. 1: satır/sütun elemesi ve tek kalan. 2: buna ek olarak kategoriler arası zincir.
 * Dönen: cells {key:{v, auto, why}}, conflict: null | {rule, ...}
 */
export function deduce(sizes, marks, level = 2) {
  const n = sizes.length, cells = Object.create(null);
  let conflict = null; const queue = [];
  const get = (a, i, b, j) => cells[cellKey(a, i, b, j)]?.v || 0;
  const put = (a, i, b, j, v, why) => {
    if (conflict) return;
    const k = cellKey(a, i, b, j), cur = cells[k];
    if (cur) { if (cur.v !== v) conflict = { rule: 'clash', at: [a, i, b, j], first: cur, second: { v, auto: !!why, why } }; return; }
    cells[k] = { v, auto: !!why, why }; queue.push([a, i, b, j, v]);
  };
  for (const k in marks) { const [a, i, b, j] = parseKey(k); put(a, i, b, j, marks[k], null); }
  // Elle konmuş iki ✓ aynı satırdaysa çıkarım kapalıyken de çelişkidir.
  const twoYes = () => {
    for (let a = 0; a < n && !conflict; a++) for (let b = 0; b < n && !conflict; b++) if (a !== b)
      for (let i = 0; i < sizes[a]; i++) {
        const y = []; for (let j = 0; j < sizes[b]; j++) if (get(a, i, b, j) === YES) y.push(j);
        if (y.length > 1) { conflict = { rule: 'double', at: [a, i, b, y[0]], other: [b, y[1]] }; return; }
      }
  };
  twoYes();
  const lineScan = () => { // tek kalan ve tükenen satırlar
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b)
      for (let i = 0; i < sizes[a]; i++) {
        let left = -1, open = 0, yes = false;
        for (let j = 0; j < sizes[b]; j++) { const v = get(a, i, b, j); if (v === YES) yes = true; if (v !== NO) { open++; left = j; } }
        if (yes) continue;
        // Bir öğenin karşılığı olması ancak karşı kategori en az bu kadar büyükse zorunludur.
        if (sizes[a] > sizes[b]) continue;
        if (open === 0) { conflict = conflict || { rule: 'empty', at: [a, i, b] }; return; }
        if (open === 1 && level > 0) put(a, i, b, left, YES, { rule: 'last', a, i, b });
        if (conflict) return;
      }
  };
  let guard = 0;
  while (!conflict && guard++ < 5000) {
    while (queue.length && !conflict && level > 0) {
      const [a, i, b, j, v] = queue.shift();
      if (v === YES) {
        const why = { rule: 'line', a, i, b, j };
        for (let y = 0; y < sizes[b]; y++) if (y !== j) put(a, i, b, y, NO, why);
        for (let x = 0; x < sizes[a]; x++) if (x !== i) put(a, x, b, j, NO, why);
      }
      if (level > 1) for (let c = 0; c < n && !conflict; c++) {
        if (c === a || c === b) continue;
        for (let l = 0; l < sizes[c] && !conflict; l++) {
          const p = get(b, j, c, l), q = get(a, i, c, l);
          if (v === YES && p) put(a, i, c, l, p, { rule: 'chain', via: [b, j], a: [a, i], c: [c, l], v: p });
          if (v === YES && q) put(b, j, c, l, q, { rule: 'chain', via: [a, i], a: [b, j], c: [c, l], v: q });
          if (v === NO && p === YES) put(a, i, c, l, NO, { rule: 'chain', via: [b, j], a: [a, i], c: [c, l], v: NO });
          if (v === NO && q === YES) put(b, j, c, l, NO, { rule: 'chain', via: [a, i], a: [b, j], c: [c, l], v: NO });
        }
      }
    }
    queue.length = level > 0 ? queue.length : 0;
    if (conflict) break;
    lineScan();
    if (conflict || queue.length) continue;
    if (level > 1) { // ortak karşılık kalmadıysa eşleşemezler
      for (let a = 0; a < n && !conflict; a++) for (let c = a + 1; c < n && !conflict; c++)
        for (let i = 0; i < sizes[a] && !conflict; i++) for (let l = 0; l < sizes[c] && !conflict; l++) {
          if (get(a, i, c, l) === NO) continue;
          for (let b = 0; b < n; b++) {
            if (b === a || b === c || sizes[a] > sizes[b]) continue;
            let ok = false; for (let j = 0; j < sizes[b] && !ok; j++) ok = get(a, i, b, j) !== NO && get(c, l, b, j) !== NO;
            if (!ok) { put(a, i, c, l, NO, { rule: 'nomeet', a: [a, i], c: [c, l], b }); break; }
          }
        }
    }
    if (!queue.length) break;
  }
  return { cells, conflict };
}

export function progress(sizes, cells) {
  let total = 0, yes = 0;
  for (let a = 0; a < sizes.length; a++) for (let b = a + 1; b < sizes.length; b++) total += Math.min(sizes[a], sizes[b]);
  for (const k in cells) if (cells[k].v === YES) yes++;
  return total ? Math.min(1, yes / total) : 0;
}
/** Resmî çözüme göre bir hücrenin doğru değeri. */
export function truth(solution, a, i, b, j) { return solution.rows.some((r) => r[a] === i && r[b] === j) ? YES : NO; }
export function compare(solution, sizes, marks, cells) {
  const wrong = []; let missing = 0;
  for (const k in marks) { const [a, i, b, j] = parseKey(k); if (truth(solution, a, i, b, j) !== marks[k]) wrong.push(k); }
  for (const row of solution.rows) for (let a = 0; a < row.length; a++) for (let b = a + 1; b < row.length; b++)
    if (cells[cellKey(a, row[a], b, row[b])]?.v !== YES) missing++;
  return { wrong, missing };
}

/** Otomatik işaretin ve çelişkinin Türkçe gerekçesi. */
export function explain(c, why) {
  if (!why) return '';
  const nm = (a, i) => c.cats[a].items[i].name, cat = (a) => c.cats[a].label.toLocaleLowerCase('tr');
  switch (why.rule) {
    case 'line': return `${nm(why.a, why.i)} ile ${nm(why.b, why.j)} eşleşti, aynı satır ve sütundaki diğerleri elendi.`;
    case 'last': return `${nm(why.a, why.i)} için ${cat(why.b)} arasında tek seçenek kaldı.`;
    case 'chain': return why.v === YES
      ? `${nm(...why.a)}, ${nm(...why.via)} ile eşleşiyor. O da ${nm(...why.c)} ile eşleşiyor.`
      : `${nm(...why.a)} ile ${nm(...why.c)}, ${nm(...why.via)} üzerinden birbirini dışlıyor.`;
    case 'nomeet': return `${nm(...why.a)} ile ${nm(...why.c)} için ${cat(why.b)} arasında ortak seçenek kalmadı.`;
  }
  return '';
}
export function explainConflict(c, x) {
  const nm = (a, i) => c.cats[a].items[i].name, cat = (a) => c.cats[a].label.toLocaleLowerCase('tr');
  if (x.rule === 'double') return `${nm(x.at[0], x.at[1])} aynı anda hem ${nm(x.at[2], x.at[3])} hem ${nm(...x.other)} ile eşleşmiş.`;
  if (x.rule === 'empty') return `${nm(x.at[0], x.at[1])} için ${cat(x.at[2])} arasında seçenek kalmadı.`;
  const [a, i, b, j] = x.at;
  return `${nm(a, i)} ile ${nm(b, j)} hem eşleşiyor hem eşleşmiyor görünüyor.`;
}
