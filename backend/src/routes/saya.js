import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { prisma } from '../db.js';
import { HttpError, wrap, parse } from '../lib/http.js';
import { auth, roles } from '../middleware/auth.js';
import { ambilPengaturan } from '../lib/pengaturan.js';
import { waktuSekolah, tglDate, keMenit } from '../lib/waktu.js';
import { kodeValid, sesiAktif, durasiEfektif } from '../lib/sesi.js';
import { ambilPeriode } from '../lib/periode.js';
import { periksaLokasi } from '../lib/lokasi.js';
import { periksaPerangkat } from '../lib/perangkat.js';
import { hitung, whereSesi, MIN_SESI_PERSEN, alasanPerhatian } from '../lib/rekap.js';

/** Endpoint khusus SISWA: hanya data milik sendiri. */
export const saya = Router();
saya.use(auth, roles('SISWA'));
const profil = async user => {
  const s = await prisma.siswa.findUnique({ where: { userId: user.id } });
  if (!s || !s.aktif) throw new HttpError(403, 'Data siswa tidak ditemukan atau tidak aktif');
  return s;
};

// Profil siswa untuk beranda: identitas, kelas + jurusan, dan semester berjalan (tahun ajaran aktif; bila belum ada, tahun ajaran milik kelas).
saya.get('/profil', wrap(async (req, res) => {
  const s = await profil(req.user), peng = await ambilPengaturan();
  const [kelas, aktif] = await Promise.all([
    s.kelasId ? prisma.kelas.findUnique({ where: { id: s.kelasId }, include: { waliGuru: true, tahunAjaran: true } }) : null,
    prisma.tahunAjaran.findFirst({ where: { aktif: true } })]);
  const ta = aktif || kelas?.tahunAjaran || null;
  res.json({ nama: s.nama, nis: s.nis, jk: s.jk, zonaWaktu: peng.zonaWaktu,
    kelas: kelas && { id: kelas.id, nama: kelas.nama, tingkat: kelas.tingkat, jurusan: kelas.jurusan, waliKelas: kelas.waliGuru?.nama || null },
    tahunAjaran: ta && { id: ta.id, nama: ta.nama, semester: ta.semester, mulai: ta.mulai.toISOString().slice(0, 10), selesai: ta.selesai.toISOString().slice(0, 10) } });
}));

// Jadwal kelas hari ini + status absen tiap mapel: BELUM_DIBUKA | AKTIF (bisa absen) | HADIR | TERLAMBAT | IZIN | SAKIT | ALPA | DITUTUP. `fase` = BELUM_MULAI | BERJALAN | LEWAT (menurut jam sekolah).
saya.get('/jadwal-hari-ini', wrap(async (req, res) => {
  const siswa = await profil(req.user), peng = await ambilPengaturan(), w = waktuSekolah(peng.zonaWaktu), tanggal = tglDate(w.tanggal);
  const libur = await prisma.hariLibur.findUnique({ where: { tanggal } });
  if (!siswa.kelasId || !w.hari || libur) return res.json({ tanggal: w.tanggal, hariLibur: libur?.keterangan || (w.hari ? null : w.liburPekan), data: [] });
  const rows = await prisma.jadwal.findMany({ where: { kelasId: siswa.kelasId, hari: w.hari, kelas: { tahunAjaran: { aktif: true } } },
    include: { mapel: true, guru: true, sesi: { where: { tanggal }, include: { kehadiran: { where: { siswaId: siswa.id } } } } }, orderBy: [{ jamMulai: 'asc' }, { id: 'asc' }] });
  res.json({ tanggal: w.tanggal, hariLibur: null, data: rows.map(j => {
    const s = j.sesi[0], k = s?.kehadiran[0] || null, aktif = !!s && sesiAktif(s, durasiEfektif(s, peng, j.jamMulai));
    return { jadwalId: j.id, mapel: j.mapel.nama, guru: j.guru.nama, jamMulai: j.jamMulai, jamSelesai: j.jamSelesai, ruang: j.ruang, sesiId: s?.id || null,
      status: k ? k.status : !s ? 'BELUM_DIBUKA' : aktif ? 'AKTIF' : 'DITUTUP', waktuAbsen: k?.waktuAbsen || null, bisaAbsen: aktif && !k,
      // Posisi jam pelajaran terhadap waktu sekolah (server): BELUM_MULAI | BERJALAN | LEWAT. Frontend memakainya agar tidak bergantung pada jam HP.
      fase: w.menit < keMenit(j.jamMulai) ? 'BELUM_MULAI' : w.menit < keMenit(j.jamSelesai) ? 'BERJALAN' : 'LEWAT' };
  }) });
}));

