import { Router } from 'express';
import { prisma } from '../db.js';
import { wrap, parse, HttpError } from '../lib/http.js';
import { catat } from '../lib/audit.js';
import { crud } from '../lib/crud.js';
import { auth, roles } from '../middleware/auth.js';
import { hashAwal, sandiAcak } from '../lib/sandi.js';
import { lingkup } from '../lib/akses.js';

export const master = Router();
const HARI = 'e:SENIN|SELASA|RABU|KAMIS|JUMAT|SABTU';
const akun = async (tx, username, nama, role) => {
  const passwordAwal = sandiAcak();
  return { userId: (await tx.user.create({ data: { username, nama, role, passwordHash: await hashAwal(passwordAwal), mustChangePassword: true } })).id, passwordAwal };
};
/** Hapus akun milik siswa/guru. Bila akun itu punya jejak di log audit, akun hanya dinonaktifkan (agar nama pelaku di log tidak hilang)
 *  dan username dilepas supaya NIS/NIP yang sama dapat didaftarkan lagi. */
async function hapusAkun(row, tx) {
  if (!row.userId) return;
  const u = await tx.user.findUnique({ where: { id: row.userId }, select: { username: true } });
  if (!u) return;
  if (await tx.logAudit.count({ where: { userId: row.userId } })) {
    await tx.user.update({ where: { id: row.userId }, data: { aktif: false, username: `dihapus-${row.userId}-${u.username}`, tokenVersion: { increment: 1 } } });
  } else await tx.user.delete({ where: { id: row.userId } });
}
/** GURU hanya boleh membaca siswa pada kelas perwalian/ajarnya (PRD: wali kelas tidak dapat mengakses kelas lain). */
const siswaBolehDibaca = async req => {
  if (req.user.role !== 'GURU') return null;
  const a = await lingkup(req.user);
  return { kelasId: { in: [...new Set([...a.wali, ...a.pengampu])] } };
};

/** Jaga akun login tetap sama dengan data siswa/guru. Akun dinonaktifkan atau siswa dipindah kelas -> token login lama dicabut (PRD). */
async function sinkronAkun(before, row, tx, { kunci, pindah }) {
  if (!row.userId) return;
  const data = {};
  if (row.nama !== before.nama) data.nama = row.nama;
  if (row[kunci] !== before[kunci]) data.username = row[kunci];
  if (row.aktif !== before.aktif) data.aktif = row.aktif;
  if ((before.aktif && !row.aktif) || pindah) data.tokenVersion = { increment: 1 };
  if (Object.keys(data).length) await tx.user.update({ where: { id: row.userId }, data });
}
/** Guru diganti sebagai wali / dipindah ke kelas lain -> token login guru terkait dicabut. */
const cabutTokenGuru = (tx, ids) => ids.length
  ? tx.user.updateMany({ where: { guru: { is: { id: { in: ids } } } }, data: { tokenVersion: { increment: 1 } } }) : null;

