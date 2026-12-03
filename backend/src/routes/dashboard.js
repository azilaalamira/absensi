import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { HttpError, wrap } from '../lib/http.js';
import { auth, roles } from '../middleware/auth.js';
import { ambilPengaturan } from '../lib/pengaturan.js';
import { ambilPeriode } from '../lib/periode.js';
import { lingkup } from '../lib/akses.js';
import { hitung, hitungPerSiswa, jumlahkan, alasanPerhatian, whereSesi } from '../lib/rekap.js';
import { sesiAktif, durasiEfektif } from '../lib/sesi.js';
import { waktuSekolah, tglDate, keMenit, tambahHari } from '../lib/waktu.js';

/** Dashboard. ADMIN/KEPSEK: seluruh sekolah. GURU: hanya kelas yang ia walikan. Angka historis hanya dari sesi yang sudah ditutup. */
export const dashboard = Router();
dashboard.use(auth, roles('ADMIN', 'KEPSEK', 'GURU'));

/** Cakupan data. ADMIN/KEPSEK: semua kelas. GURU: bawaan = kelas perwalian saja (dipakai Beranda guru);
 *  ?cakup=ajar menambah kelas yang ia ajar, dan di kelas itu angka hanya dari sesi mapel miliknya. ?kelasId= mempersempit. */
async function cakupan(req, { tanpaKelas = false } = {}) {
  const a = await lingkup(req.user), ajar = req.query.cakup === 'ajar', q = tanpaKelas ? null : parseInt(req.query.kelasId) || null;
  let ids = a.semua ? null : ajar ? [...new Set([...a.wali, ...a.pengampu])] : [...a.wali];
  if (q) { if (ids && !ids.includes(q)) throw new HttpError(403, 'Anda tidak punya akses ke kelas ini'); ids = [q]; }
  return { a, ids, wali: [...a.wali], guruId: !a.semua && ajar ? a.guruId : null };
}
const kosong = sc => sc.ids && sc.ids.length === 0;
/** Filter jadwal (untuk whereSesi): kelas yang dipilih; di kelas non-wali hanya jadwal guru itu sendiri. */
const jw = sc => ({ ...(sc.ids && { kelasId: { in: sc.ids } }), ...(sc.guruId && { OR: [...(sc.wali.length ? [{ kelasId: { in: sc.wali } }] : []), { guruId: sc.guruId }] }) });
const kelasSql = sc => Prisma.sql`${sc.ids ? Prisma.sql`AND j.kelasId IN (${Prisma.join(sc.ids)})` : Prisma.empty} ${sc.guruId
  ? Prisma.sql`AND (${sc.wali.length ? Prisma.sql`j.kelasId IN (${Prisma.join(sc.wali)}) OR ` : Prisma.empty}j.guruId = ${sc.guruId})` : Prisma.empty}`;
const num = v => Number(v); // COUNT(*) dari $queryRaw berupa BigInt

