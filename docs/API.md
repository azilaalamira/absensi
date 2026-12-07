# Dokumentasi API SIHADIR

Sistem Informasi Kehadiran Siswa SMKN 7 Makassar. API ini dipakai oleh seluruh halaman web (siswa, guru, kepala sekolah, admin) dan dapat dipakai oleh klien lain (mis. aplikasi mobile).

- **Base URL**: `http://localhost:3000/api` (port dari `PORT`)
- **Format**: JSON (`Content-Type: application/json`), kecuali unggah berkas (`multipart/form-data`) dan unduhan Excel.
- **Bahasa**: pesan galat dalam Bahasa Indonesia.
- **Cek hidup**: `GET /api/health` → `{ "status": "ok" }` (tanpa login)

## Daftar isi

1. [Konsep dasar](#1-konsep-dasar)
2. [Autentikasi](#2-autentikasi)
3. [Absensi: alur sesi dan QR](#3-absensi-alur-sesi-dan-qr)
4. [Sesi absensi (guru/admin)](#4-sesi-absensi-guruadmin)
5. [Siswa](#5-endpoint-siswa)
6. [Pengajuan izin dan sakit](#6-pengajuan-izin-dan-sakit)
7. [Rekap dan ekspor](#7-rekap-dan-ekspor)
8. [Dashboard](#8-dashboard)
9. [Data master (admin)](#9-data-master)
10. [Aksi massal dan impor (admin)](#10-aksi-massal-dan-impor-admin)
11. [Pengguna, pengaturan, audit, foto](#11-pengguna-pengaturan-audit-dan-foto)
12. [Lampiran: aturan perhitungan, enum, env](#12-lampiran)

---

## 1. Konsep dasar

### 1.1 Peran dan hak akses

| Peran | Cakupan |
|---|---|
| `ADMIN` | Seluruh sekolah; satu-satunya yang boleh mengubah data master, pengaturan, pengguna, dan melihat log audit. |
| `KEPSEK` | Baca seluruh sekolah (sesi, rekap, dashboard, data master). Tidak punya akses ke pengajuan izin/sakit. |
| `GURU` | **Wali kelas**: semua mapel di kelas perwaliannya (mengoreksi kehadiran, memproses izin/sakit). **Pengampu**: hanya sesi mapel miliknya di kelas yang ia ajar. Tidak melihat NIP dan email guru lain. |
| `SISWA` | Hanya data milik sendiri. |

Ringkasan akses per kelompok endpoint:

| Kelompok | ADMIN | KEPSEK | GURU | SISWA |
|---|:-:|:-:|:-:|:-:|
| `/auth/*`, `/foto` (milik sendiri) | ✔ | ✔ | ✔ | ✔ |
| `/saya/*`, `/absen` | | | | ✔ |
| `/sesi/*` | ✔ | baca | ✔ | |
| `/pengajuan` | ✔ | | wali kelas | milik sendiri |
| `/rekap/*`, `/dashboard/*` | ✔ | ✔ | ✔ (terbatas) | |
| Data master, baca (`GET`) | ✔ | ✔ | ✔ (siswa terbatas) | |
| Data master, tulis; `/siswa/*` massal; impor; `/pengguna`; `/audit`; `PUT /pengaturan` | ✔ | | | |

### 1.2 Header

```
Authorization: Bearer <token>
Content-Type: application/json
```

### 1.3 Format galat

Semua galat memakai satu bentuk:

```json
{ "message": "Data tidak valid", "errors": { "nis": "NIS 3-30 karakter ..." }, "code": "GANTI_PASSWORD" }
```

`errors` (galat per kolom) dan `code` (kode mesin) hanya ada bila relevan.

| Status | Arti |
|---|---|
| 400 | Data tidak valid (`errors` berisi alasan per kolom), JSON rusak, berkas ditolak |
| 401 | Belum login, token tidak valid/kedaluwarsa, atau sesi login sudah dicabut |
| 403 | Tidak punya akses, atau wajib ganti password (`code: "GANTI_PASSWORD"`) |
| 404 | Data tidak ditemukan (atau bukan milik Anda) |
| 409 | Konflik aturan (mis. sesi sudah ditutup, data masih dipakai, duplikat) |
| 429 | Terlalu banyak permintaan (pembatas laju) |
| 500 | Kesalahan server |

Kode galat khusus yang dipakai klien: `GANTI_PASSWORD`, `LOKASI_DIPERLUKAN`, `LOKASI_LEMAH`, `LOKASI_JAUH`, `PERANGKAT_TIDAK_DIKENALI`, `PERANGKAT_BEDA`, `PERANGKAT_DIPAKAI`.

### 1.3a Validasi bidang

Tipe bidang pada tabel body: `s` teks (dipangkas, tidak boleh kosong), `i` bilangan bulat, `n` desimal, `b` boolean, `d` tanggal/waktu ISO, `t` jam `HH:mm`. Akhiran `?` = opsional (boleh `null`). Bidang yang tidak dikenal diabaikan.

### 1.4 Paginasi

Endpoint daftar menerima `?page=` (mulai 1) dan `?limit=` (bawaan 20, maksimum 100) dan mengembalikan:

```json
{ "data": [ ... ], "meta": { "page": 1, "limit": 20, "total": 134, "totalPages": 7 } }
```

### 1.5 Waktu dan tanggal

- Semua perhitungan hari dan jam memakai **zona waktu sekolah** (`Pengaturan.zonaWaktu`: `Asia/Jakarta`, `Asia/Makassar`, atau `Asia/Jayapura`), bukan jam server atau jam HP. Klien tidak boleh menentukan sendiri apakah sesi masih terbuka.
- Hari sekolah **Senin–Jumat**. Sabtu/Minggu otomatis libur. Hari libur lain dicatat di `/hari-libur`.
- Tanggal ditulis `YYYY-MM-DD`; jam `HH:mm`; stempel waktu dalam ISO 8601 (UTC).

### 1.6 Pembatas laju

| Endpoint | Batas |
|---|---|
| `POST /auth/login` | 10 percobaan gagal / 15 menit / IP |
| `POST /absen` | 20 / menit / akun |
| `POST /pengajuan` | 20 / jam / akun |
| `POST /foto` | 10 / menit / akun |

### 1.7 Pencabutan token

Token JWT (HS256, masa berlaku `JWT_EXPIRES`, bawaan 8 jam) dicek ke database pada setiap permintaan. Token langsung tidak berlaku (401) bila: akun dinonaktifkan, password diganti atau direset, pengguna logout, siswa dipindah kelas, atau guru diganti sebagai wali.

---

## 2. Autentikasi

### `POST /auth/login`
Tanpa token.

```json
{ "username": "demo-g1", "password": "••••••••", "peran": "GURU" }
```

`peran` opsional (`ADMIN|GURU|KEPSEK|SISWA`); bila dikirim harus sama dengan peran akun. Username siswa = NIS, guru = NIP.

**200**
```json
{ "token": "eyJ...", "user": { "id": 12, "nama": "Hj. Sitti Nurhaliza", "username": "demo-g1", "role": "GURU", "mustChangePassword": false } }
```
**401** `Username atau password salah` (pesan sama untuk username tak dikenal, password salah, akun nonaktif, dan peran tidak sesuai). Setiap login gagal masuk log audit (`LOGIN_GAGAL`).

Bila `mustChangePassword: true`, semua endpoint selain `/auth/me`, `/auth/ganti-password`, `/auth/logout` menjawab **403 `code: "GANTI_PASSWORD"`**.

### `GET /auth/me`
Profil singkat pemilik token (bentuk `user` seperti di atas).

### `POST /auth/ganti-password`
```json
{ "passwordLama": "...", "passwordBaru": "minimal8karakter" }
```
Password baru minimal 8 karakter dan harus berbeda. **200** mengembalikan `{ token, user }` baru; token lama otomatis tidak berlaku.

### `POST /auth/logout`
**204**. Mencabut token aktif. Login/logout **staf** dicatat di log audit (`LOGIN`, `LOGOUT`); siswa tidak dicatat (cukup kolom "login terakhir").

---

## 3. Absensi: alur sesi dan QR

Alur lengkap satu pertemuan mapel:

1. **Guru membuka sesi** pada jadwalnya: `POST /sesi/buka` `{ jadwalId }`.
2. **Guru menampilkan QR** ke kelas: `GET /sesi/:id/qr` dipanggil ulang sebelum `berlakuHingga` (kode berganti tiap `periodeDetik`, bawaan 30 detik).
3. **Siswa memindai QR**; halaman tujuan membawa `?sesi=<id>&kode=<kode>`. Klien mengirim `POST /absen` `{ sesiId, kode }`.
4. **Guru memantau** lewat `GET /sesi/:id` dan bila perlu mengoreksi: `PUT /sesi/:id/siswa/:siswaId`.
5. **Sesi ditutup** manual (`POST /sesi/:id/tutup`) atau otomatis oleh server (dicek tiap menit). Saat ditutup, siswa yang belum tercatat menjadi **Alpa** (atau **Izin/Sakit** bila ada pengajuan disetujui).

### Aturan jendela sesi

| Aturan | Nilai |
|---|---|
| Sesi menerima absen selama | `Pengaturan.durasiSesiMenit` (bawaan 15 menit) sejak dibuka |
| Dibuka lebih awal | paling awal **15 menit sebelum jam mulai** pelajaran (ditolak 409 bila lebih awal) |
| Dibuka sebelum jam mulai | jendela dihitung **dari jam mulai**: dibuka 09:53 untuk jam 10:15 → menerima absen sampai 10:30 |
| Membuka setelah jam pelajaran berakhir | **guru ditolak** (409); **admin** masih boleh |
| Satu sesi per jadwal per tanggal | membuka ulang sesi yang masih aktif mengembalikan sesi yang sama (idempoten) |
| Status **Terlambat** | hanya untuk mapel **pertama** hari itu bila absen lewat `jamMulai + toleransiMenit`; mapel berikutnya = Hadir |

### `POST /absen` (SISWA)

```json
{ "sesiId": 41, "kode": "A1B2C3D4", "lat": -5.138448, "lng": 119.409391, "akurasi": 18, "perangkat": "uuid-perangkat-dari-localStorage" }
```

| Bidang | Wajib | Keterangan |
|---|---|---|
| `sesiId` | ya | ID sesi |
| `kode` | ya | 8 karakter heksadesimal dari QR (kode periode sebelumnya masih diterima) |
| `lat`, `lng`, `akurasi` | bila `lokasiWajib` | koordinat dan galat GPS (meter) |
| `perangkat` | bila `perangkatTunggal` | ID perangkat (16–100 karakter) yang dibuat browser siswa |

**201** `{ "status": "HADIR", "waktuAbsen": "...", "sumber": "QR", "mapel": "Matematika", "jamMulai": "07:00" }`

| Status | Penyebab |
|---|---|
| 400 | QR tidak valid/kedaluwarsa; `LOKASI_DIPERLUKAN`; `LOKASI_LEMAH` (galat GPS > 200 m); `PERANGKAT_TIDAK_DIKENALI` |
| 403 | Sesi bukan untuk kelas siswa; `LOKASI_JAUH` (di luar radius); `PERANGKAT_BEDA` (akun terikat HP lain); `PERANGKAT_DIPAKAI` (HP dipakai akun lain) |
| 404 | Sesi tidak ditemukan |
| 409 | Sesi belum dibuka/sudah ditutup; atau sudah tercatat (`kehadiran` berisi catatan yang ada) |

Waktu absen dan status ditentukan **server**. Aturan lokasi/perangkat hanya berlaku untuk absen QR (izin/sakit lewat pengajuan tidak diperiksa).

---

## 4. Sesi absensi (guru/admin)

Akses: `ADMIN`, `GURU`, `KEPSEK` (KEPSEK hanya baca). Kelola (buka/tutup/QR/batal) = guru pengampu jadwal itu atau admin. Koreksi = pengampu, wali kelas, atau admin.

### `GET /sesi/hari-ini`
Jadwal hari ini beserta status sesi dan ringkasan kehadiran.

Query: `kelasId` (opsional); untuk GURU `kelasWali=1` menampilkan jadwal kelas perwaliannya (bawaan: jadwal yang ia ampu).

```json
{
  "tanggal": "2026-12-03", "hariLibur": null,
  "data": [{
    "jadwalId": 1599, "kelas": { "id": 5, "nama": "DEMO X-A" }, "mapel": { "id": 3, "nama": "Matematika" }, "guru": { "id": 2, "nama": "Hj. Sitti Nurhaliza" },
    "jamMulai": "07:00", "jamSelesai": "08:30", "ruang": "R.101",
    "sesi": { "id": 41, "status": "DIBUKA", "aktif": true, "dibukaPada": "...", "ditutupPada": null, "berakhirPada": "..." },
    "ringkasan": { "hadir": 20, "terlambat": 1, "izin": 0, "sakit": 1, "alpa": 0, "total": 31 }
  }]
}
```
`sesi` dan `ringkasan` bernilai `null` bila belum dibuka. `data` kosong dan `hariLibur` berisi keterangan pada hari libur/akhir pekan.
`sesi.aktif` = masih menerima absen (sudah memperhitungkan aturan jendela di atas); `berakhirPada` = batas akhir absen.

### `GET /sesi/jadwal-minggu`
Jadwal mengajar satu pekan (tahun ajaran aktif). GURU: yang ia ampu. Query `kelasId`.
```json
{ "data": [ { "hari": "SENIN", "jamMulai": "07:00", "jamSelesai": "08:30", "mapel": "Matematika", "kelas": "DEMO X-A", "ruang": "R.101" } ] }
```

### `POST /sesi/buka`
```json
{ "jadwalId": 1599 }
```
**201** (sesi baru) atau **200** (sesi aktif yang sudah ada) → objek `sesi` seperti di atas. Siswa dengan pengajuan izin/sakit yang disetujui langsung terisi.

| 409 | Penyebab |
|---|---|
| `Jadwal ini bukan untuk hari ini` | hari jadwal ≠ hari ini |
| `Hari ini adalah hari libur` | |
| `Tahun ajaran kelas ini tidak aktif ...` | |
| `Sesi hari ini sudah ditutup` | sesi hari ini sudah ada tetapi tidak aktif |
| `Sesi baru bisa dibuka mulai pukul 06:45 ...` | lebih dari 15 menit sebelum jam mulai |
| `Jam pelajaran sudah berakhir ...` | guru membuka setelah jam selesai (admin boleh) |

403 bila bukan guru pengampu/admin.

### `GET /sesi/:id`
Detail sesi dan daftar siswa kelas.
```json
{
  "id": 41, "status": "DIBUKA", "aktif": true, "dibukaPada": "...", "ditutupPada": null, "berakhirPada": "...",
  "tanggal": "2026-12-03", "kelas": { "id": 5, "nama": "DEMO X-A" }, "mapel": "Matematika", "guru": "Hj. Sitti Nurhaliza",
  "jamMulai": "07:00", "jamSelesai": "08:30", "ruang": "R.101",
  "ringkasan": { "HADIR": 20, "TERLAMBAT": 1, "IZIN": 0, "SAKIT": 1, "ALPA": 0, "BELUM": 9 },
  "siswa": [ { "id": 1089, "nis": "demo-s101", "nama": "Ahmad Fauzi", "jk": "L", "status": "HADIR", "waktuAbsen": "...", "sumber": "QR", "catatan": null } ]
}
```
`status` per siswa: `HADIR | TERLAMBAT | IZIN | SAKIT | ALPA | BELUM` (BELUM = belum ada catatan).

### `GET /sesi/:id/qr`
Hanya pengampu/admin dan hanya saat sesi aktif (409 `Sesi tidak sedang dibuka`).
```json
{ "sesiId": 41, "kode": "A1B2C3D4", "url": "https://.../absen?sesi=41&kode=A1B2C3D4", "berlakuHingga": "2026-12-03T00:00:30.000Z", "periodeDetik": 30, "png": "data:image/png;base64,..." }
```
Panggil ulang sebelum `berlakuHingga`. URL memakai `ABSEN_URL` (atau `APP_URL` + `/absen`).

### `POST /sesi/:id/tutup`
**200** `{ "message": "Sesi ditutup", "izin": 1, "alpa": 8 }` (jumlah baris izin/sakit otomatis dan alpa yang dibuat). 409 bila sudah ditutup.

### `POST /sesi/:id/batal`
Membatalkan sesi yang terbuka tidak sengaja: sesi **dihapus** dan jadwal kembali "Belum dibuka". Hanya pengampu/admin, hanya bila status `DIBUKA` dan **belum ada siswa Hadir/Terlambat** (409 selain itu). Tercatat sebagai `SESI_BATAL`.

### `PUT /sesi/:id/siswa/:siswaId`
Tandai atau koreksi kehadiran satu siswa (siswa tanpa HP, dispensasi, Alpa → Hadir). **Catatan wajib.**
```json
{ "status": "IZIN", "catatan": "Izin, diberitahukan kepada guru" }
```
`status`: `HADIR|TERLAMBAT|IZIN|SAKIT|ALPA`. **200** mengembalikan catatan kehadiran (`sumber: "MANUAL"`). Tercatat di log audit (`TANDAI_MANUAL` bila baru, `KOREKSI` bila mengubah).

---

## 5. Endpoint siswa

Semua khusus `SISWA` (data milik sendiri).

### `GET /saya/profil`
```json
{ "nama": "Putri Saputra", "nis": "demo-s106", "jk": "P", "zonaWaktu": "Asia/Makassar",
  "kelas": { "id": 5, "nama": "DEMO X-A", "tingkat": "X", "jurusan": "...", "waliKelas": "Hj. Sitti Nurhaliza" },
  "tahunAjaran": { "id": 1, "nama": "2026/2027", "semester": "GANJIL", "mulai": "2026-07-13", "selesai": "2026-12-19" } }
```

### `GET /saya/jadwal-hari-ini`
```json
{ "tanggal": "2026-12-03", "hariLibur": null, "data": [{
  "jadwalId": 1599, "mapel": "Matematika", "guru": "Hj. Sitti Nurhaliza", "jamMulai": "07:00", "jamSelesai": "08:30", "ruang": "R.101",
  "sesiId": 41, "status": "AKTIF", "waktuAbsen": null, "bisaAbsen": true, "fase": "BERJALAN" }] }
```
- `status`: `BELUM_DIBUKA | AKTIF | HADIR | TERLAMBAT | IZIN | SAKIT | ALPA | DITUTUP`. `bisaAbsen` = sesi aktif dan siswa belum tercatat.
- `fase` (menurut jam sekolah di server): `BELUM_MULAI | BERJALAN | LEWAT`. Klien memakainya, bukan jam HP.

### `GET /saya/jadwal`
Jadwal pekanan kelas siswa: `{ "kelas": "DEMO X-A", "data": [ { "hari", "jamMulai", "jamSelesai", "mapel", "guru", "ruang" } ] }`.

### `GET /saya/riwayat`
Query: `dari`, `sampai` (`YYYY-MM-DD`), `status`, `mapelId`, `page`, `limit`.
```json
{ "data": [ { "id": 9001, "tanggal": "2026-12-03", "mapel": "Matematika", "jamMulai": "07:00", "status": "HADIR", "waktuAbsen": "...", "sumber": "QR", "catatan": null } ], "meta": { ... } }
```

### `GET /saya/rekap`
Query periode: `bulan=YYYY-MM` | `dari` + `sampai` | `tahunAjaranId` (bawaan: bulan ini). Lihat [12.1](#121-perhitungan-persentase-kehadiran).
```json
{ "periode": { "dari": "2026-12-01", "sampai": "2026-12-03" },
  "ringkasan": { "hadir": 40, "terlambat": 1, "izin": 0, "sakit": 0, "alpa": 7, "total": 48, "dinilai": 48, "persen": 85.4 },
  "perhatian": [ "SERING_TERLAMBAT" ], "ambangKehadiran": 75, "minSesiPersen": 5,
  "perMapel": [ { "mapelId": 3, "mapel": "Matematika", "hadir": 10, "...": 0 } ] }
```

---

## 6. Pengajuan izin dan sakit

Akses: `SISWA` (milik sendiri), `GURU` (kelas yang ia walikan), `ADMIN` (semua). KEPSEK tidak punya akses. Pengaju dan pemroses saja yang bisa melihat lampiran; pengajuan orang lain menjawab 404.

### `POST /pengajuan` (SISWA) — `multipart/form-data`

| Field | Keterangan |
|---|---|
| `jenis` | `IZIN` atau `SAKIT` |
| `alasan` | teks, maksimal 1000 karakter |
| `lampiran` | 0–3 berkas (JPG/PNG/PDF, maks 2 MB masing-masing; tipe diperiksa dari **isi** berkas). Wajib bila `lampiranSakitWajib` / `lampiranIzinWajib` aktif |

Pengajuan **hanya untuk hari ini** (zona waktu sekolah); tanggal tidak perlu dikirim (bila dikirim harus hari ini). 409 bila sudah ada pengajuan menunggu/disetujui hari ini.

**201**
```json
{ "id": 7, "jenis": "SAKIT", "tanggalMulai": "2026-12-03", "tanggalSelesai": "2026-12-03", "alasan": "Demam", "status": "MENUNGGU",
  "catatanProses": null, "diprosesPada": null, "diprosesOleh": null, "createdAt": "...",
  "siswa": { "id": 1095, "nis": "demo-s106", "nama": "Putri Saputra", "kelas": { "id": 5, "nama": "DEMO X-A" } },
  "lampiran": [ { "id": 3, "namaFile": "surat.jpg", "tipe": "image/jpeg", "ukuran": 120344 } ] }
```

### `GET /pengajuan`
Query: `status` (`MENUNGGU|DISETUJUI|DITOLAK|DIBATALKAN`), `jenis`, `kelasId`, `q` (nama/NIS; guru/admin), `page`, `limit`. Status `MENUNGGU` diurutkan dari yang terlama.

### `GET /pengajuan/:id`
Detail (bentuk objek di atas).

### `POST /pengajuan/:id/batal` (SISWA)
Membatalkan selama masih `MENUNGGU` (409 bila sudah diproses).

### `POST /pengajuan/:id/setujui` · `POST /pengajuan/:id/tolak` (GURU wali kelas / ADMIN)
```json
{ "catatan": "Semoga lekas sembuh" }
```
`catatan` opsional, maksimal 500 karakter. Respons = pengajuan + `kehadiran`:
```json
{ "...": "...", "kehadiran": { "dibuat": 3, "dikoreksi": 1 } }
```
Saat **disetujui**: sesi hari itu yang sudah ada diberi catatan `IZIN/SAKIT` (sumber `PENGAJUAN`); `ALPA` otomatis sistem dikoreksi; `HADIR/TERLAMBAT` dan tanda manual **tidak diubah**. Sesi yang dibuka kemudian terisi otomatis. 409 bila sudah diproses atau dibatalkan.

### `GET /pengajuan/:id/lampiran/:lampiranId`
Mengirim berkas (`Content-Type` asli, `Cache-Control: private, no-store`). Ambil dengan header `Authorization`, lalu tampilkan sebagai blob (tidak ada URL publik).

---

## 7. Rekap dan ekspor

Akses: `ADMIN`, `KEPSEK` (seluruh sekolah), `GURU` (kelas perwalian: semua mapel; kelas yang diajar: hanya mapel miliknya, ditandai `hanyaMapelSaya: true`). Hanya **sesi yang sudah DITUTUP** yang dihitung.

**Parameter periode (dipakai bersama)**: `tahunAjaranId` | `bulan=YYYY-MM` | `dari` + `sampai` (`YYYY-MM-DD`). Tanpa parameter: awal bulan ini sampai hari ini. Rentang maksimal 366 hari.

### `GET /rekap/kelas-saya`
Kelas yang boleh dipilih menurut peran.
```json
{ "data": [ { "id": 5, "nama": "DEMO X-A", "wali": true } ] }
```
`wali` = pemakai adalah wali kelas itu (ADMIN/KEPSEK selalu `true`).

### `GET /rekap/kelas`
Query: `kelasId` (**wajib**), `mapelId`, periode. Rekap per siswa.
```json
{ "periode": { "dari": "...", "sampai": "..." },
  "kelas": { "id": 5, "nama": "DEMO X-A", "tingkat": "X", "jurusan": "...", "wali": { "id": 2, "nama": "..." } }, "mapel": null, "hanyaMapelSaya": false,
  "ambang": { "kehadiran": 75, "terlambat": 3, "alpa": 3 }, "totalSesi": 12,
  "ringkasan": { "hadir": 0, "terlambat": 0, "izin": 0, "sakit": 0, "alpa": 0, "total": 0, "dinilai": 0, "persen": null },
  "siswa": [ { "id": 1089, "nis": "demo-s101", "nama": "Ahmad Fauzi", "jk": "L", "aktif": true, "hadir": 10, "terlambat": 0, "izin": 1, "sakit": 0, "alpa": 1, "total": 12, "dinilai": 11, "persen": 90.9, "perhatian": [] } ] }
```
`perhatian` berisi `PERSEN_RENDAH`, `SERING_TERLAMBAT`, `ALPA_BERULANG`.

### `GET /rekap/kelas-harian`
Tabel per hari satu kelas (baris siswa, kolom tanggal, isi kotak status per mapel). Query: `kelasId` (**wajib**), `mapelId`, periode (**maksimal 62 hari**).
```json
{ "periode": {}, "kelas": { "id": 5, "nama": "DEMO X-A" }, "hanyaMapelSaya": false, "tanggal": ["2026-12-01", "2026-12-02"],
  "siswa": [ { "id": 1089, "nis": "...", "nama": "...", "aktif": true, "hari": { "2026-12-01": { } } } ] }
```

### `GET /rekap/siswa/:id`
Detail satu siswa. Query: periode, `page`, `limit` (bawaan 30).
```json
{ "periode": {}, "siswa": { "id": 1089, "nis": "...", "nama": "...", "jk": "L", "kelas": { "id": 5, "nama": "DEMO X-A" }, "perangkatTerikat": false, "bolehResetPerangkat": true },
  "ringkasan": {}, "riwayat": [ { "id": 9001, "sesiId": 41, "tanggal": "...", "mapel": "...", "guru": "...", "jamMulai": "07:00", "status": "HADIR", "waktuAbsen": "...", "waktuAbsenLokal": "03/12/2026 07:02:11", "sumber": "QR", "catatan": null } ],
  "meta": {} }
```

### `GET /rekap/siswa/:id/harian`
Tampilan per hari satu siswa (maks 62 hari): `{ periode, siswa, hari: [ { tanggal, ... } ] }`.

### `POST /rekap/siswa/:id/reset-perangkat`
Melepas ikatan HP siswa (mode `perangkatTunggal`). **Hanya admin atau wali kelas siswa itu.** **200** `{ "perangkatTerikat": false }`.

### `GET /rekap/perbandingan`
Perbandingan semua kelas pada periode. Query: `mapelId`, periode.
```json
{ "periode": {}, "ambang": {}, "ringkasan": {}, "kelas": [ { "id": 5, "nama": "DEMO X-A", "tingkat": "X", "jurusan": "...", "wali": "...", "hanyaMapelSaya": false, "jumlahSiswa": 31, "totalSesi": 40, "hadir": 0, "terlambat": 0, "izin": 0, "sakit": 0, "alpa": 0, "total": 0, "dinilai": 0, "persen": 91.2, "perhatian": 3 } ] }
```
Kelas yang tahun ajarannya beririsan dengan periode ikut (maks 60 kelas).

### `GET /rekap/tren`
Tren per tanggal. Query: `kelasId` (opsional), `mapelId`, periode.
```json
{ "periode": {}, "kelas": null, "ambang": {}, "ringkasan": {}, "hari": [ { "tanggal": "2026-12-01", "sesi": 9, "hadir": 0, "terlambat": 0, "izin": 0, "sakit": 0, "alpa": 0, "total": 0, "dinilai": 0, "persen": 90 } ] }
```

### `GET /rekap/ekspor`
Berkas Excel (`.xlsx`). Query: `mode` = `ringkasan` (bawaan) | `harian` (kolom per tanggal) | `detail` (satu baris per sesi), `kelasId` (opsional; tanpa ini semua kelas yang punya data, maks 60), `mapelId`, periode. 404 bila tidak ada data. Tercatat `EKSPOR` di log audit.

---

## 8. Dashboard

Akses: `ADMIN`, `KEPSEK`, `GURU`. Angka historis hanya dari sesi yang sudah ditutup.

**Cakupan data**
- ADMIN/KEPSEK: seluruh sekolah.
- GURU, bawaan: **kelas perwalian** saja (dipakai Beranda guru).
- GURU, `?cakup=ajar`: ditambah kelas yang ia ajar. Pada kelas non-wali hanya jadwal guru itu sendiri yang dihitung; kelas tersebut ditandai `terbatas: true`.
- `?kelasId=` mempersempit ke satu kelas (403 bila di luar cakupan).

### `GET /dashboard/hari-ini`
Kondisi hari ini per kelas dan per sesi mapel. Query: `kelasId`, `cakup`.
```json
{
  "tanggal": "2026-12-03", "hariLibur": null,
  "liburBerikutnya": { "tanggal": "2026-12-25", "keterangan": "Hari Natal", "hariLagi": 22 },
  "ringkasan": { "hadir": 0, "terlambat": 0, "izin": 0, "sakit": 0, "alpa": 0, "total": 0, "dinilai": 0, "persen": null, "belum": 0 },
  "sesiAktif": 1, "sesiTidakDibuka": 2, "pengajuanTertunda": 3,
  "kelas": [ {
    "id": 5, "nama": "DEMO X-A", "terbatas": false, "jumlahSiswa": 31,
    "ringkasan": { "hadir": 0, "...": 0, "belum": 0, "persen": 95.2 },
    "sesi": [ { "jadwalId": 1599, "mapel": "Matematika", "guru": "...", "jamMulai": "07:00", "jamSelesai": "08:30", "ruang": "R.101",
      "keadaan": "DIBUKA", "sesiId": 41, "hadir": 20, "terlambat": 1, "izin": 0, "sakit": 1, "alpa": 0, "belum": 9 } ] } ]
}
```
- `keadaan`: `BELUM_DIBUKA` (jam belum lewat), `TIDAK_DIBUKA` (jam sudah lewat tanpa sesi), `DIBUKA`, `DITUTUP`.
- `persen` di dashboard memasukkan siswa yang **belum absen** pada sesi yang sedang dibuka sebagai pembagi.
- `pengajuanTertunda`: hanya pengajuan di kelas yang diwalikan (guru) atau semua (admin); `0` untuk KEPSEK.

### `GET /dashboard/tren`
Query: `per` = `hari` (bawaan, 14 hari terakhir) | `minggu` (8 minggu) | `bulan` (12 bulan), `kelasId`, `mapelId`, `cakup`, periode.
```json
{ "periode": {}, "per": "hari", "ambang": 75, "kelasId": null, "seri": [ { "label": "2026-12-01", "hadir": 0, "terlambat": 0, "izin": 0, "sakit": 0, "alpa": 0, "total": 0, "dinilai": 0, "persen": 90 } ] }
```
`label`: tanggal, tanggal Senin untuk `minggu`, atau `YYYY-MM` untuk `bulan`.

### `GET /dashboard/perbandingan`
Perbandingan antar kelas (bawaan bulan ini). Query: `cakup`, periode.
```json
{ "periode": {}, "ambang": 75, "kelas": [ { "id": 5, "nama": "DEMO X-A", "hadir": 0, "persen": 70, "dibawahAmbang": true } ] }
```

### `GET /dashboard/pekan`
Kehadiran 7 hari terakhir dibanding 7 hari sebelumnya. Query: `kelasId`, `cakup`.
```json
{ "ini": { "dari": "...", "sampai": "...", "persen": 91 }, "lalu": { "dari": "...", "sampai": "...", "persen": 88 }, "selisih": 3, "ambang": 75 }
```
(`ini` dan `lalu` juga memuat `hadir`, `terlambat`, `izin`, `sakit`, `alpa`, `total`, `dinilai`.)

### `GET /dashboard/perlu-perhatian`
Siswa yang perlu perhatian dalam N hari terakhir. Query: `hari` (bawaan 30, maks 366), `limit` (bawaan 50, maks 200), `kelasId`, `cakup`.
```json
{ "periode": {}, "hari": 30, "ambang": { "kehadiran": 75, "terlambat": 3, "alpa": 3 }, "jumlah": { "kritis": 2, "waspada": 5 },
  "siswa": [ { "id": 1089, "nis": "...", "nama": "...", "kelas": { "id": 5, "nama": "DEMO X-A" }, "hadir": 0, "terlambat": 0, "izin": 0, "sakit": 0, "alpa": 4, "total": 10, "dinilai": 10, "persen": 60, "alasan": ["PERSEN_RENDAH", "ALPA_BERULANG"], "tingkat": "KRITIS" } ] }
```
`tingkat` = `KRITIS` bila persen di bawah ambang atau alpa ≥ 2× ambang alpa, selain itu `WASPADA`.

### `GET /dashboard/kesehatan` (khusus ADMIN)
Data master yang perlu dibereskan (tahun ajaran aktif).
```json
{ "tahunAjaran": { "id": 1, "nama": "2026/2027", "semester": "GANJIL", "selesai": "2026-12-19", "sisaHari": 16 },
  "kelasTanpaWali": 0, "kelasKosong": 1, "kelasTanpaJadwal": 0, "siswaBelumDitempatkan": 0, "guruTanpaJadwal": 2 }
```

---

## 9. Data master

Semua di bawah `/api`. **Baca** (`GET`): `ADMIN`, `KEPSEK`, `GURU`. **Tulis** (`POST/PUT/DELETE`): hanya `ADMIN`. Semua perubahan masuk log audit. Untuk GURU, `nip`, `email`, `userId` disembunyikan dari respons, dan daftar/detail siswa dibatasi pada kelas perwalian/ajarnya.

### Pola CRUD

| Method | Path | Keterangan |
|---|---|---|
| GET | `/<sumber>` | Daftar berpaginasi; `?q=` mencari pada kolom pencarian |
| GET | `/<sumber>/:id` | Detail (404 bila tidak ada) |
| POST | `/<sumber>` | Buat → **201** |
| PUT | `/<sumber>/:id` | Ubah sebagian (hanya bidang yang dikirim); hasil akhir divalidasi |
| DELETE | `/<sumber>/:id` | Hapus → **204** |

### Sumber data

| Sumber (`/<sumber>`) | Bidang tulis | Pencarian `q` |
|---|---|---|
| `siswa` | `nis` s (3–30 karakter huruf/angka/`.`/`_`/`-`, unik), `nama` s, `jk` `L\|P`, `kelasId` i?, `aktif` b? | nis, nama |
| `guru` | `nip` s (aturan sama dengan NIS, unik), `nama` s, `email` s?, `aktif` b? | nip, nama, email |
| `kelas` | `nama` s, `tingkat` `X\|XI\|XII`, `jurusan` s?, `waliGuruId` i?, `tahunAjaranId` i | nama |
| `mapel` | `kode` s, `nama` s, `jamPerMinggu` i, `kelompok` `UMUM\|KEJURUAN`? | kode, nama |
| `jadwal` | `kelasId` i, `mapelId` i, `guruId` i, `hari` `SENIN..SABTU`, `jamMulai` t, `jamSelesai` t, `ruang` s? | – |
| `tahun-ajaran` | `nama` s (`2026/2027`), `semester` `GANJIL\|GENAP`, `mulai` d, `selesai` d, `aktif` b? | nama |
| `hari-libur` | `tanggal` d, `keterangan` s, `jenis` `NASIONAL\|CUTI_BERSAMA\|SEKOLAH`? (bawaan `NASIONAL`) | keterangan |

### Aturan khusus

- **Akun otomatis (siswa/guru)**: `POST /siswa` dan `POST /guru` membuat akun login (username = NIS/NIP) dengan **password awal acak** yang dikirim **sekali** di respons sebagai `passwordAwal`. Wajib diganti saat login pertama. Password awal tidak pernah masuk log.
  ```json
  { "id": 1100, "nis": "2026001", "nama": "Budi", "jk": "L", "kelasId": 5, "aktif": true, "userId": 220, "passwordAwal": "k7Hq-93xP" }
  ```
- **Sinkron akun**: mengubah NIS/NIP/nama/status siswa atau guru ikut mengubah akunnya. Menonaktifkan atau memindahkan kelas siswa **mencabut token** login lamanya.
- **Hapus siswa** ditolak (409) bila punya riwayat kehadiran/pengajuan (nonaktifkan saja). **Hapus guru** ditolak bila masih wali kelas atau punya jadwal. **Hapus kelas** ditolak bila masih punya siswa (termasuk nonaktif) atau jadwal. Akun yang punya jejak di log audit tidak dihapus, hanya dinonaktifkan dan username-nya dilepas.
- **Kelas**: nama unik per tahun ajaran; satu guru hanya menjadi wali satu kelas per tahun ajaran; wali harus guru aktif.
- **Jadwal**: `jamSelesai` harus setelah `jamMulai`; **bentrok ditolak (400)** bila kelas, guru, atau ruang yang sama tumpang tindih pada hari dan jam yang sama dalam satu tahun ajaran (`errors` menyebut kelas/guru/ruang yang bentrok).
- **Tahun ajaran**: periode tidak boleh tumpang tindih; hanya satu yang `aktif` (mengaktifkan satu otomatis menonaktifkan yang lain); `selesai` setelah `mulai`.

### `GET /tahun-ajaran/ringkasan` (ADMIN)
Ringkasan isi tiap tahun ajaran: nama kelas, jumlah siswa aktif, jumlah jadwal.

### `POST /tahun-ajaran/:id/salin-kelas` (ADMIN)
Menyalin kelas dari periode lain ke periode `:id`.
```json
{ "dariId": 1, "pindahSiswa": true, "salinJadwal": true }
```
**200** `{ "kelasDibuat": 12, "kelasDilewati": 0, "siswaDipindah": 360, "jadwalDisalin": 540 }`. Kelas dengan nama sama di periode tujuan dilewati. Siswa yang dipindah harus login ulang.

---

## 10. Aksi massal dan impor (admin)

### Aksi massal siswa — `POST /siswa/...`
Semua hanya `ADMIN`; masuk log audit; siswa yang dipindah/dinonaktifkan harus login ulang.

| Endpoint | Body | Respons |
|---|---|---|
| `POST /siswa/pindah-kelas` | `{ "siswaIds": [1,2], "kelasId": 5 }` | `{ dipindah, dilewati, tidakDitemukan, kelas, tahunAjaran }` |
| `POST /siswa/naik-kelas` | `{ "pemetaan": [ { "dariKelasId": 3, "keKelasId": 8 }, { "dariKelasId": 4, "keKelasId": null } ] }` (`keKelasId: null` = lulus, siswa dinonaktifkan; maks 200 kelas) | `{ dipindah, diluluskan }` |
| `POST /siswa/status` | `{ "siswaIds": [1,2], "aktif": false }` | `{ diubah }` |
| `POST /siswa/reset-massal` | `{ "siswaIds": [1,2] }` (maks 200) | `{ jumlah, tanpaAkun, akun: [ { id, nis, nama, kelas, passwordAwal } ] }` — password awal hanya tampil sekali (`Cache-Control: no-store`) |
| `POST /siswa/ekspor` | `{ "siswaIds": [1,2] }` | berkas `daftar-siswa.xlsx` |

`siswaIds`: maksimal 2000 per permintaan (200 untuk reset).

### Impor dari Excel/CSV
Template, pratinjau, lalu simpan. Semua `multipart/form-data` dengan field `file` (maks 2 MB), hanya `ADMIN`.

| Sumber | Template | Impor | Kolom |
|---|---|---|---|
| Siswa | `GET /siswa/impor/template` | `POST /siswa/impor` | NIS, Nama, L/P, Kelas (nama pada tahun ajaran aktif) |
| Guru | `GET /guru/impor/template` | `POST /guru/impor` (maks 200 baris; .xlsx atau CSV) | NIP, Nama, Email |
| Mapel | `GET /mapel/impor/template` | `POST /mapel/impor` | Kode, Nama, Jam per Minggu, Kelompok |
| Kelas | `GET /kelas/impor/template` | `POST /kelas/impor` | Nama Kelas, Tingkat, Jurusan, NIP Wali Kelas |

Query `mode`:
- `pratinjau` (bawaan): hanya validasi, tidak menyimpan.
  ```json
  { "mode": "pratinjau", "total": 30, "valid": 28, "gagal": 2, "baris": [ { "baris": 2, "nis": "2026001", "nama": "Budi", "jk": "L", "kelas": "X-A", "ok": true, "galat": [] } ] }
  ```
- `simpan`: menyimpan baris yang valid, melaporkan yang gagal.
  ```json
  { "mode": "simpan", "total": 30, "berhasil": 28, "gagal": 2, "baris_gagal": [ ], "akun_baru": [ { "nis": "2026001", "nama": "Budi", "kelas": "X-A", "passwordAwal": "k7Hq-93xP" } ] }
  ```
  `akun_baru` (siswa dan guru) hanya tampil sekali. Siswa mendukung `&format=xlsx` untuk menerima daftar akun sebagai berkas Excel (header `X-Jumlah-Berhasil`, `X-Jumlah-Gagal`). Impor kelas memakai tahun ajaran aktif dan mengembalikan `tahunAjaran` pada pratinjau.

---

## 11. Pengguna, pengaturan, audit, dan foto

### Pengguna (`/pengguna`, khusus ADMIN)
Mengelola akun **ADMIN** dan **KEPSEK**. Akun siswa/guru dikelola lewat Data Siswa/Data Guru (username = NIS/NIP).

| Method | Path | Keterangan |
|---|---|---|
| GET | `/pengguna` | Query `q`, `role`, `page`, `limit` |
| GET | `/pengguna/:id` | Detail |
| POST | `/pengguna` | `{ "username", "nama", "role": "ADMIN\|KEPSEK", "password": "min 8" }` → 201; wajib ganti password saat login pertama |
| PUT | `/pengguna/:id` | `username`, `nama`, `role`, `aktif`. Untuk akun siswa/guru hanya `aktif` yang boleh diubah |
| POST | `/pengguna/:id/reset-password` | Akun siswa/guru tanpa body → password awal acak (`passwordAwal` sekali tampil); admin/kepsek wajib `{ "passwordBaru" }` |
| DELETE | `/pengguna/:id` | 204; ditolak untuk akun siswa/guru, akun sendiri, dan akun yang sudah punya riwayat (nonaktifkan saja) |

Bentuk akun: `{ id, username, nama, role, aktif, mustChangePassword, createdAt, lastLoginAt }`. Admin tidak dapat menonaktifkan, menghapus, atau mengubah peran akunnya sendiri.

### Pengaturan kehadiran (`/pengaturan`)
- `GET /pengaturan` — ADMIN, KEPSEK, GURU.
- `GET /pengaturan/terakhir` — ADMIN: `{ "waktu": "...", "oleh": { id, nama } }` atau `null`.
- `PUT /pengaturan` — ADMIN, boleh sebagian. Tercatat di log audit.

| Bidang | Tipe | Rentang / nilai | Bawaan | Fungsi |
|---|---|---|---|---|
| `toleransiMenit` | i | 0–120 | 10 | Batas terlambat setelah jam mulai (mapel pertama) |
| `durasiSesiMenit` | i | 1–240 | 15 | Lama sesi menerima absen |
| `lampiranSakitWajib` | b | | true | Lampiran wajib untuk sakit |
| `lampiranIzinWajib` | b | | false | Lampiran wajib untuk izin |
| `zonaWaktu` | enum | `Asia/Jakarta\|Asia/Makassar\|Asia/Jayapura` | Asia/Jakarta | Zona waktu sekolah |
| `ambangKehadiran` | i | 0–100 | 75 | Persentase minimum |
| `ambangTerlambat` | i | 1–100 | 3 | Jumlah terlambat yang ditandai |
| `ambangAlpa` | i | 1–100 | 3 | Jumlah alpa yang ditandai |
| `lokasiWajib` | b | butuh `sekolahLat` dan `sekolahLng` | false | Absen QR wajib dalam radius |
| `sekolahLat`, `sekolahLng` | n? | −90..90, −180..180 | null | Titik lokasi sekolah |
| `radiusMeter` | i | 20–2000 | 150 | Radius absen |
| `perangkatTunggal` | b | | false | Satu akun satu HP |

### Log audit (`/audit`, khusus ADMIN, hanya baca)
`GET /audit` — query: `aksi`, `entitas`, `userId`, `dari`, `sampai` (tanggal menurut zona waktu sekolah), `page`, `limit` (bawaan 25).
```json
{ "data": [ { "id": 501, "waktu": "...", "pelaku": { "id": 1, "username": "admin", "nama": "Admin Sekolah", "role": "ADMIN" },
  "aksi": "UPDATE", "entitas": "Pengaturan", "entitasId": 1, "sebelum": { }, "sesudah": { } } ], "meta": { } }
```
`GET /audit/pilihan` → `{ "aksi": [], "entitas": [], "pelaku": [ { id, username, nama, role } ] }` untuk isi dropdown filter.

Nilai `aksi` yang dicatat: `CREATE`, `UPDATE`, `DELETE`, `LOGIN`, `LOGOUT`, `LOGIN_GAGAL`, `GANTI_PASSWORD`, `RESET_PASSWORD`, `RESET_PASSWORD_MASSAL`, `SESI_BATAL`, `TANDAI_MANUAL`, `KOREKSI`, `SETUJUI`, `TOLAK`, `BATAL`, `PINDAH_KELAS`, `NAIK_KELAS`, `AKTIFKAN_MASSAL`, `NONAKTIFKAN_MASSAL`, `IMPORT`, `EKSPOR`. Password tidak pernah dicatat. `LOGIN_GAGAL` berisi username (dipotong), alasan, dan IP; `pelaku` bisa `null` bila username tidak dikenal. Login/logout siswa tidak dicatat.

### Foto profil (`/foto`)
Semua peran, untuk foto sendiri. Berkas tidak dilayani publik: ambil dengan token lalu tampilkan sebagai blob.

| Method | Path | Keterangan |
|---|---|---|
| GET | `/foto/saya` | Foto sendiri; **204** bila belum ada |
| GET | `/foto/siswa/:id` | Foto siswa untuk ADMIN/KEPSEK/GURU (GURU hanya kelas perwalian/ajarnya); 204 bila belum ada |
| POST | `/foto` | `multipart/form-data`, field `foto` (JPG/PNG/WebP, maks 2 MB); mengganti foto lama |
| DELETE | `/foto` | Menghapus foto sendiri |

---

## 12. Lampiran

### 12.1 Perhitungan persentase kehadiran

```
persen = (HADIR + TERLAMBAT) / (HADIR + TERLAMBAT + ALPA) × 100
```

- **Izin dan Sakit tidak dihitung dalam pembagi** (bukan hadir, tetapi tidak menurunkan persentase); hanya Alpa yang menurunkan.
- `total` = semua catatan; `dinilai` = pembagi persentase; `persen` = `null` bila `dinilai = 0`.
- Siswa ditandai **perlu perhatian** bila: `PERSEN_RENDAH` (persen < `ambangKehadiran`, dan sudah minimal 5 sesi dinilai), `SERING_TERLAMBAT` (terlambat ≥ `ambangTerlambat`), atau `ALPA_BERULANG` (alpa ≥ `ambangAlpa`).
- Rekap hanya menghitung sesi berstatus `DITUTUP` (semua siswa sudah punya catatan). Dashboard "hari ini" menghitung siswa yang belum absen pada sesi yang sedang dibuka sebagai pembagi.

### 12.2 Enum

| Enum | Nilai |
|---|---|
| Peran | `ADMIN`, `KEPSEK`, `GURU`, `SISWA` |
| Status kehadiran | `HADIR`, `TERLAMBAT`, `IZIN`, `SAKIT`, `ALPA` |
| Sumber kehadiran | `QR`, `MANUAL`, `PENGAJUAN`, `SISTEM` |
| Status sesi | `DIJADWALKAN`, `DIBUKA`, `DITUTUP` |
| Jenis/Status pengajuan | `IZIN`/`SAKIT`; `MENUNGGU`, `DISETUJUI`, `DITOLAK`, `DIBATALKAN` |
| Hari | `SENIN`, `SELASA`, `RABU`, `KAMIS`, `JUMAT`, `SABTU` |
| Semester | `GANJIL`, `GENAP` |
| Tingkat | `X`, `XI`, `XII` |
| Kelompok mapel | `UMUM`, `KEJURUAN` |
| Jenis libur | `NASIONAL`, `CUTI_BERSAMA`, `SEKOLAH` |

Sumber `SISTEM` = dibuat otomatis saat sesi ditutup (Alpa).

### 12.3 Variabel lingkungan (`.env`)

| Variabel | Fungsi |
|---|---|
| `DATABASE_URL` | Koneksi MySQL/MariaDB |
| `JWT_SECRET` | **Wajib**, minimal 32 karakter |
| `JWT_EXPIRES` | Masa berlaku token (bawaan `8h`) |
| `PORT` | Port server (bawaan 3000) |
| `CORS_ORIGIN` | Asal yang diizinkan, dipisah koma |
| `APP_URL` / `ABSEN_URL` | Alamat halaman tujuan QR (`ABSEN_URL` lebih diutamakan; bawaan `APP_URL` + `/absen`) |
| `QR_PERIODE_DETIK` | Periode pergantian QR (bawaan 30, minimum 10) |
| `UPLOAD_DIR` | Folder unggahan lampiran dan foto (di luar folder publik) |
| `TRUST_PROXY` | Pengaturan proxy untuk pembatas laju (bila di belakang proxy/reverse proxy) |

### 12.4 Contoh cepat (curl)

```bash
# Login
TOKEN=$(curl -s localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"demo-g1","password":"..."}' | jq -r .token)

# Jadwal hari ini dan buka sesi
curl -s localhost:3000/api/sesi/hari-ini -H "Authorization: Bearer $TOKEN"
curl -s -X POST localhost:3000/api/sesi/buka -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"jadwalId":1599}'

# Tampilkan QR (png berupa data URL)
curl -s localhost:3000/api/sesi/41/qr -H "Authorization: Bearer $TOKEN"

# Siswa absen
curl -s -X POST localhost:3000/api/absen -H "Authorization: Bearer $TOKEN_SISWA" \
  -H 'Content-Type: application/json' -d '{"sesiId":41,"kode":"A1B2C3D4"}'
```