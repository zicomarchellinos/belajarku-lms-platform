# BelajarKu — Online Course Platform (LMS)

> A full-stack Learning Management System with a Moodle-style interface: top navbar,
> left navigation drawer, course overview dashboard, topic sections with activity
> completion, right-hand blocks (calendar, upcoming events, announcements, online
> users), gradebook, participants, multiple-choice quizzes with instant scores, and
> auto-issued verifiable digital certificates.
>
> *Original implementation inspired by the Moodle LMS layout. No Moodle logo or
> trademark assets are used. All courses, mentors, and students are fictional.*

**Live demo flow:** log in as the demo student → *Dashboard* (Course overview) →
open a course → complete activities in the topic sections → take the module quiz
(score appears immediately, e.g. **"Skor kamu: 100/100 — Lulus"**) → finish 100% of
activities with every quiz passed and your **certificate (BK-2026-XXXXXX)** is issued
on the spot, ready to print/download and verify publicly by code.

## Demo Accounts

| Role | Email | Password |
| --- | --- | --- |
| Student (siswa) | `demo@belajarku.id` | `belajarku-demo` |
| Mentor | `mentor@belajarku.id` | `belajarku-mentor` |
| Admin | `admin@belajarku.id` | `belajarku-admin` |

Demo certificate code for the public verification page: `BK-2026-DEMO01` (score 92/100).
The demo student has completed 2 courses and starts with **1,000 points** to redeem.
ChainlySSO demo identity for SSO: `chainly@chainly.id` / `chainly-demo` (fictional).

## Features

### Student (Siswa)
- **Site home & catalog** — search, category list (Programming / Data / Desain /
  Bisnis / Bahasa), level filter, free/paid filter, sorting, course cards with
  rating, student count, lessons, and price.
- **Enrolment** — free courses enrol instantly; paid courses go through a simulated
  checkout (QRIS / bank transfer / e-wallet / credit card).
- **Course page (Moodle-style)** — breadcrumb `Home › My courses › Course`, tabs
  (Course / Participants / Grades), a *General* section with announcement & discussion
  forums, then **Topic 1, 2, …** sections containing activity rows with icons
  (Page, URL/Video, Quiz, Assignment, Forum) and **completion checkboxes**.
- **Lesson player** — video placeholder player UI (play/pause, timeline) or reading
  page, mark-complete, previous/next activity navigation.
- **Module quizzes** — Moodle-style attempt page: question navigation, radio-button
  multiple choice, *Finish attempt* → **instant score banner**
  ("Skor kamu: 80/100 — Lulus"), correct/incorrect review, unlimited retakes.
- **Assignments / mini projects** — submit a link or answer, earn XP.
- **Digital certificate** — auto-issued the moment activity progress reaches 100%
  **and** every module quiz is passed. Shows student name, course title, issue date,
  final score (average of best quiz scores), and a unique code `BK-2026-XXXXXX`.
  Print / download (PDF via print, or standalone HTML file) and a **public
  verification page** by code.
- **Dashboard** — *Course overview* with **In progress / Future (wishlist) / Past**
  tabs and progress bars, XP, daily streak, leaderboard, notifications, and right
  blocks: mini calendar, upcoming events, latest announcements, online users.
- **Gradebook** per course (quiz grades, assignment status, course total, certificate),
  **participants list**, wishlist, and course reviews/ratings.

### Points, E-Wallet Vouchers & Security
- **500 points per completed course** (awarded once per course, idempotent), with a
  balance + earn/redeem **ledger history**. The demo student starts with 1,000 points
  from 2 completed courses.
- **Redeem simulated e-wallet vouchers** — GoPay / DANA / OVO:
  Rp10.000 = 500 points, Rp25.000 = 1.200, Rp50.000 = 2.300. Flow: wallet →
  denomination → destination phone (Indonesian format validated) → security step →
  voucher code `BK-GOPAY-XXXX-XXXX` (wallet name varies), stored in redemption
  history, points deducted, insufficient balance rejected.
  *Simulation/demo only — no real money, codes do not work in real e-wallet apps.*
- **Security step:** 6-digit **PIN** (set on first use, stored scrypt-hashed, wrong
  PIN rejected with a 5-attempt / 15-minute lockout) **and** real **TOTP 2FA**
  (RFC 6238, SHA-1, 6 digits/30 s — Google Authenticator/Authy compatible) with
  secret, `otpauth://` URI, QR-style display, and manual key in Security Settings.
  Redemption requires PIN + a valid TOTP code; wrong/expired codes are rejected.
