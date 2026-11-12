import { prisma } from '../db.js';

/** Baris pengaturan tunggal (id = 1). Dibuat bila belum ada; aman dipanggil serentak. */
export async function ambilPengaturan() {
  const ada = await prisma.pengaturan.findUnique({ where: { id: 1 } });
  if (ada) return ada;
  try { return await prisma.pengaturan.create({ data: { id: 1 } }); }
  catch (e) { if (e.code === 'P2002') return prisma.pengaturan.findUnique({ where: { id: 1 } }); throw e; } // dibuat oleh permintaan lain
}