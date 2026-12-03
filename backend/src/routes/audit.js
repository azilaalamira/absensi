import { Router } from 'express';
import { prisma } from '../db.js';
import { HttpError, wrap } from '../lib/http.js';
import { auth, roles } from '../middleware/auth.js';
import { ambilPengaturan } from '../lib/pengaturan.js';
import { rentangUTC } from '../lib/waktu.js';

/** Log audit: hanya ADMIN, hanya baca (tidak ada endpoint ubah/hapus). */
export const audit = Router();
audit.use(auth, roles('ADMIN'));

const parseJson = s => { if (s == null) return null; try { return JSON.parse(s); } catch { return s; } };
const tgl = (v, nama) => { if (!v) return null; if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(new Date(v))) throw new HttpError(400, 'Data tidak valid', { [nama]: 'format YYYY-MM-DD' }); return v; };

// ?aksi= &entitas= &userId= &dari= &sampai= (tanggal menurut zona waktu sekolah) &page= &limit=
audit.get('/', wrap(async (req, res) => {
  const peng = await ambilPengaturan(), page = Math.max(1, parseInt(req.query.page) || 1), limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 25));
  const dari = tgl(req.query.dari, 'dari'), sampai = tgl(req.query.sampai, 'sampai'), userId = parseInt(req.query.userId) || null;
  const where = { ...(req.query.aksi && { aksi: String(req.query.aksi) }), ...(req.query.entitas && { entitas: String(req.query.entitas) }), ...(userId && { userId }),
    ...((dari || sampai) && { createdAt: { ...(dari && { gte: rentangUTC(dari, peng.zonaWaktu)[0] }), ...(sampai && { lt: rentangUTC(sampai, peng.zonaWaktu)[1] }) } }) };
  const [rows, total] = await Promise.all([
    prisma.logAudit.findMany({ where, include: { user: { select: { id: true, username: true, nama: true, role: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit }),
    prisma.logAudit.count({ where })]);
  res.json({ data: rows.map(l => ({ id: l.id, waktu: l.createdAt, pelaku: l.user, aksi: l.aksi, entitas: l.entitas, entitasId: l.entitasId, sebelum: parseJson(l.sebelum), sesudah: parseJson(l.sesudah) })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}));

// Nilai yang tersedia untuk dropdown filter (aksi, entitas, dan akun yang pernah tercatat sebagai pelaku)
audit.get('/pilihan', wrap(async (req, res) => {
  const [aksi, entitas, pel] = await Promise.all([prisma.logAudit.groupBy({ by: ['aksi'] }), prisma.logAudit.groupBy({ by: ['entitas'] }), prisma.logAudit.groupBy({ by: ['userId'] })]);
  const pelaku = await prisma.user.findMany({ where: { id: { in: pel.map(x => x.userId).filter(Boolean) } }, select: { id: true, username: true, nama: true, role: true }, orderBy: { nama: 'asc' } });
  res.json({ aksi: aksi.map(x => x.aksi).sort(), entitas: entitas.map(x => x.entitas).sort(), pelaku });
}));