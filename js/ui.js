// Küçük DOM yardımcıları. Metin her zaman textContent ile basılır.
export function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'); const el = document.createElement(t || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const k in props || {}) {
    const v = props[k]; if (v != null && k.startsWith('aria-')) { el.setAttribute(k, String(v)); continue; }
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += ' ' + v;
    else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); return el;
}
export function add(el, kids) { for (const k of kids.flat(9)) if (k != null && k !== false) el.append(k); return el; }
export const clear = (el, ...kids) => { el.replaceChildren(); return add(el, kids); };
export const num = (n) => new Intl.NumberFormat('tr-TR').format(n);
export const pct = (x) => `%${Math.floor(x * 100)}`;
export function clock(s) { s = Math.floor(s || 0); const H = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, z = String(s % 60).padStart(2, '0'); return H ? `${H}:${String(m).padStart(2, '0')}:${z}` : `${m}:${z}`; }
export function span(s) { s = Math.round(s || 0); if (s < 60) return `${s} sn`; const m = Math.round(s / 60); if (m < 60) return `${m} dk`; return m % 60 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : `${m / 60} sa`; }
export const day = (iso) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
export const fold = (s) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
let tt; export function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }

/** Onay penceresi. actions: [{label, value, kind}] İlk eylem güvenli olandır ve odağı alır. */
export function ask(title, body, actions) {
  return new Promise((ok) => {
    const d = h('dialog.dlg', { 'aria-labelledby': 'dlg-t' }, h('h2', { id: 'dlg-t' }, title), [body].flat().map((b) => (typeof b === 'string' ? h('p', null, b) : b)),
      h('div.dlg-act', null, actions.map((a, i) => h('button.btn', { class: a.kind || '', autofocus: i === 0, onclick: () => d.close(a.value) }, a.label))));
    d.addEventListener('close', () => { d.remove(); ok(d.returnValue || ''); });
    d.addEventListener('click', (e) => { if (e.target === d) d.close(''); });
    document.body.append(d); d.showModal();
  });
}
export function sheet(title, ...body) {
  const d = h('dialog.dlg.wide', { 'aria-labelledby': 'sh-t' }, h('div.sh-top', null, h('h2', { id: 'sh-t' }, title), h('button.btn.quiet', { onclick: () => d.close() }, 'Kapat')), body);
  d.addEventListener('close', () => d.remove()); d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); return d;
}
export function levelMark(n, text) { return h('span.lvl', { 'data-l': n }, h('span.pips', { 'aria-hidden': 'true' }, [1, 2, 3, 4].map((i) => h('i', { class: i <= n ? 'on' : '' }))), text); }
export function bar(x, label) { return h('span.bar', { role: 'img', 'aria-label': label || pct(x) }, h('i', { style: `width:${Math.round(x * 100)}%` })); }
