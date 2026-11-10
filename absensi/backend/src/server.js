import 'dotenv/config';
import { app } from './app.js';
import { tutupKadaluarsa } from './lib/sesi.js';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET wajib diisi di .env (minimal 32 karakter).');
  process.exit(1);
}
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`API berjalan di http://localhost:${port}`));

// Penutupan sesi otomatis: sesi yang durasinya habis ditutup dan siswa yang belum absen ditandai Alpa (cek tiap menit).
const sapu = () => tutupKadaluarsa().catch(e => console.error('Gagal menutup sesi kedaluwarsa:', e));
sapu(); setInterval(sapu, 60 * 1000).unref();
