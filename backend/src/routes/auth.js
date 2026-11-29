import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { prisma } from '../db.js';
import { HttpError, wrap } from '../lib/http.js';
import { authAwal } from '../middleware/auth.js';
import { catat } from '../lib/audit.js';

export const authRouter = Router();
const DUMMY = bcrypt.hashSync('dummy', 10); // supaya waktu respons sama untuk username yang tidak ada
const sign = u => jwt.sign({ sub: u.id, tv: u.tokenVersion, role: u.role }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRES || '8h' });
const publik = u => ({ id: u.id, nama: u.nama, username: u.username, role: u.role, mustChangePassword: u.mustChangePassword });
const PERAN_LOGIN = ['ADMIN', 'GURU', 'KEPSEK', 'SISWA'];
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, skipSuccessfulRequests: true, standardHeaders: true, legacyHeaders: false, message: { message: 'Terlalu banyak percobaan login, coba lagi nanti' } });

authRouter.post('/login', limiter, wrap(async (req, res) => {
  const { username, password, peran } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) throw new HttpError(400, 'Username dan password wajib diisi');
  const user = await prisma.user.findUnique({ where: { username } });
  const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY);
  if (!user || !ok || !user.aktif) throw new HttpError(401, 'Username atau password salah');
  // Peran yang dipilih di halaman login harus sama dengan peran akun. Pesan sengaja disamakan agar peran akun tidak bisa ditebak.
  if (peran !== undefined && (!PERAN_LOGIN.includes(peran) || user.role !== peran)) throw new HttpError(401, 'Username atau password salah untuk peran yang dipilih');
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }); // untuk kolom "Login terakhir" di halaman Pengguna
  res.json({ token: sign(user), user: publik(user) });
}));

authRouter.get('/me', authAwal, (req, res) => res.json(publik(req.user)));

authRouter.post('/ganti-password', authAwal, wrap(async (req, res) => {
  const { passwordLama, passwordBaru } = req.body || {};
  if (typeof passwordBaru !== 'string' || passwordBaru.length < 8) throw new HttpError(400, 'Password baru minimal 8 karakter');
  if (typeof passwordLama !== 'string' || !(await bcrypt.compare(passwordLama, req.user.passwordHash))) throw new HttpError(400, 'Password lama salah');
  if (passwordBaru === passwordLama) throw new HttpError(400, 'Password baru harus berbeda dari password lama');
  const user = await prisma.user.update({ where: { id: req.user.id },
    data: { passwordHash: await bcrypt.hash(passwordBaru, 10), mustChangePassword: false, tokenVersion: { increment: 1 } } });
  await catat(prisma, user.id, 'GANTI_PASSWORD', 'User', user.id);
  res.json({ token: sign(user), user: publik(user) }); // token lama otomatis tidak berlaku
}));

// Logout mencabut token aktif (PRD: logout mencabut token yang masih berlaku)
authRouter.post('/logout', authAwal, wrap(async (req, res) => {
  await prisma.user.update({ where: { id: req.user.id }, data: { tokenVersion: { increment: 1 } } });
  res.status(204).end();
}));