import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError, wrap, parse } from './http.js';
import { auth, roles } from '../middleware/auth.js';

const json = x => (x == null ? undefined : JSON.stringify(x)); // disimpan sebagai teks (kompatibel MariaDB/XAMPP)

/** Pembuat endpoint CRUD standar. Baca: ADMIN/KEPSEK/GURU. Tulis: ADMIN. Semua perubahan masuk log audit. */
export function crud({ model, spec, search = [], include, orderBy = { id: 'asc' }, check, extra, afterDelete, afterUpdate }) {
  const r = Router(), m = prisma[model];
  const READ = roles('ADMIN', 'KEPSEK', 'GURU'), WRITE = roles('ADMIN');
  const idOf = req => { const n = Number(req.params.id); if (!Number.isInteger(n)) throw new HttpError(400, 'ID tidak valid'); return n; };
  const log = (req, aksi, entitasId, sebelum, sesudah) =>
    prisma.logAudit.create({ data: { userId: req.user.id, aksi, entitas: model, entitasId, sebelum: json(sebelum), sesudah: json(sesudah) } });
  const validate = d => { const msg = check?.(d); if (msg) throw new HttpError(400, msg); };

  r.use(auth);

  r.get('/', READ, wrap(async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page) || 1), limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const q = String(req.query.q || '').trim();
    const where = q && search.length ? { OR: search.map(f => ({ [f]: { contains: q } })) } : undefined;
    const [data, total] = await Promise.all([
      m.findMany({ where, include, orderBy, skip: (page - 1) * limit, take: limit }), m.count({ where })]);
    res.json({ data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  }));

  r.get('/:id', READ, wrap(async (req, res) => {
    const row = await m.findUnique({ where: { id: idOf(req) }, include });
    if (!row) throw new HttpError(404, 'Data tidak ditemukan');
    res.json(row);
  }));

  r.post('/', WRITE, wrap(async (req, res) => {
    const data = parse(spec, req.body); validate(data);
    // Dalam satu transaksi: jika pembuatan data gagal (mis. NIS duplikat), akun yang sempat dibuat ikut dibatalkan.
    const row = await prisma.$transaction(async tx => tx[model].create({ data: { ...data, ...(await extra?.(data, tx)) }, include }));
    await log(req, 'CREATE', row.id, null, row);
    res.status(201).json(row);
  }));

  r.put('/:id', WRITE, wrap(async (req, res) => {
    const id = idOf(req), data = parse(spec, req.body, true); validate(data);
    const before = await m.findUnique({ where: { id } });
    if (!before) throw new HttpError(404, 'Data tidak ditemukan');
    // Ubah data + sinkron akun/pencabutan token dalam satu transaksi
    const row = await prisma.$transaction(async tx => {
      const hasil = await tx[model].update({ where: { id }, data, include });
      await afterUpdate?.(before, hasil, tx);
      return hasil;
    });
    await log(req, 'UPDATE', id, before, row);
    res.json(row);
  }));

  r.delete('/:id', WRITE, wrap(async (req, res) => {
    const id = idOf(req), before = await m.findUnique({ where: { id } });
    if (!before) throw new HttpError(404, 'Data tidak ditemukan');
    await m.delete({ where: { id } });
    await afterDelete?.(before);
    await log(req, 'DELETE', id, before, null);
    res.status(204).end();
  }));

  return r;
}
