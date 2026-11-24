# Dokumentasi API Absensi SMKN 7 Makassar

Satu dokumen untuk semua endpoint backend. Contoh respons di bawah diambil dari server yang benar-benar berjalan (dengan data dari `npm run db:seed-demo`), bukan ditulis dari ingatan. Untuk mencobanya langsung, impor `absensi.postman_collection.json` (Postman / Thunder Client).

- [1. Dasar](#1-dasar)
- [2. Siapa boleh apa](#2-siapa-boleh-apa)
- [3. Kode error](#3-kode-error)
- [4. Auth](#4-auth)
- [5. Sesi absensi (guru)](#5-sesi-absensi-guru)
- [6. Siswa](#6-siswa)
- [7. Pengajuan izin / sakit](#7-pengajuan-izin--sakit)
- [8. Rekap & ekspor](#8-rekap--ekspor)
- [9. Dashboard](#9-dashboard)
- [10. Data master (CRUD)](#10-data-master-crud)
- [11. Impor siswa dari Excel](#11-impor-siswa-dari-excel)
- [12. Pengguna (admin/kepsek)](#12-pengguna-adminkepsek)
- [13. Log audit](#13-log-audit)
- [14. Aturan bisnis yang perlu diketahui frontend](#14-aturan-bisnis-yang-perlu-diketahui-frontend)

---

## 1. Dasar

**Base URL** (lokal): `http://localhost:3000/api`

**Format.** Semua request/respons JSON (`Content-Type: application/json`), kecuali yang disebut *multipart* (unggah berkas) dan *berkas* (unduhan Excel / lampiran).

**Autentikasi.** Login di `POST /auth/login`, lalu kirim token di setiap request:

```
Authorization: Bearer <token>
```

Token berlaku `JWT_EXPIRES` (bawaan 8 jam). Token dicabut di server (bukan hanya habis waktu) ketika: logout, ganti password, reset password, akun dinonaktifkan, peran diubah, siswa dipindah kelas, atau guru diganti wali. Token yang dicabut menghasilkan `401` "Sesi berakhir, silakan login ulang".

**Paginasi.** Endpoint daftar menerima `?page=1&limit=20` (limit maks 100) dan membalas:

```json
{ "data": [ ... ], "meta": { "page": 1, "limit": 20, "total": 45, "totalPages": 3 } }
```

**Tanggal & waktu.**
- Parameter tanggal selalu `YYYY-MM-DD`; bulan `YYYY-MM`; jam pelajaran `HH:mm` (24 jam).
- Kolom tanggal (misalnya `tanggal`, `tanggalMulai`) dikembalikan sebagai `2026-11-23T00:00:00.000Z`. **Ambil 10 karakter pertamanya saja** (`2026-11-23`); jangan dikonversi ke zona waktu browser, nanti bisa bergeser sehari.
- Kolom waktu kejadian (`waktuAbsen`, `dibukaPada`, `createdAt`) adalah UTC (`...Z`). Tampilkan dengan zona waktu sekolah (`zonaWaktu` di `GET /pengaturan`: `Asia/Jakarta`, `Asia/Makassar`, atau `Asia/Jayapura`). Hari "hari ini" dan telat/tidaknya absen **selalu dihitung server** menurut zona itu, bukan jam perangkat.

**Kesehatan server.** `GET /health` → `{"status":"ok"}` (tanpa login).

**CORS.** Hanya alamat di `CORS_ORIGIN` (`.env`, pisahkan koma) yang boleh memanggil API dari browser.

---

## 2. Siapa boleh apa

| Fitur | ADMIN | KEPSEK | GURU | SISWA |
|---|:-:|:-:|:-:|:-:|
| Login, `/auth/me`, ganti password, logout | ✔ | ✔ | ✔ | ✔ |
| Baca data master (siswa, guru, kelas, mapel, jadwal, tahun ajaran, hari libur, pengaturan) | ✔ | ✔ | ✔ (dibatasi, lihat bawah) | ✘ |
| Tulis data master + pengaturan + impor siswa | ✔ | ✘ | ✘ | ✘ |
| Kelola akun admin/kepsek, reset password | ✔ | ✘ | ✘ | ✘ |
| Log audit | ✔ | ✘ | ✘ | ✘ |
| Lihat jadwal & detail sesi hari ini | ✔ | ✔ (baca) | ✔ | ✘ |
| Buka/tutup sesi, tampilkan QR | ✔ | ✘ | pengampu mapel itu | ✘ |
| Koreksi kehadiran satu siswa | ✔ | ✘ | pengampu **atau** wali kelas | ✘ |
| Jadwal hari ini milik sendiri, absen QR, riwayat & rekap sendiri | ✘ | ✘ | ✘ | ✔ |
| Mengajukan izin/sakit, membatalkan | ✘ | ✘ | ✘ | ✔ (milik sendiri) |
| Melihat pengajuan | semua | ✘ | kelas perwaliannya | milik sendiri |
| Menyetujui/menolak pengajuan | ✔ | ✘ | wali kelas siswa itu | ✘ |
| Rekap & ekspor | semua kelas | semua kelas | wali: semua mapel kelasnya; pengampu: hanya mapelnya | ✘ |
| Dashboard | semua kelas | semua kelas | hanya kelas yang diwalikan | ✘ |

**Batasan khusus GURU pada data master:**
- `GET /siswa` hanya mengembalikan siswa dari kelas yang ia walikan atau ajar.
- NIP, email, dan `userId` guru **dihapus dari respons** (NIP = username login guru).

**KEPSEK** tidak punya akses ke pengajuan sama sekali (data kesehatan siswa dibatasi untuk siswa pengaju, wali kelas, dan admin).

Peran salah → `403 {"message":"Anda tidak punya akses"}`.

---

## 3. Kode error

Semua error berbentuk:

```json
{ "message": "Teks untuk ditampilkan ke pengguna", "errors": { "field": "alasan" }, "code": "KODE_KHUSUS" }
```

`errors` hanya ada pada validasi (400); `code` hanya ada pada kasus khusus.

| Status | Arti | Contoh `message` |
|---|---|---|
| 400 | Input tidak valid | `Data tidak valid` + `errors: {"nis":"wajib diisi","jk":"tidak valid"}` |
| 401 | Belum login / token salah, kedaluwarsa, atau dicabut | `Belum login`, `Token tidak valid atau kedaluwarsa`, `Sesi berakhir, silakan login ulang`, `Username atau password salah` |
| **403** `code: "GANTI_PASSWORD"` | Akun masih memakai password awal. **Semua endpoint ditolak** kecuali `/auth/me`, `/auth/ganti-password`, `/auth/logout` | `Anda wajib mengganti password terlebih dahulu` |
| 403 | Peran/kepemilikan tidak sesuai | `Anda tidak punya akses`, `Anda tidak punya akses ke sesi ini`, `Sesi ini bukan untuk kelas Anda` |
| 404 | Tidak ada, atau bukan milik Anda (sengaja tidak dibedakan) | `Data tidak ditemukan`, `Pengajuan tidak ditemukan`, `Endpoint tidak ditemukan` |
| 409 | Bentrok dengan keadaan data | `Data sudah ada (duplikat)`, `Sesi hari ini sudah ditutup`, `Anda sudah tercatat pada sesi ini`, `Pengajuan sudah diproses dan tidak dapat dibatalkan` |
| 429 | Terlalu banyak percobaan | lihat tabel di bawah |
| 500 | Kesalahan server | `Terjadi kesalahan pada server` |

**Penanganan `GANTI_PASSWORD` di frontend:** setelah login, jika `user.mustChangePassword === true` langsung arahkan ke halaman ganti password. Jika ada respons 403 dengan `code === "GANTI_PASSWORD"` di mana pun, arahkan ke halaman yang sama.

**Pembatas laju:**

| Endpoint | Batas |
|---|---|
| `POST /auth/login` | 10 percobaan **gagal** per 15 menit per IP (login sukses tidak dihitung) |
| `POST /absen` | 20 per menit per akun |
| `POST /pengajuan` | 20 per jam per akun |

---

## 4. Auth

### `POST /auth/login`  — publik

```json
{ "username": "demo-g1", "password": "Demo12345" }
```

`username` guru = NIP, siswa = NIS.

**200**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs…",
  "user": { "id": 154, "nama": "Hj. Sitti Nurhaliza, S.Pd.", "role": "GURU", "mustChangePassword": false }
}
```
**401** `Username atau password salah` (sama untuk username tak ada, password salah, atau akun nonaktif).

### `GET /auth/me`  — semua peran, boleh sebelum ganti password

**200** `{ "id": 191, "nama": "...", "role": "SISWA", "mustChangePassword": true }`

### `POST /auth/ganti-password`  — semua peran, boleh sebelum ganti password

```json
{ "passwordLama": "Demo12345", "passwordBaru": "KataSandiBaru1" }
```
`passwordBaru` minimal 8 karakter dan harus berbeda dari yang lama.

**200** → token **baru** (yang lama otomatis tidak berlaku). **Ganti token yang tersimpan dengan yang ini.**
```json
{ "token": "eyJ…", "user": { "id": 191, "nama": "...", "role": "SISWA", "mustChangePassword": false } }
```
**400** `Password lama salah` / `Password baru minimal 8 karakter` / `Password baru harus berbeda dari password lama`.

### `POST /auth/logout`  — semua peran

Tanpa body. **204**. Token yang dipakai langsung dicabut (request berikutnya → 401).

---

## 5. Sesi absensi (guru)

Satu **sesi** = satu pertemuan mata pelajaran pada satu tanggal (jadwal + tanggal). Alurnya: guru **buka sesi** → layar kelas menampilkan **QR dinamis** → siswa memindai dan `POST /absen` → sesi **tertutup** (manual atau otomatis setelah `durasiSesiMenit`) → siswa yang belum absen otomatis `ALPA`.

Role: ADMIN, GURU, KEPSEK (KEPSEK hanya baca).

### `GET /sesi/hari-ini`
Jadwal hari ini beserta status sesinya. GURU: yang ia ajar; `?kelasWali=1` → semua jadwal kelas perwaliannya. ADMIN/KEPSEK: semua; `?kelasId=` untuk menyaring.

**200**
```json
{
  "tanggal": "2026-11-23",
  "hariLibur": null,
  "data": [{
    "jadwalId": 181,
    "kelas": { "id": 13, "nama": "DEMO X-A" },
    "mapel": { "id": 25, "nama": "Matematika" },
    "guru": { "id": 25, "nama": "Hj. Sitti Nurhaliza, S.Pd." },
    "jamMulai": "07:00", "jamSelesai": "08:30", "ruang": "R.101",
    "sesi": null
  }]
}
```
`sesi` bernilai `null` bila belum dibuka, atau `{ id, status, aktif, dibukaPada, ditutupPada, berakhirPada }`. Pada hari libur / hari Minggu: `hariLibur` berisi keterangan dan `data` kosong.

### `POST /sesi/buka`  — ADMIN, GURU pengampu
```json
{ "jadwalId": 181 }
```
**201** (baru dibuka) atau **200** (sudah terbuka; idempotent):
```json
{ "id": 505, "status": "DIBUKA", "aktif": true, "dibukaPada": "2026-11-23T02:28:20.943Z", "ditutupPada": null, "berakhirPada": "2026-11-23T02:43:20.943Z" }
```
Siswa yang pengajuan izin/sakitnya sudah disetujui langsung terisi `IZIN`/`SAKIT`.

Error 409: `Jadwal ini bukan untuk hari ini` · `Hari ini adalah hari libur` · `Tahun ajaran kelas ini tidak aktif pada tanggal ini` · `Sesi hari ini sudah ditutup`. 403: bukan pengampu.

### `GET /sesi/{id}`  — pengampu, wali kelas, admin, kepsek
Detail sesi + daftar siswa kelas (sudah/belum absen).

**200**
```json
{
  "id": 505, "status": "DIBUKA", "aktif": true,
  "dibukaPada": "2026-11-23T02:28:20.943Z", "ditutupPada": null, "berakhirPada": "2026-11-23T02:43:20.943Z",
  "tanggal": "2026-11-23T00:00:00.000Z",
  "kelas": { "id": 13, "nama": "DEMO X-A" }, "mapel": "Matematika", "guru": "Hj. Sitti Nurhaliza, S.Pd.",
  "jamMulai": "07:00", "jamSelesai": "08:30", "ruang": "R.101",
  "ringkasan": { "HADIR": 0, "TERLAMBAT": 1, "IZIN": 0, "SAKIT": 0, "ALPA": 0, "BELUM": 10 },
  "siswa": [{ "id": 125, "nis": "demo-s101", "nama": "Ahmad Fauzi", "jk": "L",
              "status": "TERLAMBAT", "waktuAbsen": "2026-11-23T02:28:21.011Z", "sumber": "QR", "catatan": null }]
}
```
`status` per siswa: `HADIR | TERLAMBAT | IZIN | SAKIT | ALPA | BELUM`. `sumber`: `QR | PENGAJUAN | MANUAL | SISTEM | null`. Untuk layar guru, panggil ulang tiap beberapa detik (polling) selama `aktif`.

### `GET /sesi/{id}/qr`  — ADMIN, GURU pengampu
QR dinamis. Kode berganti setiap `periodeDetik` (30 dtk); kode periode sebelumnya masih diterima agar tidak gagal tepat di pergantian. `kode` berupa 8 karakter angka atau huruf A–F kapital (contoh `4FCE54F1`; kadang kebetulan hanya angka). Tampilkan di bawah QR agar siswa yang tidak bisa memindai dapat mengetiknya; huruf besar/kecil tidak dipermasalahkan.

**200**
```json
{
  "sesiId": 505, "kode": "69241845",
  "url": "http://localhost:5500/absen?sesi=505&kode=69241845",
  "berlakuHingga": "2026-11-23T02:28:30.000Z", "periodeDetik": 30,
  "png": "data:image/png;base64,iVBORw0KGgo…"
}
```
Frontend: tampilkan `png` (`<img src>`), dan panggil ulang endpoint ini saat `berlakuHingga` terlewat. `url` adalah halaman tujuan di frontend (dari env `ABSEN_URL`, atau `APP_URL` + `/absen`) yang membaca `sesi` dan `kode` dari query lalu memanggil `POST /absen`. **409** `Sesi tidak sedang dibuka` bila sudah ditutup/habis.

### `POST /sesi/{id}/tutup`  — ADMIN, GURU pengampu
Tanpa body. **200**
```json
{ "message": "Sesi ditutup", "izin": 0, "alpa": 9 }
```
`alpa` = jumlah siswa yang otomatis ditandai Alpa. **409** `Sesi sudah ditutup`. Sesi yang melewati durasi ditutup otomatis oleh server (dicek tiap menit).

### `PUT /sesi/{id}/siswa/{siswaId}`  — ADMIN, pengampu, wali kelas
Koreksi/tandai manual (siswa tanpa HP, dispensasi, Alpa → Hadir). **Catatan wajib**; tercatat di log audit.
```json
{ "status": "SAKIT", "catatan": "Surat dokter diterima guru" }
```
`status`: `HADIR | TERLAMBAT | IZIN | SAKIT | ALPA`.

**200**
```json
{ "id": 5042, "sesiId": 505, "siswaId": 134, "status": "SAKIT", "waktuAbsen": null, "sumber": "MANUAL", "catatan": "Surat dokter diterima guru" }
```
**404** `Siswa tidak terdaftar di kelas sesi ini`.

---

## 6. Siswa

Role: **SISWA** saja; hanya data milik sendiri.

### `GET /saya/jadwal-hari-ini`
Jadwal kelas hari ini + status absen tiap mapel.

**200**
```json
{
  "tanggal": "2026-11-23", "hariLibur": null,
  "data": [{
    "jadwalId": 181, "mapel": "Matematika", "guru": "Hj. Sitti Nurhaliza, S.Pd.",
    "jamMulai": "07:00", "jamSelesai": "08:30", "ruang": "R.101",
    "sesiId": null, "status": "BELUM_DIBUKA", "waktuAbsen": null, "bisaAbsen": false
  }]
}
```
`status`: `BELUM_DIBUKA` (guru belum membuka) · `AKTIF` (bisa absen) · `DITUTUP` (terlewat) · atau status kehadiran `HADIR/TERLAMBAT/IZIN/SAKIT/ALPA`. `bisaAbsen` true jika sesi sedang terbuka dan siswa belum tercatat. Gunakan `sesiId` untuk `POST /absen`.

### `POST /absen`
Siswa memindai QR, lalu frontend mengirim isi `sesi` dan `kode` dari URL QR.
```json
{ "sesiId": 505, "kode": "69241845" }
```
**201** (dinilai `HADIR`, atau `TERLAMBAT` bila lewat jam mulai + toleransi, menurut jam server):
```json
{ "status": "TERLAMBAT", "waktuAbsen": "2026-11-23T02:28:21.011Z", "sumber": "QR", "mapel": "Matematika", "jamMulai": "07:00" }
```
Error:
- **400** `QR tidak valid atau sudah kedaluwarsa. Pindai ulang QR yang sedang tampil`
- **403** `Sesi ini bukan untuk kelas Anda`
- **404** `Sesi absensi tidak ditemukan`
- **409** `Sesi absensi belum dibuka atau sudah ditutup`
- **409** `Anda sudah tercatat pada sesi ini` (disertai objek `kehadiran` dengan data yang sudah tercatat, bisa ditampilkan sebagai konfirmasi)
- **429** terlalu banyak percobaan.

### `GET /saya/riwayat`
`?dari=YYYY-MM-DD&sampai=YYYY-MM-DD&page=&limit=` — per sesi mapel, terbaru dulu.

**200**
```json
{
  "data": [{ "id": 5041, "tanggal": "2026-11-23T00:00:00.000Z", "mapel": "Matematika", "jamMulai": "07:00",
             "status": "TERLAMBAT", "waktuAbsen": "2026-11-23T02:28:21.011Z", "sumber": "QR", "catatan": null }],
  "meta": { "page": 1, "limit": 2, "total": 43, "totalPages": 22 }
}
```

### `GET /saya/rekap`
`?bulan=YYYY-MM` atau `?dari=&sampai=` (bawaan: bulan ini). Hanya sesi yang sudah **ditutup** dihitung.

**200**
```json
{
  "periode": { "dari": "2026-11-01", "sampai": "2026-11-30" },
  "ringkasan": { "hadir": 42, "terlambat": 1, "izin": 0, "sakit": 0, "alpa": 0, "total": 43, "dinilai": 43, "persen": 100 },
  "perhatian": [], "ambangKehadiran": 75, "minSesiPersen": 5,
  "perMapel": [{ "mapelId": 26, "mapel": "Bahasa Indonesia", "hadir": 8, "terlambat": 0, "izin": 0, "sakit": 0, "alpa": 0, "total": 8, "dinilai": 8, "persen": 100 }]
}
```
Arti kolom ringkasan: lihat [bagian 14](#14-aturan-bisnis-yang-perlu-diketahui-frontend).

---

## 7. Pengajuan izin / sakit

Siswa mengajukan **hanya untuk hari ini**; wali kelas (atau admin) menyetujui/menolak. Status: `MENUNGGU → DISETUJUI | DITOLAK | DIBATALKAN`.

### `POST /pengajuan`  — SISWA, **`multipart/form-data`**

| Field | Isi |
|---|---|
| `jenis` | `IZIN` atau `SAKIT` |
| `alasan` | teks, maks 1000 karakter |
| `lampiran` | 0–3 berkas (field yang sama diulang), JPG/PNG/PDF, maks 2 MB per berkas |

Tanggal **tidak perlu dikirim** (otomatis hari ini). Jika `tanggalMulai`/`tanggalSelesai` dikirim dan bukan hari ini → 400. Lampiran wajib untuk SAKIT (bawaan) dan opsional untuk IZIN; keduanya diatur admin di Pengaturan. Tipe berkas diperiksa dari **isi** berkas, bukan ekstensinya.

> Jangan set header `Content-Type` secara manual saat memakai `FormData`; biarkan browser mengisi boundary-nya.

**201**
```json
{
  "id": 47, "jenis": "SAKIT",
  "tanggalMulai": "2026-11-23T00:00:00.000Z", "tanggalSelesai": "2026-11-23T00:00:00.000Z",
  "alasan": "Demam tinggi", "status": "MENUNGGU", "catatanProses": null, "diprosesPada": null, "diprosesOleh": null,
  "createdAt": "2026-11-23T02:28:21.417Z",
  "siswa": { "id": 129, "nis": "demo-s105", "nama": "Andi Syahputra", "kelas": { "id": 13, "nama": "DEMO X-A" } },
  "lampiran": [{ "id": 18, "namaFile": "surat.png", "tipe": "image/png", "ukuran": 70 }]
}
```
Error: 400 `Lampiran wajib untuk pengajuan sakit` · 400 `Lampiran harus berupa JPG, PNG, atau PDF yang valid` · 400 `Ukuran lampiran maksimal 2 MB` · 400 `Pengajuan izin/sakit hanya dapat dibuat untuk hari ini` · **409** `Anda sudah punya pengajuan (menunggu/disetujui) untuk hari ini`.

### `GET /pengajuan`
SISWA: milik sendiri · GURU: kelas perwaliannya · ADMIN: semua. Filter: `?status=&jenis=&kelasId=&q=` (cari nama/NIS) `&page=&limit=`. Respons: `{ data: [ <objek pengajuan seperti di atas> ], meta }`. Dengan `status=MENUNGGU` yang terlama di atas; selain itu terbaru dulu.

### `GET /pengajuan/{id}`
Satu pengajuan (objek di atas). **404** bila bukan milik/wewenang Anda.

### `POST /pengajuan/{id}/batal`  — SISWA pemilik
Tanpa body. Hanya selama `MENUNGGU`; **409** `Pengajuan sudah diproses dan tidak dapat dibatalkan`.

### `POST /pengajuan/{id}/setujui` dan `/tolak`  — wali kelas siswa itu, atau ADMIN
```json
{ "catatan": "Semoga lekas sembuh" }
```
`catatan` opsional (maks 500). **200** → objek pengajuan + hasil penerapan ke absensi:
```json
{ "id": 47, "status": "DISETUJUI", "catatanProses": "Semoga lekas sembuh", "diprosesOleh": "Hj. Sitti Nurhaliza, S.Pd.", "diprosesPada": "…",
  "…": "…", "kehadiran": { "dibuat": 0, "dikoreksi": 1 } }
```
`kehadiran` (hanya pada setujui): jumlah catatan IZIN/SAKIT yang dibuat, dan jumlah `ALPA` otomatis hari itu yang dikoreksi. Sesi yang belum dibuka akan terisi otomatis saat dibuka. `HADIR`/`TERLAMBAT` dan koreksi manual guru **tidak** ditimpa. **409** `Pengajuan sudah diproses atau dibatalkan siswa`. **403** `Hanya wali kelas siswa atau admin yang dapat memproses pengajuan`.

### `GET /pengajuan/{id}/lampiran/{lampiranId}`  — pemilik, wali kelas, admin
Mengembalikan **berkas** (`Content-Type` sesuai berkas). Karena butuh header `Authorization`, **jangan** pakai `<img src>` / `<a href>` langsung. Ambil dengan `fetch`, ubah ke blob, tampilkan:

```js
const r = await fetch(`${API}/pengajuan/${id}/lampiran/${lid}`, { headers: { Authorization: `Bearer ${token}` } });
const url = URL.createObjectURL(await r.blob());   // lalu <img src={url}> atau window.open(url)
```

---

## 8. Rekap & ekspor

Role: ADMIN, KEPSEK, GURU (lingkup lihat [bagian 2](#2-siapa-boleh-apa)). Hanya sesi **tertutup** yang dihitung.

**Parameter periode** (berlaku untuk semua endpoint rekap, pilih salah satu): `?bulan=YYYY-MM` · `?dari=YYYY-MM-DD&sampai=YYYY-MM-DD` · `?tahunAjaranId=`. Tanpa parameter: awal bulan ini sampai hari ini. Maksimal 366 hari.

### `GET /rekap/kelas?kelasId=`  (`kelasId` wajib; `mapelId` opsional)
**200**
```json
{
  "periode": { "dari": "2026-11-01", "sampai": "2026-11-30" },
  "kelas": { "id": 13, "nama": "DEMO X-A" }, "mapel": null, "hanyaMapelSaya": false,
  "ambang": { "kehadiran": 75, "terlambat": 3, "alpa": 3 },
  "totalSesi": 43,
  "ringkasan": { "hadir": 351, "terlambat": 40, "izin": 0, "sakit": 5, "alpa": 35, "total": 431, "dinilai": 426, "persen": 91.8 },
  "siswa": [{
    "id": 125, "nis": "demo-s101", "nama": "Ahmad Fauzi", "jk": "L", "aktif": true, "kelasId": 13,
    "hadir": 42, "terlambat": 1, "izin": 0, "sakit": 0, "alpa": 0, "total": 43, "dinilai": 43, "persen": 100,
    "perhatian": []
  }]
}
```
`perhatian` berisi alasan: `PERSEN_RENDAH`, `SERING_TERLAMBAT`, `ALPA_BERULANG`. `hanyaMapelSaya: true` berarti guru ini hanya pengampu (bukan wali) kelas tersebut, sehingga angkanya hanya mapel miliknya. `persen` = `null` bila belum ada sesi yang dinilai. **403** `Anda tidak punya akses ke kelas ini`.

### `GET /rekap/siswa/{id}`
Ringkasan + riwayat per sesi. Paginasi `?page=&limit=` (bawaan 30).

**200**
```json
{
  "periode": { "dari": "2026-11-01", "sampai": "2026-11-30" },
  "siswa": { "id": 128, "nis": "demo-s104", "nama": "Nurul Rizky", "jk": "P", "kelas": { "id": 13, "nama": "DEMO X-A" } },
  "ringkasan": { "hadir": 41, "terlambat": 1, "izin": 0, "sakit": 0, "alpa": 1, "total": 43, "dinilai": 43, "persen": 97.7 },
  "riwayat": [{ "id": 5045, "tanggal": "2026-11-23T00:00:00.000Z", "mapel": "Matematika", "guru": "Hj. Sitti Nurhaliza, S.Pd.", "jamMulai": "07:00",
                "status": "ALPA", "waktuAbsen": null, "waktuAbsenLokal": null, "sumber": "SISTEM", "catatan": "Tidak absen saat sesi ditutup" }],
  "meta": { "page": 1, "limit": 2, "total": 43, "totalPages": 22 }
}
```
`waktuAbsenLokal` sudah berformat `DD/MM/YYYY HH:mm:ss` di zona sekolah.

### `GET /rekap/ekspor`
**Berkas Excel (.xlsx)** — unduh dengan `fetch` + blob (butuh header `Authorization`). Parameter: `mode=ringkasan` (bawaan, satu baris per siswa) | `harian` (kolom per tanggal) | `detail` (satu baris per sesi) · `kelasId` (opsional; tanpa ini: semua kelas yang boleh dilihat, maks 60) · `mapelId` · periode. **404** `Tidak ada data kelas untuk diekspor pada periode ini`. Ekspor tercatat di log audit.

---

## 9. Dashboard

Role: ADMIN, KEPSEK (semua kelas), GURU (hanya kelas yang ia walikan). `?kelasId=` mempersempit (403 bila di luar lingkup). Angka historis hanya dari sesi yang sudah ditutup.

### `GET /dashboard/hari-ini`
Kondisi hari ini per kelas dan per sesi mapel.

**200** (dipangkas)
```json
{
  "tanggal": "2026-11-23", "hariLibur": null,
  "ringkasan": { "hadir": 0, "terlambat": 1, "izin": 0, "sakit": 2, "alpa": 8, "total": 11, "dinilai": 9, "persen": 11.1, "belum": 0 },
  "sesiAktif": 0, "sesiTidakDibuka": 2, "pengajuanTertunda": null,
  "kelas": [{
    "id": 13, "nama": "DEMO X-A", "jumlahSiswa": 11,
    "ringkasan": { "hadir": 0, "terlambat": 1, "izin": 0, "sakit": 2, "alpa": 8, "total": 11, "dinilai": 9, "persen": 11.1, "belum": 0 },
    "sesi": [{ "jadwalId": 181, "mapel": "Matematika", "guru": "Hj. Sitti Nurhaliza, S.Pd.", "jamMulai": "07:00", "jamSelesai": "08:30", "ruang": "R.101",
               "keadaan": "DITUTUP", "sesiId": 505, "hadir": 0, "terlambat": 1, "izin": 0, "sakit": 2, "alpa": 8, "belum": 0 }]
  }]
}
```
- `keadaan` per sesi: `BELUM_DIBUKA` · `DIBUKA` · `DITUTUP` · `TIDAK_DIBUKA` (jam sudah lewat tetapi guru tidak pernah membuka sesi).
- Sesi yang belum dibuka punya `hadir…belum` bernilai `null` (bukan 0).
- `belum` = siswa yang belum absen pada sesi yang **sedang dibuka**; ikut sebagai pembagi persen sementara.
- `pengajuanTertunda` adalah `null` untuk KEPSEK (tidak punya akses pengajuan).
- Hari libur / Minggu: `ringkasan` nol, `kelas: []`.
- Siapa yang belum absen → `GET /sesi/{sesiId}`.

### `GET /dashboard/tren`
`?per=hari|minggu|bulan` (bawaan `hari`) `&kelasId= &mapelId=` + periode. Bawaan periode: 14 hari (hari), 8 minggu (minggu), 12 bulan (bulan).
```json
{ "periode": { "dari": "2026-11-10", "sampai": "2026-11-23" }, "per": "hari", "kelasId": null,
  "seri": [{ "label": "2026-11-10", "hadir": 68, "terlambat": 7, "izin": 0, "sakit": 9, "alpa": 6, "total": 90, "dinilai": 81, "persen": 92.6 }] }
```
`label`: tanggal (hari), tanggal Senin (minggu), atau `YYYY-MM` (bulan). Hanya periode yang punya data muncul di `seri`.

### `GET /dashboard/perbandingan`
Perbandingan antar kelas; periode bawaan bulan ini.
```json
{ "periode": { "dari": "2026-11-01", "sampai": "2026-11-30" }, "ambang": 75,
  "kelas": [{ "id": 13, "nama": "DEMO X-A", "hadir": 351, "terlambat": 40, "izin": 0, "sakit": 5, "alpa": 35, "total": 431, "dinilai": 426, "persen": 91.8, "dibawahAmbang": false }] }
```

### `GET /dashboard/perlu-perhatian`
`?hari=30` (1–366) `&limit=50` (maks 200) `&kelasId=`. Siswa aktif yang memenuhi minimal satu alasan, paling bermasalah di atas.
```json
{ "periode": { "dari": "2026-10-25", "sampai": "2026-11-23" }, "hari": 30,
  "ambang": { "kehadiran": 75, "terlambat": 3, "alpa": 3 },
  "siswa": [{ "id": 152, "nis": "demo-s308", "nama": "Nadia Saputra", "kelas": { "id": 15, "nama": "DEMO XI-A" },
              "hadir": 20, "terlambat": 3, "izin": 0, "sakit": 0, "alpa": 19, "total": 42, "dinilai": 42, "persen": 54.8,
              "alasan": ["PERSEN_RENDAH", "SERING_TERLAMBAT", "ALPA_BERULANG"] }] }
```

---

## 10. Data master (CRUD)

Sumber daya: `siswa`, `guru`, `kelas`, `mapel`, `jadwal`, `tahun-ajaran`, `hari-libur`. Semuanya memakai pola yang sama:

| Method & path | Fungsi | Role |
|---|---|---|
| `GET /{sumber}?q=&page=&limit=` | daftar (cari `q` pada kolom teks) | ADMIN, KEPSEK, GURU |
| `GET /{sumber}/{id}` | satu data | ADMIN, KEPSEK, GURU |
| `POST /{sumber}` | tambah → **201** | ADMIN |
| `PUT /{sumber}/{id}` | ubah (boleh sebagian field) | ADMIN |
| `DELETE /{sumber}/{id}` | hapus → **204** | ADMIN |

Semua perubahan masuk log audit. Hanya field di tabel yang diterima; field lain diabaikan. `?` = opsional.

| Sumber | Field | Catatan |
|---|---|---|
| `siswa` | `nis`, `nama`, `jk` (`L`/`P`), `kelasId?`, `aktif?` | cari: nis, nama. Akun login dibuat otomatis (lihat bawah) |
| `guru` | `nip`, `nama`, `email?`, `aktif?` | cari: nip, nama, email. Akun login dibuat otomatis |
| `kelas` | `nama`, `tingkat` (`X`/`XI`/`XII`), `waliGuruId?`, `tahunAjaranId` | nama unik per tahun ajaran. Respons memuat `waliGuru`, `tahunAjaran` |
| `mapel` | `kode`, `nama`, `jamPerMinggu` | kode unik |
| `jadwal` | `kelasId`, `mapelId`, `guruId`, `hari` (`SENIN`…`SABTU`), `jamMulai`, `jamSelesai` (`HH:mm`), `ruang?` | `jamSelesai` harus setelah `jamMulai`. Tidak ada pengecekan bentrok guru/ruang |
| `tahun-ajaran` | `nama`, `semester` (`GANJIL`/`GENAP`), `mulai`, `selesai` (`YYYY-MM-DD`), `aktif?` | |
| `hari-libur` | `tanggal` (`YYYY-MM-DD`), `keterangan` | `tanggal` unik; urut tanggal naik |

**Akun otomatis siswa/guru.** Saat `POST /siswa` atau `POST /guru`, server membuat akun login (`username` = NIS/NIP) dengan **password awal acak** seperti `ppfjp-dbzf5`. Password awal **hanya ada di respons POST itu** (`passwordAwal`), tidak bisa dilihat lagi, dan tidak masuk log. Tampilkan ke admin untuk dicetak/diberikan ke pengguna; pengguna wajib menggantinya saat login pertama.

```json
// POST /siswa  {"nis":"demo-s999","nama":"Contoh Baru","jk":"L","kelasId":13}  → 201
{ "id": 156, "nis": "demo-s999", "nama": "Contoh Baru", "jk": "L", "aktif": true, "kelasId": 13, "userId": 192,
  "kelas": { "id": 13, "nama": "DEMO X-A", "tingkat": "X", "waliGuruId": 25, "tahunAjaranId": 1 },
  "passwordAwal": "ppfjp-dbzf5" }
```

Sinkronisasi otomatis: mengubah NIS/NIP/nama/status aktif ikut mengubah akun; menonaktifkan siswa atau memindahkan kelas mencabut token loginnya; mengganti wali kelas mencabut token guru terkait. Menghapus siswa/guru menghapus akunnya (bila akun punya riwayat di log audit, akun hanya dinonaktifkan dan username-nya dilepas agar NIS/NIP bisa didaftarkan lagi).

Contoh error: `POST /siswa` dengan NIS yang sudah ada → **409** `Data sudah ada (duplikat)`; dengan body kosong → **400**
```json
{ "message": "Data tidak valid", "errors": { "nis": "wajib diisi", "nama": "wajib diisi", "jk": "tidak valid" } }
```

### Pengaturan kehadiran

`GET /pengaturan` — ADMIN, KEPSEK, GURU. `PUT /pengaturan` — ADMIN (boleh sebagian field).

```json
{ "id": 1, "toleransiMenit": 10, "durasiSesiMenit": 15, "lampiranSakitWajib": true, "lampiranIzinWajib": false,
  "batasHariMundur": 7, "zonaWaktu": "Asia/Jakarta", "ambangKehadiran": 75, "ambangTerlambat": 3, "ambangAlpa": 3 }
```

| Field | Arti | Rentang |
|---|---|---|
| `toleransiMenit` | batas telat: absen setelah jam mulai + toleransi = `TERLAMBAT` | 0–120 |
| `durasiSesiMenit` | lama sesi terbuka sebelum ditutup otomatis | 1–240 |
| `lampiranSakitWajib` / `lampiranIzinWajib` | lampiran wajib pada pengajuan | true/false |
| `zonaWaktu` | `Asia/Jakarta` \| `Asia/Makassar` \| `Asia/Jayapura` | |
| `ambangKehadiran` | persen di bawah ini = "perlu perhatian" | 0–100 |
| `ambangTerlambat` / `ambangAlpa` | jumlah terlambat/alpa yang memicu "perlu perhatian" | 1–100 |

`batasHariMundur` tersisa di database tetapi sudah tidak dipakai (pengajuan kini hanya untuk hari ini) dan tidak bisa diubah. Nilai di luar rentang → 400 dengan `errors`.

---

## 11. Impor siswa dari Excel

Khusus ADMIN. Kelas dicocokkan dengan **nama kelas pada tahun ajaran aktif** (kolom Kelas boleh kosong). NIS: 3–20 huruf/angka, unik. JK: `L`/`P`. Maks 500 baris, berkas `.xlsx` maks 2 MB.

- `GET /siswa/impor/template` → berkas `template-impor-siswa.xlsx` (kolom: NIS, Nama, JK, Kelas).
- `POST /siswa/impor?mode=pratinjau` — *multipart*, field `file`. Hanya memvalidasi, **tidak menyimpan** (mode bawaan).
  ```json
  { "mode": "pratinjau", "total": 30, "valid": 28, "gagal": 2,
    "baris": [{ "baris": 2, "nis": "1001", "nama": "…", "jk": "L", "kelas": "X-A", "ok": true, "galat": [] }] }
  ```
- `POST /siswa/impor?mode=simpan` — menyimpan baris yang valid, melaporkan yang gagal. **201**
  ```json
  { "mode": "simpan", "total": 30, "berhasil": 28, "gagal": 2,
    "baris_gagal": [{ "baris": 5, "nis": "1004", "nama": "…", "jk": "L", "kelas": "X-Z", "ok": false, "galat": ["Kelas \"X-Z\" tidak ditemukan pada tahun ajaran aktif"] }],
    "akun_baru": [{ "nis": "1001", "nama": "…", "kelas": "X-A", "passwordAwal": "k3mpn-x7t2q" }] }
  ```
  `akun_baru` (dengan password awal acak) **hanya tampil sekali**. Tambahkan `&format=xlsx` agar daftar akun diterima sebagai berkas Excel siap cetak (header `X-Jumlah-Berhasil`, `X-Jumlah-Gagal`).

---

## 12. Pengguna (admin/kepsek)

Khusus ADMIN. Untuk akun **ADMIN dan KEPSEK**. Akun SISWA/GURU dikelola lewat Data Siswa / Data Guru (menu itu juga yang mengubah username/nama mereka).

| Endpoint | Fungsi |
|---|---|
| `GET /pengguna?role=&q=&page=&limit=` | daftar semua akun (`role`: `ADMIN|KEPSEK|GURU|SISWA`) |
| `GET /pengguna/{id}` | satu akun |
| `POST /pengguna` | buat akun ADMIN/KEPSEK |
| `PUT /pengguna/{id}` | ubah `username`, `nama`, `role` (ADMIN/KEPSEK), `aktif` |
| `POST /pengguna/{id}/reset-password` | reset password |
| `DELETE /pengguna/{id}` | hapus → 204 |

`POST /pengguna`
```json
{ "username": "demo-admin2", "nama": "Admin Cadangan", "role": "ADMIN", "password": "RahasiaBaru1" }
```
**201** → `{ "id": 194, "username": "demo-admin2", "nama": "Admin Cadangan", "role": "ADMIN", "aktif": true, "mustChangePassword": true, "createdAt": "…" }` (field `tokenVersion` ikut terkirim; abaikan saja). Akun baru wajib ganti password saat login pertama.

`POST /pengguna/{id}/reset-password`
- Akun **SISWA/GURU**, body kosong `{}` → server membuat password awal acak baru dan mengirimnya sekali:
  `{ "message": "Password direset. Pengguna wajib menggantinya saat login berikutnya.", "passwordAwal": "3x5aj-epv37" }`
- Akun **ADMIN/KEPSEK** → wajib `{ "passwordBaru": "LebihBaru123" }` (min 8); respons tanpa `passwordAwal`.

Token pengguna tersebut dicabut dan ia wajib mengganti password pada login berikutnya.

Aturan: tidak bisa menonaktifkan/mengubah peran/menghapus akun sendiri (400); akun siswa/guru tidak bisa diubah atau dihapus dari sini (400); akun yang sudah punya riwayat di log audit tidak bisa dihapus, hanya dinonaktifkan (409).

---

## 13. Log audit

Khusus ADMIN, hanya baca. Mencatat pembuatan/ubah/hapus data master, ganti & reset password, koreksi kehadiran, proses pengajuan, impor, dan ekspor.

### `GET /audit`
`?aksi=&entitas=&userId=&dari=YYYY-MM-DD&sampai=YYYY-MM-DD&page=&limit=` (bawaan 25; tanggal menurut zona sekolah).
```json
{ "data": [{ "id": 3, "waktu": "2026-11-23T02:28:21.558Z",
             "pelaku": { "id": 154, "username": "demo-g1", "nama": "Hj. Sitti Nurhaliza, S.Pd.", "role": "GURU" },
             "aksi": "EKSPOR", "entitas": "Rekap", "entitasId": null, "sebelum": null,
             "sesudah": { "mode": "ringkasan", "kelas": ["DEMO X-A"], "dari": "2026-11-01", "sampai": "2026-11-30", "mapelId": null } }],
  "meta": { "page": 1, "limit": 2, "total": 3, "totalPages": 2 } }
```
`sebelum`/`sesudah` berisi keadaan data sebelum dan sesudah perubahan (objek JSON). Password dan hash tidak pernah dicatat.

### `GET /audit/pilihan`
Untuk isi dropdown filter: `{ "aksi": ["EKSPOR","SETUJUI","TANDAI_MANUAL"], "entitas": ["Kehadiran","Pengajuan","Rekap"] }`.

---

## 14. Aturan bisnis yang perlu diketahui frontend

**Status kehadiran:** `HADIR`, `TERLAMBAT`, `IZIN`, `SAKIT`, `ALPA`. **Sumber:** `QR` (siswa memindai), `PENGAJUAN` (izin/sakit disetujui), `MANUAL` (koreksi guru), `SISTEM` (Alpa otomatis saat sesi ditutup).

**Rumus persentase kehadiran** (di semua rekap & dashboard):

```
persen = (hadir + terlambat) / (hadir + terlambat + alpa) × 100
```

- Izin dan Sakit dihitung sebagai **tidak hadir** (muncul di kolomnya sendiri), tetapi **tidak ikut** dalam persentase; hanya Alpa yang menurunkannya.
- `dinilai` = pembagi persentase (`hadir + terlambat + alpa`). `total` = semua catatan termasuk izin/sakit.
- `persen` bernilai `null` jika `dinilai` = 0. Tampilkan sebagai "–", bukan 0%.
- Hanya sesi berstatus **ditutup** yang dihitung di rekap/tren/perbandingan. Sesi yang masih berjalan hanya muncul di `/dashboard/hari-ini`.

**"Perlu perhatian"** (`perhatian` / `alasan`): `PERSEN_RENDAH` (persen < `ambangKehadiran`, hanya jika sudah ada minimal 5 sesi dinilai), `SERING_TERLAMBAT` (terlambat ≥ `ambangTerlambat`), `ALPA_BERULANG` (alpa ≥ `ambangAlpa`).

**Pengajuan:** hanya untuk hari ini; satu pengajuan aktif (menunggu/disetujui) per siswa per hari; lampiran hanya bisa diunduh lewat endpoint berizin.

**Password awal:** untuk siswa/guru berbentuk acak `xxxxx-xxxxx`, hanya tampil sekali saat dibuat/direset, dan wajib diganti pada login pertama. Karena itu: tampilkan `passwordAwal` di antarmuka admin dengan jelas ("catat sekarang, tidak akan ditampilkan lagi").

**Akun demo** (dari `npm run db:seed-demo`; password semua `Demo12345`): `demo-kepsek`, `demo-g1`…`demo-g6` (g1–g3 wali kelas; g4–g6 pengampu), siswa `demo-s101`, `demo-s201`, `demo-s301` (rajin), `demo-s107` (sering terlambat), `demo-s108` (sering alpa), `demo-baru` (belum ganti password, untuk menguji `GANTI_PASSWORD`). Admin dari `npm run db:seed` (`admin` + `SEED_ADMIN_PASSWORD`).

1. Akun demo (dari seed-demo.js)

Setelah menjalankan perintah ini di folder backend, semua akun demo terbuat:

npm run db:seed-demo

Password semua akun demo sama: Demo12345. Tabel lengkapnya juga tercetak di terminal setelah perintah selesai. Isinya:

