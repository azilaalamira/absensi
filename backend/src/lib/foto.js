import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { HttpError } from './http.js';

export const MAKS_FOTO = 2 * 1024 * 1024; // 2 MB
export const dirFoto = () => path.resolve(process.env.UPLOAD_DIR || 'uploads', 'foto'); // di luar folder publik, hanya dilayani lewat endpoint berizin

// Tipe ditentukan dari ISI berkas (magic bytes), bukan dari nama berkas atau Content-Type kiriman klien.
const TIPE = [
  { tipe: 'image/jpeg', ext: 'jpg', cocok: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { tipe: 'image/png', ext: 'png', cocok: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { tipe: 'image/webp', ext: 'webp', cocok: b => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
];
export const tipeDariNama = nama => TIPE.find(t => nama.endsWith('.' + t.ext))?.tipe || 'application/octet-stream';

/** Validasi berkas multer; mengembalikan { buffer, nama } siap simpan. Melempar HttpError 400 bila tidak sah. */
export function periksaFoto(file) {
  if (!file) throw new HttpError(400, 'Pilih berkas foto terlebih dahulu');
  if (file.size > MAKS_FOTO) throw new HttpError(400, 'Ukuran foto maksimal 2 MB');
  const t = file.buffer.length > 12 && TIPE.find(x => x.cocok(file.buffer));
  if (!t) throw new HttpError(400, 'Foto harus berupa JPG, PNG, atau WebP yang valid');
  return { buffer: file.buffer, nama: `${crypto.randomUUID()}.${t.ext}` };
}
export async function simpanFoto({ buffer, nama }) {
  await fs.mkdir(dirFoto(), { recursive: true });
  await fs.writeFile(path.join(dirFoto(), nama), buffer, { flag: 'wx' });
}
export const hapusFoto = nama => nama ? fs.rm(path.join(dirFoto(), path.basename(nama)), { force: true }) : Promise.resolve();
/** Path absolut foto; menolak nama yang mencoba keluar dari folder foto. */
export function lokasiFoto(nama) {
  const p = path.resolve(dirFoto(), nama);
  if (path.dirname(p) !== dirFoto()) throw new HttpError(404, 'Foto tidak ditemukan');
  return p;
}