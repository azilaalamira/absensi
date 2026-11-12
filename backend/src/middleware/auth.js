import jwt from 'jsonwebtoken';
import { prisma } from '../db.js';
import { HttpError, wrap } from '../lib/http.js';

/** Verifikasi token, lalu cek ke DB: akun nonaktif atau token lama (setelah ganti password/logout/dipindah) langsung ditolak. */
async function muatUser(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) throw new HttpError(401, 'Belum login');
  let p;
  try { p = jwt.verify(h.slice(7), process.env.JWT_SECRET, { algorithms: ['HS256'] }); }
  catch { throw new HttpError(401, 'Token tidak valid atau kedaluwarsa'); }
  const user = await prisma.user.findUnique({ where: { id: p.sub } });
  if (!user || !user.aktif || user.tokenVersion !== p.tv) throw new HttpError(401, 'Sesi berakhir, silakan login ulang');
  req.user = user;
}

/** Untuk semua endpoint biasa: akun yang masih memakai password awal wajib menggantinya dulu. */
export const auth = wrap(async (req, res, next) => {
  await muatUser(req);
  if (req.user.mustChangePassword) throw new HttpError(403, 'Anda wajib mengganti password terlebih dahulu', undefined, 'GANTI_PASSWORD');
  next();
});

/** Hanya untuk /auth/me, /auth/ganti-password dan /auth/logout (boleh diakses sebelum password diganti). */
export const authAwal = wrap(async (req, res, next) => { await muatUser(req); next(); });

export const roles = (...allowed) => (req, res, next) =>
  allowed.includes(req.user.role) ? next() : next(new HttpError(403, 'Anda tidak punya akses'));
