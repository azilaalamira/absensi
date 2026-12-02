import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { HttpError, wrap } from '../lib/http.js';
import { auth, roles } from '../middleware/auth.js';
import { ambilPengaturan } from '../lib/pengaturan.js';
import { ambilPeriode } from '../lib/periode.js';
import { lingkup, kelasDashboard, filterKehadiranGuru } from '../lib/akses.js';
import { hitung, hitungPerSiswa, jumlahkan, alasanPerhatian, whereSesi } from '../lib/rekap.js';
import { sesiAktif } from '../lib/sesi.js';
import { waktuSekolah, tglDate, keMenit, tambahHari } from '../lib/waktu.js';

/** Dashboard. ADMIN/KEPSEK: seluruh sekolah. GURU: kelas perwalian dan kelas ajar (kelas ajar hanya sesi miliknya). Angka historis hanya dari sesi yang sudah ditutup. */
export const dashboard = Router();
dashboard.use(auth, roles('ADMIN', 'KEPSEK', 'GURU'));

/** Mengambil lingkup akses dan daftar kelasnya. ?kelasId= mempersempit ke satu kelas yang diizinkan. */
async function cakupanKelas(req) {
  const a = await lingkup(req.user), ids = kelasDashboard(a), q = parseInt(req.query.kelasId) || null;
  if (!q) return { akses: a, ids };
  if (ids && !ids.includes(q)) throw new HttpError(403, 'Anda tidak punya akses ke kelas ini');
  return { akses: a, ids: [q] };
}
const kosong = ids => ids && ids.length === 0;
const kelasSql = ids => (ids ? Prisma.sql`AND j.kelasId IN (${Prisma.join(ids)})` : Prisma.empty);
const jadwalGuruSql = a => {
  if (a.semua) return Prisma.empty;
  const sqlIds = nilai => [...nilai].map(Number).filter(Number.isSafeInteger).join(',');
  const wali = sqlIds(a.wali), pengampu = sqlIds(a.pengampu), cabang = [];
  if (wali) cabang.push('j.kelasId IN (' + wali + ')');
  if (pengampu && Number.isSafeInteger(Number(a.guruId))) cabang.push('(j.guruId = ' + Number(a.guruId) + ' AND j.kelasId IN (' + pengampu + '))');
  return cabang.length ? Prisma.raw('AND (' + cabang.join(' OR ') + ')') : Prisma.raw('AND 1 = 0');
};
const num = v => Number(v); // COUNT(*) dari $queryRaw berupa BigInt

