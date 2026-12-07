// Data contoh untuk pengembangan & uji tampilan (dashboard, rekap, pengajuan tidak lagi kosong).
//
//   npm run db:seed-demo     -> isi data contoh (aman dijalankan berulang: data contoh lama dihapus dulu, tanggal dibuat ulang relatif terhadap hari ini)
//   npm run db:hapus-demo    -> hapus semua data contoh saja
//
// Isi data contoh: 4 jurusan (MPLB, AKL, RPL, PS) x kelas X/XI/XII = 31 rombel, 71 guru, 1.011 siswa (364 L, 647 P).
// Hanya menyentuh data berawalan "demo" / "DEMO" / "[DEMO]" (kelas contoh dikenali dari siswanya yang ber-NIS "demo-"). Data asli tidak disentuh.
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
  const kelasIds = (await prisma.kelas.findMany({ where: { OR: [{ nama: { startsWith: 'DEMO ' } }, { siswa: { some: { nis: { startsWith: 'demo-' } } } }] }, select: { id: true } })).map(k => k.id);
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

// ------------------------------------------------------------------ jurusan, kelas, mapel, guru
const JURUSAN = [
  { kode: 'MPLB', nama: 'Manajemen Perkantoran dan Layanan Bisnis', lakiPersen: 0.30, rombel: { X: 3, XI: 3, XII: 2 }, guru: 6, gelar: ['S.E.', 'S.Pd.', 'S.Pd.'] },
  { kode: 'AKL', nama: 'Akuntansi dan Keuangan Lembaga', lakiPersen: 0.28, rombel: { X: 3, XI: 2, XII: 3 }, guru: 6, gelar: ['S.E.', 'S.Ak.', 'S.Pd.'] },
  { kode: 'RPL', nama: 'Rekayasa Perangkat Lunak', lakiPersen: 0.55, rombel: { X: 3, XI: 3, XII: 3 }, guru: 7, gelar: ['S.Kom.', 'S.T.', 'S.Pd.'] },
  { kode: 'PS', nama: 'Pekerjaan Sosial', lakiPersen: 0.27, rombel: { X: 2, XI: 2, XII: 2 }, guru: 5, gelar: ['S.Sos.', 'S.Pd.', 'S.Psi.'] }];
const TINGKAT = ['X', 'XI', 'XII'];
const TARGET = { guru: 71, laki: 364, perempuan: 647 }; // 31 rombel -> rata-rata 32-33 siswa per kelas

// kode -> [nama, jumlah guru, gelar]; kuota = jumlah pertemuan (sesi 90 menit) per minggu, total 17 per kelas
const MAPEL_UMUM = [['PA', 'Pendidikan Agama', 4, ['S.Ag.', 'S.Pd.I.']], ['PPKN', 'PPKn', 4, ['S.Pd.']], ['MTK', 'Matematika', 8, ['S.Pd.', 'S.Si.']],
  ['SEJ', 'Sejarah', 3, ['S.Pd.']], ['BIN', 'Bahasa Indonesia', 7, ['S.Pd.']], ['BIG', 'Bahasa Inggris', 7, ['S.Pd.']], ['PJOK', 'PJOK', 4, ['S.Pd.']],
  ['SBD', 'Seni Budaya', 3, ['S.Sn.', 'S.Pd.']], ['INF', 'Informatika', 4, ['S.Kom.', 'S.Pd.']], ['IPAS', 'IPAS', 3, ['S.Pd.', 'S.Si.']]];
const KUOTA = {
  X: { PA: 1, PPKN: 1, BIN: 2, MTK: 2, BIG: 2, PJOK: 1, SEJ: 1, SBD: 1, INF: 1, IPAS: 1, PK: 4 },
  XI: { PA: 1, PPKN: 1, BIN: 2, MTK: 2, BIG: 2, PJOK: 1, SEJ: 1, PK: 7 },
  XII: { PA: 1, PPKN: 1, BIN: 2, MTK: 2, BIG: 2, PJOK: 1, PK: 8 } };

const mapelData = [
  ...MAPEL_UMUM.map(([kode, nama]) => ({ kode, nama, kelompok: 'UMUM', jam: Math.max(...TINGKAT.map(t => KUOTA[t][kode] || 0)) * 2 })),
  ...JURUSAN.map(j => ({ kode: `PK-${j.kode}`, nama: `Program Keahlian ${j.kode}`, kelompok: 'KEJURUAN', jam: 16 }))];
