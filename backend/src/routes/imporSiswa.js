import { Router } from 'express';
import multer from 'multer';
import { hashAwal } from '../lib/sandi.js';
import { prisma } from '../db.js';
import { HttpError, wrap } from '../lib/http.js';
import { auth, roles } from '../middleware/auth.js';
import { catat } from '../lib/audit.js';
import { sandiAcak } from '../lib/sandi.js';
import { bacaExcel, validasi, buatTemplate, buatDaftarAkun } from '../lib/importSiswa.js';

/**
 * Impor massal siswa dari Excel (khusus ADMIN).
 *  GET  /api/siswa/impor/template        -> unduh berkas contoh
 *  POST /api/siswa/impor?mode=pratinjau  -> validasi saja, tidak menyimpan (default)
 *  POST /api/siswa/impor?mode=simpan     -> simpan baris yang valid, baris gagal dilaporkan. Respons memuat `akun_baru` (NIS + passwordAwal acak,
 *                                           hanya ditampilkan SEKALI). Tambahkan &format=xlsx untuk menerima daftar akun sebagai berkas Excel.
 * Unggah sebagai multipart/form-data, field "file" (.xlsx, maks 2 MB).
 */
export const imporSiswa = Router();
imporSiswa.use(auth, roles('ADMIN'));
const unggah = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

imporSiswa.get('/template', wrap(async (req, res) => {
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="template-impor-siswa.xlsx"' });
  res.send(await buatTemplate());
}));

imporSiswa.post('/', unggah.single('file'), wrap(async (req, res) => {
  const mode = req.query.mode === 'simpan' ? 'simpan' : 'pratinjau';
  if (!req.file) throw new HttpError(400, 'Berkas belum dipilih (field "file")');
  let rows;
  try { rows = await bacaExcel(req.file.buffer); } catch (e) { throw new HttpError(400, e.message); }

  // Kelas dicocokkan dengan nama pada tahun ajaran aktif; NIS yang sudah ada dicek ke tabel akun (username = NIS/NIP)
  const kelas = await prisma.kelas.findMany({ where: { tahunAjaran: { aktif: true } }, select: { id: true, nama: true } });
  const kelasMap = new Map();
  for (const k of kelas) { const key = k.nama.toLowerCase(); kelasMap.set(key, kelasMap.has(key) ? null : k.id); }
  const ada = await prisma.user.findMany({ where: { username: { in: rows.map(r => r.nis).filter(Boolean) } }, select: { username: true } });
  const hasil = validasi(rows, kelasMap, new Set(ada.map(a => a.username)));

  const ringkas = h => ({ baris: h.baris, nis: h.nis, nama: h.nama, jk: h.jk, kelas: h.kelas, ok: h.ok, galat: h.galat });
  const total = hasil.length, valid = hasil.filter(h => h.ok);
  if (mode === 'pratinjau') return res.json({ mode, total, valid: valid.length, gagal: total - valid.length, baris: hasil.map(ringkas) });

  const gagal = hasil.filter(h => !h.ok).map(ringkas);
  let berhasil = 0; const akunBaru = [];
  for (const h of valid) {
    const pw = sandiAcak();
    try {
      await prisma.$transaction(async tx => {
        const u = await tx.user.create({ data: { username: h.nis, nama: h.nama, role: 'SISWA', passwordHash: await hashAwal(pw), mustChangePassword: true } });
        await tx.siswa.create({ data: { nis: h.nis, nama: h.nama, jk: h.jk, kelasId: h.kelasId, userId: u.id } });
      });
      berhasil++; akunBaru.push({ nis: h.nis, nama: h.nama, kelas: h.kelas, passwordAwal: pw });
    } catch (e) {
      if (e.code !== 'P2002') throw e; // NIS terdaftar oleh permintaan lain saat proses berjalan
      gagal.push({ ...ringkas(h), ok: false, galat: ['NIS sudah terdaftar'] });
    }
  }
  await catat(prisma, req.user.id, 'IMPORT', 'siswa', null, null, { berkas: req.file.originalname, total, berhasil, gagal: gagal.length });
  gagal.sort((a, b) => a.baris - b.baris);
  res.set('Cache-Control', 'no-store'); // berisi password awal
  if (req.query.format === 'xlsx') {
    res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="akun-siswa-baru.xlsx"', 'X-Jumlah-Berhasil': String(berhasil), 'X-Jumlah-Gagal': String(gagal.length) });
    return res.status(201).send(await buatDaftarAkun(akunBaru, gagal));
  }
  res.status(201).json({ mode, total, berhasil, gagal: gagal.length, baris_gagal: gagal, akun_baru: akunBaru });
}));