// Akun siswa/guru dibuat otomatis: username = NIS/NIP, password awal ACAK (dikirim sekali di respons POST sebagai `passwordAwal`), wajib diganti saat login pertama.
const namaTahunAjaranValid = n => /^\d{4}\/\d{4}$/.test(n) && +n.slice(5) === +n.slice(0, 4) + 1;
/** Periode tidak boleh tumpang tindih dengan periode lain, dan hanya satu periode yang boleh aktif (yang lama otomatis dinonaktifkan). Dipanggil di dalam transaksi. */
async function periodeValid(d, tx, selfId) {
  const lain = selfId ? { id: { not: selfId } } : {};
  const bentrok = await tx.tahunAjaran.findFirst({ where: { ...lain, mulai: { lte: d.selesai }, selesai: { gte: d.mulai } } });
  if (bentrok) throw new HttpError(400, 'Data tidak valid', { mulai: `bentrok dengan ${bentrok.nama} ${bentrok.semester === 'GANJIL' ? 'Ganjil' : 'Genap'} (${bentrok.mulai.toISOString().slice(0, 10)} s/d ${bentrok.selesai.toISOString().slice(0, 10)})` });
  if (d.aktif) await tx.tahunAjaran.updateMany({ where: { ...lain, aktif: true }, data: { aktif: false } });
}
/** Ringkasan isi tiap tahun ajaran: nama kelas, jumlah siswa aktif, dan jumlah jadwal. Didaftarkan sebelum CRUD agar tidak dibaca sebagai :id. */
master.get('/tahun-ajaran/ringkasan', auth, roles('ADMIN'), wrap(async (req, res) => {
  const [kelas, siswa, jadwal, periode] = await Promise.all([
    prisma.kelas.findMany({ select: { id: true, nama: true, tahunAjaranId: true }, orderBy: { nama: 'asc' } }),
    prisma.siswa.groupBy({ by: ['kelasId'], where: { aktif: true, kelasId: { not: null } }, _count: { _all: true } }),
    prisma.jadwal.groupBy({ by: ['kelasId'], _count: { _all: true } }),
    prisma.tahunAjaran.findMany({ select: { id: true } }),
  ]);
  const sis = new Map(siswa.map(x => [x.kelasId, x._count._all])), jad = new Map(jadwal.map(x => [x.kelasId, x._count._all]));
  res.json(periode.map(t => { const k = kelas.filter(x => x.tahunAjaranId === t.id);
    return { id: t.id, kelas: k.map(x => x.nama), siswa: k.reduce((n, x) => n + (sis.get(x.id) || 0), 0), jadwal: k.reduce((n, x) => n + (jad.get(x.id) || 0), 0) }; }));
}));
/** Salin kelas dari periode lain ke periode ini. Kelas yang namanya sudah ada di periode ini dilewati.
 *  Opsi: pindahkan siswa aktif ke kelas baru, dan/atau salin jadwal pelajarannya. Semuanya dalam satu transaksi. */
