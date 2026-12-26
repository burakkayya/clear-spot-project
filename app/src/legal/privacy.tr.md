# Gizlilik ve KVKK aydınlatma metni

**Taslak — yayından önce bir avukat tarafından gözden geçirilecektir.**

## Veri sorumlusu
[Şirket unvanı, adres, e-posta — kuruluştan sonra eklenecek]

## Konumunuz telefonunuzdan çıkmaz
- Öneriler telefonunuzda hesaplanır. Sunucularımıza yalnızca bölge (1°×1° karo) dosyası istekleri gelir; konumunuz, rotanız veya kayıtlı yerleriniz gönderilmez.
- Kayıtlı yerler ve planlar yalnızca cihazınızda saklanır. Uygulamayı silmeniz bunları da siler.
- Arama kutusuna yazdığınız metin, yer bulmak için kendi arama sunucumuza (Photon/OpenStreetMap) gönderilir; konumunuz bu isteğe eklenmez ve arama geçmişi tutulmaz.
- Harita ve 3B sahne, ekranda gördüğünüz bölgenin harita parçalarını veri sunucumuzdan bölüm bölüm (PMTiles bayt aralığı istekleriyle) indirir. Bu istekler hangi bölgeye baktığınızı gösterebilir; sunucumuz bu istekler için erişim kaydı tutmaz. Yayına geçtiğimizde dosyalar Cloudflare R2 üzerinden sunulacak ve bu metin o sağlayıcının kayıt politikasıyla güncellenecektir.
- Harita yazı tipleri uygulamanın içindedir; üçüncü taraf bir yazı tipi sunucusuna istek gönderilmez.

## Tek geri bildirim sorusu
"Dünkü öneri doğru muydu?" sorusuna verdiğiniz 👍/👎 yanıtı; tarih, dil ve yaklaşık 1 km'lik bir hücre kimliğiyle **anonim** olarak kaydedilir. Hesap, ad, e-posta, cihaz kimliği veya IP adresi saklanmaz. Amaç tahminlerin isabetini ölçmektir (KVKK m. 5/2-f, meşru menfaat).

## Kullanım sayacı
Uygulama açıldığında günde en çok bir kez sunucumuza yalnızca üç bilgi gider: tarih, ilk açılıştan bu yana geçen gün sayısı ve platform (web, Android, iPhone). Sunucu bunlarla sadece o günün toplamını bir artırır; ad, hesap, cihaz kimliği, IP adresi veya konum kaydedilmez. Amaç, kaç kişinin uygulamayı kullandığını ve geri döndüğünü görmektir. Ayarlar'dan kapatabilirsiniz.

## Ev, iş ve sabah haberi
Kaydettiğiniz ev ve iş yeri yalnızca telefonunuzda durur. Günün en iyi saati, sabah haberi ve ana ekran widget'ı telefonunuzda hesaplanır. "Burada buluşalım" dediğinizde yer ve saat, seçtiğiniz uygulamayla sizin gönderdiğiniz bağlantının içindedir; biz bir kopyasını tutmayız.

## Bildirimler
Bildirimler telefonunuzda, indirilen bölge dosyasından üretilir. Uygulama kapalıyken Android yaklaşık saatte bir kayıtlı yerlerinizin, evinizin ve iş yerinizin bölge dosyalarını indirip kontrol eder; bu isteklere de konumunuz eklenmez. Pazarlama bildirimi gönderilmez.

## Reklam
Şu anda uygulamada reklam yoktur. Reklam eklenirse bu metin güncellenecek ve kişiselleştirilmiş reklam yalnızca ayrı açık rızanızla açılacaktır.

## Haklarınız
KVKK m. 11 kapsamındaki haklarınız için yukarıdaki iletişim adresine başvurabilirsiniz. Anonim geri bildirim kişiyle ilişkilendirilemediği için tek tek silinmesi mümkün değildir.
