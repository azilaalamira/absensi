import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError, wrap } from '../lib/http.js';
import { auth, roles } from '../middleware/auth.js';
import { catat } from '../lib/audit.js';
import { ambilPengaturan } from '../lib/pengaturan.js';
import { ambilPeriode } from '../lib/periode.js';
import { lingkup, bolehKelas, batasJadwal, filterKehadiranGuru } from '../lib/akses.js';
import { rekapKelas, hitung, hitungPerSiswa, whereSesi, jumlahkan } from '../lib/rekap.js';
import { buatEkspor } from '../lib/ekspor.js';
import { formatWaktu, tglDate } from '../lib/waktu.js';
import { susunHarian, batasiHarian } from '../lib/harian.js';

/** Rekap & ekspor. ADMIN/KEPSEK: seluruh sekolah. GURU: kelas perwalian (semua mapel) dan kelas yang diajar (hanya mapel miliknya). */
export const rekap = Router();
rekap.use(auth, roles('ADMIN', 'KEPSEK', 'GURU'));

const intQ = (v, nama) => { if (v === undefined || v === '') return undefined; const n = parseInt(v); if (!Number.isInteger(n) || n < 1) throw new HttpError(400, 'Data tidak valid', { [nama]: 'harus angka' }); return n; };
const KELAS_TOLAK = 'Anda tidak punya akses ke kelas ini';

// Kelas yang boleh dipilih di halaman rekap/dashboard menurut peran. ADMIN/KEPSEK: semua kelas tahun ajaran aktif. GURU: kelas perwalian + kelas yang diajar (wali=true bila perwalian).
rekap.get('/kelas-saya', wrap(async (req, res) => {
  const a = await lingkup(req.user), ids = a.semua ? null : [...new Set([...a.wali, ...a.pengampu])];
  const kelas = ids && !ids.length ? [] : await prisma.kelas.findMany({ where: ids ? { id: { in: ids } } : { tahunAjaran: { aktif: true } }, select: { id: true, nama: true }, orderBy: { nama: 'asc' } });
  res.json({ data: kelas.map(k => ({ ...k, wali: a.semua || a.wali.has(k.id) })) });
}));

// Rekap per kelas: jumlah Hadir/Terlambat/Izin/Sakit/Alpa + persentase per siswa. ?kelasId= (wajib) &mapelId= &bulan= | &dari=&sampai= | &tahunAjaranId=
rekap.get('/kelas', wrap(async (req, res) => {
  const kelasId = intQ(req.query.kelasId, 'kelasId'), mapelId = intQ(req.query.mapelId, 'mapelId');
  if (!kelasId) throw new HttpError(400, 'Data tidak valid', { kelasId: 'wajib diisi' });
  const a = await lingkup(req.user);
  if (!bolehKelas(a, kelasId)) throw new HttpError(403, KELAS_TOLAK);
  const [kelas, peng] = await Promise.all([prisma.kelas.findUnique({ where: { id: kelasId }, include: { waliGuru: { select: { id: true, nama: true } } } }), ambilPengaturan()]);
  if (!kelas) throw new HttpError(404, 'Kelas tidak ditemukan');
  const periode = await ambilPeriode(req.query, peng.zonaWaktu);
  const mapel = mapelId ? await prisma.mataPelajaran.findUnique({ where: { id: mapelId } }) : null;
  if (mapelId && !mapel) throw new HttpError(404, 'Mata pelajaran tidak ditemukan');
  const batas = batasJadwal(a, kelasId);
  const hasil = await rekapKelas({ kelasId, mapelId, ...periode, ...batas }, peng);
  res.json({ periode, kelas: { id: kelas.id, nama: kelas.nama, tingkat: kelas.tingkat, jurusan: kelas.jurusan, wali: kelas.waliGuru && { id: kelas.waliGuru.id, nama: kelas.waliGuru.nama } }, mapel: mapel && { id: mapel.id, nama: mapel.nama },
    hanyaMapelSaya: !!batas.guruId, ambang: { kehadiran: peng.ambangKehadiran, terlambat: peng.ambangTerlambat, alpa: peng.ambangAlpa }, ...hasil });
}));

// Detail satu siswa: ringkasan + riwayat per sesi (waktu absen, sumber pencatatan). ?bulan= | &dari=&sampai= &page= &limit=
// Reset perangkat: admin, atau wali kelas siswa itu. Kepala sekolah dan guru pengampu non-wali hanya melihat.
const bolehReset = (user, a, siswa) => user.role === 'ADMIN' || (user.role === 'GURU' && !!siswa.kelasId && a.wali.has(siswa.kelasId));