// Kondisi hari ini: per kelas dan per sesi mapel (siapa yang belum absen -> detail lewat GET /api/sesi/:id)
dashboard.get('/hari-ini', wrap(async (req, res) => {
  const sc = await cakupan(req), ids = sc.ids, peng = await ambilPengaturan(), w = waktuSekolah(peng.zonaWaktu), tanggal = tglDate(w.tanggal);
  const libur = await prisma.hariLibur.findUnique({ where: { tanggal } });
  const berikut = await prisma.hariLibur.findFirst({ where: { tanggal: { gt: tanggal } }, orderBy: { tanggal: 'asc' } });
  const dasar = { tanggal: w.tanggal, hariLibur: libur?.keterangan || (w.hari ? null : w.liburPekan),
    liburBerikutnya: berikut ? { tanggal: berikut.tanggal.toISOString().slice(0, 10), keterangan: berikut.keterangan, hariLagi: Math.round((berikut.tanggal - tanggal) / 864e5) } : null };
  if (!w.hari || libur || kosong(sc)) return res.json({ ...dasar, ringkasan: hitung({}), sesiAktif: 0, sesiTidakDibuka: 0, pengajuanTertunda: 0, kelas: [] });

  const kelas = await prisma.kelas.findMany({ where: { tahunAjaran: { aktif: true }, ...(ids && { id: { in: ids } }) }, orderBy: { nama: 'asc' },
    include: { jadwal: { where: { hari: w.hari, ...(sc.guruId && { OR: [{ guruId: sc.guruId }, { kelas: { waliGuruId: sc.guruId } }] }) }, orderBy: [{ jamMulai: 'asc' }, { id: 'asc' }], include: { mapel: true, guru: true, sesi: { where: { tanggal } } } } } });
  const kelasIdList = kelas.map(k => k.id);
  const [jml, kh, tertunda] = await Promise.all([
    prisma.siswa.groupBy({ by: ['kelasId'], where: { aktif: true, kelasId: { in: kelasIdList } }, _count: { _all: true } }),
    prisma.kehadiran.groupBy({ by: ['sesiId', 'status'], where: { sesi: { tanggal, jadwal: { kelasId: { in: kelasIdList } } } }, _count: { _all: true } }),
    req.user.role === 'KEPSEK' ? null : prisma.pengajuan.count({ where: { status: 'MENUNGGU', ...(ids && { siswa: { kelasId: { in: sc.a.semua ? ids : ids.filter(i => sc.wali.includes(i)) } } }) } })]); // izin/sakit hanya diproses wali kelas
  const jumlahSiswa = new Map(jml.map(r => [r.kelasId, r._count._all])), perSesi = new Map();
  for (const r of kh) { if (!perSesi.has(r.sesiId)) perSesi.set(r.sesiId, {}); perSesi.get(r.sesiId)[r.status] = r._count._all; }

  let aktifN = 0, tidakDibukaN = 0; const semua = [];
  const hasil = kelas.map(k => {
    const n = jumlahSiswa.get(k.id) || 0, hitungKelas = [];
    let belumKelas = 0;
    const sesi = k.jadwal.map(j => {
      const s = j.sesi[0], c = s ? perSesi.get(s.id) || {} : null, r = hitung(c || {});
      const aktif = !!s && sesiAktif(s, durasiEfektif(s, peng, j.jamMulai));
      const keadaan = !s ? (w.menit > keMenit(j.jamSelesai) ? 'TIDAK_DIBUKA' : 'BELUM_DIBUKA') : aktif ? 'DIBUKA' : 'DITUTUP';
      const belum = aktif ? Math.max(0, n - r.total) : s ? 0 : null; // sesi yang belum dibuka tidak punya "belum absen"
      if (aktif) aktifN++; if (keadaan === 'TIDAK_DIBUKA') tidakDibukaN++;
      if (s) { hitungKelas.push(c); belumKelas += belum; }
      return { jadwalId: j.id, mapel: j.mapel.nama, guru: j.guru.nama, jamMulai: j.jamMulai, jamSelesai: j.jamSelesai, ruang: j.ruang, keadaan, sesiId: s?.id || null,
        ...(s ? { hadir: r.hadir, terlambat: r.terlambat, izin: r.izin, sakit: r.sakit, alpa: r.alpa, belum } : { hadir: null, terlambat: null, izin: null, sakit: null, alpa: null, belum: null }) };
    });
    const total = jumlahkan(hitungKelas), ring = hitung(total); semua.push(total);
    const penyebut = ring.dinilai + belumKelas; // belum absen pada sesi yang sedang dibuka ikut sebagai pembagi; Izin/Sakit tidak dihitung
    return { id: k.id, nama: k.nama, terbatas: !!sc.guruId && !sc.wali.includes(k.id), jumlahSiswa: n, ringkasan: { ...ring, belum: belumKelas, persen: penyebut ? Math.round(((ring.hadir + ring.terlambat) / penyebut) * 1000) / 10 : null }, sesi };
  });
  const tot = hitung(jumlahkan(semua)), belumSemua = hasil.reduce((a, k) => a + k.ringkasan.belum, 0), penyebut = tot.dinilai + belumSemua;
  res.json({ ...dasar, ringkasan: { ...tot, belum: belumSemua, persen: penyebut ? Math.round(((tot.hadir + tot.terlambat) / penyebut) * 1000) / 10 : null },
    sesiAktif: aktifN, sesiTidakDibuka: tidakDibukaN, pengajuanTertunda: tertunda, kelas: hasil });
}));

