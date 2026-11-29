/* Daftar Siswa (guru dan kepsek): kartu siswa dengan foto, NIS, persen kehadiran, dan penanda perlu perhatian.
   Guru: kelas yang diwalikan/diajar. Kepsek: tiap kelas, atau "Semua kelas" (dimuat per kelas lalu digabung, pencarian berlaku se-sekolah).
   Wadah: <div id="ds">. Dimuat setelah api.js, ui.js, absensi.js, layout.js. Klik kartu membuka detail siswa di halaman Rekap (riwayat, koreksi, reset perangkat).
   Data: /rekap/kelas-saya, /rekap/kelas?kelasId=&bulan= | tahunAjaranId=, foto siswa: /foto/siswa/:id (dengan token, ditampilkan sebagai gambar). */
const DS_PER_HALAMAN = 24;
const DS_PARALEL = 6; // permintaan kelas yang berjalan bersamaan pada mode "Semua kelas"
function mulaiDaftarSiswa() {
  const root = document.getElementById('ds'), user = getUser();
  if (!root || !user || !localStorage.getItem('token')) return;
  document.head.insertAdjacentHTML('beforeend', `<style>
.ds-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(max(290px,calc((100% - 48px)/4)),1fr));gap:16px}
.ds-c{display:flex;gap:16px;align-items:flex-start;padding:18px;border:1px solid #E2E8F0;border-radius:22px;background:#fff;text-decoration:none;color:inherit;box-shadow:0 2px 12px -6px rgba(15,23,42,.12);transition:box-shadow .15s,transform .15s,border-color .15s}
.ds-c:hover{box-shadow:0 12px 28px -10px rgba(15,23,42,.22);transform:translateY(-2px);border-color:#BBF7D0}
.ds-c.bad{border-left:4px solid #DC2626}
.ds-f{width:76px;height:76px;border-radius:50%;flex:none;background:#DCFCE7;color:#166534;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:24px;overflow:hidden;border:3px solid #fff;box-shadow:0 0 0 1px #D1FAE5}
.ds-f.p{background:#FCE7F3;color:#9D174D;box-shadow:0 0 0 1px #FBCFE8}
.ds-f img{width:100%;height:100%;object-fit:cover}
.ds-n{font-weight:800;font-size:15.5px;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.ds-bar{height:7px;border-radius:99px;background:#E2E8F0;overflow:hidden;margin-top:7px}.ds-bar i{display:block;height:100%;border-radius:99px}
.ds-tg{display:inline-block;font-size:11px;font-weight:700;padding:2px 9px;border-radius:99px;background:#FEE2E2;color:#B91C1C}.ds-tgs{display:flex;flex-wrap:wrap;gap:4px;margin-top:9px}
.ds-kl{display:inline-block;font-size:11px;font-weight:700;padding:1px 8px;border-radius:8px;background:#F1F5F9;color:#475569;margin-top:3px}
.ds-fl{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.ds-fl select,.ds-fl input[type=search]{height:44px;border:1px solid #E2E8F0;border-radius:12px;padding:0 12px;background:#fff;font-size:14px}
.ds-fl .cr{flex:1;min-width:180px}
.ds-ss{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px}
.ds-sc{background:#fff;border-radius:18px;padding:16px 18px 14px;box-shadow:0 4px 18px -8px rgba(15,23,42,.18);border-bottom:4px solid var(--w);display:flex;align-items:center;justify-content:space-between;gap:10px}
.ds-sc .lb{font-size:11px;font-weight:800;letter-spacing:.06em;color:#64748B;text-transform:uppercase}.ds-sc .n{font-size:30px;font-weight:800;line-height:1.1;margin-top:6px}.ds-sc .sb{font-size:11px;color:#94A3B8;margin-top:2px}
.ds-sc .ik{width:50px;height:50px;border-radius:14px;display:flex;align-items:center;justify-content:center;color:#fff;background:var(--w);flex:none}.ds-sc .ik .ms{font-size:27px}
.ds-pg{display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;margin-top:18px}
.ds-pg button{min-width:36px;height:36px;border:1px solid #E2E8F0;border-radius:10px;background:#fff;font-weight:700;font-size:13px;padding:0 10px}.ds-pg button.on{background:#16A34A;color:#fff;border-color:#16A34A}.ds-pg button:disabled{opacity:.4}
.ds-kh{display:flex;align-items:center;gap:16px;background:#fff;border:1px solid #E2E8F0;border-radius:20px;padding:16px 20px;box-shadow:0 2px 12px -6px rgba(15,23,42,.12)}.ds-kh .ik{width:52px;height:52px;border-radius:15px;background:#DCFCE7;color:#15803D;display:grid;place-items:center;flex:none}.ds-kh .ik .ms{font-size:28px}.ds-kh h3{font-size:18px;font-weight:800;line-height:1.2}.ds-kh .m{display:flex;flex-wrap:wrap;gap:4px 18px;margin-top:4px;font-size:13px;color:#475569}.ds-kh .m span{display:inline-flex;align-items:center;gap:5px}.ds-kh .m .ms{font-size:17px;color:#64748B}.ds-pr{height:6px;border-radius:99px;background:#E2E8F0;overflow:hidden;margin:12px auto 0;max-width:320px}.ds-pr i{display:block;height:100%;background:#16A34A;transition:width .2s}
</style>`);
  const $ = s => root.querySelector(s), kepsek = user.role === 'KEPSEK';
  const halamanRekap = kepsek ? 'rekap-sekolah.html' : 'rekap-kelas.html'; // detail siswa dibuka di halaman Rekap sesuai peran
  let kelas = [], ta = [], data = null, cari = '', hanyaP = false, urut = 'nama', halaman = 1, semua = false, seq = 0;
  const fotoCache = new Map(), warna = p => (p === null || p === undefined ? '#94A3B8' : p >= 90 ? '#16A34A' : p >= 75 ? '#D97706' : '#DC2626');
  const alasan = (k, s) => (k === 'PERSEN_RENDAH' ? `Di bawah ${data.ambang.kehadiran}%` : k === 'SERING_TERLAMBAT' ? `Terlambat ${s.terlambat}×` : `Alpa ${s.alpa}×`);
  const inisial = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
  const stat = (lb, n, sb, ik, w, wn) => `<div class="ds-sc" style="--w:${w}"><div><div class="lb">${lb}</div><div class="n" style="color:${wn || '#0F172A'}">${n}</div><div class="sb">${sb}</div></div><div class="ik"><span class="ms">${ik}</span></div></div>`;

  root.innerHTML = `<div class="grid gap-4">
    <div class="card p-4"><div class="ds-fl">
      <select id="dk" class="cr" aria-label="Kelas"></select>
      <select id="dp" aria-label="Periode"><option value="bulan">Bulan ini</option><option value="semester">Semester ini</option></select>
      <input id="dc" class="cr" type="search" placeholder="Cari nama atau NIS siswa" aria-label="Cari siswa">
      <select id="du" aria-label="Urutkan"><option value="nama">Urut nama</option><option value="rendah">Kehadiran terendah</option><option value="tinggi">Kehadiran tertinggi</option><option value="kelas">Urut kelas</option></select>
      <label class="flex items-center gap-2 text-sm font-semibold" style="white-space:nowrap"><input id="dh" type="checkbox" style="height:auto"> Perlu perhatian saja</label>
    </div></div>
    <div id="dk2"></div>
    <div id="dr" class="ds-ss"></div>
    <div id="dl"></div><div id="dg"></div></div>`;
  if (!kepsek) $('#du option[value="kelas"]').remove();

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
    const p = s => (s.persen === null ? (urut === 'tinggi' ? -1 : 999) : s.persen), nm = (a, b) => a.nama.localeCompare(b.nama);
    if (urut === 'rendah') l.sort((a, b) => p(a) - p(b) || nm(a, b)); else if (urut === 'tinggi') l.sort((a, b) => p(b) - p(a) || nm(a, b));
    else if (urut === 'kelas') l.sort((a, b) => String(a._kn || '').localeCompare(String(b._kn || ''), 'id', { numeric: true }) || nm(a, b));
    return l;
  }
  function gambar() {
    if (!data) return;
    const all = data.siswa.filter(s => s.aktif !== false), r = data.ringkasan, perlu = all.filter(s => s.perhatian.length).length, gab = data.semuaKelas;
    const kk = data.kelas, wali = kk.wali && kk.wali.nama;
    $('#dk2').innerHTML = gab ? '' : `<div class="ds-kh"><div class="ik"><span class="ms">school</span></div><div style="min-width:0"><h3>${esc(kk.nama)}</h3><div class="m">
      <span><span class="ms">person</span>Wali kelas: <b style="color:${wali ? '#0F172A' : '#B45309'}">${wali ? esc(wali) : 'belum ditentukan'}</b></span>
      ${kk.jurusan ? `<span><span class="ms">menu_book</span>${esc(kk.jurusan)}</span>` : ''}${kk.tingkat ? `<span><span class="ms">stairs</span>Kelas ${esc(kk.tingkat)}</span>` : ''}</div></div></div>`;
    const rendah = r.persen !== null && r.persen < data.ambang.kehadiran;
    $('#dr').innerHTML = stat(gab ? 'Siswa se-sekolah' : 'Siswa di kelas', all.length, gab ? `dari ${data.jumlahKelas} kelas` : 'siswa aktif', 'groups', '#16A34A')
      + stat('Kehadiran rata-rata', r.persen === null ? '-' : r.persen + '%', `ambang ${data.ambang.kehadiran}%`, 'query_stats', rendah ? '#EF4444' : '#3B82F6', rendah ? '#DC2626' : '#16A34A')
      + stat('Perlu perhatian', perlu, perlu ? 'lihat penanda merah di bawah' : 'semua aman', 'warning', perlu ? '#EF4444' : '#16A34A', perlu ? '#DC2626' : '#16A34A')
      + stat(gab ? 'Sesi ditutup' : 'Sesi ditutup', data.totalSesi, gab ? 'jumlah dari semua kelas' : 'di periode ini', 'event_available', '#F59E0B');
    const l = daftarTersaring(), total = l.length, hal = semua ? 1 : Math.min(halaman, Math.max(1, Math.ceil(total / DS_PER_HALAMAN)));
    const tampil = semua ? l : l.slice((hal - 1) * DS_PER_HALAMAN, hal * DS_PER_HALAMAN);
    if (!all.length) { $('#dl').innerHTML = `<div class="card p-8 text-center text-gray-500">Belum ada siswa aktif di ${gab ? 'sekolah ini' : 'kelas ini'}.</div>`; $('#dg').innerHTML = ''; return; }
    if (!total) { $('#dl').innerHTML = `<div class="card p-8 text-center text-gray-500">Tidak ada siswa yang cocok dengan pencarian atau filter.</div>`; $('#dg').innerHTML = ''; return; }
    $('#dl').innerHTML = `<div class="ds-grid">${tampil.map(s => `<a class="ds-c ${s.perhatian.length ? 'bad' : ''}" href="${halamanRekap}?kelas=${s._k}&siswa=${s.id}" title="Buka detail ${esc(s.nama)}">
      <div class="ds-f ${s.jk === 'P' ? 'p' : ''}" data-f="${s.id}">${esc(inisial(s.nama))}</div>
      <div style="min-width:0;flex:1"><div class="ds-n">${esc(s.nama)}</div><div class="text-xs text-gray-500 mt-0.5">NIS ${esc(s.nis)}</div>${gab ? `<span class="ds-kl">${esc(s._kn)}</span>` : ''}
        <div class="flex items-center justify-between mt-2 text-xs"><span class="text-gray-500">Kehadiran</span><b style="color:${warna(s.persen)};font-size:13px">${s.persen === null ? '-' : s.persen + '%'}</b></div>
        <div class="ds-bar"><i style="width:${s.persen || 0}%;background:${warna(s.persen)}"></i></div>
        ${s.perhatian.length ? `<div class="ds-tgs">${s.perhatian.map(k => `<span class="ds-tg">${esc(alasan(k, s))}</span>`).join('')}</div>` : ''}</div></a>`).join('')}</div>`;
    root.querySelectorAll('[data-f]').forEach(el => { const x = tampil.find(z => z.id === +el.dataset.f); if (x && x.kelasId === x._k) muatFoto(el, x.id); }); // siswa pindahan (kelas lain) tidak boleh diambil fotonya
    const hm = Math.ceil(total / DS_PER_HALAMAN);
    $('#dg').innerHTML = total <= DS_PER_HALAMAN ? '' : `<div class="ds-pg"><span class="text-sm text-gray-500">${semua ? `Menampilkan semua ${total} siswa` : `Menampilkan ${(hal - 1) * DS_PER_HALAMAN + 1}–${Math.min(hal * DS_PER_HALAMAN, total)} dari ${total} siswa`}</span>
      <div class="flex flex-wrap gap-1.5">${semua ? '' : `<button data-h="${hal - 1}" ${hal <= 1 ? 'disabled' : ''}>‹</button>${Array.from({ length: hm }, (_, i) => `<button data-h="${i + 1}" class="${i + 1 === hal ? 'on' : ''}">${i + 1}</button>`).join('')}<button data-h="${hal + 1}" ${hal >= hm ? 'disabled' : ''}>›</button>`}
      <button data-all="1" style="padding:0 14px">${semua ? `Tampilkan per halaman (${DS_PER_HALAMAN})` : 'Tampilkan semua'}</button></div></div>`;
  }
  const periode = () => ($('#dp').value === 'semester' && ta.length ? `tahunAjaranId=${ta[0].id}` : `bulan=${new Date().toISOString().slice(0, 7)}`);
  const tandai = (r, k) => r.siswa.forEach(s => { s._k = k.id; s._kn = k.nama; });
  async function muat() {
    const id = $('#dk').value; if (!id) { $('#dl').innerHTML = `<div class="card p-8 text-center text-gray-500">Anda belum memiliki kelas yang diwalikan atau diajar.</div>`; $('#dr').innerHTML = ''; return; }
    const my = ++seq, per = periode();
    if (id === 'semua') return muatSemua(my, per);
    $('#dl').innerHTML = `<div class="card p-8 text-center text-gray-400">Memuat…</div>`;
    try { const r = await api(`/rekap/kelas?kelasId=${id}&${per}`); if (my !== seq) return; tandai(r, r.kelas); r.semuaKelas = false; data = r; halaman = 1; gambar(); }
    catch (e) { if (my === seq) $('#dl').innerHTML = `<div class="card p-8 text-center text-red-600">${esc(errText(e))}</div>`; }
  }
  // Mode "Semua kelas" (kepsek): tiap kelas dimuat paralel terbatas, lalu digabung menjadi satu daftar.
  async function muatSemua(my, per) {
    const hasil = [], antri = [...kelas]; let selesai = 0, galat = null;
    const bar = () => { $('#dl').innerHTML = `<div class="card p-8 text-center text-gray-500">Memuat siswa dari ${kelas.length} kelas… ${selesai}/${kelas.length}<div class="ds-pr"><i style="width:${Math.round(selesai / kelas.length * 100)}%"></i></div></div>`; };
    bar(); $('#dr').innerHTML = '';
    await Promise.all(Array.from({ length: Math.min(DS_PARALEL, antri.length) }, async () => {
      while (antri.length && my === seq) {
        const k = antri.shift();
        try { const r = await api(`/rekap/kelas?kelasId=${k.id}&${per}`); tandai(r, k); hasil.push(r); } catch (e) { galat = e; }
        selesai++; if (my === seq) bar();
      }
    }));
    if (my !== seq) return;
    if (!hasil.length) { $('#dl').innerHTML = `<div class="card p-8 text-center text-red-600">${esc(errText(galat))}</div>`; return; }
    const sum = f => hasil.reduce((n, r) => n + (r.ringkasan[f] || 0), 0), h = sum('hadir'), t = sum('terlambat'), a = sum('alpa');
    const ringkasan = { hadir: h, terlambat: t, izin: sum('izin'), sakit: sum('sakit'), alpa: a, persen: h + t + a ? Math.round((h + t) / (h + t + a) * 1000) / 10 : null };
    data = { semuaKelas: true, jumlahKelas: hasil.length, ambang: hasil[0].ambang, totalSesi: hasil.reduce((n, r) => n + (r.totalSesi || 0), 0), ringkasan, siswa: hasil.flatMap(r => r.siswa), kelas: { id: 0, nama: 'Semua kelas' } };
    halaman = 1; gambar();
    if (galat) toast('Sebagian kelas gagal dimuat, daftar mungkin belum lengkap');
  }
  $('#dk').onchange = muat; $('#dp').onchange = muat;
  $('#dc').oninput = e => { cari = e.target.value; halaman = 1; gambar(); };
  $('#du').onchange = e => { urut = e.target.value; halaman = 1; gambar(); };
  $('#dh').onchange = e => { hanyaP = e.target.checked; halaman = 1; gambar(); };
  $('#dg').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.all) { semua = !semua; halaman = 1; } else halaman = +b.dataset.h; gambar(); if (!semua) root.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  (async () => {
    const [k, t] = await Promise.all([api('/rekap/kelas-saya').catch(() => ({ data: [] })), api('/tahun-ajaran?limit=100').catch(() => ({ data: [] }))]);
    kelas = k.data || []; ta = (t.data || []).filter(x => x.aktif);
    $('#dk').innerHTML = (kepsek && kelas.length > 1 ? '<option value="semua">Semua kelas</option>' : '') + kelas.map(c => `<option value="${c.id}">${esc(c.nama)}${user.role === 'GURU' && c.wali ? ' (wali kelas)' : ''}</option>`).join('');
    const awal = new URLSearchParams(location.search).get('kelas'); if (awal && kelas.some(c => String(c.id) === awal)) $('#dk').value = awal; else if (kepsek && kelas.length) $('#dk').value = kelas[0].id;
    muat();
  })();
}