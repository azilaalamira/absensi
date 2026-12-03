import crypto from 'node:crypto';
import { prisma } from '../db.js';
import { ambilPengaturan } from './pengaturan.js';
import { waktuSekolah, keMenit } from './waktu.js';

/** Sesi boleh dibuka paling awal sekian menit sebelum jam pelajaran dimulai. */
export const BUKA_AWAL_MENIT = 15;

// ---- QR dinamis: kode berganti tiap QR_PERIODE_DETIK; kode periode sebelumnya masih diterima (toleransi jam tangan/jaringan).
const periode = () => Math.max(10, parseInt(process.env.QR_PERIODE_DETIK) || 30);
const kodeUntuk = (rahasia, w) => crypto.createHmac('sha256', rahasia).update(String(w)).digest('hex').slice(0, 8).toUpperCase();

export function kodeSekarang(rahasia, now = Date.now()) {
  const p = periode(), w = Math.floor(now / 1000 / p);
  return { kode: kodeUntuk(rahasia, w), berlakuHingga: new Date((w + 1) * p * 1000), periodeDetik: p };
}
export function kodeValid(rahasia, kode, now = Date.now()) {
  if (typeof kode !== 'string' || !/^[0-9A-Fa-f]{8}$/.test(kode)) return false; // hanya 8 karakter heksadesimal (cegah error pada karakter non-ASCII)
  const w = Math.floor(now / 1000 / periode()), b = Buffer.from(kode.toUpperCase());
  return [w, w - 1].some(x => crypto.timingSafeEqual(Buffer.from(kodeUntuk(rahasia, x)), b));
}
export const bacaToken = () => crypto.randomBytes(32).toString('hex');

/** Sesi dianggap masih menerima absen selama DIBUKA dan belum melewati durasi (Pengaturan.durasiSesiMenit). */
export const sesiAktif = (sesi, durasiMenit, now = Date.now()) =>
  sesi.status === 'DIBUKA' && !!sesi.dibukaPada && now < sesi.dibukaPada.getTime() + durasiMenit * 60000;

/** Lama sesi (menit) sejak dibukaPada. Bila dibuka sebelum jam mulai, jendela dihitung dari jam mulai (bukan dari saat dibuka),
 *  sehingga sesi yang dibuka lebih awal tidak habis sebelum/begitu pelajaran dimulai. */
export const durasiEfektif = (sesi, peng, jamMulai) => {
  if (!sesi?.dibukaPada) return peng.durasiSesiMenit;
  const w = waktuSekolah(peng.zonaWaktu, sesi.dibukaPada);
  return peng.durasiSesiMenit + Math.max(0, keMenit(jamMulai) - w.menit);
};

/** Siswa aktif di kelas yang punya pengajuan DISETUJUI pada tanggal sesi -> catatan IZIN/SAKIT (sumber PENGAJUAN). */
async function isiIzin(tx, sesi, kelasId) {
  const siswa = await tx.siswa.findMany({ where: { kelasId, aktif: true, kehadiran: { none: { sesiId: sesi.id } } }, select: { id: true } });
  if (!siswa.length) return 0;
  const izin = await tx.pengajuan.findMany({
    where: { siswaId: { in: siswa.map(s => s.id) }, status: 'DISETUJUI', tanggalMulai: { lte: sesi.tanggal }, tanggalSelesai: { gte: sesi.tanggal } },
    select: { siswaId: true, jenis: true }, orderBy: { id: 'asc' } });
  const peta = new Map(izin.map(i => [i.siswaId, i.jenis]));
  const data = [...peta].map(([siswaId, status]) => ({ sesiId: sesi.id, siswaId, status, sumber: 'PENGAJUAN', catatan: 'Pengajuan disetujui' }));
  if (data.length) await tx.kehadiran.createMany({ data, skipDuplicates: true });
  return data.length;
}
export const isiIzinSesi = isiIzin;

/** Tutup sesi: siswa aktif tanpa catatan -> IZIN/SAKIT bila ada pengajuan sah, selain itu ALPA. Aman dipanggil berulang (idempotent). */
export async function tutupSesi(sesiId) {
  return prisma.$transaction(async tx => {
    const u = await tx.sesiAbsensi.updateMany({ where: { id: sesiId, status: 'DIBUKA' }, data: { status: 'DITUTUP', ditutupPada: new Date() } });
    if (!u.count) return null; // sudah ditutup oleh proses lain
    const sesi = await tx.sesiAbsensi.findUnique({ where: { id: sesiId }, include: { jadwal: true } });
    const izin = await isiIzin(tx, sesi, sesi.jadwal.kelasId);
    const sisa = await tx.siswa.findMany({ where: { kelasId: sesi.jadwal.kelasId, aktif: true, kehadiran: { none: { sesiId } } }, select: { id: true } });
    if (sisa.length) await tx.kehadiran.createMany({ data: sisa.map(s => ({ sesiId, siswaId: s.id, status: 'ALPA', sumber: 'SISTEM', catatan: 'Tidak absen saat sesi ditutup' })), skipDuplicates: true });
    return { izin, alpa: sisa.length };
  });
}

/** Tutup semua sesi yang durasinya habis (dipanggil berkala dari server.js). */
export async function tutupKadaluarsa() {
  const peng = await ambilPengaturan();
  const buka = await prisma.sesiAbsensi.findMany({ where: { status: 'DIBUKA', dibukaPada: { lt: new Date(Date.now() - peng.durasiSesiMenit * 60000) } }, include: { jadwal: { select: { jamMulai: true } } } });
  const lewat = buka.filter(s => !sesiAktif(s, durasiEfektif(s, peng, s.jadwal.jamMulai)));
  for (const s of lewat) await tutupSesi(s.id);
  return lewat.length;
}