const mapel = {}; // kode -> record
for (const m of mapelData) mapel[m.kode] = await prisma.mataPelajaran.create({ data: { kode: `DEMO-${m.kode}`, nama: m.nama, jamPerMinggu: m.jam, kelompok: m.kelompok } });

// nama orang (campuran Bugis-Makassar & umum); dijamin unik
const NL = ['Ahmad', 'Muh.', 'Andi', 'Fajar', 'Reza', 'Dimas', 'Yusuf', 'Alfian', 'Ilham', 'Rafli', 'Arif', 'Rahmat', 'Hasan', 'Rizal', 'Asrul', 'Irfan', 'Fikri', 'Zulkifli', 'Syamsul', 'Basri', 'Ridwan', 'Amir', 'Hendra', 'Taufik', 'Wahyu', 'Bayu', 'Dedi', 'Gilang', 'Farhan', 'Naufal', 'Aldi', 'Ikbal', 'Sulaiman', 'Kurniawan', 'Ardiansyah', 'Firman', 'Haerul', 'Imran', 'Jufri', 'Nasrullah', 'Rustam', 'Saharuddin', 'Tahir', 'Usman', 'Wawan', 'Yusril'];
const NP = ['Siti', 'Nurul', 'Putri', 'Nadia', 'Indah', 'Fitriani', 'Anisa', 'Sri', 'Dian', 'Rahma', 'Aisyah', 'Aulia', 'Dewi', 'Eka', 'Fatimah', 'Hasnah', 'Intan', 'Jihan', 'Kartika', 'Lestari', 'Mawar', 'Nabila', 'Novi', 'Rani', 'Salsabila', 'Sarah', 'Tiara', 'Vina', 'Wulan', 'Yuliana', 'Zahra', 'Annisa', 'Ayu', 'Cahaya', 'Dinda', 'Hajrah', 'Marwah', 'Nurhalisa', 'Rosmiati', 'Sartika', 'Sunarti', 'Tenri', 'Uswatun', 'Windi', 'Yuyun', 'Zulaikha'];
const NB = ['Fauzi', 'Rizky', 'Pratama', 'Ramadhan', 'Maulana', 'Saputra', 'Hidayat', 'Nugraha', 'Syahputra', 'Akbar', 'Ilyas', 'Rahim', 'Amiruddin', 'Mansur', 'Latif', 'Said', 'Nasir', 'Hamid', 'Bakri', 'Syam', 'Wijaya', 'Kusuma', 'Lestari', 'Putra', 'Rahman', 'Salim', 'Hakim', 'Aziz', 'Karim', 'Mahmud', 'Anwar', 'Basir', 'Darwis', 'Hamzah', 'Jamal', 'Kadir', 'Lukman', 'Mustafa', 'Natsir', 'Rasyid', 'Sudirman', 'Tamrin', 'Usman', 'Yahya', 'Zainal', 'Burhan'];
const dipakaiNama = new Set();
const namaUnik = (jk) => { for (let c = 0; c < 5000; c++) { const d = (jk === 'L' ? NL : NP)[antara(0, (jk === 'L' ? NL : NP).length - 1)], b = NB[antara(0, NB.length - 1)], n = `${d} ${b}`; if (!dipakaiNama.has(n)) { dipakaiNama.add(n); return n; } } throw new Error('Nama habis'); };

// Guru: urut per mapel; guru pertama (demo-g1) = Pendidikan Agama
const guruData = []; // { kode mapel, nama, nip }
{
  const susun = [...MAPEL_UMUM.map(([kode, , jml, gelar]) => ({ kode, jml, gelar })), ...JURUSAN.map(j => ({ kode: `PK-${j.kode}`, jml: j.guru, gelar: j.gelar }))];
  let no = 0;
  for (const m of susun) for (let i = 0; i < m.jml; i++, no++) {
    const jk = acak() < 0.55 ? 'P' : 'L', gelar = m.gelar[antara(0, m.gelar.length - 1)] + (acak() < 0.15 ? ', M.Pd.' : '');
    const nama = no === 0 ? 'Hj. Sitti Nurhaliza, S.Ag.' : `${jk === 'P' && acak() < 0.25 ? 'Hj. ' : ''}${namaUnik(jk)}, ${gelar}`;
    guruData.push({ kode: m.kode, nama, nip: `demo-g${no + 1}` });
  }
  if (guruData.length !== TARGET.guru) throw new Error(`Jumlah guru ${guruData.length}, seharusnya ${TARGET.guru}`);
}

