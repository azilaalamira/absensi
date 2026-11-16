import { prisma } from '../db.js';
import { tglDate } from './waktu.js';

export const STATUS = ['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA'];
/** Persentase kehadiran hanya dinilai bila sudah ada cukup sesi, agar siswa baru dengan 1-2 catatan tidak langsung ditandai. */
export const MIN_SESI_PERSEN = 5;

/** Rumus persentase kehadiran: (HADIR + TERLAMBAT) / (HADIR + TERLAMBAT + ALPA) x 100.
 *  Izin & Sakit bukan hadir, tetapi tidak ikut dihitung dalam persentase (hanya Alpa yang menurunkannya). `dinilai` = pembagi persentase. */
export function hitung(c = {}) {
  const r = { hadir: c.HADIR || 0, terlambat: c.TERLAMBAT || 0, izin: c.IZIN || 0, sakit: c.SAKIT || 0, alpa: c.ALPA || 0 };
  r.total = r.hadir + r.terlambat + r.izin + r.sakit + r.alpa;
  r.dinilai = r.hadir + r.terlambat + r.alpa;
  r.persen = r.dinilai ? Math.round(((r.hadir + r.terlambat) / r.dinilai) * 1000) / 10 : null;
  return r;
}
export function alasanPerhatian(r, peng) {
  const a = [];
  if (r.dinilai >= MIN_SESI_PERSEN && r.persen < peng.ambangKehadiran) a.push('PERSEN_RENDAH');
  if (r.terlambat >= peng.ambangTerlambat) a.push('SERING_TERLAMBAT');
  if (r.alpa >= peng.ambangAlpa) a.push('ALPA_BERULANG');
  return a;
}
/** Filter sesi untuk rekap: hanya sesi yang sudah DITUTUP (semua siswa sudah punya catatan) pada rentang tanggal. */
export const whereSesi = ({ dari, sampai, ...jadwal }) => ({ status: 'DITUTUP', tanggal: { gte: tglDate(dari), lte: tglDate(sampai) }, ...(Object.keys(jadwal).length && { jadwal }) });

/** groupBy -> Map(siswaId -> { STATUS: n }) */
export async function hitungPerSiswa(whereKehadiran) {
  const rows = await prisma.kehadiran.groupBy({ by: ['siswaId', 'status'], where: whereKehadiran, _count: { _all: true } });
  const m = new Map();
  for (const r of rows) { if (!m.has(r.siswaId)) m.set(r.siswaId, {}); m.get(r.siswaId)[r.status] = r._count._all; }
  return m;
}
export const jumlahkan = list => { const t = {}; for (const c of list) for (const [k, v] of Object.entries(c)) t[k] = (t[k] || 0) + v; return t; };

/** Rekap satu kelas: semua siswa aktif kelas itu (walau 0 catatan) + siswa lain yang punya catatan pada sesi kelas ini. */
export async function rekapKelas({ kelasId, dari, sampai, mapelId, guruId }, peng) {
  const sesi = whereSesi({ dari, sampai, kelasId, ...(mapelId && { mapelId }), ...(guruId && { guruId }) });
  const [peta, totalSesi, aktif] = await Promise.all([
    hitungPerSiswa({ sesi }), prisma.sesiAbsensi.count({ where: sesi }),
    prisma.siswa.findMany({ where: { kelasId, aktif: true }, select: { id: true } })]);
  const ids = [...new Set([...aktif.map(s => s.id), ...peta.keys()])];
  const siswa = await prisma.siswa.findMany({ where: { id: { in: ids } }, select: { id: true, nis: true, nama: true, jk: true, aktif: true, kelasId: true }, orderBy: { nama: 'asc' } });
  const daftar = siswa.map(s => { const r = hitung(peta.get(s.id)); return { ...s, ...r, perhatian: alasanPerhatian(r, peng) }; });
  return { totalSesi, ringkasan: hitung(jumlahkan([...peta.values()])), siswa: daftar };
}
