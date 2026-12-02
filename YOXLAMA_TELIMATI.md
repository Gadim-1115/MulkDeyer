# MülkDəyər — Tam Yoxlama Təlimatı (Yoxlama Checklist)

Bu təlimat **MülkDəyər** (`mulkdeyer.az`) platformasının bütün funksiyalarını — real AZN baza qiymətlərini, **Elan/MTK kvadratı vs Çıxarışdakı rəsmi xalis kvadrat + eyvan şəffaflığı** hesablamasını, kirayə gəlirliliyini, foto/əşya analizini, elan linki müqayisəsini, hesab sistemini, monetizasiyanı və admin panelini addım-addım yoxlamaq üçündür.

---

## 1. Layihənin İşə Salınması və Təmiz Baza Hazırlığı

1. Layihə qovluğuna keçin:
   ```powershell
   cd mulkdeyer
   ```
2. Əgər `.env` faylınız yoxdursa, `.env.example` əsasında `.env` yaradın (minimum aşağıdakıları daxil edin):
   ```env
   DATABASE_URL=file:./data/mulkdeyer.db
   SESSION_SECRET=buraya-minimum-32-simvolluq-gizli-acar-yazin-123456
   PAYMENT_WEBHOOK_SECRET=buraya-minimum-24-simvolluq-webhook-acari
   ADMIN_SEED_EMAIL=admin@mulkdeyer.az
   ADMIN_SEED_PASSWORD=GucluAdminSifresi!2026
   ```
3. Kalibrlənmiş baza göstəricilərini və müqayisəli elanları yenidən yükləyin (əgər köhnə DB varsa `--refresh` ilə yeniləmək olar):
   ```powershell
   npx tsx --conditions=react-server src/lib/db/seed.ts --refresh
   ```
4. İnkişaf (və ya production) serverini başladın:
   ```powershell
   npm run dev
   ```
   Brauzerdə açın: **`http://localhost:3000`**

---

## 2. Ana Səhifə (`/`) Yoxlaması

- **Valyuta və dil**: Bütün məbləğlərin `AZN / ₼` ilə göstərildiyini və interfeysin tam Azərbaycan dilində olduğunu yoxlayın.
- **Nümunə Bazar Hesabatı kartı**: Sağ blokda Ağ Şəhər nümunə hesabatının (`~396 000 ₼`, `3 600 ₼/m²`, aylıq kirayə `~1 300 ₼/ay`) realist göstəricilərini yoxlayın.
- **Rayon və Region siyahıları**: Bakının 12 rayonu (Səbail `2 850 ₼/m²`, Nərimanov `2 550 ₼/m²`, Yasamal `2 250 ₼/m²` və s.) və 15 region (Sumqayıt, Xırdalan/Abşeron, Gəncə, Qəbələ və s.) üzrə baza m² rəqəmlərinin uyğunluğunu yoxlayın.

---

## 3. Əl ilə Qiymətləndirmə (`/qiymetlendirme/manual`) + Sahə Şəffaflığı Testi

Bu bölmədə həm **real qiymətləri**, həm **75 m² elan vs 63–64 m² Çıxarış fərqini**, həm də **kirayə qiymətini** test edin:

### Ssenari A — Elan/MTK kvadratı (75 m²) vs Çıxarışdakı xalis kvadrat (64 m²)
1. **Yerləşmə**: Şəhər `Bakı`, Rayon `Yasamal` (və ya `İnşaatçılar m.`).
2. **Əmlakın növü**: `Yeni tikili`, **Ümumi sahə (m²)**: `75`, **Otaq sayı**: `2`, **Mərtəbə**: `8 / 16`.
3. **Kvadrat / sahə mənbəyi**: `MTK müqavilə / çöl-perimetr sahəsi (eyvan daxil)` seçin (və ya `Elanda qeyd olunan ümumi sahə` seçib **Çıxarışda rəsmi kvadrat, m²** sahəsinə `64`, **Eyvan / balkon kvadratı, m²** sahəsinə `8` yazın).
4. **Sənəd və təmir**: `Çıxarış (Kupça)`, `Yaxşı təmirli`, `Kombi`.
5. **Bazar dəyərini hesabla** düyməsini sıxın.
6. **Nəticədə yoxlayın**:
   - Yuxarıda mavi **"Sahə Şəffaflığı Analizi (Elan vs Rəsmi Çıxarış Kvadratı)"** kartı görünməlidir (`75 m²` -> təxmini/faktiki Çıxarış `63.8 m²` və ya `64 m²`, effektiv hesablama sahəsi `~65.6–66.8 m²`).
   - **Qiymət formalaşması** (şəlalə) cədvəlində **"Sahə şəffaflığı"** mənfi korreksiya addımı (`- ... ₼`) görünməlidir.
   - Baza qiyməti `2 250 ₼/m²` əsasında yekun dəyər ~`155 000 – 170 000 ₼` aralığında (şişirdilmiş `250k+` deyil!) olmalıdır.
   - **İpoteka və Kirayə Gəliri** bölməsində əşyasız 2 otaqlı Yasamal mənzili üçün aylıq kirayə ~`500 – 650 ₼/ay` civarında real rəqəm çıxmalıdır.

