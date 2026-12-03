import { Router } from 'express';
import QRCode from 'qrcode';
import { prisma } from '../db.js';
import { HttpError, wrap, parse } from '../lib/http.js';
import { auth, roles } from '../middleware/auth.js';
import { catat } from '../lib/audit.js';
import { ambilPengaturan } from '../lib/pengaturan.js';
import { waktuSekolah, tglDate, keMenit } from '../lib/waktu.js';
import { bacaToken, kodeSekarang, sesiAktif, isiIzinSesi, tutupSesi, durasiEfektif, BUKA_AWAL_MENIT } from '../lib/sesi.js';

/** Sesi absensi per mata pelajaran, untuk GURU (pengampu / wali kelas), ADMIN, dan KEPSEK (hanya baca). */
export const sesi = Router();
sesi.use(auth, roles('ADMIN', 'GURU', 'KEPSEK'));

const idOf = (req, k = 'id') => { const n = Number(req.params[k]); if (!Number.isInteger(n)) throw new HttpError(400, 'ID tidak valid'); return n; };
const guruSaya = user => (user.role === 'GURU' ? prisma.guru.findUnique({ where: { userId: user.id } }) : null);
const INCLUDE = { jadwal: { include: { kelas: { include: { tahunAjaran: true, waliGuru: true } }, mapel: true, guru: true } } };

async function muat(id) {
  const s = await prisma.sesiAbsensi.findUnique({ where: { id }, include: INCLUDE });
  if (!s) throw new HttpError(404, 'Sesi tidak ditemukan');
  return s;
}
const pengampu = (u, j) => u.role === 'ADMIN' || (u.role === 'GURU' && j.guru.userId === u.id);
const wali = (u, j) => u.role === 'GURU' && j.kelas.waliGuru?.userId === u.id;
const bolehKelola = (u, j) => pengampu(u, j);                      // buka/tutup sesi, tampilkan QR
const bolehKoreksi = (u, j) => pengampu(u, j) || wali(u, j);       // tandai/koreksi kehadiran
const bolehLihat = (u, j) => bolehKoreksi(u, j) || u.role === 'KEPSEK';
const wajib = (ok, pesan = 'Anda tidak punya akses ke sesi ini') => { if (!ok) throw new HttpError(403, pesan); };

const ringkasSesi = (s, peng, jamMulai) => { if (!s) return s; const durasi = durasiEfektif(s, peng, jamMulai);
  return { id: s.id, status: s.status, aktif: sesiAktif(s, durasi), dibukaPada: s.dibukaPada, ditutupPada: s.ditutupPada,
    berakhirPada: s.dibukaPada && s.status === 'DIBUKA' ? new Date(s.dibukaPada.getTime() + durasi * 60000) : null }; };
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;

