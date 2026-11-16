# Pengajuan Izin & Sakit (backend)

Akses: **SISWA** (milik sendiri), **GURU** (hanya kelas yang ia walikan), **ADMIN** (semua). **KEPSEK tidak punya akses** (data kesehatan: hanya siswa pengaju, wali kelas, admin).

## Alur
1. Siswa mengajukan → status `MENUNGGU`.
2. Wali kelas (atau admin) `setujui` / `tolak` (catatan opsional). Siswa bisa `batal` selama masih `MENUNGGU`.
3. Saat disetujui, kehadiran terisi otomatis untuk **semua sesi mapel** pada rentang tanggal:
   - sesi yang sudah ada: catatan dibuat bila belum ada; **ALPA otomatis (sumber SISTEM) dikoreksi** menjadi IZIN/SAKIT; HADIR/TERLAMBAT dan tanda manual tidak diubah;
   - sesi yang dibuka kemudian: terisi otomatis saat sesi dibuka.

## Endpoint (`/api/pengajuan`)
| Method | Path | Keterangan |
|---|---|---|
| POST | `/` | SISWA. `multipart/form-data`: `jenis` (IZIN/SAKIT), `tanggalMulai`, `tanggalSelesai` (YYYY-MM-DD), `alasan` (maks 1000), `lampiran` (0–3 berkas). |
| GET | `/` | Daftar sesuai peran. `?status=MENUNGGU\|DISETUJUI\|DITOLAK\|DIBATALKAN&jenis=&kelasId=&q=&page=&limit=`. `status=MENUNGGU` diurut terlama dulu (daftar "tertunda" wali kelas; jumlahnya di `meta.total`). |
| GET | `/:id` | Detail. 404 bila bukan milik/kelas Anda. |
| POST | `/:id/batal` | SISWA pemilik, hanya saat MENUNGGU. |
| POST | `/:id/setujui` `{ catatan? }` | Wali kelas siswa / ADMIN. Respons memuat `kehadiran: { dibuat, dikoreksi }`. |
| POST | `/:id/tolak` `{ catatan? }` | Wali kelas siswa / ADMIN. |
| GET | `/:id/lampiran/:lampiranId` | Unduh berkas (siswa pengaju, wali kelas, admin). |

## Aturan validasi
- Rentang maksimal 31 hari; tanggal mulai tidak boleh lebih dari `Pengaturan.batasHariMundur` hari ke belakang (zona waktu sekolah).
- Tidak boleh tumpang tindih dengan pengajuan `MENUNGGU`/`DISETUJUI` milik siswa yang sama (409). Pengajuan ditolak/dibatalkan tidak menghalangi pengajuan ulang.
- Lampiran wajib sesuai `lampiranSakitWajib` / `lampiranIzinWajib`.
- Lampiran: JPG, PNG, PDF; maks 2 MB per berkas, maks 3 berkas. Jenis berkas dicek dari **isi** berkas (bukan ekstensi).

## Keamanan lampiran
Berkas disimpan di `UPLOAD_DIR` (default `uploads/`) dengan nama acak, di luar folder publik, dan hanya bisa diambil lewat endpoint di atas.
Respons JSON tidak pernah memuat lokasi penyimpanan. **Frontend** mengambil lampiran dengan `fetch` + header `Authorization`, lalu menampilkannya sebagai blob
(`<img src>` biasa tidak bisa membawa token).

## Migrasi & konfigurasi
- Migrasi baru `20261105010000_pengajuan_waktu_proses` (kolom `Pengajuan.diprosesPada`): jalankan `npx prisma migrate dev`.
- `.env`: `UPLOAD_DIR="uploads"` (opsional). Di VPS, pastikan folder ini ikut dibackup (lampiran adalah bagian data sekolah).
- Persetujuan, penolakan, dan pembatalan tercatat di log audit.


## Perubahan aturan (terbaru)
- **Izin/sakit hanya untuk hari ini** (menurut zona waktu sekolah). Kirim `jenis`, `alasan`, dan lampiran saja; `tanggalMulai`/`tanggalSelesai` tidak perlu dikirim (otomatis hari ini). Bila dikirim dan bukan hari ini -> 400. Pengajuan untuk besok/minggu depan/kemarin ditolak.
- Satu siswa hanya boleh punya satu pengajuan MENUNGGU/DISETUJUI untuk hari ini (409 bila dobel).
- Pengaturan `batasHariMundur` tidak lagi dipakai.
