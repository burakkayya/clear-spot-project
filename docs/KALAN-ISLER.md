# Kalan işler: senin yapman gerekenler (öncelik sırasıyla)

Kod tarafında planın tüm modülleri çalışır durumda (bkz. `docs/RUNBOOK.md`). Aşağıdakiler hesap, para, imza, cihaz ya da hukuki onay gerektirdiği için sende. Her maddede "neden" ve "bittiğinde ne açılır" yazıyor.

## 1. Hemen (bu hafta)

1. **PR'ı incele ve birleştir.** `feature/mvp` → `main`. Ekran görüntüleri ve videolar `artifacts/` altında; PR açıklamasında listeli.
2. **Ücretsiz veri hesapları: bağlandı** (28 Aralık 2026, gerçek verilerle denendi):
   - **EUMETSAT**: 10 dakikada bir gerçek bulut (maske + tepe yüksekliği + örtücülük), yalnız Türkiye'nin satırları iner (~18 MB). Bulutun yerdeki gölgesi güneşin yönüne göre hesaplanır, hareketi 0–5 saat ileri taşınır ve hava modeline karışır.
   - **Copernicus Marine**: koyların önündeki deniz berraklığı (100 m bulanıklık, yoksa 300 m, o da yoksa 1 km boşluksuz harita). Günde bir, `clarity` işi.
   - **Copernicus Data Space**: resmî haritanın göremediği dar koylarda Sentinel-2 ile 20 m. Giriş adı kayıt e-postasıdır (`CDSE_USER` ya da `EMAIL`).
   - **CM SAF**: 14–26 Aralık'ın ölçülmüş güneş ışığı indi ve hava modelinin güneş formülü bununla ayarlandı. **Bir daha sipariş ya da e-posta gerekmez:** gece doğrulaması artık zaten 10 dakikada bir inen uydu görüntüsünden kendiliğinden yapılır.
