// Data contoh untuk pengembangan & uji tampilan (dashboard, rekap, pengajuan tidak lagi kosong).
//
//   npm run db:seed-demo     -> isi data contoh (aman dijalankan berulang: data contoh lama dihapus dulu, tanggal dibuat ulang relatif terhadap hari ini)
//   npm run db:hapus-demo    -> hapus semua data contoh saja
//
// Hanya menyentuh data berawalan "demo" / "DEMO" / "[DEMO]". Data asli (admin, guru, siswa, kelas sungguhan) tidak disentuh.
// Ditolak bila NODE_ENV=production.
import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../src/db.js';
import { ambilPengaturan } from '../src/lib/pengaturan.js';
import { waktuSekolah, tglDate, tambahHari, rentangUTC, keMenit } from '../src/lib/waktu.js';
import { hashBaru } from '../src/lib/sandi.js';
import { bacaToken } from '../src/lib/sesi.js';
import { dirUnggah } from '../src/lib/lampiran.js';

if (process.env.NODE_ENV === 'production') { console.error('Ditolak: seed-demo tidak boleh dijalankan di production.'); process.exit(1); }

const HAPUS_SAJA = process.argv.includes('--hapus');
const PASSWORD = process.env.DEMO_PASSWORD || 'Demo12345';
const HARI_MUNDUR = 21;            // riwayat sesi yang dibuat: 3 minggu terakhir (hari sekolah)
const HARI = ['SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT'];
// Jumlah mapel per hari dibuat berbeda (3 atau 4) supaya sistem terbukti fleksibel; jadwal asli nanti diisi admin lewat menu Jadwal.
const SLOT = [['07:00', '08:30'], ['08:30', '10:00'], ['10:15', '11:45'], ['11:45', '13:15']];
const MAPEL_PER_HARI = [4, 3, 4, 3, 3]; // Senin..Jumat
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

