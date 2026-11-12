import bcrypt from 'bcryptjs';
/**
 * Password awal (= NIS/NIP, wajib diganti saat login pertama) memakai biaya hash rendah: nilainya sudah ada di database sebagai username,
 * jadi hash kuat tidak menambah keamanan dan membuat impor ratusan siswa sangat lambat (cost 10 = ~100 ms per akun, cost 6 = ~7 ms).
 * Password yang dipilih orang sungguhan selalu memakai biaya penuh.
 */
export const hashAwal = p => bcrypt.hash(p, 6);
export const hashBaru = p => bcrypt.hash(p, 10);
