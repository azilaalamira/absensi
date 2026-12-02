/* Dashboard monitoring kehadiran (admin, guru, kepala sekolah). Wadah: <div id="dash">.
   Dimuat setelah api.js, ui.js, absensi.js, layout.js, koreksi.js, (pengajuan.js untuk admin dan guru) dan Chart.js. Gaya: dashboard.css.
   Data dari /dashboard/* dan /sesi/:id. Angka tren dan perbandingan hanya dari sesi yang sudah ditutup; angka "hari ini" ikut sesi yang sedang berjalan. */
const WARNA_STATUS = { hadir: '#16A34A', terlambat: '#F97316', izin: '#2563EB', sakit: '#9333EA', alpa: '#DC2626' };
const ALASAN_PERHATIAN = {
  PERSEN_RENDAH: a => `Kehadiran di bawah ${a.kehadiran}%`,
  SERING_TERLAMBAT: a => `Terlambat ${a.terlambat}x atau lebih`,
  ALPA_BERULANG: a => `Alpa ${a.alpa}x atau lebih`,
};
const BATAS_PERHATIAN = 6; // siswa yang tampil lebih dulu di kotak "perlu perhatian"; sisanya lewat tombol
const BATAS_PILL = 8; // lebih dari ini, pilihan kelas berubah menjadi dropdown
const BATAS_BANDING = 8; // kelas yang tampil lebih dulu di kotak perbandingan (terendah dulu)
const KEADAAN_LABEL = { BELUM_DIBUKA: 'Belum dibuka', DIBUKA: 'Sesi aktif', DITUTUP: 'Sesi ditutup', TIDAK_DIBUKA: 'Tidak dibuka' };
const KEADAAN_WARNA = { DIBUKA: 'DIBUKA', TIDAK_DIBUKA: 'ALPA', BELUM_DIBUKA: 'D-TERTUNGGU', DITUTUP: 'D-SELESAI' };
const persenTeks = p => (p === null || p === undefined ? '-' : p + '%');
const inisial = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();

