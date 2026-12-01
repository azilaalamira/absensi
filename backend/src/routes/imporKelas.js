import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../db.js';
import { HttpError, wrap } from '../lib/http.js';
import { auth, roles } from '../middleware/auth.js';
import { catat } from '../lib/audit.js';
import { bacaBerkas, validasi, buatTemplate } from '../lib/importKelas.js';

/**
 * Impor massal kelas dari Excel (.xlsx) atau CSV (khusus ADMIN).
 *  GET  /api/kelas/impor/template                          -> unduh berkas contoh
 *  POST /api/kelas/impor?tahunAjaranId=ID&mode=pratinjau   -> validasi saja, tidak menyimpan (default)
 *  POST /api/kelas/impor?tahunAjaranId=ID&mode=simpan      -> simpan baris yang valid, baris gagal dilaporkan
 * multipart/form-data, field "file" (maks 2 MB, maks 200 baris). Wali kelas dicocokkan lewat NIP guru.
 */
export const imporKelas = Router();
imporKelas.use(auth, roles('ADMIN'));
const unggah = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

imporKelas.get('/template', wrap(async (req, res) => {
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="template-impor-kelas.xlsx"' });
  res.send(await buatTemplate());
}));

imporKelas.post('/', unggah.single('file'), wrap(async (req, res) => {
  const mode = req.query.mode === 'simpan' ? 'simpan' : 'pratinjau', taId = Number(req.query.tahunAjaranId);
  if (!Number.isInteger(taId) || taId < 1) throw new HttpError(400, 'Tahun ajaran tujuan belum dipilih');
  const ta = await prisma.tahunAjaran.findUnique({ where: { id: taId } });
  if (!ta) throw new HttpError(400, 'Tahun ajaran tidak ditemukan');
  if (!req.file) throw new HttpError(400, 'Berkas belum dipilih (field "file")');
  let rows;
  try { rows = await bacaBerkas(req.file.buffer, req.file.originalname); } catch (e) { throw new HttpError(400, e.message); }

  const [kelasAda, guru] = await Promise.all([prisma.kelas.findMany({ where: { tahunAjaranId: taId }, select: { nama: true, waliGuruId: true } }), prisma.guru.findMany({ select: { id: true, nip: true, nama: true, aktif: true } })]);
  const namaAda = new Set(kelasAda.map(k => k.nama.toLowerCase())), waliAda = new Map(kelasAda.filter(k => k.waliGuruId).map(k => [k.waliGuruId, k.nama]));
  const hasil = validasi(rows, namaAda, new Map(guru.map(g => [g.nip, g])), waliAda);
  const ringkas = h => ({ baris: h.baris, nama: h.nama, tingkat: h.tingkat, jurusan: h.jurusan, wali: h.wali, ok: h.ok, galat: h.galat });
  const total = hasil.length, valid = hasil.filter(h => h.ok);
  if (mode === 'pratinjau') return res.json({ mode, tahunAjaran: `${ta.nama} ${ta.semester}`, total, valid: valid.length, gagal: total - valid.length, baris: hasil.map(ringkas) });

  let berhasil = 0; const gagal = hasil.filter(h => !h.ok).map(ringkas);
  for (const h of valid) {
    try { await prisma.kelas.create({ data: { nama: h.nama, tingkat: h.tingkat, jurusan: h.jurusan || null, waliGuruId: h.waliGuruId, tahunAjaranId: taId } }); berhasil++; }
    catch (e) { if (e.code !== 'P2002') throw e; gagal.push({ ...ringkas(h), ok: false, galat: ['Nama kelas sudah ada di tahun ajaran ini'] }); }
  }
  await catat(prisma, req.user.id, 'IMPORT', 'kelas', null, null, { berkas: req.file.originalname, tahunAjaranId: taId, total, berhasil, gagal: gagal.length });
  res.json({ mode, total, berhasil, gagal: gagal.length, baris_gagal: gagal });
}));