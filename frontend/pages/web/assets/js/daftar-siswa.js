/* Daftar Siswa Kelas (guru): kartu siswa per kelas dengan foto, NIS, persen kehadiran, dan penanda perlu perhatian.
   Wadah: <div id="ds">. Dimuat setelah api.js, ui.js, absensi.js, layout.js. Klik kartu membuka detail siswa di halaman Rekap (riwayat, koreksi, reset perangkat).
   Data: /rekap/kelas-saya, /rekap/kelas?kelasId=&bulan= | tahunAjaranId=, foto siswa: /foto/siswa/:id (dengan token, ditampilkan sebagai blob). */
const DS_PER_HALAMAN = 24;
function mulaiDaftarSiswa() {
  const root = document.getElementById('ds'), user = getUser();
  if (!root || !user || !localStorage.getItem('token')) return;
  document.head.insertAdjacentHTML('beforeend', `<style>
.ds-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.ds-c{display:flex;gap:14px;align-items:flex-start;padding:14px;border:1px solid #E2E8F0;border-radius:18px;background:#fff;text-decoration:none;color:inherit;transition:box-shadow .15s,transform .15s,border-color .15s}
.ds-c:hover{box-shadow:0 8px 22px rgba(15,23,42,.08);transform:translateY(-1px);border-color:#BBF7D0}
.ds-c.bad{border-left:4px solid #DC2626}
.ds-f{width:60px;height:60px;border-radius:50%;flex:none;background:#DCFCE7;color:#166534;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px;overflow:hidden}
.ds-f.p{background:#FCE7F3;color:#9D174D}
.ds-f img{width:100%;height:100%;object-fit:cover}
.ds-n{font-weight:800;font-size:14.5px;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.ds-bar{height:6px;border-radius:99px;background:#E2E8F0;overflow:hidden;margin-top:7px}.ds-bar i{display:block;height:100%;border-radius:99px}
.ds-tg{display:inline-block;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:#FEE2E2;color:#B91C1C}.ds-tgs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.ds-fl{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.ds-fl select,.ds-fl input{height:42px;border:1px solid #E2E8F0;border-radius:12px;padding:0 12px;background:#fff;font-size:14px}
.ds-fl .cr{flex:1;min-width:180px}
.ds-st{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.ds-st>div{border:1px solid #E2E8F0;border-radius:16px;background:#fff;padding:14px 16px}.ds-st b{display:block;font-size:24px;line-height:1.2}.ds-st span{font-size:12px;color:#64748B}
.ds-pg{display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;margin-top:16px}
.ds-pg button{min-width:36px;height:36px;border:1px solid #E2E8F0;border-radius:10px;background:#fff;font-weight:700;font-size:13px;padding:0 10px}.ds-pg button.on{background:#16A34A;color:#fff;border-color:#16A34A}.ds-pg button:disabled{opacity:.4}
</style>`);
  const $ = s => root.querySelector(s);
  let kelas = [], ta = [], data = null, cari = '', hanyaP = false, urut = 'perhatian', halaman = 1, semua = false, seq = 0;
  const fotoCache = new Map(), warna = p => (p === null || p === undefined ? '#94A3B8' : p >= 90 ? '#16A34A' : p >= 75 ? '#D97706' : '#DC2626');
  const alasan = (k, s) => (k === 'PERSEN_RENDAH' ? `Di bawah ${data.ambang.kehadiran}%` : k === 'SERING_TERLAMBAT' ? `Terlambat ${s.terlambat}×` : `Alpa ${s.alpa}×`);
  const inisial = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();

  root.innerHTML = `<div class="grid gap-4">
    <div class="card p-4"><div class="ds-fl">
      <select id="dk" class="cr" aria-label="Kelas"></select>
      <select id="dp" aria-label="Periode"><option value="bulan">Bulan ini</option><option value="semester">Semester ini</option></select>
      <input id="dc" class="cr" type="search" placeholder="Cari nama atau NIS siswa" aria-label="Cari siswa">
      <select id="du" aria-label="Urutkan"><option value="perhatian">Perlu perhatian dulu</option><option value="nama">Urut nama</option><option value="rendah">Kehadiran terendah</option><option value="tinggi">Kehadiran tertinggi</option></select>
      <label class="flex items-center gap-2 text-sm font-semibold" style="white-space:nowrap"><input id="dh" type="checkbox" style="height:auto"> Perlu perhatian saja</label>
    </div></div>
    <div id="dr" class="ds-st"></div>
    <div id="dl"></div><div id="dg"></div></div>`;

  async function muatFoto(img, id) {
    try {
      if (!fotoCache.has(id)) fotoCache.set(id, apiBlob(`/foto/siswa/${id}`).then(b => (b.size ? URL.createObjectURL(b) : null)).catch(() => null));
      const u = await fotoCache.get(id);
      if (u && img.isConnected) img.innerHTML = `<img src="${u}" alt="" loading="lazy">`;
    } catch (e) { /* tampil inisial */ }
  }
  function daftarTersaring() {
    const q = cari.trim().toLowerCase();
    let l = data.siswa.filter(s => s.aktif !== false && (!q || s.nama.toLowerCase().includes(q) || String(s.nis).includes(q)) && (!hanyaP || s.perhatian.length));
    const p = s => (s.persen === null ? (urut === 'tinggi' ? -1 : 999) : s.persen);
    if (urut === 'perhatian') l.sort((a, b) => b.perhatian.length - a.perhatian.length || p(a) - p(b) || a.nama.localeCompare(b.nama));
    else if (urut === 'rendah') l.sort((a, b) => p(a) - p(b) || a.nama.localeCompare(b.nama)); else if (urut === 'tinggi') l.sort((a, b) => p(b) - p(a) || a.nama.localeCompare(b.nama));
    return l;
  }
  function gambar() {
    if (!data) return;
    const all = data.siswa.filter(s => s.aktif !== false), r = data.ringkasan, perlu = all.filter(s => s.perhatian.length).length;
    $('#dr').innerHTML = `<div><b>${all.length}</b><span>Siswa di kelas</span></div>
      <div><b style="color:${r.persen !== null && r.persen < data.ambang.kehadiran ? '#DC2626' : '#16A34A'}">${r.persen === null ? '-' : r.persen + '%'}</b><span>Kehadiran rata-rata</span></div>
      <div><b style="color:${perlu ? '#DC2626' : '#16A34A'}">${perlu}</b><span>Perlu perhatian</span></div>
      <div><b>${data.totalSesi}</b><span>Sesi ditutup di periode ini</span></div>`;
    const l = daftarTersaring(), total = l.length, hal = semua ? 1 : Math.min(halaman, Math.max(1, Math.ceil(total / DS_PER_HALAMAN)));
    const tampil = semua ? l : l.slice((hal - 1) * DS_PER_HALAMAN, hal * DS_PER_HALAMAN);
    if (!all.length) { $('#dl').innerHTML = `<div class="card p-8 text-center text-gray-500">Belum ada siswa aktif di kelas ini.</div>`; $('#dg').innerHTML = ''; return; }
    if (!total) { $('#dl').innerHTML = `<div class="card p-8 text-center text-gray-500">Tidak ada siswa yang cocok dengan pencarian atau filter.</div>`; $('#dg').innerHTML = ''; return; }
    $('#dl').innerHTML = `<div class="ds-grid">${tampil.map(s => `<a class="ds-c ${s.perhatian.length ? 'bad' : ''}" href="rekap-kelas.html?kelas=${data.kelas.id}&siswa=${s.id}" title="Buka detail ${esc(s.nama)}">
      <div class="ds-f ${s.jk === 'P' ? 'p' : ''}" data-f="${s.id}">${esc(inisial(s.nama))}</div>
      <div style="min-width:0;flex:1"><div class="ds-n">${esc(s.nama)}</div><div class="text-xs text-gray-500 mt-0.5">NIS ${esc(s.nis)}</div>
        <div class="flex items-center justify-between mt-2 text-xs"><span class="text-gray-500">Kehadiran</span><b style="color:${warna(s.persen)}">${s.persen === null ? '-' : s.persen + '%'}</b></div>
        <div class="ds-bar"><i style="width:${s.persen || 0}%;background:${warna(s.persen)}"></i></div>
        ${s.perhatian.length ? `<div class="ds-tgs">${s.perhatian.map(k => `<span class="ds-tg">${esc(alasan(k, s))}</span>`).join('')}</div>` : ''}</div></a>`).join('')}</div>`;
    root.querySelectorAll('[data-f]').forEach(el => { const x = tampil.find(z => z.id === +el.dataset.f); if (x && x.kelasId === data.kelas.id) muatFoto(el, x.id); }); // siswa pindahan (kelas lain) tidak boleh diambil fotonya
    const hm = Math.ceil(total / DS_PER_HALAMAN);
    $('#dg').innerHTML = total <= DS_PER_HALAMAN ? '' : `<div class="ds-pg"><span class="text-sm text-gray-500">${semua ? `Menampilkan semua ${total} siswa` : `Menampilkan ${(hal - 1) * DS_PER_HALAMAN + 1}–${Math.min(hal * DS_PER_HALAMAN, total)} dari ${total} siswa`}</span>
      <div class="flex flex-wrap gap-1.5">${semua ? '' : `<button data-h="${hal - 1}" ${hal <= 1 ? 'disabled' : ''}>‹</button>${Array.from({ length: hm }, (_, i) => `<button data-h="${i + 1}" class="${i + 1 === hal ? 'on' : ''}">${i + 1}</button>`).join('')}<button data-h="${hal + 1}" ${hal >= hm ? 'disabled' : ''}>›</button>`}
      <button data-all="1" style="padding:0 14px">${semua ? `Tampilkan per halaman (${DS_PER_HALAMAN})` : 'Tampilkan semua'}</button></div></div>`;
  }
  async function muat() {
    const id = $('#dk').value; if (!id) { $('#dl').innerHTML = `<div class="card p-8 text-center text-gray-500">Anda belum memiliki kelas yang diwalikan atau diajar.</div>`; $('#dr').innerHTML = ''; return; }
    const my = ++seq, per = $('#dp').value === 'semester' && ta.length ? `tahunAjaranId=${ta[0].id}` : `bulan=${new Date().toISOString().slice(0, 7)}`;
    $('#dl').innerHTML = `<div class="card p-8 text-center text-gray-400">Memuat…</div>`;
    try { const r = await api(`/rekap/kelas?kelasId=${id}&${per}`); if (my !== seq) return; data = r; halaman = 1; gambar(); }
    catch (e) { if (my === seq) $('#dl').innerHTML = `<div class="card p-8 text-center text-red-600">${esc(errText(e))}</div>`; }
  }
  $('#dk').onchange = muat; $('#dp').onchange = muat;
  $('#dc').oninput = e => { cari = e.target.value; halaman = 1; gambar(); };
  $('#du').onchange = e => { urut = e.target.value; halaman = 1; gambar(); };
  $('#dh').onchange = e => { hanyaP = e.target.checked; halaman = 1; gambar(); };
  $('#dg').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.all) { semua = !semua; halaman = 1; } else halaman = +b.dataset.h; gambar(); if (!semua) root.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  (async () => {
    const [k, t] = await Promise.all([api('/rekap/kelas-saya').catch(() => ({ data: [] })), api('/tahun-ajaran?limit=100').catch(() => ({ data: [] }))]);
    kelas = k.data || []; ta = (t.data || []).filter(x => x.aktif);
    $('#dk').innerHTML = kelas.map(c => `<option value="${c.id}">${esc(c.nama)}${c.wali ? ' (wali kelas)' : ''}</option>`).join('');
    const awal = new URLSearchParams(location.search).get('kelas'); if (awal && kelas.some(c => String(c.id) === awal)) $('#dk').value = awal;
    muat();
  })();
}