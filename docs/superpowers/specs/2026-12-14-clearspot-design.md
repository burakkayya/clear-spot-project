# ClearSpot — Tasarım Belgesi

Tarih: 2026-12-14 · Kaynak plan: "Güneş Bulucu Uygulama: Yol Haritası, Maliyet ve Gelir Modeli" (13 Ara 2026)
Kod adı: **ClearSpot** (ad tek bir sabitten değişir: `app/src/app/core/brand.ts` ve `pipeline/clearspot/brand.py`).

## 1. Amaç ve neden

Uygulama üç soruyu cevaplar:
1. Kışın: "En yakın güneşli ve rüzgardan korunaklı yer nerede?"
2. Yazın: "En yakın berrak, dalgasız deniz nerede?"
3. Her ikisinde: "Oraya vardığımda ne kadar keyifli vakit geçiririm?" (varış anına göre güneş dakikası / deniz durumu)

Fark: gerçek uydu ölçümü + nowcast, varış anına göre hesap, rüzgar konforu, deniz berraklığı, Türkiye kış inversiyonu, gerçek dünyaya sadık low-poly 3D sahne, tamamen ücretsiz.

## 2. Hedefler / hedef olmayanlar / anti-hedefler

**Hedefler (bu çalışma):** Planın tüm modülleri sağlam çekirdekle: veri hattı, nowcast, skor dosyaları, gece doğrulaması, web + Android uygulaması (iOS projesi hazır), harita, öneri motoru, 👍👎, kayıtlı yerler + bildirim, arama, deniz modülü, 3D sahne, yağmur/kar, uzun vadeli plan, SEO web sitesi, 9 dil, yasal metin taslakları.

**Hedef olmayanlar (sonraya):** reklam (kullanıcı kararıyla ertelendi), OpenFOAM CFD, SWAN, derin öğrenme nowcast'i, gökyüzü kameraları, iOS derleme/imza, mağaza kayıtları, Firebase/FCM hesabı, şirket kuruluşu, hukuki onay.

**Anti-hedefler (çalışsa bile başarısızlık sayılır):**
- Konumun telefondan çıkması (sunucuya yalnız bölge dosyası/karo isteği gider).
- "Kesin", "tedavi eder", "yüzmek güvenli", "temiz/güvenli deniz" gibi ifadeler; bakteri/hijyen içeriği.
- Ekranlarda ölçüm/tahmin etiketi, güven uyarısı, açıklama kutusu. "Bilgiler tahminidir" yalnız footer ve kullanım koşullarında.
- Tek geri bildirim dışında soru sormak ("Dünkü öneri doğru muydu? 👍 👎").
- Ücretli API, sözleşme, izin başvurusu gerektiren veri (Open-Meteo, Google Maps API, MGM, Solcast, Türkiye radar, ESA WorldCover, Sağlık Bakanlığı verisi).
- Kayıtlı yer başına günde birden fazla bildirim.
- Kullanıcı başına sunucu hesabı (sunucu yükü kullanıcı sayısından bağımsız kalmalı).

## 3. Kısıtlar

