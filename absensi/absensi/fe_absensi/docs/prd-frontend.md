# PRD Frontend — Sistem Informasi Kehadiran & Monitoring Siswa

## 1. Tujuan Frontend
Frontend merupakan bagian antarmuka web yang digunakan oleh Siswa, Guru/Wali Kelas, Admin, dan Kepala Sekolah untuk berinteraksi dengan sistem kehadiran.

Absensi dilakukan **per mata pelajaran**: siswa wajib absen pada setiap sesi mata pelajaran sesuai jadwal kelas, dan wajib absen kembali ketika mata pelajaran berganti. Absensi tidak lagi dilakukan satu kali per hari (aturan lengkap pada bagian 22).

### Karakteristik
- Modern, bersih, dan profesional
- Mudah dipahami oleh pengguna sekolah
- Mobile-responsive
- Komponen UI konsisten dan reusable
- Informasi dan status ditampilkan jelas
- Menu dan action menyesuaikan role pengguna

## 2. Target Pengguna & Role

| Role | Fokus Frontend | Akses Utama |
|------|------|------|
| Siswa | Absensi per mata pelajaran dan pengajuan | Absen tiap sesi mapel, izin/sakit, riwayat |
| Guru/Wali Kelas | Sesi absensi mapel dan monitoring kelas | Buka/tutup sesi, kehadiran per mapel, approval, koreksi, rekap |
| Admin | Pengelolaan sistem | Data master, mata pelajaran, jadwal pelajaran, QR, pengaturan, laporan |
| Kepala Sekolah | Monitoring sekolah | Dashboard, rekap, export |

## 3. Design Direction
Konsep visual: **Clean, Modern, Friendly, Professional**.

## 4. Design System — Color Palette

| Kategori | Warna | Hex |
|----------|--------|------|
| Primary | Putih | #FFFFFF |
| Secondary 1 | Hijau | #22C55E |
| Secondary 2 | Orange | #F97316 |
| Background | Off White | #F8FAFC |
| Text Primary | Dark | #1F2937 |
| Text Secondary | Gray | #64748B |
| Border | Light Gray | #E2E8F0 |
| Danger | Red | #EF4444 |

### Status
- Hadir → Hijau
- Terlambat → Orange
- Izin → Biru
- Sakit → Ungu
- Alpa → Merah
- Menunggu → Orange

Status kehadiran dicatat **per sesi mata pelajaran**, bukan per hari.

## 5. Typography
- Font: Inter
- Alternatif: Plus Jakarta Sans
- Heading 1: 28–32 px
- Heading 2: 22–24 px
- Heading 3: 18–20 px
- Body: 14–16 px
- Caption: 12–13 px

## 6. Layout & Grid
- Desktop: Sidebar + Topbar + Main Content
- Sidebar: 240–260 px
- Dashboard menggunakan card grid
- Tabel untuk data detail
- Mobile satu kolom

## 7. Navigasi per Role

### Admin
Dashboard, Kehadiran, Siswa, Guru, Kelas, Mata Pelajaran, Jadwal Pelajaran, Tahun Ajaran, QR Code, Pengajuan, Rekap, Hari Libur, Pengaturan, Log Audit

### Wali Kelas
Dashboard, Sesi Absensi Mapel, Kehadiran Kelas, Pengajuan, Koreksi, Rekap

### Kepala Sekolah
Dashboard, Monitoring, Rekap, Export

### Siswa
Dashboard, Jadwal & Absen Mapel, Pengajuan Izin/Sakit, Riwayat

## 8. Reusable Components
- Button
- Input
- Select
- Date Picker
- File Upload
- Card
- Table
- Badge
- Modal
- Toast/Notification
- Alert
- Dropdown
- Pagination
- Loading/Skeleton
- Empty State
- Confirm Dialog
- Sidebar
- Navbar/Topbar

## 9. Daftar Halaman Frontend

### Semua
- Login

### Siswa
- Dashboard
- Jadwal & Absen Mapel (konfirmasi absen per sesi)
- Pengajuan Izin/Sakit
- Riwayat

### Wali Kelas
- Dashboard
- Sesi Absensi Mapel
- Kehadiran
- Pengajuan
- Koreksi
- Rekap

