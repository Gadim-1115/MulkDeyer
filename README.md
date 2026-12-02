# MülkDəyər — Azərbaycan Daşınmaz Əmlak Qiymətləndirmə Platforması

**MülkDəyər**, Bakının 12 rayonu, 32 mikrorayon/metro zonası, 50+ əsas küçə/prospekt/yaşayış kompleksi və Azərbaycanın 15 regionu üzrə mənzil, həyət evi, bağ evi və kommersiya obyektlərinin bazar dəyərini **AZN (`₼`)** ilə hesablayan tam-stek (full-stack) veb tətbiqidir.

---

## Əsas İmkanlar

- **Ərazi, Küçə və Kvadrat Dəqiqliyi (`AZN`)**:
  - Mikrorayon + 50+ küçə/prospekt/yaşayış kompleksi koridoru (`Hüseyn Cavid pr.`, `Əsəd Əhmədov küç.`, `Mərkəzi Bulvar / Ağ Şəhər`, `Gəncə pr.`, `Grand Hayat`, `Melissa Park`, `AAAF Park`, `Qurtuluş 93` və s.).
  - **Sahə Şəffaflığı**: Elandakı ümumi / MTK müqavilə sahəsi vs Çıxarışdakı rəsmi xalis kvadrat + eyvan faydalılığı (`0.35x`) və kvadrat ölçüsü elastikliyi.
  - **Köhnə tikili layihələri**: `Stalinka`, `Minsk`, `Leninqrad`, `Kiyev`, `Eksperimental`, `Xruşşov` və hüquqi sənəd (`Çıxarış`, `Müqavilə`, `Bələdiyyə`, `Sənədsiz`) əmsalları.
- **2 735+ Real Elan Bazası, Makler Təkrarlarının Təmizlənməsi və Kliklənən Oxşar Elanlar**:
  - Portallardan toplanmış real satış (`2 735`) və kirayə (`146`) bazar snapshotı (`src/lib/db/real-market-snapshot.json`) + baza göstəriciləri olmaqla cəmi `2 873` müqayisəli elan.
  - Eyni mənzilin müxtəlif makler/portallardakı təkrarlarını (`±12%` sahə, `±2` mərtəbə, `±22%` qiymət) birləşdirərək süni qiymət artımının qarşısını alan klasterləşdirmə (`deduplicator.ts`).
  - Təmir və sənəd növünə görə normallaşdırılmış bazar uyğunlaşdırması (`market_comparables`) və birbaşa orijinal elana keçid verən kliklənən **`Oxşar elanlar`** cədvəli.
- **3 Pilləli İnteryer Foto Analizi (20 foto limiti)**:
  - Opsional Cloud AI Vision → oflayn/pulsuz **Lokal AI (CLIP Vision Transformer — `@huggingface/transformers`)** → piksel analizi ehtiyat mexanizmi.
  - Xarici bina/tikinti kadrlarını interyer hesablamasından kənarlaşdırır, pod-mayak (xam beton/kərpic) mənzilləri təmirli evlərdən fərqləndirir və mebel mövcudluğunu yoxlayır (`sharp` ilə EXIF təmizləmə və `.webp` konversiya).
- **Əşyalı Ev Qiymətləndirilməsi**: 6 kateqoriya, 3 brend səviyyəsi, 4 vəziyyət dərəcəsi və yaş amortizasiyası (`Əşyasız əmlak` + `Əşya dəyəri` bölgüsü, 35% təhlükəsizlik limiti ilə).
- **Elan Linki Analizi (`/qiymetlendirme/elan-url`)**: SSRF qorumalı (`safeFetch`) HTML/JSON-LD/`__NEXT_DATA__` çıxarıcısı, kirayə elanı xəbərdarlığı, demo nümunələr və HTML/mətn yapışdırma rejimi.
- **İpoteka və Kirayə Gəliri Kalkulyatoru**: Standart (`8%`) və MİDA güzəştli (`4%`) ipoteka hesabı + real bazar gəlirliliyinə əsaslanan aylıq/illik kirayə təxmini.
- **İstifadəçi Kabineti və Paylaşım (`/hesabim`)**: Qeydiyyat (`5` başlanğıc kredit), giriş, şifrə sıfırlama, tarixçə, seçilmişlər, çap/PDF və ləğv edilə bilən `/hesabat/[shareToken]` linkləri.
- **Admin Panel (`/admin`)**: Bazar indeksləri CRUD, `2 873` müqayisəli elan üzərində səhifələmə/axtarış/portal filtri (`13` portal), istifadəçi/kredit idarəetməsi, promo kodlar, ödəniş niyyətləri, audit jurnalı və sistem bayraqları.

---

## Texnologiya Steki

