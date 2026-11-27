import { HttpError } from './http.js';

const KEMBAR = 6371000; // jari-jari bumi (meter)
const rad = d => d * Math.PI / 180;
/** Jarak dua titik koordinat (meter), rumus haversine. */
export const jarakMeter = (lat1, lng1, lat2, lng2) => {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * KEMBAR * Math.asin(Math.sqrt(a));
};

export const MAKS_AKURASI = 200;   // GPS dengan perkiraan galat di atas ini (meter) dianggap terlalu lemah
const KELONGGARAN = 50;            // galat GPS yang dimaafkan paling banyak segini (meter)
const angka = v => ((typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v)) ? Number(v) : null);

/** Periksa posisi siswa saat absen QR. Hanya berlaku untuk absen QR; izin/sakit memakai jalur pengajuan dan tidak diperiksa.
 *  Mengembalikan { jarak } (meter, dibulatkan) bila koordinat diterima, atau null bila tidak ada. Melempar HttpError bila aturan lokasi wajib tidak terpenuhi. */
export function periksaLokasi(peng, body = {}) {
  const wajib = peng.lokasiWajib && peng.sekolahLat !== null && peng.sekolahLng !== null; // wajib tapi titik sekolah belum diisi: dilewati
  const lat = angka(body.lat), lng = angka(body.lng), akurasi = angka(body.akurasi);
  const sah = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  if (!sah) {
    if (wajib) throw new HttpError(400, 'Lokasi diperlukan untuk absen. Izinkan akses lokasi di browser, aktifkan GPS, lalu pindai ulang QR.', undefined, 'LOKASI_DIPERLUKAN');
    return null;
  }
  if (peng.sekolahLat === null || peng.sekolahLng === null) return null;
  const jarak = Math.round(jarakMeter(lat, lng, peng.sekolahLat, peng.sekolahLng));
  if (wajib) {
    if (akurasi !== null && akurasi > MAKS_AKURASI) throw new HttpError(400, `Sinyal GPS terlalu lemah (galat sekitar ${Math.round(akurasi)} m). Coba lagi di tempat terbuka atau dekat jendela.`, undefined, 'LOKASI_LEMAH');
    if (jarak - Math.min(akurasi || 0, KELONGGARAN) > peng.radiusMeter) throw new HttpError(403, `Anda berada sekitar ${jarak} m dari sekolah. Absen hanya bisa dalam radius ${peng.radiusMeter} m.`, undefined, 'LOKASI_JAUH');
  }
  return { jarak };
}