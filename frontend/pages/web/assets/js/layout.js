/* Layout bersama (sidebar + navbar) dan penjaga akses per peran.
   Peran yang boleh membuka halaman: <div id="page" data-roles="ADMIN"> (bawaan: ADMIN). */
(function () {
  const page = document.getElementById('page'), user = getUser();
  const next = location.pathname.split('/').slice(-2).join('/') + location.search, q = nextAman(next) ? '?next=' + encodeURIComponent(next) : '';
  if (!user || !localStorage.getItem('token')) { pergi(urlHalaman('login.html') + q); return; }
  if (user.mustChangePassword) { pergi(urlHalaman('ganti-password.html') + q); return; }
  if (!(page.dataset.roles || 'ADMIN').split(',').includes(user.role)) { pergi(homeUrl(user.role) || urlHalaman('login.html')); return; }

  const NAV = {
    ADMIN: [
      ['Monitoring', [['admin/dashboard.html', 'Dashboard', 'dashboard'], ['admin/rekap.html', 'Rekap & Ekspor', 'table_chart']]],
      ['Data Master', [
        ['admin/siswa.html', 'Siswa', 'groups'], ['admin/guru.html', 'Guru', 'badge'], ['admin/kelas.html', 'Kelas', 'class'],
        ['admin/mapel.html', 'Mata Pelajaran', 'menu_book'], ['admin/jadwal.html', 'Jadwal Pelajaran', 'calendar_month'],
        ['admin/tahun-ajaran.html', 'Tahun Ajaran', 'event'], ['admin/hari-libur.html', 'Hari Libur', 'beach_access']]],
      ['Absensi', [['admin/qr.html', 'QR Code & Sesi', 'qr_code_2'], ['admin/pengajuan-siswa.html', 'Izin & Sakit', 'medical_services']]],
      ['Akun & Pengaturan', [['admin/pengguna.html', 'Pengguna', 'manage_accounts'], ['admin/pengaturan.html', 'Pengaturan Kehadiran', 'tune'], ['admin/audit.html', 'Log Aktivitas', 'history']]],
    ],
    GURU: [['Menu', [['guru/beranda.html', 'Beranda', 'home'], ['guru/jadwal.html', 'Jadwal Mengajar', 'calendar_month']]],
      ['Absensi', [['guru/sesi.html', 'Sesi Absensi Mapel', 'qr_code_2'], ['guru/pengajuan.html', 'Izin & Sakit Siswa', 'medical_services']]],
      ['Monitoring', [['guru/daftar-siswa.html', 'Daftar Siswa Kelas', 'groups'], ['guru/dashboard-kelas.html', 'Dashboard Kelas', 'dashboard'], ['guru/rekap-kelas.html', 'Rekap & Ekspor', 'table_chart']]]],
    SISWA: [['Menu', [['siswa/beranda.html', 'Beranda', 'home'], ['siswa/jadwal.html', 'Jadwal Pelajaran', 'calendar_month']]],
      ['Absensi', [['siswa/absen.html', 'Jadwal & Absen Mapel', 'how_to_reg'], ['siswa/izin.html', 'Ajukan Izin / Sakit', 'medical_services'], ['siswa/riwayat.html', 'Riwayat', 'history']]]],
    KEPSEK: [['Menu', [['kepsek/beranda.html', 'Beranda', 'home']]],
      ['Monitoring', [['kepsek/daftar-siswa.html', 'Daftar Siswa', 'groups'], ['kepsek/dashboard-sekolah.html', 'Dashboard Sekolah', 'dashboard'], ['kepsek/rekap-sekolah.html', 'Rekap & Ekspor', 'table_chart'], ['kepsek/peringatan.html', 'Peringatan Dini', 'warning']]]],
  };
  const siswa = user.role === 'SISWA';
  // HP: viewport-fit=cover (untuk area aman iPhone) + CSS khusus HP (assets/css/mobile.css), dimuat setelah CSS halaman.
  { const mv = document.querySelector('meta[name=viewport]'); if (mv && !/viewport-fit/.test(mv.content)) mv.content += ',viewport-fit=cover'; }
  // Tampilan sidebar bertumpuk (logo di atas, tanpa header desktop, tombol Keluar di bawah nama): semua peran.
  // Keterangan singkat di banner halaman (kunci: folder/nama-file). Halaman yang tidak terdaftar memakai data-desc aslinya.
  const RINGKAS = {
    'admin/audit.html': 'Riwayat perubahan dan tindakan penting.', 'admin/guru.html': 'Kelola data guru dan akun loginnya.',
    'admin/hari-libur.html': 'Tanggal tanpa sesi absensi.', 'admin/jadwal.html': 'Atur jadwal pelajaran tiap kelas.',
    'admin/kelas.html': 'Kelola kelas dan wali kelas.', 'admin/mapel.html': 'Kelola mata pelajaran dan jam mingguan.',
    'admin/pengajuan-siswa.html': 'Proses izin dan sakit dari semua kelas.', 'admin/pengaturan.html': 'Aturan absensi dan batas peringatan.',
    'admin/pengguna.html': 'Akun admin dan kepala sekolah.', 'admin/qr.html': 'Buka sesi, tampilkan QR, pantau kehadiran.',
    'admin/rekap.html': 'Rekap kehadiran dan ekspor Excel.', 'admin/siswa.html': 'Kelola data siswa dan akun loginnya.',
    'admin/tahun-ajaran.html': 'Atur periode dan semester berjalan.',
    'guru/daftar-siswa.html': 'Siswa di kelas yang Anda walikan atau ajar.', 'guru/dashboard-kelas.html': 'Kehadiran kelas Anda hari ini dan tren.',
    'guru/jadwal.html': 'Jadwal mengajar Anda selama sepekan.', 'guru/pengajuan.html': 'Proses izin dan sakit siswa kelas Anda.',
    'guru/rekap-kelas.html': 'Rekap kehadiran kelas dan ekspor Excel.', 'guru/sesi.html': 'Buka sesi, tampilkan QR, pantau siswa.',
    'kepsek/daftar-siswa.html': 'Siswa per kelas dengan persentase kehadiran.', 'kepsek/dashboard-sekolah.html': 'Kehadiran sekolah: hari ini, tren, antar kelas.',
    'kepsek/peringatan.html': 'Siswa dengan kehadiran rendah atau sering alpa.', 'kepsek/rekap-sekolah.html': 'Rekap seluruh kelas dan ekspor Excel.',
    'web/profil.html': 'Data akun, kelas, dan keamanan.',
    'siswa/absen.html': 'Pindai QR di kelas saat guru membuka sesi.', 'siswa/izin.html': 'Ajukan untuk hari ini. Wali kelas yang memproses.',
    'siswa/jadwal.html': 'Jadwal pelajaran kelas Anda selama sepekan.', 'siswa/riwayat.html': 'Catatan kehadiran Anda di tiap mata pelajaran.'
  };
  const tumpuk = true;
  if (tumpuk) document.head.insertAdjacentHTML('beforeend', '<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@700;800&family=Poppins:wght@500&display=swap" rel="stylesheet">');
  const LABEL = { ADMIN: 'Panel Admin', GURU: 'Panel Guru', SISWA: 'Panel Siswa', KEPSEK: 'Panel Kepala Sekolah' };
  const h = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const cur = location.pathname.split('/').slice(-2).join('/');
  const links = (NAV[user.role] || []).map(([g, items]) =>
    items.map(([href, label, icon]) => `<a href="${urlHalaman(href)}" title="${h(label)}" class="flex items-center gap-3 px-3 ${tumpuk ? 'py-2.5' : 'py-2'} rounded-xl text-sm font-semibold ${cur.endsWith(href) ? 'bg-green-100 text-green-700' : 'text-gray-600 hover:bg-gray-100'}"><span class="ms shrink-0">${icon}</span><span class="sb-txt truncate">${label}</span></a>`).join('')).join('');

  const LOGO_LOKAL = urlHalaman('assets/images/logo-smkn7.png'), LOGO_CADANGAN = 'https://lh3.googleusercontent.com/aida-public/AB6AXuBOSXFqjxT6hD8IN1X0AvL6cShtxTrQ6RZCr4GQ7Bl5qCg31GfoB4N8HY6MEBJaKnbclNuV1KUbPGtuby-7dggwD9QudA6o9BWaHd87BCIa3tLJkBKCULpUTIXLjaRsN9S-ZSiTWqMlRi5868lK7b_eEyKfZ2ZBGamaajSprQS3J13utcwdjkgU9gpRE9E-y7C8wczhzg88t5uLQ8FALHQQR2gXR51EFlOrt6S0VmUY2kic9Hf5pew1qe2NWQrl5UTuAA';
  const logo = c => `<img data-logo src="${LOGO_LOKAL}" alt="Logo SMKN 7 Makassar" class="${c}" style="object-fit:contain">`;
  const inisial = String(user.name || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
  const hari = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  document.head.insertAdjacentHTML('beforeend', `<style>
    .hero{position:relative;overflow:hidden;border-radius:24px;padding:24px 28px;margin-bottom:24px;color:#fff;background:linear-gradient(120deg,#14532D 0%,#16A34A 70%,#4ADE80 130%);box-shadow:0 10px 30px -12px rgba(21,128,61,.6)}
    .hero::before,.hero::after{content:"";position:absolute;border-radius:50%;background:rgba(255,255,255,.08)}
    .hero::before{width:220px;height:220px;right:-50px;top:-90px}.hero::after{width:140px;height:140px;right:110px;bottom:-80px}
    .hero h1{font-size:26px;font-weight:800;line-height:1.2;position:relative}.hero p{opacity:.9;margin-top:4px;position:relative;max-width:640px}
    .hero .chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;position:relative}
    .hero .chips span{display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.22);padding:4px 12px;border-radius:999px;font-size:12px;font-weight:700}
    .hero .chips .ms{font-size:16px}
    @media(max-width:640px){.hero{padding:18px;border-radius:20px}.hero h1{font-size:21px}}
    #sb a:focus-visible{outline:2px solid #16A34A}
    .sp-hero{position:relative;overflow:hidden;border-radius:24px;padding:28px 34px;margin-bottom:24px;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap;background:linear-gradient(120deg,#14532D 0%,#15803D 60%,#22C55E 140%);box-shadow:0 10px 30px -12px rgba(21,128,61,.6)}
    .sp-hero::before{content:"";position:absolute;width:260px;height:260px;border-radius:50%;background:rgba(255,255,255,.07);right:-60px;top:-110px}
    .sp-hero>*{position:relative}.sp-av{width:94px;height:94px;border-radius:50%;background:rgba(255,255,255,.18);color:#fff;font-size:34px;font-weight:800;border:4px solid rgba(255,255,255,.55);display:flex;align-items:center;justify-content:center;flex:none;overflow:hidden}
    .sp-hero h1{font-size:25px;font-weight:800;line-height:1.2;text-transform:uppercase}.sp-sek{font-weight:700;opacity:.95;margin-top:2px}.sp-info{display:flex;align-items:center;gap:6px;margin-top:6px;font-size:13px;opacity:.95}
    .sp-smt{text-align:right}.sp-smt small{display:block;font-size:11px;font-weight:700;letter-spacing:.12em;opacity:.85}.sp-smt b{display:block;font-size:27px;font-weight:800;line-height:1.2;margin-top:2px}.sp-smt span{font-size:13px;opacity:.9}
    @media(max-width:640px){.sp-hero{padding:18px;border-radius:20px}.sp-av{width:64px;height:64px}.sp-hero h1{font-size:17px}.sp-smt{text-align:left}}
    .sb-tgl{position:absolute;right:-13px;top:50%;transform:translateY(-50%);width:26px;height:36px;border-radius:10px;background:#fff;border:1px solid #e2e8f0;color:#64748b;box-shadow:0 2px 8px rgba(15,23,42,.08);cursor:pointer;z-index:40;transition:color .15s,background .15s}
    .sb-tgl:hover{color:#15803d;background:#f0fdf4}
    .sb-tgl .ms{transition:transform .2s}
    @media(min-width:1024px){
      #sb.sb-col{width:76px}
      #sb.sb-col .sb-in{padding:16px 10px}
      #sb.sb-col .sb-txt,#sb.sb-col .sb-grp,#sb.sb-col .sb-brand{display:none}
      #sb.sb-col nav a,#sb.sb-col .sb-prof,#sb.sb-col #lo{justify-content:center;padding-left:0;padding-right:0;gap:0}
      #sb.sb-col .sb-head{justify-content:center;padding-left:0;padding-right:0;gap:0}
      #sb.sb-col .sb-logo{width:40px;height:40px}
      #sb.sb-col .sb-tgl .ms{transform:rotate(180deg)}
    }
  </style>`);
  // CSS HP dimuat sesudah semua gaya di atas supaya menang atas aturan yang sama.
  document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="${urlHalaman('assets/css/mobile.css')}">`);
  document.body.insertAdjacentHTML('afterbegin', `
  <div class="flex min-h-screen">
    <aside id="sb" class="fixed inset-y-0 left-0 z-30 w-64 -translate-x-full lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen lg:self-start lg:flex-none flex flex-col bg-white border-r border-gray-200 transition-all duration-200">
      <button id="sb-tgl" type="button" aria-label="Lipat atau buka sidebar" class="hidden lg:flex items-center justify-center sb-tgl"><span class="ms" style="font-size:18px">chevron_left</span></button>
      <div class="sb-in flex-1 flex flex-col overflow-y-auto overflow-x-hidden p-4">
        ${tumpuk ? `<div class="sb-head flex flex-col items-center text-center px-2 pb-4 border-b border-gray-100">${logo('sb-logo w-16 h-16')}
          <span class="sb-brand mt-1 text-[9px] font-extrabold tracking-wide text-gray-800 leading-none whitespace-nowrap">SMKN 7 MAKASSAR</span>
          <div class="sb-brand mt-3 leading-none" style="font-family:'Montserrat',sans-serif"><span class="text-[26px] font-extrabold tracking-tight"><span style="color:#1E3A8A">SI</span><span style="color:#15803D">HAD</span><span style="color:#B45309">IR</span></span>
            <span class="block mt-0.5 text-[5px] font-medium text-slate-500 tracking-wide whitespace-nowrap" style="font-family:'Poppins',sans-serif">Sistem Informasi Kehadiran Siswa</span></div></div>`
        : `<div class="sb-head flex items-center gap-3 px-2 pb-3 border-b border-gray-100">${logo('sb-logo w-11 h-11 shrink-0')}
          <div class="sb-brand"><b class="text-lg leading-none">SIHADIR</b><p class="text-xs text-gray-500 mt-0.5">${LABEL[user.role] || ''}</p></div></div>`}
        <nav class="flex-1 ${tumpuk ? 'pt-5 flex flex-col gap-2.5' : ''}">${links}</nav>
        <div class="mt-4 pt-3 border-t border-gray-100 px-1">
          <a href="${urlHalaman('profil.html')}" title="Profil saya: foto, data diri, ganti password" class="sb-prof flex items-center gap-3 p-2 -mx-1 rounded-xl ${cur.endsWith('profil.html') ? 'bg-green-100' : 'hover:bg-gray-100'}">
            <span data-av data-ini="${h(inisial)}" class="w-10 h-10 rounded-full bg-green-100 text-green-700 font-extrabold text-sm flex items-center justify-center shrink-0 overflow-hidden">${h(inisial)}</span>
            <span class="sb-txt min-w-0 flex-1"><span class="block text-sm font-bold truncate">${h(user.name)}</span><span class="block text-xs text-gray-500">${(LABEL[user.role] || '').replace('Panel ', '')}</span></span>
            <span class="sb-txt ms text-gray-400" style="font-size:18px">chevron_right</span></a>
          ${tumpuk ? `<button id="lo" title="Keluar" class="mt-3 w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold text-gray-600 hover:bg-red-50 hover:text-red-600"><span class="ms shrink-0">logout</span><span class="sb-txt">Keluar</span></button>` : ''}
        </div>
      </div>
    </aside>
    <div id="ov" class="fixed inset-0 z-20 bg-black/40 hidden lg:hidden"></div>
    <div class="flex-1 min-w-0">
      <header class="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-gray-200 px-4 lg:px-8 h-14 flex items-center justify-between ${tumpuk ? 'lg:hidden' : ''}">
        ${tumpuk ? `<span class="hd-brand lg:hidden">${logo('hd-logo')}<span class="hd-kap">SMKN 7 MAKASSAR</span></span>
        <span class="hd-wm lg:hidden" style="font-family:'Montserrat',sans-serif"><span class="hd-wm-n"><span style="color:#1E3A8A">SI</span><span style="color:#15803D">HAD</span><span style="color:#B45309">IR</span></span><span class="hd-wm-s" style="font-family:'Poppins',sans-serif">Sistem Informasi Kehadiran Siswa</span></span>
        <button id="mn" class="lg:hidden btn hd-mn" aria-label="Menu"><span class="ms">menu</span></button>`
          : `<span id="ta" class="hidden lg:block text-sm text-gray-500">&nbsp;</span>
        <div class="flex items-center gap-3"><span class="hidden sm:block text-sm font-semibold">${h(user.name)}</span>
          <button id="lo" class="btn"><span class="ms">logout</span>Keluar</button></div>`}
      </header>
      <main class="p-4 lg:p-8" id="main"></main>
    </div>
  </div><div id="toast" class="fixed bottom-5 right-5 z-50 hidden px-4 py-3 rounded-xl bg-gray-900 text-white text-sm"></div>`);
  // Logo: file lokal assets/images/logo-smkn7.png dulu; bila tidak ada, logo daring; bila gagal juga, ikon.
  const pasangLogo = () => document.querySelectorAll('img[data-logo]').forEach(im => { if (im.onerror) return; im.onerror = () => { if (!im.dataset.c) { im.dataset.c = 1; im.src = LOGO_CADANGAN; } else im.outerHTML = '<span class="ms text-green-600" style="font-size:36px">school</span>'; }; });
  pasangLogo();

  const main = document.getElementById('main');
  if (page.dataset.profil) {
    main.insertAdjacentHTML('beforeend', `<section class="sp-hero"><div class="flex items-center gap-4 min-w-0"><div class="sp-av" data-av data-ini="${h(inisial)}">${h(inisial)}</div>
      <div class="min-w-0"><h1>${h(user.name)}</h1><p class="sp-sek">SMK NEGERI 7 MAKASSAR</p><p class="sp-info"><span class="ms" style="font-size:18px">school</span><span id="pf-kelas">${siswa ? 'Memuat data kelas...' : user.role === 'GURU' ? 'Memuat data...' : (LABEL[user.role] || '').replace('Panel ', '')}</span></p></div></div>
      <div class="sp-smt"><small>SEMESTER</small><b id="pf-smt">-</b><span id="pf-ta">&nbsp;</span></div></section>`);
    const isiTA = ta => {
      document.getElementById('pf-smt').textContent = ta ? (ta.semester === 'GANJIL' ? 'Ganjil' : 'Genap') : '-';
      document.getElementById('pf-ta').textContent = ta ? 'Tahun Ajaran ' + ta.nama : 'Belum ada tahun ajaran aktif';
    };
    if (siswa) {
      // Promise bersama agar halaman (beranda) memakai data yang sama tanpa memanggil dua kali.
      window.profilSiswa = api('/saya/profil');
      window.profilSiswa.then(p => {
        document.getElementById('pf-kelas').innerHTML = p.kelas ? `Kelas ${h(p.kelas.nama)}${p.kelas.jurusan ? `<span class="sp-jur"> \u2014 ${h(p.kelas.jurusan)}</span>` : ''}` : 'Belum terdaftar di kelas';
        isiTA(p.tahunAjaran);
      }).catch(e => { document.getElementById('pf-kelas').textContent = 'Data kelas tidak dapat dimuat'; });
    } else if (user.role === 'GURU') {
      Promise.all([api('/rekap/kelas-saya'), api('/tahun-ajaran?limit=100'), api('/kelas?limit=200').catch(() => ({ data: [] }))]).then(([k, t, kl]) => {
        // Sama seperti siswa: "Kelas X-A \u2014 Jurusan" untuk kelas perwalian; guru tanpa perwalian: "Guru Mata Pelajaran".
        const jur = Object.fromEntries(kl.data.map(x => [x.id, x.jurusan])), wali = k.data.filter(x => x.wali), ajar = k.data.filter(x => !x.wali).length;
        document.getElementById('pf-kelas').innerHTML = wali.length ? wali.map(x => `Kelas ${h(x.nama)}${jur[x.id] ? `<span class="sp-jur"> \u2014 ${h(jur[x.id])}</span>` : ''}`).join(' \u2022 ') : 'Guru Mata Pelajaran' + (ajar ? ` \u2022 Mengajar di ${ajar} kelas` : '');
        isiTA(t.data.find(x => x.aktif));
      }).catch(e => { document.getElementById('pf-kelas').textContent = 'Data tidak dapat dimuat'; });
    } else {
      // Admin / kepala sekolah: peran + tahun ajaran aktif.
      document.getElementById('pf-kelas').textContent = user.role === 'ADMIN' ? 'Administrator Sistem' : 'Kepala Sekolah';
      api('/tahun-ajaran?limit=100').then(t => isiTA(t.data.find(x => x.aktif))).catch(() => isiTA(null));
    }
  } else main.insertAdjacentHTML('beforeend', `<section class="hero"><h1>${page.dataset.title}</h1><p>${RINGKAS[location.pathname.split('/').slice(-2).join('/')] || page.dataset.desc || ''}</p>
    <div class="chips"><span><span class="ms">event</span>${h(hari)}</span><span><span class="ms">badge</span>${(LABEL[user.role] || '').replace('Panel ', '')}</span><span id="hta"><span class="ms">school</span>SMKN 7 Makassar</span></div></section>`);
  main.appendChild(page);
  pasangLogo();

  // Foto profil: diambil dengan token (tidak publik), lalu dipasang ke semua elemen [data-av]; tanpa foto tampil inisial.
  window.fotoProfil = null;
  const pasangFoto = () => document.querySelectorAll('[data-av]').forEach(el => { el.innerHTML = window.fotoProfil ? `<img src="${window.fotoProfil}" alt="Foto profil" style="width:100%;height:100%;object-fit:cover">` : h(el.dataset.ini || ''); });
  const muatFoto = async () => {
    try { const b = await apiBlob('/foto/saya'); if (window.fotoProfil) URL.revokeObjectURL(window.fotoProfil); window.fotoProfil = b.size ? URL.createObjectURL(b) : null; } catch (e) { window.fotoProfil = null; }
    pasangFoto();
  };
  window.pasangFoto = pasangFoto; window.muatFotoProfil = muatFoto;
  window.addEventListener('foto-berubah', muatFoto); // dikirim halaman Profil Saya setelah ganti/hapus foto
  muatFoto();

  const sb = document.getElementById('sb'), ov = document.getElementById('ov'), sbTgl = document.getElementById('sb-tgl');
  if (localStorage.getItem('sb_col') === '1') sb.classList.add('sb-col');
  if (sbTgl) sbTgl.onclick = () => { const col = sb.classList.toggle('sb-col'); localStorage.setItem('sb_col', col ? '1' : '0'); };
  const drawer = open => { sb.classList.toggle('-translate-x-full', !open); ov.classList.toggle('hidden', !open); };
  document.getElementById('mn').onclick = () => drawer(true);
  ov.onclick = () => drawer(false);

  // Navigasi bawah (HP/tablet): menu utama tiap peran dalam jangkauan ibu jari. Menu lengkap, Profil, dan Keluar lewat tombol garis tiga di kanan atas.
  const BN = {
    SISWA: [['siswa/beranda.html', 'Beranda', 'home'], ['siswa/jadwal.html', 'Jadwal', 'calendar_month'], ['siswa/absen.html', 'Absen', 'qr_code_scanner', 1], ['siswa/izin.html', 'Izin', 'medical_services'], ['siswa/riwayat.html', 'Riwayat', 'history']],
    GURU: [['guru/beranda.html', 'Beranda', 'home'], ['guru/jadwal.html', 'Jadwal', 'calendar_month'], ['guru/sesi.html', 'Sesi', 'qr_code_2', 1], ['guru/pengajuan.html', 'Izin', 'medical_services'], ['guru/rekap-kelas.html', 'Rekap', 'table_chart']],
    KEPSEK: [['kepsek/beranda.html', 'Beranda', 'home'], ['kepsek/daftar-siswa.html', 'Siswa', 'groups'], ['kepsek/dashboard-sekolah.html', 'Dashboard', 'dashboard'], ['kepsek/rekap-sekolah.html', 'Rekap', 'table_chart'], ['kepsek/peringatan.html', 'Peringatan', 'warning']],
    ADMIN: [['admin/dashboard.html', 'Dashboard', 'dashboard'], ['admin/jadwal.html', 'Jadwal', 'calendar_month'], ['admin/qr.html', 'QR & Sesi', 'qr_code_2', 1], ['admin/pengajuan-siswa.html', 'Izin', 'medical_services'], ['admin/rekap.html', 'Rekap', 'table_chart']],
  }[user.role];
  if (BN) {
    document.body.insertAdjacentHTML('beforeend', `<nav class="bn" aria-label="Navigasi utama">${BN.map(x => x
      ? `<a href="${urlHalaman(x[0])}" class="${x[3] ? 'utama ' : ''}${cur.endsWith(x[0]) ? 'on' : ''}" ${cur.endsWith(x[0]) ? 'aria-current="page"' : ''}><span class="ic"><span class="ms">${x[2]}</span></span><span class="t">${h(x[1])}</span></a>`
      : '').join('')}</nav>`);  }
  // Keluar mencabut token di server, lalu membersihkan sesi di browser.
  document.getElementById('lo').onclick = async () => { try { await api('/auth/logout', { method: 'POST' }); } catch (e) {} hapusSesi(); pergi(urlHalaman('login.html')); };

  // Tahun ajaran aktif ditampilkan di navbar (peringatan bila belum ada, karena kelas dan impor siswa membutuhkannya).
  if (!siswa) api('/tahun-ajaran?limit=100').then(r => {
    const a = r.data.find(t => t.aktif), el = document.getElementById('ta');
    const hta = document.getElementById('hta'); if (a && hta) hta.innerHTML = `<span class="ms">calendar_month</span>TA ${h(a.nama)} &middot; ${a.semester === 'GANJIL' ? 'Ganjil' : 'Genap'}`;
    if (el) el.innerHTML = a ? `TA ${h(a.nama)} &middot; ${a.semester === 'GANJIL' ? 'Ganjil' : 'Genap'}` : '<span class="text-yellow-700 font-semibold">Belum ada tahun ajaran aktif</span>';
  }).catch(() => {});

  // Tabel (<= 8 kolom) menjadi kartu baris di HP: beri label tiap sel dari kepala tabel (CSS di mobile.css, hanya aktif <= 640px).
  const kartuTabel = () => document.querySelectorAll('table.tbl, table.kl-tb, table.mp-tb, table.au-dt, table.pk-tbl, table.lp-tbl').forEach(tb => {
    if (tb.hasAttribute('data-nokartu') || tb.style.minWidth) return;
    const th = [...tb.querySelectorAll('thead th')]; if (th.length < 2 || th.length > 8) return;
    const lb = th.map(x => x.textContent.replace(/[\s\u2191\u2193]+$/, '').replace(/arrow_\w+|unfold_\w+/g, '').trim());
    tb.classList.add('tbl-k');
    tb.querySelectorAll('tbody tr').forEach(tr => {
      if (tr.dataset.k === String(tr.children.length) && tr.dataset.kh === tr.innerHTML.length + '') return;
      const td = [...tr.children]; tr.dataset.k = td.length; tr.dataset.kh = tr.innerHTML.length;
      if (td.length === 1 || td.some(c => c.colSpan > 1)) { td.forEach(c => c.classList.add('t-e')); return; }
      const cb = td[0].querySelector('input[type=checkbox]') && !td[0].textContent.trim(); tr.classList.toggle('has-cb', !!cb);
      const j = td.findIndex((c, i) => !(cb && i === 0)), a = td.length - 1;
      td.forEach((c, i) => {
        c.dataset.l = lb[i] || ''; c.classList.toggle('t-cb', !!cb && i === 0); c.classList.toggle('t-j', i === j);
        c.classList.toggle('t-a', i === a && i > j && !!c.querySelector('button,a,.btn') && (!lb[i] || /aksi|opsi|kelola/i.test(lb[i])));
      });
    });
  });
  // Daftar panjang di HP: tampilkan 8 baris pertama, sisanya lewat tombol "Tampilkan semua" (hanya terlihat <= 640px, lihat mobile.css).
  const LP_AWAL = 8, LP_MIN = 11;
  const lipatBaris = () => document.querySelectorAll('table.tbl-k').forEach(tb => {
    const baris = [...tb.querySelectorAll('tbody tr')].filter(tr => !tr.querySelector('.t-e'));
    const wadah = tb.closest('.overflow-x-auto') || tb;
    let btn = wadah.nextElementSibling; if (btn && !btn.classList.contains('lp-btn')) btn = null;
    if (baris.length < LP_MIN) { if (btn) btn.remove(); baris.forEach(tr => tr.classList.remove('lp')); return; }
    const buka = tb.dataset.lpb === '1';
    baris.forEach((tr, i) => tr.classList.toggle('lp', !buka && i >= LP_AWAL));
    if (!btn) { btn = document.createElement('button'); btn.type = 'button'; btn.className = 'lp-btn'; wadah.after(btn); btn.onclick = () => { tb.dataset.lpb = tb.dataset.lpb === '1' ? '0' : '1'; lipatBaris(); if (tb.dataset.lpb === '0') wadah.scrollIntoView({ block: 'nearest' }); }; }
    btn.textContent = buka ? 'Tampilkan lebih sedikit' : `Tampilkan semua ${baris.length} baris`;
  });
  let kt = 0; new MutationObserver(() => { cancelAnimationFrame(kt); kt = requestAnimationFrame(() => { kartuTabel(); lipatBaris(); }); }).observe(main, { childList: true, subtree: true });
  kartuTabel(); lipatBaris();

  let t;
  window.toast = msg => { const el = document.getElementById('toast'); el.textContent = msg; el.classList.remove('hidden'); clearTimeout(t); t = setTimeout(() => el.classList.add('hidden'), 2800); };
})();