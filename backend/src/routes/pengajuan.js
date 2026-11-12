import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { prisma } from '../db.js';
import { HttpError, wrap, parse } from '../lib/http.js';
import { auth, roles } from '../middleware/auth.js';
import { catat } from '../lib/audit.js';
import { ambilPengaturan } from '../lib/pengaturan.js';
import { waktuSekolah, tglDate } from '../lib/waktu.js';
import { periksa, simpanBerkas, hapusBerkas, lokasi, MAKS_UKURAN, MAKS_BERKAS } from '../lib/lampiran.js';

/**
 * Pengajuan izin/sakit. SISWA: ajukan & lihat milik sendiri. GURU: hanya untuk kelas yang ia walikan. ADMIN: semua.
 * KEPSEK tidak punya akses (data kesehatan siswa dibatasi: siswa pengaju, wali kelas, admin).
 */
export const pengajuan = Router();
pengajuan.use(auth, roles('SISWA', 'GURU', 'ADMIN'));

const MAKS_HARI = 31;
const idOf = (req, k = 'id') => { const n = Number(req.params[k]); if (!Number.isInteger(n)) throw new HttpError(400, 'ID tidak valid'); return n; };
const unggah = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAKS_UKURAN, files: MAKS_BERKAS, fields: 10, parts: 20 } });
const batasKirim = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, keyGenerator: req => 'u' + req.user.id, standardHeaders: true, legacyHeaders: false, message: { message: 'Terlalu banyak pengajuan, coba lagi nanti' } });

const INCLUDE = { siswa: { include: { kelas: { include: { waliGuru: true } } } }, lampiran: true, diprosesOleh: { select: { nama: true } } };
const tampil = p => ({
  id: p.id, jenis: p.jenis, tanggalMulai: p.tanggalMulai, tanggalSelesai: p.tanggalSelesai, alasan: p.alasan, status: p.status, catatanProses: p.catatanProses,
  diprosesPada: p.diprosesPada, diprosesOleh: p.diprosesOleh?.nama || null, createdAt: p.createdAt,
  siswa: { id: p.siswa.id, nis: p.siswa.nis, nama: p.siswa.nama, kelas: p.siswa.kelas ? { id: p.siswa.kelas.id, nama: p.siswa.kelas.nama } : null },
  lampiran: p.lampiran.map(l => ({ id: l.id, namaFile: l.namaFile, tipe: l.tipe, ukuran: l.ukuran })), // path penyimpanan tidak pernah dikirim
});

const profilSiswa = async user => {
  const s = await prisma.siswa.findUnique({ where: { userId: user.id } });
  if (!s || !s.aktif) throw new HttpError(403, 'Data siswa tidak ditemukan atau tidak aktif');
  return s;
};
const guruSaya = user => (user.role === 'GURU' ? prisma.guru.findUnique({ where: { userId: user.id } }) : null);
const waliDari = (u, p) => u.role === 'GURU' && p.siswa.kelas?.waliGuru?.userId === u.id;
const bolehProses = (u, p) => u.role === 'ADMIN' || waliDari(u, p);
const bolehLihat = (u, p) => bolehProses(u, p) || (u.role === 'SISWA' && p.siswa.userId === u.id);
async function muat(id, user) {
  const p = await prisma.pengajuan.findUnique({ where: { id }, include: INCLUDE });
  if (!p || !bolehLihat(user, p)) throw new HttpError(404, 'Pengajuan tidak ditemukan'); // tidak membedakan "tidak ada" dan "bukan milik Anda"
  return p;
}
const tgl = (v, nama) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '') || isNaN(tglDate(v))) throw new HttpError(400, 'Data tidak valid', { [nama]: 'format YYYY-MM-DD' }); return v; };
const hari = s => Math.round((tglDate(s) - tglDate('1970-01-01')) / 86400000);