const hariKe = s => new Date(tglDate(s)).getUTCDay();
const awalMinggu = s => tambahHari(s, -((hariKe(s) + 6) % 7)); // Senin
// Tren kehadiran. ?per=hari|minggu|bulan &kelasId= &mapelId= + periode (default 14 hari terakhir; minggu 8 minggu; bulan 12 bulan)
dashboard.get('/tren', wrap(async (req, res) => {
  const per = ['hari', 'minggu', 'bulan'].includes(req.query.per) ? req.query.per : 'hari', sc = await cakupan(req), ids = sc.ids, peng = await ambilPengaturan();
  const mundur = { hari: 13, minggu: 55, bulan: 364 }[per];
  const periode = await ambilPeriode(req.query, peng.zonaWaktu, { bawaan: h => ({ dari: tambahHari(h, -mundur), sampai: h }) });
  if (kosong(sc)) return res.json({ periode, per, seri: [] });
  const mapelId = parseInt(req.query.mapelId) || null;
  const rows = await prisma.$queryRaw`SELECT DATE_FORMAT(s.tanggal, '%Y-%m-%d') AS tgl, k.status AS status, COUNT(*) AS n
    FROM Kehadiran k JOIN SesiAbsensi s ON s.id = k.sesiId JOIN Jadwal j ON j.id = s.jadwalId
    WHERE s.status = 'DITUTUP' AND s.tanggal >= ${periode.dari} AND s.tanggal <= ${periode.sampai} ${kelasSql(sc)} ${mapelId ? Prisma.sql`AND j.mapelId = ${mapelId}` : Prisma.empty}
    GROUP BY tgl, k.status`;
  const grup = new Map();
  for (const r of rows) {
    const label = per === 'hari' ? r.tgl : per === 'minggu' ? awalMinggu(r.tgl) : r.tgl.slice(0, 7);
    if (!grup.has(label)) grup.set(label, {});
    grup.get(label)[r.status] = (grup.get(label)[r.status] || 0) + num(r.n);
  }
  res.json({ periode, per, ambang: peng.ambangKehadiran, kelasId: ids && ids.length === 1 ? ids[0] : null, seri: [...grup].sort(([a], [b]) => (a < b ? -1 : 1)).map(([label, c]) => ({ label, ...hitung(c) })) });
}));

// Perbandingan antar kelas pada periode (default bulan ini). Kelas di bawah ambang kehadiran ditandai.
dashboard.get('/perbandingan', wrap(async (req, res) => {
  const sc = await cakupan(req, { tanpaKelas: true }), peng = await ambilPengaturan(), periode = await ambilPeriode(req.query, peng.zonaWaktu);
  if (kosong(sc)) return res.json({ periode, ambang: peng.ambangKehadiran, kelas: [] });
  const rows = await prisma.$queryRaw`SELECT j.kelasId AS kelasId, k.status AS status, COUNT(*) AS n
    FROM Kehadiran k JOIN SesiAbsensi s ON s.id = k.sesiId JOIN Jadwal j ON j.id = s.jadwalId
    WHERE s.status = 'DITUTUP' AND s.tanggal >= ${periode.dari} AND s.tanggal <= ${periode.sampai} ${kelasSql(sc)} GROUP BY j.kelasId, k.status`;
  const peta = new Map();
  for (const r of rows) { const id = num(r.kelasId); if (!peta.has(id)) peta.set(id, {}); peta.get(id)[r.status] = num(r.n); }
  const kelas = await prisma.kelas.findMany({ where: { id: { in: [...peta.keys()] } }, select: { id: true, nama: true }, orderBy: { nama: 'asc' } });
  res.json({ periode, ambang: peng.ambangKehadiran, kelas: kelas.map(k => { const r = hitung(peta.get(k.id)); return { id: k.id, nama: k.nama, ...r, dibawahAmbang: r.persen !== null && r.persen < peng.ambangKehadiran }; }) });
}));

// Data master yang perlu dibereskan (khusus ADMIN): angka ringkas dengan tautan ke halaman terkait, dihitung untuk tahun ajaran aktif.
dashboard.get('/kesehatan', wrap(async (req, res) => {
  if (req.user.role !== 'ADMIN') throw new HttpError(403, 'Hanya admin yang dapat melihat ringkasan ini');
  const peng = await ambilPengaturan(), hariIni = tglDate(waktuSekolah(peng.zonaWaktu).tanggal);
  const ta = await prisma.tahunAjaran.findFirst({ where: { aktif: true } });
  const kelas = ta ? await prisma.kelas.findMany({ where: { tahunAjaranId: ta.id }, select: { id: true, waliGuruId: true } }) : [], ids = kelas.map(k => k.id);
  const [siswaK, jadwalK, jadwalG, guru, belumDitempatkan] = await Promise.all([
    ids.length ? prisma.siswa.groupBy({ by: ['kelasId'], where: { aktif: true, kelasId: { in: ids } }, _count: { _all: true } }) : [],
    ids.length ? prisma.jadwal.groupBy({ by: ['kelasId'], where: { kelasId: { in: ids } }, _count: { _all: true } }) : [],
    ids.length ? prisma.jadwal.groupBy({ by: ['guruId'], where: { kelasId: { in: ids } }, _count: { _all: true } }) : [],
    prisma.guru.findMany({ where: { aktif: true }, select: { id: true } }),
    prisma.siswa.count({ where: { aktif: true, kelasId: null } })]);
  const adaSiswa = new Set(siswaK.map(r => r.kelasId)), adaJadwal = new Set(jadwalK.map(r => r.kelasId)), guruAjar = new Set(jadwalG.map(r => r.guruId));
  res.json({
    tahunAjaran: ta ? { id: ta.id, nama: ta.nama, semester: ta.semester, selesai: ta.selesai.toISOString().slice(0, 10), sisaHari: Math.round((ta.selesai - hariIni) / 864e5) } : null,
    kelasTanpaWali: kelas.filter(k => !k.waliGuruId).length, kelasKosong: kelas.filter(k => !adaSiswa.has(k.id)).length, kelasTanpaJadwal: kelas.filter(k => !adaJadwal.has(k.id)).length,
    siswaBelumDitempatkan: belumDitempatkan, guruTanpaJadwal: ta ? guru.filter(g => !guruAjar.has(g.id)).length : 0 });
}));

