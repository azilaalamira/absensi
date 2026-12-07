/* Dashboard monitoring kehadiran (admin, guru wali/pengajar, kepala sekolah). Wadah: <div id="dash">.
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
const BATAS_BANDING = 6; // kelas yang tampil lebih dulu di kotak perbandingan (terendah dulu)
const KEADAAN_LABEL = { BELUM_DIBUKA: 'Belum dibuka', DIBUKA: 'Sesi aktif', DITUTUP: 'Sesi ditutup', TIDAK_DIBUKA: 'Tidak dibuka' };
const KEADAAN_WARNA = { DIBUKA: 'DIBUKA', TIDAK_DIBUKA: 'ALPA', BELUM_DIBUKA: 'D-TERTUNGGU', DITUTUP: 'D-SELESAI' };
const persenTeks = p => (p === null || p === undefined ? '-' : String(p).replace('.', ',') + '%');
const inisial = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();

/** opsi: { rekapUrl, pengajuanUrl } -> tautan relatif ke halaman rekap dan pengajuan milik peran ini (pengajuanUrl kosong untuk kepala sekolah). */
function mulaiDashboard({ rekapUrl, pengajuanUrl }) {
  const root = document.getElementById('dash'), user = getUser();
  if (!root || !user || !localStorage.getItem('token')) return;
  const bolehKoreksi = user.role !== 'KEPSEK', adalahGuru = user.role === 'GURU';
  const urlSesi = user.role === 'ADMIN' ? 'qr.html' : user.role === 'GURU' ? 'sesi.html' : '';
  const $ = s => root.querySelector(s), grafik = {};
  const bulanIni = new Date().toLocaleDateString('sv-SE').slice(0, 7);
  const waliSet = new Set(), qk = (...x) => [adalahGuru && 'cakup=ajar', kelasId && 'kelasId=' + kelasId, ...x].filter(Boolean).join('&'), pengBerlaku = () => !adalahGuru || (kelasId ? waliSet.has(+kelasId) : waliSet.size > 0);
  let semuaKelas = false, fPerhatian = 'semua', bukaKelas = new Map(), bandingManual = false, ambangK = 75, filterSesi = 'semua', dataHari = null, pengSemua = [], semuaPerhatian = false, semuaBanding = false, zona = '', kelasId = '', per = 'hari', hariPerhatian = 30, bulan = bulanIni, tandaHari = '', pengRows = [];

  document.head.insertAdjacentHTML('beforeend', '<style>.dk-sc{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fff;border-radius:18px;padding:16px 18px;border:1px solid #e2e8f0;border-bottom:4px solid var(--w);box-shadow:0 2px 12px -4px rgba(15,23,42,.1);min-width:0}.dk-sc .lb{font-size:12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#475569}.dk-sc .n{font-size:30px;font-weight:800;line-height:1.15;color:#0f172a}.dk-sc .n.t-hijau{color:#15803d}.dk-sc .n.t-merah{color:#b91c1c}.dk-sc .sb{font-size:13px;color:#64748b;margin-top:2px}.dk-sc .ik{flex:none;width:48px;height:48px;border-radius:14px;background:var(--w);color:#fff;display:grid;place-items:center}.dk-sc .ik .ms{font-size:26px}.dk-ring{display:grid;gap:12px}.dk-ring .big{font-size:34px;font-weight:800;line-height:1}.dk-box{background:#fff;border:1px solid #e2e8f0;border-radius:22px;padding:20px;box-shadow:0 2px 12px -4px rgba(15,23,42,.1);min-width:0;display:flex;flex-direction:column}.dk-box>.dk-isi{flex:1;min-width:0}.dk-box .dk-jd{font-size:16px;font-weight:800;color:#1f2937;display:flex;align-items:center;gap:8px}.dk-box .dk-jd .ms{font-size:20px;color:#15803d}.dk-box .dk-jd .ms.m{color:#DC2626}.dk-box .d-kartu{background:#f8fafc;box-shadow:none}.dk-lib{display:flex;align-items:center;gap:14px;background:#fff;border:1px solid #e2e8f0;border-radius:18px;padding:14px 18px;box-shadow:0 2px 12px -4px rgba(15,23,42,.1)}.dk-lib .ic{width:44px;height:44px;border-radius:13px;background:#F0FDF4;color:#15803D;display:grid;place-items:center;flex:none}.dk-lib .ic .ms{font-size:24px}.dk-pek{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:10px 16px;font-size:14px;color:#334155}.dk-pek .ms{font-size:24px;flex:none}.dk-pek .up{color:#15803d;font-weight:800}.dk-pek .dn{color:#b91c1c;font-weight:800}.dk-pek .fl{color:#64748b;font-weight:800}.dk-now{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}.dk-now>div{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:12px 14px;min-width:0}.dk-now h3{font-size:13px;font-weight:800;color:#0f172a;display:flex;align-items:center;gap:6px;margin:0 0 8px}.dk-now h3 .ms{font-size:18px;color:#15803d}.dk-now h3 small{font-weight:600;color:#64748b}.dk-ni{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;text-align:left;border:0;background:#f8fafc;border-radius:10px;padding:7px 10px;margin-bottom:5px;cursor:pointer;font-size:13px}.dk-ni:hover{background:#f0fdf4}.dk-ng{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:6px 10px}.dk-ng .dk-ni{margin:0}.dk-sendiri{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:12px 14px}.dk-sendiri h3{font-size:13px;font-weight:800;color:#0f172a;display:flex;align-items:center;gap:6px;margin:0 0 10px}.dk-sendiri h3 .ms{font-size:18px;color:#15803d}.dk-sendiri h3 small{font-weight:600;color:#64748b}.dk-ni b{font-weight:700}.dk-ni span.s{color:#64748b;font-size:12px}.dk-more{border:0;background:none;color:#15803d;font-weight:700;font-size:12px;cursor:pointer;padding:2px 4px}.dk-fl{display:flex;flex-wrap:wrap;gap:6px}.dk-fl .d-pill b{margin-left:5px;opacity:.7;font-weight:700}.d-ses.kini{box-shadow:inset 4px 0 0 #16a34a;background:#f0fdf4}.dk-live{font-size:11px;font-weight:800;color:#15803d;white-space:nowrap}.dk-live::before{content:\"\";display:inline-block;width:7px;height:7px;border-radius:50%;background:#16a34a;margin-right:4px}.dk-kh{display:flex;align-items:center;gap:10px;cursor:pointer;margin-top:10px}.dk-kh .rg{flex:1;min-width:0}.dk-kh .ch{font-size:22px;color:#64748b;transition:transform .15s}.dk-kh.o .ch{transform:rotate(180deg)}.dk-ts{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.dk-ts span{font-size:12px;font-weight:700;border-radius:99px;padding:2px 9px;background:#f1f5f9;color:#475569}.dk-ts .rd{background:#fee2e2;color:#991b1b}.dk-ts .gr{background:#dcfce7;color:#166534}.dk-bn{font-size:12px;color:#64748b;margin:0 0 8px}.dk-lg{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12px;color:#475569;margin:2px 0 10px}.dk-lg b{font-weight:800}.dk-it{text-decoration:none;color:inherit;display:block}#dash .dk-it .nm::after{display:none}.dk-it:hover{border-color:#86efac}.dk-lvl2{font-size:11px;font-weight:800;border-radius:99px;padding:2px 10px;white-space:nowrap}.dk-lvl2.k{background:#fee2e2;color:#b91c1c}.dk-lvl2.w{background:#dbeafe;color:#1d4ed8}.dk-kes{display:flex;align-items:center;gap:12px;border:1px solid #e2e8f0;border-radius:14px;padding:9px 12px;text-decoration:none;color:inherit;background:#f8fafc}.dk-kes:hover{border-color:#86efac;background:#f0fdf4}.dk-kes .n{font-size:22px;font-weight:800;min-width:34px;text-align:center}.dk-kes.w .n{color:#b45309}.dk-kes .t{font-size:13px;font-weight:600;color:#334155}.dk-kes .ms{font-size:20px;color:#94a3b8;margin-left:auto}.dk-ok{display:flex;align-items:center;gap:10px;color:#166534;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:14px;padding:12px 14px;font-size:14px;font-weight:600}.dk-ta{font-size:13px;border-radius:12px;padding:8px 12px;margin-bottom:10px;background:#f1f5f9;color:#475569}.dk-ta.w{background:#fef3c7;color:#92400e;font-weight:600}.dk-ta a{color:inherit;font-weight:800}.dk-ak{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid #f1f5f9;font-size:13px}.dk-ak:last-child{border:0}.dk-ak .ic{flex:none;width:30px;height:30px;border-radius:50%;background:#f0fdf4;color:#15803d;display:grid;place-items:center}.dk-ak .ic .ms{font-size:17px}.dk-ak b{font-weight:700}.dk-ak small{display:block;color:#94a3b8;font-size:12px}.dk-ma.hidden{display:none}.dk-now1{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:9px 14px;font-size:13px;color:#64748b}.dk-now1 .ms{font-size:20px;color:#15803d}.d-kartu.mz{border-color:#fecaca}.dk-avg{position:absolute;top:-2px;bottom:-2px;width:2px;background:#1e293b;opacity:.75;border-radius:2px}.dk-sel{font-size:11px;font-weight:700;margin-left:6px}.dk-sel.up{color:#15803d}.dk-sel.dn{color:#b91c1c}.dk-sel.fl{color:#64748b}.dk-tl{display:inline-block;font-size:11px;font-weight:700;color:#92400e;background:#fef3c7;border-radius:99px;padding:1px 8px;margin-left:6px}.dk-ma{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:8px 12px;margin-bottom:12px;font-size:13px;color:#14532d}.dk-tb{display:inline-block;background:#EEF2FF;color:#4338CA;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;margin-left:4px}.dk-cak{font-size:12px;color:#475569;background:#EEF2FF;border:1px solid #C7D2FE;border-radius:12px;padding:8px 12px;margin-bottom:12px}.dk-cak.hidden{display:none}</style>');
  const kotakTren = `<div class="dk-box"><div class="d-hd mb-3"><h2 class="dk-jd"><span class="ms">monitoring</span>Tren kehadiran</h2><div id="pp2" class="d-pills"><button type="button" class="d-pill on" data-p="hari">Harian</button><button type="button" class="d-pill" data-p="minggu">Mingguan</button><button type="button" class="d-pill" data-p="bulan">Bulanan</button></div></div>
          <div class="dk-isi"><div id="tren"></div><p class="text-xs text-gray-500 mt-2">Garis putus-putus = batas kehadiran. Titik merah = di bawah batas.</p></div></div>`;
  const kotakBanding = `<div class="dk-box"><div class="d-hd mb-3"><h2 id="bj" class="dk-jd"><span class="ms">leaderboard</span><span id="bjt">Perbandingan antar kelas</span></h2><input id="bl" type="month" class="inp" style="max-width:170px" aria-label="Bulan"></div>
          <div class="dk-isi"><div id="band"></div></div></div>`;

  const kotakAdmin = `<div class="d-grid2 dk-adm2" style="margin-top:16px">
        <div class="dk-box"><div class="d-hd mb-3"><h2 class="dk-jd"><span class="ms">rule</span>Data yang perlu dibereskan <span id="kn" class="d-badge hidden"></span></h2></div><div class="dk-isi"><div id="kes"><p class="text-gray-400 text-sm">Memuat...</p></div></div></div>
        <div class="dk-box"><div class="d-hd mb-3"><h2 class="dk-jd"><span class="ms">history</span>Aktivitas terbaru</h2></div><div class="dk-isi"><div id="akt"><p class="text-gray-400 text-sm">Memuat...</p></div></div></div>
      </div>`;
  root.innerHTML = `
    <div class="flex items-center justify-between gap-3 mb-3"><div id="kp" class="d-pills" style="min-width:0"></div>
      <div class="flex items-center gap-2 flex-none"><span id="upd" class="text-xs text-gray-400 hidden sm:inline"></span><button type="button" class="btn" id="mu" title="Muat ulang"><span class="ms">refresh</span></button></div></div>
    <div id="cak" class="dk-cak hidden">Kelas yang Anda <b>walikan</b> menampilkan semua mapel. Kelas yang hanya Anda <b>ajar</b> (bertanda &ldquo;Mapel Anda saja&rdquo;) menampilkan angka dari mapel yang Anda ajar.</div>
    <div id="kosong" class="hidden d-kosong"></div>
    <div id="isi">
      <div id="lib" class="hidden mb-3"></div>
      <div id="stat" class="d-stats"></div>
      <div id="warn" class="mt-3"></div>
      <div id="pek" class="mt-3"></div>
      <div id="now" class="mt-3"></div>
      <div id="kh" class="d-sec" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px"><div><h2 style="margin:0">Presensi hari ini per kelas</h2><div id="nl" class="text-xs text-gray-500" style="margin-top:3px"></div></div><div class="dk-fl"><span id="fl" class="dk-fl"></span><button type="button" class="btn" id="bsk" style="padding:6px 12px;font-size:12px">Buka semua</button></div></div>
      <div id="kls" class="grid gap-3" style="grid-template-columns:minmax(0,1fr)"><div class="d-kosong">Memuat...</div></div>
      ${pengajuanUrl ? `<div class="d-grid2 dk-3k${user.role === 'ADMIN' ? ' dk-ad' : ''}" style="margin-top:16px">
        <div class="dk-box dk-a"><div class="d-hd mb-3"><h2 class="dk-jd"><span class="ms">fact_check</span>Validasi Pengajuan <span id="pn" class="d-badge hidden"></span></h2><a class="tt" href="${pengajuanUrl}" style="font-size:13px;font-weight:700;color:#15803d;text-decoration:none">Lihat Semua</a></div>
          <div class="dk-isi"><div id="pmw" class="dk-ma hidden"></div><div id="pv" class="grid gap-3" style="grid-template-columns:minmax(0,1fr)"></div></div></div>
        <div class="dk-b">${kotakBanding}</div>
        <div class="dk-c">${kotakTren}</div>
      </div>
      ${user.role === 'ADMIN' ? kotakAdmin : ''}`
      : `<div style="margin-top:16px">${kotakTren}</div><div class="dk-bw" style="margin-top:16px">${kotakBanding}</div>`}
      <div class="dk-box" style="margin-top:16px"><div class="d-hd mb-1"><h2 class="dk-jd"><span class="ms m">warning</span>Siswa perlu perhatian</h2>
        <select id="hp" class="inp" style="max-width:160px" aria-label="Rentang"><option value="7">7 hari</option><option value="14">14 hari</option><option value="30" selected>30 hari</option><option value="60">60 hari</option><option value="90">90 hari</option></select></div>
      <p id="ap" class="text-xs text-gray-500 mb-2"></p><div id="pfl" class="dk-fl" style="margin-bottom:10px"></div>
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
    ['#stat', '#warn', '#now', '#kh', '#kls'].forEach(x => { $(x).style.display = libur ? 'none' : ''; });
    $('#lib').classList.toggle('hidden', !libur);
    $('#lib').innerHTML = libur ? `<div class="dk-lib"><div class="ic"><span class="ms">beach_access</span></div><div><p class="font-extrabold">Hari Libur</p><p class="text-sm text-gray-500">${esc(fmtHariPanjang(d.tanggal))} &middot; ${esc(d.hariLibur)}. Tidak ada sesi absensi hari ini. Tren dan daftar perlu perhatian di bawah tetap menampilkan riwayat.</p></div></div>` : '';
    $('#stat').innerHTML =
      stat('Kehadiran hari ini', persenTeks(s.persen), s.persen === null ? (d.sesiAktif || d.kelas.some(k => k.sesi.some(j => j.sesiId)) ? 'Belum ada siswa yang tercatat' : 'Belum ada sesi yang dibuka hari ini') : `${s.hadir} hadir &middot; ${s.terlambat} terlambat`, 'how_to_reg', 'hijau', 't-hijau')
      + stat('Izin &amp; sakit', s.izin + s.sakit, `${s.izin} izin &middot; ${s.sakit} sakit${pengajuanUrl && d.pengajuanTertunda ? ` &middot; <a href="${pengajuanUrl}" style="color:#1d4ed8;font-weight:700">${d.pengajuanTertunda} pengajuan menunggu</a>` : ''}`, 'medical_services', 'biru')
      + stat('Alpa', s.alpa, `${s.belum ?? 0} belum absen`, 'person_off', s.alpa ? 'merah' : 'hijau', s.alpa ? 't-merah' : '')
      + stat('Sesi absensi', d.sesiAktif, `sesi sedang aktif${d.sesiTidakDibuka ? ` &middot; <b class="t-merah">${d.sesiTidakDibuka} tidak dibuka</b>` : ''}`, 'qr_code_2', 'oranye');
    $('#warn').innerHTML = d.sesiTidakDibuka ? `<div class="d-warn"><span class="ic"><span class="ms">priority_high</span></span><div><div class="kk">PERINGATAN PRESENSI</div>
      <p class="font-bold">${d.sesiTidakDibuka} sesi mapel belum dibuka oleh guru</p><p class="text-sm text-gray-600">Siswa pada sesi itu akan tercatat Alpa bila sesi tidak dibuka sampai jamnya berakhir.</p></div><div class="flex items-center gap-2 flex-wrap" style="margin-left:auto"><button type="button" class="btn" data-lihat><span class="ms">filter_list</span>Lihat sesinya</button><a class="d-warn-action" data-sesi-link href="#"><span class="ms">qr_code_2</span>Kelola sesi absensi<span class="ms">arrow_forward</span></a></div></div>` : '';
    const linkSesi = $('#warn [data-sesi-link]'); if (linkSesi) { if (urlSesi) linkSesi.href = urlSesi; else linkSesi.hidden = true; }
    dataHari = d; gambarSesiHariIni();
    $('#kh h2').innerHTML = `Presensi hari ini per kelas <span style="font-weight:600;color:#64748b;font-size:14px">&middot; ${esc(fmtHariPanjang(d.tanggal))}</span>`;
    const lb = d.liburBerikutnya;
    $('#nl').textContent = lb ? `Libur berikutnya: ${fmtHariPanjang(lb.tanggal)} (${lb.keterangan}) \u00b7 ${lb.hariLagi === 1 ? 'besok' : lb.hariLagi + ' hari lagi'}` : '';
    waktuUpd();
  }
  /* ---------- Sorotan sesi sekarang/berikutnya dan filter cepat ---------- */
  const jamSekarang = () => { try { return new Intl.DateTimeFormat('en-GB', { timeZone: zona || undefined, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()); } catch (e) { return new Date().toTimeString().slice(0, 5); } };
  const berlangsung = (j, now) => j.jamMulai <= now && now < j.jamSelesai;
  const bermasalah = j => j.keadaan === 'TIDAK_DIBUKA' || (j.alpa || 0) > 0 || (j.belum || 0) > 0;
  const FILTER = { semua: ['Semua', () => true], masalah: ['Bermasalah', (j) => bermasalah(j)], tidak: ['Tidak dibuka', j => j.keadaan === 'TIDAK_DIBUKA'], kini: ['Sedang berlangsung', (j, now) => berlangsung(j, now)] };
  const isiHtml = (el, html) => { if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } };
  function gambarSesiHariIni() {
    const d = dataHari; if (!d) return;
    const now = jamSekarang(), semuaSesi = d.kelas.flatMap(k => k.sesi.map(j => ({ ...j, kelasId: k.id, kelasNama: k.nama })));
    // filter cepat dengan jumlahnya
    $('#fl').innerHTML = Object.entries(FILTER).map(([k, [t, f]]) => `<button type="button" class="d-pill ${filterSesi === k ? 'on' : ''}" data-f="${k}">${t}<b>${d.kelas.filter(k => k.sesi.some(j => f(j, now))).length}</b></button>`).join('');
    // sorotan
    const kini = semuaSesi.filter(j => berlangsung(j, now)), depan = semuaSesi.filter(j => j.jamMulai > now), mulaiDepan = depan.length ? depan.map(j => j.jamMulai).sort()[0] : null, berikut = mulaiDepan ? depan.filter(j => j.jamMulai === mulaiDepan) : [];
    const item = j => `<button type="button" class="dk-ni" data-go="${j.kelasId}" ${j.sesiId ? `data-sesi="${j.sesiId}"` : ''}><span><b>${esc(j.kelasNama)}</b> &middot; ${esc(j.mapel)}<br><span class="s">${esc(j.guru)} &middot; ${esc(j.jamMulai)}-${esc(j.jamSelesai)}</span></span><span class="st st-${esc(KEADAAN_WARNA[j.keadaan] || '')}">${esc(KEADAAN_LABEL[j.keadaan] || j.keadaan)}</span></button>`;
    const urut = arr => [...arr].sort((x, y) => (y.keadaan === 'BELUM_DIBUKA' || y.keadaan === 'TIDAK_DIBUKA') - (x.keadaan === 'BELUM_DIBUKA' || x.keadaan === 'TIDAK_DIBUKA') || x.kelasNama.localeCompare(y.kelasNama, 'id'));
    const MAKS = 5, kolom = (ikon, judul, sub, arr, kosong, lanjut) => `<div><h3><span class="ms">${ikon}</span>${judul} <small>${sub}</small></h3>${arr.length ? urut(arr).slice(0, MAKS).map(item).join('') + (arr.length > MAKS ? `<button type="button" class="dk-more" ${lanjut}>+${arr.length - MAKS} lainnya</button>` : '') : `<p class="text-sm text-gray-400">${kosong}</p>`}</div>`;
    const butuh = kini.filter(j => j.keadaan === 'BELUM_DIBUKA' || j.keadaan === 'TIDAK_DIBUKA').length;
    isiHtml($('#now'), !semuaSesi.length ? '' : (!kini.length && berikut.length) ? `<div class="dk-sendiri"><h3><span class="ms">schedule</span>Berikutnya <small>pukul ${esc(mulaiDepan)} &middot; belum ada sesi yang berlangsung</small></h3><div class="dk-ng">${urut(berikut).slice(0, 6).map(item).join('')}</div>${berikut.length > 6 ? `<button type="button" class="dk-more" data-fl="semua" style="margin-top:6px">+${berikut.length - 6} lainnya</button>` : ''}</div>` : (!kini.length && !berikut.length) ? `<div class="dk-now1"><span class="ms">event_available</span>Tidak ada sesi yang berlangsung. Semua jadwal hari ini sudah selesai.</div>` : `<div class="dk-now">${kolom('play_circle', 'Sedang berlangsung', `${kini.length} sesi${butuh ? ` &middot; <b style="color:#b91c1c">${butuh} belum dibuka</b>` : ''}`, kini, 'Tidak ada sesi yang berlangsung saat ini.', 'data-fl="kini"')}${kolom('schedule', 'Berikutnya', mulaiDepan ? `pukul ${esc(mulaiDepan)}` : '', berikut, 'Tidak ada sesi lagi hari ini.', 'data-fl="semua"')}</div>`);
    // daftar kelas menurut filter
    const f = FILTER[filterSesi][1];
    const daftarKartu = d.kelas.map(k => {
      const sesi = k.sesi.filter(j => f(j, now)); if (filterSesi !== 'semua' && !sesi.length) return '';
      const r = k.ringkasan;
      const tdb = k.sesi.filter(j => j.keadaan === 'TIDAK_DIBUKA').length, kn = k.sesi.filter(j => berlangsung(j, now)).length, msl = k.sesi.filter(bermasalah).length;
      const buka = filterSesi !== 'semua' || (bukaKelas.has(k.id) ? bukaKelas.get(k.id) : kn > 0);
      return `<div class="d-kartu ${msl > 0 ? 'mz' : ''}" id="kls-${k.id}"><div class="dk-kh ${buka ? 'o' : ''}" data-kt="${k.id}" role="button" tabindex="0" aria-expanded="${buka}"><div class="rg"><div class="d-hd"><div><a class="nm" href="${rekapLink(k.id)}">${esc(k.nama)}</a><div class="text-xs text-gray-500">${k.jumlahSiswa} siswa${r.belum ? ` &middot; ${r.belum} belum absen` : ''}${k.terbatas ? ' <span class="dk-tb" title="Anda bukan wali kelas ini, jadi angka hanya dari mapel yang Anda ajar">Mapel Anda saja</span>' : ''}</div></div>
        <div class="pc ${r.persen !== null && r.persen < 80 ? 't-merah' : 't-hijau'}">${persenTeks(r.persen)}</div></div>
        <div class="mt-2">${segBar(r)}</div>
        <div class="dk-ts"><span>${k.sesi.length} sesi</span>${kn ? `<span class="gr">${kn} berlangsung</span>` : ''}${tdb ? `<span class="rd">${tdb} tidak dibuka</span>` : ''}${r.alpa ? `<span class="rd">${r.alpa} alpa</span>` : ''}${r.terlambat ? `<span>${r.terlambat} terlambat</span>` : ''}</div></div><span class="ms ch">expand_more</span></div>
        <div class="d-sesi" ${buka ? '' : 'hidden'}>${sesi.map(j => `<div class="d-ses ${berlangsung(j, now) ? 'kini' : ''}"><span class="jm">${esc(j.jamMulai)}-${esc(j.jamSelesai)}</span>
          <div class="mp"><b>${esc(j.mapel)}</b><span>${esc(j.guru)}</span></div>
          ${berlangsung(j, now) ? '<span class="dk-live">Sekarang</span>' : ''}<span class="st st-${esc(KEADAAN_WARNA[j.keadaan] || '')}">${esc(KEADAAN_LABEL[j.keadaan] || j.keadaan)}</span>
          ${j.hadir === null ? '' : `<span class="text-xs text-gray-500 whitespace-nowrap">H ${j.hadir} &middot; T ${j.terlambat} &middot; I ${j.izin} &middot; S ${j.sakit} &middot; A ${j.alpa}${j.belum ? ` &middot; <b>${j.belum} belum</b>` : ''}</span>`}
          ${j.sesiId ? `<button type="button" class="btn" data-sesi="${j.sesiId}">Detail</button>` : ''}</div>`).join('') || '<p class="text-sm text-gray-400 text-center py-3">Tidak ada jadwal hari ini.</p>'}</div></div>`;
    }).filter(Boolean);
    const BATAS_KELAS = 6, lipat = daftarKartu.length > BATAS_KELAS;
    const kartu = (lipat && !semuaKelas ? daftarKartu.slice(0, BATAS_KELAS) : daftarKartu).join('') + (lipat ? `<button type="button" class="dk-more" data-lbh="1" style="justify-self:center;padding:10px 18px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;font-weight:700">${semuaKelas ? 'Ringkas daftar' : `Tampilkan semua ${daftarKartu.length} kelas`}</button>` : '');
    isiHtml($('#kls'), d.kelas.length ? (kartu || `<div class="d-kosong">Tidak ada sesi yang cocok dengan filter &ldquo;${esc(FILTER[filterSesi][0])}&rdquo; saat ini. <button type="button" class="dk-more" data-fl="semua">Tampilkan semua</button></div>`) : `<div class="d-kosong">${d.hariLibur ? 'Hari libur.' : 'Tidak ada kelas atau jadwal untuk ditampilkan hari ini.'}</div>`);
    labelBuka();
  }
  const labelBuka = () => { const l = [...$('#kls').querySelectorAll('.d-sesi')]; $('#bsk').textContent = l.length && l.every(x => !x.hidden) ? 'Tutup semua' : 'Buka semua'; $('#bsk').classList.toggle('hidden', !l.length); };
  const toggleKelas = id => { const el = $('#kls-' + id); if (!el) return; const sesi = el.querySelector('.d-sesi'), buka = sesi.hidden; bukaKelas.set(id, buka); sesi.hidden = !buka; el.querySelector('.dk-kh').classList.toggle('o', buka); el.querySelector('.dk-kh').setAttribute('aria-expanded', String(buka)); el.dataset.h = ''; $('#kls').dataset.h = ''; labelBuka(); };
  const bukaSemuaKelas = buka => { (dataHari ? dataHari.kelas : []).forEach(k => bukaKelas.set(k.id, buka)); $('#kls').dataset.h = ''; gambarSesiHariIni(); };
  const keKelas = id => { if (!$('#kls-' + id) && !semuaKelas) { semuaKelas = true; gambarSesiHariIni(); } const el = $('#kls-' + id); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.style.outline = '2px solid #16a34a'; setTimeout(() => { el.style.outline = ''; }, 1600); } };
  const setFilter = f => { filterSesi = f; gambarSesiHariIni(); $('#kh').scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  /* ---------- Data yang perlu dibereskan + aktivitas terbaru (admin) ---------- */
  const ITEM_KES = [['kelasTanpaWali', 'kelas belum punya wali', 'kelas.html'], ['kelasKosong', 'kelas belum ada siswa', 'kelas.html'], ['kelasTanpaJadwal', 'kelas belum punya jadwal', 'jadwal.html'], ['siswaBelumDitempatkan', 'siswa aktif belum punya kelas', 'siswa.html'], ['guruTanpaJadwal', 'guru aktif belum mengajar', 'guru.html']];
  async function muatKesehatan() {
    if (user.role !== 'ADMIN' || !$('#kes')) return;
    try {
      const r = await api('/dashboard/kesehatan'), ta = r.tahunAjaran;
      let catatan = '', peringatan = 0;
      if (!ta) { catatan = `<div class="dk-ta w">Belum ada tahun ajaran aktif. <a href="tahun-ajaran.html">Atur tahun ajaran</a></div>`; peringatan++; }
      else if (ta.sisaHari < 0) { catatan = `<div class="dk-ta w">Periode ${esc(ta.nama)} ${esc(cap(ta.semester))} sudah berakhir ${-ta.sisaHari} hari lalu. <a href="tahun-ajaran.html">Siapkan periode berikutnya</a></div>`; peringatan++; }
      else if (ta.sisaHari <= 14) { catatan = `<div class="dk-ta w">Periode ${esc(ta.nama)} ${esc(cap(ta.semester))} berakhir ${ta.sisaHari} hari lagi. <a href="tahun-ajaran.html">Siapkan periode berikutnya</a> (salin kelas dan naik kelas)</div>`; peringatan++; }
      else catatan = `<div class="dk-ta">Periode aktif ${esc(ta.nama)} ${esc(cap(ta.semester))} &middot; berakhir ${fmtTanggal(ta.selesai)} (${ta.sisaHari} hari lagi)</div>`;
      const baris = ITEM_KES.filter(([k]) => r[k] > 0), total = baris.length + peringatan;
      $('#kn').textContent = total + ' hal'; $('#kn').classList.toggle('hidden', !total);
      $('#kes').innerHTML = catatan + (baris.length ? `<div class="grid gap-2" style="grid-template-columns:minmax(0,1fr)">${baris.map(([k, t, h]) => `<a class="dk-kes w" href="${h}"><span class="n">${r[k]}</span><span class="t">${t}</span><span class="ms">chevron_right</span></a>`).join('')}</div>` : `<div class="dk-ok"><span class="ms">check_circle</span>Semua data kelas, siswa, dan guru sudah lengkap.</div>`);
    } catch (e) { galat($('#kes'), e); }
  }
  const ENTITAS_LABEL = { siswa: 'siswa', guru: 'guru', kelas: 'kelas', matapelajaran: 'mata pelajaran', mapel: 'mata pelajaran', jadwal: 'jadwal', tahunajaran: 'tahun ajaran', harilibur: 'hari libur', pengaturan: 'pengaturan kehadiran', pengajuan: 'pengajuan izin/sakit', kehadiran: 'kehadiran', sesiabsensi: 'sesi absensi', sesi: 'sesi absensi', user: 'akun pengguna', rekap: 'rekap kehadiran' };
  const AKSI_LABEL = { CREATE: ['menambah', 'add_circle'], UPDATE: ['mengubah', 'edit'], DELETE: ['menghapus', 'delete'], KOREKSI: ['mengoreksi', 'edit_note'], TANDAI_MANUAL: ['menandai manual', 'edit_note'], EKSPOR: ['mengekspor', 'download'], IMPORT: ['mengimpor', 'upload_file'], RESET_PASSWORD: ['mereset password', 'key'], RESET_PASSWORD_MASSAL: ['mereset password massal', 'key'], GANTI_PASSWORD: ['mengganti password', 'lock_reset'], SETUJUI: ['menyetujui', 'check_circle'], TOLAK: ['menolak', 'cancel'], SESI_BATAL: ['membatalkan', 'event_busy'], PINDAH_KELAS: ['memindahkan kelas', 'swap_horiz'], NAIK_KELAS: ['memproses naik kelas', 'upgrade'], AKTIFKAN_MASSAL: ['mengaktifkan', 'toggle_on'], NONAKTIFKAN_MASSAL: ['menonaktifkan', 'toggle_off'] };
  const waktuRelatif = iso => { const d = new Date(iso), s = Math.round((Date.now() - d) / 1000); if (s < 60) return 'baru saja'; if (s < 3600) return Math.round(s / 60) + ' menit lalu'; if (s < 86400) return Math.round(s / 3600) + ' jam lalu';
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: zona || undefined }).format(d); };
  async function muatAktivitas() {
    if (user.role !== 'ADMIN' || !$('#akt')) return;
    try {
      const r = await api('/audit?limit=30'), grup = [];
      for (const l of r.data) { const g = grup[grup.length - 1]; if (g && g.l.aksi === l.aksi && g.l.entitas === l.entitas && (g.l.pelaku && g.l.pelaku.id) === (l.pelaku && l.pelaku.id)) g.n++; else grup.push({ l, n: 1 }); }
      r.data = grup.slice(0, 6).map(g => ({ ...g.l, n: g.n }));
      $('#akt').innerHTML = r.data.length ? r.data.map(l => {
        const [aksi, ikon] = AKSI_LABEL[l.aksi] || [String(l.aksi).toLowerCase().replace(/_/g, ' '), 'info'], ent = ENTITAS_LABEL[String(l.entitas).toLowerCase()] || String(l.entitas), nm = (l.sesudah && l.sesudah.nama) || (l.sebelum && l.sebelum.nama) || '';
        return `<div class="dk-ak"><span class="ic"><span class="ms">${ikon}</span></span><div style="min-width:0"><b>${esc(l.pelaku ? l.pelaku.nama : 'Sistem')}</b> ${esc(aksi)} ${esc(ent)}${nm && l.n === 1 ? ` <b>${esc(nm)}</b>` : ''}${l.n > 1 ? ` <b>(${l.n}&times;)</b>` : ''}<small>${esc(waktuRelatif(l.waktu))}</small></div></div>`; }).join('')
        : '<p class="text-gray-400 text-sm">Belum ada aktivitas tercatat.</p>';
    } catch (e) { galat($('#akt'), e); }
  }

  /* ---------- Pembanding pekan ---------- */
  const koma = n => String(n).replace('.', ',');
  async function muatPekan() {
    try {
      const r = await api('/dashboard/pekan?' + qk());
      if (r.ini.persen === null) { $('#pek').innerHTML = ''; return; }
      const d = r.selisih, arah = d === null ? ['trending_flat', 'fl', ''] : Math.abs(d) < 0.1 ? ['trending_flat', 'fl', 'tidak berubah'] : d > 0 ? ['trending_up', 'up', `naik ${koma(d)} poin`] : ['trending_down', 'dn', `turun ${koma(Math.abs(d))} poin`];
      $('#pek').innerHTML = `<div class="dk-pek"><span class="ms ${arah[1]}">${arah[0]}</span><div>Kehadiran 7 hari terakhir <b>${koma(r.ini.persen)}%</b>${d === null ? ` &middot; <span class="text-gray-500">belum ada data 7 hari sebelumnya</span>` : ` &middot; <span class="${arah[1]}">${arah[2]}</span> dibanding 7 hari sebelumnya (${koma(r.lalu.persen)}%)`}</div></div>`;
    } catch (e) { $('#pek').innerHTML = ''; }
  }
  async function muatHari(diam) {
    try {
      const d = await api('/dashboard/hari-ini?' + qk()), t = JSON.stringify(d);
      if (diam && t === tandaHari) { waktuUpd(); return; }
      tandaHari = t; gambarHari(d);
    } catch (e) { if (!diam) galat($('#kls'), e); }
  }

  /* ---------- Validasi pengajuan izin/sakit (admin dan wali kelas) ---------- */
  async function muatPengajuan(diam) {
    if (!pengajuanUrl) return;
    if (!pengBerlaku()) { $('#pv').dataset.t = ''; $('#pn').classList.add('hidden'); $('#pmw').classList.add('hidden'); pengSemua = []; pengRows = []; $('#pv').innerHTML = '<div class="d-kosong" style="grid-column:1/-1">Izin &amp; sakit hanya diproses oleh wali kelas siswa. Kelas ini Anda ajar, bukan Anda walikan.</div>'; return; }
    try {
      const r = await api('/pengajuan?status=MENUNGGU&limit=100' + (kelasId ? '&kelasId=' + kelasId : '')), t = JSON.stringify(r);
      if (diam && t === $('#pv').dataset.t) return;
      $('#pv').dataset.t = t; pengSemua = r.data; pengRows = r.data;
      const layak = pengSemua.filter(p => p.lampiran.length > 0);
      $('#pmw').classList.toggle('hidden', layak.length < 2); $('#pmw').innerHTML = layak.length < 2 ? '' : `<span><b>${layak.length}</b> pengajuan sudah berlampiran.</span><button type="button" class="btn btn-p" id="pma"><span class="ms">done_all</span>Setujui semua berlampiran (${layak.length})</button>`;
      const total = r.meta ? r.meta.total : r.data.length; $('#pn').textContent = total + ' menunggu'; $('#pn').classList.toggle('hidden', !total);
      $('#pv').innerHTML = r.data.length ? r.data.slice(0, 3).map(p => `<div class="d-kartu"><div class="flex items-start gap-3"><span class="d-av">${esc(inisial(p.siswa.nama))}</span>
        <div class="min-w-0 flex-1"><div class="flex items-start justify-between gap-2"><b>${esc(p.siswa.nama)}</b>${lencanaJenis(p.jenis)}</div>
        <div class="text-xs text-gray-500">NIS ${esc(p.siswa.nis)}${p.siswa.kelas ? ' &middot; ' + esc(p.siswa.kelas.nama) : ''} &middot; ${fmtTanggal(p.tanggalMulai)}${p.lampiran.length ? '' : '<span class="dk-tl">Tanpa lampiran</span>'}</div>
        <p class="text-sm mt-1" style="overflow-wrap:anywhere">${esc(p.alasan)}</p></div></div>
        ${p.lampiran.length ? `<div class="d-lamp">${tombolLampiran(p)}</div>` : ''}
        <div class="d-aksi"><button type="button" class="d-btn-t" data-pa="tolak" data-id="${p.id}">Tolak</button><button type="button" class="d-btn-s" data-pa="setujui" data-id="${p.id}">Setujui</button></div></div>`).join('')
        : '<div class="d-kosong" style="grid-column:1/-1">Tidak ada pengajuan yang menunggu.</div>';
    } catch (e) { if (!diam) galat($('#pv'), e); }
  }
  function setujuiMassal() {
    const layak = pengSemua.filter(p => p.lampiran.length > 0); if (!layak.length) return;
    const dlg = dialogBaru(`<div class="p-6 grid gap-3" style="grid-template-columns:minmax(0,1fr)"><div><h2 class="text-lg font-extrabold">Setujui ${layak.length} pengajuan?</h2><p class="text-sm text-gray-500 mt-1">Hanya pengajuan yang sudah dilampiri bukti. Siswa akan tercatat Izin/Sakit pada sesi yang sudah ada di tanggal pengajuan. Pengajuan tanpa lampiran tidak ikut dan tetap menunggu.</p></div>
      <div class="overflow-y-auto" style="max-height:40vh"><table class="tbl"><tbody>${layak.map(p => `<tr><td><b>${esc(p.siswa.nama)}</b><br><span class="text-xs text-gray-500">${p.siswa.kelas ? esc(p.siswa.kelas.nama) + ' &middot; ' : ''}${fmtTanggal(p.tanggalMulai)}</span></td><td>${lencanaJenis(p.jenis)}</td><td class="text-xs text-gray-500">${esc(p.alasan).slice(0, 70)}</td></tr>`).join('')}</tbody></table></div>
      <p id="pmh" class="text-sm text-red-600 hidden"></p>
      <div class="flex justify-end gap-2"><button type="button" class="btn" data-x>Batal</button><button type="button" class="btn btn-p" id="pmy"><span class="ms">done_all</span>Ya, setujui semua</button></div></div>`, 640);
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    dlg.querySelector('#pmy').onclick = async () => {
      const b = dlg.querySelector('#pmy'); b.disabled = true; let ok = 0; const gagal = [];
      for (const [i, p] of layak.entries()) {
        b.textContent = `Memproses ${i + 1}/${layak.length}...`;
        try { await api(`/pengajuan/${p.id}/setujui`, { method: 'POST', body: {} }); ok++; } catch (e) { gagal.push(`${p.siswa.nama}: ${errText(e)}`); }
      }
      tandaHari = ''; muatPengajuan(); muatHari();
      if (!gagal.length) { dlg.close(); toast(`${ok} pengajuan disetujui`); return; }
      const h = dlg.querySelector('#pmh'); h.classList.remove('hidden'); h.innerHTML = `${ok} disetujui, ${gagal.length} gagal:<br>${gagal.map(esc).join('<br>')}`; b.textContent = 'Selesai'; b.onclick = () => dlg.close(); b.disabled = false;
    };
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
  const wadahGrafik = (id, tinggi) => { $('#' + id).innerHTML = `<div class="gf-w" style="position:relative;height:${tinggi}px"><canvas id="c-${id}" role="img"></canvas></div>`; };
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
      const r = await api(`/dashboard/tren?${qk('per=' + per)}`);
      if (!r.seri.length) { el.innerHTML = '<p class="text-center text-gray-400 py-10">Belum ada data sesi yang ditutup pada periode ini.</p>'; return; }
      if (!window.Chart) { el.innerHTML = tabelCadangan('Periode', r.seri.map(x => ({ ...x, nama: labelTren(x.label) }))); return; }
      wadahGrafik('tren', 260);
      const ambang = r.ambang ?? ambangK, nilai = r.seri.map(x => x.persen);
      const garisBatas = { id: 'batas', afterDatasetsDraw(c) { const { ctx, chartArea: a, scales: { y } } = c, py = y.getPixelForValue(ambang); if (py < a.top || py > a.bottom) return; ctx.save(); ctx.strokeStyle = '#475569'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a.left, py); ctx.lineTo(a.right, py); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#475569'; ctx.font = '700 11px sans-serif'; ctx.textAlign = 'right'; ctx.fillText('Batas ' + ambang + '%', a.right - 4, py - 5); ctx.restore(); } };
      const vv = nilai.filter(v => v !== null && v !== undefined), rendah = vv.length ? Math.min(...vv) : 100;
      // rentang dipersempit mengikuti data supaya naik-turunnya terbaca; batas hanya digambar bila masih terjangkau (selisih <= 15 poin)
      const minY = Math.max(0, ambang >= rendah - 15 ? Math.floor((Math.min(rendah, ambang) - 3) / 5) * 5 : Math.floor((rendah - 5) / 5) * 5);
      const batasTampak = ambang >= minY;
      const ket = $('#tren').nextElementSibling; if (ket) ket.textContent = batasTampak ? 'Garis putus-putus = batas kehadiran. Titik merah = di bawah batas.' : 'Sumbu dipersempit (' + minY + '–100%) agar naik-turun terbaca. Batas kehadiran ' + ambang + '% di luar rentang ini.';
      buatGrafik('tren', { type: 'line', plugins: [garisBatas],
        data: { labels: r.seri.map(x => labelTren(x.label)), datasets: [{ label: 'Kehadiran (%)', data: nilai, borderColor: WARNA_STATUS.hadir, backgroundColor: 'rgba(22,163,74,.08)', fill: true, tension: 0, spanGaps: true, borderWidth: 2.5, pointRadius: r.seri.length > 40 ? 2.5 : 4.5, pointBackgroundColor: nilai.map(v => (v !== null && v < ambang ? '#EF4444' : '#fff')), pointBorderColor: nilai.map(v => (v !== null && v < ambang ? '#EF4444' : WARNA_STATUS.hadir)), pointBorderWidth: 2 }] },
        options: { responsive: true, maintainAspectRatio: false, layout: { padding: { top: 8, right: 8 } }, scales: { y: { min: minY, max: 100, ticks: { font: { size: 12 }, stepSize: 5, callback: v => v + '%' } }, x: { grid: { display: false }, ticks: { font: { size: 12 }, maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } } }, plugins: { legend: { display: false },
          tooltip: { callbacks: { label: c => 'Kehadiran: ' + persenTeks(c.parsed.y), afterLabel: c => ringkasTip(r.seri[c.dataIndex]) } } } } });
      $('#c-tren').setAttribute('aria-label', 'Grafik garis persentase kehadiran per ' + per);
    } catch (e) { galat(el, e); }
  }
  /* Perbandingan antar kelas: batang kemajuan (bukan grafik), merah bila di bawah ambang yang diatur admin. */
  async function muatBanding() {
    const el = $('#band');
    try {
      let r = await api('/dashboard/perbandingan?' + qk('bulan=' + bulan)), catatan = '';
      if (!r.kelas.length && !bandingManual) {
        // bulan berjalan belum punya sesi tertutup: pakai bulan terakhir yang ada datanya
        const t = await api('/dashboard/tren?' + qk('per=bulan')), akhir = t.seri.length ? t.seri[t.seri.length - 1].label : null;
        if (akhir && akhir !== bulan) { bulan = akhir; $('#bl').value = bulan; r = await api('/dashboard/perbandingan?' + qk('bulan=' + bulan)); catatan = `Bulan berjalan belum ada sesi yang ditutup, jadi yang tampil bulan terakhir yang ada data (${new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(bulan + '-01T00:00:00Z'))}).`; }
      }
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
      const sH = r.kelas.reduce((n, k) => n + k.hadir + k.terlambat, 0), sD = sH + r.kelas.reduce((n, k) => n + k.alpa, 0), rata = sD ? Math.round((sH / sD) * 1000) / 10 : null;
      const selisih = k => { if (rata === null || k.persen === null) return ''; const d = Math.round((k.persen - rata) * 10) / 10, c = Math.abs(d) < 0.1 ? 'fl' : d > 0 ? 'up' : 'dn'; return `<span class="dk-sel ${c}" title="Selisih dari rata-rata semua kelas">${Math.abs(d) < 0.1 ? 'sama' : (d > 0 ? '+' : '\u2212') + String(Math.abs(d)).replace('.', ',')}</span>`; };
      const banyak = r.kelas.length > BATAS_BANDING, urutan = banyak ? [...r.kelas].sort((x, y) => (x.persen ?? 101) - (y.persen ?? 101)) : r.kelas, tampil = banyak && !semuaBanding ? urutan.slice(0, BATAS_BANDING) : urutan;
      el.innerHTML = (catatan ? `<p class="dk-bn">${catatan}</p>` : '') + `<div class="d-rank" ${banyak && semuaBanding ? 'style="max-height:360px;overflow-y:auto;padding-right:6px"' : ''}>${tampil.map(k => `<div><div class="r1"><a href="${rekapLink(k.id || '')}" style="color:inherit;text-decoration:none">${esc(k.nama)}</a><span class="${k.dibawahAmbang ? 't-merah' : 't-hijau'}">${persenTeks(k.persen)}${selisih(k)}</span></div>
        <div class="d-bar" style="position:relative;overflow:visible"><i style="width:${k.persen || 0}%;background:${k.dibawahAmbang ? WARNA_STATUS.alpa : WARNA_STATUS.hadir}"></i>${rata !== null ? `<u class="dk-avg" style="left:${rata}%"></u>` : ''}</div>
        <div class="r2">${k.hadir} hadir &middot; ${k.terlambat} terlambat &middot; ${k.izin + k.sakit} izin/sakit &middot; ${k.alpa} alpa</div></div>`).join('')}</div>
        <p class="text-xs text-gray-500 mt-3">${banyak ? 'Urut dari yang terendah. ' : ''}Garis hitam = rata-rata semua kelas${rata !== null ? ' (' + persenTeks(rata) + ')' : ''}; angka kecil = selisih kelas itu dari rata-rata. Merah: di bawah ambang ${r.ambang}%.</p>
        <div class="text-center mt-2"><a href="${rekapUrl}?tampilan=banding&bulan=${bulan}" style="font-size:13px;font-weight:700;color:#15803d;text-decoration:none">Lihat perbandingan lengkap di Rekap &rarr;</a></div>
        ${banyak ? `<div class="text-center mt-3"><button type="button" class="btn" id="bnb">${semuaBanding ? 'Tampilkan lebih sedikit' : `Tampilkan semua ${r.kelas.length} kelas`}</button></div>` : ''}`;
    } catch (e) { galat(el, e); }
  }

  /* ---------- Perlu perhatian (peringatan dini) ---------- */
  async function muatPerhatian() {
    try {
      const r = await api(`/dashboard/perlu-perhatian?${qk('hari=' + hariPerhatian, 'limit=50')}`);
      const jm = r.jumlah || { kritis: 0, waspada: 0 };
      $('#ap').innerHTML = `Periode ${fmtTanggal(r.periode.dari)} sampai ${fmtTanggal(r.periode.sampai)}. Ambang diatur admin: kehadiran di bawah ${r.ambang.kehadiran}%, terlambat ${r.ambang.terlambat}x, alpa ${r.ambang.alpa}x.
        ${r.siswa.length ? `<br><b style="color:#b91c1c">Kritis</b>: kehadiran di bawah ${r.ambang.kehadiran}% atau alpa ${2 * r.ambang.alpa}x lebih. <b style="color:#1d4ed8">Waspada</b>: sering terlambat atau alpa mulai melewati batas. Diurutkan dari yang paling parah.` : ''}`;
      $('#pfl').innerHTML = r.siswa.length ? [['semua', 'Semua', jm.kritis + jm.waspada], ['KRITIS', 'Kritis', jm.kritis], ['WASPADA', 'Waspada', jm.waspada]].map(([k, t, n]) => `<button type="button" class="d-pill ${fPerhatian === k ? 'on' : ''}" data-pf="${k}">${t}<b style="margin-left:5px;opacity:.7;font-weight:700">${n}</b></button>`).join('') : '';
      const daftar = fPerhatian === 'semua' ? r.siswa : r.siswa.filter(x => x.tingkat === fPerhatian);
      const tampil = semuaPerhatian ? daftar : daftar.slice(0, BATAS_PERHATIAN);
      $('#ppm').innerHTML = daftar.length > BATAS_PERHATIAN ? `<button type="button" class="btn" id="ppb">${semuaPerhatian ? 'Tampilkan lebih sedikit' : `Tampilkan semua ${daftar.length} siswa${fPerhatian === 'semua' ? '' : fPerhatian === 'KRITIS' ? ' kritis' : ' waspada'}`}</button>` : '';
      $('#pp').innerHTML = daftar.length ? tampil.map(s => { const kritis = s.tingkat === 'KRITIS';
        return `<a class="d-item dk-it" href="${rekapLink(s.kelas ? s.kelas.id : '', s.id)}" title="Buka detail ${esc(s.nama)} di Rekap"><span class="d-av">${esc(inisial(s.nama))}</span><div class="isi"><div class="flex items-start justify-between gap-2"><span class="nm">${esc(s.nama)}</span>
          <span class="dk-lvl2 ${kritis ? 'k' : 'w'}">${kritis ? 'Kritis' : 'Waspada'}</span></div>
          <div class="sb">${s.kelas ? esc(s.kelas.nama) + ' &middot; ' : ''}NIS ${esc(s.nis)}</div>
          <div class="d-mini mt-2"><span class="c-hijau">Kehadiran ${persenTeks(s.persen)}</span><span class="c-oranye">${s.terlambat}x terlambat</span><span class="c-merah">${s.alpa}x alpa</span></div></div></a>`; }).join('')
        : `<div class="d-kosong" style="grid-column:1/-1">${r.siswa.length ? 'Tidak ada siswa pada tingkat ini.' : 'Tidak ada siswa yang perlu perhatian pada periode ini.'}</div>`;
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
  $('#kls').onclick = e => { if (e.target.closest('[data-lbh]')) { semuaKelas = !semuaKelas; gambarSesiHariIni(); return; } const m = e.target.closest('[data-fl]'); if (m) { setFilter(m.dataset.fl); return; } if (!e.target.closest('a')) { const kt = e.target.closest('[data-kt]'); if (kt) { toggleKelas(+kt.dataset.kt); return; } } const b = e.target.closest('button[data-sesi]'); if (b) detailSesi(+b.dataset.sesi); };
  $('#bsk').onclick = () => { bukaSemuaKelas($('#bsk').textContent.trim() === 'Buka semua'); };
  $('#kls').onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-kt]')) { e.preventDefault(); toggleKelas(+e.target.dataset.kt); } };
  $('#fl').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { filterSesi = b.dataset.f; gambarSesiHariIni(); } };
  $('#now').onclick = e => { const m = e.target.closest('[data-fl]'); if (m) { setFilter(m.dataset.fl); return; } const b = e.target.closest('[data-go]'); if (!b) return; filterSesi = 'semua'; gambarSesiHariIni(); keKelas(b.dataset.go); };
  $('#warn').onclick = e => { if (e.target.closest('[data-lihat]')) setFilter('tidak'); };
  $('#kp').onclick = e => { const b = e.target.closest('.d-pill'); if (!b) return; kelasId = b.dataset.k; tandaiPill($('#kp'), 'k', kelasId); tandaHari = ''; muatSemua(); };
  $('#mu').onclick = () => { tandaHari = ''; muatSemua(); };
  $('#pp2').onclick = e => { const b = e.target.closest('.d-pill'); if (!b) return; per = b.dataset.p; tandaiPill($('#pp2'), 'p', per); muatTren(); };
  $('#band').onclick = e => { if (e.target.closest('#bnb')) { semuaBanding = !semuaBanding; muatBanding(); } };
  $('#bl').onchange = e => { if (e.target.value) { bulan = e.target.value; bandingManual = true; muatBanding(); } };
  $('#hp').onchange = e => { hariPerhatian = +e.target.value; semuaPerhatian = false; muatPerhatian(); };
  $('#pfl').onclick = e => { const b = e.target.closest('[data-pf]'); if (b) { fPerhatian = b.dataset.pf; semuaPerhatian = false; muatPerhatian(); } };
  $('#ppm').onclick = e => { if (e.target.closest('#ppb')) { semuaPerhatian = !semuaPerhatian; muatPerhatian(); } };
  if (pengajuanUrl) $('#pmw').onclick = e => { if (e.target.closest('#pma')) setujuiMassal(); };
  if (pengajuanUrl) $('#pv').onclick = e => {
    if (klikLampiran(e, id => pengRows.find(x => x.id === id))) return;
    const b = e.target.closest('button[data-pa]'); if (b) prosesPengajuan(+b.dataset.id, b.dataset.pa, b);
  };
  const muatSemua = () => { muatHari(); muatPengajuan(); muatPekan(); muatTren(); muatBanding(); muatPerhatian(); muatKesehatan(); muatAktivitas(); };
  const pill = (k, t, on) => `<button type="button" class="d-pill ${on ? 'on' : ''}" data-k="${k}">${esc(t)}</button>`;

  (async () => {
    try { zona = (await api('/pengaturan')).zonaWaktu || ''; } catch (e) { /* jam memakai zona perangkat */ }
    $('#kp').innerHTML = pill('', adalahGuru ? 'Semua kelas saya' : 'Semua kelas', true);
    try {
      const k = await api('/rekap/kelas-saya'), daftar = k.data; k.data.filter(x => x.wali).forEach(x => waliSet.add(x.id));
      if (adalahGuru && daftar.some(x => !x.wali)) $('#cak').classList.remove('hidden');
      if (adalahGuru && !daftar.length) {
        $('#isi').classList.add('hidden'); $('#kp').classList.add('hidden'); $('#mu').classList.add('hidden');
        $('#kosong').classList.remove('hidden'); $('#kosong').textContent = 'Dashboard ini menampilkan kelas yang Anda walikan atau ajar. Anda belum menjadi wali kelas dan belum punya jadwal mengajar di tahun ajaran aktif, jadi belum ada yang ditampilkan.';
        return;
      }
      if (daftar.length > BATAS_PILL) {
        $('#kp').classList.remove('d-pills');
        $('#kp').innerHTML = `<select id="ks" class="inp" style="max-width:280px" aria-label="Kelas"><option value="">${adalahGuru ? 'Semua kelas saya' : 'Semua kelas'}</option>${daftar.map(x => `<option value="${x.id}">${esc(x.nama)}</option>`).join('')}</select>`;
        $('#kp').onchange = e => { if (e.target.id !== 'ks') return; kelasId = e.target.value; tandaHari = ''; muatSemua(); };
      } else if (daftar.length > 1 || !adalahGuru) $('#kp').insertAdjacentHTML('beforeend', daftar.map(x => pill(x.id, x.nama)).join(''));
      else $('#kp').classList.add('hidden');
    } catch (e) { /* filter kelas tidak tersedia; dashboard tetap tampil untuk semua kelas dalam lingkup */ }
    // HP: kotak sekunder (tren, perbandingan, data, aktivitas) terlipat secara bawaan; ketuk judulnya untuk membuka.
    const bisaLipat = b => !/Validasi|perhatian/i.test((b.querySelector('.d-hd') || {}).textContent || '');
    const pasangLipat = () => document.querySelectorAll('#dash .dk-box, .dk-box').forEach(b => {
      if (b.dataset.lp) return; b.dataset.lp = '1';
      if (!bisaLipat(b) || !b.querySelector('.d-hd')) return;
      b.classList.add('dk-lipat'); if (matchMedia('(max-width:640px)').matches) b.classList.add('dk-tutup');
    });
    document.addEventListener('click', e => {
      const hd = e.target.closest('.dk-lipat > .d-hd'); if (!hd || e.target.closest('button,a,input,select,label')) return;
      hd.parentElement.classList.toggle('dk-tutup');
    });
    let lp = 0; new MutationObserver(() => { cancelAnimationFrame(lp); lp = requestAnimationFrame(pasangLipat); }).observe(document.body, { childList: true, subtree: true });
    pasangLipat();
    muatSemua();
    setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]')) { muatHari(true); muatPengajuan(true); gambarSesiHariIni(); } }, 20000);
  })();
}