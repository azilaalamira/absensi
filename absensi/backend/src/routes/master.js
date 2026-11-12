import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../db.js';
import { wrap, parse, HttpError } from '../lib/http.js';
import { catat } from '../lib/audit.js';
import { crud } from '../lib/crud.js';
import { auth, roles } from '../middleware/auth.js';

export const master = Router();
const HARI = 'e:SENIN|SELASA|RABU|KAMIS|JUMAT|SABTU';
const akun = async (tx, username, nama, role) => ({ userId: (await tx.user.create({ data: { username, nama, role, passwordHash: await bcrypt.hash(username, 10), mustChangePassword: true } })).id });
const hapusAkun = row => (row.userId ? prisma.user.deleteMany({ where: { id: row.userId } }) : null);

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

// Akun siswa/guru dibuat otomatis: username = NIS/NIP, password awal = sama, wajib diganti saat login pertama.
const resources = {
  siswa: { model: 'siswa', spec: { nis: 's', nama: 's', jk: 'e:L|P', kelasId: 'i?', aktif: 'b?' }, search: ['nis', 'nama'], include: { kelas: true },
    extra: (d, tx) => akun(tx, d.nis, d.nama, 'SISWA'), afterDelete: hapusAkun,
    afterUpdate: (b, r, tx) => sinkronAkun(b, r, tx, { kunci: 'nis', pindah: b.kelasId !== r.kelasId }) },
  guru: { model: 'guru', spec: { nip: 's', nama: 's', email: 's?', aktif: 'b?' }, search: ['nip', 'nama', 'email'],
    extra: (d, tx) => akun(tx, d.nip, d.nama, 'GURU'), afterDelete: hapusAkun,
    afterUpdate: (b, r, tx) => sinkronAkun(b, r, tx, { kunci: 'nip', pindah: false }) },
  kelas: { model: 'kelas', spec: { nama: 's', tingkat: 'e:X|XI|XII', waliGuruId: 'i?', tahunAjaranId: 'i' }, search: ['nama'], include: { waliGuru: true, tahunAjaran: true },
    afterUpdate: (b, r, tx) => b.waliGuruId !== r.waliGuruId && cabutTokenGuru(tx, [b.waliGuruId, r.waliGuruId].filter(Boolean)) },
  mapel: { model: 'mataPelajaran', spec: { kode: 's', nama: 's', jamPerMinggu: 'i' }, search: ['kode', 'nama'] },
  jadwal: { model: 'jadwal', spec: { kelasId: 'i', mapelId: 'i', guruId: 'i', hari: HARI, jamMulai: 't', jamSelesai: 't', ruang: 's?' }, include: { kelas: true, mapel: true, guru: true },
    check: d => d.jamMulai && d.jamSelesai && d.jamSelesai <= d.jamMulai && 'jamSelesai harus setelah jamMulai' },
  'tahun-ajaran': { model: 'tahunAjaran', spec: { nama: 's', semester: 'e:GANJIL|GENAP', mulai: 'd', selesai: 'd', aktif: 'b?' }, search: ['nama'],
    check: d => d.mulai && d.selesai && d.selesai <= d.mulai && 'selesai harus setelah mulai' },
  'hari-libur': { model: 'hariLibur', spec: { tanggal: 'd', keterangan: 's' }, search: ['keterangan'], orderBy: { tanggal: 'asc' } },
};
for (const [path, cfg] of Object.entries(resources)) master.use('/' + path, crud(cfg));

// Pengaturan kehadiran: satu baris tunggal (id = 1)
const PENG = { toleransiMenit: 'i', durasiSesiMenit: 'i', lampiranSakitWajib: 'b', lampiranIzinWajib: 'b', batasHariMundur: 'i', zonaWaktu: 'e:Asia/Jakarta|Asia/Makassar|Asia/Jayapura', ambangKehadiran: 'i', ambangTerlambat: 'i', ambangAlpa: 'i' };
const RENTANG = { toleransiMenit: [0, 120], durasiSesiMenit: [1, 240], batasHariMundur: [0, 60], ambangKehadiran: [0, 100], ambangTerlambat: [1, 100], ambangAlpa: [1, 100] };
const ambil = () => prisma.pengaturan.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
master.get('/pengaturan', auth, roles('ADMIN', 'KEPSEK', 'GURU'), wrap(async (req, res) => res.json(await ambil())));
master.put('/pengaturan', auth, roles('ADMIN'), wrap(async (req, res) => {
  const data = parse(PENG, req.body, true), errors = {};
  for (const [k, [min, max]] of Object.entries(RENTANG)) if (k in data && (data[k] < min || data[k] > max)) errors[k] = `harus antara ${min} dan ${max}`;
  if (Object.keys(errors).length) throw new HttpError(400, 'Data tidak valid', errors);
  const sebelum = await ambil();
  const sesudah = await prisma.pengaturan.update({ where: { id: 1 }, data });
  await catat(prisma, req.user.id, 'UPDATE', 'Pengaturan', 1, sebelum, sesudah);
  res.json(sesudah);
}));