// ---- Siswa mengajukan (multipart/form-data: jenis, tanggalMulai, tanggalSelesai, alasan, lampiran[] opsional/wajib sesuai pengaturan)
pengajuan.post('/', roles('SISWA'), batasKirim, unggah.array('lampiran', MAKS_BERKAS), wrap(async (req, res) => {
  const siswa = await profilSiswa(req.user), peng = await ambilPengaturan();
  const d = parse({ jenis: 'e:IZIN|SAKIT', alasan: 's' }, req.body);
  if (d.alasan.length > 1000) throw new HttpError(400, 'Data tidak valid', { alasan: 'maksimal 1000 karakter' });
  const mulai = tgl(req.body.tanggalMulai, 'tanggalMulai'), selesai = tgl(req.body.tanggalSelesai, 'tanggalSelesai');
  if (selesai < mulai) throw new HttpError(400, 'Data tidak valid', { tanggalSelesai: 'tidak boleh sebelum tanggal mulai' });
  if (hari(selesai) - hari(mulai) + 1 > MAKS_HARI) throw new HttpError(400, 'Data tidak valid', { tanggalSelesai: `rentang maksimal ${MAKS_HARI} hari` });
  const hariIni = waktuSekolah(peng.zonaWaktu).tanggal;
  if (hari(hariIni) - hari(mulai) > peng.batasHariMundur) throw new HttpError(400, `Pengajuan hanya boleh untuk maksimal ${peng.batasHariMundur} hari ke belakang`);

  const berkas = periksa(req.files);
  const wajibLampiran = d.jenis === 'SAKIT' ? peng.lampiranSakitWajib : peng.lampiranIzinWajib;
  if (wajibLampiran && !berkas.length) throw new HttpError(400, `Lampiran wajib untuk pengajuan ${d.jenis.toLowerCase()}`);
  const bentrok = await prisma.pengajuan.findFirst({ where: { siswaId: siswa.id, status: { in: ['MENUNGGU', 'DISETUJUI'] }, tanggalMulai: { lte: tglDate(selesai) }, tanggalSelesai: { gte: tglDate(mulai) } } });
  if (bentrok) throw new HttpError(409, 'Sudah ada pengajuan (menunggu/disetujui) pada rentang tanggal tersebut');

  await simpanBerkas(berkas);
  let p;
  try {
    p = await prisma.pengajuan.create({ data: { siswaId: siswa.id, jenis: d.jenis, tanggalMulai: tglDate(mulai), tanggalSelesai: tglDate(selesai), alasan: d.alasan,
      lampiran: { create: berkas.map(({ buffer, ...meta }) => meta) } }, include: INCLUDE });
  } catch (e) { await hapusBerkas(berkas); throw e; } // jangan tinggalkan berkas yatim
  res.status(201).json(tampil(p));
}));

// ---- Daftar. SISWA: milik sendiri. GURU: kelas perwalian. ADMIN: semua. ?status=&jenis=&kelasId=&q=&page=&limit=
pengajuan.get('/', wrap(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1), limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  const q = String(req.query.q || '').trim(), status = String(req.query.status || ''), jenis = String(req.query.jenis || '');
  const where = { ...(['MENUNGGU', 'DISETUJUI', 'DITOLAK', 'DIBATALKAN'].includes(status) && { status }), ...(['IZIN', 'SAKIT'].includes(jenis) && { jenis }) };
  if (req.user.role === 'SISWA') where.siswaId = (await profilSiswa(req.user)).id;
  else {
    const g = await guruSaya(req.user), kelasId = parseInt(req.query.kelasId) || undefined;
    if (req.user.role === 'GURU') { if (!g) return res.json({ data: [], meta: { page, limit, total: 0, totalPages: 0 } }); where.siswa = { kelas: { waliGuruId: g.id, ...(kelasId && { id: kelasId }) } }; }
    else if (kelasId || q) where.siswa = { ...(kelasId && { kelasId }) };
    if (q) where.siswa = { ...where.siswa, OR: [{ nama: { contains: q } }, { nis: { contains: q } }] };
  }
  const urut = status === 'MENUNGGU' ? { createdAt: 'asc' } : { createdAt: 'desc' }; // tertunda: yang terlama di atas
  const [rows, total] = await Promise.all([prisma.pengajuan.findMany({ where, include: INCLUDE, orderBy: [urut, { id: 'desc' }], skip: (page - 1) * limit, take: limit }), prisma.pengajuan.count({ where })]);
  res.json({ data: rows.map(tampil), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}));

pengajuan.get('/:id', wrap(async (req, res) => res.json(tampil(await muat(idOf(req), req.user)))));

