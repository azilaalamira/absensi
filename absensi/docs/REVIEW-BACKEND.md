# Hasil Review Backend (perbaikan)

## Yang diperbaiki
1. **Guru tidak lagi bisa membaca semua siswa/guru.** `GET /api/siswa` untuk GURU hanya mengembalikan siswa di kelas yang diwalikan/diajarnya. Untuk GURU, field `nip`, `email`, `userId` dibuang dari semua respons master (guru, kelas.waliGuru, jadwal.guru). ADMIN & KEPSEK tetap melihat lengkap.
2. **Ubah sebagian jadwal/tahun ajaran divalidasi.** `PUT {jamSelesai:"09:00"}` kini dicek terhadap `jamMulai` yang tersimpan.
3. **Hapus siswa/guru tidak menghilangkan nama pelaku di log audit.** Bila akunnya punya jejak, akun dinonaktifkan dan username dilepas (`dihapus-<id>-<username>`), sehingga NIS/NIP bisa didaftarkan lagi. Hapus dilakukan dalam satu transaksi. `DELETE /api/pengguna/:id` memberi 409 bila akun punya riwayat (nonaktifkan saja).
4. **Impor Excel ±8x lebih cepat** (500 siswa ≈ 6 detik): password awal memakai bcrypt cost 6, password pilihan pengguna tetap cost 10.
5. **JWT dipaku ke HS256.**

## Konfigurasi baru (`.env`, opsional)
- `ABSEN_URL` : alamat halaman absen untuk isi QR, mis. `http://192.168.1.5:5173/absen` (agar QR bisa dipindai dari HP lewat jaringan yang sama). Bila kosong dipakai `APP_URL/absen`.
- `TRUST_PROXY` : isi `1` bila backend berada di belakang proxy/hosting, supaya pembatas login membaca IP pengguna yang benar.

## Catatan serah-terima untuk frontend
- Tangani respons 403 `code: "GANTI_PASSWORD"` -> arahkan ke halaman ganti password (`POST /api/auth/ganti-password`).
- Siapkan halaman `/absen` yang membaca `?sesi=&kode=` lalu memanggil endpoint absen QR.
- `api.js` jangan memaksa `Content-Type: application/json` bila body-nya `FormData` (impor Excel & unggah lampiran).
- Alamat API jangan di-hardcode `localhost:3000` bila diakses dari HP; pakai IP komputer dan tambahkan origin-nya di `CORS_ORIGIN`.
