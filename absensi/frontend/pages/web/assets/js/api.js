/* Penghubung ke backend. Ubah API_URL jika alamat/port backend berbeda. */
const API = window.API_URL || 'http://localhost:3000/api';
const LOGIN_URL = document.currentScript && document.currentScript.src ? new URL('../../login.html', document.currentScript.src).href : 'login.html';

window.toast = window.toast || (() => {}); // cadangan; diganti notifikasi asli oleh layout.js

async function api(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem('token');
  let res;
  try {
    res = await fetch(API + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) { throw new Error('Tidak dapat terhubung ke server. Pastikan backend berjalan (npm run dev).'); }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) { localStorage.removeItem('token'); localStorage.removeItem('user'); location.href = LOGIN_URL; }
  if (!res.ok) { const e = new Error(data.message || 'Terjadi kesalahan'); e.details = data.errors; throw e; }
  return data;
}
const errText = e => (e.details ? Object.entries(e.details).map(([k, v]) => `${k}: ${v}`).join(', ') : e.message);
