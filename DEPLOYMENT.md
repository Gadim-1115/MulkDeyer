# Yerləşdirmə Təlimatı (DEPLOYMENT.md)

Bu sənəd **MülkDəyər** tətbiqini istehsal (production) mühitinə təhlükəsiz şəkildə yerləşdirmək üçün tələb olunan addımları izah edir.

## 1. Məcburi Mühit Dəyişənləri (`.env`)

Heç bir sirr və ya `.env` faylını Git-ə əlavə etməyin. İstehsalda aşağıdakı dəyişənlər təyin edilməlidir:

| Dəyişən | Tələb | İzah |
|---|---|---|
| `NODE_ENV` | Məcburi (`production`) | İstehsal rejimi, sərt cookie `Secure` bayrağı, demo billing bloklanması |
| `DATABASE_URL` | Məcburi | PostgreSQL bağlantısı (`postgres://user:pass@host:5432/mulkdeyer`) və ya SQLite (`file:./data/mulkdeyer.db`) |
| `STORAGE_DIR` | Tövsiyə (`./storage/uploads`) | `public/` qovluğundan kənar yazılabilən şəkil anbarı |
| `SESSION_SECRET` | Məcburi (>= 32 simvol) | Kriptoqrafik təsadüfi açar (`openssl rand -hex 32`) |
| `PAYMENT_WEBHOOK_SECRET` | Məcburi | Ödəniş provayderinin HMAC-SHA256 webhook imza açarı |
| `ALLOW_DEMO_BILLING` | `false` | İstehsalda sınaq ödəniş marşrutları kod səviyyəsində də 403 ilə bloklanır |
| `ADMIN_SEED_EMAIL` | İlk quraşdırmada | İlkin `ADMIN` hesabının e-poçtu |
| `ADMIN_SEED_PASSWORD` | İlk quraşdırmada (>= 8 simvol) | İlkin `ADMIN` hesabının şifrəsi (`bcryptjs` cost >= 12 ilə hash-lənir) |
| `NEXT_PUBLIC_APP_URL` | Məcburi | Tətbiqin ictimai HTTPS ünvanı (məs: `https://mulkdeyer.az`) |
| `VISION_PROVIDER` / `OPENAI_API_KEY` / `GEMINI_API_KEY` | Opsional | Xarici AI Vision aktivləşdirmək üçün (boş olduqda lokal CV istifadə olunur) |

## 2. Docker Compose ilə İstehsal Başlanğıcı (PostgreSQL 15)

1. Layihə kökündə `.env` faylı yaradın (`POSTGRES_PASSWORD`, `SESSION_SECRET`, `PAYMENT_WEBHOOK_SECRET`, `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD`, `NEXT_PUBLIC_APP_URL`).
2. Konteynerləri yığıb başladın:
   ```bash
   docker compose up -d --build
   ```
3. Sağlamlığı yoxlayın:
   ```bash
   curl -f http://localhost:3000/api/health
   ```
   Cavab `{"status":"ok","db":"ok","storage":"ok",...}` olmalıdır.

## 3. E-poçt Göndərişi (Şifrə Sıfırlama)

Hazırda `src/lib/auth/reset-delivery.ts` faylı inkişaf mühitində sıfırlama linkini konsola/test faylına yazır, istehsalda (`NODE_ENV=production`) isə tokeni heç yerə loqlamadan xəbərdarlıq verir. İstehsalda real e-poçt göndərmək üçün `deliverPasswordReset` funksiyasını SMTP / Resend / SES provayderinə bağlayın.

## 4. Təhlükəsizlik və Ehtiyat Nüsxə (Backup)

- Tətbiqi Nginx / Caddy / Cloudflare arxasında **HTTPS** ilə yayımlayın (`X-Forwarded-Proto` və `Host` başlıqlarını ötürün).
- `pgdata` (PostgreSQL) və `storage/uploads` həcmlərinin gündəlik ehtiyat nüsxəsini alın.
- Ödəniş provayderi panelində webhook URL-ni `https://<domain>/api/billing/webhook` olaraq təyin edin və imza açarını `PAYMENT_WEBHOOK_SECRET` ilə eyniləşdirin (`x-webhook-signature` başlığında hex HMAC-SHA256).