// ---- Siswa membatalkan selama masih MENUNGGU
pengajuan.post('/:id/batal', roles('SISWA'), wrap(async (req, res) => {
  const id = idOf(req), p = await muat(id, req.user);
  const u = await prisma.pengajuan.updateMany({ where: { id, status: 'MENUNGGU' }, data: { status: 'DIBATALKAN' } });
  if (!u.count) throw new HttpError(409, 'Pengajuan sudah diproses dan tidak dapat dibatalkan');
  await catat(prisma, req.user.id, 'BATAL', 'Pengajuan', id, { status: p.status }, { status: 'DIBATALKAN' });
  res.json(tampil(await muat(id, req.user)));
}));

/** Pengajuan disetujui -> catatan kehadiran IZIN/SAKIT untuk sesi yang SUDAH ada pada rentang tanggal.
 *  Sesi yang belum dibuka terisi otomatis saat dibuka. ALPA otomatis (sumber SISTEM) yang sudah terlanjur dicatat dikoreksi; HADIR/TERLAMBAT dan tanda manual tidak diubah. */
async function terapkan(tx, p) {
  if (!p.siswa.kelasId) return { dibuat: 0, dikoreksi: 0 };
  const sesi = await tx.sesiAbsensi.findMany({ where: { tanggal: { gte: p.tanggalMulai, lte: p.tanggalSelesai }, jadwal: { kelasId: p.siswa.kelasId } }, select: { id: true } });
  if (!sesi.length) return { dibuat: 0, dikoreksi: 0 };
  const ids = sesi.map(s => s.id), catatan = 'Pengajuan disetujui';
  const before = await tx.kehadiran.count({ where: { siswaId: p.siswaId, sesiId: { in: ids } } });
  await tx.kehadiran.createMany({ data: ids.map(sesiId => ({ sesiId, siswaId: p.siswaId, status: p.jenis, sumber: 'PENGAJUAN', catatan })), skipDuplicates: true });
  const koreksi = await tx.kehadiran.updateMany({ where: { siswaId: p.siswaId, sesiId: { in: ids }, status: 'ALPA', sumber: 'SISTEM' }, data: { status: p.jenis, sumber: 'PENGAJUAN', catatan } });
  const after = await tx.kehadiran.count({ where: { siswaId: p.siswaId, sesiId: { in: ids } } });
  return { dibuat: after - before, dikoreksi: koreksi.count };
}

const proses = status => wrap(async (req, res) => {
  const id = idOf(req), p = await muat(id, req.user);
  if (!bolehProses(req.user, p)) throw new HttpError(403, 'Hanya wali kelas siswa atau admin yang dapat memproses pengajuan');
  const { catatanProses } = parse({ catatanProses: 's?' }, { catatanProses: req.body?.catatan });
  if (catatanProses && catatanProses.length > 500) throw new HttpError(400, 'Data tidak valid', { catatan: 'maksimal 500 karakter' });
  const hasil = await prisma.$transaction(async tx => {
    const u = await tx.pengajuan.updateMany({ where: { id, status: 'MENUNGGU' }, data: { status, diprosesOlehId: req.user.id, catatanProses: catatanProses ?? null, diprosesPada: new Date() } });
    if (!u.count) throw new HttpError(409, 'Pengajuan sudah diproses atau dibatalkan siswa');
    return status === 'DISETUJUI' ? terapkan(tx, p) : null;
  });
  await catat(prisma, req.user.id, status === 'DISETUJUI' ? 'SETUJUI' : 'TOLAK', 'Pengajuan', id, { status: 'MENUNGGU' }, { status, catatan: catatanProses ?? null, kehadiran: hasil });
  res.json({ ...tampil(await muat(id, req.user)), kehadiran: hasil });
});
pengajuan.post('/:id/setujui', roles('GURU', 'ADMIN'), proses('DISETUJUI'));
pengajuan.post('/:id/tolak', roles('GURU', 'ADMIN'), proses('DITOLAK'));

// ---- Unduh lampiran: hanya siswa pengaju, wali kelas, admin. Frontend mengambilnya dengan header Authorization lalu menampilkannya sebagai blob.
pengajuan.get('/:id/lampiran/:lampiranId', wrap(async (req, res) => {
  const p = await muat(idOf(req), req.user), l = p.lampiran.find(x => x.id === idOf(req, 'lampiranId'));
  if (!l) throw new HttpError(404, 'Lampiran tidak ditemukan');
  res.set({ 'Content-Type': l.tipe, 'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(l.namaFile)}`, 'Cache-Control': 'private, no-store' });
  res.sendFile(lokasi(l.path), e => { if (e && !res.headersSent) res.status(404).json({ message: 'Berkas tidak ditemukan' }); });
}));
