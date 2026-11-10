// Pencatatan log audit bersama (PRD bagian 9). `db` boleh prisma biasa atau `tx` di dalam transaksi.
export const json = x => (x == null ? undefined : JSON.stringify(x));
export const catat = (db, userId, aksi, entitas, entitasId, sebelum, sesudah) =>
  db.logAudit.create({ data: { userId, aksi, entitas, entitasId, sebelum: json(sebelum), sesudah: json(sesudah) } });
/** Buang hash password sebelum data akun masuk ke log atau respons. */
export const tanpaSandi = u => { if (!u) return u; const { passwordHash, ...sisa } = u; return sisa; };
