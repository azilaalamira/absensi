// Semua perhitungan hari/jam memakai zona waktu sekolah (Pengaturan.zonaWaktu), bukan zona server atau perangkat siswa.
// Hari sekolah: Senin-Jumat. Sabtu dan Minggu otomatis libur (tidak ada sesi absensi, tidak perlu dimasukkan ke Hari Libur).
const HARI = { Monday: 'SENIN', Tuesday: 'SELASA', Wednesday: 'RABU', Thursday: 'KAMIS', Friday: 'JUMAT' };
const LIBUR_PEKAN = { Saturday: 'Hari Sabtu', Sunday: 'Hari Minggu' };

/** -> { tanggal: 'YYYY-MM-DD', hari: 'SENIN'..'JUMAT' | null (Sabtu/Minggu), liburPekan: 'Hari Sabtu' | 'Hari Minggu' | null, menit: menit sejak 00:00 (pecahan bila ada detik) } */
export function waktuSekolah(zona = 'Asia/Jakarta', now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'long',
  }).formatToParts(now).map(x => [x.type, x.value]));
  return { tanggal: `${p.year}-${p.month}-${p.day}`, hari: HARI[p.weekday] || null, liburPekan: LIBUR_PEKAN[p.weekday] || null, menit: +p.hour * 60 + +p.minute + +p.second / 60 };
}
/** Kolom DATE disimpan sebagai tengah malam UTC dari tanggal kalender sekolah. */
export const tglDate = s => new Date(s + 'T00:00:00.000Z');
export const keMenit = hhmm => { const [h, m] = hhmm.split(':'); return +h * 60 + +m; };

const p2 = n => String(n).padStart(2, '0');
/** Tanggal YYYY-MM-DD +/- n hari (murni kalender, tanpa zona waktu). */
export const tambahHari = (s, n) => new Date(tglDate(s).getTime() + n * 86400000).toISOString().slice(0, 10);
export const selisihHari = (a, b) => Math.round((tglDate(b) - tglDate(a)) / 86400000);
/** Awal hari (inklusif) dan awal hari berikutnya (eksklusif) dari tanggal kalender sekolah, dalam UTC — untuk menyaring kolom waktu seperti createdAt. */
export function rentangUTC(tanggal, zona = 'Asia/Jakarta') {
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(new Intl.DateTimeFormat('en-US', { timeZone: zona, timeZoneName: 'longOffset' }).format(tglDate(tanggal)) || '');
  const offset = m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +(m[3] || 0)) : 0;
  const awal = new Date(tglDate(tanggal).getTime() - offset * 60000);
  return [awal, new Date(awal.getTime() + 86400000)];
}
/** Waktu untuk ekspor/tampilan: 'DD/MM/YYYY HH:mm:ss' di zona sekolah (bukan zona server). */
export function formatWaktu(d, zona = 'Asia/Jakarta') {
  if (!d) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second}`;
}
export const awalBulan = s => s.slice(0, 8) + '01';
export const akhirBulan = s => { const [y, m] = s.split('-').map(Number); return `${s.slice(0, 8)}${p2(new Date(Date.UTC(y, m, 0)).getUTCDate())}`; };