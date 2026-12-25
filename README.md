# Murdle: Dava Dosyaları

Çevrimdışı çalışan, kurulabilir Murdle defteri. Sunucu, hesap ve dış servis yok. Derleme adımı da yok, dosyalar olduğu gibi yayınlanır.

## GitHub Pages'e koyma
1. GitHub'da yeni bir depo aç (örneğin `murdle`).
2. Zip'i aç, `murdle` klasörünün **içindeki** her şeyi depoya yükle (Add file, Upload files) ve Commit de.
3. Settings, Pages: Source "Deploy from a branch", Branch `main` ve `/ (root)`, Save.
4. Bir iki dakika sonra adres hazır: `https://KULLANICI.github.io/murdle/`
5. iPhone ve iPad: adresi Safari'de aç, Paylaş, Ana Ekrana Ekle.

`.nojekyll` gizli bir dosyadır. Yükleme sırasında görünmezse sorun olmaz.

## İçerik
| Dosya | Ne |
|---|---|
| `data/evren.json` | Murdle Evreni, 58 vaka. Açık. |
| `data/kitaplar.enc` | Murdle Cilt 1 (99) ve Kayıp Noel Baba (27). Parolayla şifreli (AES-GCM, PBKDF2). |
| `js/engine.js` | Çıkarım motoru. DOM'dan bağımsız, tablo boyutu varsaymaz. |
| `js/grid.js`, `js/workspace.js` | Tablo ve vaka masası |
| `js/library.js`, `js/stats.js`, `js/settings.js` | Dosyalar, istatistik, ayarlar |
| `js/score.js` | Puan, joker sayısı, rütbe eşikleri. Oranları buradan değiştirebilirsin. |
| `js/store.js` | IndexedDB kayıtları, yedek ve geri yükleme |
| `js/vault.js`, `js/data.js` | Kilitli paket ve vaka kütüphanesi |

Parola depoda hiçbir yerde yazmaz. Buraya da yazma.

## Değişiklikten sonra
```
node tools/test-engine.mjs                       # motor testi
node tools/lock.mjs --old "eski" --new "yeni"    # parola değiştirme
node tools/build-sw.mjs                          # her değişiklikten sonra: çevrimdışı listeyi ve sürümü yeniler
```
Fontlar: Alegreya ve Alegreya Sans, SIL Open Font License (`fonts/`).
