import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { prisma } from '../db.js';
import { HttpError, wrap } from '../lib/http.js';
import { auth } from '../middleware/auth.js';
import { lingkup, bolehKelas } from '../lib/akses.js';
import { MAKS_FOTO, periksaFoto, simpanFoto, hapusFoto, lokasiFoto, tipeDariNama } from '../lib/foto.js';

/** Foto profil milik sendiri (semua peran). Berkas tidak pernah dilayani publik: frontend mengambilnya dengan token lalu menampilkannya sebagai blob. */
export const foto = Router();
foto.use(auth);
const unggah = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAKS_FOTO, files: 1, fields: 2, parts: 4 } });
const batas = rateLimit({ windowMs: 60 * 1000, limit: 10, keyGenerator: req => 'f' + req.user.id, standardHeaders: true, legacyHeaders: false, message: { message: 'Terlalu banyak percobaan unggah foto, coba lagi sebentar' } });

// 204 bila belum punya foto (bukan galat, supaya konsol browser tetap bersih).
foto.get('/saya', wrap(async (req, res) => {
  const nama = req.user.foto;
  if (!nama) return res.status(204).end();
  res.set({ 'Content-Type': tipeDariNama(nama), 'Cache-Control': 'private, no-store' });
  res.sendFile(lokasiFoto(nama), e => { if (e && !res.headersSent) res.status(204).end(); });
}));

// Foto siswa untuk guru/admin/kepsek (daftar siswa kelas). GURU hanya untuk kelas perwalian/ajarnya. 204 bila siswa belum punya foto.
foto.get('/siswa/:id', wrap(async (req, res) => {
  if (!['ADMIN', 'KEPSEK', 'GURU'].includes(req.user.role)) throw new HttpError(403, 'Tidak diizinkan');
  const id = Number(req.params.id); if (!Number.isInteger(id)) throw new HttpError(400, 'ID tidak valid');
  const [siswa, a] = await Promise.all([prisma.siswa.findUnique({ where: { id }, include: { user: { select: { foto: true } } } }), lingkup(req.user)]);
  if (!siswa || (!a.semua && !(siswa.kelasId && bolehKelas(a, siswa.kelasId)))) throw new HttpError(404, 'Siswa tidak ditemukan');
  const nama = siswa.user?.foto;
  if (!nama) return res.status(204).end();
  res.set({ 'Content-Type': tipeDariNama(nama), 'Cache-Control': 'private, max-age=60' });
  res.sendFile(lokasiFoto(nama), e => { if (e && !res.headersSent) res.status(204).end(); });
}));

// Ganti foto: multipart/form-data, field "foto" (JPG/PNG/WebP, maks. 2 MB). Foto lama dihapus.
foto.post('/', batas, unggah.single('foto'), wrap(async (req, res) => {
  const baru = periksaFoto(req.file), lama = req.user.foto;
  await simpanFoto(baru);
  try { await prisma.user.update({ where: { id: req.user.id }, data: { foto: baru.nama } }); }
  catch (e) { await hapusFoto(baru.nama); throw e; }
  await hapusFoto(lama);
  res.json({ message: 'Foto profil diperbarui' });
}));

foto.delete('/', wrap(async (req, res) => {
  const lama = req.user.foto;
  await prisma.user.update({ where: { id: req.user.id }, data: { foto: null } });
  await hapusFoto(lama);
  res.json({ message: 'Foto profil dihapus' });
}));