- Aylık işletme 20–40 €: tek küçük VPS + Cloudflare R2 (ücretsiz katman) + statik site.
- Yalnız açık lisanslı veri: ECMWF (CC BY 4.0), EUMETSAT Core L2 + SAF (CC BY 4.0), CM SAF, Copernicus Marine, Sentinel-2, Copernicus DEM, EMODnet, OpenStreetMap (ODbL).
- Güneş tanımı WMO: direkt normal ışınım (DNI) > 120 W/m² → "güneşli".
- Kapsam: **tüm Türkiye, her özellik her noktada** (kullanıcı kararı, 2026-12-14). Ankara (kış) ve Muğla kıyısı (yaz) doğrulama, demo ve ince ayarın yapıldığı pilot bölgelerdir; işleme ve çıktılar Türkiye geneli 1°×1° karolarla yapılır (bkz. §12).
- Diller: en, tr, ru, de, ar (RTL), fr, es, it, zh-Hans. Otomatik seçim **cihaz diline** göre: `navigator.languages` sırasıyla ilk eşleşen birincil alt etiket (`zh*` → zh-Hans); hiçbiri yoksa **en**. Ayarlardan elle değiştirilebilir, kalıcı.
- Platformlar: web + Android burada derlenir ve test edilir; iOS Capacitor projesi oluşturulur, derlemesi Mac'te kullanıcıya kalır.
- Hesaplar: kullanıcıda henüz hiçbir veri hesabı yok. Hesap gerektiren her kaynak, anahtar ortam değişkeniyle gelince otomatik devreye giren bir adaptörle yazılır; anahtar yoksa sistem o katman olmadan çalışmaya devam eder (zarif düşüş).
- 3D sahne: varsayılan low-poly, sınırlı/düşük renk skalası, ama **geometri gerçek dünyayla birebir**: gerçek arazi yüksekliği, gerçek bina izleri/yükseklikleri, yollar, kıyı çizgisi, su, park/orman/kum alanları, gerçek güneş konumu ve gölgeler.
- Makine: Windows, 16 GB RAM (Docker 7,7 GB), disk 50 GB boş. OSRM ve Photon **tüm Türkiye** ile kurulacak; OSRM bellek yetmezse pilot bölgelere düşülür ve raporlanır.
- Git: `https://github.com/burakkayya/clear-spot-project.git`. İlk iskelet commit'i `main`, geliştirme `feature/mvp` dalında, sonunda PR.

## 4. Yaklaşımlar

| Yaklaşım | Artı | Eksi | Karar |
|---|---|---|---|
| **A. Python veri hattı + Angular/Capacitor uygulama + Angular SSR prerender site (seçilen)** | Plandaki yığınla birebir; pysteps/eumdac/copernicusmarine/xarray yalnız Python'da; aynı 3D bileşen web ve uygulamada | İki dil (Python + TS) | Seçildi |
| B. Node/TS her yerde | Tek dil | Uydu/meteoroloji kütüphaneleri yok, nowcast sıfırdan | Elendi |
| C. Ayrı statik site üretici (Astro/Jinja) | Basit SEO sayfaları | 3D bileşen ve öneri motoru iki kere yazılır; plana aykırı | Elendi |

Ek kararlar: geri bildirim için Cloudflare Worker yerine VPS'te FastAPI (tek sunucu ortamı); harita ve 3D sahne aynı vektör karolarından beslenir (Planetiler → PMTiles).

## 5. Depo yapısı

```
clear-spot-project/
  pipeline/                 Python 3.10 paket "clearspot"
    clearspot/
      brand.py, config.py   bölgeler, ızgaralar, yollar, ortam değişkenleri
      sun/                  güneş konumu (pvlib), açık gök DNI, WMO eşiği
      terrain/              DEM indirme/okuma, ufuk profili (72 × 5°)
      sources/              ecmwf, eumetsat_fci, hsaf, cmsaf_sarah, cmems, sentinel2, emodnet, osm
      nowcast/              optik akış + olasılıklı ensemble, paralaks, ince sirrus, NWP birleştirme
      scoring/              sun, wind (kalkan), comfort, precip, sea (dalga sınıfı, berraklık, köpük), night
      candidates/           OSM'den aday noktalar (park, seyir tepesi, piknik, plaj/koy), koy yönü/açıklığı
      routing/              OSRM tablo üretimi (ızgara hücresi → aday nokta)
      climate/              iklim istatistiği + esneklik skoru
      verify/               tahmin arşivi, SARAH-3 karşılaştırma, metrikler, geriye dönük test
      export/               skor dosyası şeması ve yazıcı (gzip JSON), manifest
      publish/              yerel klasör veya R2 (S3 API)
      api/                  FastAPI: POST /v1/feedback, GET /health
      scheduler.py, cli.py  `clearspot live|model|static|verify|backtest|serve`
    tests/
  packages/engine/          Çerçevesiz TypeScript: öneri motoru, zaman/ufuk/konfor hesapları, şema tipleri (vitest)
  app/                      Angular (standalone + signals) + Capacitor (android, ios) + SSR prerender
  infra/                    docker-compose, Caddy, OSRM/Photon/Planetiler hazırlık betikleri, cron
  docs/                     tasarım, plan, yasal taslaklar, KALAN-ISLER.md, DESIGN.md/PRODUCT.md (impeccable)
```

