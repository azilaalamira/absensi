/* Dashboard monitoring kehadiran (admin, wali kelas, kepala sekolah). Wadah: <div id="dash">.
   Dimuat setelah api.js, ui.js, absensi.js, layout.js, koreksi.js dan Chart.js. Data diambil dari /dashboard/* dan /sesi/:id.
   Angka tren dan perbandingan hanya dari sesi yang sudah ditutup; angka "hari ini" ikut sesi yang sedang berjalan. */
const WARNA_STATUS = { hadir: '#16A34A', terlambat: '#F97316', izin: '#2563EB', sakit: '#9333EA', alpa: '#DC2626' };
const ALASAN_PERHATIAN = {
  PERSEN_RENDAH: a => `Kehadiran di bawah ${a.kehadiran}%`,
  SERING_TERLAMBAT: a => `Terlambat ${a.terlambat}x atau lebih`,
  ALPA_BERULANG: a => `Alpa ${a.alpa}x atau lebih`,
};
const KEADAAN_LABEL = { BELUM_DIBUKA: 'Belum dibuka', DIBUKA: 'Sesi aktif', DITUTUP: 'Sesi ditutup', TIDAK_DIBUKA: 'Tidak dibuka' };
const KEADAAN_WARNA = { DIBUKA: 'DIBUKA', TIDAK_DIBUKA: 'ALPA' };
const persenTeks = p => (p === null || p === undefined ? '-' : p + '%');