### Admin
- Dashboard
- Siswa
- Guru
- Kelas
- Mata Pelajaran
- Jadwal Pelajaran
- Tahun Ajaran
- QR Code
- Pengaturan
- Hari Libur
- Rekap
- Log Audit

### Kepala Sekolah
- Dashboard
- Rekap

## 10. Detail UI per Role

### Login
- Logo sekolah
- Username/NISN
- Password
- Error state
- Loading state

### Dashboard Siswa
- Nama & kelas
- Jadwal mata pelajaran hari ini (jam, mapel, guru, ruang)
- Status kehadiran per mata pelajaran
- Waktu absensi tiap mapel
- Tombol absen pada sesi yang sedang aktif
- Ajukan izin/sakit
- Riwayat

### Dashboard Wali Kelas
- Summary card
- Sesi mapel yang sedang berlangsung (buka/tutup sesi, tampilkan QR)
- Siswa belum absen pada sesi aktif
- Grafik tren
- Pengajuan menunggu
- Koreksi data

### Dashboard Admin
- Ringkasan sekolah
- Data master (siswa, guru, kelas, mata pelajaran, jadwal)
- QR management
- Pengaturan
- Rekap & export

### Dashboard Kepala Sekolah
- Read-only monitoring
- Grafik tren
- Perbandingan kelas
- Export laporan

## 11. Table, Badge, dan Action
Status menggunakan badge:
- 🟢 Hadir
- 🟠 Terlambat
- 🔵 Izin
- 🟣 Sakit
- 🔴 Alpa

## 12. Form & Validation UI
- Label di atas input
- Field wajib bertanda *
- Error dekat field
- Loading submit
- Upload tampilkan nama & ukuran file

## 13. UI States
- Loading
- Success
- Error
- Empty
- Unauthorized
- Confirmation
- Disabled

## 14. Responsive Design

| Device | Ketentuan |
|---------|-----------|
| Desktop ≥ 1024px | Sidebar, topbar, multi-column |
| Tablet 768–1023px | Sidebar collapse |
| Mobile < 768px | Satu kolom, hamburger menu |

## 15. Routing

```text
/login
/siswa
/siswa/absensi
/siswa/pengajuan
/siswa/riwayat
/wali-kelas
/wali-kelas/sesi
/wali-kelas/kehadiran
/wali-kelas/pengajuan
/wali-kelas/koreksi
/wali-kelas/rekap
/admin
/admin/siswa
/admin/guru
/admin/kelas
/admin/mapel
/admin/jadwal
/admin/tahun-ajaran
/admin/qr
/admin/pengaturan
/admin/hari-libur
/admin/rekap
/admin/audit-log
/kepala-sekolah
/kepala-sekolah/dashboard
/kepala-sekolah/rekap
```

## 16. Frontend vs Backend

| Frontend | Backend |
|-----------|-----------|
| Menampilkan form | Validasi & simpan data |
| Membaca token URL | Validasi token QR |
| Menampilkan status | Menentukan status |
| Menampilkan jadwal & sesi mapel | Menentukan sesi aktif dari jadwal dan waktu server |
| Route protection UI | Authorization |
| Validasi awal file | Validasi server |

## 17. Teknologi Frontend
- HTML, CSS, JavaScript
- Chart.js
- ExcelJS
- QR via kamera HP
- Framework mengikuti keputusan tim

## 18. Frontend Testing Checklist
- Login berhasil/gagal
- Redirect QR
- Absen per sesi mapel (sesi dibuka/ditutup, pindah mapel wajib absen lagi)
- Validasi QR
- Role access
- Upload file
- UI states
- Responsive
- Double click prevention

## 19. Frontend Acceptance Criteria
- Halaman sesuai role
- Design system konsisten
- Alur QR berjalan
- Absensi dilakukan per mata pelajaran, bukan sekali sehari
- Dashboard menampilkan card, tabel, grafik
- Form validasi jelas
- Responsive
- Role-based navigation

## 20. Prioritas Pengerjaan

| Minggu | Fokus |
|---------|---------|
| 1 | Analisis kebutuhan & design system |
| 2 | Setup project & login |
| 3 | Data master (termasuk mata pelajaran & jadwal) |
| 4 | QR management & absensi per mata pelajaran |
| 5 | Pengajuan izin/sakit |
| 6 | Dashboard & monitoring |
| 7 | Testing & bug fixing |