## 6. Veri hattı (pipeline)

### 6.1 Bölgeler ve ızgara
- `ankara`: bbox 32.30–33.30 E, 39.55–40.25 N. `mugla`: bbox 27.20–29.40 E, 36.45–37.45 N. Ek 30 km tampon (yol süresi kaynakları için).
- Skor ızgarası 0,02° (~2 km) — FCI L2 çözünürlüğüyle uyumlu. Zaman adımı nowcast için 15 dk (0–5 sa), model için saatlik enterpolasyon (3 saatlik kaynaktan), sonrası günlük.

### 6.2 Kaynaklar (adaptör → ortak xarray sözleşmesi)
| Kaynak | Erişim | Hesap | Kullanım |
|---|---|---|---|
| ECMWF IFS oper + AIFS + ENS (enfo) + dalga | AWS açık aynası `ecmwf-forecasts` (index ile bayt aralığı; istek hızı sınırlı → yeniden deneme + bekleme). `data.ecmwf.int` bu ağdan erişilemiyor | Yok | tcc/lcc/mcc/hcc, ssrd, 2t, 10u/10v, tp, sf/ptype, swh/mwd/mwp/pp1d, ENS olasılıkları |
| EUMETSAT MTG FCI L2 CLM, CTTH, OCA, AMV | `eumdac` + Data Tailor (Türkiye kesiti) | `EUMETSAT_KEY/SECRET` | Anlık bulut, nowcast, paralaks, sirrus |
| H SAF H40B | EUMETSAT/H SAF | aynı / `HSAF_*` | 0–2 sa yağış |
| CM SAF SARAH-3 SDU | CM SAF sipariş/FTP | `CMSAF_*` | Gece doğrulaması, iklim istatistiği |
| Copernicus Marine | `copernicusmarine` | `CMEMS_USER/PASS` | Koy dalgası yedeği, bulanıklık/şeffaflık |
| Sentinel-2 (+ACOLITE) | Copernicus Data Space | `CDSE_*` | 10–20 m berraklık (adaptör + arayüz; ACOLITE çalıştırma sunucuda) |
| Copernicus DEM GLO-30 | AWS açık veri | Yok | Arazi ufku, 3D arazi |
| EMODnet batimetri | WCS | Yok | Deniz tabanı |
| OpenStreetMap | Geofabrik Türkiye PBF (~0,66 GB) | Yok | Adaylar, binalar, yollar, OSRM, Photon, karolar |

Anahtar yoksa ilgili katman `disabled` olarak manifest'e yazılır; skorlar mevcut katmanlarla hesaplanır.

### 6.3 Güneş olasılığı
- Açık gök DNI: pvlib Ineichen (Linke bulanıklığı aylık klimatoloji). Bulut geçirgenliği: model için katman bulutlarından (`tcc`, `lcc/mcc/hcc` ağırlıklı) ya da `ssrd` ile kalibre; FCI için bulut maskesi + optik kalınlık.
- `P(sunny)` = P(DNI_cs × geçirgenlik > 120 W/m²) ve güneş yüksekliği > arazi ufku (nokta bazında).
- İnce sirrus: bulut tepe fazı buz ve COT < 3,6 → güneşli sayılır (eşik konfigürasyonda).
- Paralaks: CTTH yüksekliği + uydu bakış açısıyla bulut gerçek konumu; güneş azimut/yüksekliğiyle gölge izdüşümü.
- Nowcast: pysteps optik akış (Lucas–Kanade) + FCI AMV ile kontrol; stokastik ensemble (20 üye) → olasılık; FCI veri gecikmesi (15–25 dk) "şimdi"ye ileri taşınır.
- Birleştirme: ufka göre ağırlık w(t) (0–1 sa nowcast ağırlıklı, 5 sa+ model), bölge bazında doğrulama ile ayarlanabilir konfig.
- FCI anahtarı yoksa 0–5 sa kısmı model enterpolasyonu ile doldurulur ve güven buna göre düşer.

