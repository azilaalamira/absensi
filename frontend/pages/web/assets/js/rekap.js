/* Halaman rekap kehadiran: rekap per kelas, detail per siswa, koreksi, dan ekspor Excel. Wadah: <div id="rekap">.
   Dimuat setelah api.js, ui.js, absensi.js, layout.js, koreksi.js. Data dari /rekap/*, hanya sesi yang sudah ditutup.
   Parameter alamat (opsional): ?kelas=ID&siswa=ID membuka rekap kelas itu dan langsung detail siswanya (dipakai tautan dari dashboard). */
const LABEL_PERHATIAN = {
  PERSEN_RENDAH: a => `Kehadiran di bawah ${a.kehadiran}%`,
  SERING_TERLAMBAT: a => `Terlambat ${a.terlambat}x atau lebih`,
  ALPA_BERULANG: a => `Alpa ${a.alpa}x atau lebih`,
};
const persenRekap = p => (p === null || p === undefined ? '-' : p + '%');
const bersihNama = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function mulaiRekap() {
  const root = document.getElementById('rekap'), user = getUser();
  if (!root || !user || !localStorage.getItem('token')) return;
  const bolehKoreksi = user.role !== 'KEPSEK', $ = s => root.querySelector(s);
  const params = new URLSearchParams(location.search);
  const bulanIni = new Date().toLocaleDateString('sv-SE').slice(0, 7), hariIni = new Date().toLocaleDateString('sv-SE');
  let zona = '', kelas = [], hasil = null, urut = 'nama', cari = '', hanyaPerhatian = false, siswaAwal = params.get('siswa'), seq = 0;

  root.innerHTML = `
    <div class="card p-4 mb-4 grid gap-3">
      <div class="flex flex-wrap items-end gap-3">
        <label class="text-sm font-semibold">Kelas<select id="kf" class="inp mt-1" style="min-width:190px"></select></label>
        <label class="text-sm font-semibold">Mata pelajaran<select id="mf" class="inp mt-1" style="min-width:190px"><option value="">Semua mapel</option></select></label>
        <label class="text-sm font-semibold">Periode<select id="pm" class="inp mt-1"><option value="bulan">Per bulan</option><option value="rentang">Rentang tanggal</option><option value="semester">Per semester</option></select></label>
        <label class="text-sm font-semibold" id="p-bulan">Bulan<input id="bl" type="month" class="inp mt-1"></label>
        <span id="p-rentang" class="hidden flex flex-wrap items-end gap-2"><label class="text-sm font-semibold">Dari<input id="dr" type="date" class="inp mt-1"></label><label class="text-sm font-semibold">Sampai<input id="sp" type="date" class="inp mt-1"></label></span>
        <label class="text-sm font-semibold hidden" id="p-semester">Semester<select id="ta" class="inp mt-1" style="min-width:190px"></select></label>
      </div>
      <div class="flex flex-wrap items-end gap-3 border-t pt-3">
        <label class="text-sm font-semibold">Isi ekspor<select id="em" class="inp mt-1"><option value="ringkasan">Ringkasan per siswa</option><option value="harian">Kolom per tanggal</option><option value="detail">Detail per sesi</option></select></label>
        <label class="text-sm font-semibold">Cakupan<select id="ec" class="inp mt-1"><option value="kelas">Kelas ini saja</option><option value="semua">Semua kelas yang boleh saya lihat</option></select></label>
        <button type="button" class="btn btn-p" id="ek"><span class="ms">download</span>Ekspor Excel</button>
      </div>
    </div>
    <div id="kosong" class="hidden card p-6 text-center text-gray-500"></div>
    <div id="isi" class="hidden">
      <div id="ring" class="flex flex-wrap gap-2 mb-2"></div>
      <p id="cat" class="text-xs text-gray-500 mb-3"></p>
      <div id="sk" class="hidden card p-3 mb-3 bg-blue-50 border-blue-200 text-blue-800 text-sm"></div>
      <div class="flex flex-wrap items-end gap-3 mb-3">
        <input id="cr" class="inp" style="max-width:240px" type="search" placeholder="Cari nama atau NIS" aria-label="Cari nama atau NIS">
        <select id="ur" class="inp" style="max-width:220px" aria-label="Urutkan"><option value="nama">Urut nama</option><option value="persen">Kehadiran terendah</option><option value="alpa">Alpa terbanyak</option><option value="terlambat">Terlambat terbanyak</option></select>
        <label class="text-sm flex items-center gap-2"><input id="hp" type="checkbox"> Hanya yang perlu perhatian</label>
      </div>
      <div class="card overflow-x-auto"><table class="tbl"><thead><tr><th>Siswa</th><th>Hadir</th><th>Terlambat</th><th>Izin</th><th>Sakit</th><th>Alpa</th><th>Kehadiran</th><th>Perhatian</th></tr></thead><tbody id="tb"></tbody></table></div>
      <p id="jm" class="text-xs text-gray-500 mt-2"></p>
    </div>`;
  $('#bl').value = bulanIni; $('#dr').value = bulanIni + '-01'; $('#sp').value = hariIni;

  const jam = iso => fmtJam(iso, zona);
  const modePeriode = () => $('#pm').value;
  /** Parameter periode untuk API, atau null (dengan pesan) bila isian belum lengkap. */
  function qPeriode() {
    const m = modePeriode();
    if (m === 'bulan') { if (!$('#bl').value) { toast('Pilih bulan terlebih dulu'); return null; } return 'bulan=' + $('#bl').value; }
    if (m === 'semester') { if (!$('#ta').value) { toast('Belum ada tahun ajaran'); return null; } return 'tahunAjaranId=' + $('#ta').value; }
    const d = $('#dr').value, s = $('#sp').value;
    if (!d || !s) { toast('Isi tanggal mulai dan tanggal akhir'); return null; }
    if (d > s) { toast('Tanggal akhir tidak boleh sebelum tanggal mulai'); return null; }
    return `dari=${d}&sampai=${s}`;
  }
  const labelPeriode = () => { const m = modePeriode(); return m === 'bulan' ? $('#bl').value : m === 'semester' ? bersihNama($('#ta').selectedOptions[0]?.textContent) : `${$('#dr').value}_${$('#sp').value}`; };
  const tampilPeriode = p => `${fmtTanggal(p.dari)} - ${fmtTanggal(p.sampai)}`;

  /* ---------- Rekap kelas ---------- */
  function gambar() {
    const r = hasil, a = r.ambang, s = r.ringkasan;
    $('#ring').innerHTML = [['HADIR', s.hadir], ['TERLAMBAT', s.terlambat], ['IZIN', s.izin], ['SAKIT', s.sakit], ['ALPA', s.alpa]].map(([k, n]) => `<div class="cnt st st-${k}">${n}<small>${esc(STATUS_LABEL[k])}</small></div>`).join('')
      + `<div class="cnt st" style="background:#fff;border:1px solid #E2E8F0;color:#1F2937">${persenRekap(s.persen)}<small>Kehadiran</small></div>`;
    $('#cat').textContent = `${r.kelas.nama}${r.mapel ? ' - ' + r.mapel.nama : ''} - ${tampilPeriode(r.periode)} - ${r.totalSesi} sesi tertutup. Persentase = (Hadir + Terlambat) dibagi (Hadir + Terlambat + Alpa); Izin dan Sakit tidak dihitung.`;
    $('#sk').classList.toggle('hidden', !r.hanyaMapelSaya);
    $('#sk').textContent = r.hanyaMapelSaya ? 'Anda mengajar di kelas ini tetapi bukan wali kelasnya, jadi angka di bawah hanya untuk mata pelajaran Anda.' : '';
    const q = cari.toLowerCase();
    let baris = r.siswa.filter(x => (!q || x.nama.toLowerCase().includes(q) || x.nis.toLowerCase().includes(q)) && (!hanyaPerhatian || x.perhatian.length));
    const kunci = { nama: (x, y) => x.nama.localeCompare(y.nama, 'id'), persen: (x, y) => (x.persen ?? 101) - (y.persen ?? 101), alpa: (x, y) => y.alpa - x.alpa, terlambat: (x, y) => y.terlambat - x.terlambat }[urut];
    baris = [...baris].sort(kunci);
    $('#tb').innerHTML = baris.length ? baris.map(x => `<tr class="cursor-pointer" data-s="${x.id}"><td><b>${esc(x.nama)}</b>${x.aktif ? '' : ' <span class="st">nonaktif</span>'}<br><span class="text-xs text-gray-500">${esc(x.nis)}</span></td>
      <td>${x.hadir}</td><td>${x.terlambat}</td><td>${x.izin}</td><td>${x.sakit}</td><td>${x.alpa}</td><td class="font-bold">${persenRekap(x.persen)}</td>
      <td>${x.perhatian.map(p => `<span class="st st-ALPA" style="margin:1px">${esc((LABEL_PERHATIAN[p] || (() => p))(a))}</span>`).join('') || '<span class="text-gray-300">-</span>'}</td></tr>`).join('')
      : '<tr><td colspan="8" class="text-center text-gray-400 py-10">Tidak ada siswa yang cocok.</td></tr>';
    $('#jm').textContent = `${baris.length} dari ${r.siswa.length} siswa. Klik baris untuk melihat riwayat per sesi.`;
  }
  async function muat() {
    const kid = $('#kf').value; if (!kid) return;
    const per = qPeriode(); if (!per) return;
    const ini = ++seq, mid = $('#mf').value;
    $('#kosong').classList.add('hidden'); $('#isi').classList.remove('hidden');
    $('#tb').innerHTML = '<tr><td colspan="8" class="text-center text-gray-400 py-10">Memuat...</td></tr>';
    try {
      const r = await api(`/rekap/kelas?kelasId=${kid}${mid ? '&mapelId=' + mid : ''}&${per}`); if (ini !== seq) return;
      hasil = r; gambar();
      if (siswaAwal) { const id = +siswaAwal; siswaAwal = null; if (r.siswa.some(x => x.id === id)) detail(id); }
    } catch (e) { if (ini === seq) $('#tb').innerHTML = `<tr><td colspan="8" class="text-center text-red-600 py-10">${esc(errText(e))}</td></tr>`; }
  }

  /* ---------- Detail siswa ---------- */
  async function detail(id, page = 1, dlgAda) {
    const per = qPeriode(); if (!per) return;
    let r; try { r = await api(`/rekap/siswa/${id}?${per}&page=${page}&limit=15`); } catch (e) { toast(errText(e)); return; }
    const dlg = dlgAda || dialogBaru('<div class="p-5 grid gap-3" id="dd" style="grid-template-columns:minmax(0,1fr)"></div>', 860), kotak = dlg.querySelector('#dd'), s = r.ringkasan, m = r.meta, last = Math.max(1, m.totalPages);
    kotak.innerHTML = `<div class="flex items-start justify-between gap-3"><div><p class="text-lg font-extrabold">${esc(r.siswa.nama)}</p>
        <p class="text-sm text-gray-500">NIS ${esc(r.siswa.nis)}${r.siswa.kelas ? ' &middot; ' + esc(r.siswa.kelas.nama) : ''} &middot; ${tampilPeriode(r.periode)}</p>
        ${r.siswa.perangkatTerikat ? `<p class="text-xs text-gray-500 mt-1 flex items-center gap-2 flex-wrap"><span class="ms" style="font-size:15px">smartphone</span>Terikat ke 1 HP${r.siswa.bolehResetPerangkat ? '<button type="button" class="btn" data-rp style="padding:2px 10px;font-size:12px">Reset perangkat</button>' : ''}</p>` : ''}</div><button type="button" class="btn" data-x>Tutup</button></div>
      <div class="flex flex-wrap gap-2">${[['HADIR', s.hadir], ['TERLAMBAT', s.terlambat], ['IZIN', s.izin], ['SAKIT', s.sakit], ['ALPA', s.alpa]].map(([k, n]) => `<div class="cnt st st-${k}">${n}<small>${esc(STATUS_LABEL[k])}</small></div>`).join('')}
        <div class="cnt st" style="background:#fff;border:1px solid #E2E8F0;color:#1F2937">${persenRekap(s.persen)}<small>Kehadiran</small></div></div>
      <div class="overflow-x-auto" style="max-height:48vh"><table class="tbl"><thead><tr><th>Tanggal</th><th>Mata pelajaran</th><th>Status</th><th>Absen</th><th>Sumber / catatan</th>${bolehKoreksi ? '<th></th>' : ''}</tr></thead><tbody>
      ${r.riwayat.map(k => `<tr><td class="whitespace-nowrap">${fmtTanggal(k.tanggal)}<br><span class="text-xs text-gray-400">${esc(k.jamMulai)}</span></td><td>${esc(k.mapel)}<br><span class="text-xs text-gray-500">${esc(k.guru)}</span></td>
        <td>${lencana(k.status)}</td><td>${k.waktuAbsen ? jam(k.waktuAbsen) : '-'}</td><td class="text-xs text-gray-500">${esc(SUMBER_LABEL[k.sumber] || '')}${k.catatan ? '<br>' + esc(k.catatan) : ''}</td>
        ${bolehKoreksi ? `<td><button type="button" class="btn" data-k="${k.sesiId}" data-st="${esc(k.status)}" data-mp="${esc(k.mapel)}" title="Koreksi status"><span class="ms">edit</span></button></td>` : ''}</tr>`).join('')
        || `<tr><td colspan="${bolehKoreksi ? 6 : 5}" class="text-center text-gray-400 py-8">Belum ada catatan pada periode ini.</td></tr>`}</tbody></table></div>
      <div class="flex items-center justify-between text-sm text-gray-500"><span>${m.total} catatan &middot; halaman ${m.page} dari ${last}</span>
        <span class="flex gap-2"><button type="button" class="btn" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Sebelumnya</button><button type="button" class="btn" data-p="${page + 1}" ${page >= last ? 'disabled' : ''}>Berikutnya</button></span></div>`;
    dlg.dataset.hal = page;
    if (dlgAda) return;
    dlg.addEventListener('click', e => {
      if (e.target.closest('[data-x]')) { dlg.close(); return; }
      const p = e.target.closest('button[data-p]'), k = e.target.closest('button[data-k]'), rp = e.target.closest('[data-rp]');
      if (rp) {
        if (!confirm('Reset perangkat siswa ini? Siswa dapat mengikat HP baru pada absen QR berikutnya.')) return;
        rp.disabled = true;
        api(`/rekap/siswa/${id}/reset-perangkat`, { method: 'POST', body: {} }).then(() => { toast('Perangkat direset'); detail(id, +dlg.dataset.hal || 1, dlg); }).catch(x => { toast(errText(x)); rp.disabled = false; });
      } else if (p && !p.disabled) detail(id, +p.dataset.p, dlg);
      else if (k) {
        dialogKoreksi({ sesiId: +k.dataset.k, siswaId: id, nama: r.siswa.nama, konteks: k.dataset.mp, status: k.dataset.st, onSaved: () => { detail(id, +dlg.dataset.hal || 1, dlg); muat(); } });
      }
    });
  }

  /* ---------- Ekspor ---------- */
  async function ekspor() {
    const per = qPeriode(); if (!per) return;
    const semua = $('#ec').value === 'semua', kid = $('#kf').value, mid = $('#mf').value, mode = $('#em').value;
    if (!semua && !kid) { toast('Pilih kelas terlebih dulu'); return; }
    const b = $('#ek'); b.disabled = true;
    try {
      const blob = await apiBlob(`/rekap/ekspor?mode=${mode}${semua ? '' : '&kelasId=' + kid}${mid ? '&mapelId=' + mid : ''}&${per}`);
      const kls = semua ? 'semua-kelas' : bersihNama($('#kf').selectedOptions[0].textContent);
      unduhBlob(blob, `rekap-${mode}-${kls}-${labelPeriode()}.xlsx`); toast('Berkas Excel diunduh');
    } catch (e) { toast(errText(e)); } finally { b.disabled = false; }
  }

  /* ---------- Pemasangan ---------- */
  const tampilMode = () => { const m = modePeriode(); $('#p-bulan').classList.toggle('hidden', m !== 'bulan'); $('#p-rentang').classList.toggle('hidden', m !== 'rentang'); $('#p-semester').classList.toggle('hidden', m !== 'semester'); };
  $('#pm').onchange = () => { tampilMode(); muat(); };
  for (const id of ['#kf', '#mf', '#bl', '#dr', '#sp', '#ta']) $(id).onchange = muat;
  $('#ek').onclick = ekspor;
  $('#cr').oninput = e => { cari = e.target.value.trim(); if (hasil) gambar(); };
  $('#ur').onchange = e => { urut = e.target.value; if (hasil) gambar(); };
  $('#hp').onchange = e => { hanyaPerhatian = e.target.checked; if (hasil) gambar(); };
  $('#tb').onclick = e => { const tr = e.target.closest('tr[data-s]'); if (tr) detail(+tr.dataset.s); };

  (async () => {
    try { zona = (await api('/pengaturan')).zonaWaktu || ''; } catch (e) { /* jam memakai zona perangkat */ }
    const [k, m, t] = await Promise.all([api('/rekap/kelas-saya').catch(() => ({ data: [] })), api('/mapel?limit=100').catch(() => ({ data: [] })), api('/tahun-ajaran?limit=100').catch(() => ({ data: [] }))]);
    kelas = k.data;
    $('#mf').insertAdjacentHTML('beforeend', m.data.map(x => `<option value="${x.id}">${esc(x.nama)}</option>`).join(''));
    $('#ta').innerHTML = t.data.map(x => `<option value="${x.id}" ${x.aktif ? 'selected' : ''}>${esc(x.nama)} ${esc(cap(x.semester))}</option>`).join('');
    if (!kelas.length) {
      $('#kosong').classList.remove('hidden');
      $('#kosong').textContent = user.role === 'GURU' ? 'Belum ada kelas yang Anda walikan atau ajar, jadi belum ada rekap untuk ditampilkan.' : 'Belum ada kelas pada tahun ajaran aktif.';
      $('#ek').disabled = true; return;
    }
    $('#kf').innerHTML = kelas.map(x => `<option value="${x.id}">${esc(x.nama)}${user.role === 'GURU' && x.wali ? ' (wali kelas)' : ''}</option>`).join('');
    const awal = params.get('kelas'); if (awal && kelas.some(x => String(x.id) === awal)) $('#kf').value = awal;
    muat();
  })();
}