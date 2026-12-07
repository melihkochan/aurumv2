# Aurum 2.0 — Supabase & Cloudflare Architecture Guide

## 1. Supabase Kurulumu (Birincil Backend)

1. [Supabase Dashboard](https://supabase.com/dashboard) üzerinden yeni bir proje oluştur.
2. **Project Settings -> API** bölümünden yalnızca şu iki genel değeri `.env` dosyana ekle:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` (publishable key)
   > **Güvenlik kuralı:** `service_role` anahtarı ve veritabanı şifresi **asla** mobil uygulama koduna veya `.env` dosyasına konmaz.
3. SQL migration dosyalarını sırayla çalıştır (`supabase db push` veya SQL Editor):
   - `supabase/migrations/202612070001_aurum_core_schema.sql` (15 normalize tablo + UUID + foreign key + index + `updated_at` trigger)
   - `supabase/migrations/202612070002_rls_and_private_storage.sql` (tüm tablolarda RLS + `aurum-documents` özel bucket)
   - `supabase/migrations/202612070003_storage_path_policy_alignment.sql` (`<userId>/documents/<docId>/<fileName>` yol zorunluluğu)
4. **Authentication -> URL Configuration** altında uygulamanın redirect URL'ini (`aurum://`) tanımla.
5. Hesap silme Edge Function'ını deploy et:
   ```bash
   supabase functions deploy delete-account
   ```

## 2. Güvenlik Modeli

- **Row Level Security (RLS):** Tüm kullanıcı tablolarında `SELECT`, `INSERT`, `UPDATE`, `DELETE` kuralları `auth.uid() = user_id` ile sınırlandırılmıştır.
- **Özel Dosya Depolama:** `aurum-documents` bucket'ı `public = false` olarak tanımlıdır. Her dosya `<userId>/documents/<docId>/<fileName>` yolunda saklanır.
- **Kısa Ömürlü Erişim:** İndirme ve önizleme yalnızca authenticated kullanıcı için 120 saniyelik `createSignedUrl` ile üretilir.
- **Yerel Öncelikli (Local-First) Göç:** Giriş yapan kullanıcı `migrateLocalToCloud` çalıştırdığında tüm veriler `client_id` üzerinden idempotent `upsert` edilir. Hata durumunda cihazdaki yerel veri asla silinmez.

## 3. Cloudflare Opsiyonel Güvenlik Katmanı (Değerlendirme)

Cloudflare yalnızca trafik gerçekten Cloudflare üzerinden geçirildiğinde WAF ve rate-limit koruması sağlar:

- **Doğrudan mobil → `*.supabase.co` istekleri:** Cloudflare WAF tarafından **korunmaz** (trafik doğrudan Supabase Edge'e gider).
- **Ne zaman anlamlıdır?**
  1. Web sürümünü (`expo export -p web`) Cloudflare Pages/Workers arkasında özel domain (`app.aurum...`) ile yayınlarken (CDN + Bot/DDoS + CSP başlıkları).
  2. Supabase projesine özel domain (`api.aurum...`) bağlanıp CNAME Cloudflare Proxy üzerinden geçirildiğinde veya hassas ek uç noktalar Cloudflare Worker arkasında rate-limit ve Turnstile ile korunduğunda.
- **Önerilen Mimari:** Gereksiz ekstra proxy eklemeden mobil istemcinin doğrudan Supabase Auth + RLS + Storage API'ye konuşması en düşük gecikmeyi sağlar; web barındırma ve özel API domain'i eklendiğinde Cloudflare DNS + WAF devreye alınmalıdır.