// Jadwal hari ini beserta status sesinya. GURU: yang diampu (?kelasWali=1: jadwal kelas perwaliannya). ADMIN/KEPSEK: semua (?kelasId=).
sesi.get('/hari-ini', wrap(async (req, res) => {
  const peng = await ambilPengaturan(), w = waktuSekolah(peng.zonaWaktu), tanggal = tglDate(w.tanggal);
  const libur = await prisma.hariLibur.findUnique({ where: { tanggal } });
  if (!w.hari || libur) return res.json({ tanggal: w.tanggal, hariLibur: libur?.keterangan || w.liburPekan, data: [] });
  const g = await guruSaya(req.user), kelasId = parseInt(req.query.kelasId) || undefined;
  if (req.user.role === 'GURU' && !g) return res.json({ tanggal: w.tanggal, hariLibur: null, data: [] });
  const where = { hari: w.hari, kelas: { tahunAjaran: { aktif: true } }, ...(kelasId && { kelasId }),
    ...(g && (req.query.kelasWali ? { kelas: { tahunAjaran: { aktif: true }, waliGuruId: g.id } } : { guruId: g.id })) };
  const rows = await prisma.jadwal.findMany({ where, include: { kelas: true, mapel: true, guru: true, sesi: { where: { tanggal } } }, orderBy: [{ jamMulai: 'asc' }, { id: 'asc' }] });
  // Ringkasan kehadiran per sesi (untuk kartu jadwal): hadir/terlambat/izin/sakit/alpa + jumlah siswa aktif di kelas.
  const sesiIds = rows.map(j => j.sesi[0]?.id).filter(Boolean), kelasIds = [...new Set(rows.map(j => j.kelasId))];
  const [hitung, jumlah] = await Promise.all([
    sesiIds.length ? prisma.kehadiran.groupBy({ by: ['sesiId', 'status'], where: { sesiId: { in: sesiIds } }, _count: { _all: true } }) : [],
    sesiIds.length ? prisma.siswa.groupBy({ by: ['kelasId'], where: { kelasId: { in: kelasIds }, aktif: true }, _count: { _all: true } }) : []]);
  const perSesi = new Map(), perKelas = new Map(jumlah.map(x => [x.kelasId, x._count._all]));
  for (const x of hitung) { const o = perSesi.get(x.sesiId) || {}; o[x.status] = x._count._all; perSesi.set(x.sesiId, o); }
  const ringkasan = j => { const s = j.sesi[0]; if (!s) return null; const o = perSesi.get(s.id) || {};
    return { hadir: o.HADIR || 0, terlambat: o.TERLAMBAT || 0, izin: o.IZIN || 0, sakit: o.SAKIT || 0, alpa: o.ALPA || 0, total: perKelas.get(j.kelasId) || 0 }; };
  res.json({ tanggal: w.tanggal, hariLibur: null, data: rows.map(j => ({
    jadwalId: j.id, kelas: { id: j.kelas.id, nama: j.kelas.nama }, mapel: { id: j.mapel.id, nama: j.mapel.nama }, guru: { id: j.guru.id, nama: j.guru.nama },
    jamMulai: j.jamMulai, jamSelesai: j.jamSelesai, ruang: j.ruang, sesi: ringkasSesi(j.sesi[0], peng, j.jamMulai) || null, ringkasan: ringkasan(j) })) });
}));

// Jadwal mengajar satu minggu (tahun ajaran aktif). GURU: yang diampu. ADMIN/KEPSEK: semua (?kelasId=).
sesi.get('/jadwal-minggu', wrap(async (req, res) => {
  const g = await guruSaya(req.user), kelasId = parseInt(req.query.kelasId) || undefined;
  if (req.user.role === 'GURU' && !g) return res.json({ data: [] });
  const rows = await prisma.jadwal.findMany({ where: { kelas: { tahunAjaran: { aktif: true } }, ...(kelasId && { kelasId }), ...(g && { guruId: g.id }) },
    include: { kelas: true, mapel: true }, orderBy: [{ jamMulai: 'asc' }, { id: 'asc' }] });
  res.json({ data: rows.map(j => ({ hari: j.hari, jamMulai: j.jamMulai, jamSelesai: j.jamSelesai, mapel: j.mapel.nama, kelas: j.kelas.nama, ruang: j.ruang })) });
}));

