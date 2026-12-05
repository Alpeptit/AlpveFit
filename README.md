# AlpveFit

Uzaktan eğitim ve birebir koçluk platformu (alpvefit.com). Üyeler yalnız kendileri için hazırlanıp yayınlanan beslenme,
antrenman, supplement ve farmakoloji planlarını görür; gelişimlerini (kilo / ölçü günlüğü, antrenman kaydı, haftalık kontrol)
panelden takip eder. Fiziksel ürün satışı yoktur. Koçluk tek kişi tarafından verilir.

AlpveFit, Alpeptit'ten tamamen bağımsızdır: ayrı veritabanı, ayrı anahtarlar, ayrı çerezler (`avf_session`, `avf_csrf`),
ayrı Railway projesi. Alpeptit verisi veya gizli anahtarı bu projeye girmez.

## Yapı

| Klasör | İçerik |
| --- | --- |
| `src/server.js` | Sunucu girişi: başlangıç denetimleri, güvenlik başlıkları, istek sınırları, rotalar |
| `src/routes` | API uçları (23 dosya) |
| `src/services`, `src/utils` | İş kuralları (koçluk durumu, sipariş teslimi, hatırlatmalar, veri saklama, şifreleme, denetim kaydı, besin kataloğu) |
| `src/db` | `migrate-v1.sql` … `migrate-v36.sql` (açılışta kendiliğinden uygulanır), bağlantı havuzu, ilk yönetici |
| `src/forum` | Resmî forum içerikleri ve tohumlama |
| `site` | Herkese açık site, üye paneli (`/panel`) ve forum (`/forum`) arayüzü; PWA; TR / EN sözlüğü |
| `site-uzman` | Yönetici / uzman paneli (`/uzman`) |
| `tests` | Birim testleri (`*.test.js`) ve uçtan uca testler (`tests/e2e`) |
| `tools` | Yerel test düzeneği (gerçek PostgreSQL üzerinde), güvenlik araçları |

## Kurulum

1. `cp .env.example .env` ve değerleri doldurun (`JWT_SECRET` ve `ENCRYPTION_KEY` en az 32 karakter, birbirinden farklı ve
   Alpeptit'tekilerden farklı olmalı).
2. `npm install`
3. `npm run db:setup` (şemayı kurar; sunucu açılışında da otomatik uygulanır)
4. `npm run admin:create` ile ilk yönetici hesabı.
5. `npm start`

## Roller

- `user` (üye): kendi yayınlanmış planlarını ve gelişim verisini görür.
- `coach` (uzman): yalnız kendisine atanmış üyeler için ve yetkili olduğu plan türlerinde plan hazırlar / yayınlar; haftalık
  kontrol formlarını göremez.
- `admin` (yönetici): tüm yetkiler; roller, plan türü yetkileri, üye erişim izinleri, siparişler, destek, forum yönetimi.

Uzman ve yönetici hesapları Authenticator (TOTP) olmadan panel API'sine erişemez. Panel arayüzü `/uzman` adresindedir.

## Yayın

`main` dalına gönderilen her commit Railway'de otomatik yayına çıkar. Yayından önce:

1. `python3 scripts/stamp.py` (statik dosyaların sürüm damgası)
2. `npm test` (birim testleri)
3. Uçtan uca test serisi (aşağıda) — tamamı geçmeden `main`'e gönderilmez.

## Testler

- **Birim:** `npm test`
- **Uçtan uca:** gerçek PostgreSQL üzerinde çalışan yerel sunucuya karşı (`tools/devserver.mjs`, `tools/authsim`).
  Tek dosya: `node --import ./tools/authsim/register.mjs tests/e2e/<ad>.mjs`; tarayıcı testleri için `PWPATH` Playwright'ın
  kurulu olduğu `node_modules` klasörünü göstermelidir.
- **Yük ve eşzamanlılık:** `tests/e2e/stress.mjs` (aynı kayda eşzamanlı yazımlar, sayaç tutarlılığı, bozuk girdiler).
- **API bulanık testi:** `tests/e2e/fuzz.mjs` — kaynak koddaki tüm uçları bozuk kimlik ve gövdelerle dener; serinin en
  sonunda çalıştırın (kimlik uçlarının IP sınırı 15 dakika dolu kalır).
- **Tarama:** `tests/e2e/crawl.mjs` — her rol, dil ve ekran genişliğinde tüm sayfaları gezer (JS hatası, başarısız istek,
  yatay taşma, etiketsiz alan, çevrilmemiş metin).

GitHub Actions: `ci` (her gönderimde npm audit, söz dizimi, birim testleri, açılış denetimi), haftalık OWASP ZAP taraması,
15 dakikada bir canlılık denetimi.

## Ödeme (sanal POS)

AlpveFit yalnız **sanal POS (kart)** ile ödeme alır; kart numarası / CVC bu sunucuya hiç gelmez ve saklanmaz. Fiyat ve ödeme
sonucu yalnız sunucuda belirlenir.

- **Test aşaması:** `PAYMENT_PROVIDER=mock` — sahte (deneme) sanal POS. Gerçek tahsilat yapmaz. Üretimde yalnız
  `ALLOW_MOCK_PAYMENTS=true` ile açılır; **yayına geçmeden kaldırın**.
- **Gerçek sağlayıcı:** `src/services/payments.js` arayüzü genişletilir (sağlayıcının barındırdığı ödeme sayfasına
  yönlendirme + imzalı sunucu bildirimi → `markOrderPaid`). Sağlayıcı seçilene kadar sipariş ucu "ödeme altyapısı hazır
  değil" döner.
- Ödenen sipariş: paketin plan türleri üyeye açılır, planlar için 7 gün teslim tarihi yazılır, üyeye bildirim / e-posta gider.
  Elle onay yalnız yönetici, zorunlu gerekçe ve denetim kaydıyla yapılır.