// Pembanding pekan: kehadiran 7 hari terakhir (termasuk hari ini) dibanding 7 hari sebelumnya, hanya sesi yang sudah ditutup. ?kelasId=
dashboard.get('/pekan', wrap(async (req, res) => {
  const sc = await cakupan(req), ids = sc.ids, peng = await ambilPengaturan(), sampai = waktuSekolah(peng.zonaWaktu).tanggal;
  const ini = { dari: tambahHari(sampai, -6), sampai }, lalu = { dari: tambahHari(sampai, -13), sampai: tambahHari(sampai, -7) };
  const ringkas = async p => hitung(Object.fromEntries((kosong(sc) ? [] : await prisma.kehadiran.groupBy({ by: ['status'], where: { sesi: whereSesi({ ...p, ...jw(sc) }) }, _count: { _all: true } })).map(r => [r.status, r._count._all])));
  const [a, b] = await Promise.all([ringkas(ini), ringkas(lalu)]);
  res.json({ ini: { ...ini, ...a }, lalu: { ...lalu, ...b }, selisih: a.persen !== null && b.persen !== null ? Math.round((a.persen - b.persen) * 10) / 10 : null, ambang: peng.ambangKehadiran });
}));

// Siswa yang perlu perhatian dalam N hari terakhir (default 30): persentase di bawah ambang, sering terlambat, alpa berulang. Batas diatur admin di Pengaturan.
dashboard.get('/perlu-perhatian', wrap(async (req, res) => {
  const sc = await cakupan(req), peng = await ambilPengaturan(), hari = Math.min(366, Math.max(1, parseInt(req.query.hari) || 30)), limit = Math.min(200, Math.max(1, parseInt(req.query.limit) || 50));
  const sampai = waktuSekolah(peng.zonaWaktu).tanggal, dari = tambahHari(sampai, -(hari - 1)), periode = { dari, sampai };
  const dasar = { periode, hari, ambang: { kehadiran: peng.ambangKehadiran, terlambat: peng.ambangTerlambat, alpa: peng.ambangAlpa } };
  if (kosong(sc)) return res.json({ ...dasar, siswa: [] });
  const peta = await hitungPerSiswa({ sesi: whereSesi({ ...periode, ...jw(sc) }) });
  const bendera = [...peta].map(([id, c]) => { const r = hitung(c); return { id, r, alasan: alasanPerhatian(r, peng) }; }).filter(x => x.alasan.length);
  const siswa = await prisma.siswa.findMany({ where: { id: { in: bendera.map(x => x.id) }, aktif: true }, select: { id: true, nis: true, nama: true, kelas: { select: { id: true, nama: true } } } });
  const info = new Map(siswa.map(s => [s.id, s]));
  // Tingkat: KRITIS bila kehadiran di bawah ambang atau alpa >= 2x ambang alpa; selain itu WASPADA (hanya sering terlambat / alpa sedikit melewati ambang).
  const tingkat = r => ((r.persen !== null && r.persen < peng.ambangKehadiran) || r.alpa >= 2 * peng.ambangAlpa ? 'KRITIS' : 'WASPADA');
  const urut = { KRITIS: 0, WASPADA: 1 };
  const semua = bendera.filter(x => info.has(x.id)).map(x => ({ ...x, tingkat: tingkat(x.r) }))
    .sort((a, b) => urut[a.tingkat] - urut[b.tingkat] || (a.r.persen ?? 101) - (b.r.persen ?? 101) || b.r.alpa - a.r.alpa);
  res.json({ ...dasar, jumlah: { kritis: semua.filter(x => x.tingkat === 'KRITIS').length, waspada: semua.filter(x => x.tingkat === 'WASPADA').length },
    siswa: semua.slice(0, limit).map(x => ({ ...info.get(x.id), ...x.r, alasan: x.alasan, tingkat: x.tingkat })) });
}));