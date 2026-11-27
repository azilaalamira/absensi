import { prisma } from '../db.js';
import { HttpError } from './http.js';

/** Batasi satu akun siswa ke satu perangkat, dan satu perangkat ke satu akun siswa (hanya bila diaktifkan di Pengaturan).
 *  ID perangkat dibuat browser siswa dan disimpan di localStorage; terikat saat absen QR pertama yang lolos. Reset oleh admin atau wali kelas. */
export async function periksaPerangkat(siswa, peng, id) {
  if (!peng.perangkatTunggal) return;
  if (typeof id !== 'string' || id.length < 16 || id.length > 100) throw new HttpError(400, 'Perangkat tidak dikenali. Muat ulang halaman lalu coba lagi.', undefined, 'PERANGKAT_TIDAK_DIKENALI');
  if (siswa.perangkatId) {
    if (siswa.perangkatId !== id) throw new HttpError(403, 'Akun Anda terikat ke HP lain. Minta wali kelas atau admin untuk mereset perangkat Anda.', undefined, 'PERANGKAT_BEDA');
    return;
  }
  try { await prisma.siswa.update({ where: { id: siswa.id }, data: { perangkatId: id, perangkatDaftarPada: new Date() } }); }
  catch (e) {
    if (e.code === 'P2002') throw new HttpError(403, 'HP ini sudah dipakai absen oleh akun siswa lain. Absen harus memakai HP masing-masing.', undefined, 'PERANGKAT_DIPAKAI');
    throw e;
  }
}