master.post('/tahun-ajaran/:id/salin-kelas', auth, roles('ADMIN'), wrap(async (req, res) => {
  const id = Number(req.params.id), dariId = Number(req.body?.dariId), pindahSiswa = req.body?.siswa === true, salinJadwal = req.body?.jadwal === true;
  if (!Number.isInteger(id) || !Number.isInteger(dariId)) throw new HttpError(400, 'Data tidak valid', { dariId: 'wajib diisi' });
  if (id === dariId) throw new HttpError(400, 'Data tidak valid', { dariId: 'tidak boleh sama dengan periode tujuan' });
  const [tujuan, asal] = await Promise.all([prisma.tahunAjaran.findUnique({ where: { id } }), prisma.tahunAjaran.findUnique({ where: { id: dariId } })]);
  if (!tujuan || !asal) throw new HttpError(404, 'Tahun ajaran tidak ditemukan');
  const hasil = await prisma.$transaction(async tx => {
    const sumber = await tx.kelas.findMany({ where: { tahunAjaranId: dariId }, orderBy: { nama: 'asc' } });
    if (!sumber.length) throw new HttpError(400, 'Periode asal tidak punya kelas untuk disalin');
    const ada = new Map((await tx.kelas.findMany({ where: { tahunAjaranId: id } })).map(k => [k.nama, k.id]));
    const r = { kelasDibuat: 0, kelasDilewati: 0, siswaDipindah: 0, jadwalDisalin: 0 }, peta = new Map();
    for (const k of sumber) {
      if (ada.has(k.nama)) { r.kelasDilewati++; peta.set(k.id, ada.get(k.nama)); continue; }
      const baru = await tx.kelas.create({ data: { nama: k.nama, tingkat: k.tingkat, jurusan: k.jurusan, waliGuruId: k.waliGuruId, tahunAjaranId: id } });
      r.kelasDibuat++; peta.set(k.id, baru.id);
      if (salinJadwal) {
        const js = await tx.jadwal.findMany({ where: { kelasId: k.id } });
        if (js.length) { await tx.jadwal.createMany({ data: js.map(j => ({ kelasId: baru.id, mapelId: j.mapelId, guruId: j.guruId, hari: j.hari, jamMulai: j.jamMulai, jamSelesai: j.jamSelesai, ruang: j.ruang })) }); r.jadwalDisalin += js.length; }
      }
    }
    if (pindahSiswa) for (const [lama, baru] of peta) {
      const sis = await tx.siswa.findMany({ where: { kelasId: lama, aktif: true }, select: { id: true, userId: true } });
      if (!sis.length) continue;
      await tx.siswa.updateMany({ where: { id: { in: sis.map(s => s.id) } }, data: { kelasId: baru } });
      await tx.user.updateMany({ where: { id: { in: sis.map(s => s.userId).filter(Boolean) } }, data: { tokenVersion: { increment: 1 } } }); // pindah kelas -> login lama dicabut
      r.siswaDipindah += sis.length;
    }
    await catat(tx, req.user.id, 'CREATE', 'SalinKelas', id, { dariId }, { ...r, siswa: pindahSiswa, jadwal: salinJadwal });
    return r;
  });
  res.json(hasil);
}));
/** Kelas: nama unik per tahun ajaran, dan satu guru hanya menjadi wali satu kelas pada tahun ajaran yang sama. */
async function kelasValid(d, tx, selfId) {
  const salah = {}, bukanDiri = selfId ? { id: { not: selfId } } : {};
  const nama = String(d.nama || '').trim();
  if (nama) {
    const ada = await tx.kelas.findFirst({ where: { nama, tahunAjaranId: d.tahunAjaranId, ...bukanDiri } });
    if (ada) salah.nama = `Nama kelas ${nama} sudah dipakai pada tahun ajaran ini`;
  }
  if (d.waliGuruId) {
    const guru = await tx.guru.findUnique({ where: { id: d.waliGuruId } });
    const lain = guru && await tx.kelas.findFirst({ where: { waliGuruId: d.waliGuruId, tahunAjaranId: d.tahunAjaranId, ...bukanDiri } });
    if (guru && !guru.aktif) salah.waliGuruId = `${guru.nama} tidak aktif, pilih guru lain`;
    else if (lain) salah.waliGuruId = `${guru.nama} sudah menjadi wali kelas ${lain.nama} pada tahun ajaran ini`;
  }
  if (Object.keys(salah).length) throw new HttpError(400, 'Data kelas tidak valid', salah);
}