/** opsi: { rekapUrl, pengajuanUrl } -> tautan relatif ke halaman rekap dan pengajuan milik peran ini (pengajuanUrl kosong untuk kepala sekolah). */
function mulaiDashboard({ rekapUrl, pengajuanUrl }) {
  const root = document.getElementById('dash'), user = getUser();
  if (!root || !user || !localStorage.getItem('token')) return;
  const bolehKoreksi = user.role !== 'KEPSEK', adalahGuru = user.role === 'GURU';
  const $ = s => root.querySelector(s), grafik = {};
  const bulanIni = new Date().toLocaleDateString('sv-SE').slice(0, 7);
  let zona = '', kelasId = '', per = 'hari', hariPerhatian = 30, bulan = bulanIni, tandaHari = '', hariIni = null;

  root.innerHTML = `
    <div class="flex flex-wrap items-end gap-3 mb-4">
      <label class="text-sm font-semibold">Kelas<select id="kf" class="inp mt-1" style="min-width:210px"><option value="">${adalahGuru ? 'Semua kelas perwalian' : 'Semua kelas'}</option></select></label>
      <button type="button" class="btn" id="mu"><span class="ms">refresh</span>Muat ulang</button><span id="upd" class="text-xs text-gray-400"></span>
    </div>
    <div id="kosong" class="hidden card p-6 text-center text-gray-500"></div>
    <div id="isi">
      <div id="lib" class="hidden card p-3 mb-4 bg-blue-50 border-blue-200 text-blue-800 text-sm"></div>
      <div id="ring" class="flex flex-wrap gap-2 mb-3"></div>
      <div id="info" class="flex flex-wrap gap-2 mb-6 text-sm"></div>
      <h2 class="text-lg font-extrabold mb-2">Hari ini per kelas</h2>
      <div id="kls" class="grid gap-3 mb-8" style="grid-template-columns:minmax(0,1fr)"><div class="card p-6 text-center text-gray-400">Memuat...</div></div>
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2"><h2 class="text-lg font-extrabold">Tren kehadiran</h2>
        <select id="per" class="inp" style="max-width:170px" aria-label="Per"><option value="hari">Per hari (14 hari)</option><option value="minggu">Per minggu (8 minggu)</option><option value="bulan">Per bulan (12 bulan)</option></select></div>
      <div class="card p-4 mb-8"><div id="tren"></div></div>
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2"><h2 class="text-lg font-extrabold">Perbandingan antar kelas</h2>
        <input id="bl" type="month" class="inp" style="max-width:190px" aria-label="Bulan"></div>
      <div class="card p-4 mb-8"><div id="band"></div></div>
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2"><h2 class="text-lg font-extrabold">Siswa yang perlu perhatian</h2>
        <select id="hp" class="inp" style="max-width:170px" aria-label="Rentang"><option value="7">7 hari terakhir</option><option value="14">14 hari terakhir</option><option value="30" selected>30 hari terakhir</option><option value="60">60 hari terakhir</option><option value="90">90 hari terakhir</option></select></div>
      <p id="ap" class="text-xs text-gray-500 mb-2"></p>
      <div class="card overflow-x-auto"><table class="tbl"><thead><tr><th>Siswa</th><th>Kelas</th><th>Kehadiran</th><th>Terlambat</th><th>Alpa</th><th>Alasan</th></tr></thead><tbody id="pp"><tr><td colspan="6" class="text-center text-gray-400 py-8">Memuat...</td></tr></tbody></table></div>
    </div>`;
  $('#bl').value = bulan;

  const jam = iso => fmtJam(iso, zona);
  const galat = (el, e) => { el.innerHTML = `<p class="text-center text-red-600 py-6">${esc(errText(e))}</p>`; };
  const rekapLink = (kelas, siswa) => `${rekapUrl}?kelas=${kelas}${siswa ? '&siswa=' + siswa : ''}`;

  /* ---------- Hari ini ---------- */
  function gambarHari(d) {
    const s = d.ringkasan;
    $('#lib').classList.toggle('hidden', !d.hariLibur);
    $('#lib').textContent = d.hariLibur ? `${fmtHariPanjang(d.tanggal)} adalah hari libur (${d.hariLibur}). Tidak ada sesi absensi hari ini.` : '';
    $('#ring').innerHTML = [['HADIR', s.hadir], ['TERLAMBAT', s.terlambat], ['IZIN', s.izin], ['SAKIT', s.sakit], ['ALPA', s.alpa], ['BELUM', s.belum]]
      .map(([k, n]) => `<div class="cnt st ${k === 'BELUM' ? '' : 'st-' + k}">${n}<small>${esc(STATUS_LABEL[k])}</small></div>`).join('')
      + `<div class="cnt st" style="background:#fff;border:1px solid #E2E8F0;color:#1F2937">${persenTeks(s.persen)}<small>Kehadiran hari ini</small></div>`;
    $('#info').innerHTML = `<span class="st st-AKTIF">${d.sesiAktif} sesi aktif</span>`
      + (d.sesiTidakDibuka ? `<span class="st st-ALPA">${d.sesiTidakDibuka} sesi tidak dibuka guru</span>` : '')
      + (pengajuanUrl && d.pengajuanTertunda !== null ? `<a class="st st-MENUNGGU" href="${pengajuanUrl}" style="text-decoration:none">${d.pengajuanTertunda} pengajuan izin/sakit menunggu</a>` : '');
    $('#kls').innerHTML = d.kelas.length ? d.kelas.map(k => {
      const r = k.ringkasan;
      return `<div class="card p-4"><div class="flex flex-wrap items-center justify-between gap-2">
        <div><a class="font-extrabold" href="${rekapLink(k.id)}">${esc(k.nama)}</a> <span class="text-xs text-gray-500">${k.jumlahSiswa} siswa</span></div>
        <div class="flex flex-wrap items-center gap-1">${[['HADIR', r.hadir], ['TERLAMBAT', r.terlambat], ['IZIN', r.izin], ['SAKIT', r.sakit], ['ALPA', r.alpa]].map(([x, n]) => `<span class="st st-${x}">${n} ${esc(STATUS_LABEL[x])}</span>`).join('')}
        ${r.belum ? `<span class="st">${r.belum} belum absen</span>` : ''}<b class="ml-2">${persenTeks(r.persen)}</b></div></div>
        <div class="overflow-x-auto mt-3"><table class="tbl"><thead><tr><th>Jam</th><th>Mata pelajaran</th><th>Keadaan</th><th>H</th><th>T</th><th>I</th><th>S</th><th>A</th><th>Belum</th><th></th></tr></thead><tbody>
        ${k.sesi.map(j => `<tr><td class="whitespace-nowrap">${esc(j.jamMulai)}-${esc(j.jamSelesai)}</td><td><b>${esc(j.mapel)}</b><br><span class="text-xs text-gray-500">${esc(j.guru)}</span></td>
          <td><span class="st st-${esc(KEADAAN_WARNA[j.keadaan] || '')}">${esc(KEADAAN_LABEL[j.keadaan] || j.keadaan)}</span></td>
          ${['hadir', 'terlambat', 'izin', 'sakit', 'alpa', 'belum'].map(x => `<td>${j[x] === null ? '<span class="text-gray-300">-</span>' : j[x]}</td>`).join('')}
          <td>${j.sesiId ? `<button type="button" class="btn" data-sesi="${j.sesiId}">Detail</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="10" class="text-center text-gray-400 py-4">Tidak ada jadwal hari ini.</td></tr>'}
        </tbody></table></div></div>`;
    }).join('') : `<div class="card p-6 text-center text-gray-400">${d.hariLibur ? 'Hari libur.' : 'Tidak ada kelas atau jadwal untuk ditampilkan hari ini.'}</div>`;
    $('#upd').textContent = 'Diperbarui ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
  async function muatHari(diam) {
    try {
      const d = await api('/dashboard/hari-ini' + (kelasId ? '?kelasId=' + kelasId : '')), t = JSON.stringify(d);
      hariIni = d; if (diam && t === tandaHari) { $('#upd').textContent = 'Diperbarui ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); return; }
      tandaHari = t; gambarHari(d);
    } catch (e) { if (!diam) galat($('#kls'), e); }
  }

  /* ---------- Grafik ---------- */
  function buatGrafik(id, cfg) {
    if (grafik[id]) grafik[id].destroy();
    grafik[id] = new Chart($('#c-' + id).getContext('2d'), cfg);
  }
  const wadahGrafik = (id, tinggi) => { $('#' + id).innerHTML = `<div style="position:relative;height:${tinggi}px"><canvas id="c-${id}" role="img"></canvas></div>`; };
  const tabelCadangan = (judul, baris) => `<div class="overflow-x-auto"><table class="tbl"><thead><tr><th>${judul}</th><th>Kehadiran</th><th>Hadir</th><th>Terlambat</th><th>Izin</th><th>Sakit</th><th>Alpa</th></tr></thead><tbody>
    ${baris.map(r => `<tr><td>${esc(r.nama)}</td><td><b>${persenTeks(r.persen)}</b></td><td>${r.hadir}</td><td>${r.terlambat}</td><td>${r.izin}</td><td>${r.sakit}</td><td>${r.alpa}</td></tr>`).join('')}</tbody></table></div>`;
  const labelTren = l => per === 'bulan' ? new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(l + '-01T00:00:00Z'))
    : per === 'minggu' ? 'Mgg ' + l.slice(8) + '/' + l.slice(5, 7) : l.slice(8) + '/' + l.slice(5, 7);
  const ringkasTip = r => [`Hadir ${r.hadir}, Terlambat ${r.terlambat}`, `Izin ${r.izin}, Sakit ${r.sakit}, Alpa ${r.alpa}`];

  async function muatTren() {
    const el = $('#tren');
    try {
      const r = await api(`/dashboard/tren?per=${per}${kelasId ? '&kelasId=' + kelasId : ''}`);
      if (!r.seri.length) { el.innerHTML = '<p class="text-center text-gray-400 py-10">Belum ada data sesi yang ditutup pada periode ini.</p>'; return; }
      if (!window.Chart) { el.innerHTML = tabelCadangan('Periode', r.seri.map(x => ({ ...x, nama: labelTren(x.label) }))); return; }
      wadahGrafik('tren', 280);
      buatGrafik('tren', { type: 'line',
        data: { labels: r.seri.map(x => labelTren(x.label)), datasets: [{ label: 'Kehadiran (%)', data: r.seri.map(x => x.persen), borderColor: WARNA_STATUS.hadir, backgroundColor: 'rgba(22,163,74,.12)', fill: true, tension: .25, spanGaps: true, pointRadius: 3 }] },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' } } }, plugins: { legend: { display: false },
          tooltip: { callbacks: { label: c => 'Kehadiran: ' + persenTeks(c.parsed.y), afterLabel: c => ringkasTip(r.seri[c.dataIndex]) } } } } });
      $('#c-tren').setAttribute('aria-label', 'Grafik garis persentase kehadiran per ' + per);
    } catch (e) { galat(el, e); }
  }
  async function muatBanding() {
    const el = $('#band');
    try {
      const r = await api('/dashboard/perbandingan?bulan=' + bulan);
      if (!r.kelas.length) { el.innerHTML = '<p class="text-center text-gray-400 py-10">Belum ada data sesi yang ditutup pada bulan ini.</p>'; return; }
      if (!window.Chart) { el.innerHTML = tabelCadangan('Kelas', r.kelas); return; }
      wadahGrafik('band', Math.max(220, r.kelas.length * 34 + 70));
      buatGrafik('band', { type: 'bar',
        data: { labels: r.kelas.map(k => k.nama), datasets: [{ label: 'Kehadiran (%)', data: r.kelas.map(k => k.persen), backgroundColor: r.kelas.map(k => k.dibawahAmbang ? WARNA_STATUS.alpa : WARNA_STATUS.hadir), borderRadius: 6 }] },
        options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, scales: { x: { min: 0, max: 100, ticks: { callback: v => v + '%' } } }, plugins: { legend: { display: false },
          tooltip: { callbacks: { label: c => 'Kehadiran: ' + persenTeks(c.parsed.x), afterLabel: c => ringkasTip(r.kelas[c.dataIndex]) } } } } });
      $('#c-band').setAttribute('aria-label', 'Grafik batang persentase kehadiran per kelas');
      el.insertAdjacentHTML('beforeend', `<p class="text-xs text-gray-500 mt-2"><span style="color:${WARNA_STATUS.alpa}">&#9632;</span> Merah: di bawah ambang ${r.ambang}%. <span style="color:${WARNA_STATUS.hadir}">&#9632;</span> Hijau: memenuhi ambang.</p>`);
    } catch (e) { galat(el, e); }
  }

  /* ---------- Perlu perhatian ---------- */
  async function muatPerhatian() {
    try {
      const r = await api(`/dashboard/perlu-perhatian?hari=${hariPerhatian}&limit=50${kelasId ? '&kelasId=' + kelasId : ''}`);
      $('#ap').textContent = `Periode ${fmtTanggal(r.periode.dari)} sampai ${fmtTanggal(r.periode.sampai)}. Ambang diatur admin: kehadiran di bawah ${r.ambang.kehadiran}%, terlambat ${r.ambang.terlambat}x, alpa ${r.ambang.alpa}x.`;
      $('#pp').innerHTML = r.siswa.length ? r.siswa.map(s => `<tr>
        <td><a class="font-bold" href="${rekapLink(s.kelas ? s.kelas.id : '', s.id)}">${esc(s.nama)}</a><br><span class="text-xs text-gray-500">${esc(s.nis)}</span></td>
        <td>${s.kelas ? esc(s.kelas.nama) : '-'}</td><td class="font-bold">${persenTeks(s.persen)}</td><td>${s.terlambat}</td><td>${s.alpa}</td>
        <td class="flex flex-wrap gap-1">${s.alasan.map(a => `<span class="st st-ALPA">${esc((ALASAN_PERHATIAN[a] || (() => a))(r.ambang))}</span>`).join('')}</td></tr>`).join('')
        : '<tr><td colspan="6" class="text-center text-gray-400 py-8">Tidak ada siswa yang perlu perhatian pada periode ini.</td></tr>';
    } catch (e) { $('#pp').innerHTML = `<tr><td colspan="6" class="text-center text-red-600 py-8">${esc(errText(e))}</td></tr>`; }
  }

  /* ---------- Detail sesi (siapa yang belum absen) + koreksi ---------- */
  async function detailSesi(id) {
    let d; try { d = await api('/sesi/' + id); } catch (e) { toast(errText(e)); return; }
    let saring = d.ringkasan.BELUM > 0 ? 'belum' : 'semua';
    const dlg = dialogBaru(`<div class="p-5 grid gap-3" style="grid-template-columns:minmax(0,1fr)"><div class="flex items-start justify-between gap-3"><div id="dh"></div><button type="button" class="btn" data-x>Tutup</button></div>
      <div id="dc" class="flex flex-wrap gap-2"></div><div id="df" class="flex flex-wrap gap-2"></div>
      <div class="overflow-x-auto" style="max-height:52vh"><table class="tbl"><thead><tr><th>Siswa</th><th>Status</th><th>Absen</th><th>Keterangan</th>${bolehKoreksi ? '<th></th>' : ''}</tr></thead><tbody id="dt"></tbody></table></div></div>`, 780);
    const gambar = () => {
      const r = d.ringkasan;
      dlg.querySelector('#dh').innerHTML = `<p class="text-lg font-extrabold">${esc(d.mapel)} &middot; ${esc(d.kelas.nama)}</p>
        <p class="text-sm text-gray-500">${esc(d.jamMulai)}-${esc(d.jamSelesai)} &middot; ${esc(d.guru)} &middot; ${d.aktif ? 'Sesi sedang dibuka' : d.status === 'DITUTUP' ? 'Sesi ditutup' : 'Sesi ' + esc(String(d.status).toLowerCase())}</p>`;
      dlg.querySelector('#dc').innerHTML = ['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA', 'BELUM'].map(k => `<div class="cnt st ${k === 'BELUM' ? '' : 'st-' + k}">${r[k] ?? 0}<small>${esc(STATUS_LABEL[k])}</small></div>`).join('');
      dlg.querySelector('#df').innerHTML = [['belum', `Belum absen (${r.BELUM ?? 0})`], ['semua', `Semua (${d.siswa.length})`]].map(([k, t]) => `<button type="button" class="btn ${saring === k ? 'btn-p' : ''}" data-f="${k}">${t}</button>`).join('');
      const baris = d.siswa.filter(s => saring === 'semua' || s.status === 'BELUM');
      dlg.querySelector('#dt').innerHTML = baris.length ? baris.map(s => `<tr><td>${esc(s.nama)}<br><span class="text-xs text-gray-400">${esc(s.nis)}</span></td><td>${lencana(s.status)}</td>
        <td>${s.waktuAbsen ? jam(s.waktuAbsen) : '-'}</td><td class="text-xs text-gray-500">${s.sumber ? esc(SUMBER_LABEL[s.sumber] || s.sumber) : '-'}${s.catatan ? '<br>' + esc(s.catatan) : ''}</td>
        ${bolehKoreksi ? `<td><button type="button" class="btn" data-k="${s.id}" title="Koreksi status"><span class="ms">edit</span></button></td>` : ''}</tr>`).join('')
        : `<tr><td colspan="${bolehKoreksi ? 5 : 4}" class="text-center text-gray-400 py-8">${saring === 'belum' ? 'Semua siswa sudah tercatat.' : 'Belum ada siswa di kelas ini.'}</td></tr>`;
    };
    gambar();
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    dlg.addEventListener('click', e => {
      const f = e.target.closest('button[data-f]'), k = e.target.closest('button[data-k]');
      if (f) { saring = f.dataset.f; gambar(); }
      else if (k) {
        const s = d.siswa.find(x => x.id === +k.dataset.k); if (!s) return;
        dialogKoreksi({ sesiId: id, siswaId: s.id, nama: s.nama, konteks: `${d.mapel} - ${d.kelas.nama}`, status: s.status,
          onSaved: async () => { try { d = await api('/sesi/' + id); gambar(); } catch (x) { /* dialog tetap tampil dengan data lama */ } tandaHari = ''; muatHari(); } });
      }
    });
  }

  /* ---------- Pemasangan ---------- */
  $('#kls').onclick = e => { const b = e.target.closest('button[data-sesi]'); if (b) detailSesi(+b.dataset.sesi); };
  $('#kf').onchange = e => { kelasId = e.target.value; tandaHari = ''; muatSemua(); };
  $('#mu').onclick = () => { tandaHari = ''; muatSemua(); };
  $('#per').onchange = e => { per = e.target.value; muatTren(); };
  $('#bl').onchange = e => { if (e.target.value) { bulan = e.target.value; muatBanding(); } };
  $('#hp').onchange = e => { hariPerhatian = +e.target.value; muatPerhatian(); };
  const muatSemua = () => { muatHari(); muatTren(); muatBanding(); muatPerhatian(); };

  (async () => {
    try { zona = (await api('/pengaturan')).zonaWaktu || ''; } catch (e) { /* jam memakai zona perangkat */ }
    try {
      const k = await api('/rekap/kelas-saya'), daftar = adalahGuru ? k.data.filter(x => x.wali) : k.data;
      if (adalahGuru && !daftar.length) {
        $('#isi').classList.add('hidden'); $('#kf').closest('label').classList.add('hidden'); $('#mu').classList.add('hidden');
        $('#kosong').classList.remove('hidden'); $('#kosong').textContent = 'Dashboard ini menampilkan kelas yang Anda walikan. Anda belum menjadi wali kelas, jadi belum ada yang ditampilkan.';
        return;
      }
      $('#kf').insertAdjacentHTML('beforeend', daftar.map(x => `<option value="${x.id}">${esc(x.nama)}</option>`).join(''));
    } catch (e) { /* filter kelas tidak tersedia; dashboard tetap tampil untuk semua kelas dalam lingkup */ }
    muatSemua();
    setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]')) muatHari(true); }, 20000);
  })();
}