// Akun: dibuat sekaligus (satu hash dipakai bersama) lalu id-nya dipetakan
const akunBaru = [{ username: 'demo-kepsek', nama: 'Drs. H. Kamaruddin, M.Pd.', role: 'KEPSEK', passwordHash: hash, mustChangePassword: false }];
for (const g of guruData) akunBaru.push({ username: g.nip, nama: g.nama, role: 'GURU', passwordHash: hash, mustChangePassword: false });
await prisma.user.createMany({ data: akunBaru });
const idUser = async () => new Map((await prisma.user.findMany({ where: { username: { startsWith: 'demo-' } }, select: { id: true, username: true } })).map(u => [u.username, u.id]));
let uid = await idUser();
await prisma.guru.createMany({ data: guruData.map((g, i) => ({ nip: g.nip, nama: g.nama, email: `guru${i + 1}@demo.sch.id`, userId: uid.get(g.nip) })) });
const guruRec = await prisma.guru.findMany({ where: { nip: { startsWith: 'demo-' } } });
const guru = guruData.map(g => ({ ...g, ...guruRec.find(r => r.nip === g.nip) })); // id, userId, nip, nama, kode

// Rombel: 31 kelas, urut tingkat -> jurusan -> nomor. Ukuran 32/33 dengan sedikit variasi (30-35).
const rombel = [];
for (const t of TINGKAT) for (const j of JURUSAN) for (let no = 1; no <= j.rombel[t]; no++) rombel.push({ tingkat: t, jur: j, nama: `${t} ${j.kode} ${no}` });
if (rombel.length !== 31) throw new Error(`Jumlah rombel ${rombel.length}, seharusnya 31`);
const TOTAL_SISWA = TARGET.laki + TARGET.perempuan;
const ukuran = rombel.map((_, i) => (i < TOTAL_SISWA - 32 * rombel.length ? 33 : 32));
for (let p = 0; p < 6; p++) { const a = antara(0, 30), b = antara(0, 30); if (a !== b && ukuran[a] <= 33 && ukuran[b] >= 31) { ukuran[a] += 2; ukuran[b] -= 2; } }
// jumlah laki-laki per kelas menurut jurusan, lalu disesuaikan agar totalnya persis
const laki = rombel.map((r, i) => Math.round(ukuran[i] * r.jur.lakiPersen));
for (let i = 0, guard = 0; laki.reduce((x, y) => x + y, 0) !== TARGET.laki && guard < 5000; i = (i + 1) % rombel.length, guard++) {
  const kurang = laki.reduce((x, y) => x + y, 0) < TARGET.laki;
  if (kurang && rombel[i].jur.kode === 'RPL' && laki[i] < ukuran[i] - 8) laki[i]++;
  else if (!kurang && rombel[i].jur.kode !== 'RPL' && laki[i] > 6) laki[i]--;
  else if (!kurang && laki[i] > 6) laki[i]--;
}
if (laki.reduce((x, y) => x + y, 0) !== TARGET.laki) throw new Error('Gagal menyesuaikan jumlah siswa laki-laki');

// Guru tetap per (kelas, mapel): dibagi rata menurut beban; wali kelas = 31 guru berbeda
const kuotaKelas = rombel.map(r => { const o = {}; for (const [k, n] of Object.entries(KUOTA[r.tingkat])) o[k === 'PK' ? `PK-${r.jur.kode}` : k] = n; return o; });
const beban = new Map(guru.map(g => [g.id, 0]));
const guruTetap = rombel.map(() => ({}));
for (const kode of Object.keys(mapel).filter(k => !k.startsWith('PK-'))) {
  const pool = guru.filter(g => g.kode === kode);
  rombel.map((_, i) => i).filter(i => kuotaKelas[i][kode]).sort((x, y) => kuotaKelas[y][kode] - kuotaKelas[x][kode] || x - y).forEach(i => {
    const g = pool.reduce((m, c) => (beban.get(c.id) < beban.get(m.id) ? c : m), pool[0]);
    guruTetap[i][kode] = g.id; beban.set(g.id, beban.get(g.id) + kuotaKelas[i][kode]);
  });
}
const kelas = [];
for (let i = 0; i < rombel.length; i++) {
  const wali = guru[Math.floor(i * guru.length / rombel.length)];
  const kl = await prisma.kelas.create({ data: { nama: rombel[i].nama, tingkat: rombel[i].tingkat, jurusan: rombel[i].jur.nama, waliGuruId: wali.id, tahunAjaranId: ta.id } });
  kelas.push({ ...kl, jur: rombel[i].jur.kode, wali, siswa: [] });
}

