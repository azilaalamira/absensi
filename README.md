# Absensi SMKN 7 Makassar

Sistem absensi siswa **per mata pelajaran** dengan **QR dinamis** (kode berganti tiap 30 detik). Guru membuka sesi dan menampilkan QR, siswa memindai dan absen, sedangkan rekap, dashboard, dan pengajuan izin/sakit tersedia untuk guru, wali kelas, admin, dan kepala sekolah.

## Struktur folder
tes
```
absensi/
├─ backend/   API (Node.js, Express, Prisma, MySQL)
├─ frontend/  Tampilan (HTML + Tailwind)
└─ docs/      Dokumentasi, koleksi Postman, catatan desain
```

## Menjalankan backend

Kebutuhan: **Node.js 20+** dan **MySQL/MariaDB** (misalnya XAMPP, nyalakan MySQL-nya).

1. Buat database kosong, misalnya `absensi`.
2. Masuk ke folder backend dan siapkan konfigurasi:
   ```bash
   cd backend
   cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
   ```
   Buka `.env`, lalu isi `DATABASE_URL`, `JWT_SECRET` (minimal 32 karakter), dan `SEED_ADMIN_PASSWORD`.
3. Pasang dependensi dan siapkan database:
   ```bash
   npm install
   npm run db:migrate        # membuat tabel
   npm run db:seed           # membuat akun admin + tahun ajaran awal
   npm run db:seed-demo      # (opsional) data contoh untuk pengembangan
   ```
4. Jalankan:
   ```bash
   npm run dev
   ```
   API berjalan di `http://localhost:3000/api` (cek di `/api/health`).

## Data contoh (untuk pengembangan)

`npm run db:seed-demo` mengisi kelas, guru, siswa, mapel, jadwal, riwayat kehadiran tiga minggu terakhir, dan pengajuan, sehingga dashboard dan rekap tidak kosong. Aman dijalankan berulang. Untuk menghapusnya: `npm run db:hapus-demo`. **Hapus data contoh sebelum dipakai sungguhan.**

| Peran | Username | Password |
|---|---|---|
| Admin | `admin` | nilai `SEED_ADMIN_PASSWORD` di `.env` |
| Kepala sekolah | `demo-kepsek` | `Demo12345` |
| Guru (wali kelas) | `demo-g1` sampai `demo-g3` | `Demo12345` |
| Guru (pengampu) | `demo-g4` sampai `demo-g6` | `Demo12345` |
| Siswa | `demo-s101`, `demo-s201`, `demo-s301` | `Demo12345` |
| Siswa belum ganti password | `demo-baru` | `Demo12345` |

Sesi untuk hari ini sengaja belum dibuat; buka lewat tampilan guru atau `POST /api/sesi/buka`. Jadwal contoh hanya ada Senin sampai Jumat.

## Menjalankan frontend

Frontend berupa halaman statis. Buka folder `frontend` dengan ekstensi **Live Server** di VS Code (biasanya di `http://localhost:5500`). Pastikan alamat itu tercantum di `CORS_ORIGIN` pada `.env` backend.

## Dokumentasi

- [`docs/API.md`](docs/API.md): daftar endpoint, hak akses per peran, contoh request/respons, dan kode error.
- `docs/absensi.postman_collection.json` dan `docs/absensi.postman_environment.json`: impor ke Postman atau Thunder Client untuk mencoba semua endpoint.
- Catatan desain lain ada di folder [`docs`](docs).

## Aturan penting

- Persentase kehadiran = (Hadir + Terlambat) / (Hadir + Terlambat + Alpa). Izin dan Sakit tidak ikut dihitung.
- Akun siswa/guru dibuat otomatis (username = NIS/NIP) dengan password awal acak yang hanya tampil sekali dan wajib diganti saat login pertama.
- Pengajuan izin/sakit hanya untuk hari ini.