- **Security Settings page:** set/change PIN, enable/disable 2FA, security activity
  log, and redemption history.

### ChainlySSO SSO (Demo Simulation)
- **"Masuk dengan ChainlySSO" / "Daftar dengan ChainlySSO"** buttons next to email login.
- Branded Chainly navy/gold authorization flow — *"ChainlySSO — Satu akun untuk semua
  aplikasi Chainly"* — simulating OAuth2/OIDC **authorization code flow with PKCE
  (S256) and state**: ChainlySSO email/password (demo `chainly@chainly.id` /
  `chainly-demo`, or register a new ChainlySSO) → **consent screen** (profile, email,
  BelajarKu points scopes; Izinkan/Batal) → redirect back with a code exchanged at
  `/sso/token` for signed **JWT id_token/access_token** (`client_id: belajarku`).
- First SSO login **auto-provisions** a BelajarKu account linked to the ChainlySSO
  ("Terhubung dengan ChainlySSO" badge); returning users go straight in. Wrong
  password is rejected; cancelling consent returns to login with a message.
- Profile/Security shows the linked ChainlySSO, connected apps (BelajarKu, Chainly
  SuperApp, ChainlyVerify), and revoke-connection. Logging out of BelajarKu only
  ends the local session; the ChainlySSO session can be ended separately.
- *Demo SSO simulation hosted by this server — no real external identity provider.*

### Mentor
- Mentor studio: create/edit courses (new courses start *pending* for admin
  moderation), add topic modules, lessons/activities, and quizzes with questions.
- Student list with per-course progress; simulated revenue statistics (gross,
  70% mentor share, revenue-by-course bars, recent sales).

### Admin
- Platform statistics, course moderation (publish/reject), review moderation
  (show/hide), category management (add/delete with in-use protection).

### Platform
- Indonesian / English UI toggle (ID | EN), responsive layout, collapsible drawer.
- Auth with scrypt password hashing + signed HttpOnly session cookie, role
  enforcement on every endpoint, input validation, rate limiting, security headers
  (CSP, nosniff, frame denial), parameterized SQL everywhere.
- Seeded with **10 fictional Indonesian courses**, each with 2 topic modules,
  6 lessons, 2 quizzes (3 questions each), an assignment, reviews, and payments.
  The demo student is enrolled in 3 courses with real progress.

## Tech Stack

- **Backend:** Node.js ≥ 22.5 + Express 4
- **Database:** SQLite via the built-in `node:sqlite` (no native dependencies)
- **Frontend:** Vanilla HTML/CSS/JS single-page app (hash routing), Moodle-style
  layout in Moodle-ish blue `#0f6cbf` on light gray/white
- **Tests:** Node's built-in test runner (`node --test`)

## Getting Started

```bash
npm install
npm start          # http://localhost:3000
npm test           # run the test suite
npm run seed       # (re)seed the database if empty
```

Configuration via environment variables (see `.env.example`): `PORT`,
`SESSION_SECRET`, `BELAJARKU_DB`, `NODE_ENV`. The SQLite database is created and
seeded automatically on first start at `data/belajarku.db`.

## API Reference

