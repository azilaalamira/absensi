import { HttpError } from './http.js';
import { prisma } from '../db.js';
import { waktuSekolah, tglDate, selisihHari, awalBulan, akhirBulan } from './waktu.js';

export const MAKS_HARI = 366;
const valid = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(tglDate(s)) && tglDate(s).toISOString().slice(0, 10) === s;
const salah = (k, pesan) => new HttpError(400, 'Data tidak valid', { [k]: pesan });

/**
 * Periode dari query: ?tahunAjaranId= (semester), ?bulan=YYYY-MM, atau ?dari=&sampai= (YYYY-MM-DD).
 * Tanpa parameter: awal bulan ini sampai hari ini (zona waktu sekolah). Maksimal 366 hari.
 */
export async function ambilPeriode(q, zona, { bawaan } = {}) {
  const hariIni = waktuSekolah(zona).tanggal;
  let dari, sampai;
  if (q.tahunAjaranId) {
    const ta = await prisma.tahunAjaran.findUnique({ where: { id: parseInt(q.tahunAjaranId) || 0 } });
    if (!ta) throw new HttpError(404, 'Tahun ajaran tidak ditemukan');
    dari = ta.mulai.toISOString().slice(0, 10); sampai = ta.selesai.toISOString().slice(0, 10);
  } else if (q.bulan) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(q.bulan)) throw salah('bulan', 'format YYYY-MM');
    dari = q.bulan + '-01'; sampai = akhirBulan(dari);
  } else if (q.dari || q.sampai) {
    dari = q.dari || awalBulan(hariIni); sampai = q.sampai || hariIni;
    if (!valid(dari)) throw salah('dari', 'format YYYY-MM-DD');
    if (!valid(sampai)) throw salah('sampai', 'format YYYY-MM-DD');
  } else ({ dari, sampai } = bawaan ? bawaan(hariIni) : { dari: awalBulan(hariIni), sampai: hariIni });
  if (dari > sampai) throw salah('sampai', 'tidak boleh sebelum tanggal mulai');
  if (selisihHari(dari, sampai) + 1 > MAKS_HARI) throw salah('sampai', `rentang maksimal ${MAKS_HARI} hari`);
  return { dari, sampai };
}