// Buka sesi untuk jadwal hari ini (idempotent selama sesi masih aktif). Siswa dengan izin/sakit disetujui langsung terisi.
sesi.post('/buka', wrap(async (req, res) => {
  const { jadwalId } = parse({ jadwalId: 'i' }, req.body);
  const jadwal = await prisma.jadwal.findUnique({ where: { id: jadwalId }, include: { kelas: { include: { tahunAjaran: true } }, guru: true, mapel: true } });
  if (!jadwal) throw new HttpError(404, 'Jadwal tidak ditemukan');
  wajib(bolehKelola(req.user, jadwal), 'Hanya guru pengampu atau admin yang dapat membuka sesi');
  const peng = await ambilPengaturan(), w = waktuSekolah(peng.zonaWaktu), tanggal = tglDate(w.tanggal);
  if (jadwal.hari !== w.hari) throw new HttpError(409, 'Jadwal ini bukan untuk hari ini');
  if (await prisma.hariLibur.findUnique({ where: { tanggal } })) throw new HttpError(409, 'Hari ini adalah hari libur');
  const ta = jadwal.kelas.tahunAjaran;
  if (!ta.aktif || tanggal < ta.mulai || tanggal > ta.selesai) throw new HttpError(409, 'Tahun ajaran kelas ini tidak aktif pada tanggal ini');

  const ada = () => prisma.sesiAbsensi.findUnique({ where: { jadwalId_tanggal: { jadwalId, tanggal } } });
  let s = await ada();
  if (s) {
    if (!sesiAktif(s, durasiEfektif(s, peng, jadwal.jamMulai))) throw new HttpError(409, 'Sesi hari ini sudah ditutup');
    return res.json(ringkasSesi(s, peng, jadwal.jamMulai));
  }
  const mulai = keMenit(jadwal.jamMulai);
  if (w.menit < mulai - BUKA_AWAL_MENIT) throw new HttpError(409, `Sesi baru bisa dibuka mulai pukul ${hhmm(mulai - BUKA_AWAL_MENIT)} (${BUKA_AWAL_MENIT} menit sebelum jam pelajaran)`);
  if (req.user.role === 'GURU' && w.menit >= keMenit(jadwal.jamSelesai)) throw new HttpError(409, 'Jam pelajaran sudah berakhir. Sesi tidak dapat dibuka kembali oleh guru; hubungi admin bila perlu.');
  try {
    s = await prisma.$transaction(async tx => {
      const baru = await tx.sesiAbsensi.create({ data: { jadwalId, tanggal, status: 'DIBUKA', dibukaPada: new Date(), qrToken: bacaToken() } });
      await isiIzinSesi(tx, baru, jadwal.kelasId);
      return baru;
    });
  } catch (e) { // dua permintaan buka bersamaan: pakai sesi yang sudah terbentuk
    if (e.code !== 'P2002') throw e;
    s = await ada();
    return res.json(ringkasSesi(s, peng, jadwal.jamMulai));
  }
  res.status(201).json(ringkasSesi(s, peng, jadwal.jamMulai));
}));

// Detail sesi + daftar siswa kelas (sudah/belum absen) dan hitungan per status.
sesi.get('/:id', wrap(async (req, res) => {
  const s = await muat(idOf(req)); wajib(bolehLihat(req.user, s.jadwal));
  const peng = await ambilPengaturan();
  const [siswa, kh] = await Promise.all([
    prisma.siswa.findMany({ where: { kelasId: s.jadwal.kelasId, aktif: true }, orderBy: { nama: 'asc' }, select: { id: true, nis: true, nama: true, jk: true } }),
    prisma.kehadiran.findMany({ where: { sesiId: s.id } })]);
  const peta = new Map(kh.map(k => [k.siswaId, k]));
  const ringkasan = { HADIR: 0, TERLAMBAT: 0, IZIN: 0, SAKIT: 0, ALPA: 0, BELUM: 0 };
  const daftar = siswa.map(x => {
    const k = peta.get(x.id); ringkasan[k ? k.status : 'BELUM']++;
    return { ...x, status: k?.status || 'BELUM', waktuAbsen: k?.waktuAbsen || null, sumber: k?.sumber || null, catatan: k?.catatan || null };
  });
  res.json({ ...ringkasSesi(s, peng, s.jadwal.jamMulai), tanggal: s.tanggal, kelas: { id: s.jadwal.kelas.id, nama: s.jadwal.kelas.nama }, mapel: s.jadwal.mapel.nama,
    guru: s.jadwal.guru.nama, jamMulai: s.jadwal.jamMulai, jamSelesai: s.jadwal.jamSelesai, ruang: s.jadwal.ruang, ringkasan, siswa: daftar });
}));

// QR dinamis: tautan + gambar PNG (data URL). Frontend memanggil ulang sebelum `berlakuHingga` untuk menampilkan kode terbaru.
sesi.get('/:id/qr', wrap(async (req, res) => {
  const s = await muat(idOf(req)); wajib(bolehKelola(req.user, s.jadwal));
  const peng = await ambilPengaturan();
  if (!sesiAktif(s, durasiEfektif(s, peng, s.jadwal.jamMulai))) throw new HttpError(409, 'Sesi tidak sedang dibuka');
  const { kode, berlakuHingga, periodeDetik } = kodeSekarang(s.qrToken);
  // Halaman tujuan QR di frontend (siswa diarahkan login dulu bila belum). ABSEN_URL = alamat lengkap halaman; bila kosong: APP_URL + /absen.
  const halaman = process.env.ABSEN_URL || `${(process.env.APP_URL || '').replace(/\/$/, '')}/absen`;
  const url = `${halaman}${halaman.includes('?') ? '&' : '?'}sesi=${s.id}&kode=${kode}`;
  res.json({ sesiId: s.id, kode, url, berlakuHingga, periodeDetik, png: await QRCode.toDataURL(url, { margin: 1, width: 480, errorCorrectionLevel: 'M' }) });
}));

