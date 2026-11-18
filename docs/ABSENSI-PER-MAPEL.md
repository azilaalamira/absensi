# Absensi per Mata Pelajaran (backend)

Mengikuti `fe_absensi/docs/prd-frontend.md` bagian 22. Satu catatan `Kehadiran` per **sesi** (jadwal + tanggal) per siswa.
Hari, jam, dan toleransi memakai **zona waktu sekolah** (`Pengaturan.zonaWaktu`) dan waktu server.

## Alur
1. Guru pengampu (atau admin) **membuka sesi** untuk jadwal hari ini → siswa dengan izin/sakit yang sudah disetujui langsung terisi.
2. Guru menampilkan **QR dinamis** (`GET /sesi/:id/qr`), frontend memuat ulang sebelum `berlakuHingga` (default tiap 30 dtk; kode periode sebelumnya masih diterima).
3. Siswa memindai QR → halaman `APP_URL/siswa/absen.html?sesi=ID&kode=KODE` (login dulu bila belum) → konfirmasi → `POST /api/absen`.
4. Sesi **ditutup** oleh guru, atau otomatis setelah `durasiSesiMenit` (server memeriksa tiap menit). Siswa yang belum tercatat → IZIN/SAKIT (bila ada pengajuan DISETUJUI) atau **ALPA**.
5. Ganti mapel = sesi baru = siswa absen lagi.

## Status
HADIR bila absen ≤ `jamMulai + toleransiMenit`; TERLAMBAT sesudahnya selama sesi masih terbuka. IZIN/SAKIT dari pengajuan; ALPA otomatis saat sesi ditutup.

## Endpoint — GURU / ADMIN / KEPSEK (`/api/sesi`)
| Method | Path | Akses | Keterangan |
|---|---|---|---|
| GET | `/hari-ini` | semua | Jadwal hari ini + status sesi. GURU: yang diampu (`?kelasWali=1` = jadwal kelas perwalian). ADMIN/KEPSEK: semua (`?kelasId=`). |
| POST | `/buka` `{ jadwalId }` | pengampu, ADMIN | Buka sesi (idempotent selama masih aktif). 409 bila bukan jadwal hari ini, hari libur, atau sesi sudah ditutup. |
| GET | `/:id` | pengampu, wali kelas, ADMIN, KEPSEK | Detail + daftar siswa (status/BELUM) + `ringkasan` per status. |
| GET | `/:id/qr` | pengampu, ADMIN | `{ kode, url, png (data URL), berlakuHingga, periodeDetik }`. |
| POST | `/:id/tutup` | pengampu, ADMIN | Tutup + tandai Alpa. |
| PUT | `/:id/siswa/:siswaId` `{ status, catatan }` | pengampu, wali kelas, ADMIN | Tandai/koreksi manual (catatan wajib, masuk log audit). |

## Endpoint — SISWA
| Method | Path | Keterangan |
|---|---|---|
| GET | `/api/saya/jadwal-hari-ini` | Per mapel: `status` = BELUM_DIBUKA, AKTIF, HADIR, TERLAMBAT, IZIN, SAKIT, ALPA, DITUTUP; `bisaAbsen`, `sesiId`. |
| POST | `/api/absen` `{ sesiId, kode }` | 201 tercatat; 409 bila sudah tercatat (berisi `kehadiran`) atau sesi tidak aktif; 400 kode QR salah/kedaluwarsa; 403 bukan kelas siswa. Rate limit 20/menit per akun. |
| GET | `/api/saya/riwayat` | Riwayat milik sendiri (`?dari=&sampai=&page=&limit=`). |

## Konfigurasi
`.env`: `APP_URL` (alamat halaman frontend untuk isi QR), `QR_PERIODE_DETIK` (default 30).
Paket baru: `qrcode`. Tidak ada perubahan skema database pada langkah ini.
