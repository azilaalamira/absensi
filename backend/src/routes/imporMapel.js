import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../db.js';
import { HttpError, wrap } from '../lib/http.js';
import { auth, roles } from '../middleware/auth.js';
import { catat } from '../lib/audit.js';
import { bacaBerkas, validasi, buatTemplate } from '../lib/importMapel.js';

/**
 * Impor massal mata pelajaran dari Excel (.xlsx) atau CSV (khusus ADMIN).
 *  GET  /api/mapel/impor/template        -> unduh berkas contoh
 *  POST /api/mapel/impor?mode=pratinjau  -> validasi saja, tidak menyimpan (default)
 *  POST /api/mapel/impor?mode=simpan     -> simpan baris yang valid, baris gagal dilaporkan
 * Unggah sebagai multipart/form-data, field "file" (maks 2 MB, maks 200 baris).
 */
export const imporMapel = Router();
imporMapel.use(auth, roles('ADMIN'));
const unggah = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

imporMapel.get('/template', wrap(async (req, res) => {
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="template-impor-mapel.xlsx"' });
  res.send(await buatTemplate());
}));

imporMapel.post('/', unggah.single('file'), wrap(async (req, res) => {
  const mode = req.query.mode === 'simpan' ? 'simpan' : 'pratinjau';
  if (!req.file) throw new HttpError(400, 'Berkas belum dipilih (field "file")');
  let rows;
  try { rows = await bacaBerkas(req.file.buffer, req.file.originalname); } catch (e) { throw new HttpError(400, e.message); }

  const ada = await prisma.mataPelajaran.findMany({ select: { kode: true } });
  const hasil = validasi(rows, new Set(ada.map(a => a.kode.toUpperCase())));
  const ringkas = h => ({ baris: h.baris, kode: h.kode, nama: h.nama, jam: h.jam, kelompok: h.kelompok, ok: h.ok, galat: h.galat });
  const total = hasil.length, valid = hasil.filter(h => h.ok);
  if (mode === 'pratinjau') return res.json({ mode, total, valid: valid.length, gagal: total - valid.length, baris: hasil.map(ringkas) });

  let berhasil = 0; const gagal = hasil.filter(h => !h.ok).map(ringkas);
  for (const h of valid) {
    try { await prisma.mataPelajaran.create({ data: { kode: h.kode, nama: h.nama, jamPerMinggu: h.jam, kelompok: h.kelompok } }); berhasil++; }
    catch (e) { if (e.code !== 'P2002') throw e; gagal.push({ ...ringkas(h), ok: false, galat: ['Kode sudah terdaftar'] }); } // didaftarkan permintaan lain saat proses berjalan
  }
  await catat(prisma, req.user.id, 'IMPORT', 'mapel', null, null, { berkas: req.file.originalname, total, berhasil, gagal: gagal.length });
  res.json({ mode, total, berhasil, gagal: gagal.length, baris_gagal: gagal });
}));