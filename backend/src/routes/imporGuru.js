import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../db.js';
import { HttpError, wrap } from '../lib/http.js';
import { auth, roles } from '../middleware/auth.js';
import { catat } from '../lib/audit.js';
import { hashAwal, sandiAcak } from '../lib/sandi.js';
import { bacaBerkas, validasi, buatTemplate } from '../lib/importGuru.js';

/**
 * Impor massal guru dari Excel (.xlsx) atau CSV (khusus ADMIN). Setiap guru otomatis mendapat akun login (username = NIP).
 *  GET  /api/guru/impor/template        -> unduh berkas contoh
 *  POST /api/guru/impor?mode=pratinjau  -> validasi saja, tidak menyimpan (default)
 *  POST /api/guru/impor?mode=simpan     -> simpan baris yang valid. Respons memuat `akun_baru` (NIP + passwordAwal acak, hanya ditampilkan SEKALI).
 * multipart/form-data, field "file" (maks 2 MB, maks 200 baris).
 */
export const imporGuru = Router();
imporGuru.use(auth, roles('ADMIN'));
const unggah = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

imporGuru.get('/template', wrap(async (req, res) => {
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="template-impor-guru.xlsx"' });
  res.send(await buatTemplate());
}));

imporGuru.post('/', unggah.single('file'), wrap(async (req, res) => {
  const mode = req.query.mode === 'simpan' ? 'simpan' : 'pratinjau';
  if (!req.file) throw new HttpError(400, 'Berkas belum dipilih (field "file")');
  let rows;
  try { rows = await bacaBerkas(req.file.buffer, req.file.originalname); } catch (e) { throw new HttpError(400, e.message); }

  const ada = await prisma.user.findMany({ where: { username: { in: rows.map(r => r.nip).filter(Boolean) } }, select: { username: true } });
  const hasil = validasi(rows, new Set(ada.map(a => a.username)));
  const ringkas = h => ({ baris: h.baris, nip: h.nip, nama: h.nama, email: h.email, ok: h.ok, galat: h.galat });
  const total = hasil.length, valid = hasil.filter(h => h.ok);
  if (mode === 'pratinjau') return res.json({ mode, total, valid: valid.length, gagal: total - valid.length, baris: hasil.map(ringkas) });

  const gagal = hasil.filter(h => !h.ok).map(ringkas); let berhasil = 0; const akunBaru = [];
  for (const h of valid) {
    const pw = sandiAcak();
    try {
      await prisma.$transaction(async tx => {
        const u = await tx.user.create({ data: { username: h.nip, nama: h.nama, role: 'GURU', passwordHash: await hashAwal(pw), mustChangePassword: true } });
        await tx.guru.create({ data: { nip: h.nip, nama: h.nama, email: h.email || null, userId: u.id } });
      });
      berhasil++; akunBaru.push({ nip: h.nip, nama: h.nama, passwordAwal: pw });
    } catch (e) {
      if (e.code !== 'P2002') throw e;
      gagal.push({ ...ringkas(h), ok: false, galat: ['NIP sudah terdaftar'] });
    }
  }
  await catat(prisma, req.user.id, 'IMPORT', 'guru', null, null, { berkas: req.file.originalname, total, berhasil, gagal: gagal.length });
  gagal.sort((a, b) => a.baris - b.baris);
  res.set('Cache-Control', 'no-store'); // berisi password awal
  res.status(201).json({ mode, total, berhasil, gagal: gagal.length, baris_gagal: gagal, akun_baru: akunBaru });
}));