3. **Mevsim ayarı:** yapıldı (2026'nın 88 günü, her aydan). Bulut katmanı verisi ancak 20 Ekim 2026'dan beri yayınlandığı için ilkbahar ve yaz 2027'de `pipeline/tools/fit_sun.py` ile bir kez daha eğitmek iyi olur.

## 2. Altyapı (Ocak 2027, kapalı betadan önce)

4. **VPS kirala**: en az 8 GB RAM (OSRM Türkiye hazırlığı 6 GB kullanıyor, 16 GB rahat), 4 vCPU, 100 GB disk. Hetzner fiyat artışı varsa alternatif. Docker kur, depoyu çek, `infra/osrm/prepare.sh`, `infra/photon/prepare.sh`, `infra/planetiler/build.sh` çalıştır.
5. **Cloudflare hesabı + R2 bucket + API token** → `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`. Veri hattı anahtarı görünce otomatik R2'ye yazar.
6. **Alan adı al** ve `CLEARSPOT_SITE_URL` değerini gir; siteyi Cloudflare Pages'e (`app/dist/app/browser`) bağla. Uygulamanın veri adresini (`app/src/app/core/config.ts` → `dataBaseUrl`, `photonUrl`, `apiBaseUrl`) gerçek HTTPS adreslere çevirmem için adresleri bana ver.
7. **Tüm Türkiye toplu işi** (VPS'te bir kez, sonra aylık): `clearspot static --tiles all`, `travel --tiles all`, `terrain --tiles all`, `climate --tiles all` (10 yıl için `CLEARSPOT_CLIMATE_YEARS=2015,...,2024`). Pilot dışındaki 124 karo için gerekli; süre tahmini ~1 gün. Ardından VPS'e iki cron satırı ekle (`docs/RUNBOOK.md` → Host cron): günlük site yenileme (`scripts/rebuild-site.sh`) ve aylık OSM/harita/rota/arama tazeleme (`scripts/monthly-host.sh`).
8. **API'nin önündeki proxy'yi bildir**: geri bildirim API'si Caddy/Cloudflare arkasında çalışacaksa proxy'nin iç adresini `CLEARSPOT_TRUSTED_PROXIES` olarak `.env`'e yaz; yoksa tüm kullanıcılar tek kişi sayılır ve dakikada 30 istek sınırına birlikte takılırlar. (Harita fontları artık uygulamanın içinde; ayrı font sunucusu gerekmiyor.)

## 3. Mağazalar ve cihazlar (Şubat 2027 kapalı beta)

9. **Google Play Console** hesabı (25 $ tek sefer) ve **imza anahtarı** (`keystore`; parolası sende kalmalı). Kapalı test kanalına `app-release.aab` yükleme.
10. **Apple Developer Program** (99 $/yıl). **iOS derlemesi Mac gerektirir**: Mac'te `cd app && npm ci && npx cap sync ios && npx cap open ios`, Xcode'da imza ve TestFlight.
10b. **iPhone widget'ı** (Mac'te ilk derlemede): kod ve Xcode hedefi hazır (`app/ios/App/SunWidget`), ama bu bilgisayarda Mac olmadığı için hiç derlenmedi. Xcode'da `App` ve `SunWidget` hedeflerinin ikisinde de ekibini seç; `group.app.clearspot` App Group'u otomatik oluşmazsa Signing & Capabilities'ten ekle. Uygulamayı bir kez aç, ev ya da iş yeri kaydet, sonra widget'ı ana ekrana koy.
10c. **"Burada buluşalım" bağlantıları**: alan adı alınınca `app/src/app/core/config.ts` → `siteUrl` gerçek adres olmalı (şu an telefonda `https://clearspot.example`). Bağlantının uygulama yüklü telefonda doğrudan uygulamada açılması için ayrıca Android App Links (`assetlinks.json`) ve iOS Associated Domains gerekir; onlar olmadan web'de açılır.
11. **Firebase projesi** (isteğe bağlı): Android artık uygulama kapalıyken saatte bir kayıtlı yerleri kendisi kontrol ediyor (Background Runner). FCM yalnızca "yeni veri geldi" anında uyandırma için gerekir; `google-services.json` ister.
12. **Gerçek cihazda test**: bildirim izni, Android widget'ı ana ekrana ekleme, başka harita uygulamasından "paylaş/aç" ile konum gönderme, uygulama kapalıyken saatlik kontrol (pil tasarrufu modunda Android bunu geciktirebilir). Yayın derlemesini `CS_DEV` olmadan al: `npx cap sync android` (geliştirme/emülatör derlemesi `CS_DEV=1 npx cap sync android`).

## 4. Hukuk, metin, şirket

13. **Avukat onayı**: KVKK aydınlatma metni, kullanım koşulları (`app/src/legal/*.md`, TR ve EN taslak), sağlık ve "güvenli deniz" ifadeleri kontrolü, OSM ODbL kararı (katsayı tablolarını ODbL ile açık yayımlamak mı, yoksa telefona yalnız sonuç göndermek mi).
14. **Yasal metinlerin diğer 7 dile çevirisi** (şu an bu dillerde İngilizce gösteriliyor) ve **9 dildeki arayüz metinlerinin anadili konuşanlarca okunması** (`app/src/i18n/*.json`).
15. **Şirket ve vergi** (reklam geliri başlayınca): şahıs şirketi, mali müşavir; 18–29 yaş genç girişimci istisnası uygunluğunu kontrol et.

## 5. Sonra (karar senin)

15b. **Günlük Ankara görseli**: veri hattı sürekli çalışırken her sabah 06:00'dan sonra `data/pictures/` klasörüne `ankara-<tarih>.jpg` ve paylaşım metni `.txt` bırakır (elle: `scripts/cs.sh picture`). Paylaşmak sende; hiçbir hesaba bağlı değil. 120 km içinde güneş yoksa o gün görsel çıkmaz.
15c. **Kaç kişi kullanıyor**: `scripts/cs.sh usage` gün gün kişi sayısını ve 1, 7, 30 gün sonra dönenlerin yüzdesini yazar.

16. **Reklam** (senin kararınla ertelendi): AdMob/AdSense hesapları, kişiselleştirilmemiş reklam varsayılanı, rıza akışı.
17. **Pilot kullanıcılar**: Ankara'da 100–300 beta kullanıcısı (Şubat 2027), Muğla kıyısında yaz betası.
18. **Doğruluk yatırımları**: 3–5 gökyüzü kamerası (Raspberry Pi), en çok önerilen noktalar için OpenFOAM CFD rüzgar tabloları, koyların içine birkaç ucuz dalga ölçer (SWAN tabloları Muğla koylarında NASA lazeriyle doğrulandı, `tools/check_shore.py`; lazer kelime kelime saymaya yetmiyor, kesin yüzdeyi ölçer verir).
19. **Sürüm yükseltme**: makinedeki Node 22.21 → 24 olursa Angular 22 ve Capacitor 9'a geçebiliriz (şu an Angular 21 + Capacitor 7).
20. **impeccable**: tasarım denetim kancası kuruldu (`.claude/settings.local.json`). Claude Code'u bu klasörde yeniden açınca etkin olur.