// Kondisi hari ini: per kelas dan per sesi mapel (siapa yang belum absen -> detail lewat GET /api/sesi/:id)
dashboard.get('/hari-ini', wrap(async (req, res) => {
  const { akses: a, ids } = await cakupanKelas(req), peng = await ambilPengaturan(), w = waktuSekolah(peng.zonaWaktu), tanggal = tglDate(w.tanggal);
  const libur = await prisma.hariLibur.findUnique({ where: { tanggal } });
  const dasar = { tanggal: w.tanggal, hariLibur: libur?.keterangan || (w.hari ? null : w.liburPekan) };
  if (!w.hari || libur || kosong(ids)) return res.json({ ...dasar, ringkasan: hitung({}), sesiAktif: 0, sesiTidakDibuka: 0, pengajuanTertunda: 0, kelas: [] });

  const jadwalHari = a.semua ? { hari: w.hari } : { hari: w.hari, OR: [{ kelasId: { in: [...a.wali] } }, { guruId: a.guruId, kelasId: { in: [...a.pengampu] } }] };
  const kelas = await prisma.kelas.findMany({ where: { tahunAjaran: { aktif: true }, ...(ids && { id: { in: ids } }) }, orderBy: { nama: 'asc' },
    include: { jadwal: { where: jadwalHari, orderBy: [{ jamMulai: 'asc' }, { id: 'asc' }], include: { mapel: true, guru: true, sesi: { where: { tanggal } } } } } });
  const kelasIdList = kelas.map(k => k.id), sesiIdList = kelas.flatMap(k => k.jadwal.flatMap(j => j.sesi.map(s => s.id)));
  const qKelas = Number(req.query.kelasId) || null;
  const kelasPengajuan = a.semua ? (qKelas ? [qKelas] : null) : qKelas ? (a.wali.has(qKelas) ? [qKelas] : []) : [...a.wali];
  const [jml, kh, tertunda] = await Promise.all([
    prisma.siswa.groupBy({ by: ['kelasId'], where: { aktif: true, kelasId: { in: kelasIdList } }, _count: { _all: true } }),
    prisma.kehadiran.groupBy({ by: ['sesiId', 'status'], where: { sesiId: { in: sesiIdList } }, _count: { _all: true } }),
    req.user.role === 'KEPSEK' ? null : req.user.role === 'GURU' && !kelasPengajuan.length ? 0 : prisma.pengajuan.count({ where: { status: 'MENUNGGU', ...(kelasPengajuan && { siswa: { kelasId: { in: kelasPengajuan } } }) } })]);
  const jumlahSiswa = new Map(jml.map(r => [r.kelasId, r._count._all])), perSesi = new Map();
  for (const r of kh) { if (!perSesi.has(r.sesiId)) perSesi.set(r.sesiId, {}); perSesi.get(r.sesiId)[r.status] = r._count._all; }

  let aktifN = 0, tidakDibukaN = 0; const semua = [];
  const hasil = kelas.map(k => {
    const n = jumlahSiswa.get(k.id) || 0, hitungKelas = [];
    let belumKelas = 0;
    const sesi = k.jadwal.map(j => {
      const s = j.sesi[0], c = s ? perSesi.get(s.id) || {} : null, r = hitung(c || {});
      const aktif = !!s && sesiAktif(s, peng.durasiSesiMenit);
      const keadaan = !s ? (w.menit > keMenit(j.jamSelesai) ? 'TIDAK_DIBUKA' : 'BELUM_DIBUKA') : aktif ? 'DIBUKA' : 'DITUTUP';
      const belum = aktif ? Math.max(0, n - r.total) : s ? 0 : null; // sesi yang belum dibuka tidak punya "belum absen"
      if (aktif) aktifN++; if (keadaan === 'TIDAK_DIBUKA') tidakDibukaN++;
      if (s) { hitungKelas.push(c); belumKelas += belum; }
      return { jadwalId: j.id, mapel: j.mapel.nama, guru: j.guru.nama, jamMulai: j.jamMulai, jamSelesai: j.jamSelesai, ruang: j.ruang, keadaan, sesiId: s?.id || null,
        ...(s ? { hadir: r.hadir, terlambat: r.terlambat, izin: r.izin, sakit: r.sakit, alpa: r.alpa, belum } : { hadir: null, terlambat: null, izin: null, sakit: null, alpa: null, belum: null }) };
    });
    const total = jumlahkan(hitungKelas), ring = hitung(total); semua.push(total);
    const penyebut = ring.dinilai + belumKelas; // belum absen pada sesi yang sedang dibuka ikut sebagai pembagi; Izin/Sakit tidak dihitung
    return { id: k.id, nama: k.nama, jumlahSiswa: n, ringkasan: { ...ring, belum: belumKelas, persen: penyebut ? Math.round(((ring.hadir + ring.terlambat) / penyebut) * 1000) / 10 : null }, sesi };
  });
  const tot = hitung(jumlahkan(semua)), belumSemua = hasil.reduce((a, k) => a + k.ringkasan.belum, 0), penyebut = tot.dinilai + belumSemua;
  res.json({ ...dasar, ringkasan: { ...tot, belum: belumSemua, persen: penyebut ? Math.round(((tot.hadir + tot.terlambat) / penyebut) * 1000) / 10 : null },
    sesiAktif: aktifN, sesiTidakDibuka: tidakDibukaN, pengajuanTertunda: tertunda, kelas: hasil });
}));

const hariKe = s => new Date(tglDate(s)).getUTCDay();
const awalMinggu = s => tambahHari(s, -((hariKe(s) + 6) % 7)); // Senin
// Tren kehadiran. ?per=hari|minggu|bulan &kelasId= &mapelId= + periode (default 14 hari terakhir; minggu 8 minggu; bulan 12 bulan)
dashboard.get('/tren', wrap(async (req, res) => {
  const per = ['hari', 'minggu', 'bulan'].includes(req.query.per) ? req.query.per : 'hari', { akses: a, ids } = await cakupanKelas(req), peng = await ambilPengaturan();
  const mundur = { hari: 13, minggu: 55, bulan: 364 }[per];
  const periode = await ambilPeriode(req.query, peng.zonaWaktu, { bawaan: h => ({ dari: tambahHari(h, -mundur), sampai: h }) });
  if (kosong(ids)) return res.json({ periode, per, seri: [] });
  const mapelId = parseInt(req.query.mapelId) || null;
  const rows = await prisma.$queryRaw`SELECT DATE_FORMAT(s.tanggal, '%Y-%m-%d') AS tgl, k.status AS status, COUNT(*) AS n
    FROM Kehadiran k JOIN SesiAbsensi s ON s.id = k.sesiId JOIN Jadwal j ON j.id = s.jadwalId
    WHERE s.status = 'DITUTUP' AND s.tanggal >= ${periode.dari} AND s.tanggal <= ${periode.sampai} ${kelasSql(ids)} ${jadwalGuruSql(a)} ${mapelId ? Prisma.sql`AND j.mapelId = ${mapelId}` : Prisma.empty}
    GROUP BY tgl, k.status`;
  const grup = new Map();
  for (const r of rows) {
    const label = per === 'hari' ? r.tgl : per === 'minggu' ? awalMinggu(r.tgl) : r.tgl.slice(0, 7);
    if (!grup.has(label)) grup.set(label, {});
    grup.get(label)[r.status] = (grup.get(label)[r.status] || 0) + num(r.n);
  }
  res.json({ periode, per, kelasId: ids && ids.length === 1 ? ids[0] : null, seri: [...grup].sort(([a], [b]) => (a < b ? -1 : 1)).map(([label, c]) => ({ label, ...hitung(c) })) });
}));

