import { selisihHari } from './waktu.js';

/** Tampilan per hari dibatasi supaya tabelnya tetap terbaca (bulan penuh = 31 hari). */
export const MAKS_HARI_TAMPIL = 62;
export const batasiHarian = ({ dari, sampai }) => {
  if (selisihHari(dari, sampai) + 1 > MAKS_HARI_TAMPIL) return `Tampilan per hari maksimal ${MAKS_HARI_TAMPIL} hari. Pilih periode per bulan atau rentang tanggal yang lebih pendek.`;
  return null;
};

const KOSONG = () => ({ hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0 });
/** Kehadiran (dengan sesi.jadwal) milik satu siswa -> { 'YYYY-MM-DD': { sesi: [...urut jam], ringkasan, bolos } }.
 *  bolos = jumlah mapel Alpa pada hari yang sama saat siswa tercatat Hadir/Terlambat di mapel lain (hadir di sekolah tetapi tidak masuk mapel itu). */
export function susunHarian(rows, formatJam) {
  const hari = {};
  for (const k of rows) {
    const tgl = k.sesi.tanggal.toISOString().slice(0, 10), j = k.sesi.jadwal;
    (hari[tgl] ||= { sesi: [], ringkasan: KOSONG(), bolos: 0 }).sesi.push({ sesiId: k.sesiId, mapel: j.mapel.nama, guru: j.guru.nama, jam: j.jamMulai, status: k.status,
      waktuAbsen: k.waktuAbsen && formatJam ? formatJam(k.waktuAbsen) : null, sumber: k.sumber, catatan: k.catatan });
  }
  for (const h of Object.values(hari)) {
    h.sesi.sort((a, b) => a.jam.localeCompare(b.jam));
    for (const s of h.sesi) h.ringkasan[s.status.toLowerCase()]++;
    if (h.ringkasan.hadir + h.ringkasan.terlambat > 0) h.bolos = h.ringkasan.alpa;
  }
  return hari;
}