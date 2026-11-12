import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { HttpError } from './http.js';

export const MAKS_BERKAS = 3;
export const MAKS_UKURAN = 2 * 1024 * 1024; // 2 MB
export const dirUnggah = () => path.resolve(process.env.UPLOAD_DIR || 'uploads', 'lampiran'); // di luar folder publik, hanya dilayani lewat endpoint berizin

// Tipe ditentukan dari ISI berkas (magic bytes), bukan dari nama/ekstensi atau Content-Type kiriman klien.
const TIPE = [
  { tipe: 'image/jpeg', ext: 'jpg', cocok: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { tipe: 'image/png', ext: 'png', cocok: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { tipe: 'application/pdf', ext: 'pdf', cocok: b => b.subarray(0, 5).toString('latin1') === '%PDF-' },
];
const bersihNama = n => {
  const asli = Buffer.from(String(n || 'lampiran'), 'latin1').toString('utf8'); // multer membaca nama sebagai latin1
  return path.basename(asli).replace(/[\x00-\x1f\\/:*?"<>|]/g, '_').slice(0, 100) || 'lampiran';
};

/** Validasi daftar berkas multer. Melempar HttpError 400 bila ada yang tidak sah. Mengembalikan metadata siap simpan. */
export function periksa(files = []) {
  if (files.length > MAKS_BERKAS) throw new HttpError(400, `Maksimal ${MAKS_BERKAS} lampiran`);
  return files.map(f => {
    if (f.size > MAKS_UKURAN) throw new HttpError(400, 'Ukuran lampiran maksimal 2 MB');
    const t = TIPE.find(x => f.buffer.length > 8 && x.cocok(f.buffer));
    if (!t) throw new HttpError(400, 'Lampiran harus berupa JPG, PNG, atau PDF yang valid');
    return { buffer: f.buffer, namaFile: bersihNama(f.originalname), tipe: t.tipe, ukuran: f.size, path: `${crypto.randomUUID()}.${t.ext}` };
  });
}
export async function simpanBerkas(items) {
  await fs.mkdir(dirUnggah(), { recursive: true });
  for (const i of items) await fs.writeFile(path.join(dirUnggah(), i.path), i.buffer, { flag: 'wx' });
}
export const hapusBerkas = items => Promise.all(items.map(i => fs.rm(path.join(dirUnggah(), i.path), { force: true })));
/** Path absolut berkas; menolak nama yang mencoba keluar dari folder unggahan. */
export function lokasi(nama) {
  const p = path.resolve(dirUnggah(), nama);
  if (path.dirname(p) !== dirUnggah()) throw new HttpError(404, 'Berkas tidak ditemukan');
  return p;
}
