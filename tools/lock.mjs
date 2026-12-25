// Kitap paketini kilitler veya parolasını değiştirir.
//   node tools/lock.mjs --plain kitap.json --new "yeni parola"
//   node tools/lock.mjs --old "eski parola" --new "yeni parola"
import { readFile, writeFile } from 'node:fs/promises';
import { openVault, sealVault, deriveKey, saltOf } from '../js/vault.js';
const a = Object.fromEntries(process.argv.slice(2).join('\u0000').split('\u0000--').map((s) => s.replace(/^--/, '').split('\u0000')));
const file = new URL('../data/kitaplar.enc', import.meta.url);
let obj;
if (a.plain) obj = JSON.parse(await readFile(a.plain, 'utf8'));
else {
  const b = await readFile(file); const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  obj = await openVault(buf, await deriveKey(a.old, saltOf(buf)));
}
await writeFile(file, await sealVault(obj, a.new));
console.log('Kilitlendi:', obj.collections.reduce((n, c) => n + c.cases.length, 0), 'vaka. Şimdi "node tools/build-sw.mjs" çalıştır.');
