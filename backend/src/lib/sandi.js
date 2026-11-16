import bcrypt from 'bcryptjs';
import { randomInt } from 'node:crypto';

/** Password awal akun siswa/guru: acak, 10 karakter (tanpa huruf/angka yang mirip: 0 O 1 l I), ditulis 5-5 agar mudah dibaca.
 *  Ditampilkan SEKALI kepada admin saat akun dibuat/direset, lalu hanya tersimpan sebagai hash. */
const HURUF = 'abcdefghjkmnpqrstuvwxyz23456789';
export const sandiAcak = () => { let s = ''; for (let i = 0; i < 10; i++) s += HURUF[randomInt(HURUF.length)]; return s.slice(0, 5) + '-' + s.slice(5); };

/** Password awal bersifat acak (~50 bit), jadi hash berbiaya rendah (cost 6, ~7 ms) cukup aman dan membuat impor ratusan siswa tetap cepat.
 *  Password yang dipilih orang sungguhan selalu memakai biaya penuh. */
export const hashAwal = p => bcrypt.hash(p, 6);
export const hashBaru = p => bcrypt.hash(p, 10);