// Siswa: 1.011 orang. Setiap siswa punya "watak" kehadiran (sebagian besar rajin, sebagian kecil perlu perhatian)
const PROFIL = {
  rajin: { HADIR: 0.97, TERLAMBAT: 0.03 }, baik: { HADIR: 0.95, TERLAMBAT: 0.05 }, sedang: { HADIR: 0.85, TERLAMBAT: 0.10, ALPA: 0.05 },
  terlambat: { HADIR: 0.40, TERLAMBAT: 0.55, ALPA: 0.05 }, alpa: { HADIR: 0.55, TERLAMBAT: 0.05, ALPA: 0.40 } };
const wataK = () => { const r = acak(); return r < 0.60 ? 'rajin' : r < 0.84 ? 'baik' : r < 0.92 ? 'sedang' : r < 0.96 ? 'terlambat' : 'alpa'; };
const siswaBaru = [], akunSiswa = [];
for (let k = 0; k < kelas.length; k++) {
  const jkList = Array.from({ length: ukuran[k] }, (_, i) => (i < laki[k] ? 'L' : 'P')).sort(() => acak() - 0.5);
  for (let i = 0; i < ukuran[k]; i++) {
    let nis = `demo-s${(k + 1) * 100 + i + 1}`, nama = namaUnik(jkList[i]), watak = i === 0 ? 'rajin' : wataK(), mustChange = false;
    if (k === 0 && i === 6) watak = 'terlambat'; if (k === 0 && i === 7) watak = 'alpa';
    if (k === 0 && i === ukuran[0] - 1) { nis = 'demo-baru'; watak = 'rajin'; mustChange = true; } // belum ganti password awal -> untuk menguji respons 403 GANTI_PASSWORD
    siswaBaru.push({ nis, nama, jk: jkList[i], kelasIdx: k, watak });
    akunSiswa.push({ username: nis, nama, role: 'SISWA', passwordHash: hash, mustChangePassword: mustChange });
  }
}
await prisma.user.createMany({ data: akunSiswa });
uid = await idUser();
await prisma.siswa.createMany({ data: siswaBaru.map(s => ({ nis: s.nis, nama: s.nama, jk: s.jk, kelasId: kelas[s.kelasIdx].id, userId: uid.get(s.nis) })) });
const sisRec = new Map((await prisma.siswa.findMany({ where: { nis: { startsWith: 'demo-' } }, select: { id: true, nis: true } })).map(s => [s.nis, s.id]));
for (const s of siswaBaru) kelas[s.kelasIdx].siswa.push({ id: sisRec.get(s.nis), nis: s.nis, nama: s.nama, jk: s.jk, watak: s.watak });