### Ssenari B — Foto + Əşya və Mebel Amortizasiyası
1. **İnteryer fotoları**: `JPEG/PNG/WebP` formatında mənzil fotosu yükləyin (məsələn, təmirli otaq və ya pod mayak şəkli). Əgər seçilən təmir səviyyəsi fotodakı vizual vəziyyətlə kəskin ziddiyyət təşkil edərsə (`Əla təmir` seçib pod mayak şəkli yükləsəniz), hesabatda **xəbərdarlıq** və avtomatik tarazlama görməlisiniz.
2. **Əşyalı / Mebelli**: İşarələyin, **Əşya əlavə et** düyməsi ilə məsələn `Mətbəx mebeli` (Premium, 2 il) və `Məişət texnikası` (Standart, 3 il) əlavə edin.
3. Yoxlayın ki:
   - `Əşyasız əmlak dəyəri + Əşya və mebel dəyəri === Yekun bazar dəyəri` (dəqiq cəm).
   - Əşya dəyəri əmlakın əşyasız qiymətinin **35%-ni keçmir** (limit aşıldıqda xəbərdarlıq göstərilir).
   - Əşyalı olduqda aylıq kirayə əşyasız varianta nisbətən realist şəkildə artır (~`+15–20%`).

---

## 4. Elan Linki və Oxşar Elanlar (`/qiymetlendirme/elan-url`)

1. **Hazır Demo Elanlar**:
   - **"Nümunə elan (demo): Yasamal — Elanda 75 m², Çıxarışda 64 m² (Eyvan daxil)"** düyməsinə klikləyin.
   - Avtomatik olaraq `75 m²` elan sahəsindən `64 m²` Çıxarış və `8 m²` eyvan sahəsinin oxunduğunu, `Sahə Şəffaflığı Analizi` blokunun göründüyünü, 8 oxşar elanla müqayisə aparıldığını və qrafikin (`₼/m²`) çəkildiyini yoxlayın.
2. **Düzəliş paneli**: Hesabatdan sonra **"Elandan çıxarılan parametrlərə düzəliş et"** düyməsini açıb `Çıxarışda rəsmi kvadrat` və ya `Eyvan` sahəsini dəyişərək **"Parametrləri yenilə və hesabla"** ilə təkrar hesablayın.
3. **HTML/Mətn yapışdırma (Fallback)**: Hər hansı elan saytının (məs. `bina.az`, `tap.az`, `lalafo.az`) mətnini və ya HTML kodunu yapışdırıb təhlil edin; kirayə elanı yapışdırdıqda satış müqayisəsi əvəzinə kirayə xəbərdarlığı verilməlidir.
4. **Təhlükəsizlik yoxlaması (SSRF)**: Link yerinə `http://127.0.0.1:3000` və ya `http://169.254.169.254` yazdıqda sistem sorğunu bloklamalıdır.

---

## 5. İstifadəçi Hesabı, Kreditlər və Paylaşım (`/qeydiyyat`, `/giris`, `/hesabim`)

1. `/qeydiyyat` səhifəsindən yeni hesab açın — avtomatik **5 pulsuz kredit** verilməlidir.
2. Qiymətləndirmə etdikcə kredit balansının `5 -> 4 -> 3` azaldığını yuxarı paneldə və `/hesabim/balans` tarixçəsində görün.
3. `/hesabim` daxilində:
   - Keçmiş qiymətləndirmələri rayon/rejim üzrə süzgəcdən keçirin (`filter`), hesabat detallarına baxın (`/hesabim/hesabat/[id]`).
   - **Seçilmişlərə əlavə et** və **Paylaşım linki yarat** (`/hesabat/[shareToken]`) funksiyalarını yoxlayın; sonra linki **ləğv edib** anonim brauzer pəncərəsində `404` qaytardığını təsdiqləyin.
   - `/hesabim/profil` səhifəsində şifrə dəyişməni və `/paketler` səhifəsində `Pulsuz / Pro / Agentlik` tariflərini yoxlayın.

---

## 6. Admin Panel (`/admin`)

1. `/giris` səhifəsindən `.env` faylında təyin etdiyiniz `ADMIN_SEED_EMAIL` / `ADMIN_SEED_PASSWORD` ilə daxil olun (adi istifadəçi ilə `/admin` açıldıqda `403` / giriş qadağası olmalıdır).
2. **`/admin/bazar-qiymetleri`**: Hər hansı rayonun (məs. Yasamal) 1 m² baza qiymətini və ya kirayə gəlirliliyi faizini dəyişin — yeni qiymətləndirmə dərhal yenilənmiş baza ilə hesablanmalıdır.
3. **`/admin/muqayiseli-elanlar`**: Müqayisəli elan əlavə edin / deaktiv edin.
4. **`/admin/istifadeciler`**: İstifadəçiyə səbəb yazmaqla kredit artırın (`grantCredits`), rol/aktivlik dəyişikliyini və özünü-deaktivetmə qorumasını yoxlayın.
5. **`/admin/monetizasiya`**: Promo kod yaradın (məs. `BAKI2026`, `5` kredit) və `/hesabim/balans` səhifəsindən tətbiq edin (eyni istifadəçi təkrar istifadə edə bilməz).
6. **`/admin/audit-jurnali` & `/admin/sistem`**: Bütün admin əməliyyatlarının qeydini və `ENABLE_URL_SCRAPING`, `MAINTENANCE_MODE`, `ALLOW_PUBLIC_REGISTRATION` bayraqlarını yoxlayın.

---

## 7. Avtomatik Testlərin İcrası (Developer Yoxlaması)

```powershell
cd "C:\Users\QadimQadimli(Xaqani)\Desktop\mulkdeyer"

# 1. Tip, lint və vahid/inteqrasiya testləri (Vitest)
npm run typecheck
npm run lint
npm test

# 2. İstehsal build və tam 194 E2E brauzer ssenarisi (Playwright)
npm run build
npx playwright test --reporter=list
```
