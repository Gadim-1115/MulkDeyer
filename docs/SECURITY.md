# Təhlükəsizlik Arxitekturası və 14 Məcburi Yoxlama Siyahısı (`docs/SECURITY.md`)

**MülkDəyər** tətbiqi 14 bəndlik Məcburi Təhlükəsizlik Yoxlama Siyahısına uyğun dizayn edilmiş və test edilmişdir:

1. **Broken Access Control (`/admin` və qorunan marşrutlar)**:
   - Bütün `/api/admin/*` marşrutları və `/admin/*` səhifələri `requireAdmin()` vasitəsilə DB-dən `role === 'ADMIN' && isActive` yoxlayır.
   - `/hesabim/*` və qorunan API-lər `requireSession()` tələb edir (`src/lib/auth/session.ts`, `src/lib/auth/admin-page-guard.ts`, `src/lib/auth/page-guard.ts`).
2. **IDOR (Insecure Direct Object Reference)**:
   - Qiymətləndirmələr (`GET/DELETE /api/valuations/[id]`, `POST/DELETE /api/valuations/[id]/share`, `GET /api/valuations/[id]/export`), seçilmişlər (`/api/account/favorites/*`) və şəkillər (`GET /api/uploads/[id]`) `userId = session.userId` (və ya HMAC-imzalı `guestTokenHash` / aktiv `shareToken`) ilə yoxlanılır (`src/lib/account/valuation-access.ts`, `src/lib/auth/guest.ts`).
3. **Client-Side Secret & API Key Exposure**:
   - Mühit açarları `server-only` modulu olan `src/lib/env.ts` daxilində saxlanılır; heç bir sirr `NEXT_PUBLIC_*` altında yerləşdirilmir.
   - Bütün istifadəçi DTO-ları `toUserDto()` (`src/lib/security/sanitize.ts`) və `stripInternalKeys()` (`src/lib/account/valuation-access.ts`) ilə `passwordHash`, `tokenHash`, `storageKey`, `guestTokenHash` sahələrini kəsir.
4. **Client-Side Price & Amount Tampering**:
   - Bütün AZN qiymətləndirmələri (`src/lib/valuation/engine.ts`), əşya dəyərləri (`src/lib/valuation/furniture.ts`), abunəlik qiymətləri və kredit xərcləri (`POST /api/billing/checkout`) serverdə DB mənbələrindən hesablanır.
5. **Business Logic & Invalid Input Flaws**:
   - Bütün API girişləri Zod `.strict()` sxemləri (`src/lib/security/valuation-schemas.ts`, `src/lib/security/auth-schemas.ts`) ilə fiziki/məntiqi sərhədlərə (`areaSqm`, `floor <= totalFloors`, `priceAzn > 0`) görə yoxlanılır.
6. **Unverified / Faked Payments**:
   - `POST /api/billing/webhook` raw gövdə üzərində `PAYMENT_WEBHOOK_SECRET` ilə HMAC-SHA256 (`crypto.timingSafeEqual`) təsdiqi tələb edir (`src/lib/billing/webhook.ts`).
   - `POST /api/billing/demo` və `/api/billing/demo-checkout` istehsal mühitində (`NODE_ENV=production`) və ya `ALLOW_DEMO_BILLING=true` olmadıqda 403 qaytarır.
7. **Race Conditions & Repeated Redemptions**:
   - Kredit çıxılması və artırılması (`consumeCreditWithTx`, `grantCreditWithTx` — `src/lib/billing/credits.ts`), promo kod istifadəsi (`POST /api/billing/promo`), şifrə sıfırlama tokeninin birdəfəlik istifadəsi və webhook icrası SQL tranzaksiyaları, şərti atomik `UPDATE ... WHERE` və unikal `idempotencyKey` / `providerEventId` məhdudiyyətləri ilə qorunur.
8. **Mass Assignment**:
   - Bütün yazı marşrutları `parseStrictJson` + `.strict()` Zod sxemləri işlədir; icazəsiz sahələr (`role`, `credits`, `planTier`, `isAdmin`, `estimatedPriceAzn`) `400` ilə rədd edilir.
9. **Brute-Forceable Auth & Login Codes**:
   - `POST /api/auth/login`, `register`, `forgot-password`, `reset-password` üzərində sürüşən pəncərəli rate-limiter (`src/lib/auth/rate-limit.ts`) tətbiq edilir (`429`).
   - Şifrələr `bcryptjs` (cost 12) ilə hash-lənir; sessiya və sıfırlama tokenləri `crypto.randomBytes` ilə yaradılır və bazada SHA-256 hash kimi saxlanılır; cookie-lər `HttpOnly`, `SameSite=Lax`, `Secure` (prod) bayraqlıdır.
10. **AI Prompt Injection & SSRF**:
    - `src/lib/scraper/safeFetch.ts` DNS/IPv4/IPv6 blok siyahısı (private/loopback/link-local/metadata) ilə sorğudan əvvəl və hər yönləndirmədə SSRF-i bloklayır.
    - Opsional AI Vision adapteri (`src/lib/vision/ai-vision-adapter.ts`) istifadəçi/foto kontekstini `<untrusted_data>` sərhədləri ilə ayırır və çıxışı Zod ilə sərt məhdudlaşdırır.
11. **XSS (Cross-Site Scripting)**:
    - React avtomatik escaping istifadə olunur (`dangerouslySetInnerHTML` qadağandır); `Cheerio` düz mətn çıxarır; xarici URL-lər `sanitizeHttpUrl` (`http:` / `https:`) ilə filtrdən keçir; `src/proxy.ts` bütün cavablara CSP və təhlükəsizlik başlıqları əlavə edir.
12. **Unrestricted File Uploads**:
    - `src/lib/uploads/storage.ts` magic-byte imzası (JPEG/PNG/WebP), piksel/ölçü limitləri (5 MB, 10 foto) yoxlayır və `sharp` ilə EXIF-i təmizləyərək `public/` xaricində `storage/uploads/` qovluğuna `.webp` kimi yenidən kodlayır; `GET /api/uploads/[id]` sahiblik yoxlaması və `X-Content-Type-Options: nosniff` ilə xidmət edir.
13. **Secrets & `.env` Committed to Git**:
    - `.gitignore` və `.dockerignore` `.env`, `.env.*`, `*.db*`, `storage/`, `uploads/` fayllarını istisna edir; `.env.example` yalnız boş nümunə dəyərləri saxlayır.
14. **SQL / NoSQL Injection**:
    - Bütün sorğular Drizzle ORM-nin parametrləşdirilmiş sorğu qurucusu ilə icra olunur; dinamik `ORDER BY` sütunları `allowlistSortColumn` (`src/lib/account/history.ts`) ilə ağ siyahıdan seçilir.

## Operator Məsuliyyətləri (İstehsaldan Əvvəl)
- Güclü, unikal `SESSION_SECRET` və `PAYMENT_WEBHOOK_SECRET` yaradın.
- `src/lib/auth/reset-delivery.ts` daxilində real SMTP/e-poçt provayderini qoşun.
- `ALLOW_DEMO_BILLING=false` saxlayın.
