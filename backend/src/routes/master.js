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
const resources = {
  siswa: { model: 'siswa', spec: { nis: 's', nama: 's', jk: 'e:L|P', kelasId: 'i?', aktif: 'b?' }, search: ['nis', 'nama'], include: { kelas: true },
    extra: (d, tx) => akun(tx, d.nis, d.nama, 'SISWA'), afterDelete: hapusAkun, lingkupBaca: siswaBolehDibaca,
    afterUpdate: (b, r, tx) => sinkronAkun(b, r, tx, { kunci: 'nis', pindah: b.kelasId !== r.kelasId }) },
  guru: { model: 'guru', spec: { nip: 's', nama: 's', email: 's?', aktif: 'b?' }, search: ['nip', 'nama', 'email'],
    extra: (d, tx) => akun(tx, d.nip, d.nama, 'GURU'), afterDelete: hapusAkun,
    afterUpdate: (b, r, tx) => sinkronAkun(b, r, tx, { kunci: 'nip', pindah: false }) },
  kelas: { model: 'kelas', spec: { nama: 's', tingkat: 'e:X|XI|XII', jurusan: 's?', waliGuruId: 'i?', tahunAjaranId: 'i' }, search: ['nama'], include: { waliGuru: true, tahunAjaran: true },
    afterUpdate: (b, r, tx) => b.waliGuruId !== r.waliGuruId && cabutTokenGuru(tx, [b.waliGuruId, r.waliGuruId].filter(Boolean)) },
  mapel: { model: 'mataPelajaran', spec: { kode: 's', nama: 's', jamPerMinggu: 'i' }, search: ['kode', 'nama'] },
  jadwal: { model: 'jadwal', spec: { kelasId: 'i', mapelId: 'i', guruId: 'i', hari: HARI, jamMulai: 't', jamSelesai: 't', ruang: 's?' }, include: { kelas: true, mapel: true, guru: true },
    check: d => d.jamMulai && d.jamSelesai && d.jamSelesai <= d.jamMulai && 'jamSelesai harus setelah jamMulai' },
  'tahun-ajaran': { model: 'tahunAjaran', spec: { nama: 's', semester: 'e:GANJIL|GENAP', mulai: 'd', selesai: 'd', aktif: 'b?' }, search: ['nama'],
    check: d => d.mulai && d.selesai && d.selesai <= d.mulai && 'selesai harus setelah mulai' },
  'hari-libur': { model: 'hariLibur', spec: { tanggal: 'd', keterangan: 's', jenis: 'e:NASIONAL|CUTI_BERSAMA|SEKOLAH?' }, search: ['keterangan'], orderBy: { tanggal: 'asc' } },
};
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