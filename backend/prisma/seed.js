import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const password = process.env.SEED_ADMIN_PASSWORD;
if (!password || password.length < 8) throw new Error('Isi SEED_ADMIN_PASSWORD (min 8 karakter) di .env');

await prisma.user.upsert({
  where: { username: 'admin' },
  update: {},
  create: { username: 'admin', nama: 'Admin Sekolah', role: 'ADMIN', passwordHash: await bcrypt.hash(password, 10), mustChangePassword: false },
});
await prisma.pengaturan.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
if (!(await prisma.tahunAjaran.count())) {
  await prisma.tahunAjaran.create({ data: { nama: '2026/2027', semester: 'GANJIL', mulai: new Date('2026-07-13'), selesai: new Date('2026-12-19'), aktif: true } });
}
console.log('Seed selesai. Login: admin / (password dari SEED_ADMIN_PASSWORD)');
await prisma.$disconnect();
