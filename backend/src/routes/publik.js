import { Router } from 'express';
import { prisma } from '../db.js';
import { wrap } from '../lib/http.js';
import { ambilPengaturan } from '../lib/pengaturan.js';
import { waktuSekolah, tglDate, awalBulan, akhirBulan, tambahHari } from '../lib/waktu.js';

/** Data ringkas untuk halaman depan (tanpa login). Hanya angka agregat, tidak ada data pribadi. Di-cache 60 detik. */
export const publik = Router();
let cache = null, cacheAt = 0;

publik.get('/ringkas', wrap(async (req, res) => {
  if (cache && Date.now() - cacheAt < 60000) return res.json(cache);
  const peng = await ambilPengaturan(), w = waktuSekolah(peng.zonaWaktu), hariIni = w.tanggal;
  const ta = await prisma.tahunAjaran.findFirst({ where: { aktif: true } });
  const [siswa, guru, kelas, sesiBulanIni, libur] = await Promise.all([
    prisma.siswa.count({ where: { aktif: true } }),
    prisma.guru.count({ where: { aktif: true } }),
    prisma.kelas.count({ where: ta ? { tahunAjaranId: ta.id } : {} }),
    prisma.sesiAbsensi.count({ where: { tanggal: { gte: tglDate(awalBulan(hariIni)), lte: tglDate(akhirBulan(hariIni)) }, status: { not: 'DIJADWALKAN' } } }),
    prisma.hariLibur.findFirst({ where: { tanggal: { gte: tglDate(hariIni) } }, orderBy: { tanggal: 'asc' } }),
  ]);
  cache = {
    siswa, guru, kelas, sesiBulanIni,
    liburBerikut: libur ? { tanggal: libur.tanggal.toISOString().slice(0, 10), keterangan: libur.keterangan, jenis: libur.jenis } : null,
    aturan: { toleransiMenit: peng.toleransiMenit, durasiSesiMenit: peng.durasiSesiMenit, ambangKehadiran: peng.ambangKehadiran },
  };
  cacheAt = Date.now();
  res.json(cache);
}));