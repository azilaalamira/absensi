/* Komponen UI bersama: escape HTML, dialog, tampilan password awal (sekali tampil), unduh berkas. Dimuat sebelum crud.js. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const cap = s => (s ? s.charAt(0) + s.slice(1).toLowerCase() : '');
const AKTIF = [{ value: 'true', label: 'Aktif' }, { value: 'false', label: 'Nonaktif' }];

function unduhBlob(blob, nama) {
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = nama; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
/** Dialog sementara: dibuat, dibuka, dan dihapus otomatis saat ditutup. */
function dialogBaru(html, lebar = 520, kelas = '') {
  const d = document.createElement('dialog');
  d.className = kelas; d.style.width = `min(${lebar}px,94vw)`; d.innerHTML = html;
  document.body.appendChild(d); d.addEventListener('close', () => d.remove()); d.showModal();
  return d;
}
const csvSel = v => `"${String(v ?? '').replace(/"/g, '""')}"`;

/** Isi wadah dengan tabel akun + tombol Salin / Unduh CSV / Cetak. items: [{ nama, username, password, kelas? }] */
function isiKredensial(el, items) {
  el.innerHTML = `<div class="overflow-x-auto" style="max-height:46vh"><table class="tbl"><thead><tr><th>Nama</th><th>Username</th><th>Password awal</th></tr></thead><tbody>
    ${items.map(i => `<tr><td>${esc(i.nama)}${i.kelas ? `<br><span class="text-xs text-gray-400">${esc(i.kelas)}</span>` : ''}</td><td class="sandi">${esc(i.username)}</td><td class="sandi">${esc(i.password)}</td></tr>`).join('')}</tbody></table></div>
    <div class="flex flex-wrap gap-2 mt-3 no-print"><button type="button" class="btn" data-k="salin"><span class="ms">content_copy</span>Salin</button>
    <button type="button" class="btn" data-k="csv"><span class="ms">download</span>Unduh CSV</button><button type="button" class="btn" data-k="cetak"><span class="ms">print</span>Cetak</button></div>`;
  el.querySelector('[data-k=salin]').onclick = async () => {
    const teks = items.map(i => `${i.nama}\t${i.username}\t${i.password}`).join('\n');
    try { await navigator.clipboard.writeText(teks); toast('Daftar akun disalin'); } catch (e) { toast('Tidak bisa menyalin otomatis. Gunakan Unduh CSV.'); }
  };
  el.querySelector('[data-k=csv]').onclick = () => unduhBlob(new Blob(['\ufeff' + ['Nama,Username,Password awal', ...items.map(i => [i.nama, i.username, i.password].map(csvSel).join(','))].join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'akun-baru.csv');
  el.querySelector('[data-k=cetak]').onclick = () => window.print();
}
/** Tampilkan password awal. Hanya muncul sekali: backend tidak menyimpan versi yang bisa dibaca. */
function tampilKredensial(items, judul = 'Akun siap dipakai') {
  return new Promise(res => {
    const d = dialogBaru(`<div class="p-6 grid gap-3"><h2 class="text-lg font-extrabold">${esc(judul)}</h2>
      <p class="text-sm bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl p-3"><b>Catat sekarang.</b> Password awal hanya ditampilkan sekali dan tidak bisa dilihat lagi. Pengguna wajib menggantinya saat login pertama.</p>
      <div id="kr"></div><div class="flex justify-end no-print"><button type="button" class="btn btn-p" id="kr-ok">Sudah saya catat</button></div></div>`, 600, 'kredensial');
    isiKredensial(d.querySelector('#kr'), items);
    d.querySelector('#kr-ok').onclick = () => d.close(); d.addEventListener('close', res);
  });
}
/** Minta password baru lewat dialog. Mengembalikan teks atau null bila dibatalkan. */
function mintaPassword(judul) {
  return new Promise(res => {
    let hasil = null;
    const d = dialogBaru(`<form class="p-6 grid gap-4"><h2 class="text-lg font-extrabold">${esc(judul)}</h2>
      <label class="text-sm font-semibold">Password baru (minimal 8 karakter)<input name="p" type="password" class="inp mt-1" autocomplete="new-password" required minlength="8"></label>
      <p class="text-xs text-gray-500">Pengguna wajib menggantinya saat login berikutnya.</p>
      <div class="flex justify-end gap-2"><button type="button" class="btn" data-b>Batal</button><button class="btn btn-p">Reset</button></div></form>`, 440);
    d.querySelector('[data-b]').onclick = () => d.close();
    d.querySelector('form').onsubmit = e => { e.preventDefault(); hasil = e.target.elements.p.value; d.close(); };
    d.addEventListener('close', () => res(hasil));
  });
}
/** Reset password akun siswa/guru (body kosong -> server membuat password awal acak) lalu tampilkan. */
async function resetAkun(userId, nama, username) {
  if (!confirm(`Reset password ${nama}? Password awal yang baru akan dibuat dan password lama tidak berlaku lagi.`)) return;
  const r = await api(`/pengguna/${userId}/reset-password`, { method: 'POST', body: {} });
  await tampilKredensial([{ nama, username, password: r.passwordAwal }], 'Password direset');
}