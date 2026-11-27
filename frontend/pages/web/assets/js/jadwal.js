/* Jadwal pelajaran satu minggu (siswa dan guru). Wadah: <div id="jdw">. Dimuat setelah api.js, ui.js, layout.js.
   mulaiJadwal({ url, kolom }): url menghasilkan { data: [{ hari, jamMulai, jamSelesai, mapel, ruang, guru | kelas }] }; kolom 'guru' atau 'kelas' = keterangan di bawah nama mapel. */
function mulaiJadwal({ url, kolom }) {
  const root = document.getElementById('jdw'), user = getUser();
  if (!root || !user || !localStorage.getItem('token')) return;
  const HARI = ['SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'], NAMA = { SENIN: 'Senin', SELASA: 'Selasa', RABU: 'Rabu', KAMIS: 'Kamis', JUMAT: 'Jumat', SABTU: 'Sabtu' };
  const hariIni = HARI[new Date().getDay() - 1] || '';
  root.innerHTML = '<div class="d-kosong">Memuat jadwal...</div>';
  api(url).then(r => {
    const per = {}; HARI.forEach(h => { per[h] = []; }); r.data.forEach(j => per[j.hari] && per[j.hari].push(j));
    const total = r.data.length;
    if (!total) { root.innerHTML = '<div class="d-kosong">Belum ada jadwal pada tahun ajaran aktif.</div>'; return; }
    const pakai = HARI.filter(h => per[h].length || h !== 'SABTU');
    root.innerHTML = `${r.kelas ? `<p class="text-sm text-gray-500 mb-3">Kelas <b>${esc(r.kelas)}</b> &middot; ${total} jam pelajaran per minggu</p>` : `<p class="text-sm text-gray-500 mb-3">${total} jam mengajar per minggu</p>`}
      <div class="d-grid2" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))">${pakai.map(h => `<div class="d-kartu" ${h === hariIni ? 'style="border:2px solid #16A34A"' : ''}>
        <div class="d-hd"><b class="text-lg">${NAMA[h]}</b>${h === hariIni ? '<span class="st st-HADIR">Hari ini</span>' : `<span class="text-xs text-gray-400">${per[h].length} sesi</span>`}</div>
        <div class="d-sesi">${per[h].length ? per[h].map(j => `<div class="d-ses"><span class="jm">${esc(j.jamMulai)}-${esc(j.jamSelesai)}</span><div class="mp"><b>${esc(j.mapel)}</b><span>${esc(j[kolom] || '')}${j.ruang ? ' &middot; ' + esc(j.ruang) : ''}</span></div></div>`).join('')
          : '<p class="text-sm text-gray-400 text-center py-3">Tidak ada pelajaran.</p>'}</div></div>`).join('')}</div>`;
  }).catch(e => { root.innerHTML = `<p class="text-center text-red-600 py-6">${esc(errText(e))}</p>`; });
}