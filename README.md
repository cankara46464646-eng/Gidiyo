# Gidiyo

Teklif usulü şehir içi yolculuk, taksi ve kurye platformu. Yolcu fiyatı görür, teklifini verir, yakındaki sürücü kabul eder, ödeme doğrudan sürücüye yapılır. Sürücüler günlük ya da haftalık paket alır, yolculuk başına komisyon yoktur.

| Bölüm | Klasör | Nerede çalışır |
|---|---|---|
| Gidiyo (yolcu) | `yolcu/` | iPhone, Android, web |
| Gidiyo Sürücü | `surucu/` | iPhone, Android, web |
| Yönetim paneli | `yonetim/` | web |
| Canlı takip sayfası | `takip/` | web (paylaşılan bağlantı) |
| Tanıtım sitesi ve sözleşmeler | `index.html`, `ana/`, `yasal/` | web |
| Deneme (Firebase olmadan hepsi bir arada) | `deneme/` | web |
| Sunucu | `functions/` | Firebase Cloud Functions |

### Öne çıkanlar
- **Taksi (taksimetreli)**: yolcu pazarlık yapmaz; belediye tarifesine göre tahmini aralık görür (varsayılan Kahramanmaraş: açılış 45 ₺, km 45 ₺, indi-bindi 135 ₺), nakit ya da taksideki POS ile kartla öder. Yolculuk sonunda taksici taksimetre tutarını girer, yolcu aynı tutarı görür. Taksici başvurusunda taksi çalışma ruhsatı / şoför kartı istenir; paketlerin ayrı "taksi sürücüsü fiyatı" var (varsayılan günlük 99 ₺, haftalık 499 ₺). Tarife ve fiyatlar yönetim panelinden değişir.
- **Yolcu**: “Nereye?” araması, Ev/İş ve son gidilen yerler kısayolları, araç listesinde her sınıf için yakındaki aracın süresi ve tahmini varış saati, teklif artırma/azaltma, nakit ya da IBAN, şimdi ya da planlı yolculuk, şehir içi kurye.
- **Yolculuk sırasında**: haritada alış noktası etiketi (en yakın aracın süresi), arama dalgası, sürücüyle uygulama içi mesajlaşma (hazır mesajlar, okunmamış rozeti, bildirim), Güvenlik merkezi (canlı konum paylaşma, 112, destek), yolculuk kodu.
- **Puanlama**: yolcu sürücüyü yıldız + beğeni etiketleri + yorumla, sürücü de yolcuyu yıldız + etiketle puanlar.
- **Sürücü**: Meşgul/Müsait anahtarı, uzaklık süresiyle talep kartları, haritada talep fiyatları, yol tarifi, performans göstergeleri (puan, tamamlama oranı), son 7 günün kazanç grafiği.
- **Araç görselleri**: `shared/arac-gorselleri.js` dosyasına eklenen görseller listede (yandan) ve haritada (üstten) kullanılır; eklenmeyen sınıf için simge görünür.

## Hızlı deneme

```bash
npm install
npm run dev
```

`http://localhost:5173/deneme/index.html` adresini aç. `.env` dosyası yoksa her şey **deneme modunda** çalışır: SMS gitmez (kod ekranda görünür), deneme sürücüleri şehirde dolaşır ve talepleri kabul eder, yönetim paneli canlı veriyle dolar. Veriler tarayıcıda saklanır, "Denemeyi sıfırla" ile temizlenir.

Sunucu kuralları testleri: `npm test`

## Gerçek kurulum

