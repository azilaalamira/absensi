import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError, wrap, parse } from './http.js';
import { auth, roles } from '../middleware/auth.js';

// Data yang tidak boleh dilihat GURU: NIP/email guru (NIP = username & password awal), userId.
const RAHASIA = new Set(['nip', 'email', 'userId']);
const bersihkan = (user, v) => {
  if (user.role !== 'GURU') return v;
  const strip = x => Array.isArray(x) ? x.map(strip) : x && typeof x === 'object' && !(x instanceof Date) ? Object.fromEntries(Object.entries(x).filter(([k]) => !RAHASIA.has(k)).map(([k, y]) => [k, strip(y)])) : x;
  return strip(v);
};
const json = x => (x == null ? undefined : JSON.stringify(x)); // disimpan sebagai teks (kompatibel MariaDB/XAMPP)

/** Pembuat endpoint CRUD standar. Baca: ADMIN/KEPSEK/GURU. Tulis: ADMIN. Semua perubahan masuk log audit. */
export function crud({ model, spec, search = [], filters = [], include, orderBy = { id: 'asc' }, check, extra, afterDelete, afterUpdate, lingkupBaca }) {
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
    const polaCari = f => String(f).split(".").reverse().reduce((hasil, k) => ({ [k]: hasil }), { contains: q });
    const cari = q && search.length ? { OR: search.map(polaCari) } : null, batas = await lingkupBaca?.(req);
    const filterWhere = filters.flatMap(k => { const v = String(req.query[k] ?? "").trim(); if (!v) return []; const n = Number(v); if (!Number.isSafeInteger(n) || n < 1) throw new HttpError(400, k + " tidak valid"); return [{ [k]: n }]; });
    const where = cari || batas || filterWhere.length ? { AND: [cari, batas, ...filterWhere].filter(Boolean) } : undefined;
    const [data, total] = await Promise.all([
      m.findMany({ where, include, orderBy, skip: (page - 1) * limit, take: limit }), m.count({ where })]);
    res.json({ data: bersihkan(req.user, data), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  }));

  r.get('/:id', READ, wrap(async (req, res) => {
    const row = await m.findFirst({ where: { id: idOf(req), ...(await lingkupBaca?.(req)) }, include });
    if (!row) throw new HttpError(404, 'Data tidak ditemukan');
    res.json(bersihkan(req.user, row));
  }));

  r.post('/', WRITE, wrap(async (req, res) => {
    const data = parse(spec, req.body); validate(data);
    // Dalam satu transaksi: jika pembuatan data gagal (mis. NIS duplikat), akun yang sempat dibuat ikut dibatalkan.
    const { row, passwordAwal } = await prisma.$transaction(async tx => {
      const { passwordAwal, ...kolom } = (await extra?.(data, tx)) || {};
      return { row: await tx[model].create({ data: { ...data, ...kolom }, include }), passwordAwal };
    });
    await log(req, 'CREATE', row.id, null, row); // password awal tidak pernah masuk log
    res.status(201).json(passwordAwal ? { ...row, passwordAwal } : row);
  }));

  r.put('/:id', WRITE, wrap(async (req, res) => {
    const id = idOf(req), data = parse(spec, req.body, true);
    const before = await m.findUnique({ where: { id } });
    if (!before) throw new HttpError(404, 'Data tidak ditemukan');
    validate({ ...before, ...data }); // periksa hasil akhirnya, bukan hanya field yang dikirim (mis. hanya jamSelesai diubah)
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
    // Hapus data + akun terkait dalam satu transaksi: bila salah satu gagal, keduanya dibatalkan
    await prisma.$transaction(async tx => { await tx[model].delete({ where: { id } }); await afterDelete?.(before, tx); });
    await log(req, 'DELETE', id, before, null);
    res.status(204).end();
  }));

  return r;
}
