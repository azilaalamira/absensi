# Rekap, Dashboard, Ekspor & Log Audit (backend)

## Aturan perhitungan (penting, sepakati dulu dengan pihak sekolah)
- **Satuan hitung = sesi mata pelajaran** (satu catatan `Kehadiran` per siswa per sesi). Tidak ada "kehadiran harian" tunggal.
- Rekap & tren hanya menghitung sesi yang sudah **DITUTUP** (semua siswa sudah punya catatan). Sesi yang masih dibuka hanya tampil di dashboard hari ini.
- **% kehadiran = (Hadir + Terlambat) ÷ (Hadir + Terlambat + Alpa) × 100.** Izin dan Sakit bukan hadir, tetapi **tidak dihitung** dalam persentase (hanya Alpa yang menurunkannya). Respons memuat `total` (semua catatan) dan `dinilai` (pembagi persentase). Siswa yang seluruhnya Izin/Sakit mendapat `persen: null`. Penilaian persen rendah baru berlaku bila `dinilai` ≥ 5.
- **Perlu perhatian** bila: % kehadiran < `ambangKehadiran` (hanya jika siswa punya ≥ 5 sesi), **atau** Terlambat ≥ `ambangTerlambat`, **atau** Alpa ≥ `ambangAlpa` dalam periode. Ketiga ambang diatur admin di `PUT /api/pengaturan` (default 75 / 3 / 3).
- Semua tanggal dan jam memakai **zona waktu sekolah** (`Pengaturan.zonaWaktu`).

## Hak akses
| Peran | Rekap/ekspor | Dashboard |
|---|---|---|
| ADMIN, KEPSEK | seluruh sekolah (KEPSEK hanya baca) | seluruh sekolah |
| GURU wali kelas | kelas perwalian, semua mapel | kelas perwalian |
| GURU pengampu | kelas yang diajar, **hanya sesi mapelnya sendiri** (`hanyaMapelSaya: true`) | kosong bila bukan wali |
| SISWA | hanya `/api/saya/rekap` dan `/api/saya/riwayat` | — |

Kelas di luar lingkup → 403 (rekap/dashboard) atau 404 (detail siswa).

## Periode (rekap, tren, perbandingan, ekspor)
Pilih salah satu: `?bulan=YYYY-MM` · `?dari=YYYY-MM-DD&sampai=YYYY-MM-DD` · `?tahunAjaranId=` (semester). Tanpa parameter: awal bulan ini sampai hari ini. Maksimal 366 hari.

## Rekap — `/api/rekap` (ADMIN, KEPSEK, GURU)
- `GET /kelas?kelasId=&mapelId=` → `{ periode, kelas, mapel, hanyaMapelSaya, ambang, totalSesi, ringkasan, siswa[] }`; tiap siswa memuat `hadir, terlambat, izin, sakit, alpa, total, persen, perhatian[]`.
- `GET /siswa/:id?page=&limit=` → ringkasan + riwayat per sesi (`waktuAbsen` UTC, `waktuAbsenLokal` zona sekolah, `sumber`: QR/PENGAJUAN/MANUAL/SISTEM, `catatan`).
- `GET /ekspor?mode=ringkasan|harian|detail&kelasId=&mapelId=` → berkas `.xlsx`. Tanpa `kelasId`: satu sheet per kelas yang punya data (maks 60), sesuai hak akses.
  - `ringkasan`: satu baris per siswa (Hadir…Alpa, total, %).
  - `harian`: kolom per tanggal; sel berisi jumlah sesi per status, mis. `H3 T1 A1`.
  - `detail`: satu baris per siswa per sesi, waktu absen dalam zona sekolah.
  - Ekspor tercatat di log audit (`EKSPOR`). Batas 50.000 baris per kelas.
- Siswa: `GET /api/saya/rekap` → ringkasan + per mapel + penanda perhatian.

## Dashboard — `/api/dashboard`
- `GET /hari-ini?kelasId=` → per kelas dan per sesi mapel: `keadaan` (BELUM_DIBUKA, DIBUKA, DITUTUP, TIDAK_DIBUKA = jam sudah lewat tanpa sesi), jumlah per status dan `belum` (belum absen pada sesi yang sedang dibuka; `null` bila belum dibuka). Juga `sesiAktif`, `sesiTidakDibuka`, `pengajuanTertunda` (`null` untuk KEPSEK). Persentase hari ini memakai "belum absen" sebagai bagian pembagi. Daftar nama siswa yang belum absen: `GET /api/sesi/:id`.
- `GET /tren?per=hari|minggu|bulan&kelasId=&mapelId=` → `seri[{ label, hadir…alpa, total, persen }]`. Default: 14 hari / 8 minggu / 12 bulan terakhir. Label minggu = tanggal Senin.
- `GET /perbandingan` → per kelas, ditandai `dibawahAmbang`.
- `GET /perlu-perhatian?hari=30&kelasId=&limit=` → siswa + `alasan[]` (PERSEN_RENDAH, SERING_TERLAMBAT, ALPA_BERULANG).

## Log audit — `/api/audit` (hanya ADMIN, hanya baca)
`GET /?aksi=&entitas=&userId=&dari=&sampai=&page=&limit=` (tanggal menurut zona sekolah) dan `GET /pilihan` (nilai untuk dropdown filter). `sebelum`/`sesudah` dikembalikan sebagai objek. Tidak ada endpoint ubah/hapus log. Aksi yang tercatat antara lain: koreksi dan tanda manual kehadiran, setujui/tolak/batal pengajuan, perubahan akun, reset password, perubahan pengaturan, impor siswa, ekspor rekap.

## Migrasi
`20261110000000_ambang_perhatian` (kolom `Pengaturan.ambangTerlambat`, `ambangAlpa`): jalankan `npx prisma migrate dev`. Tidak ada paket baru.