// Perbandingan antar kelas pada periode (default bulan ini). Kelas di bawah ambang kehadiran ditandai.
dashboard.get('/perbandingan', wrap(async (req, res) => {
  const { akses: a, ids } = await cakupanKelas(req), peng = await ambilPengaturan(), periode = await ambilPeriode(req.query, peng.zonaWaktu);
  if (kosong(ids)) return res.json({ periode, ambang: peng.ambangKehadiran, kelas: [] });
  const rows = await prisma.$queryRaw`SELECT j.kelasId AS kelasId, k.status AS status, COUNT(*) AS n
    FROM Kehadiran k JOIN SesiAbsensi s ON s.id = k.sesiId JOIN Jadwal j ON j.id = s.jadwalId
    WHERE s.status = 'DITUTUP' AND s.tanggal >= ${periode.dari} AND s.tanggal <= ${periode.sampai} ${kelasSql(ids)} ${jadwalGuruSql(a)} GROUP BY j.kelasId, k.status`;
  const peta = new Map();
  for (const r of rows) { const id = num(r.kelasId); if (!peta.has(id)) peta.set(id, {}); peta.get(id)[r.status] = num(r.n); }
  const kelas = await prisma.kelas.findMany({ where: { id: { in: [...peta.keys()] } }, select: { id: true, nama: true }, orderBy: { nama: 'asc' } });
  res.json({ periode, ambang: peng.ambangKehadiran, kelas: kelas.map(k => { const r = hitung(peta.get(k.id)); return { id: k.id, nama: k.nama, ...r, dibawahAmbang: r.persen !== null && r.persen < peng.ambangKehadiran }; }) });
}));

// Siswa yang perlu perhatian dalam N hari terakhir (default 30): persentase di bawah ambang, sering terlambat, alpa berulang. Batas diatur admin di Pengaturan.
dashboard.get('/perlu-perhatian', wrap(async (req, res) => {
  const { akses: a, ids } = await cakupanKelas(req), peng = await ambilPengaturan(), hari = Math.min(366, Math.max(1, parseInt(req.query.hari) || 30)), limit = Math.min(200, Math.max(1, parseInt(req.query.limit) || 50));
  const sampai = waktuSekolah(peng.zonaWaktu).tanggal, dari = tambahHari(sampai, -(hari - 1)), periode = { dari, sampai };
  const dasar = { periode, hari, ambang: { kehadiran: peng.ambangKehadiran, terlambat: peng.ambangTerlambat, alpa: peng.ambangAlpa } };
  if (kosong(ids)) return res.json({ ...dasar, siswa: [] });
  const peta = await hitungPerSiswa({ sesi: whereSesi({ ...periode, ...(ids && { kelasId: { in: ids } }) }), ...(!a.semua ? filterKehadiranGuru(a) : {}) });
  const bendera = [...peta].map(([id, c]) => { const r = hitung(c); return { id, r, alasan: alasanPerhatian(r, peng) }; }).filter(x => x.alasan.length);
  const siswa = await prisma.siswa.findMany({ where: { id: { in: bendera.map(x => x.id) }, aktif: true }, select: { id: true, nis: true, nama: true, kelas: { select: { id: true, nama: true } } } });
  const info = new Map(siswa.map(s => [s.id, s]));
  res.json({ ...dasar, siswa: bendera.filter(x => info.has(x.id)).sort((a, b) => b.alasan.length - a.alasan.length || a.r.persen - b.r.persen).slice(0, limit)
    .map(x => ({ ...info.get(x.id), ...x.r, alasan: x.alasan })) });
}));