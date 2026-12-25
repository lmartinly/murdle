// Puan ve rütbe. Her şey kayıttan hesaplanır, ayrıca saklanmaz.
export const JOKERS = 3, GIVE_UP_AFTER = 600; // pes etmek için en az on dakika
const TARGET = [0, 6, 12, 20, 30]; // dakika
export const RULES = { joker: 15, wrong: 20, floor: 10, fast: 20 };
export const usedJokers = (p) => (p?.jokers ? p.jokers.length : Math.min(JOKERS, p?.hints || 0));
export const targetOf = (c) => TARGET[c.level];

/** Vakanın puanı ve dökümü. Çözülmemişse o anki değeri verir, çözüm açıldıysa 0. */
export function score(c, p = {}) {
  const base = c.level * 100, j = usedJokers(p), wrong = Math.max(0, (p.attempts || 0) - (p.solvedAt ? 1 : 0));
  if (p.revealedAt && !p.solvedAt) return { total: 0, base, lines: [] };
  const r = (x) => Math.round(x / 5) * 5, lines = [[`${['', 'Başlangıç', 'Orta', 'Zor', 'En zor'][c.level]} vaka`, base]];
  let left = base;
  const cut = (label, pct) => { const v = Math.min(r(base * pct / 100), left - r(base * RULES.floor / 100)); if (v > 0) { left -= v; lines.push([label, -v]); } };
  if (j) cut(`${j} joker`, j * RULES.joker);
  if (wrong) cut(`${wrong} yanlış suçlama`, wrong * RULES.wrong);
  const add = (label, pct) => { left += r(base * pct / 100); lines.push([label, r(base * pct / 100)]); };
  if ((p.solvedElapsed ?? p.elapsed ?? 0) <= targetOf(c) * 60) add(`${targetOf(c)} dakikanın altında`, RULES.fast);
  return { total: left, base, lines };
}
const RANKS = [[0, 'Acemi'], [500, 'Muavin'], [2000, 'Dedektif'], [6000, 'Komiser'], [14000, 'Başkomiser'], [26000, 'Müfettiş'], [40000, 'Efsane']];
export function rankOf(points) {
  const i = RANKS.findLastIndex(([n]) => points >= n), next = RANKS[i + 1];
  return { name: RANKS[i][1], next: next?.[1], need: next ? next[0] - points : 0, part: next ? (points - RANKS[i][0]) / (next[0] - RANKS[i][0]) : 1 };
}
export const totalScore = (cases, get) => cases.reduce((s, c) => { const p = get(c.id); return s + (p?.solvedAt ? score(c, p).total : 0); }, 0);