### 1. Firebase projesi
1. [console.firebase.google.com](https://console.firebase.google.com) → proje oluştur (ör. `gidiyo`), **Blaze** (kullandıkça öde) planına geç. Cloud Functions ve SMS için gerekli.
2. **Authentication**: başlat. Giriş SMS koduyla sunucuda yapıldığı için ayrıca yöntem açmana gerek yok.
3. **Firestore** (bölge: `europe-west1` ya da `eur3`) ve **Storage** oluştur.
4. Proje ayarları → **Web uygulaması ekle** → ayarları `.env` dosyasına yaz (`.env.ornek` dosyasını kopyala).
5. Proje ayarları → **iOS uygulaması ekle** (paket kimliği `com.gidiyo.app` ve `com.gidiyo.surucu`, iki ayrı) → `GoogleService-Info.plist` dosyalarını indir.
6. Proje ayarları → **Android uygulaması ekle** (aynı iki kimlik) → `google-services.json` dosyalarını indir.
7. Cloud Messaging → Apple uygulama yapılandırması → **APNs kimlik doğrulama anahtarı** (.p8) yükle. Apple Developer → Keys bölümünden "Apple Push Notifications service" anahtarı oluşturulur.
8. Google Cloud konsolu → IAM → `PROJE@appspot.gserviceaccount.com` ve Cloud Functions hizmet hesabına **Service Account Token Creator** rolü ver (SMS ile girişte oturum anahtarı üretmek için).

### 2. Google Maps
Google Cloud konsolunda şu API’leri aç: **Maps JavaScript API**, **Places API (New)**, **Geocoding API**, **Routes API**.
- Uygulama anahtarı (`VITE_GMAPS_KEY`): yalnızca Maps JavaScript, Places ve Geocoding API’lerine kısıtla, günlük kota koy.
- Site anahtarı (`VITE_GMAPS_KEY_WEB`): site adresine (ör. `gidiyo.web.app/*`) kısıtla.
- Sunucu anahtarı (`MAPS_SERVER_KEY`): yalnızca Routes API’ye kısıtla. Bu anahtar telefona gitmez.

Anahtar yoksa uygulamalar yedek haritayla çalışır.

### 3. Sunucu gizli ayarları
```bash
npm i -g firebase-tools
firebase login
firebase use --add            # projeyi seç
firebase functions:secrets:set NETGSM_USER
firebase functions:secrets:set NETGSM_PASS
firebase functions:secrets:set MAPS_SERVER_KEY
firebase functions:secrets:set IYZICO_API_KEY
firebase functions:secrets:set IYZICO_SECRET_KEY
```
`functions/.env` dosyasında (git’e girmez) şu değerler değiştirilebilir:

| Ayar | Varsayılan | Açıklama |
|---|---|---|
| `NETGSM_HEADER` | `GEZION` | Netgsm’de onaylı SMS başlığı |
| `IYZICO_BASE_URL` | `https://sandbox-api.iyzipay.com` | Canlıya geçince `https://api.iyzipay.com` |
| `WEB_URL` | `https://PROJE.web.app` | Takip bağlantıları ve ödeme dönüşü için site adresi |
| `TEST_TEL`, `TEST_KOD` | boş | App Store incelemesi için sabit kodlu deneme numarası (ör. `5550000000` / `123456`) |

### 4. Yayına alma
```bash
npm run deploy       # site + sunucu + veritabanı kuralları + dizinler
```
Ya da GitHub’da **Actions → Firebase yayını → Run workflow**.

### 5. Yönetici ekleme
Yetki verilecek kişi önce yönetim paneline telefonuyla bir kez giriş yapar, sonra:
```bash
cd functions
GOOGLE_APPLICATION_CREDENTIALS=hizmet-hesabi.json node scripts/yonetici-yap.mjs 05xx xxx xx xx
```
Kişi çıkış yapıp tekrar girince panel açılır.

## Telefon uygulamaları

İki uygulama tek kod tabanından çıkar. Telefon projeleri `native/yolcu` ve `native/surucu` klasörlerindedir.

```bash
npm run native:yolcu     # derle, telefon projesine aktar, ayarları uygula
npm run native:surucu
npx cap open ios         # APP=surucu npx cap open ios ile sürücü projesi açılır
```
`scripts/native-ayarla.mjs` her seferinde şunları uygular: konum ve bildirim izin metinleri, sürücüde arka planda konum (yol tarifi için başka uygulamaya geçince de konum gider), ödeme dönüşü bağlantısı `gidiyosurucu://`, yalnızca iPhone ve dikey ekran, Firebase dosyası bağlantısı, Android bildirim ikonu, imzalama.

İkonlar ve açılış ekranı `resources/yolcu` ve `resources/surucu` klasörlerinden üretilir: `npm run ikonlar`.

### GitHub Actions ile derleme
Üç iş akışı vardır, hepsi **yalnızca elle** başlatılır:
- **iPhone**: uygulama ve sürüm seçilir. "TestFlight’a gönder" işaretlenmezse yalnızca .ipa üretilir. Derleme numarası iş akışı sayısıdır, özette yazar.
- **Android**: Google Play için imzalı .aab üretir, hiçbir yere yüklemez.
- **Firebase yayını**: site, sunucu ya da kurallar.

Gerekli gizli ayarlar (Settings → Secrets and variables → Actions):

| Gizli ayar | Ne |
|---|---|
| `VITE_FB_API_KEY`, `VITE_FB_AUTH_DOMAIN`, `VITE_FB_PROJECT_ID`, `VITE_FB_STORAGE_BUCKET`, `VITE_FB_SENDER_ID`, `VITE_FB_APP_ID` | Firebase web ayarları |
| `VITE_GMAPS_KEY`, `VITE_GMAPS_KEY_WEB`, `VITE_WEB_URL` | Harita anahtarları, site adresi |
| `GOOGLE_SERVICE_INFO_YOLCU`, `GOOGLE_SERVICE_INFO_SURUCU` | `GoogleService-Info.plist` dosyaları, base64 |
| `GOOGLE_SERVICES_JSON_YOLCU`, `GOOGLE_SERVICES_JSON_SURUCU` | `google-services.json` dosyaları, base64 |
| `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` | Apple ekip kimliği ve App Store Connect API anahtarı (.p8, base64, “Admin” ya da “App Manager” rolü) |
| `ANDROID_KEYSTORE`, `ANDROID_KEYSTORE_SIFRE`, `ANDROID_ANAHTAR`, `ANDROID_ANAHTAR_SIFRE` | Play imza anahtarı (base64) ve şifreleri |
| `FIREBASE_SERVICE_ACCOUNT` | Firebase yayını için hizmet hesabı JSON’u |

Base64 almak için: `base64 -i GoogleService-Info.plist | pbcopy` (Mac) ya da `base64 -w0 dosya` (Linux).

App Store Connect’te iki uygulama kaydı önceden açılmalı: **Gidiyo** (`com.gidiyo.app`) ve **Gidiyo Sürücü** (`com.gidiyo.surucu`).

### Mağaza incelemesi için notlar
- İnceleme ekibine `TEST_TEL` numarası ve `TEST_KOD` kodu verilir; SMS gitmeden girilir.
- Sürücü uygulamasında arka plan konumu yalnızca çevrimiçiyken kullanılır; inceleme notunda bunu belirt.
- Hesap silme yolcu uygulamasında Menü › Profilim, sürücü uygulamasında Menü › Hesap ve araç ekranında.

## Mimari
- **Ortak iş kuralları** `functions/src/core.js` dosyasında. Aynı kod hem Firebase’de hem deneme modunda çalışır, testleri `functions/test` klasöründe.
- **Veritabanı**: `users`, `drivers`, `driverLocs` (canlı konum, geohash), `trips` (+ `gizli/kod`: yolculuk ve teslim kodları, yalnızca yolcu okur), `payments`, `quotes`, `otp`, `config/app` (fiyatlar, paketler, şehirler, destek).
- **Güvenlik**: yolculuk, paket ve başvuru işlemleri yalnızca sunucu fonksiyonlarıyla yapılır; `firestore.rules` ve `storage.rules` istemciye yazma yetkisi vermez.
- **Zamanlayıcı** (her dakika): süresi dolan aramalar “bulunamadı” olur, planlı yolculuklar 20 dakika önce aramaya başlar, konumu eskiyen ya da paketi biten sürücüler çevrimdışı olur.
- **Bildirimler**: yeni talep yakındaki uygun sürücülere, durum değişiklikleri ve yeni mesajlar yolcuya ve sürücüye gider.
- **Mesajlar** `trips/{id}/mesajlar` altında; yalnızca yolculuğun yolcusu, sürücüsü ve yönetim okur, yazma yalnızca `sendMessage` fonksiyonuyla.

## Yayından önce yapılacaklar
- `yasal/index.html` taslak metinleri avukatla gözden geçir, köşeli parantezli şirket bilgilerini doldur.
- Özel araçla ücretli yolcu taşımacılığına ilişkin yerel mevzuatı (ticari plaka, UKOME kararları, sigorta) hukukçuyla netleştir.
- iyzico’yu sandbox’tan canlıya al (`IYZICO_BASE_URL`), Netgsm başlığını onaylat.