- **Framework**: Next.js 16 (`App Router`, `output: "standalone"`), React 19, TypeScript, Tailwind CSS v4
- **Verilənlər bazası**: Drizzle ORM (`node:sqlite` lokal/test üçün; PostgreSQL 15 istehsal/Docker üçün)
- **Lokal AI & Şəkil Emalı**: `@huggingface/transformers` (`Xenova/clip-vit-base-patch32`), `onnxruntime-node`, `sharp`
- **Təhlükəsizlik**: `bcryptjs`, `jose`, `zod` (`.strictObject()`), `cheerio`, SSRF IP/DNS yoxlaması, `X-Content-Type-Options: nosniff`
- **Testlər**: Vitest (`unit` + `integration`) və Playwright Chromium (`E2E`)

---

## Tələblər

- **Node.js `>= 22`** (daxili `node:sqlite` modulu üçün mütləqdir; Node 22+ və ya Node 24 LTS tövsiyə olunur)
- **npm `>= 10`**

---

## Lokal İşə Salma (Addım-addım)

### 1. Repozitoriyanı klonlayın və asılılıqları quraşdırın

```bash
git clone https://github.com/Gadim-1115/MulkDeyer.git
cd MulkDeyer
npm install
```

### 2. Mühit dəyişənlərini (`.env`) yaradın

`.env.example` şablonundan öz lokal `.env` faylınızı yaradın (`.env` faylı `.gitignore` ilə qorunur və GitHub-a düşmür):

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**
```bash
cp .env.example .env
```

`.env` faylında minimum aşağıdakı dəyişənləri doldurun:

| Dəyişən | Təsvir | Nümunə / Qeyd |
| :--- | :--- | :--- |
| `DATABASE_URL` | Verilənlər bazası bağlantısı | `file:./data/mulkdeyer.db` |
| `STORAGE_DIR` | Yüklənən fotoların qovluğu | `./storage/uploads` |
| `SESSION_SECRET` | Sessiya imzalama açarı (**min. 32 simvol**) | Təsadüfi uzun gizli sətir |
| `PAYMENT_WEBHOOK_SECRET` | Ödəniş webhook HMAC açarı (**min. 24 simvol**) | Təsadüfi gizli sətir |
| `ADMIN_SEED_EMAIL` | *(Opsional)* Seed ediləcək admin e-poçtu | `admin@mulkdeyer.az` |
| `ADMIN_SEED_PASSWORD` | *(Opsional)* Admin şifrəsi (**min. 12 simvol**) | Güclü şifrə təyin edin |
| `ALLOW_DEMO_BILLING` | Demo ödəniş rejimi (istehsalda `false`) | `false` |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` | *(Opsional)* Cloud AI Vision açarı | Boş qaldıqda pulsuz **Lokal CLIP AI** işləyir |

### 3. Verilənlər bazasını yaradın və bazar datası ilə doldurun

```bash
npm run db:seed
```

Bu əmr bazanı hazırlayır və ilkin olaraq **294 bazar göstəricisini**, **2 873 müqayisəli elanı**, **3 abunə paketini**, **5 sistem bayrağını** və `.env`-də qeyd etmisinizsə `ADMIN` hesabını yaradır.

*(Mövcud bazadakı indeksləri və elanları yeniləmək üçün: `npx tsx --conditions=react-server src/lib/db/seed.ts --refresh`)*

### 4. Serveri başladın

**İnkişaf rejimi (Development):**
```bash
npm run dev
```

**İstehsal rejimi (Production build + start):**
```bash
npm run build
npm run start
```

Brauzerdə açın: **`http://localhost:3000`**

---

## Opsional Əmrlər və Docker

- **Portallardan real elan snapshotını yeniləmək üçün:**
  ```bash
  npx tsx scripts/ingest-az-portals.ts
  npx tsx --conditions=react-server src/lib/db/seed.ts --refresh
  ```
- **Docker Compose (PostgreSQL 15 + Next.js Standalone):**
  ```bash
  docker compose up --build
  ```
  Ətraflı yerləşdirmə (deploy) təlimatı üçün [DEPLOYMENT.md](./DEPLOYMENT.md) faylına baxın.

---

## Testlər və Keyfiyyət Yoxlamaları

```bash
npm run typecheck   # TypeScript tip yoxlaması
npm run lint        # ESLint qaydaları
npm test            # Vitest unit və inteqrasiya testləri (27 fayl / 132 test)
npx playwright test # Playwright E2E testləri (194 test)
```

*Qeyd: Lokal CLIP modelini (`@huggingface/transformers`) E2E testlərində atlamaq üçün `DISABLE_LOCAL_CLIP=true` və yüksək IP limitli test mühiti üçün `AUTH_REGISTER_IP_LIMIT=5000` istifadə edə bilərsiniz.*