| Method | Endpoint | Role | Description |
| --- | --- | --- | --- |
| GET | `/api/health` | public | Health check |
| POST | `/api/auth/register` · `/api/auth/login` · `/api/auth/logout` | public | Auth (HttpOnly cookie) |
| GET | `/api/auth/me` | any | Current user |
| GET | `/api/categories` | public | Categories with course counts |
| GET | `/api/courses?search=&category=&level=&price=free\|paid&sort=` | public | Course catalog |
| GET | `/api/courses/:id` | public | Course detail: topics, activities, quizzes, reviews |
| POST | `/api/courses/:id/enroll` | siswa | Enrol in a free course (402 if paid) |
| POST | `/api/courses/:id/checkout` | siswa | Simulated checkout `{method}` → enrol |
| POST | `/api/lessons/:id/complete` | siswa | Mark lesson complete → progress, XP, maybe certificate |
| GET | `/api/quizzes/:id` | enrolled | Quiz questions (answers never exposed) |
| POST | `/api/quizzes/:id/submit` | siswa | Submit `{answers:[…]}` → score, pass/fail, review, maybe certificate |
| POST | `/api/courses/:id/assignments/:assignmentId/submit` | siswa | Submit assignment |
| POST | `/api/courses/:id/wishlist` | siswa | Toggle wishlist |
| POST | `/api/courses/:id/reviews` | siswa | Create/update review (enrolled only) |
| GET | `/api/courses/:id/participants` | enrolled | Participants list |
| GET | `/api/me/courses` · `/api/me/dashboard` | siswa | My courses / dashboard aggregate |
| GET | `/api/certificates` | siswa | My certificates |
| GET | `/api/certificates/verify/:code` | public | Verify a certificate by code |
| GET | `/api/notifications` · POST `/api/notifications/read-all` | any | Notifications |
| GET/POST | `/api/mentor/courses` · PUT `/api/mentor/courses/:id` | mentor | Manage own courses |
| POST | `/api/mentor/courses/:id/modules` | mentor | Add topic module |
| POST | `/api/mentor/courses/:id/modules/:moduleId/lessons` | mentor | Add lesson/activity |
| POST | `/api/mentor/courses/:id/modules/:moduleId/quiz` | mentor | Add quiz with questions |
| GET | `/api/mentor/students` · `/api/mentor/stats` | mentor | Students & simulated revenue |
| GET | `/api/admin/stats` · `/api/admin/courses` · `/api/admin/reviews` | admin | Platform overview |
| PATCH | `/api/admin/courses/:id/status` · `/api/admin/reviews/:id` | admin | Moderation |
| POST/DELETE | `/api/admin/categories(/:id)` | admin | Category management |
| GET | `/api/me/points` | siswa | Points balance, ledger, redemptions, voucher catalog |
| POST | `/api/points/redeem` | siswa | Redeem voucher `{wallet, denomination, phone, pin, totpCode}` |
| GET | `/api/me/security` | any | PIN/2FA status, activity log, redemptions |
| POST | `/api/me/security/pin` | any | Set/change 6-digit PIN (scrypt-hashed) |
| POST | `/api/me/security/2fa/setup` · `/2fa/enable` · `/2fa/disable` | any | TOTP 2FA enrolment (secret + otpauth URI) |
| GET | `/sso/authorize?…` | public | ChainlySSO authorization page (PKCE + state required) |
| POST | `/sso/login` · `/sso/register` · `/sso/logout` | public | ChainlySSO identity session |
| POST | `/sso/consent` | ChainlySSO | Consent decision → authorization code redirect |
| POST | `/sso/token` | client | Exchange code + PKCE verifier → JWT id/access tokens |
| GET | `/sso/userinfo` | Bearer | OIDC userinfo from access token |
| POST | `/api/auth/sso` | public | Verify id_token → local session (auto-provision + link) |
| GET | `/api/me/sso` · POST `/api/me/sso/revoke` | any | Linked ChainlySSO, connected apps, revoke |

## Project Structure

```
belajarku/
├── server.js            # entry point
├── src/
│   ├── app.js           # Express app: REST API, auth, quiz scoring, certificates
│   ├── auth.js          # scrypt hashing + signed HttpOnly session cookie
│   ├── totp.js          # RFC 6238 TOTP (SHA-1) for 2FA
│   ├── jwt.js           # HS256 JWT for ChainlySSO SSO tokens
│   ├── db.js            # SQLite schema (node:sqlite)
│   └── seed.js          # 10 fictional courses, mentors, students, reviews
├── public/
│   ├── index.html       # Moodle-style shell: navbar + left drawer
│   ├── style.css        # LMS layout (blue #0f6cbf, blocks, topic sections)
│   ├── app.js           # SPA: dashboard, course, quiz, certificate, points, security…
│   ├── sso.html/.js/.css  # ChainlySSO authorization page (navy/gold)
│   ├── sso-callback.html/.js  # SSO callback: state check + PKCE token exchange
│   └── i18n.js          # ID / EN UI strings
├── tests/belajarku.test.js
├── data/                # SQLite database (created at runtime, gitignored)
└── package.json
```

## Roadmap

