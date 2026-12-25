// Kilitli koleksiyon: AES-GCM + PBKDF2. Dosya düzeni: 16 bayt tuz, 12 bayt iv, şifreli gzip.
export const ITER = 600000;
const enc = new TextEncoder();

export function normalizePass(p) {
  // Büyük/küçük harf, boşluk ve ı/i farkı parolayı bozmasın.
  return p.toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/[\s-]+/g, '');
}
export async function deriveKey(pass, salt, usages = ['decrypt']) {
  const base = await crypto.subtle.importKey('raw', enc.encode(normalizePass(pass)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base,
    { name: 'AES-GCM', length: 256 }, false, usages);
}
export const saltOf = (buf) => new Uint8Array(buf, 0, 16);

export async function openVault(buf, key) {
  const iv = new Uint8Array(buf, 16, 12);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, new Uint8Array(buf, 28));
  const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
}
export async function sealVault(obj, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt, ['encrypt']);
  const gz = await new Response(new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, gz);
  const out = new Uint8Array(28 + ct.byteLength);
  out.set(salt, 0); out.set(iv, 16); out.set(new Uint8Array(ct), 28);
  return out;
}
