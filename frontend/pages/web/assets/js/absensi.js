/* Pembantu bersama fitur absensi: lencana status, format tanggal/jam. Dimuat setelah ui.js dan sebelum layout.js. */
const STATUS_LABEL = {
  HADIR: 'Hadir', TERLAMBAT: 'Terlambat', IZIN: 'Izin', SAKIT: 'Sakit', ALPA: 'Alpa', BELUM: 'Belum absen',
  BELUM_DIBUKA: 'Belum dibuka', MENUNGGU_GURU: 'Menunggu guru', AKTIF: 'Sesi aktif', DITUTUP: 'Sesi ditutup', DIBUKA: 'Sesi dibuka',
};
const SUMBER_LABEL = { QR: 'Pindai QR', PENGAJUAN: 'Izin/sakit disetujui', MANUAL: 'Dikoreksi guru', SISTEM: 'Otomatis' };
const lencana = s => `<span class="st st-${esc(s)}">${esc(STATUS_LABEL[s] || s)}</span>`;

/** Jam "HH:mm" dari waktu ISO (UTC) pada zona tertentu; tanpa zona memakai zona perangkat. */
function fmtJam(iso, zona) {
  if (!iso) return '-';
  try { return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, ...(zona && { timeZone: zona }) }).format(new Date(iso)); } catch (e) { return '-'; }
}
/** Tanggal "YYYY-MM-DD" (atau ISO tanggal dari server) -> "24 Nov 2026". Tidak digeser zona waktu. */
function fmtTanggal(s) {
  if (!s) return '-';
  const d = new Date(String(s).slice(0, 10) + 'T00:00:00Z');
  return isNaN(d) ? '-' : new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
}
function fmtHariPanjang(s) {
  const d = new Date(String(s).slice(0, 10) + 'T00:00:00Z');
  return isNaN(d) ? '' : new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
}
/** Kode QR (8 karakter angka/huruf A-F) ditampilkan berkelompok: 4FCE 54F1. */
const kodeRapi = k => String(k || '').replace(/(.{4})(?=.)/g, '$1 ');
/** Bersihkan kode yang diketik/ditempel siswa: buang spasi dan tanda, huruf besar. */
const bersihKode = k => String(k || '').replace(/[^0-9a-f]/gi, '').toUpperCase();