- Real payment gateway (Midtrans/Xendit) and invoice PDFs
- Video hosting with signed URLs and watch-progress tracking
- Discussion forums with threaded replies per course
- Learning paths / cohorts and scheduled live classes
- Email notifications and certificate sharing to LinkedIn
- PostgreSQL option for multi-instance deployment

## License

MIT — see [LICENSE](LICENSE).

---

# BelajarKu — Platform Kursus Online (LMS) [Bahasa Indonesia]

> Learning Management System full-stack dengan tampilan gaya Moodle: navbar atas,
> drawer navigasi kiri, dashboard *Course overview*, bagian topik dengan penyelesaian
> aktivitas, blok kanan (kalender, acara mendatang, pengumuman, pengguna online),
> gradebook, daftar peserta, kuis pilihan ganda dengan skor langsung, dan sertifikat
> digital terverifikasi yang terbit otomatis.
>
> *Implementasi orisinal terinspirasi tata letak Moodle LMS. Tanpa logo/aset merek
> Moodle. Semua kursus, mentor, dan siswa adalah fiktif.*

**Alur demo:** masuk sebagai siswa demo → *Dashboard* (Course overview) → buka kursus
→ selesaikan aktivitas di bagian topik → kerjakan kuis modul (skor langsung tampil,
mis. **"Skor kamu: 100/100 — Lulus"**) → selesaikan 100% aktivitas dan lulus semua
kuis, **sertifikat (BK-2026-XXXXXX)** langsung terbit, siap dicetak/diunduh dan
diverifikasi publik dengan kodenya.

## Akun Demo

| Peran | Email | Kata Sandi |
| --- | --- | --- |
| Siswa | `demo@belajarku.id` | `belajarku-demo` |
| Mentor | `mentor@belajarku.id` | `belajarku-mentor` |
| Admin | `admin@belajarku.id` | `belajarku-admin` |

Kode sertifikat demo untuk halaman verifikasi publik: `BK-2026-DEMO01` (skor 92/100).
Siswa demo sudah menyelesaikan 2 kursus dan mulai dengan **1.000 poin** untuk ditukar.
Identitas demo ChainlySSO untuk SSO: `chainly@chainly.id` / `chainly-demo` (fiktif).

## Fitur

### Siswa
- **Beranda situs & katalog** — pencarian, daftar kategori (Programming / Data /
  Desain / Bisnis / Bahasa), filter level, filter gratis/berbayar, pengurutan, kartu
  kursus dengan rating, jumlah siswa, pelajaran, dan harga.
- **Pendaftaran** — kursus gratis langsung terdaftar; kursus berbayar melalui checkout
  simulasi (QRIS / transfer bank / e-wallet / kartu kredit).
- **Halaman kursus gaya Moodle** — breadcrumb `Home › My courses › Kursus`, tab
  (Kursus / Peserta / Nilai), bagian *Umum* dengan forum pengumuman & diskusi, lalu
  bagian **Topik 1, 2, …** berisi baris aktivitas berikon (Page, URL/Video, Quiz,
  Assignment, Forum) dan **checkbox penyelesaian**.
- **Pemutar pelajaran** — UI pemutar video placeholder (play/pause, timeline) atau
  halaman bacaan, tandai selesai, navigasi aktivitas sebelum/sesudah.
- **Kuis per modul** — halaman pengerjaan gaya Moodle: navigasi soal, pilihan ganda
  radio button, *Selesaikan Pengerjaan* → **banner skor langsung**
  ("Skor kamu: 80/100 — Lulus"), ulasan benar/salah, bisa diulang tanpa batas.
- **Tugas / proyek mini** — kumpulkan tautan atau jawaban, dapat XP.
- **Sertifikat digital** — terbit otomatis saat progres aktivitas 100% **dan** semua
  kuis modul lulus. Berisi nama siswa, judul kursus, tanggal terbit, skor akhir
  (rata-rata skor kuis terbaik), dan kode unik `BK-2026-XXXXXX`. Bisa dicetak/diunduh
  (PDF lewat print, atau berkas HTML mandiri) dan **diverifikasi publik** dengan kode.
- **Dashboard** — *Course overview* dengan tab **Sedang Berlangsung / Mendatang
  (Wishlist) / Selesai** dan progress bar, XP, streak harian, papan peringkat,
  notifikasi, serta blok kanan: kalender mini, acara mendatang, pengumuman terbaru,
  pengguna online.