/** opsi: { rekapUrl, pengajuanUrl } -> tautan relatif ke halaman rekap dan pengajuan milik peran ini (pengajuanUrl kosong untuk kepala sekolah). */
function mulaiDashboard({ rekapUrl, pengajuanUrl }) {
  const root = document.getElementById('dash'), user = getUser();
  if (!root || !user || !localStorage.getItem('token')) return;
  const bolehKoreksi = user.role !== 'KEPSEK', adalahGuru = user.role === 'GURU';
  const urlSesi = user.role === 'ADMIN' ? 'qr.html' : user.role === 'GURU' ? 'sesi.html' : '';
  const $ = s => root.querySelector(s), grafik = {};
  const bulanIni = new Date().toLocaleDateString('sv-SE').slice(0, 7);
  let semuaPerhatian = false, semuaBanding = false, zona = '', kelasId = '', waliIds = new Set(), per = 'hari', hariPerhatian = 30, bulan = bulanIni, tandaHari = '', pengRows = [];

  document.head.insertAdjacentHTML('beforeend', '<style>.dk-sc{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fff;border-radius:18px;padding:16px 18px;border:1px solid #e2e8f0;border-bottom:4px solid var(--w);box-shadow:0 2px 12px -4px rgba(15,23,42,.1);min-width:0}.dk-sc .lb{font-size:12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#475569}.dk-sc .n{font-size:30px;font-weight:800;line-height:1.15;color:#0f172a}.dk-sc .n.t-hijau{color:#15803d}.dk-sc .n.t-merah{color:#b91c1c}.dk-sc .sb{font-size:13px;color:#64748b;margin-top:2px}.dk-sc .ik{flex:none;width:48px;height:48px;border-radius:14px;background:var(--w);color:#fff;display:grid;place-items:center}.dk-sc .ik .ms{font-size:26px}.dk-ring{display:grid;gap:12px}.dk-ring .big{font-size:34px;font-weight:800;line-height:1}.dk-box{background:#fff;border:1px solid #e2e8f0;border-radius:22px;padding:20px;box-shadow:0 2px 12px -4px rgba(15,23,42,.1);min-width:0;display:flex;flex-direction:column}.dk-box>.dk-isi{flex:1;min-width:0}.dk-box .dk-jd{font-size:16px;font-weight:800;color:#1f2937;display:flex;align-items:center;gap:8px}.dk-box .dk-jd .ms{font-size:20px;color:#15803d}.dk-box .dk-jd .ms.m{color:#DC2626}.dk-box .d-kartu{background:#f8fafc;box-shadow:none}.dk-lib{display:flex;align-items:center;gap:14px;background:#fff;border:1px solid #e2e8f0;border-radius:18px;padding:14px 18px;box-shadow:0 2px 12px -4px rgba(15,23,42,.1)}.dk-lib .ic{width:44px;height:44px;border-radius:13px;background:#F0FDF4;color:#15803D;display:grid;place-items:center;flex:none}.dk-lib .ic .ms{font-size:24px}</style>');
  const kotakTren = `<div class="dk-box"><div class="d-hd mb-3"><h2 class="dk-jd"><span class="ms">monitoring</span>Tren kehadiran</h2><div id="pp2" class="d-pills"><button type="button" class="d-pill on" data-p="hari">Harian</button><button type="button" class="d-pill" data-p="minggu">Mingguan</button><button type="button" class="d-pill" data-p="bulan">Bulanan</button></div></div>
          <div class="dk-isi"><div id="tren"></div></div></div>`;
  const kotakBanding = `<div class="dk-box"><div class="d-hd mb-3"><h2 id="bj" class="dk-jd"><span class="ms">leaderboard</span><span id="bjt">Perbandingan antar kelas</span></h2><input id="bl" type="month" class="inp" style="max-width:170px" aria-label="Bulan"></div>
          <div class="dk-isi"><div id="band"></div></div></div>`;

  root.innerHTML = `
    <div class="flex items-center justify-between gap-3 mb-3"><div id="kp" class="d-pills" style="min-width:0"></div>
      <div class="flex items-center gap-2 flex-none"><span id="upd" class="text-xs text-gray-400 hidden sm:inline"></span><button type="button" class="btn" id="mu" title="Muat ulang"><span class="ms">refresh</span></button></div></div>
    <div id="kosong" class="hidden d-kosong"></div>
    <div id="isi">
      <div id="lib" class="hidden mb-3"></div>
      <div id="stat" class="d-stats"></div>
      <div id="warn" class="mt-3"></div>
      <div id="kh" class="d-sec"><h2>Presensi hari ini per kelas</h2></div>
      <div id="kls" class="grid gap-3" style="grid-template-columns:minmax(0,1fr)"><div class="d-kosong">Memuat...</div></div>
      ${pengajuanUrl ? `<div class="d-grid2" style="margin-top:16px">
        <div class="dk-box"><div class="d-hd mb-3"><h2 class="dk-jd"><span class="ms">fact_check</span>Validasi Pengajuan <span id="pn" class="d-badge hidden"></span></h2><a class="tt" href="${pengajuanUrl}" style="font-size:13px;font-weight:700;color:#15803d;text-decoration:none">Lihat Semua</a></div>
          <div class="dk-isi"><div id="pv" class="grid gap-3" style="grid-template-columns:minmax(0,1fr)"></div></div></div>
        ${kotakBanding}
      </div>
      <div style="margin-top:16px">${kotakTren}</div>`
      : `<div class="d-grid2" style="margin-top:16px">${kotakTren}${kotakBanding}</div>`}
      <div class="dk-box" style="margin-top:16px"><div class="d-hd mb-1"><h2 class="dk-jd"><span class="ms m">warning</span>Siswa perlu perhatian</h2>
        <select id="hp" class="inp" style="max-width:160px" aria-label="Rentang"><option value="7">7 hari</option><option value="14">14 hari</option><option value="30" selected>30 hari</option><option value="60">60 hari</option><option value="90">90 hari</option></select></div>
      <p id="ap" class="text-xs text-gray-500 mb-3"></p>
      <div id="pp" class="d-grid2"><div class="d-kosong">Memuat...</div></div><div id="ppm" class="text-center mt-3"></div></div>
    </div>`;
  $('#bl').value = bulan;

  const jam = iso => fmtJam(iso, zona);
  const galat = (el, e) => { el.innerHTML = `<p class="text-center text-red-600 py-6">${esc(errText(e))}</p>`; };
  const rekapLink = (kelas, siswa) => `${rekapUrl}?kelas=${kelas}${siswa ? '&siswa=' + siswa : ''}`;
  const waktuUpd = () => { $('#upd').textContent = 'Diperbarui ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); };
  const WARNA_KARTU = { hijau: '#16A34A', biru: '#3B82F6', merah: '#EF4444', oranye: '#F59E0B' };
  const stat = (lb, big, sub, ikon, warna, tebal) => `<div class="dk-sc" style="--w:${WARNA_KARTU[warna] || '#3B82F6'}"><div><div class="lb">${lb}</div><div class="n ${tebal || ''}">${big}</div><div class="sb">${sub}</div></div><div class="ik"><span class="ms">${ikon}</span></div></div>`;
  const segBar = r => { const t = r.hadir + r.terlambat + r.izin + r.sakit + r.alpa + (r.belum || 0) || 1;
    return `<div class="d-bar" title="Hadir, terlambat, izin, sakit, alpa, belum absen">${[['hadir', r.hadir], ['terlambat', r.terlambat], ['izin', r.izin], ['sakit', r.sakit], ['alpa', r.alpa]].map(([k, n]) => `<i style="width:${n / t * 100}%;background:${WARNA_STATUS[k]}"></i>`).join('')}</div>`; };

  /* ---------- Hari ini ---------- */
  function gambarHari(d) {
    const s = d.ringkasan;
    const libur = !!d.hariLibur;
    ['#stat', '#warn', '#kh', '#kls'].forEach(x => { $(x).style.display = libur ? 'none' : ''; });
    $('#lib').classList.toggle('hidden', !libur);
    $('#lib').innerHTML = libur ? `<div class="dk-lib"><div class="ic"><span class="ms">beach_access</span></div><div><p class="font-extrabold">Hari Libur</p><p class="text-sm text-gray-500">${esc(fmtHariPanjang(d.tanggal))} &middot; ${esc(d.hariLibur)}. Tidak ada sesi absensi hari ini. Tren dan daftar perlu perhatian di bawah tetap menampilkan riwayat.</p></div></div>` : '';
    $('#stat').innerHTML =
      stat('Kehadiran hari ini', persenTeks(s.persen), `${s.hadir} hadir &middot; ${s.terlambat} terlambat`, 'how_to_reg', 'hijau', 't-hijau')
      + stat('Izin &amp; sakit', s.izin + s.sakit, `${s.izin} izin &middot; ${s.sakit} sakit`, 'medical_services', 'biru')
      + stat('Alpa', s.alpa, `${s.belum ?? 0} belum absen`, 'person_off', s.alpa ? 'merah' : 'hijau', s.alpa ? 't-merah' : '')
      + stat('Sesi absensi', d.sesiAktif, `sesi sedang aktif${d.sesiTidakDibuka ? ` &middot; <b class="t-merah">${d.sesiTidakDibuka} tidak dibuka</b>` : ''}`, 'qr_code_2', 'oranye');
    $('#warn').innerHTML = d.sesiTidakDibuka ? `<div class="d-warn"><span class="ic"><span class="ms">priority_high</span></span><div><div class="kk">PERINGATAN PRESENSI</div>
      <p class="font-bold">${d.sesiTidakDibuka} sesi mapel belum dibuka oleh guru</p><p class="text-sm text-gray-600">Siswa pada sesi itu akan tercatat Alpa bila sesi tidak dibuka sampai jamnya berakhir.</p></div><a class="d-warn-action" data-sesi-link href="#"><span class="ms">qr_code_2</span>Kelola sesi absensi<span class="ms">arrow_forward</span></a></div>` : '';
    const linkSesi = $('#warn [data-sesi-link]'); if (linkSesi) { if (urlSesi) linkSesi.href = urlSesi; else linkSesi.hidden = true; }
    $('#kls').innerHTML = d.kelas.length ? d.kelas.map(k => {
      const r = k.ringkasan;
      return `<div class="d-kartu"><div class="d-hd"><div><a class="nm" href="${rekapLink(k.id)}">${esc(k.nama)}</a><div class="text-xs text-gray-500">${k.jumlahSiswa} siswa${r.belum ? ` &middot; ${r.belum} belum absen` : ''}</div></div>
        <div class="pc ${r.persen !== null && r.persen < 80 ? 't-merah' : 't-hijau'}">${persenTeks(r.persen)}</div></div>
        <div class="mt-3">${segBar(r)}</div>
        <div class="d-mini mt-2">${[['HADIR', r.hadir], ['TERLAMBAT', r.terlambat], ['IZIN', r.izin], ['SAKIT', r.sakit], ['ALPA', r.alpa]].map(([x, n]) => `<span class="st-${x}">${n} ${esc(STATUS_LABEL[x])}</span>`).join('')}</div>
        <div class="d-sesi">${k.sesi.map(j => `<div class="d-ses"><span class="jm">${esc(j.jamMulai)}-${esc(j.jamSelesai)}</span>
          <div class="mp"><b>${esc(j.mapel)}</b><span>${esc(j.guru)}</span></div>
          <span class="st st-${esc(KEADAAN_WARNA[j.keadaan] || '')}">${esc(KEADAAN_LABEL[j.keadaan] || j.keadaan)}</span>
          ${j.hadir === null ? '' : `<span class="text-xs text-gray-500 whitespace-nowrap">H ${j.hadir} &middot; T ${j.terlambat} &middot; I ${j.izin} &middot; S ${j.sakit} &middot; A ${j.alpa}${j.belum ? ` &middot; <b>${j.belum} belum</b>` : ''}</span>`}
          ${j.sesiId ? `<button type="button" class="btn" data-sesi="${j.sesiId}">Detail</button>` : ''}</div>`).join('') || '<p class="text-sm text-gray-400 text-center py-3">Tidak ada jadwal hari ini.</p>'}</div></div>`;
    }).join('') : `<div class="d-kosong">${d.hariLibur ? 'Hari libur.' : 'Tidak ada kelas atau jadwal untuk ditampilkan hari ini.'}</div>`;
    waktuUpd();
  }
  async function muatHari(diam) {
    try {
      const d = await api('/dashboard/hari-ini' + (kelasId ? '?kelasId=' + kelasId : '')), t = JSON.stringify(d);
      if (diam && t === tandaHari) { waktuUpd(); return; }
      tandaHari = t; gambarHari(d);
    } catch (e) { if (!diam) galat($('#kls'), e); }
  }

  /* ---------- Validasi pengajuan izin/sakit (admin dan wali kelas) ---------- */
  async function muatPengajuan(diam) {
    if (!pengajuanUrl) return;
    if (adalahGuru && kelasId && !waliIds.has(+kelasId)) {
      pengRows = []; $('#pv').dataset.t = ''; $('#pn').classList.add('hidden');
      $('#pv').innerHTML = '<div class="d-kosong" style="grid-column:1/-1">Validasi pengajuan tersedia untuk kelas perwalian.</div>';
      return;
    }
    try {
      const r = await api('/pengajuan?status=MENUNGGU&limit=3' + (kelasId ? '&kelasId=' + kelasId : '')), t = JSON.stringify(r);
      if (diam && t === $('#pv').dataset.t) return;
      $('#pv').dataset.t = t; pengRows = r.data;
      const total = r.meta ? r.meta.total : r.data.length; $('#pn').textContent = total + ' menunggu'; $('#pn').classList.toggle('hidden', !total);
      $('#pv').innerHTML = r.data.length ? r.data.map(p => `<div class="d-kartu"><div class="flex items-start gap-3"><span class="d-av">${esc(inisial(p.siswa.nama))}</span>
        <div class="min-w-0 flex-1"><div class="flex items-start justify-between gap-2"><b>${esc(p.siswa.nama)}</b>${lencanaJenis(p.jenis)}</div>
        <div class="text-xs text-gray-500">NIS ${esc(p.siswa.nis)}${p.siswa.kelas ? ' &middot; ' + esc(p.siswa.kelas.nama) : ''} &middot; ${fmtTanggal(p.tanggalMulai)}</div>
        <p class="text-sm mt-1" style="overflow-wrap:anywhere">${esc(p.alasan)}</p></div></div>
        ${p.lampiran.length ? `<div class="d-lamp">${tombolLampiran(p)}</div>` : ''}
        <div class="d-aksi"><button type="button" class="d-btn-t" data-pa="tolak" data-id="${p.id}">Tolak</button><button type="button" class="d-btn-s" data-pa="setujui" data-id="${p.id}">Setujui</button></div></div>`).join('')
        : '<div class="d-kosong" style="grid-column:1/-1">Tidak ada pengajuan yang menunggu.</div>';
    } catch (e) { if (!diam) galat($('#pv'), e); }
  }
  async function prosesPengajuan(id, aksi, tb) {
    if (aksi === 'tolak' && !confirm('Tolak pengajuan ini?')) return;
    const kotak = tb.closest('.d-aksi'); kotak.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try {
      await api(`/pengajuan/${id}/${aksi}`, { method: 'POST', body: {} });
      toast(aksi === 'setujui' ? 'Pengajuan disetujui' : 'Pengajuan ditolak'); tandaHari = ''; muatPengajuan(); muatHari();
    } catch (e) { toast(errText(e)); kotak.querySelectorAll('button').forEach(b => { b.disabled = false; }); }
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

  /* Sumbu Y tidak selalu mulai dari 0: ikuti data (dibulatkan ke 10 di bawah nilai terendah, dikurangi 10) supaya naik-turunnya terbaca. */
  const sumbuMin = arr => { const v = arr.filter(x => x !== null && x !== undefined); if (!v.length) return 0; return Math.max(0, Math.floor((Math.min(...v) - 10) / 10) * 10); };
  async function muatTren() {
    const el = $('#tren');
    try {
      const r = await api(`/dashboard/tren?per=${per}${kelasId ? '&kelasId=' + kelasId : ''}`);
      if (!r.seri.length) { el.innerHTML = '<p class="text-center text-gray-400 py-10">Belum ada data sesi yang ditutup pada periode ini.</p>'; return; }
      if (!window.Chart) { el.innerHTML = tabelCadangan('Periode', r.seri.map(x => ({ ...x, nama: labelTren(x.label) }))); return; }
      wadahGrafik('tren', 260);
      buatGrafik('tren', { type: 'line',
        data: { labels: r.seri.map(x => labelTren(x.label)), datasets: [{ label: 'Kehadiran (%)', data: r.seri.map(x => x.persen), borderColor: WARNA_STATUS.hadir, backgroundColor: 'rgba(22,163,74,.12)', fill: true, tension: .3, spanGaps: true, pointRadius: 4, pointBackgroundColor: '#fff', pointBorderWidth: 2 }] },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { min: sumbuMin(r.seri.map(x => x.persen)), max: 100, ticks: { font: { size: 12 }, callback: v => v + '%' } }, x: { grid: { display: false }, ticks: { font: { size: 12 } } } }, plugins: { legend: { display: false },
          tooltip: { callbacks: { label: c => 'Kehadiran: ' + persenTeks(c.parsed.y), afterLabel: c => ringkasTip(r.seri[c.dataIndex]) } } } } });
      $('#c-tren').setAttribute('aria-label', 'Grafik garis persentase kehadiran per ' + per);
    } catch (e) { galat(el, e); }
  }
  /* Perbandingan antar kelas: batang kemajuan (bukan grafik), merah bila di bawah ambang yang diatur admin. */
  async function muatBanding() {
    const el = $('#band');
    try {
      const r = await api('/dashboard/perbandingan?bulan=' + bulan);
      if (!r.kelas.length) { el.innerHTML = '<p class="text-center text-gray-400 py-10">Belum ada data sesi yang ditutup pada bulan ini.</p>'; return; }
      $('#bjt').textContent = r.kelas.length === 1 ? 'Ringkasan bulan ini' : 'Perbandingan antar kelas';
      if (r.kelas.length === 1) {
        const k = r.kelas[0], merah = k.dibawahAmbang;
        el.innerHTML = `<div class="dk-ring"><div class="d-hd"><div><a class="nm" href="${rekapLink(k.id || '')}" style="text-decoration:none">${esc(k.nama)}</a><div class="text-xs text-gray-500">Kehadiran bulan terpilih</div></div><div class="big ${merah ? 't-merah' : 't-hijau'}">${persenTeks(k.persen)}</div></div>
          ${segBar({ ...k, belum: 0 })}
          <div class="d-mini">${[['HADIR', k.hadir], ['TERLAMBAT', k.terlambat], ['IZIN', k.izin], ['SAKIT', k.sakit], ['ALPA', k.alpa]].map(([x, n]) => `<span class="st-${x}">${n} ${esc(STATUS_LABEL[x])}</span>`).join('')}</div>
          <p class="text-xs text-gray-500">${merah ? 'Di bawah' : 'Di atas'} ambang kehadiran ${r.ambang}%.</p></div>`;
        return;
      }
      const banyak = r.kelas.length > BATAS_BANDING, urutan = banyak ? [...r.kelas].sort((x, y) => (x.persen ?? 101) - (y.persen ?? 101)) : r.kelas, tampil = banyak && !semuaBanding ? urutan.slice(0, BATAS_BANDING) : urutan;
      el.innerHTML = `<div class="d-rank" ${banyak && semuaBanding ? 'style="max-height:360px;overflow-y:auto;padding-right:6px"' : ''}>${tampil.map(k => `<div><div class="r1"><a href="${rekapLink(k.id || '')}" style="color:inherit;text-decoration:none">${esc(k.nama)}</a><span class="${k.dibawahAmbang ? 't-merah' : 't-hijau'}">${persenTeks(k.persen)}</span></div>
        <div class="d-bar"><i style="width:${k.persen || 0}%;background:${k.dibawahAmbang ? WARNA_STATUS.alpa : WARNA_STATUS.hadir}"></i></div>
        <div class="r2">${k.hadir} hadir &middot; ${k.terlambat} terlambat &middot; ${k.izin + k.sakit} izin/sakit &middot; ${k.alpa} alpa</div></div>`).join('')}</div>
        <p class="text-xs text-gray-500 mt-3">${banyak ? 'Urut dari yang terendah. ' : ''}Merah: di bawah ambang ${r.ambang}%.</p>
        ${banyak ? `<div class="text-center mt-3"><button type="button" class="btn" id="bnb">${semuaBanding ? 'Tampilkan lebih sedikit' : `Tampilkan semua ${r.kelas.length} kelas`}</button></div>` : ''}`;
    } catch (e) { galat(el, e); }
  }

  /* ---------- Perlu perhatian (peringatan dini) ---------- */
  async function muatPerhatian() {
    try {
      const r = await api(`/dashboard/perlu-perhatian?hari=${hariPerhatian}&limit=50${kelasId ? '&kelasId=' + kelasId : ''}`);
      $('#ap').textContent = `Periode ${fmtTanggal(r.periode.dari)} sampai ${fmtTanggal(r.periode.sampai)}. Ambang diatur admin: kehadiran di bawah ${r.ambang.kehadiran}%, terlambat ${r.ambang.terlambat}x, alpa ${r.ambang.alpa}x.`;
      const tampil = semuaPerhatian ? r.siswa : r.siswa.slice(0, BATAS_PERHATIAN);
      $('#ppm').innerHTML = r.siswa.length > BATAS_PERHATIAN ? `<button type="button" class="btn" id="ppb">${semuaPerhatian ? 'Tampilkan lebih sedikit' : `Tampilkan semua ${r.siswa.length} siswa`}</button>` : '';
      $('#pp').innerHTML = r.siswa.length ? tampil.map(s => { const kritis = s.alasan.length >= 2;
        return `<div class="d-item"><span class="d-av">${esc(inisial(s.nama))}</span><div class="isi"><div class="flex items-start justify-between gap-2"><a class="nm" href="${rekapLink(s.kelas ? s.kelas.id : '', s.id)}" style="text-decoration:none">${esc(s.nama)}</a>
          <span class="d-lvl ${kritis ? 'l-kritis' : 'l-peringatan'}">${kritis ? 'Kritis' : 'Peringatan'}</span></div>
          <div class="sb">${s.kelas ? esc(s.kelas.nama) + ' &middot; ' : ''}NIS ${esc(s.nis)}</div>
          <div class="d-mini mt-2"><span class="c-hijau">Hadir ${persenTeks(s.persen)}</span><span class="c-oranye">${s.terlambat}x terlambat</span><span class="c-merah">${s.alpa}x alpa</span></div></div></div>`; }).join('')
        : '<div class="d-kosong" style="grid-column:1/-1">Tidak ada siswa yang perlu perhatian pada periode ini.</div>';
    } catch (e) { galat($('#pp'), e); }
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
  const tandaiPill = (kotak, attr, nilai) => kotak.querySelectorAll('.d-pill').forEach(b => b.classList.toggle('on', b.dataset[attr] === String(nilai)));
  $('#kls').onclick = e => { const b = e.target.closest('button[data-sesi]'); if (b) detailSesi(+b.dataset.sesi); };
  $('#kp').onclick = e => { const b = e.target.closest('.d-pill'); if (!b) return; kelasId = b.dataset.k; tandaiPill($('#kp'), 'k', kelasId); tandaHari = ''; muatSemua(); };
  $('#mu').onclick = () => { tandaHari = ''; muatSemua(); };
  $('#pp2').onclick = e => { const b = e.target.closest('.d-pill'); if (!b) return; per = b.dataset.p; tandaiPill($('#pp2'), 'p', per); muatTren(); };
  $('#band').onclick = e => { if (e.target.closest('#bnb')) { semuaBanding = !semuaBanding; muatBanding(); } };
  $('#bl').onchange = e => { if (e.target.value) { bulan = e.target.value; muatBanding(); } };
  $('#hp').onchange = e => { hariPerhatian = +e.target.value; semuaPerhatian = false; muatPerhatian(); };
  $('#ppm').onclick = e => { if (e.target.closest('#ppb')) { semuaPerhatian = !semuaPerhatian; muatPerhatian(); } };
  if (pengajuanUrl) $('#pv').onclick = e => {
    if (klikLampiran(e, id => pengRows.find(x => x.id === id))) return;
    const b = e.target.closest('button[data-pa]'); if (b) prosesPengajuan(+b.dataset.id, b.dataset.pa, b);
  };
  const muatSemua = () => { muatHari(); muatPengajuan(); muatTren(); muatBanding(); muatPerhatian(); };
  const pill = (k, t, on) => `<button type="button" class="d-pill ${on ? 'on' : ''}" data-k="${k}">${esc(t)}</button>`;

  (async () => {
    try { zona = (await api('/pengaturan')).zonaWaktu || ''; } catch (e) { /* jam memakai zona perangkat */ }
    $('#kp').innerHTML = pill('', adalahGuru ? 'Semua kelas saya' : 'Semua kelas', true);
    try {
      const k = await api('/rekap/kelas-saya'), daftar = k.data;
      waliIds = new Set(k.data.filter(x => x.wali).map(x => x.id));
      if (adalahGuru && !daftar.length) {
        $('#isi').classList.add('hidden'); $('#kp').classList.add('hidden'); $('#mu').classList.add('hidden');
        $('#kosong').classList.remove('hidden'); $('#kosong').textContent = 'Belum ada kelas perwalian atau jadwal mengajar yang terhubung ke akun Anda.';
        return;
      }
      if (daftar.length > BATAS_PILL) {
        $('#kp').classList.remove('d-pills');
        $('#kp').innerHTML = `<select id="ks" class="inp" style="max-width:280px" aria-label="Kelas"><option value="">${adalahGuru ? 'Semua kelas saya' : 'Semua kelas'}</option>${daftar.map(x => `<option value="${x.id}">${esc(x.nama)}</option>`).join('')}</select>`;
        $('#kp').onchange = e => { if (e.target.id !== 'ks') return; kelasId = e.target.value; tandaHari = ''; muatSemua(); };
      } else if (daftar.length > 1 || !adalahGuru) $('#kp').insertAdjacentHTML('beforeend', daftar.map(x => pill(x.id, x.nama)).join(''));
      else $('#kp').classList.add('hidden');
    } catch (e) { /* filter kelas tidak tersedia; dashboard tetap tampil untuk semua kelas dalam lingkup */ }
    muatSemua();
    setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]')) { muatHari(true); muatPengajuan(true); } }, 20000);
  })();
}