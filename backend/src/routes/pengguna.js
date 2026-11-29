import { Router } from 'express';
import { hashAwal, hashBaru, sandiAcak } from '../lib/sandi.js';
import { prisma } from '../db.js';
import { HttpError, wrap, parse } from '../lib/http.js';
import { auth, roles } from '../middleware/auth.js';
import { catat, tanpaSandi } from '../lib/audit.js';

/** Manajemen akun pengguna (khusus ADMIN). Akun SISWA/GURU dibuat & diubah lewat Data Siswa / Data Guru. */
export const pengguna = Router();
pengguna.use(auth, roles('ADMIN'));

const SELECT = { id: true, username: true, nama: true, role: true, aktif: true, mustChangePassword: true, createdAt: true, lastLoginAt: true };
const TERTAUT = ['SISWA', 'GURU'];
const idOf = req => { const n = Number(req.params.id); if (!Number.isInteger(n)) throw new HttpError(400, 'ID tidak valid'); return n; };
const cariUser = async id => { const u = await prisma.user.findUnique({ where: { id } }); if (!u) throw new HttpError(404, 'Data tidak ditemukan'); return u; };
const cekSandi = p => { if (typeof p !== 'string' || p.length < 8) throw new HttpError(400, 'Data tidak valid', { password: 'minimal 8 karakter' }); return p; };

pengguna.get('/', wrap(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1), limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  const q = String(req.query.q || '').trim(), role = String(req.query.role || '');
  const where = {
    ...(['ADMIN', 'KEPSEK', 'GURU', 'SISWA'].includes(role) && { role }),
    ...(q && { OR: [{ username: { contains: q } }, { nama: { contains: q } }] }),
  };
  const [data, total] = await Promise.all([
    prisma.user.findMany({ where, select: SELECT, orderBy: { id: 'asc' }, skip: (page - 1) * limit, take: limit }), prisma.user.count({ where })]);
  res.json({ data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}));

pengguna.get('/:id', wrap(async (req, res) => {
  const u = await prisma.user.findUnique({ where: { id: idOf(req) }, select: SELECT });
  if (!u) throw new HttpError(404, 'Data tidak ditemukan');
  res.json(u);
}));

pengguna.post('/', wrap(async (req, res) => {
  const d = parse({ username: 's', nama: 's', role: 'e:ADMIN|KEPSEK' }, req.body);
  const password = cekSandi(req.body.password);
  const row = await prisma.user.create({ data: { ...d, passwordHash: await hashBaru(password), mustChangePassword: true } });
  await catat(prisma, req.user.id, 'CREATE', 'User', row.id, null, tanpaSandi(row));
  res.status(201).json(tanpaSandi(row));
}));

pengguna.put('/:id', wrap(async (req, res) => {
  const id = idOf(req), before = await cariUser(id);
  const d = parse({ username: 's', nama: 's', role: 'e:ADMIN|KEPSEK', aktif: 'b' }, req.body, true);
  if (TERTAUT.includes(before.role)) {
    // Akun siswa/guru: username = NIS/NIP, jadi hanya status aktif yang boleh diubah dari sini.
    if ('username' in d || 'nama' in d || 'role' in d) throw new HttpError(400, 'Ubah nama/NIS/NIP melalui menu Data Siswa atau Data Guru');
  }
  if (id === req.user.id && (d.aktif === false || (d.role && d.role !== before.role))) throw new HttpError(400, 'Anda tidak dapat menonaktifkan atau mengubah peran akun sendiri');
  const cabut = (d.aktif === false && before.aktif) || (d.role && d.role !== before.role);
  const row = await prisma.$transaction(async tx => {
    const u = await tx.user.update({ where: { id }, data: { ...d, ...(cabut && { tokenVersion: { increment: 1 } }) } });
    // Status aktif ikut ke data siswa/guru terkait agar tidak berbeda
    if ('aktif' in d && before.role === 'SISWA') await tx.siswa.updateMany({ where: { userId: id }, data: { aktif: d.aktif } });
    if ('aktif' in d && before.role === 'GURU') await tx.guru.updateMany({ where: { userId: id }, data: { aktif: d.aktif } });
    return u;
  });
  await catat(prisma, req.user.id, 'UPDATE', 'User', id, tanpaSandi(before), tanpaSandi(row));
  res.json(tanpaSandi(row));
}));

// Reset password: akun siswa/guru mendapat password awal acak baru (dikirim sekali di respons); admin/kepsek wajib mengisi passwordBaru.
pengguna.post('/:id/reset-password', wrap(async (req, res) => {
  const id = idOf(req), u = await cariUser(id);
  const awal = TERTAUT.includes(u.role) && req.body?.passwordBaru == null, baru = awal ? sandiAcak() : cekSandi(req.body?.passwordBaru);
  await prisma.user.update({ where: { id }, data: { passwordHash: await (awal ? hashAwal : hashBaru)(baru), mustChangePassword: true, tokenVersion: { increment: 1 } } });
  await catat(prisma, req.user.id, 'RESET_PASSWORD', 'User', id);
  res.json({ message: 'Password direset. Pengguna wajib menggantinya saat login berikutnya.', ...(awal && { passwordAwal: baru }) });
}));

pengguna.delete('/:id', wrap(async (req, res) => {
  const id = idOf(req), before = await cariUser(id);
  if (id === req.user.id) throw new HttpError(400, 'Anda tidak dapat menghapus akun sendiri');
  if (TERTAUT.includes(before.role)) throw new HttpError(400, 'Hapus melalui menu Data Siswa atau Data Guru');
  // Akun yang pernah tercatat di log audit tidak dihapus agar nama pelaku tidak hilang dari log
  if (await prisma.logAudit.count({ where: { userId: id } })) throw new HttpError(409, 'Akun sudah punya riwayat aktivitas, nonaktifkan saja');
  await prisma.user.delete({ where: { id } });
  await catat(prisma, req.user.id, 'DELETE', 'User', id, tanpaSandi(before), null);
  res.status(204).end();
}));