rekap.post('/siswa/:id/reset-perangkat', wrap(async (req, res) => {
  const id = Number(req.params.id); if (!Number.isInteger(id)) throw new HttpError(400, 'ID tidak valid');
  const [siswa, a] = await Promise.all([prisma.siswa.findUnique({ where: { id } }), lingkup(req.user)]);
  if (!siswa || (!a.semua && !(siswa.kelasId && bolehKelas(a, siswa.kelasId)))) throw new HttpError(404, 'Siswa tidak ditemukan');
  if (!bolehReset(req.user, a, siswa)) throw new HttpError(403, 'Hanya admin atau wali kelas yang dapat mereset perangkat siswa');
  if (!siswa.perangkatId) return res.json({ perangkatTerikat: false });
  await prisma.siswa.update({ where: { id }, data: { perangkatId: null, perangkatDaftarPada: null } });
  await catat(prisma, req.user.id, 'UPDATE', 'Siswa', id, { perangkat: 'terikat' }, { perangkat: 'direset' });
  res.json({ perangkatTerikat: false });
}));

rekap.get('/siswa/:id', wrap(async (req, res) => {
  const id = Number(req.params.id); if (!Number.isInteger(id)) throw new HttpError(400, 'ID tidak valid');
  const [siswa, peng, a] = await Promise.all([prisma.siswa.findUnique({ where: { id }, include: { kelas: true } }), ambilPengaturan(), lingkup(req.user)]);
  if (!siswa || (!a.semua && !(siswa.kelasId && bolehKelas(a, siswa.kelasId)))) throw new HttpError(404, 'Siswa tidak ditemukan');
  const periode = await ambilPeriode(req.query, peng.zonaWaktu);
  const page = Math.max(1, parseInt(req.query.page) || 1), limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 30));
  const where = { siswaId: id, sesi: whereSesi(periode), ...(!a.semua && filterKehadiranGuru(a)) };
  const [peta, rows, total] = await Promise.all([
    hitungPerSiswa(where),
    prisma.kehadiran.findMany({ where, include: { sesi: { include: { jadwal: { include: { mapel: true, guru: true } } } } }, orderBy: [{ sesi: { tanggal: 'desc' } }, { sesi: { jadwal: { jamMulai: 'desc' } } }, { id: 'desc' }], skip: (page - 1) * limit, take: limit }),
    prisma.kehadiran.count({ where })]);
  const r = hitung(peta.get(id)); // satu siswa -> satu entri
  res.json({ periode, siswa: { id: siswa.id, nis: siswa.nis, nama: siswa.nama, jk: siswa.jk, kelas: siswa.kelas && { id: siswa.kelas.id, nama: siswa.kelas.nama },
      perangkatTerikat: !!siswa.perangkatId, bolehResetPerangkat: bolehReset(req.user, a, siswa) },
    ringkasan: r, riwayat: rows.map(k => ({ id: k.id, sesiId: k.sesiId, tanggal: k.sesi.tanggal, mapel: k.sesi.jadwal.mapel.nama, guru: k.sesi.jadwal.guru.nama, jamMulai: k.sesi.jadwal.jamMulai,
      status: k.status, waktuAbsen: k.waktuAbsen, waktuAbsenLokal: formatWaktu(k.waktuAbsen, peng.zonaWaktu) || null, sumber: k.sumber, catatan: k.catatan })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}));

// Tampilan per hari satu siswa: tiap tanggal berisi kotak status per mapel (urut jam). Angka resmi tetap per sesi. Hanya sesi DITUTUP. Periode maks. 62 hari.
rekap.get('/siswa/:id/harian', wrap(async (req, res) => {
  const id = Number(req.params.id); if (!Number.isInteger(id)) throw new HttpError(400, 'ID tidak valid');
  const [siswa, peng, a] = await Promise.all([prisma.siswa.findUnique({ where: { id }, include: { kelas: true } }), ambilPengaturan(), lingkup(req.user)]);
  if (!siswa || (!a.semua && !(siswa.kelasId && bolehKelas(a, siswa.kelasId)))) throw new HttpError(404, 'Siswa tidak ditemukan');
  const periode = await ambilPeriode(req.query, peng.zonaWaktu), tolak = batasiHarian(periode); if (tolak) throw new HttpError(400, tolak);
  const rows = await prisma.kehadiran.findMany({ where: { siswaId: id, sesi: whereSesi(periode), ...(!a.semua && filterKehadiranGuru(a)) },
    include: { sesi: { include: { jadwal: { include: { mapel: true, guru: true } } } } } });
  const hari = susunHarian(rows, d => formatWaktu(d, peng.zonaWaktu).slice(11, 16));
  res.json({ periode, siswa: { id: siswa.id, nis: siswa.nis, nama: siswa.nama, kelas: siswa.kelas && { id: siswa.kelas.id, nama: siswa.kelas.nama } },
    hari: Object.keys(hari).sort().reverse().map(tanggal => ({ tanggal, ...hari[tanggal] })) });
}));

// Tampilan per hari satu kelas: baris = siswa, kolom = tanggal yang punya sesi tertutup, isi = kotak status per mapel. ?kelasId= &mapelId= + periode (maks. 62 hari)
rekap.get('/kelas-harian', wrap(async (req, res) => {
  const kelasId = intQ(req.query.kelasId, 'kelasId'), mapelId = intQ(req.query.mapelId, 'mapelId');
  if (!kelasId) throw new HttpError(400, 'Data tidak valid', { kelasId: 'wajib diisi' });
  const a = await lingkup(req.user); if (!bolehKelas(a, kelasId)) throw new HttpError(403, KELAS_TOLAK);
  const [kelas, peng] = await Promise.all([prisma.kelas.findUnique({ where: { id: kelasId } }), ambilPengaturan()]);
  if (!kelas) throw new HttpError(404, 'Kelas tidak ditemukan');
  const periode = await ambilPeriode(req.query, peng.zonaWaktu), tolak = batasiHarian(periode); if (tolak) throw new HttpError(400, tolak);
  const batas = batasJadwal(a, kelasId), sesi = whereSesi({ ...periode, kelasId, ...(mapelId && { mapelId }), ...(batas.guruId && { guruId: batas.guruId }) });
  const rows = await prisma.kehadiran.findMany({ where: { sesi }, include: { sesi: { include: { jadwal: { include: { mapel: true, guru: true } } } } } });
  const perSiswa = new Map(); for (const k of rows) { if (!perSiswa.has(k.siswaId)) perSiswa.set(k.siswaId, []); perSiswa.get(k.siswaId).push(k); }
  const siswa = await prisma.siswa.findMany({ where: { OR: [{ kelasId, aktif: true }, { id: { in: [...perSiswa.keys()] } }] }, orderBy: { nama: 'asc' }, select: { id: true, nis: true, nama: true, aktif: true } });
  const fmt = d => formatWaktu(d, peng.zonaWaktu).slice(11, 16), tanggal = new Set();
  const data = siswa.map(s => { const hari = susunHarian(perSiswa.get(s.id) || [], fmt); Object.keys(hari).forEach(t => tanggal.add(t)); return { ...s, hari }; });
  res.json({ periode, kelas: { id: kelas.id, nama: kelas.nama }, hanyaMapelSaya: !!batas.guruId, tanggal: [...tanggal].sort(), siswa: data });
}));

/** Kelas yang masuk perbandingan/tren: kelas yang tahun ajarannya beririsan dengan periode (jadi semester lama tetap bisa dibandingkan),
 *  dibatasi lingkup peran. ADMIN/KEPSEK: semua; GURU: kelas perwalian + kelas yang diajar. Maksimal 60 kelas. */
async function kelasPeriode(a, periode, extra = {}) {
  const ids = a.semua ? null : [...new Set([...a.wali, ...a.pengampu])];
  if (ids && !ids.length) return [];
  return prisma.kelas.findMany({ where: { ...(ids && { id: { in: ids } }), tahunAjaran: { mulai: { lte: tglDate(periode.sampai) }, selesai: { gte: tglDate(periode.dari) } }, ...extra },
    include: { waliGuru: { select: { nama: true } } }, orderBy: { nama: 'asc' }, take: 60 });
}
const ambangDari = peng => ({ kehadiran: peng.ambangKehadiran, terlambat: peng.ambangTerlambat, alpa: peng.ambangAlpa });

// Perbandingan semua kelas dalam satu periode: persentase & jumlah per status, jumlah siswa perlu perhatian. ?mapelId= + periode (bulan | dari&sampai | tahunAjaranId)
rekap.get('/perbandingan', wrap(async (req, res) => {
  const mapelId = intQ(req.query.mapelId, 'mapelId');
  const [a, peng] = await Promise.all([lingkup(req.user), ambilPengaturan()]);
  const periode = await ambilPeriode(req.query, peng.zonaWaktu);
  const daftar = await kelasPeriode(a, periode), data = [];
  for (let i = 0; i < daftar.length; i += 5) {
    data.push(...await Promise.all(daftar.slice(i, i + 5).map(async k => {
      const batas = batasJadwal(a, k.id), r = await rekapKelas({ kelasId: k.id, mapelId, ...periode, ...batas }, peng);
      return { id: k.id, nama: k.nama, tingkat: k.tingkat, jurusan: k.jurusan, wali: k.waliGuru?.nama || null, hanyaMapelSaya: !!batas.guruId,
        jumlahSiswa: r.siswa.length, totalSesi: r.totalSesi, ...r.ringkasan, perhatian: r.siswa.filter(x => x.perhatian.length).length };
    })));
  }
  const total = hitung(jumlahkan(data.map(k => ({ HADIR: k.hadir, TERLAMBAT: k.terlambat, IZIN: k.izin, SAKIT: k.sakit, ALPA: k.alpa }))));
  res.json({ periode, ambang: ambangDari(peng), ringkasan: total, kelas: data });
}));

// Tren kehadiran per tanggal (semua kelas, atau satu kelas bila ?kelasId=). Satu titik = satu tanggal yang punya sesi tertutup. ?mapelId= + periode
rekap.get('/tren', wrap(async (req, res) => {
  const kelasId = intQ(req.query.kelasId, 'kelasId'), mapelId = intQ(req.query.mapelId, 'mapelId');
  const [a, peng] = await Promise.all([lingkup(req.user), ambilPengaturan()]);
  const periode = await ambilPeriode(req.query, peng.zonaWaktu);
  let sesi, kelas = null;
  if (kelasId) {
    if (!bolehKelas(a, kelasId)) throw new HttpError(403, KELAS_TOLAK);
    const k = await prisma.kelas.findUnique({ where: { id: kelasId } }); if (!k) throw new HttpError(404, 'Kelas tidak ditemukan');
    kelas = { id: k.id, nama: k.nama };
    sesi = whereSesi({ ...periode, kelasId, ...(mapelId && { mapelId }), ...batasJadwal(a, kelasId) });
  } else if (a.semua) sesi = whereSesi({ ...periode, ...(mapelId && { mapelId }) });
  else {
    const ids = [...new Set([...a.wali, ...a.pengampu])];
    sesi = { ...whereSesi(periode), jadwal: { OR: ids.length ? ids.map(id => ({ kelasId: id, ...(mapelId && { mapelId }), ...batasJadwal(a, id) })) : [{ id: -1 }] } };
  }
  const sesiRows = await prisma.sesiAbsensi.findMany({ where: sesi, select: { id: true, tanggal: true } });
  if (sesiRows.length > 60000) throw new HttpError(400, 'Data terlalu besar, pilih periode yang lebih pendek');
  const tgl = new Map(sesiRows.map(s => [s.id, s.tanggal.toISOString().slice(0, 10)])), hari = new Map();
  for (const s of sesiRows) { const t = tgl.get(s.id); if (!hari.has(t)) hari.set(t, { sesi: 0, c: {} }); hari.get(t).sesi++; }
  const g = sesiRows.length ? await prisma.kehadiran.groupBy({ by: ['sesiId', 'status'], where: { sesi }, _count: { _all: true } }) : [];
  for (const r of g) { const h = hari.get(tgl.get(r.sesiId)); if (h) h.c[r.status] = (h.c[r.status] || 0) + r._count._all; }
  const titik = [...hari.entries()].sort((x, y) => x[0].localeCompare(y[0])).map(([tanggal, h]) => ({ tanggal, sesi: h.sesi, ...hitung(h.c) }));
  res.json({ periode, kelas, ambang: ambangDari(peng), ringkasan: hitung(jumlahkan(titik.map(t => ({ HADIR: t.hadir, TERLAMBAT: t.terlambat, IZIN: t.izin, SAKIT: t.sakit, ALPA: t.alpa })))), hari: titik });
}));

// Ekspor Excel. ?mode=ringkasan (default) | harian (kolom per tanggal) | detail (satu baris per sesi) &kelasId= (opsional) &mapelId= + periode
rekap.get('/ekspor', wrap(async (req, res) => {
  const mode = ['ringkasan', 'harian', 'detail'].includes(req.query.mode) ? req.query.mode : 'ringkasan';
  const kelasId = intQ(req.query.kelasId, 'kelasId'), mapelId = intQ(req.query.mapelId, 'mapelId');
  const [a, peng] = await Promise.all([lingkup(req.user), ambilPengaturan()]);
  const periode = await ambilPeriode(req.query, peng.zonaWaktu);
  if (kelasId && !bolehKelas(a, kelasId)) throw new HttpError(403, KELAS_TOLAK);
  const sesiRange = { status: 'DITUTUP', tanggal: whereSesi(periode).tanggal };
  const kelas = await prisma.kelas.findMany({
    where: kelasId ? { id: kelasId } : { ...(!a.semua && { id: { in: [...new Set([...a.wali, ...a.pengampu])] } }), jadwal: { some: { ...(mapelId && { mapelId }), sesi: { some: sesiRange } } } },
    orderBy: { nama: 'asc' }, take: 60 });
  if (!kelas.length) throw new HttpError(404, 'Tidak ada data kelas untuk diekspor pada periode ini');
  const { buffer, nama } = await buatEkspor({ mode, kelas, periode, mapelId, peng, akses: a });
  await catat(prisma, req.user.id, 'EKSPOR', 'Rekap', null, null, { mode, kelas: kelas.map(k => k.nama), ...periode, mapelId: mapelId || null });
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${nama}"`, 'Cache-Control': 'private, no-store' });
  res.send(buffer);
}));