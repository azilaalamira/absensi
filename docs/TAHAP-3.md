# Tahap 3 — Autentikasi & Data Master (tambahan)

Semua endpoint di bawah butuh header `Authorization: Bearer <token>` dan peran **ADMIN**, kecuali disebut lain.

## Auth
| Method | Path | Keterangan |
|---|---|---|
| POST | `/api/auth/logout` | Mencabut token aktif (204). Boleh dipanggil sebelum ganti password. |
| POST | `/api/auth/ganti-password` | Password baru min. 8 karakter dan harus beda dari yang lama. Mengembalikan token baru. |

**Wajib ganti password:** selama `mustChangePassword = true`, semua endpoint selain `/auth/me`, `/auth/ganti-password`, `/auth/logout`
membalas **403** dengan `{ "code": "GANTI_PASSWORD" }`. Frontend harus mengarahkan ke halaman ganti password saat menerima kode ini.

## Pengguna — `/api/pengguna`
- `GET /` (`?q=&role=&page=&limit=`), `GET /:id`
- `POST /` `{ username, nama, role: ADMIN|KEPSEK, password }` — akun SISWA/GURU dibuat lewat Data Siswa / Data Guru.
- `PUT /:id` `{ username?, nama?, role?, aktif? }` — akun SISWA/GURU hanya boleh ubah `aktif`. Admin tidak bisa menonaktifkan/mengubah peran akunnya sendiri.
- `POST /:id/reset-password` — siswa/guru: kembali ke NIS/NIP; admin/kepsek: wajib `{ passwordBaru }`. Pengguna wajib ganti password lagi.
- `DELETE /:id` — ditolak bila akun siswa/guru atau sudah punya riwayat aktivitas (nonaktifkan saja).

## Pencabutan token otomatis
Token login lama langsung tidak berlaku saat: password diganti/direset, logout, akun dinonaktifkan, siswa pindah kelas,
guru diganti/dipindah sebagai wali kelas. Ubah nama/NIS/NIP/status siswa & guru ikut tersinkron ke akun loginnya.

## Impor siswa — `/api/siswa/impor`
- `GET /template` — unduh berkas contoh `.xlsx`.
- `POST /?mode=pratinjau` (default) — validasi tanpa menyimpan. Respons: `{ total, valid, gagal, baris: [{ baris, nis, nama, jk, kelas, ok, galat[] }] }`.
- `POST /?mode=simpan` — simpan baris valid. Respons: `{ total, berhasil, gagal, baris_gagal[] }`.
- Kirim `multipart/form-data` dengan field `file` (.xlsx, maks 2 MB, maks 500 baris). Kolom: `NIS`, `Nama`, `JK` (L/P), `Kelas` (opsional, nama kelas di tahun ajaran aktif).
- Password awal akun = NIS dan wajib diganti saat login pertama.
- Catatan frontend: `api()` di `api.js` memaksa `Content-Type: application/json`; untuk unggah berkas jangan set header itu (biarkan browser mengisi).

## Pengaturan — `/api/pengaturan`
Field baru: `lampiranIzinWajib` (bool), `batasHariMundur` (0–60), `zonaWaktu` (`Asia/Jakarta|Asia/Makassar|Asia/Jayapura`).
Nilai divalidasi rentangnya dan setiap perubahan masuk log audit.

## Migrasi
`npm install` lalu `npx prisma migrate dev` (menerapkan `20261105000000_pengaturan_kebijakan`).


## Password awal (diperbarui)
Password awal siswa/guru kini **acak** (mis. `k7qxm-2pdwn`), bukan NIS/NIP. Ditampilkan **sekali**:
- `POST /api/siswa` dan `POST /api/guru` -> respons berisi `passwordAwal`.
- `POST /api/pengguna/:id/reset-password` (tanpa `passwordBaru`, untuk siswa/guru) -> respons berisi `passwordAwal`.
- `POST /api/siswa/impor?mode=simpan` -> respons berisi `akun_baru: [{nis, nama, kelas, passwordAwal}]`; tambahkan `&format=xlsx` untuk mengunduh daftar akun sebagai Excel (sheet "Akun Baru" dan "Gagal").
Password tidak disimpan selain sebagai hash dan tidak masuk log audit. Bila hilang, admin cukup mereset.