// Jadwal mingguan Senin-Jumat: 17 sesi per kelas (4,3,4,3,3 per hari). Disusun per slot waktu; guru tidak pernah bentrok antar kelas.
const SLOTW = [];
HARI.forEach((hari, d) => SLOT.slice(0, MAPEL_PER_HARI[d]).forEach(([mulai, selesai], s) => SLOTW.push({ hari, d, s, mulai, selesai })));
const acakUrut = arr => arr.map(v => [acak(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
// Susun jadwal: tiap pertemuan (kelas, mapel, guru) = satu sisi pada graf kelas-guru. Selama tiap guru mengajar paling banyak 17 pertemuan
// per minggu, graf ini selalu bisa diwarnai dengan 17 warna (= 17 slot) tanpa ada kelas atau guru yang bentrok (teorema Konig).
function susunJadwal() {
  const NC = SLOTW.length, idxGuru = new Map(guru.map((g, i) => [g.id, i])), sisi = [], muat = guru.map(() => 0);
  kelas.forEach((_, c) => {
    for (const [kode, n] of Object.entries(kuotaKelas[c])) for (let i = 0; i < n; i++) {
      let gi;
      if (kode.startsWith('PK-')) { // Program Keahlian: diampu bergantian oleh guru jurusan (yang paling sedikit mengajar, bergantian antar pertemuan)
        const pakai = k => sisi.filter(e => e.c === c && e.gi === k).length;
        gi = guru.map((g, k) => k).filter(k => guru[k].kode === kode).reduce((m, k) => (muat[k] < muat[m] || (muat[k] === muat[m] && pakai(k) < pakai(m)) ? k : m));
      } else gi = idxGuru.get(guruTetap[c][kode]);
      muat[gi]++; sisi.push({ c, gi, kode });
    }
  });
  if (Math.max(...muat) > NC) throw new Error(`Ada guru dengan ${Math.max(...muat)} pertemuan per minggu (maksimal ${NC})`);
  const wK = kelas.map(() => new Array(NC).fill(-1)), wG = guru.map(() => new Array(NC).fill(-1));
  sisi.forEach((e, id) => {
    const a = wK[e.c].indexOf(-1), b = wG[e.gi].indexOf(-1);
    if (wG[e.gi][a] !== -1) { // warna a terpakai di sisi guru: balik jalur bergantian a/b mulai dari guru supaya a bebas
      const jalur = []; let sisiKini = wG[e.gi][a], warna = a, sisiGuru = true, node = e.gi;
      while (sisiKini !== -1) {
        jalur.push(sisiKini); const x = sisi[sisiKini]; node = sisiGuru ? x.c : x.gi; sisiGuru = !sisiGuru; warna = warna === a ? b : a;
        sisiKini = sisiGuru ? wG[node][warna] : wK[node][warna];
      }
      for (const j of jalur) { wK[sisi[j].c][sisi[j].w] = -1; wG[sisi[j].gi][sisi[j].w] = -1; }
      for (const j of jalur) { sisi[j].w = sisi[j].w === a ? b : a; wK[sisi[j].c][sisi[j].w] = j; wG[sisi[j].gi][sisi[j].w] = j; }
    }
    e.w = a; wK[e.c][a] = id; wG[e.gi][a] = id;
  });
  // Warna -> slot: dicoba banyak urutan, dipilih yang paling jarang mengulang mapel yang sama dalam sehari untuk satu kelas
  let terbaik = null, nilaiTerbaik = 1e9;
  for (let coba = 0; coba < 400; coba++) {
    const perm = acakUrut(Array.from({ length: NC }, (_, i) => i)); let ulang = 0; const lihat = new Set();
    for (const e of sisi) { const k = `${e.c}|${SLOTW[perm[e.w]].d}|${e.kode}`; if (!e.kode.startsWith('PK-') && lihat.has(k)) ulang++; lihat.add(k); }
    if (ulang < nilaiTerbaik) { nilaiTerbaik = ulang; terbaik = perm; if (!ulang) break; }
  }
  return sisi.map(e => { const w = SLOTW[terbaik[e.w]]; return { kelasIdx: e.c, hari: w.hari, slot: w.s, kode: e.kode, guruId: guru[e.gi].id, jamMulai: w.mulai, jamSelesai: w.selesai }; });
}
const jadwal = susunJadwal();
await prisma.jadwal.createMany({ data: jadwal.map(j => ({ kelasId: kelas[j.kelasIdx].id, mapelId: mapel[j.kode].id, guruId: j.guruId, hari: j.hari, jamMulai: j.jamMulai, jamSelesai: j.jamSelesai, ruang: `R.${101 + j.kelasIdx}` })) });
const jadwalDb = await prisma.jadwal.findMany({ where: { kelasId: { in: kelas.map(k => k.id) } }, select: { id: true, kelasId: true, hari: true, jamMulai: true } });
const idJadwal = new Map(jadwalDb.map(j => [`${j.kelasId}|${j.hari}|${j.jamMulai}`, j.id]));
for (const j of jadwal) j.id = idJadwal.get(`${kelas[j.kelasIdx].id}|${j.hari}|${j.jamMulai}`);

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
for (let k = 0; k < kelas.length && hariAjar.length; k++) {
  const wali = kelas[k].wali.userId, s = kelas[k].siswa;
  const caps = [
    { siswa: s[8], jenis: 'SAKIT', status: 'DISETUJUI', tgl: ke(8), alasan: SAKIT_ALASAN[k % SAKIT_ALASAN.length], catatan: 'Semoga lekas sembuh.', lampiran: true },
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
      if (pertama) { dasar = pilih(PROFIL[sw.watak]); awalHari.set(kunci, dasar); }
      else { const a = awalHari.get(kunci), pa = PROFIL[sw.watak].ALPA || 0; dasar = a === 'ALPA' ? (acak() < 0.7 ? 'ALPA' : 'HADIR') : (acak() < pa * 0.6 ? 'ALPA' : 'HADIR'); }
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
const menunggu = [[kelas[0].siswa[5], 'SAKIT', 'Sakit kepala dan pusing, belum bisa masuk', true], [kelas[1].siswa[5], 'IZIN', 'Mengikuti lomba tingkat kota (surat menyusul)', false],
  [kelas[4].siswa[5], 'SAKIT', 'Demam sejak semalam', true], [kelas[8].siswa[5], 'IZIN', 'Menghadiri acara keluarga di luar kota', false], [kelas[13].siswa[5], 'SAKIT', 'Sakit gigi dan harus ke dokter', true]];
for (const [sw, jenis, alasan, pakaiLampiran] of menunggu) {
  await prisma.pengajuan.create({ data: { siswaId: sw.id, jenis, tanggalMulai: hariIniDate, tanggalSelesai: hariIniDate, alasan, ...(pakaiLampiran && { lampiran: { create: [await buatLampiran()] } }) } });
  jmlPengajuan++;
}

// ------------------------------------------------------------------ ringkasan
const jmlSiswa = kelas.reduce((x, k) => x + k.siswa.length, 0), jmlL = kelas.reduce((x, k) => x + k.siswa.filter(s => s.jk === 'L').length, 0);
console.log(`\nData contoh siap (zona waktu ${peng.zonaWaktu}, hari ini ${hariIni}):`);
console.log(`  ${kelas.length} kelas (4 jurusan x X/XI/XII), ${guru.length} guru, 1 kepala sekolah, ${jmlSiswa} siswa (${jmlL} laki-laki, ${jmlSiswa - jmlL} perempuan), ${Object.keys(mapel).length} mapel, ${jadwal.length} jadwal mingguan (Senin-Jumat)`);
console.log(`  ${jmlSesi} sesi tertutup (${hariAjar[0] || '-'} s.d. ${hariAjar[hariAjar.length - 1] || '-'}) dengan ${jmlKehadiran} catatan kehadiran`);
console.log(`  ${jmlPengajuan} pengajuan (disetujui, ditolak, dibatalkan, dan ${menunggu.length} yang masih menunggu hari ini), ${libur.length} hari libur`);
console.log('  Sesi untuk HARI INI sengaja belum dibuat: buka lewat POST /api/sesi/buka untuk mencoba alur absen.\n');
console.table(kelas.map(k => ({ kelas: k.nama, siswa: k.siswa.length, L: k.siswa.filter(s => s.jk === 'L').length, P: k.siswa.filter(s => s.jk === 'P').length, wali: k.wali.nama })));
console.log(`Akun contoh (password semua akun: ${PASSWORD}, kecuali admin dari seed biasa):`);
console.table([
  { peran: 'KEPSEK', username: 'demo-kepsek', catatan: 'hanya baca' },
  { peran: 'GURU', username: 'demo-g1', catatan: `${guru[0].nama}, wali ${kelas[0].nama}` },
  { peran: 'GURU', username: 'demo-g2', catatan: `guru ${mapel[guru[1].kode].nama}` },
  ...['MPLB', 'AKL', 'RPL', 'PS'].map(j => { const k = kelas.find(x => x.jur === j); return { peran: 'SISWA', username: k.siswa[0].nis, catatan: `${k.nama}, siswa rajin` }; }),
  { peran: 'SISWA', username: kelas[0].siswa[6].nis, catatan: 'sering terlambat' },
  { peran: 'SISWA', username: kelas[0].siswa[7].nis, catatan: 'sering alpa (persen rendah)' },
  { peran: 'SISWA', username: 'demo-baru', catatan: 'belum ganti password -> 403 GANTI_PASSWORD' }]);
await prisma.$disconnect();