// Jadwal pelajaran satu minggu untuk kelas siswa (tahun ajaran aktif).
saya.get('/jadwal', wrap(async (req, res) => {
  const siswa = await profil(req.user);
  const kelas = siswa.kelasId ? await prisma.kelas.findUnique({ where: { id: siswa.kelasId }, select: { nama: true, tahunAjaran: { select: { aktif: true } } } }) : null;
  if (!kelas || !kelas.tahunAjaran.aktif) return res.json({ kelas: kelas ? kelas.nama : null, data: [] });
  const rows = await prisma.jadwal.findMany({ where: { kelasId: siswa.kelasId }, include: { mapel: true, guru: true }, orderBy: [{ jamMulai: 'asc' }, { id: 'asc' }] });
  res.json({ kelas: kelas.nama, data: rows.map(j => ({ hari: j.hari, jamMulai: j.jamMulai, jamSelesai: j.jamSelesai, mapel: j.mapel.nama, guru: j.guru.nama, ruang: j.ruang })) });
}));

// Riwayat kehadiran milik sendiri per sesi mapel. ?dari=YYYY-MM-DD&sampai=YYYY-MM-DD&status=&mapelId=&page=&limit=
saya.get('/riwayat', wrap(async (req, res) => {
  const siswa = await profil(req.user);
  const page = Math.max(1, parseInt(req.query.page) || 1), limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  const tgl = v => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? tglDate(v) : null), dari = tgl(req.query.dari), sampai = tgl(req.query.sampai);
  const status = String(req.query.status || ''), ADA = ['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA'];
  const mapelId = parseInt(req.query.mapelId) || null;
  const sesiWhere = { ...((dari || sampai) && { tanggal: { ...(dari && { gte: dari }), ...(sampai && { lte: sampai }) } }), ...(mapelId && { jadwal: { mapelId } }) };
  const where = { siswaId: siswa.id, ...(ADA.includes(status) && { status }), ...(Object.keys(sesiWhere).length && { sesi: sesiWhere }) };
  const [rows, total] = await Promise.all([
    prisma.kehadiran.findMany({ where, include: { sesi: { include: { jadwal: { include: { mapel: true } } } } }, orderBy: [{ sesi: { tanggal: 'desc' } }, { id: 'desc' }], skip: (page - 1) * limit, take: limit }),
    prisma.kehadiran.count({ where })]);
  res.json({ data: rows.map(k => ({ id: k.id, tanggal: k.sesi.tanggal, mapel: k.sesi.jadwal.mapel.nama, jamMulai: k.sesi.jadwal.jamMulai, status: k.status, waktuAbsen: k.waktuAbsen, sumber: k.sumber, catatan: k.catatan })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}));

// Rekap kehadiran milik sendiri: total, persentase, dan rincian per mapel. ?bulan=YYYY-MM | &dari=&sampai= (default: bulan ini)
saya.get('/rekap', wrap(async (req, res) => {
  const siswa = await profil(req.user), peng = await ambilPengaturan(), periode = await ambilPeriode(req.query, peng.zonaWaktu);
  const rows = await prisma.kehadiran.findMany({ where: { siswaId: siswa.id, sesi: whereSesi(periode) }, select: { status: true, sesi: { select: { jadwal: { select: { mapel: { select: { id: true, nama: true } } } } } } } });
  const semua = {}, perMapel = new Map();
  for (const r of rows) {
    semua[r.status] = (semua[r.status] || 0) + 1;
    const m = r.sesi.jadwal.mapel; if (!perMapel.has(m.id)) perMapel.set(m.id, { nama: m.nama, c: {} });
    perMapel.get(m.id).c[r.status] = (perMapel.get(m.id).c[r.status] || 0) + 1;
  }
  const ring = hitung(semua);
  res.json({ periode, ringkasan: ring, perhatian: alasanPerhatian(ring, peng), ambangKehadiran: peng.ambangKehadiran, minSesiPersen: MIN_SESI_PERSEN,
    perMapel: [...perMapel].map(([id, m]) => ({ mapelId: id, mapel: m.nama, ...hitung(m.c) })).sort((a, b) => a.mapel.localeCompare(b.mapel)) });
}));

// ---- POST /api/absen { sesiId, kode } — siswa memindai QR dinamis sesi lalu konfirmasi.
export const absen = Router();
const batas = rateLimit({ windowMs: 60 * 1000, limit: 20, keyGenerator: req => 'u' + req.user.id, standardHeaders: true, legacyHeaders: false, message: { message: 'Terlalu banyak percobaan absen, coba lagi sebentar' } });

absen.post('/', auth, roles('SISWA'), batas, wrap(async (req, res) => {
  const { sesiId, kode } = parse({ sesiId: 'i', kode: 's' }, req.body);
  const siswa = await profil(req.user);
  const sesi = await prisma.sesiAbsensi.findUnique({ where: { id: sesiId }, include: { jadwal: { include: { mapel: true } } } });
  if (!sesi) throw new HttpError(404, 'Sesi absensi tidak ditemukan');
  if (sesi.jadwal.kelasId !== siswa.kelasId) throw new HttpError(403, 'Sesi ini bukan untuk kelas Anda'); // hanya jadwal kelas siswa
  const peng = await ambilPengaturan();
  if (!sesiAktif(sesi, durasiEfektif(sesi, peng, sesi.jadwal.jamMulai))) throw new HttpError(409, 'Sesi absensi belum dibuka atau sudah ditutup');
  if (!sesi.qrToken || !kodeValid(sesi.qrToken, kode)) throw new HttpError(400, 'QR tidak valid atau sudah kedaluwarsa. Pindai ulang QR yang sedang tampil');

  const kunci = { sesiId_siswaId: { sesiId, siswaId: siswa.id } };
  const sudah = await prisma.kehadiran.findUnique({ where: kunci });
  const tampil = k => ({ status: k.status, waktuAbsen: k.waktuAbsen, sumber: k.sumber, mapel: sesi.jadwal.mapel.nama, jamMulai: sesi.jadwal.jamMulai });
  if (sudah) return res.status(409).json({ message: 'Anda sudah tercatat pada sesi ini', kehadiran: tampil(sudah) });

  // Keamanan absen QR (diatur admin): posisi dalam radius sekolah, dan satu akun satu perangkat. Izin/sakit lewat /pengajuan, tidak diperiksa di sini.
  const lokasi = periksaLokasi(peng, req.body);
  await periksaPerangkat(siswa, peng, req.body?.perangkat);

  // Waktu dari server (bukan perangkat siswa), dibandingkan dengan jam mulai + toleransi di zona waktu sekolah
  // Status Terlambat hanya berlaku di mapel PERTAMA hari itu (siswa mungkin belum tiba di sekolah). Mapel berikutnya: absen dalam durasi sesi = Hadir, tidak absen = Alpa (bolos).
  const awalHari = await prisma.jadwal.findFirst({ where: { kelasId: sesi.jadwal.kelasId, hari: sesi.jadwal.hari }, orderBy: { jamMulai: 'asc' }, select: { jamMulai: true } });
  const mapelPertama = !awalHari || awalHari.jamMulai === sesi.jadwal.jamMulai;
  const now = new Date(), terlambat = mapelPertama && waktuSekolah(peng.zonaWaktu, now).menit > keMenit(sesi.jadwal.jamMulai) + peng.toleransiMenit;
  try {
    const k = await prisma.kehadiran.create({ data: { sesiId, siswaId: siswa.id, status: terlambat ? 'TERLAMBAT' : 'HADIR', waktuAbsen: now, sumber: 'QR', jarakMeter: lokasi ? lokasi.jarak : null } });
    res.status(201).json(tampil(k));
  } catch (e) { // dua permintaan serentak: unik (sesiId, siswaId) menjamin hanya satu catatan
    if (e.code !== 'P2002') throw e;
    res.status(409).json({ message: 'Anda sudah tercatat pada sesi ini', kehadiran: tampil(await prisma.kehadiran.findUnique({ where: kunci })) });
  }
}));