/** Jadwal tidak boleh bentrok dalam satu tahun ajaran: kelas, guru, atau ruang yang sama pada hari dan jam yang tumpang tindih. */
async function jadwalValid(d, tx, selfId) {
  const k = await tx.kelas.findUnique({ where: { id: d.kelasId }, select: { tahunAjaranId: true } });
  if (!k) return; // kelas tidak ada: ditolak oleh relasi database
  const atau = [{ kelasId: d.kelasId }, { guruId: d.guruId }]; if (d.ruang) atau.push({ ruang: d.ruang });
  const lain = await tx.jadwal.findMany({
    where: { ...(selfId ? { id: { not: selfId } } : {}), hari: d.hari, jamMulai: { lt: d.jamSelesai }, jamSelesai: { gt: d.jamMulai }, kelas: { tahunAjaranId: k.tahunAjaranId }, OR: atau },
    include: { kelas: true, mapel: true, guru: true },
  });
  const salah = {};
  for (const j of lain) {
    const jam = `${j.jamMulai}-${j.jamSelesai}`;
    if (j.kelasId === d.kelasId && !salah.kelasId) salah.kelasId = `Kelas ${j.kelas.nama} sudah punya jadwal ${j.mapel.nama} (${jam})`;
    if (j.guruId === d.guruId && !salah.guruId) salah.guruId = `${j.guru.nama} sudah mengajar ${j.mapel.nama} di ${j.kelas.nama} (${jam})`;
    if (d.ruang && j.ruang && j.ruang.toLowerCase() === d.ruang.toLowerCase() && !salah.ruang) salah.ruang = `Ruang ${j.ruang} dipakai ${j.kelas.nama} untuk ${j.mapel.nama} (${jam})`;
  }
  if (Object.keys(salah).length) throw new HttpError(400, 'Jadwal bentrok', salah);
}
const resources = {
  siswa: { model: 'siswa', spec: { nis: 's', nama: 's', jk: 'e:L|P', kelasId: 'i?', aktif: 'b?' }, search: ['nis', 'nama'],
    include: { kelas: { include: { tahunAjaran: true } }, user: { select: { lastLoginAt: true } }, _count: { select: { kehadiran: true, pengajuan: true } } },
    extra: (d, tx) => akun(tx, d.nis, d.nama, 'SISWA'), afterDelete: hapusAkun, lingkupBaca: siswaBolehDibaca,
    afterUpdate: (b, r, tx) => sinkronAkun(b, r, tx, { kunci: 'nis', pindah: b.kelasId !== r.kelasId }) },
  guru: { model: 'guru', spec: { nip: 's', nama: 's', email: 's?', aktif: 'b?' }, search: ['nip', 'nama', 'email'],
    include: { _count: { select: { kelasWali: true, jadwal: true } }, user: { select: { lastLoginAt: true } } },
    extra: (d, tx) => akun(tx, d.nip, d.nama, 'GURU'), afterDelete: hapusAkun,
    afterUpdate: (b, r, tx) => sinkronAkun(b, r, tx, { kunci: 'nip', pindah: false }) },
  kelas: { model: 'kelas', spec: { nama: 's', tingkat: 'e:X|XI|XII', jurusan: 's?', waliGuruId: 'i?', tahunAjaranId: 'i' }, search: ['nama'],
    include: { waliGuru: true, tahunAjaran: true, _count: { select: { siswa: { where: { aktif: true } }, jadwal: true } } },
    extra: (d, tx) => kelasValid(d, tx),
    afterUpdate: async (b, r, tx) => { await kelasValid(r, tx, r.id); if (b.waliGuruId !== r.waliGuruId) await cabutTokenGuru(tx, [b.waliGuruId, r.waliGuruId].filter(Boolean)); } },
  mapel: { model: 'mataPelajaran', spec: { kode: 's', nama: 's', jamPerMinggu: 'i', kelompok: 'e:UMUM|KEJURUAN?' }, search: ['kode', 'nama'] },
  jadwal: { model: 'jadwal', spec: { kelasId: 'i', mapelId: 'i', guruId: 'i', hari: HARI, jamMulai: 't', jamSelesai: 't', ruang: 's?' }, include: { kelas: { include: { tahunAjaran: true } }, mapel: true, guru: true },
    check: d => d.jamMulai && d.jamSelesai && d.jamSelesai <= d.jamMulai && 'jamSelesai harus setelah jamMulai',
    extra: (d, tx) => jadwalValid(d, tx), afterUpdate: (b, r, tx) => jadwalValid(r, tx, r.id) },
  'tahun-ajaran': { model: 'tahunAjaran', spec: { nama: 's', semester: 'e:GANJIL|GENAP', mulai: 'd', selesai: 'd', aktif: 'b?' }, search: ['nama'],
    check: d => (d.mulai && d.selesai && d.selesai <= d.mulai && 'selesai harus setelah mulai') || (d.nama && !namaTahunAjaranValid(d.nama) && 'nama harus berformat 2026/2027 (tahun kedua = tahun pertama + 1)'),
    extra: (d, tx) => periodeValid(d, tx), afterUpdate: (b, r, tx) => periodeValid(r, tx, r.id) },
  'hari-libur': { model: 'hariLibur', spec: { tanggal: 'd', keterangan: 's', jenis: 'e:NASIONAL|CUTI_BERSAMA|SEKOLAH?' }, search: ['keterangan'], orderBy: { tanggal: 'asc' } },
};
/** Validasi data siswa sebelum disimpan: format NIS dan NIS unik (NIS = username akun login). */
const cekSiswa = wrap(async (req, res, next) => {
  const b = req.body || {}, id = req.params.id ? Number(req.params.id) : null, salah = {};
  if (b.nis !== undefined) {
    const nis = String(b.nis ?? '').trim();
    if (!/^[A-Za-z0-9._-]{3,30}$/.test(nis)) salah.nis = 'NIS 3-30 karakter: huruf, angka, titik, strip (tanpa spasi)';
    else {
      const sendiri = id ? await prisma.siswa.findUnique({ where: { id }, select: { userId: true } }) : null;
      const [s, u] = await Promise.all([prisma.siswa.findFirst({ where: { nis, ...(id ? { id: { not: id } } : {}) } }), prisma.user.findFirst({ where: { username: nis, ...(sendiri?.userId ? { id: { not: sendiri.userId } } : {}) } })]);
      if (s || u) salah.nis = `NIS ${nis} sudah terdaftar${s ? ` atas nama ${s.nama}` : ''}`;
    }
  }
  if (b.nama !== undefined && !String(b.nama ?? '').trim()) salah.nama = 'Nama wajib diisi';
  if (Object.keys(salah).length) throw new HttpError(400, 'Data siswa tidak valid', salah);
  next();
});
master.post('/siswa', auth, roles('ADMIN'), cekSiswa);
master.put('/siswa/:id', auth, roles('ADMIN'), cekSiswa);
/** Siswa yang sudah punya riwayat absensi atau pengajuan tidak boleh dihapus (nonaktifkan saja agar riwayat tetap utuh). */
master.delete('/siswa/:id', auth, roles('ADMIN'), wrap(async (req, res, next) => {
  const id = Number(req.params.id); if (!Number.isInteger(id)) return next();
  const [hadir, pengajuan] = await Promise.all([prisma.kehadiran.count({ where: { siswaId: id } }), prisma.pengajuan.count({ where: { siswaId: id } })]);
  if (hadir || pengajuan) throw new HttpError(409, `Siswa memiliki ${hadir} catatan kehadiran dan ${pengajuan} pengajuan izin/sakit. Nonaktifkan siswa agar riwayatnya tetap utuh`);
  next();
}));

