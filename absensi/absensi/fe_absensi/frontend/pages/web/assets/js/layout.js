/* Layout bersama: sidebar + navbar + guard login (mock). Dipakai semua halaman admin. */
(function () {
  let user = null;
  try { user = JSON.parse(localStorage.getItem('user')); } catch (e) {}
  if (!user || !localStorage.getItem('token')) { location.replace('../login.html'); return; }

  const NAV = [
    ['Data Master', [
      ['siswa', 'Siswa', 'groups'], ['guru', 'Guru', 'badge'], ['kelas', 'Kelas', 'class'],
      ['mapel', 'Mata Pelajaran', 'menu_book'], ['jadwal', 'Jadwal Pelajaran', 'calendar_month'],
      ['tahun-ajaran', 'Tahun Ajaran', 'event'], ['hari-libur', 'Hari Libur', 'beach_access']]],
    ['Pengaturan', [['pengaturan', 'Pengaturan Kehadiran', 'tune']]],
  ];
  const cur = location.pathname.split('/').pop().replace('.html', '');
  const page = document.getElementById('page');
  const links = NAV.map(([g, items]) => `<p class="px-3 pt-4 pb-1 text-xs font-bold uppercase text-gray-400">${g}</p>` +
    items.map(([h, l, i]) => `<a href="${h}.html" class="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold ${h === cur ? 'bg-green-100 text-green-700' : 'text-gray-600 hover:bg-gray-100'}"><span class="ms">${i}</span>${l}</a>`).join('')).join('');

  document.body.insertAdjacentHTML('afterbegin', `
  <div class="flex min-h-screen">
    <aside id="sb" class="fixed inset-y-0 left-0 z-30 w-64 -translate-x-full lg:translate-x-0 lg:static bg-white border-r border-gray-200 p-4 transition-transform">
      <div class="flex items-center gap-2 px-2 pb-2"><span class="ms text-green-600" style="font-size:30px">school</span>
        <div><b class="text-lg leading-none">EduPresensi</b><p class="text-xs text-gray-500">Panel Admin</p></div></div>
      <nav>${links}</nav>
    </aside>
    <div id="ov" class="fixed inset-0 z-20 bg-black/40 hidden lg:hidden"></div>
    <div class="flex-1 min-w-0">
      <header class="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-gray-200 px-4 lg:px-8 h-14 flex items-center justify-between">
        <button id="mn" class="lg:hidden btn" aria-label="Menu"><span class="ms">menu</span></button>
        <span class="hidden lg:block text-sm text-gray-500">TA 2026/2027</span>
        <div class="flex items-center gap-3"><span class="text-sm font-semibold">${String(user.name ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')}</span>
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
  document.getElementById('lo').onclick = () => { localStorage.removeItem('user'); localStorage.removeItem('token'); location.href = '../login.html'; };

  let t;
  window.toast = msg => { const el = document.getElementById('toast'); el.textContent = msg; el.classList.remove('hidden'); clearTimeout(t); t = setTimeout(() => el.classList.add('hidden'), 2200); };
})();
