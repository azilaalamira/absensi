import { Router } from 'express';
import ExcelJS from 'exceljs';
import { prisma } from '../db.js';
import { HttpError, wrap } from '../lib/http.js';
import { auth, roles } from '../middleware/auth.js';
import { catat } from '../lib/audit.js';
import { hashAwal, sandiAcak } from '../lib/sandi.js';

/**
 * Aksi massal siswa (khusus ADMIN). Dipasang di /api/siswa SEBELUM router master supaya tidak ditangkap /siswa/:id.
 *  POST /api/siswa/pindah-kelas   { siswaIds:[], kelasId }                       -> pindahkan siswa terpilih ke satu kelas
 *  POST /api/siswa/naik-kelas     { pemetaan:[{ dariKelasId, keKelasId|null }] }  -> naik kelas per kelas; keKelasId null = lulus (siswa dinonaktifkan)
 *  POST /api/siswa/status         { siswaIds:[], aktif:true|false }              -> aktifkan / nonaktifkan banyak siswa
 *  POST /api/siswa/reset-massal   { siswaIds:[] } (maks 200)                     -> password awal baru untuk tiap siswa (dikirim SEKALI di respons)
 *  POST /api/siswa/ekspor         { siswaIds:[] }                                -> berkas Excel daftar siswa
 * Siswa yang dipindah / dinonaktifkan: token login lama dicabut (harus login ulang). Semua aksi masuk log audit.
 */
export const siswaMassal = Router();
const admin = [auth, roles('ADMIN')];
const MAKS = 2000;

const daftarId = (v, nama = 'siswaIds', maks = MAKS) => {
  if (!Array.isArray(v) || !v.length) throw new HttpError(400, 'Belum ada siswa yang dipilih', { [nama]: 'Pilih minimal satu siswa' });
  const ids = [...new Set(v.map(Number))];
  if (ids.some(n => !Number.isInteger(n) || n < 1)) throw new HttpError(400, 'Daftar siswa tidak valid', { [nama]: 'ID siswa harus bilangan bulat positif' });
  if (ids.length > maks) throw new HttpError(400, `Maksimal ${maks} siswa per permintaan`, { [nama]: `Terlalu banyak (maks ${maks})` });
  return ids;
};
const cabutToken = (tx, userIds) => userIds.length ? tx.user.updateMany({ where: { id: { in: userIds } }, data: { tokenVersion: { increment: 1 } } }) : null;

siswaMassal.post('/pindah-kelas', ...admin, wrap(async (req, res) => {
  const ids = daftarId(req.body?.siswaIds), kelasId = Number(req.body?.kelasId);
  if (!Number.isInteger(kelasId) || kelasId < 1) throw new HttpError(400, 'Kelas tujuan belum dipilih', { kelasId: 'Pilih kelas tujuan' });
  const kelas = await prisma.kelas.findUnique({ where: { id: kelasId }, include: { tahunAjaran: true } });
  if (!kelas) throw new HttpError(400, 'Kelas tujuan tidak ditemukan', { kelasId: 'Kelas tidak ditemukan' });
  const hasil = await prisma.$transaction(async tx => {
    const siswa = await tx.siswa.findMany({ where: { id: { in: ids } }, select: { id: true, kelasId: true, userId: true } });
    const pindah = siswa.filter(s => s.kelasId !== kelasId);
    if (pindah.length) {
      await tx.siswa.updateMany({ where: { id: { in: pindah.map(s => s.id) } }, data: { kelasId } });
      await cabutToken(tx, pindah.map(s => s.userId).filter(Boolean));
    }
    await catat(tx, req.user.id, 'PINDAH_KELAS', 'siswa', null, { siswaIds: pindah.map(s => s.id) }, { kelasId, kelas: kelas.nama, jumlah: pindah.length });
    return { dipindah: pindah.length, dilewati: siswa.length - pindah.length, tidakDitemukan: ids.length - siswa.length };
  });
  res.json({ ...hasil, kelas: kelas.nama, tahunAjaran: `${kelas.tahunAjaran.nama} ${kelas.tahunAjaran.semester}` });
}));

siswaMassal.post('/naik-kelas', ...admin, wrap(async (req, res) => {
  const peta = req.body?.pemetaan;
  if (!Array.isArray(peta) || !peta.length) throw new HttpError(400, 'Belum ada kelas yang diproses', { pemetaan: 'Isi minimal satu kelas' });
  if (peta.length > 200) throw new HttpError(400, 'Terlalu banyak kelas dalam satu permintaan (maks 200)');
  const dari = new Set();
  for (const p of peta) {
    const a = Number(p?.dariKelasId), b = p?.keKelasId == null ? null : Number(p.keKelasId);
    if (!Number.isInteger(a) || a < 1 || (b !== null && (!Number.isInteger(b) || b < 1))) throw new HttpError(400, 'Pemetaan kelas tidak valid');
    if (a === b) throw new HttpError(400, 'Kelas asal dan tujuan tidak boleh sama');
    if (dari.has(a)) throw new HttpError(400, 'Satu kelas asal hanya boleh muncul sekali');
    dari.add(a); p.dariKelasId = a; p.keKelasId = b;
  }
  const semuaId = [...new Set(peta.flatMap(p => [p.dariKelasId, p.keKelasId].filter(Boolean)))];
  const kelas = await prisma.kelas.findMany({ where: { id: { in: semuaId } } });
  if (kelas.length !== semuaId.length) throw new HttpError(400, 'Ada kelas yang tidak ditemukan');
  const hasil = await prisma.$transaction(async tx => {
    let dipindah = 0, diluluskan = 0;
    for (const p of peta) {
      const siswa = await tx.siswa.findMany({ where: { kelasId: p.dariKelasId, aktif: true }, select: { id: true, userId: true } });
      if (!siswa.length) continue;
      const ids = siswa.map(s => s.id), uids = siswa.map(s => s.userId).filter(Boolean);
      if (p.keKelasId) { await tx.siswa.updateMany({ where: { id: { in: ids } }, data: { kelasId: p.keKelasId } }); dipindah += ids.length; }
      else {
        await tx.siswa.updateMany({ where: { id: { in: ids } }, data: { aktif: false } });
        if (uids.length) await tx.user.updateMany({ where: { id: { in: uids } }, data: { aktif: false } });
        diluluskan += ids.length;
      }
      await cabutToken(tx, uids);
    }
    await catat(tx, req.user.id, 'NAIK_KELAS', 'siswa', null, null, { pemetaan: peta, dipindah, diluluskan });
    return { dipindah, diluluskan };
  });
  res.json(hasil);
}));