// Generator acak yang bisa diulang: data selalu sama setiap dijalankan (selama tanggalnya sama).
const acak = (() => { let a = 20261122; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
const pilih = peluang => { let r = acak(), s = 0; for (const [k, p] of Object.entries(peluang)) { s += p; if (r < s) return k; } return Object.keys(peluang)[0]; };
const antara = (a, b) => a + Math.floor(acak() * (b - a + 1));

// ------------------------------------------------------------------ hapus data contoh
async function hapusDemo() {
  const users = (await prisma.user.findMany({ where: { username: { contains: 'demo-' } }, select: { id: true } })).map(u => u.id);
  const siswaIds = (await prisma.siswa.findMany({ where: { nis: { startsWith: 'demo-' } }, select: { id: true } })).map(s => s.id);
  const kelasIds = (await prisma.kelas.findMany({ where: { nama: { startsWith: 'DEMO ' } }, select: { id: true } })).map(k => k.id);
  const guruIds = (await prisma.guru.findMany({ where: { nip: { startsWith: 'demo-' } }, select: { id: true } })).map(g => g.id);
  const mapelIds = (await prisma.mataPelajaran.findMany({ where: { kode: { startsWith: 'DEMO-' } }, select: { id: true } })).map(m => m.id);
  const jadwalIds = (await prisma.jadwal.findMany({ where: { OR: [{ kelasId: { in: kelasIds } }, { guruId: { in: guruIds } }, { mapelId: { in: mapelIds } }] }, select: { id: true } })).map(j => j.id);

  const lamp = await prisma.lampiran.findMany({ where: { pengajuan: { siswaId: { in: siswaIds } } }, select: { path: true } });
  for (const l of lamp) await fs.rm(path.join(dirUnggah(), l.path), { force: true });
  await prisma.pengajuan.deleteMany({ where: { OR: [{ siswaId: { in: siswaIds } }, { diprosesOlehId: { in: users } }] } }); // lampiran ikut terhapus (cascade)
  await prisma.kehadiran.deleteMany({ where: { OR: [{ siswaId: { in: siswaIds } }, { sesi: { jadwalId: { in: jadwalIds } } }] } });
  await prisma.sesiAbsensi.deleteMany({ where: { jadwalId: { in: jadwalIds } } });
  await prisma.jadwal.deleteMany({ where: { id: { in: jadwalIds } } });
  await prisma.siswa.updateMany({ where: { kelasId: { in: kelasIds }, nis: { not: { startsWith: 'demo-' } } }, data: { kelasId: null } });
  await prisma.siswa.deleteMany({ where: { id: { in: siswaIds } } });
  await prisma.kelas.deleteMany({ where: { id: { in: kelasIds } } });
  await prisma.guru.deleteMany({ where: { id: { in: guruIds } } });
  await prisma.mataPelajaran.deleteMany({ where: { id: { in: mapelIds } } });
  await prisma.hariLibur.deleteMany({ where: { keterangan: { startsWith: '[DEMO]' } } });
  await prisma.logAudit.deleteMany({ where: { userId: { in: users } } });
  await prisma.user.deleteMany({ where: { id: { in: users } } });
  return { akun: users.length, siswa: siswaIds.length, kelas: kelasIds.length };
}

console.log('Menghapus data contoh lama ...');
const lama = await hapusDemo();
if (lama.akun) console.log(`  dihapus: ${lama.akun} akun, ${lama.siswa} siswa, ${lama.kelas} kelas`);
if (HAPUS_SAJA) { console.log('Selesai (hanya hapus).'); await prisma.$disconnect(); process.exit(0); }

// ------------------------------------------------------------------ data dasar
const peng = await ambilPengaturan();
const sekarang = waktuSekolah(peng.zonaWaktu), hariIni = sekarang.tanggal;
let ta = await prisma.tahunAjaran.findFirst({ where: { aktif: true } });
if (!ta) ta = await prisma.tahunAjaran.create({ data: { nama: '2026/2027', semester: 'GANJIL', mulai: tglDate('2026-07-13'), selesai: tglDate('2026-12-19'), aktif: true } });
const taMulai = ta.mulai.toISOString().slice(0, 10), taSelesai = ta.selesai.toISOString().slice(0, 10);
if (hariIni < taMulai || hariIni > taSelesai) console.warn(`PERINGATAN: hari ini (${hariIni}) di luar tahun ajaran aktif ${taMulai} s.d. ${taSelesai}; riwayat dan jadwal hari ini tidak akan tampil di dashboard.`);

const hash = await hashBaru(PASSWORD);
const akun = (username, nama, role, mustChangePassword = false) => prisma.user.create({ data: { username, nama, role, passwordHash: hash, mustChangePassword } });

// Mata pelajaran & guru (guru ke-i mengajar mapel ke-i; tiga guru pertama menjadi wali kelas)
const MAPEL = [['MTK', 'Matematika'], ['BIN', 'Bahasa Indonesia'], ['BIG', 'Bahasa Inggris'], ['INF', 'Informatika'], ['PJOK', 'PJOK'], ['PKN', 'Pendidikan Pancasila']];
const NAMA_GURU = ['Hj. Sitti Nurhaliza, S.Pd.', 'Andi Baso Mappiare, S.Pd.', 'Rina Marlina, S.Pd.', 'Muh. Arsyad, S.Kom.', 'Burhanuddin, S.Pd.', 'Fatmawati, S.Pd.'];
const mapel = [], guru = [];
for (let i = 0; i < 6; i++) {
  mapel.push(await prisma.mataPelajaran.create({ data: { kode: `DEMO-${MAPEL[i][0]}`, nama: MAPEL[i][1], jamPerMinggu: 3 } }));
  const u = await akun(`demo-g${i + 1}`, NAMA_GURU[i], 'GURU');
  guru.push(await prisma.guru.create({ data: { nip: `demo-g${i + 1}`, nama: NAMA_GURU[i], email: `guru${i + 1}@demo.sch.id`, userId: u.id }, include: { user: true } }));
}
await akun('demo-kepsek', 'Drs. H. Kamaruddin, M.Pd.', 'KEPSEK');

// Kelas & siswa (10 siswa per kelas dengan "watak" berbeda agar dashboard punya variasi)
const NAMA_KELAS = [['DEMO X-A', 'X'], ['DEMO X-B', 'X'], ['DEMO XI-A', 'XI']];
const L = ['Ahmad', 'Muh.', 'Andi', 'Fajar', 'Reza', 'Dimas', 'Yusuf', 'Alfian', 'Ilham', 'Rafli'];
const P = ['Siti', 'Nurul', 'Putri', 'Nadia', 'Indah', 'Fitriani', 'Anisa', 'Sri', 'Dian', 'Rahma'];
const B = ['Fauzi', 'Rizky', 'Pratama', 'Ramadhan', 'Maulana', 'Saputra', 'Hidayat', 'Nugraha', 'Syahputra', 'Akbar'];
// profil kehadiran per urutan siswa dalam kelas
const PROFIL = [
  { HADIR: 0.97, TERLAMBAT: 0.03 }, { HADIR: 0.97, TERLAMBAT: 0.03 }, { HADIR: 0.95, TERLAMBAT: 0.05 }, { HADIR: 0.95, TERLAMBAT: 0.05 },
  { HADIR: 0.85, TERLAMBAT: 0.10, ALPA: 0.05 }, { HADIR: 0.85, TERLAMBAT: 0.10, ALPA: 0.05 },
  { HADIR: 0.40, TERLAMBAT: 0.55, ALPA: 0.05 },   // sering terlambat -> "perlu perhatian"
  { HADIR: 0.55, TERLAMBAT: 0.05, ALPA: 0.40 },   // sering alpa -> persen rendah + alpa berulang
  { HADIR: 0.95, TERLAMBAT: 0.05 }, { HADIR: 0.95, TERLAMBAT: 0.05 }];
const kelas = [];
let n = 0;
for (let k = 0; k < 3; k++) {
  const JURUSAN = ['Pengembangan Perangkat Lunak dan Gim', 'Teknik Jaringan Komputer dan Telekomunikasi', 'Pengembangan Perangkat Lunak dan Gim'];
  const kl = await prisma.kelas.create({ data: { nama: NAMA_KELAS[k][0], tingkat: NAMA_KELAS[k][1], jurusan: JURUSAN[k], waliGuruId: guru[k].id, tahunAjaranId: ta.id } });
  const siswa = [];
  for (let i = 0; i < 10; i++, n++) {
    const nis = `demo-s${k + 1}${String(i + 1).padStart(2, '0')}`, jk = n % 2 === 0 ? 'L' : 'P';
    const nama = `${(jk === 'L' ? L : P)[(n >> 1) % 10]} ${B[(n * 7 + Math.floor(n / 10) * 3) % 10]}`;
    const u = await akun(nis, nama, 'SISWA');
    siswa.push(await prisma.siswa.create({ data: { nis, nama, jk, kelasId: kl.id, userId: u.id } }));
  }
  kelas.push({ ...kl, siswa });
}
// Satu siswa baru yang belum mengganti password awal -> untuk menguji respons 403 GANTI_PASSWORD
{
  const u = await akun('demo-baru', 'Siswa Baru (belum ganti password)', 'SISWA', true);
  await prisma.siswa.create({ data: { nis: 'demo-baru', nama: 'Siswa Baru (belum ganti password)', jk: 'L', kelasId: kelas[0].id, userId: u.id } });
}

// Jadwal mingguan Senin-Jumat, 3-4 mapel per hari per kelas; guru tidak pernah bentrok antar kelas
const jadwal = []; // { id, kelasIdx, hari, slot, mapelIdx, jamMulai, jamSelesai }
for (let k = 0; k < 3; k++) HARI.forEach((hari, d) => SLOT.slice(0, MAPEL_PER_HARI[d]).forEach(([mulai, selesai], s) => {
  const m = (d * 4 + s + k * 2) % 6; jadwal.push({ kelasIdx: k, hari, slot: s, mapelIdx: m, jamMulai: mulai, jamSelesai: selesai, ruang: `R.${k + 1}0${s + 1}` });
}));
for (const j of jadwal) j.id = (await prisma.jadwal.create({ data: { kelasId: kelas[j.kelasIdx].id, mapelId: mapel[j.mapelIdx].id, guruId: guru[j.mapelIdx].id, hari: j.hari, jamMulai: j.jamMulai, jamSelesai: j.jamSelesai, ruang: j.ruang } })).id;

// Hari libur: satu di masa lalu (hari kerja dalam jendela riwayat) dan Natal
const hariKe = s => tglDate(s).getUTCDay(); // 0 = Minggu
const tglMundur = n => tambahHari(hariIni, -n);
let liburLalu = tglMundur(10); while ([0, 6].includes(hariKe(liburLalu))) liburLalu = tambahHari(liburLalu, -1);
const libur = [[liburLalu, '[DEMO] Libur contoh (rapat guru)'], ['2026-12-25', '[DEMO] Hari Raya Natal']];
const tanggalLibur = new Set();
for (const [t, ket] of libur) {
  if (await prisma.hariLibur.findUnique({ where: { tanggal: tglDate(t) } })) { console.log(`  libur ${t} sudah ada, dilewati`); continue; }
  await prisma.hariLibur.create({ data: { tanggal: tglDate(t), keterangan: ket } }); tanggalLibur.add(t);
}
for (const h of await prisma.hariLibur.findMany({ select: { tanggal: true } })) tanggalLibur.add(h.tanggal.toISOString().slice(0, 10));

// ------------------------------------------------------------------ riwayat 3 minggu terakhir
const HARI_NAMA = { 1: 'SENIN', 2: 'SELASA', 3: 'RABU', 4: 'KAMIS', 5: 'JUMAT' };
const hariAjar = [];
const awal = tambahHari(hariIni, -HARI_MUNDUR);
for (let t = awal > taMulai ? awal : taMulai; t < hariIni && t <= taSelesai; t = tambahHari(t, 1)) {
  if (HARI_NAMA[hariKe(t)] && !tanggalLibur.has(t)) hariAjar.push(t);
}
const ke = i => hariAjar[Math.max(0, hariAjar.length - i)]; // i hari ajar dari belakang

// Pengajuan di masa lalu per kelas: siswa #9 SAKIT disetujui, #2 IZIN disetujui, #10 IZIN ditolak, #4 IZIN dibatalkan
const lampiranDemo = []; let nLamp = 0;
await fs.mkdir(dirUnggah(), { recursive: true });
const buatLampiran = async () => { const p = `demo-${Date.now()}-${++nLamp}.png`; await fs.writeFile(path.join(dirUnggah(), p), PNG); return { namaFile: 'surat-dokter.png', tipe: 'image/png', ukuran: PNG.length, path: p }; };
const waktu = (tgl, menit) => new Date(rentangUTC(tgl, peng.zonaWaktu)[0].getTime() + menit * 60000);
const override = new Map(); // `${siswaId}|${tanggal}` -> { status, sumber, catatan }
let jmlPengajuan = 0;
const SAKIT_ALASAN = ['Demam tinggi, disarankan istirahat oleh dokter', 'Sakit perut dan muntah sejak semalam', 'Flu berat dan batuk'];
for (let k = 0; k < 3 && hariAjar.length; k++) {
  const wali = guru[k].userId, s = kelas[k].siswa;
  const caps = [
    { siswa: s[8], jenis: 'SAKIT', status: 'DISETUJUI', tgl: ke(8), alasan: SAKIT_ALASAN[k], catatan: 'Semoga lekas sembuh.', lampiran: true },
    { siswa: s[1], jenis: 'IZIN', status: 'DISETUJUI', tgl: ke(6), alasan: 'Mengikuti lomba tingkat kota (surat tugas dari sekolah)', catatan: 'Izin disetujui, semoga sukses.', lampiran: true },
    { siswa: s[9], jenis: 'IZIN', status: 'DITOLAK', tgl: ke(5), alasan: 'Ada keperluan keluarga', catatan: 'Tidak ada surat orang tua. Silakan ajukan ulang dengan keterangan yang jelas.', lampiran: false },
    { siswa: s[3], jenis: 'IZIN', status: 'DIBATALKAN', tgl: ke(3), alasan: 'Mengurus dokumen di kelurahan', catatan: null, lampiran: false }];
  for (const c of caps) {
    await prisma.pengajuan.create({ data: { siswaId: c.siswa.id, jenis: c.jenis, tanggalMulai: tglDate(c.tgl), tanggalSelesai: tglDate(c.tgl), alasan: c.alasan, status: c.status, createdAt: waktu(c.tgl, 390),
      ...(['DISETUJUI', 'DITOLAK'].includes(c.status) && { diprosesOlehId: wali, catatanProses: c.catatan, diprosesPada: waktu(c.tgl, 480) }),
      ...(c.lampiran && { lampiran: { create: [await buatLampiran()] } }) } });
    jmlPengajuan++;
    if (c.status === 'DISETUJUI') override.set(`${c.siswa.id}|${c.tgl}`, { status: c.jenis, sumber: 'PENGAJUAN', catatan: 'Pengajuan disetujui' });
    if (c.status === 'DITOLAK') override.set(`${c.siswa.id}|${c.tgl}`, { status: 'ALPA', sumber: 'SISTEM', catatan: 'Tidak absen saat sesi ditutup' });
  }
}

// Sesi tertutup + kehadiran
const durasi = peng.durasiSesiMenit, tol = peng.toleransiMenit;
let jmlSesi = 0, jmlKehadiran = 0; const awalHari = new Map(); // status mapel pertama per siswa per tanggal
for (const tgl of hariAjar) {
  for (const j of jadwal.filter(x => x.hari === HARI_NAMA[hariKe(tgl)])) {
    const buka = waktu(tgl, keMenit(j.jamMulai));
    const s = await prisma.sesiAbsensi.create({ data: { jadwalId: j.id, tanggal: tglDate(tgl), status: 'DITUTUP', dibukaPada: buka, ditutupPada: new Date(buka.getTime() + durasi * 60000), qrToken: bacaToken() } });
    const data = [];
    kelas[j.kelasIdx].siswa.forEach((sw, i) => {
      const o = override.get(`${sw.id}|${tgl}`);
      // Aturan sekolah: TERLAMBAT hanya di mapel pertama hari itu. Mapel berikutnya: Hadir, atau Alpa (bolos) bila tidak absen.
      const kunci = `${sw.id}|${tgl}`, pertama = j.slot === 0;
      let dasar;
      if (pertama) { dasar = pilih(PROFIL[i]); awalHari.set(kunci, dasar); }
      else { const a = awalHari.get(kunci), pa = PROFIL[i].ALPA || 0; dasar = a === 'ALPA' ? (acak() < 0.7 ? 'ALPA' : 'HADIR') : (acak() < pa * 0.6 ? 'ALPA' : 'HADIR'); }
      let status = o?.status || dasar, sumber = o?.sumber || (status === 'ALPA' ? 'SISTEM' : 'QR'), catatan = o?.catatan || null, waktuAbsen = null;
      if (status === 'ALPA' && !o && acak() < 0.12) { status = 'HADIR'; sumber = 'MANUAL'; catatan = 'Siswa tanpa HP, ditandai hadir oleh guru'; }
      if (status === 'ALPA' && sumber === 'SISTEM') catatan = catatan || 'Tidak absen saat sesi ditutup';
      if (status === 'HADIR') waktuAbsen = new Date(buka.getTime() + antara(0, Math.min(tol, durasi - 1)) * 60000 + antara(0, 59) * 1000);
      if (status === 'TERLAMBAT') waktuAbsen = new Date(buka.getTime() + antara(Math.min(tol + 1, durasi - 1), durasi - 1) * 60000 + antara(0, 59) * 1000);
      data.push({ sesiId: s.id, siswaId: sw.id, status, sumber, catatan, waktuAbsen });
    });
    await prisma.kehadiran.createMany({ data }); jmlSesi++; jmlKehadiran += data.length;
  }
}

// Pengajuan hari ini yang menunggu diproses wali kelas (tampil di dashboard "pengajuan tertunda")
const hariIniDate = tglDate(hariIni);
const menunggu = [[kelas[0].siswa[5], 'SAKIT', 'Sakit kepala dan pusing, belum bisa masuk', true], [kelas[1].siswa[5], 'IZIN', 'Mengikuti lomba tingkat kota (surat menyusul)', false]];
for (const [sw, jenis, alasan, pakaiLampiran] of menunggu) {
  await prisma.pengajuan.create({ data: { siswaId: sw.id, jenis, tanggalMulai: hariIniDate, tanggalSelesai: hariIniDate, alasan, ...(pakaiLampiran && { lampiran: { create: [await buatLampiran()] } }) } });
  jmlPengajuan++;
}

// ------------------------------------------------------------------ ringkasan
console.log(`\nData contoh siap (zona waktu ${peng.zonaWaktu}, hari ini ${hariIni}):`);
console.log(`  3 kelas, 6 guru, 1 kepala sekolah, 31 siswa, 6 mapel, ${jadwal.length} jadwal mingguan (Senin-Jumat)`);
console.log(`  ${jmlSesi} sesi tertutup (${hariAjar[0] || '-'} s.d. ${hariAjar[hariAjar.length - 1] || '-'}) dengan ${jmlKehadiran} catatan kehadiran`);
console.log(`  ${jmlPengajuan} pengajuan (disetujui, ditolak, dibatalkan, dan 2 yang masih menunggu hari ini), ${libur.length} hari libur`);
console.log('  Sesi untuk HARI INI sengaja belum dibuat: buka lewat POST /api/sesi/buka untuk mencoba alur absen.\n');
console.log(`Akun contoh (password semua akun: ${PASSWORD}, kecuali admin dari seed biasa):`);
console.table([
  { peran: 'KEPSEK', username: 'demo-kepsek', catatan: 'hanya baca' },
  ...guru.map((g, i) => ({ peran: 'GURU', username: g.nip, catatan: `${MAPEL[i][1]}${i < 3 ? `, wali ${kelas[i].nama}` : ', pengampu'}` })),
  ...kelas.map((k, i) => ({ peran: 'SISWA', username: k.siswa[0].nis, catatan: `${k.nama}, siswa rajin` })),
  { peran: 'SISWA', username: kelas[0].siswa[6].nis, catatan: 'sering terlambat' },
  { peran: 'SISWA', username: kelas[0].siswa[7].nis, catatan: 'sering alpa (persen rendah)' },
  { peran: 'SISWA', username: 'demo-baru', catatan: 'belum ganti password -> 403 GANTI_PASSWORD' }]);
await prisma.$disconnect();