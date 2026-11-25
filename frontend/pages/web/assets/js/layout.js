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
      ['Akun & Pengaturan', [['admin/pengguna.html', 'Pengguna', 'manage_accounts'], ['admin/pengaturan.html', 'Pengaturan Kehadiran', 'tune']]],
    ],
    GURU: [['Absensi', [['guru/sesi.html', 'Sesi Absensi Mapel', 'qr_code_2'], ['guru/pengajuan.html', 'Izin & Sakit Siswa', 'medical_services']]],
      ['Monitoring', [['guru/dashboard-kelas.html', 'Dashboard Kelas', 'dashboard'], ['guru/rekap-kelas.html', 'Rekap & Ekspor', 'table_chart']]]],
    SISWA: [['Absensi', [['siswa/absen.html', 'Jadwal & Absen Mapel', 'how_to_reg'], ['siswa/izin.html', 'Ajukan Izin / Sakit', 'medical_services'], ['siswa/riwayat.html', 'Riwayat', 'history']]]],
    KEPSEK: [['Monitoring', [['kepsek/dashboard-sekolah.html', 'Dashboard Sekolah', 'dashboard'], ['kepsek/rekap-sekolah.html', 'Rekap & Ekspor', 'table_chart']]]],
  };
  const LABEL = { ADMIN: 'Panel Admin', GURU: 'Panel Guru', SISWA: 'Panel Siswa', KEPSEK: 'Panel Kepala Sekolah' };
  const h = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const cur = location.pathname.split('/').slice(-2).join('/');
  const links = (NAV[user.role] || []).map(([g, items]) => `<p class="px-3 pt-4 pb-1 text-xs font-bold uppercase text-gray-400">${g}</p>` +
    items.map(([href, label, icon]) => `<a href="${urlHalaman(href)}" class="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold ${href === cur ? 'bg-green-100 text-green-700' : 'text-gray-600 hover:bg-gray-100'}"><span class="ms">${icon}</span>${label}</a>`).join('')).join('');

  document.body.insertAdjacentHTML('afterbegin', `
  <div class="flex min-h-screen">
    <aside id="sb" class="fixed inset-y-0 left-0 z-30 w-64 -translate-x-full lg:translate-x-0 lg:static bg-white border-r border-gray-200 p-4 transition-transform">
      <div class="flex items-center gap-2 px-2 pb-2"><span class="ms text-green-600" style="font-size:30px">school</span>
        <div><b class="text-lg leading-none">EduPresensi</b><p class="text-xs text-gray-500">${LABEL[user.role] || ''}</p></div></div>
      <nav>${links}</nav>
    </aside>
    <div id="ov" class="fixed inset-0 z-20 bg-black/40 hidden lg:hidden"></div>
    <div class="flex-1 min-w-0">
      <header class="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-gray-200 px-4 lg:px-8 h-14 flex items-center justify-between">
        <button id="mn" class="lg:hidden btn" aria-label="Menu"><span class="ms">menu</span></button>
        <span id="ta" class="hidden lg:block text-sm text-gray-500">&nbsp;</span>
        <div class="flex items-center gap-3"><span class="text-sm font-semibold">${h(user.name)}</span>
          <button id="lo" class="btn"><span class="ms">logout</span>Keluar</button></div>
      </header>
      <main class="p-4 lg:p-8" id="main"></main>
    </div>
  </div><div id="toast" class="fixed bottom-5 right-5 z-50 hidden px-4 py-3 rounded-xl bg-gray-900 text-white text-sm"></div>`);

  const main = document.getElementById('main');
  main.insertAdjacentHTML('beforeend', `<h1 class="text-2xl font-extrabold">${page.dataset.title}</h1><p class="text-gray-500 mb-6">${page.dataset.desc || ''}</p>`);
  main.appendChild(page);

  const sb = document.getElementById('sb'), ov = document.getElementById('ov');
  const drawer = open => { sb.classList.toggle('-translate-x-full', !open); ov.classList.toggle('hidden', !open); };
  document.getElementById('mn').onclick = () => drawer(true);
  ov.onclick = () => drawer(false);
  // Keluar mencabut token di server, lalu membersihkan sesi di browser.
  document.getElementById('lo').onclick = async () => { try { await api('/auth/logout', { method: 'POST' }); } catch (e) {} hapusSesi(); pergi(urlHalaman('login.html')); };

  // Tahun ajaran aktif ditampilkan di navbar (peringatan bila belum ada, karena kelas dan impor siswa membutuhkannya).
  api('/tahun-ajaran?limit=100').then(r => {
    const a = r.data.find(t => t.aktif), el = document.getElementById('ta');
    el.innerHTML = a ? `TA ${h(a.nama)} &middot; ${a.semester === 'GANJIL' ? 'Ganjil' : 'Genap'}` : '<span class="text-yellow-700 font-semibold">Belum ada tahun ajaran aktif</span>';
  }).catch(() => {});

  let t;
  window.toast = msg => { const el = document.getElementById('toast'); el.textContent = msg; el.classList.remove('hidden'); clearTimeout(t); t = setTimeout(() => el.classList.add('hidden'), 2800); };
})();