/** Validasi data guru sebelum disimpan, dengan pesan yang ramah: format NIP/email dan NIP unik (NIP = username akun login). */
const cekGuru = wrap(async (req, res, next) => {
  const b = req.body || {}, id = req.params.id ? Number(req.params.id) : null, salah = {};
  if (b.nip !== undefined) {
    const nip = String(b.nip ?? '').trim();
    if (!/^[A-Za-z0-9._-]{3,30}$/.test(nip)) salah.nip = 'NIP 3-30 karakter: huruf, angka, titik, strip (tanpa spasi)';
    else {
      const sendiri = id ? await prisma.guru.findUnique({ where: { id }, select: { userId: true } }) : null;
      const [g, u] = await Promise.all([prisma.guru.findFirst({ where: { nip, ...(id ? { id: { not: id } } : {}) } }), prisma.user.findFirst({ where: { username: nip, ...(sendiri?.userId ? { id: { not: sendiri.userId } } : {}) } })]);
      if (g || u) salah.nip = `NIP ${nip} sudah terdaftar${g ? ` atas nama ${g.nama}` : ''}`;
    }
  }
  if (b.nama !== undefined && !String(b.nama ?? '').trim()) salah.nama = 'Nama wajib diisi';
  if (b.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(b.email).trim())) salah.email = 'Format email tidak valid';
  if (Object.keys(salah).length) throw new HttpError(400, 'Data guru tidak valid', salah);
  next();
});
master.post('/guru', auth, roles('ADMIN'), cekGuru);
master.put('/guru/:id', auth, roles('ADMIN'), cekGuru);

/** Guru yang masih menjadi wali kelas atau punya jadwal mengajar tidak boleh dihapus (wali kelas akan kosong diam-diam). Didaftarkan sebelum CRUD. */
master.delete('/guru/:id', auth, roles('ADMIN'), wrap(async (req, res, next) => {
  const id = Number(req.params.id); if (!Number.isInteger(id)) return next();
  const [wali, jadwal] = await Promise.all([prisma.kelas.count({ where: { waliGuruId: id } }), prisma.jadwal.count({ where: { guruId: id } })]);
  if (wali || jadwal) throw new HttpError(409, `Guru masih menjadi wali ${wali} kelas dan mengajar ${jadwal} jadwal. Ganti penugasannya terlebih dahulu, atau nonaktifkan guru ini`);
  next();
}));