### 6.4 Rüzgar, konfor, yağış, gece
- Rüzgar kalkanı (kaba, CFD öncesi): her aday için 12 yön; rüzgarın geldiği yönde 30–200 m içindeki bina/arazi engelinin yükseklik/mesafe oranından katsayı 0–0,8. Arayüzü CFD tablosunu ileride doğrudan kabul edecek şekilde (`shelter[12]`).
- Yerel rüzgar = ECMWF 10 m rüzgar × (1 − kalkan[yön]) × 1,5 m yükseklik düzeltmesi.
- Hissedilen konfor: UTCI benzeri basitleştirilmiş formül (sıcaklık, yerel rüzgar, güneş ışınımı bonusu) → °C ve 5 sınıf.
- Yağış: ECMWF `tp` + yağış tipi (yağmur/kar); H40B varsa 0–2 sa nowcast. Dolu yok.
- Yol güvenliği: hedefe giden yükseklik profilinde 2t ≤ 1 °C ve son 12 sa yağış → buzlanma bayrağı; öneri düşer.
- Gece/yıldız modu: düşük bulut + ay evresi + şehir ışığından uzaklık vekili (OSM kentsel alan yoğunluğu).

### 6.5 Deniz modülü
- Adaylar: Muğla kıyısında OSM `natural=beach`, `leisure=beach_resort` ve koylar; her biri için kıyı normali (deniz yönü), 8 yönde açıklık (fetch tabanlı 0–1), dip tipi (OSM `surface`: sand/pebble/rock; yoksa varsayılan).
- Koy dalgası: açık deniz Hs (ECMWF dalga; CMEMS varsa onu) × açıklık[mwd]; rüzgar dalgası ve swell ayrı tutulur (pp1d/mwp ile karakter). Sınıflar: Çarşaf 0–0,1 · Çok sakin 0,1–0,3 · Hafif dalgalı 0,3–0,5 · Dalgalı 0,5–1,25 · Çok dalgalı >1,25 (listeden düşer).
- Berraklık skoru 0–100: taban (Sentinel-2/CMEMS bulanıklığı varsa ölçüm, yoksa dip tipine göre önsel) − dip kalkması cezası (Hs ile dip tipi eşiği) − yağış/dere taşıntısı cezası (son 72 sa yağış × dere ağzı yakınlığı) − klorofil cezası.
- Köpük: kırılma (Hs > 0,5) × kıyıya esen rüzgar × klorofil.
- Kullanıcıya tek satır: "Berrak · dalga 0,2 m · köpük beklenmiyor".

### 6.6 Yol süresi
- OSRM (Türkiye, araba profili) ile ayda bir tablo: kaynak = bölge + tampon ızgara hücreleri (~2 km), hedef = adaylar; dakika (uint16). Saat dilimi katsayısı (zirve 1,3; gece 0,9) ve ±%20 aralık. Tablo dışı nokta için kuş uçuşu × 1,4 / 45 km/sa yedeği.
- "Git" → Google/Apple Haritalar derin bağlantısı (API değil).

### 6.7 Çıktı dosyaları (R2 veya yerel `data/out`)
```
v1/regions.json                                 bölge listesi, bbox, sürümler
v1/{region}/static/spots.json.gz                aylık: adaylar (id, ad çok dilli, konum, tür, ufuk[72], kalkan[12], deniz özellikleri)
v1/{region}/static/travel.bin.gz                aylık: ızgara→aday süre tablosu (+ json başlık)
v1/{region}/live/latest.json.gz                 10 dk: üretim zamanı, katman durumu, aday zaman serileri, P(sunny) ızgarası (uint8 base64)
v1/{region}/live/manifest.json                  sürüm/etag (telefon önce bunu okur)
v1/{region}/model/days.json.gz                  6 saatte bir: yarın blokları, 2–15 gün olasılık/eğilim
v1/{region}/climate/climate.json.gz             aylık iklim istatistiği + esneklik
v1/verify/metrics.json                          gece: ufuk bazında isabet, Brier, yanlış alarm, şehir 7 gün %
tiles/turkey.pmtiles                            OpenMapTiles şeması (Planetiler, Türkiye)
tiles/terrain-{region}.pmtiles                  terrain-RGB (Copernicus DEM)
```
Şema `packages/engine/src/schema.ts` ve `pipeline/clearspot/export/schema.py` içinde eşlenir; şema sürümü alanı zorunlu, sözleşme testleri iki tarafta aynı örnek dosyayı doğrular.