- **Gradebook** per kursus, **daftar peserta**, wishlist, dan ulasan/rating kursus.

### Points, E-Wallet Vouchers & Security
- **500 points per completed course** (awarded once per course, idempotent), with a
  balance + earn/redeem **ledger history**. The demo student starts with 1,000 points
  from 2 completed courses.
- **Redeem simulated e-wallet vouchers** — GoPay / DANA / OVO:
  Rp10.000 = 500 points, Rp25.000 = 1.200, Rp50.000 = 2.300. Flow: wallet →
  denomination → destination phone (Indonesian format validated) → security step →
  voucher code `BK-GOPAY-XXXX-XXXX` (wallet name varies), stored in redemption
  history, points deducted, insufficient balance rejected.
  *Simulation/demo only — no real money, codes do not work in real e-wallet apps.*
- **Security step:** 6-digit **PIN** (set on first use, stored scrypt-hashed, wrong
  PIN rejected with a 5-attempt / 15-minute lockout) **and** real **TOTP 2FA**
  (RFC 6238, SHA-1, 6 digits/30 s — Google Authenticator/Authy compatible) with
  secret, `otpauth://` URI, QR-style display, and manual key in Security Settings.
  Redemption requires PIN + a valid TOTP code; wrong/expired codes are rejected.
- **Security Settings page:** set/change PIN, enable/disable 2FA, security activity
  log, and redemption history.

### ChainlySSO SSO (Demo Simulation)
- **"Masuk dengan ChainlySSO" / "Daftar dengan ChainlySSO"** buttons next to email login.
- Branded Chainly navy/gold authorization flow — *"ChainlySSO — Satu akun untuk semua
  aplikasi Chainly"* — simulating OAuth2/OIDC **authorization code flow with PKCE
  (S256) and state**: ChainlySSO email/password (demo `chainly@chainly.id` /
  `chainly-demo`, or register a new ChainlySSO) → **consent screen** (profile, email,
  BelajarKu points scopes; Izinkan/Batal) → redirect back with a code exchanged at
  `/sso/token` for signed **JWT id_token/access_token** (`client_id: belajarku`).
- First SSO login **auto-provisions** a BelajarKu account linked to the ChainlySSO
  ("Terhubung dengan ChainlySSO" badge); returning users go straight in. Wrong
  password is rejected; cancelling consent returns to login with a message.
- Profile/Security shows the linked ChainlySSO, connected apps (BelajarKu, Chainly
  SuperApp, ChainlyVerify), and revoke-connection. Logging out of BelajarKu only
  ends the local session; the ChainlySSO session can be ended separately.
- *Demo SSO simulation hosted by this server — no real external identity provider.*

### Poin, Voucher E-Wallet & Keamanan
- **500 poin per kursus selesai** (sekali per kursus, idempoten), dengan saldo +
  **riwayat ledger** masuk/keluar. Siswa demo mulai dengan 1.000 poin dari 2 kursus selesai.
- **Tukar voucher e-wallet simulasi** — GoPay / DANA / OVO:
  Rp10.000 = 500 poin, Rp25.000 = 1.200, Rp50.000 = 2.300. Alur: e-wallet → nominal →
  nomor HP tujuan (format Indonesia divalidasi) → langkah keamanan → kode voucher
  `BK-GOPAY-XXXX-XXXX` (nama wallet menyesuaikan), tersimpan di riwayat penukaran,
  poin terpotong, saldo tidak cukup ditolak.
  *Simulasi/demo saja — bukan uang sungguhan, kode tidak berlaku di aplikasi e-wallet asli.*
- **Langkah keamanan:** **PIN** 6 digit (diatur pertama kali, tersimpan ter-hash
  scrypt, PIN salah ditolak dengan batas 5 percobaan / kunci 15 menit) **dan**
  **2FA TOTP** sungguhan (RFC 6238, SHA-1, 6 digit/30 detik — kompatibel Google
  Authenticator/Authy) dengan secret, URI `otpauth://`, tampilan gaya QR, dan kunci
  manual di Pengaturan Keamanan. Penukaran wajib PIN + kode TOTP valid; kode
  salah/kedaluwarsa ditolak.
- **Halaman Pengaturan Keamanan:** atur/ganti PIN, aktif/nonaktif 2FA, log aktivitas
  keamanan, dan riwayat penukaran.

