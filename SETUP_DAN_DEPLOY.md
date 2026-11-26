# Panduan Setup Supabase & Deploy UjianAman

## 1. Persiapan Proyek Supabase
1. Buat proyek baru di [supabase.com](https://supabase.com).
2. Buka **SQL Editor** di dashboard Supabase, lalu tempel dan jalankan seluruh isi file `supabase/schema.sql`.
3. Di menu **Authentication > Providers > Email**:
   - Pastikan provider **Email** aktif.
   - **Nonaktifkan** "Confirm email" agar akun internal `@ujian.local` langsung aktif tanpa verifikasi email.
   - **Nonaktifkan** "Allow new users to sign up" di **Authentication > Settings** jika Anda hanya ingin pendaftaran via Admin/Edge Function.

## 2. Membuat Akun Admin Pertama
1. Di dashboard Supabase, buka **Authentication > Users > Add user > Create new user**.
2. Isi Email dengan format internal: `admin@ujian.local` dan isi password yang kuat, centang **Auto Confirm User**.
3. Salin **User UID** yang baru dibuat, lalu jalankan SQL berikut di **SQL Editor**:
```sql
insert into public.profiles (id, username, nama_lengkap, role, aktif)
values ('PASTE_USER_UID_DI_SINI', 'admin', 'Administrator Utama', 'admin', true);
```
4. Setelah itu, Anda bisa login di aplikasi UjianAman dengan username `admin` dan password yang baru dibuat, lalu membuat akun guru & siswa langsung dari panel Admin (termasuk impor massal Excel/CSV).

## 3. Deploy Supabase Edge Functions
Pasang Supabase CLI lalu deploy ketiga fungsi:
```bash
supabase login
supabase link --project-ref <PROJECT_REF>
supabase functions deploy manage-user
supabase functions deploy get-exam-question
supabase functions deploy grade-exam
```
*Catatan: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` otomatis tersedia di lingkungan Edge Function Supabase.*

## 4. Variabel Lingkungan Frontend
Atur variabel berikut di `.env` (atau Vercel/Netlify/Cloud Run Environment Variables):
- `VITE_SUPABASE_URL` = Project URL dari **Project Settings > API**
- `VITE_SUPABASE_ANON_KEY` = `anon` `public` key dari **Project Settings > API**

**Jangan pernah menaruh `service_role` key di kode frontend atau variabel `VITE_*`.**

## 5. Deploy Frontend & PWA
### Opsi A: Vercel / Netlify
- Build command: `npm run build`
- Output directory: `dist`
- Tambahkan SPA fallback redirect (`/* -> /index.html`).

### Opsi B: Cloud Run / Docker
- Jalankan `npm run build` lalu sajikan folder `dist/` melalui Nginx atau Node static server di port `8080`/`3000`.
- Pastikan HTTPS aktif agar fitur PWA (Service Worker), Fullscreen API, Wake Lock API, dan Kamera berjalan di iOS Safari dan Android Chrome.
