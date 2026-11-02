# PRD Frontend — Sistem Informasi Kehadiran & Monitoring Siswa

## 1. Tujuan Frontend
Frontend merupakan bagian antarmuka web yang digunakan oleh Siswa, Guru/Wali Kelas, Admin, dan Kepala Sekolah untuk berinteraksi dengan sistem kehadiran.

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
| Siswa | Absensi dan pengajuan | Absen, izin/sakit, riwayat |
| Guru/Wali Kelas | Monitoring kelas | Kehadiran, approval, koreksi, rekap |
| Admin | Pengelolaan sistem | Data master, QR, pengaturan, laporan |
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
Dashboard, Kehadiran, Siswa, Guru, Kelas, Tahun Ajaran, QR Code, Pengajuan, Rekap, Hari Libur, Pengaturan, Log Audit

### Wali Kelas
Dashboard, Kehadiran Kelas, Pengajuan, Koreksi, Rekap

### Kepala Sekolah
Dashboard, Monitoring, Rekap, Export

### Siswa
Dashboard, Absen, Pengajuan Izin/Sakit, Riwayat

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
- Konfirmasi Absen
- Pengajuan Izin/Sakit
- Riwayat

### Wali Kelas
- Dashboard
- Kehadiran
- Pengajuan
- Koreksi
- Rekap

### Admin
- Dashboard
- Siswa
- Guru
- Kelas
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
- Status kehadiran
- Waktu absensi
- Tombol absen
- Ajukan izin/sakit
- Riwayat

### Dashboard Wali Kelas
- Summary card
- Siswa belum absen
- Grafik tren
- Pengajuan menunggu
- Koreksi data

### Dashboard Admin
- Ringkasan sekolah
- Data master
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
/wali-kelas/kehadiran
/wali-kelas/pengajuan
/wali-kelas/koreksi
/wali-kelas/rekap
/admin
/admin/siswa
/admin/guru
/admin/kelas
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
- Dashboard menampilkan card, tabel, grafik
- Form validasi jelas
- Responsive
- Role-based navigation

## 20. Prioritas Pengerjaan

| Minggu | Fokus |
|---------|---------|
| 1 | Analisis kebutuhan & design system |
| 2 | Setup project & login |
| 3 | Data master |
| 4 | QR management & absensi |
| 5 | Pengajuan izin/sakit |
| 6 | Dashboard & monitoring |
| 7 | Testing & bug fixing |

## 21. Catatan Implementasi
Frontend berfokus pada pengalaman pengguna, penyajian data, input, navigasi, responsive design, dan feedback. Aturan bisnis utama tetap menjadi tanggung jawab backend.
