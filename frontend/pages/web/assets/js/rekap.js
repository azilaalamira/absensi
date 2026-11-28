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

/* Kotak status per mapel (tampilan per hari). Angka resmi tetap per sesi; ini hanya cara membaca ulang data yang sama. */
const KT_HURUF = { HADIR: 'H', TERLAMBAT: 'T', IZIN: 'I', SAKIT: 'S', ALPA: 'A' };
(() => { const w = { HADIR: ['#DCFCE7', '#166534'], TERLAMBAT: ['#FEF3C7', '#92400E'], IZIN: ['#DBEAFE', '#1D4ED8'], SAKIT: ['#EDE9FE', '#6D28D9'], ALPA: ['#FEE2E2', '#B91C1C'] };
  document.head.insertAdjacentHTML('beforeend', '<style>.kt{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:7px;font-size:12px;font-weight:800;margin:2px;cursor:default}'
    + Object.entries(w).map(([k, [b, c]]) => `.kt-${k}{background:${b};color:${c}}`).join('')
    + '.pk-tbl{width:100%;border-collapse:collapse}.pk-tbl th{font-size:12px;color:#64748B;font-weight:700;padding:10px 6px;border-bottom:1px solid #E2E8F0;text-align:center}.pk-tbl th b{display:block;font-size:16px;color:#0F172A}.pk-tbl td{padding:10px 6px;border-bottom:1px solid #F1F5F9;text-align:center;vertical-align:top}.pk-tbl td:first-child,.pk-tbl th:first-child{text-align:left;padding-left:14px;min-width:170px}.pk-tbl tr[data-s]:hover td{background:#F8FAFC}.pk-cat{display:block;font-size:11px;font-weight:700;margin-top:2px}.pil{display:inline-flex;align-items:center;gap:6px;border:1px solid #E2E8F0;border-radius:999px;padding:2px 12px 2px 4px;margin:3px 6px 3px 0;font-size:13px;color:#334155}</style>'); })();
const kotakStatus = s => `<span class="kt kt-${s.status}" title="${esc(s.jam)} ${esc(s.mapel)} (${esc(s.guru)}): ${esc(STATUS_LABEL[s.status] || s.status)}${s.waktuAbsen ? ', absen ' + esc(s.waktuAbsen) : ''}${s.catatan ? ' - ' + esc(s.catatan) : ''}">${KT_HURUF[s.status] || '?'}</span>`;
const ringkasHari = r => [['H', r.hadir], ['T', r.terlambat], ['I', r.izin], ['S', r.sakit], ['A', r.alpa]].filter(x => x[1]).map(x => x[0] + x[1]).join(' ') || '-';
const LEGENDA = '<span class="kt kt-HADIR" style="width:18px;height:18px;font-size:10px">H</span> Hadir &nbsp; <span class="kt kt-TERLAMBAT" style="width:18px;height:18px;font-size:10px">T</span> Terlambat (hanya mapel pertama hari itu) &nbsp; <span class="kt kt-IZIN" style="width:18px;height:18px;font-size:10px">I</span> Izin &nbsp; <span class="kt kt-SAKIT" style="width:18px;height:18px;font-size:10px">S</span> Sakit &nbsp; <span class="kt kt-ALPA" style="width:18px;height:18px;font-size:10px">A</span> Alpa / bolos (tidak absen di mapel itu). Satu kotak = satu mapel, urut sesuai jam pelajaran. Arahkan kursor ke kotak untuk melihat mapel dan jam absen.';
const tambahHr = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const seninDari = s => tambahHr(s, -((new Date(s + 'T00:00:00Z').getUTCDay() + 6) % 7));
const NAMA_HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'], NAMA_BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const hariPendek = t => { const d = new Date(t + 'T00:00:00Z'); return `${NAMA_HARI[d.getUTCDay()]}<b>${d.getUTCDate()} ${NAMA_BLN[d.getUTCMonth()]}</b>`; };