### SSO ChainlySSO (Simulasi Demo)
- Tombol **"Masuk dengan ChainlySSO" / "Daftar dengan ChainlySSO"** di samping login email.
- Alur otorisasi berbrand Chainly navy/gold — *"ChainlySSO — Satu akun untuk semua
  aplikasi Chainly"* — mensimulasikan OAuth2/OIDC **authorization code flow dengan
  PKCE (S256) dan state**: email/kata sandi ChainlySSO (demo `chainly@chainly.id` /
  `chainly-demo`, atau daftar ChainlySSO baru) → **layar persetujuan** (scope profil,
  email, poin BelajarKu; Izinkan/Batal) → redirect kembali dengan code yang ditukar di
  `/sso/token` menjadi **JWT id_token/access_token** bertanda tangan
  (`client_id: belajarku`).
- Login SSO pertama **membuat akun BelajarKu otomatis** yang terhubung ke ChainlySSO
  (badge "Terhubung dengan ChainlySSO"); pengguna lama langsung masuk. Kata sandi salah
  ditolak; membatalkan persetujuan kembali ke login dengan pesan.
- Profil/Keamanan menampilkan ChainlySSO terhubung, aplikasi terhubung (BelajarKu,
  Chainly SuperApp, ChainlyVerify), dan cabut koneksi. Keluar dari BelajarKu hanya
  mengakhiri sesi lokal; sesi ChainlySSO bisa diakhiri terpisah.
- *Simulasi SSO demo yang di-host server ini — bukan IdP eksternal sungguhan.*

### Mentor
- Studio mentor: buat/edit kursus (kursus baru berstatus *pending* menunggu moderasi
  admin), tambah modul topik, pelajaran/aktivitas, dan kuis beserta pertanyaannya.
- Daftar siswa dengan progres per kursus; statistik pendapatan simulasi (bruto,
  bagian mentor 70%, pendapatan per kursus, penjualan terakhir).

### Admin
- Statistik platform, moderasi kursus (tayangkan/tolak), moderasi ulasan
  (tampilkan/sembunyikan), kelola kategori (tambah/hapus dengan perlindungan
  kategori yang masih dipakai).

### Platform
- Toggle bahasa Indonesia / Inggris (ID | EN), responsif, drawer bisa dilipat.
- Auth dengan hashing scrypt + cookie sesi HttpOnly bertanda tangan, penegakan peran
  di setiap endpoint, validasi input, rate limiting, header keamanan (CSP, nosniff,
  anti-frame), dan query SQL berparameter di semua tempat.
- Terisi **10 kursus fiktif berbahasa Indonesia**, masing-masing 2 modul topik,
  6 pelajaran, 2 kuis (3 soal), satu tugas, ulasan, dan pembayaran. Siswa demo
  terdaftar di 3 kursus dengan progres nyata.

## Teknologi

- **Backend:** Node.js ≥ 22.5 + Express 4
- **Database:** SQLite lewat `node:sqlite` bawaan (tanpa dependensi native)
- **Frontend:** SPA vanilla HTML/CSS/JS (hash routing), tata letak gaya Moodle
  dengan biru `#0f6cbf` di atas abu-abu muda/putih
- **Tes:** test runner bawaan Node (`node --test`)

## Memulai

```bash
npm install
npm start          # http://localhost:3000
npm test           # jalankan rangkaian tes
npm run seed       # isi database bila masih kosong
```

Konfigurasi lewat environment variable (lihat `.env.example`): `PORT`,
`SESSION_SECRET`, `BELAJARKU_DB`, `NODE_ENV`. Database SQLite dibuat dan diisi
otomatis saat pertama jalan di `data/belajarku.db`.

Dokumentasi API lengkap ada di tabel *API Reference* pada bagian English di atas —
endpoint yang sama berlaku untuk kedua bahasa.

## Peta Jalan

- Payment gateway sungguhan (Midtrans/Xendit) dan invoice PDF
- Hosting video dengan signed URL dan pelacakan progres tontonan
- Forum diskusi berutas per kursus
- Jalur belajar / cohort dan kelas live terjadwal
- Notifikasi email dan berbagi sertifikat ke LinkedIn
- Opsi PostgreSQL untuk deployment multi-instance

## Lisensi

MIT — lihat [LICENSE](LICENSE).
