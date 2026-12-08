/* Penghubung ke backend + penyimpanan sesi login.
   Alamat API mengikuti alamat halaman (lokal: host sama port 3000; domain/tunnel: alamat yang sama jalur /api); ubah window.API_URL bila berbeda.
   Untuk uji lewat tunnel HTTPS: buka halaman dengan ?api=https://alamat-backend/api (disimpan di browser itu); ?api=reset untuk menghapus. */
const API = (() => {
  try {
    const q = new URLSearchParams(location.search).get('api');
    if (q === 'reset') localStorage.removeItem('API_URL_UJI');
    else if (q && /^https?:\/\//i.test(q)) localStorage.setItem('API_URL_UJI', q.replace(/\/$/, ''));
    const simpan = localStorage.getItem('API_URL_UJI');
    if (!window.API_URL && simpan) return simpan;
  } catch (e) { /* penyimpanan browser tidak tersedia: pakai alamat bawaan */ }
  if (window.API_URL) return window.API_URL;
  // Halaman dilayani dari lingkungan pengembangan (Live Server di localhost/IP lokal, port selain 3000): API ada di host yang sama port 3000.
  // Selain itu (domain/tunnel, atau halaman dibuka dari backend sendiri): API ada di alamat yang sama, jalur /api.
  const lokal = /^(localhost|127\.0\.0\.1|\[::1\]|(10|192\.168)\.\d+\.\d+(\.\d+)?|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(location.hostname);
  if (location.protocol.startsWith('http') && !(lokal && location.port !== '3000')) return location.origin + '/api';
  return `${location.protocol.startsWith('http') ? location.protocol : 'http:'}//${location.hostname || 'localhost'}:3000/api`;
})();
const BASE = document.currentScript && document.currentScript.src ? new URL('../../', document.currentScript.src).href : ''; // folder web/
window.toast = window.toast || (() => {}); // cadangan; diganti notifikasi asli oleh layout.js
window.pergi = window.pergi || (u => { location.href = u; });

/* Halaman awal tiap peran. Tambahkan baris baru di sini saat halaman peran lain selesai (guru, siswa, kepala sekolah). */
const HOME = { ADMIN: 'admin/dashboard.html', GURU: 'guru/beranda.html', SISWA: 'siswa/beranda.html', KEPSEK: 'kepsek/beranda.html' };
const urlHalaman = p => BASE + p;
const homeUrl = role => (HOME[role] ? urlHalaman(HOME[role]) : null);
const getUser = () => { try { return JSON.parse(localStorage.getItem('user')); } catch (e) { return null; } };
const simpanSesi = (token, u) => { localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify({ name: u.nama, role: u.role, mustChangePassword: !!u.mustChangePassword })); };
/** ID perangkat ini (dibuat sekali, disimpan di browser, tidak ikut terhapus saat keluar). Dipakai untuk aturan satu HP satu siswa. */
const idPerangkat = () => {
  try {
    let v = localStorage.getItem('perangkat');
    if (!v) { v = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)); localStorage.setItem('perangkat', v); }
    return v;
  } catch (e) { return null; }
};
const hapusSesi = () => { localStorage.removeItem('token'); localStorage.removeItem('user'); };
/** Tujuan setelah login: hanya jalur halaman internal (cegah pengalihan ke situs lain). */
const nextAman = v => (v && /^(admin|guru|siswa|kepsek)\/[a-z-]+\.html(\?[\w=&%.-]*)?$/i.test(v) ? v : null);

function sesiBerakhir(token) { if (token) { hapusSesi(); pergi(urlHalaman('login.html')); } }
const putus = () => new Error('Tidak dapat terhubung ke server. Pastikan backend berjalan (npm run dev).');

/** Panggilan JSON. body boleh objek (dikirim sebagai JSON) atau FormData (unggah berkas; header diisi browser). */
async function api(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem('token'), form = typeof FormData !== 'undefined' && body instanceof FormData;
  let res;
  try {
    res = await fetch(API + path, {
      method,
      headers: { ...(!form && body !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }) },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
  } catch (e) { throw putus(); }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) sesiBerakhir(token);
  if (res.status === 403 && data.code === 'GANTI_PASSWORD') pergi(urlHalaman('ganti-password.html'));
  if (!res.ok) { const e = new Error(data.message || 'Terjadi kesalahan'); e.details = data.errors; e.status = res.status; e.data = data; throw e; }
  return data;
}
/** Unduh berkas (mis. template Excel) dengan token; mengembalikan Blob. */
async function apiBlob(path) {
  const token = localStorage.getItem('token');
  let res;
  try { res = await fetch(API + path, { headers: token ? { Authorization: 'Bearer ' + token } : {} }); } catch (e) { throw putus(); }
  if (res.status === 401) sesiBerakhir(token);
  if (!res.ok) { const d = await res.json().catch(() => ({})); const e = new Error(d.message || 'Gagal mengunduh berkas'); e.status = res.status; throw e; }
  return res.blob();
}
const errText = e => (e.details ? Object.entries(e.details).map(([k, v]) => `${k}: ${v}`).join(', ') : e.message);