function mulaiRekap() {
  const root = document.getElementById('rekap'), user = getUser();
  if (!root || !user || !localStorage.getItem('token')) return;
  const bolehKoreksi = user.role !== 'KEPSEK', $ = s => root.querySelector(s);
  const params = new URLSearchParams(location.search);
  const bulanIni = new Date().toLocaleDateString('sv-SE').slice(0, 7), hariIni = new Date().toLocaleDateString('sv-SE');
  let zona = '', harian = null, kelas = [], hasil = null, urut = 'nama', cari = '', hanyaPerhatian = false, siswaAwal = params.get('siswa'), seq = 0;

  root.innerHTML = `
    <div class="card p-4 mb-4 grid gap-3">
      <div class="flex flex-wrap items-end gap-3">
        <label class="text-sm font-semibold">Kelas<select id="kf" class="inp mt-1" style="min-width:190px"></select></label>
        <label class="text-sm font-semibold">Tampilan<select id="tm" class="inp mt-1"><option value="ringkasan">Ringkasan angka</option><option value="hari">Per hari (mingguan, kotak per mapel)</option></select></label>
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
      <div id="hv" class="hidden"><div class="flex flex-wrap items-center gap-2 mb-3"><button type="button" class="btn" id="pk-"><span class="ms">chevron_left</span>Minggu lalu</button><b id="pk-l" class="px-2"></b><button type="button" class="btn" id="pk+">Minggu depan<span class="ms">chevron_right</span></button><button type="button" class="btn" id="pk0">Minggu ini</button></div><div class="card overflow-x-auto"><table class="pk-tbl"><thead id="hh"></thead><tbody id="hb"></tbody></table></div><p class="text-xs text-gray-500 mt-2" id="hl"></p></div>
      <div id="rv" class="card overflow-x-auto"><table class="tbl"><thead><tr><th>Siswa</th><th>Hadir</th><th>Terlambat</th><th>Izin</th><th>Sakit</th><th>Alpa</th><th>Kehadiran</th><th>Perhatian</th></tr></thead><tbody id="tb"></tbody></table></div>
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
    $('#cat').textContent = `${r.kelas.nama}${r.mapel ? ' - ' + r.mapel.nama : ''} - ${tampilPeriode(r.periode)} - ${r.totalSesi} sesi tertutup. Persentase = (Hadir + Terlambat) dibagi (Hadir + Terlambat + Alpa); Izin dan Sakit tidak dihitung. Terlambat hanya berlaku di mapel pertama hari itu.`;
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
    gambarHari(baris);
  }
  function gambarHari(baris) {
    const mode = $('#tm').value === 'hari';
    $('#hv').classList.toggle('hidden', !mode); $('#rv').classList.toggle('hidden', mode); $('#jm').classList.toggle('hidden', mode);
    if (!mode) return;
    const d0 = $('#dr').value, d1 = $('#sp').value, pekan = modePeriode() === 'rentang' && d0 && d1 && d1 <= tambahHr(d0, 6);
    $('#pk-l').textContent = pekan ? `${fmtTanggal(d0)} - ${fmtTanggal(d1)}` : '';
    const kosong = msg => { $('#hh').innerHTML = ''; $('#hb').innerHTML = `<tr><td colspan="9" style="text-align:center;white-space:normal;padding:40px 10px" class="${msg.merah ? 'text-red-600' : 'text-gray-400'}">${esc(msg.t)}</td></tr>`; $('#hl').innerHTML = ''; };
    if (!harian) return kosong({ t: 'Memuat...' });
    if (harian.galat) return kosong({ t: harian.galat, merah: true });
    const ids = new Set(baris.map(x => x.id)), tgl = pekan ? [0, 1, 2, 3, 4].map(i => tambahHr(seninDari(d0), i)) : harian.tanggal;
    if (!harian.tanggal.length) return kosong({ t: 'Belum ada sesi yang ditutup pada periode ini.' });
    $('#hh').innerHTML = `<tr><th>Siswa</th>${tgl.map(t => `<th>${hariPendek(t)}</th>`).join('')}</tr>`;
    const list = harian.siswa.filter(x => ids.has(x.id));
    $('#hb').innerHTML = list.length ? list.map(x => `<tr class="cursor-pointer" data-s="${x.id}"><td><b>${esc(x.nama)}</b><br><span class="text-xs text-gray-500">${esc(x.nis)}</span></td>${tgl.map(t => { const h = x.hari[t];
        if (!h) return '<td><span class="text-gray-300">-</span></td>';
        const r = h.ringkasan, hadirAda = r.hadir + r.terlambat > 0, n = h.sesi.length;
        const cat = !hadirAda && r.alpa === n ? ['Tidak masuk', '#B91C1C'] : h.bolos ? [`Bolos ${h.bolos} mapel`, '#B91C1C'] : r.terlambat ? ['Terlambat', '#B45309'] : r.sakit === n ? ['Sakit', '#6D28D9'] : r.izin === n ? ['Izin', '#1D4ED8'] : null;
        return `<td>${h.sesi.map(kotakStatus).join('')}${cat ? `<span class="pk-cat" style="color:${cat[1]}">${cat[0]}</span>` : ''}</td>`; }).join('')}</tr>`).join('')
      : `<tr><td colspan="9" style="text-align:center;padding:40px 10px" class="text-gray-400">Tidak ada siswa yang cocok.</td></tr>`;
    $('#hl').innerHTML = LEGENDA + (harian.hanyaMapelSaya ? ' Hanya mapel Anda yang ditampilkan.' : '') + ' Klik baris untuk detail siswa.';
  }

  async function muat() {
    const kid = $('#kf').value; if (!kid) return;
    const per = qPeriode(); if (!per) return;
    const ini = ++seq, mid = $('#mf').value;
    $('#kosong').classList.add('hidden'); $('#isi').classList.remove('hidden');
    $('#tb').innerHTML = '<tr><td colspan="8" class="text-center text-gray-400 py-10">Memuat...</td></tr>';
    try {
      const r = await api(`/rekap/kelas?kelasId=${kid}${mid ? '&mapelId=' + mid : ''}&${per}`); if (ini !== seq) return;
      hasil = r; harian = null; gambar();
      if ($('#tm').value === 'hari') { try { const h = await api(`/rekap/kelas-harian?kelasId=${kid}${mid ? '&mapelId=' + mid : ''}&${per}`); if (ini !== seq) return; harian = h; } catch (e) { if (ini !== seq) return; harian = { galat: errText(e) }; } gambar(); }
      if (siswaAwal) { const id = +siswaAwal; siswaAwal = null; if (r.siswa.some(x => x.id === id)) detail(id); }
    } catch (e) { if (ini === seq) $('#tb').innerHTML = `<tr><td colspan="8" class="text-center text-red-600 py-10">${esc(errText(e))}</td></tr>`; }
  }

  /* ---------- Detail siswa ---------- */
  async function detail(id, page = 1, dlgAda) {
    const per = qPeriode(); if (!per) return;
    let r; try { r = await api(`/rekap/siswa/${id}?${per}&page=${page}&limit=15`); } catch (e) { toast(errText(e)); return; }
    const hari = !!dlgAda && dlgAda.dataset.v === 'hari';
    const dlg = dlgAda || dialogBaru('<div class="p-5 grid gap-3" id="dd" style="grid-template-columns:minmax(0,1fr)"></div>', 860), kotak = dlg.querySelector('#dd'), s = r.ringkasan, m = r.meta, last = Math.max(1, m.totalPages);
    kotak.innerHTML = `<div class="flex items-start justify-between gap-3"><div><p class="text-lg font-extrabold">${esc(r.siswa.nama)}</p>
        <p class="text-sm text-gray-500">NIS ${esc(r.siswa.nis)}${r.siswa.kelas ? ' &middot; ' + esc(r.siswa.kelas.nama) : ''} &middot; ${tampilPeriode(r.periode)}</p>
        ${r.siswa.perangkatTerikat ? `<p class="text-xs text-gray-500 mt-1 flex items-center gap-2 flex-wrap"><span class="ms" style="font-size:15px">smartphone</span>Terikat ke 1 HP${r.siswa.bolehResetPerangkat ? '<button type="button" class="btn" data-rp style="padding:2px 10px;font-size:12px">Reset perangkat</button>' : ''}</p>` : ''}</div><button type="button" class="btn" data-x>Tutup</button></div>
      <div class="flex flex-wrap gap-2">${[['HADIR', s.hadir], ['TERLAMBAT', s.terlambat], ['IZIN', s.izin], ['SAKIT', s.sakit], ['ALPA', s.alpa]].map(([k, n]) => `<div class="cnt st st-${k}">${n}<small>${esc(STATUS_LABEL[k])}</small></div>`).join('')}
        <div class="cnt st" style="background:#fff;border:1px solid #E2E8F0;color:#1F2937">${persenRekap(s.persen)}<small>Kehadiran</small></div></div>
      <div class="flex gap-2"><button type="button" class="btn ${hari ? '' : 'btn-p'}" data-v="sesi">Riwayat per sesi</button><button type="button" class="btn ${hari ? 'btn-p' : ''}" data-v="hari">Per hari</button></div>
      ${hari ? '<div id="hv2" class="overflow-y-auto text-sm" style="max-height:48vh"><p class="text-gray-400 py-8 text-center">Memuat...</p></div><p class="text-xs text-gray-500">' + LEGENDA + '</p>' : `<div class="overflow-x-auto" style="max-height:48vh"><table class="tbl"><thead><tr><th>Tanggal</th><th>Mata pelajaran</th><th>Status</th><th>Absen</th><th>Sumber / catatan</th>${bolehKoreksi ? '<th></th>' : ''}</tr></thead><tbody>
      ${r.riwayat.map(k => `<tr><td class="whitespace-nowrap">${fmtTanggal(k.tanggal)}<br><span class="text-xs text-gray-400">${esc(k.jamMulai)}</span></td><td>${esc(k.mapel)}<br><span class="text-xs text-gray-500">${esc(k.guru)}</span></td>
        <td>${lencana(k.status)}</td><td>${k.waktuAbsen ? jam(k.waktuAbsen) : '-'}</td><td class="text-xs text-gray-500">${esc(SUMBER_LABEL[k.sumber] || '')}${k.catatan ? '<br>' + esc(k.catatan) : ''}</td>
        ${bolehKoreksi ? `<td><button type="button" class="btn" data-k="${k.sesiId}" data-st="${esc(k.status)}" data-mp="${esc(k.mapel)}" title="Koreksi status"><span class="ms">edit</span></button></td>` : ''}</tr>`).join('')
        || `<tr><td colspan="${bolehKoreksi ? 6 : 5}" class="text-center text-gray-400 py-8">Belum ada catatan pada periode ini.</td></tr>`}</tbody></table></div>
      <div class="flex items-center justify-between text-sm text-gray-500"><span>${m.total} catatan &middot; halaman ${m.page} dari ${last}</span>
        <span class="flex gap-2"><button type="button" class="btn" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Sebelumnya</button><button type="button" class="btn" data-p="${page + 1}" ${page >= last ? 'disabled' : ''}>Berikutnya</button></span></div>`}`;
    dlg.dataset.hal = page;
    if (hari) isiHariDetail(id, per, dlg.querySelector('#hv2'));
    if (dlgAda) return;
    dlg.addEventListener('click', e => {
      if (e.target.closest('[data-x]')) { dlg.close(); return; }
      const vv = e.target.closest('button[data-v]'); if (vv) { dlg.dataset.v = vv.dataset.v; detail(id, 1, dlg); return; }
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

  async function isiHariDetail(id, per, el) {
    try {
      const r = await api(`/rekap/siswa/${id}/harian?${per}`);
      el.innerHTML = r.hari.length ? `<table class="tbl"><tbody>${r.hari.map(h => `<tr><td class="whitespace-nowrap font-semibold" style="text-align:left;vertical-align:top;padding-top:12px">${fmtTanggal(h.tanggal)}<br><span class="text-xs font-normal text-gray-500">${esc(ringkasHari(h.ringkasan))}</span></td>
        <td style="text-align:left">${h.sesi.map(s => `<span class="pil">${kotakStatus(s)}${esc(s.mapel)}</span>`).join('')}${h.bolos ? `<br><span class="text-xs font-bold text-red-600">Bolos ${h.bolos} mapel (hadir di mapel lain hari itu)</span>` : ''}</td></tr>`).join('')}</tbody></table>`
        : '<p class="text-gray-400 py-8 text-center">Belum ada sesi tertutup pada periode ini.</p>';
    } catch (e) { el.innerHTML = `<p class="text-red-600 py-8 text-center">${esc(errText(e))}</p>`; }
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
  $('#hb').onclick = e => { const tr = e.target.closest('tr[data-s]'); if (tr) detail(+tr.dataset.s); };
  const setPekan = m => { $('#pm').value = 'rentang'; tampilMode(); $('#dr').value = m; $('#sp').value = tambahHr(m, 4); muat(); };
  const pekanIni = () => seninDari($('#dr').value || hariIni);
  $('#pk-').onclick = () => setPekan(tambahHr(pekanIni(), -7)); $('#pk\\+').onclick = () => setPekan(tambahHr(pekanIni(), 7)); $('#pk0').onclick = () => setPekan(seninDari(hariIni));
  $('#tm').onchange = () => { harian = null; if ($('#tm').value === 'hari') setPekan(seninDari($('#sp').value || hariIni)); else if (hasil) gambar(); };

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