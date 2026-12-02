import { prisma } from '../db.js';

/**
 * Lingkup data per peran untuk rekap/dashboard.
 *  ADMIN, KEPSEK : seluruh sekolah.
 *  GURU          : kelas perwaliannya (semua mapel) + kelas yang ia ajar (hanya baris sesi mapel miliknya).
 */
export async function lingkup(user) {
  if (user.role !== 'GURU') return { semua: true, wali: new Set(), pengampu: new Set(), guruId: null };
  const g = await prisma.guru.findUnique({ where: { userId: user.id } });
  if (!g) return { semua: false, wali: new Set(), pengampu: new Set(), guruId: null };
  const [wali, ajar] = await Promise.all([
    prisma.kelas.findMany({ where: { waliGuruId: g.id }, select: { id: true } }),
    prisma.jadwal.findMany({ where: { guruId: g.id }, select: { kelasId: true }, distinct: ['kelasId'] })]);
  return { semua: false, wali: new Set(wali.map(k => k.id)), pengampu: new Set(ajar.map(j => j.kelasId)), guruId: g.id };
}
export const bolehKelas = (a, kelasId) => a.semua || a.wali.has(kelasId) || a.pengampu.has(kelasId);
/** Pembatas baris untuk kelas yang hanya diajar (bukan diwalikan): hanya sesi milik guru itu. */
export const batasJadwal = (a, kelasId) => (a.semua || a.wali.has(kelasId) ? {} : { guruId: a.guruId });
/** Filter Kehadiran untuk guru lintas kelas (wali: semua mapel; pengampu: mapel sendiri). */
export const filterKehadiranGuru = a => ({ OR: [{ sesi: { jadwal: { kelas: { waliGuruId: a.guruId } } } }, { sesi: { jadwal: { guruId: a.guruId } } }] });
/** Dashboard: ADMIN/KEPSEK -> null (semua kelas); GURU -> kelas yang ia walikan atau ajar. */
export const kelasDashboard = a => (a.semua ? null : [...new Set([...a.wali, ...a.pengampu])]);