/** Kelas yang masih punya siswa atau jadwal tidak boleh dihapus (tanpa ini, siswa diam-diam kehilangan kelasnya). Didaftarkan sebelum CRUD. */
master.delete('/kelas/:id', auth, roles('ADMIN'), wrap(async (req, res, next) => {
  const id = Number(req.params.id); if (!Number.isInteger(id)) return next();
  const [siswa, jadwal] = await Promise.all([prisma.siswa.count({ where: { kelasId: id } }), prisma.jadwal.count({ where: { kelasId: id } })]);
  if (siswa || jadwal) throw new HttpError(409, `Kelas masih memiliki ${siswa} siswa (termasuk yang nonaktif) dan ${jadwal} jadwal. Pindahkan siswa dan hapus jadwalnya terlebih dahulu`);
  next();
}));

for (const [path, cfg] of Object.entries(resources)) master.use('/' + path, crud(cfg));

// Pengaturan kehadiran: satu baris tunggal (id = 1)
const PENG = { toleransiMenit: 'i', durasiSesiMenit: 'i', lampiranSakitWajib: 'b', lampiranIzinWajib: 'b', zonaWaktu: 'e:Asia/Jakarta|Asia/Makassar|Asia/Jayapura', ambangKehadiran: 'i', ambangTerlambat: 'i', ambangAlpa: 'i',
  lokasiWajib: 'b', sekolahLat: 'n?', sekolahLng: 'n?', radiusMeter: 'i', perangkatTunggal: 'b' };
const RENTANG = { toleransiMenit: [0, 120], durasiSesiMenit: [1, 240], ambangKehadiran: [0, 100], ambangTerlambat: [1, 100], ambangAlpa: [1, 100], radiusMeter: [20, 2000] };
const ambil = () => prisma.pengaturan.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
master.get('/pengaturan', auth, roles('ADMIN', 'KEPSEK', 'GURU'), wrap(async (req, res) => res.json(await ambil())));
/** Siapa dan kapan terakhir mengubah pengaturan (dari log audit). null bila belum pernah diubah. */
master.get('/pengaturan/terakhir', auth, roles('ADMIN'), wrap(async (req, res) => {
  const l = await prisma.logAudit.findFirst({ where: { entitas: 'Pengaturan' }, orderBy: { id: 'desc' }, include: { user: { select: { id: true, nama: true } } } });
  res.json(l ? { waktu: l.createdAt, oleh: l.user } : null);
}));
master.put('/pengaturan', auth, roles('ADMIN'), wrap(async (req, res) => {
  const data = parse(PENG, req.body, true), errors = {};
  for (const [k, [min, max]] of Object.entries(RENTANG)) if (k in data && (data[k] < min || data[k] > max)) errors[k] = `harus antara ${min} dan ${max}`;
  if (Object.keys(errors).length) throw new HttpError(400, 'Data tidak valid', errors);
  const sebelum = await ambil(), gabung = { ...sebelum, ...data };
  if (gabung.sekolahLat !== null && Math.abs(gabung.sekolahLat) > 90) errors.sekolahLat = 'harus antara -90 dan 90';
  if (gabung.sekolahLng !== null && Math.abs(gabung.sekolahLng) > 180) errors.sekolahLng = 'harus antara -180 dan 180';
  if (gabung.lokasiWajib && (gabung.sekolahLat === null || gabung.sekolahLng === null)) errors.sekolahLat = 'isi titik lokasi sekolah sebelum mewajibkan lokasi';
  if (Object.keys(errors).length) throw new HttpError(400, 'Data tidak valid', errors);
  const sesudah = await prisma.pengaturan.update({ where: { id: 1 }, data });
  await catat(prisma, req.user.id, 'UPDATE', 'Pengaturan', 1, sebelum, sesudah);
  res.json(sesudah);
}));