## 21. Catatan Implementasi
Frontend berfokus pada pengalaman pengguna, penyajian data, input, navigasi, responsive design, dan feedback. Aturan bisnis utama tetap menjadi tanggung jawab backend.

## 22. Aturan Absensi Per Mata Pelajaran

### Prinsip
- Kehadiran dicatat per **sesi mata pelajaran** (kelas + mata pelajaran + guru + tanggal + jam pelajaran).
- Siswa wajib absen pada setiap sesi. Ketika mata pelajaran berganti (misalnya jam 08.00 Bahasa Indonesia lalu berganti ke Matematika), siswa wajib absen lagi.
- Tidak ada lagi absen satu kali per hari. Kehadiran harian hanya menjadi rekap turunan dari seluruh sesi pada hari tersebut.

### Alur Siswa
1. Siswa membuka Jadwal & Absen Mapel dan melihat daftar sesi hari ini beserta statusnya (Hadir, Sesi Aktif/Belum Absen, Menunggu Guru, Sesi Belum Dibuka).
2. Saat guru membuka sesi, tombol absen aktif pada sesi tersebut.
3. Siswa scan QR dinamis sesi (atau ruang) lalu konfirmasi. Sistem mencatat status untuk sesi itu saja.
4. Pada pergantian mapel, siswa mengulang langkah 2-3 untuk sesi berikutnya.

### Alur Guru / Wali Kelas
1. Guru membuka sesi absensi mapel (manual, atau otomatis sesuai jadwal bila diatur admin) dan menampilkan QR di proyektor.
2. Guru memantau siswa yang sudah dan belum absen pada sesi aktif, serta dapat menandai manual atau memberi dispensasi.
3. Guru menutup sesi. Siswa yang belum absen dan tidak memiliki izin/sakit sah ditandai Alpa untuk sesi tersebut.
4. Wali kelas memantau rekap kelas dan memproses pengajuan izin/sakit.

### Aturan Status
| Status | Ketentuan per sesi |
|--------|--------------------|
| Hadir | Absen sebelum batas toleransi dari jam mulai sesi |
| Terlambat | Absen setelah batas toleransi, selama sesi masih dibuka |
| Izin / Sakit | Pengajuan disetujui; berlaku untuk sesi pada tanggal/rentang yang diajukan |
| Alpa | Sesi ditutup atau berakhir tanpa absen dan tanpa izin/sakit sah |

- Satu siswa hanya memiliki satu catatan per sesi.
- Absen hanya dapat dilakukan saat sesi dibuka dan pada jadwal kelas siswa tersebut.
- Status dan sesi aktif ditentukan oleh backend berdasarkan jadwal dan waktu server.

### Dampak pada Antarmuka
- Admin: halaman Mata Pelajaran dan Jadwal Pelajaran (hari, jam pelajaran, kelas, guru pengampu, ruang) serta pengaturan toleransi keterlambatan per sesi.
- Siswa: dashboard menampilkan jadwal dan status per mapel.
- Guru/Wali Kelas: halaman Sesi Absensi Mapel (buka/tutup sesi, QR, daftar kehadiran sesi).
- Kepala Sekolah: rekap dapat difilter per kelas, per mata pelajaran, dan per periode.
- Rekap dan ekspor: tersedia per sesi, per mata pelajaran, per siswa, dan rekap harian turunan.

### Pertanyaan Terbuka
- Apakah absensi gerbang saat kedatangan tetap dipakai di samping absensi per mapel, atau diganti sepenuhnya?
- Bagaimana status sesi bila guru tidak hadir atau jam pelajaran kosong?
- Apakah izin/sakit berlaku untuk seluruh sesi hari itu, atau dapat diajukan untuk mapel tertentu (Izin Mapel)?
- Berapa toleransi keterlambatan per sesi, dan apakah berbeda untuk jam pelajaran panjang (blok 3 jam)?
- Bagaimana ambang kehadiran harian yang dihitung dari sesi-sesi (mis. hadir minimal berapa sesi dianggap hadir hari itu)?