siswaMassal.post('/status', ...admin, wrap(async (req, res) => {
  const ids = daftarId(req.body?.siswaIds); if (typeof req.body?.aktif !== 'boolean') throw new HttpError(400, 'Status tidak valid', { aktif: 'Harus true atau false' });
  const aktif = req.body.aktif;
  const jumlah = await prisma.$transaction(async tx => {
    const siswa = await tx.siswa.findMany({ where: { id: { in: ids }, aktif: !aktif }, select: { id: true, userId: true } });
    if (siswa.length) {
      await tx.siswa.updateMany({ where: { id: { in: siswa.map(s => s.id) } }, data: { aktif } });
      const uids = siswa.map(s => s.userId).filter(Boolean);
      if (uids.length) await tx.user.updateMany({ where: { id: { in: uids } }, data: { aktif, ...(aktif ? {} : { tokenVersion: { increment: 1 } }) } });
    }
    await catat(tx, req.user.id, aktif ? 'AKTIFKAN_MASSAL' : 'NONAKTIFKAN_MASSAL', 'siswa', null, null, { siswaIds: siswa.map(s => s.id) });
    return siswa.length;
  });
  res.json({ diubah: jumlah });
}));

siswaMassal.post('/reset-massal', ...admin, wrap(async (req, res) => {
  const ids = daftarId(req.body?.siswaIds, 'siswaIds', 200);
  const siswa = await prisma.siswa.findMany({ where: { id: { in: ids }, userId: { not: null } }, include: { kelas: true }, orderBy: [{ kelasId: 'asc' }, { nama: 'asc' }] });
  const akun = [];
  for (const s of siswa) {
    const pw = sandiAcak();
    await prisma.user.update({ where: { id: s.userId }, data: { passwordHash: await hashAwal(pw), mustChangePassword: true, tokenVersion: { increment: 1 } } });
    akun.push({ id: s.id, nis: s.nis, nama: s.nama, kelas: s.kelas?.nama || '', passwordAwal: pw });
  }
  await catat(prisma, req.user.id, 'RESET_PASSWORD_MASSAL', 'siswa', null, null, { siswaIds: akun.map(a => a.id) });
  res.set('Cache-Control', 'no-store'); // berisi password awal
  res.json({ jumlah: akun.length, tanpaAkun: ids.length - akun.length, akun });
}));

siswaMassal.post('/ekspor', ...admin, wrap(async (req, res) => {
  const ids = daftarId(req.body?.siswaIds);
  const siswa = await prisma.siswa.findMany({ where: { id: { in: ids } }, include: { kelas: { include: { tahunAjaran: true } }, user: { select: { lastLoginAt: true } } }, orderBy: [{ kelasId: 'asc' }, { nama: 'asc' }] });
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Siswa');
  ws.columns = [{ header: 'NIS', key: 'nis', width: 16 }, { header: 'Nama', key: 'nama', width: 34 }, { header: 'L/P', key: 'jk', width: 7 }, { header: 'Kelas', key: 'kelas', width: 16 }, { header: 'Tahun Ajaran', key: 'ta', width: 22 }, { header: 'Status', key: 'status', width: 11 }, { header: 'Login Terakhir', key: 'login', width: 20 }];
  ws.getRow(1).font = { bold: true }; ws.getColumn('nis').numFmt = '@'; ws.views = [{ state: 'frozen', ySplit: 1 }];
  siswa.forEach(s => ws.addRow({ nis: s.nis, nama: s.nama, jk: s.jk, kelas: s.kelas?.nama || 'Belum ditempatkan', ta: s.kelas ? `${s.kelas.tahunAjaran.nama} ${s.kelas.tahunAjaran.semester}` : '', status: s.aktif ? 'Aktif' : 'Nonaktif', login: s.user?.lastLoginAt ? s.user.lastLoginAt.toISOString().replace('T', ' ').slice(0, 16) + ' UTC' : 'Belum pernah' }));
  await catat(prisma, req.user.id, 'EKSPOR', 'siswa', null, null, { jumlah: siswa.length });
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="daftar-siswa.xlsx"' });
  res.send(Buffer.from(await wb.xlsx.writeBuffer()));
}));