### 6.8 Doğrulama
- Her yayınlanan tahmin (hücre × öncülük süresi) Parquet arşivine yazılır.
- Gece işi: SARAH-3 SDU (~2 gün gecikme) ile 0–1/1–3/3–5 sa isabet oranı, Brier, yanlış alarm; şehir bazında son 7 gün. Yayın kapısı: 0–3 sa yanlış alarm ≤ %15 (konfigürasyonda hedef).
- `clearspot backtest --from --to`: geçmiş ECMWF (AWS arşivi) + SARAH-3 ile geriye dönük test; SARAH-3 anahtarı gelene kadar sentetik veriyle test edilir.
- 👍👎 cevapları ikinci kaynak olarak metriklere eklenir (ayrı sütun).

### 6.9 Zamanlama ve API
- Zamanlayıcı servisi: 10 dk canlı; ECMWF çalıştırmaları gelince model; gece doğrulama; aylık statik (aday, ufuk, kalkan, OSRM tablosu, iklim); günlük site yeniden üretimi.
- FastAPI: `POST /v1/feedback` {cell (1 km ızgara kimliği), spot_id?, verdict, date, lang} → SQLite; IP saklanmaz; bellek içi hız sınırı. `GET /health`.
- Photon kendi sunucumuzda; uygulama arama metnini Photon'a gönderir, konum önyargısı (bias) gönderilmez.

## 7. Uygulama (app + packages/engine)

### 7.1 Teknoloji
Angular (güncel kararlı, standalone, signals) + Capacitor (android, ios) + MapLibre GL JS + pmtiles + three.js. SSR yalnız prerender için (site sayfaları). Çalışma anı i18n: hafif, sinyal tabanlı kendi servisimiz (`t(key, params)`, `Intl.PluralRules`, `Intl.DateTimeFormat/NumberFormat`), sözlükler `app/src/assets/i18n/{lang}.json`; Arapça için `<html dir="rtl">` ve mantıksal CSS özellikleri.