sesi.post('/:id/tutup', wrap(async (req, res) => {
  const s = await muat(idOf(req)); wajib(bolehKelola(req.user, s.jadwal));
  const hasil = await tutupSesi(s.id);
  if (!hasil) throw new HttpError(409, 'Sesi sudah ditutup');
  res.json({ message: 'Sesi ditutup', ...hasil });
}));

// Batalkan sesi yang terbuka tidak sengaja: hanya guru pengampu/admin, hanya saat sesi masih DIBUKA dan belum ada siswa
// yang tercatat Hadir/Terlambat. Sesi dihapus sehingga jadwal kembali "Belum dibuka". Tercatat di log audit.
sesi.post('/:id/batal', wrap(async (req, res) => {
  const s = await muat(idOf(req)); wajib(bolehKelola(req.user, s.jadwal), 'Hanya guru pengampu atau admin yang dapat membatalkan sesi');
  if (s.status !== 'DIBUKA') throw new HttpError(409, 'Sesi sudah ditutup dan tidak bisa dibatalkan');
  await prisma.$transaction(async tx => {
    const sudah = await tx.kehadiran.count({ where: { sesiId: s.id, status: { in: ['HADIR', 'TERLAMBAT'] } } });
    if (sudah) throw new HttpError(409, `Sesi tidak bisa dibatalkan karena sudah ada ${sudah} siswa yang absen. Tutup sesi seperti biasa.`);
    const dibuang = await tx.kehadiran.deleteMany({ where: { sesiId: s.id } }); // hanya baris izin/sakit otomatis (terisi lagi saat sesi dibuka ulang)
    await tx.sesiAbsensi.delete({ where: { id: s.id } });
    await catat(tx, req.user.id, 'SESI_BATAL', 'SesiAbsensi', s.id, { jadwalId: s.jadwalId, tanggal: s.tanggal, dibukaPada: s.dibukaPada, kelas: s.jadwal.kelas.nama, mapel: s.jadwal.mapel.nama, baris: dibuang.count }, null);
  });
  res.json({ message: 'Sesi dibatalkan. Anda dapat membukanya kembali.' });
}));

// Tandai/koreksi kehadiran satu siswa pada sesi (mis. siswa tanpa HP, dispensasi, Alpa -> Hadir). Alasan wajib; tercatat di log audit.
sesi.put('/:id/siswa/:siswaId', wrap(async (req, res) => {
  const s = await muat(idOf(req)), siswaId = idOf(req, 'siswaId'); wajib(bolehKoreksi(req.user, s.jadwal), 'Hanya guru pengampu, wali kelas, atau admin yang dapat mengoreksi');
  const d = parse({ status: 'e:HADIR|TERLAMBAT|IZIN|SAKIT|ALPA', catatan: 's' }, req.body);
  const siswa = await prisma.siswa.findUnique({ where: { id: siswaId } });
  if (!siswa || siswa.kelasId !== s.jadwal.kelasId) throw new HttpError(404, 'Siswa tidak terdaftar di kelas sesi ini');
  const kunci = { sesiId_siswaId: { sesiId: s.id, siswaId } };
  const sebelum = await prisma.kehadiran.findUnique({ where: kunci });
  const sesudah = await prisma.kehadiran.upsert({ where: kunci,
    update: { status: d.status, sumber: 'MANUAL', catatan: d.catatan },
    create: { sesiId: s.id, siswaId, status: d.status, sumber: 'MANUAL', catatan: d.catatan, waktuAbsen: ['HADIR', 'TERLAMBAT'].includes(d.status) ? new Date() : null } });
  await catat(prisma, req.user.id, sebelum ? 'KOREKSI' : 'TANDAI_MANUAL', 'Kehadiran', sesudah.id, sebelum, sesudah);
  res.json(sesudah);
}));