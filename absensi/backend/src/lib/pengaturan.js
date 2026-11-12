import { prisma } from '../db.js';
export const ambilPengaturan = () => prisma.pengaturan.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