### 7.2 Ekranlar
- **Şimdi (ana ekran):** mod (Güneş / Deniz / Gece) mevsime ve bölgeye göre otomatik, elle değişir. En iyi öneri + 2 alternatif: yer adı, varış süresi aralığı, güneş penceresi ("11:15–13:30", 15 dk'ya yuvarlı), olasılık %, konfor satırı; deniz modunda tek satır özet. "Git" düğmesi.
- **Harita:** MapLibre + PMTiles, adaylar skora göre renkli, P(sunny) katmanı, dokununca detay.
- **Yer detayı:** 3D sahne, 0–5 sa zaman çizelgesi, yarın blokları (sabah/öğle/öğleden sonra + %), 2–3 gün %, 4–15 gün eğilim; şeffaflık rozeti (metrik varsa).
- **Arama:** Photon otomatik tamamlama; haritada uzun basıp iğne; Android paylaş hedefi (geo: / maps URL). Her nokta için ızgaradan tahmin + 3D sahne.
- **Kayıtlı yerler ve planlar:** kafe/koy/park/bölge kaydı; tarihli plan (bölge + tarih) → 7 gün eğilim, 3 gün olasılık, 1 gün saat blokları, o sabah koy.
- **Geri bildirim:** bir sonraki açılışta tek soru "Dünkü öneri doğru muydu? 👍 👎".
- **Ayarlar:** dil, bildirimler, kalite profili (3D), Veri kaynakları ekranı (zorunlu atıflar), Kullanım koşulları, Gizlilik/KVKK aydınlatma metni.
- **Footer:** "Bilgiler tahminidir" (yalnız burada + koşullarda).

### 7.3 Öneri motoru (`packages/engine`, saf TS, birim testli)
Girdi: statik adaylar + canlı dosya + kullanıcı konumu (yalnız cihazda) + şimdi + mod + kalış süresi (varsayılan 90 dk).
1. Kullanıcının ızgara hücresi → tablo süresi × saat katsayısı (yoksa yedek formül) → varış zamanı.
2. [varış, varış+kalış] aralığında güneş dakikası: P(sunny) serisi × (güneş yüksekliği > ufuk[azimut]) × gün batımı sınırı.
3. "En az X dk güneş" olasılığı (ensemble yüzdeliklerinden; yoksa bağımsızlık varsayımı).
4. Konfor, yağış, buzlanma filtresi; deniz modunda dalga sınıfı/berraklık/köpük.
5. Skor ve sıralama; açıklama metni anahtarları (dil bağımsız).

### 7.4 Bildirimler
Capacitor Local Notifications + Android arka plan görevi (açılışta ve periyodik): kayıtlı yerleri cihazda hesaplar, durum değişince ve yer başına günde en fazla 1 bildirim. FCM sessiz itme kodu yapılandırma bayrağıyla kapalı (Firebase projesi kullanıcı işi). Android ana ekran widget'ı ("şu an en yakın güneş: 18 dk") son öncelik.

### 7.5 3D sahne
- Veri: aynı vektör karolar (z14, OpenMapTiles: building + render_height, transportation, water, landcover/landuse, park) + terrain-RGB karolar; denizde EMODnet derinlik ızgarası (adayın statik verisinde). Sunucuda sahneye özel dosya üretilmez; telefon 500 m çaplı alanı anında kurar.
- Gerçeklik: arazi DEM'den (30 m → yumuşatılmış üçgen ağ), binalar gerçek iz + yükseklik (yoksa kat × 3,2 m, o da yoksa türe göre varsayılan), yollar ve kıyı gerçek çizgilerden, ağaçlar orman/park poligonlarında koordinattan tohumlanmış deterministik dağılım (OSM tekil ağaç verisi varsa o).
- Stil: flat-shaded low-poly, 8–10 renkli sınırlı palet (DESIGN.md'de tanımlı), gerçek güneş konumundan yönlü ışık + gölge.
- Canlı: Gerstner dalga katmanları (swell + rüzgar dalgası, veri parametreli), Beer–Lambert ile berraklığa göre dip görünürlüğü, köpük, yağmur/kar parçacıkları + ıslak zemin, rüzgar parçacık izleri, nowcast bulut gölgeleri (en son).
- Kalite profilleri (düşük/orta/yüksek; cihaz belleği ve GPU'ya göre), WebGL yoksa 2D düşüş (harita + güneş yayı).

### 7.6 Web sitesi
Aynı Angular uygulaması, prerender ile: `/{lang}/` tanıtım, `/{lang}/ankara` ("Ankara'da bugün güneş nerede"), `/{lang}/mugla/koylar` ("Muğla'da bugün en berrak koylar"), iklim sayfaları ("Temmuzda en berrak koylar"). Derleme anında son skor dosyasından metin, istemcide tazeleme. `sitemap.xml` + `hreflang`. Statik barındırma (Cloudflare). Reklam yok (ertelendi).

### 7.7 Görsel yön
"Sıcak ve sakin": krem zemin, güneş sarısı + deniz turkuazı vurgu, serif başlıklar. impeccable ile PRODUCT.md/DESIGN.md kurulur, ekranlar impeccable kalite tabanına göre üretilip denetlenir (audit/polish).

## 8. Yasal ve gizlilik
- Veri kaynakları ekranı: "Contains modified EUMETSAT Meteosat data 2027", ECMWF CC BY 4.0, "Generated using E.U. Copernicus Marine Service Information", Copernicus DEM ve Sentinel atfı, EMODnet, "© OpenStreetMap contributors".
- KVKK: konum cihazda; geri bildirim anonim + 1 km ızgara; aydınlatma metni taslağı; pazarlama bildirimi yok.
- ODbL: OSM'den türetilen katsayı tabloları telefona indiği için ODbL ile açık yayımlanacak şekilde ayrı dosyada tutulur (hukuki teyit kullanıcı işi).
- Kullanım koşulları: "tahmindir, garanti değildir", sürüş güvenliği uyarısı. Yasal metinler TR + EN; diğer dillerde EN metni gösterilir (çeviri ve avukat onayı kullanıcı işi).

## 9. Test ve teslim
- pipeline: pytest (sentetik ızgaralarla birim; `-m network` ile gerçek ECMWF/DEM/OSM entegrasyon).
- engine: vitest. app: bileşen testleri + Playwright uçtan uca (9 dil, RTL, ana akışlar).
- Android: Gradle ile APK, emülatörde çalıştırma.
- Teslim: ekran görüntüleri (web + Android, birkaç dil), tüm akışı gösteren video (Playwright kaydı + emülatör kaydı), `feature/mvp` → `main` PR, `docs/KALAN-ISLER.md`.

## 12. İnceleme sonrası kararlar (önceki bölümlerle çelişirse bu bölüm geçerlidir)

### 12.1 Tüm Türkiye, karolu işleme (kullanıcı kararı)
- Türkiye bbox 25,60–44,90 E, 35,75–42,15 N; 1°×1° karo kimliği `t{lat}_{lon}` (güneybatı köşe, ör. `t39_32`). Skor ızgarası 0,02°.
- Çıktılar karo başına: `v1/live/{tile}.json.gz` (10 dk), `v1/static/{tile}/spots.json.gz` + `travel.bin.gz` (aylık), `v1/model/{tile}.json.gz`, `v1/climate/{tile}.json.gz`. `v1/index.json` karo listesini, sürümleri ve katman durumunu tutar. Telefon yalnız bulunduğu ve baktığı karoları (+ komşular) indirir; sunucu kullanıcıyı bilmez.
- Aday noktalar tüm Türkiye OSM'den (adlı parklar, seyir noktaları, piknik alanları, zirveler, plajlar/koylar); karo başına en çok ~2000, kaliteye göre seçilir.
- Rüzgar kalkanı, arazi ufku: tüm adaylar için (Copernicus DEM GLO-30 Türkiye + OSM binalar).
- Yol süresi: OSRM Türkiye. Karo başına kaynak ızgarası 0,05° (~5 km), aday başına 90 dk'ya kadar süreler (uint8, 1 dk çözünürlük; 255 = erişilemez). Önce pilot karolar, sonra tüm Türkiye toplu işi. Tablo dışı noktada kuş uçuşu yedeği.
- 3D sahne ve harita: Türkiye geneli PMTiles (Planetiler) + Türkiye terrain-RGB (z0–12).
- Model verisi ECMWF ile tüm Türkiye; FCI/H SAF anahtar gelince Türkiye kesiti.

### 12.2 Koylar (kullanıcı kararı: "Hepsi eşit")
Tekneyle veya yürüyerek ulaşılan koylar da sıralamaya eşit girer. Ulaşım türü (`car`, `walk`, `boat`) etiket olarak gösterilir. Yol süresi en yakın araç erişim noktasına göre hesaplanır, yürüyüş payı (4,5 km/sa) eklenir; `boat` koylarda süre "tekneyle" etiketiyle gösterilir.

### 12.3 Sıralama hedefi (benim kararım)
"En iyi vakit": skor = beklenen keyifli dakika (kalış penceresinde güneşli + konforlu dakika; deniz modunda berraklık × dalga sınıfı ağırlığı) − yol süresi cezası (dakika × 0,35, ağırlık konfigürasyonda). Başlıkta "en yakın güneş X dk" yine gösterilir: eşiği geçen en yakın yer. Ana kart en yüksek skorlu yerdir; eşit skorda yakın olan önde.

### 12.4 Kış inversiyonu (benim kararım)
ECMWF basınç seviyeleri (1000/925/850/700 hPa sıcaklık, nem) + `lcc` ile inversiyon tabanı/tepesi yüksekliği hücre bazında tahmin edilir; tepe noktası yüksekliği (DEM) > bulut/sis tepesi + 50 m olan aday "sisin üstünde" sayılır. FCI CTTH anahtar gelince bulut tepe yüksekliği doğrudan kullanılır. "Sisin üstüne çık" önerisi ana kartta ayrı satır olarak çıkar.

### 12.5 İklim ve esneklik (benim kararım)
Veri listesi kapalı değildir; açık lisanslı ve hesapsız kaynak eklenebilir. ESA WorldCover yalnız reklam/tanıtımda ön onay şartı yüzünden dışarıda. İklim istatistiği için **ERA5 (AWS açık verisi, hesapsız, Copernicus lisansı, atıflı)**: aylık güneşli saat oranı (bulut örtüsünden), dalga sınıfı sıklığı. SARAH-3 gelince güneş istatistiği onunla değiştirilir. **Esneklik skoru:** bir bölgede (aday yarıçapı 25 km) belirli ayın günlerinin yüzde kaçında en az bir koyun "Çok sakin" veya daha iyi sınıfta olduğu (kış modunda: en az bir adayın ≥ 3 sa güneş aldığı).

### 12.6 Yayın kapısı (benim kararım)
≤ %15 yanlış alarm (0–3 sa) bir lansman ölçütüdür, çalışma anında yayını durdurmaz. `metrics.json` metrik yoksa `status: "pending"` yazar; uygulamada şeffaflık rozeti yalnız metrik varken görünür.

### 12.7 Dağıtım (benim kararım)
Bu çalışma yerel yığınla biter: bu makine + Docker + Android emülatörü; VPS/R2/alan adı/Cloudflare hesabı yok. Altyapı tek komutla dağıtılabilir hazırlanır; site temel adresi `CLEARSPOT_SITE_URL` ortam değişkeni (varsayılan `https://clearspot.example`).

### 12.8 Önceliklendirme (benim kararım; süre yetmezse sondan kesilir)
1. Veri hattı çekirdeği (ECMWF, güneş, skor, karolar, yayın) 2. Öneri motoru 3. Uygulama: harita, öneri, yer detayı, arama, kayıtlı yerler, 👍👎, ayarlar, 9 dil 4. Deniz modülü 5. 3D sahne (geometri + güneş + dalga) 6. Yol süresi tabloları (OSRM) ve Photon 7. Doğrulama/backtest 8. Site sayfaları 9. Yağmur/kar ve rüzgar parçacıkları 10. Bildirimler ve plan takibi 11. Gece modu 12. Bulut gölgeleri, Android widget.

### 12.9 Ürün ve ses (kullanıcı kararları)
- Kullanıcılar (öncelik sırasıyla): şehirli çalışan, tatilci ve aileler, açık hava meraklısı, yabancı turist.
- Ses: neşeli, esprili, "sen" dili (de "du", fr "tu", es "tú", it "tu", ru "ты", zh "你", ar cinsiyetsiz hitap).
- İlk ekran: **harita + çevredeki yerler**; güneşli/berrak yerler renkli işaretlerle, alt kartta en iyi öneri ve "Git".
- Kaçınılacaklar: hava durumu uygulaması gibi sayı/grafik yığını; turizm/rezervasyon sitesi kalabalığı; soğuk teknik araç görünümü.

## 10. Kurucuya kalan kararlar (builder'a bırakılanlar)
Kütüphane sürümleri, dosya içi düzen, eşiklerin başlangıç değerleri (konfigürasyonda), test kapsamı ayrıntısı, ekran düzeni ayrıntıları (impeccable süreciyle).

## 11. Benim verdiğim kararlar (kullanıcı kontrol edebilir)
Python veri hattı; FastAPI geri bildirim; gzip JSON skor dosyaları; harita ve 3D sahne için ortak Planetiler/PMTiles karoları; ağaçların orman/park içinde deterministik dağıtımı; yasal metinler TR+EN; `data.ecmwf.int` yerine AWS aynası; pilot kıyı = Muğla il kıyısı.
