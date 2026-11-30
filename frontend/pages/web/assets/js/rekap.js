/* Halaman rekap kehadiran: rekap per kelas, detail per siswa, koreksi, dan ekspor Excel. Wadah: <div id="rekap">.
   Dimuat setelah api.js, ui.js, absensi.js, layout.js, koreksi.js. Data dari /rekap/*, hanya sesi yang sudah ditutup.
   Parameter alamat (opsional): ?kelas=ID&siswa=ID membuka rekap kelas itu dan langsung detail siswanya (dipakai tautan dari dashboard). */
const LABEL_PERHATIAN = {
  PERSEN_RENDAH: a => `Kehadiran di bawah ${a.kehadiran}%`,
  SERING_TERLAMBAT: a => `Terlambat ${a.terlambat}x atau lebih`,
  ALPA_BERULANG: a => `Alpa ${a.alpa}x atau lebih`,
};
/* Alasan perlu perhatian ditulis dengan angka siswa itu sendiri (bukan ambangnya), mis. "Alpa 20x". */
const alasanRingkas = (p, x, a) => (p === 'PERSEN_RENDAH' ? `Di bawah ${a.kehadiran}%` : p === 'SERING_TERLAMBAT' ? `Terlambat ${x.terlambat}\u00d7` : p === 'ALPA_BERULANG' ? `Alpa ${x.alpa}\u00d7` : p);
const persenRekap = p => (p === null || p === undefined ? '-' : p + '%');
/* Jumlah siswa per halaman pada tabel rekap (kelas yang lebih kecil dari ini tidak menampilkan nomor halaman). */
const PER_HALAMAN = 20;
const bersihNama = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* Kotak status per mapel (tampilan per hari). Angka resmi tetap per sesi; ini hanya cara membaca ulang data yang sama. */
const KT_HURUF = { HADIR: 'H', TERLAMBAT: 'T', IZIN: 'I', SAKIT: 'S', ALPA: 'A' };
(() => { const w = { HADIR: ['#DCFCE7', '#166534'], TERLAMBAT: ['#FEF3C7', '#92400E'], IZIN: ['#DBEAFE', '#1D4ED8'], SAKIT: ['#EDE9FE', '#6D28D9'], ALPA: ['#FEE2E2', '#B91C1C'] };
  document.head.insertAdjacentHTML('beforeend', '<style>.kt{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:7px;font-size:12px;font-weight:800;margin:2px;cursor:default}'
    + Object.entries(w).map(([k, [b, c]]) => `.kt-${k}{background:${b};color:${c}}`).join('')
    + '.pk-tbl{width:100%;border-collapse:collapse}.pk-tbl th{font-size:12px;color:#64748B;font-weight:700;padding:10px 6px;border-bottom:1px solid #E2E8F0;text-align:center}.pk-tbl th b{display:block;font-size:16px;color:#0F172A}.pk-tbl td{padding:10px 6px;border-bottom:1px solid #F1F5F9;text-align:center;vertical-align:top}.pk-tbl td:first-child,.pk-tbl th:first-child{text-align:left;padding-left:14px;min-width:170px}.pk-tbl tr[data-s]:hover td{background:#F8FAFC}.pk-cat{display:block;font-size:11px;font-weight:700;margin-top:2px}.pil{display:inline-flex;align-items:center;gap:6px;border:1px solid #E2E8F0;border-radius:999px;padding:2px 12px 2px 4px;margin:3px 6px 3px 0;font-size:13px;color:#334155}</style>'); })();
const kotakStatus = s => `<span class="kt kt-${s.status}" title="${esc(s.jam)} ${esc(s.mapel)} (${esc(s.guru)}): ${esc(STATUS_LABEL[s.status] || s.status)}${s.waktuAbsen ? ', absen ' + esc(s.waktuAbsen) : ''}${s.catatan ? ' - ' + esc(s.catatan) : ''}">${KT_HURUF[s.status] || '?'}</span>`;
const ringkasHari = r => [['H', r.hadir], ['T', r.terlambat], ['I', r.izin], ['S', r.sakit], ['A', r.alpa]].filter(x => x[1]).map(x => x[0] + x[1]).join(' ') || '-';
const KT_LG = (k, h, t) => `<span style="display:inline-flex;align-items:center;gap:5px;white-space:nowrap"><span class="kt kt-${k}" style="width:18px;height:18px;font-size:10px;margin:0">${h}</span>${t}</span>`;
const LEGENDA = `<span class="rk-lgi">${KT_LG('HADIR', 'H', 'Hadir')}${KT_LG('TERLAMBAT', 'T', 'Terlambat (hanya mapel pertama hari itu)')}${KT_LG('IZIN', 'I', 'Izin')}${KT_LG('SAKIT', 'S', 'Sakit')}${KT_LG('ALPA', 'A', 'Alpa / bolos')}</span><span class="rk-lgt">1 kotak = 1 mapel, urut jam pelajaran. Arahkan kursor ke kotak untuk melihat mapel dan jam absen.</span>`;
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
  let zona = '', harian = null, kelas = [], hasil = null, urut = 'nama', cari = '', hanyaPerhatian = false, halaman = 1, semua = false, periodeSebelum = null, siswaAwal = params.get('siswa'), seq = 0, fotoCache = new Map();

  document.head.insertAdjacentHTML('beforeend', `<style>.rk-top{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;margin-bottom:16px;align-items:start}.rk-fg{display:flex;flex-wrap:wrap;gap:12px}.rk-fg>*{min-width:0}.rk-fg .inp{width:100%}.pk-tetap{table-layout:fixed}.pk-tetap td:first-child,.pk-tetap th:first-child{width:200px;min-width:200px}.pk-bad td:first-child{box-shadow:inset 4px 0 0 #EF4444}.pk-bad td{background:#FFFBFB}.rk-h{display:flex;align-items:center;gap:8px;font-size:15px;color:#1f2937}.rk-h .ms{color:#15803d;font-size:20px}.rk-ss{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.rk-sc{display:flex;align-items:center;justify-content:space-between;gap:8px;background:#fff;border-radius:16px;padding:14px 16px;border:1px solid #e2e8f0;border-bottom:4px solid var(--w);box-shadow:0 2px 10px -4px rgba(15,23,42,.1)}.rk-sc .lb{font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#475569}.rk-sc .n{font-size:28px;font-weight:800;line-height:1.15;color:#0f172a}.rk-sc .ik{flex:none;width:40px;height:40px;border-radius:12px;background:var(--w);color:#fff;display:grid;place-items:center}.rk-sc .ik .ms{font-size:22px}.rk-nol{color:#cbd5e1}.rk-bar{height:5px;border-radius:99px;background:#e2e8f0;margin-top:5px;width:64px;overflow:hidden}.rk-bar>i{display:block;height:100%;border-radius:99px}@media(min-width:1100px){#rv.card,#hv .card:has(.pk-tetap){overflow:visible}#rv thead th,.pk-tetap thead th{position:sticky;top:0;z-index:6;box-shadow:inset 0 -1px 0 #E2E8F0}.pk-tetap thead th{background:#fff;border-bottom:0}#rv thead th{background:#F0FDF4}#rv thead th:first-child,.pk-tetap thead th:first-child{border-top-left-radius:18px}#rv thead th:last-child,.pk-tetap thead th:last-child{border-top-right-radius:18px}}.rk-lg{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:9px 14px;margin-bottom:12px;font-size:12px;color:#475569}.rk-lg:empty{display:none}.rk-lgi{display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center;color:#1E293B;font-weight:600}.rk-lgt{color:#64748B}.rk-pg{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-top:12px}.rk-pg:empty{display:none}.rk-pg .nm{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.rk-pg .btn{min-width:38px;justify-content:center;padding:6px 10px}.rk-pg .gap{color:#94a3b8;padding:0 2px}.rk-tb{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:12px}.rk-siswa{display:flex;align-items:center;gap:10px;min-width:170px}.rk-avatar{width:34px;height:34px;flex:none;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:#DCFCE7;color:#166534;font-size:11px;font-weight:800;background-size:cover;background-position:center;border:1px solid #D1FAE5}.rk-avatar.has-photo{background-color:#F1F5F9}.rk-siswa-info{display:flex;flex-direction:column;align-items:flex-start;gap:2px}.rk-siswa-info small{font-size:11px;color:#64748B}.rk-range{display:flex;align-items:center;gap:9px;padding:7px 11px;background:#F0FDF4;border:1px solid #BBF7D0;border-radius:12px;color:#166534}.rk-range>.ms{font-size:20px}.rk-range>span:last-child{display:flex;flex-direction:column;gap:1px}.rk-range b{font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#15803D}.rk-range small{font-size:12px;font-weight:800;color:#14532D}.rk-range em{font-size:10px;font-style:normal;color:#64748B}.rk-context{padding:10px 13px;margin:0 0 10px;border:1px solid #E2E8F0;background:#F8FAFC;border-radius:11px;color:#475569;font-size:13px;font-weight:600}.rk-formula{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;margin:0 0 14px;border:1px solid #BFDBFE;border-left:4px solid #3B82F6;background:#EFF6FF;border-radius:12px;color:#334155;font-size:13px;line-height:1.5}.rk-formula>.ms{flex:none;color:#2563EB;font-size:20px}.rk-formula b{display:block;color:#1E3A8A;margin-bottom:2px}.rk-scroll-hint{display:none}
    @media(max-width:720px){.rk-range{width:100%}#rv{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}#rv .tbl{min-width:780px}#hv .card{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.pk-tbl{min-width:740px}.rk-scroll-hint{display:block;margin:5px 2px 12px;color:#64748B;font-size:11px}}    @media print{body *{visibility:hidden!important}#rv,#rv *{visibility:visible!important}#rv{position:absolute!important;left:0!important;top:0!important;width:100%!important;max-height:none!important;overflow:visible!important;border:0!important;box-shadow:none!important;padding:0!important;margin:0!important}#rv table{width:100%!important;border-collapse:collapse!important}#rv th,#rv td{border:1px solid #CBD5E1!important;color:#111827!important;padding:7px!important;font-size:10pt!important}#rv thead th{position:static!important;background:#F1F5F9!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}#rv .rk-avatar{print-color-adjust:exact;-webkit-print-color-adjust:exact}#rv tr{break-inside:avoid;page-break-inside:avoid}@page{size:landscape;margin:12mm}}
    </style>`);
  root.innerHTML = `
    <div class="rk-top">
      <div class="card p-4 grid gap-3">
        <div class="flex items-center justify-between gap-3 flex-wrap"><div class="rk-h"><span class="ms">tune</span><b>Tampilan rekap</b></div>
          <div class="flex items-center gap-2 flex-wrap"><div class="rk-range"><span class="ms">date_range</span><span><b>Periode laporan</b><small id="rpt-range">Pilih filter</small><em id="rpt-scope"></em></span></div>${user.role === 'KEPSEK' ? '<button type="button" class="btn" id="cetak-rekap" style="padding:9px 14px"><span class="ms">print</span>Cetak</button>' : ''}<button type="button" class="btn btn-p" id="ekb" style="padding:9px 18px"><span class="ms">download</span>Ekspor Excel</button></div></div>
        <div class="rk-fg">
          <label class="text-sm font-semibold" style="flex:1.3 1 180px">Kelas<select id="kf" class="inp mt-1"></select></label>
          <label class="text-sm font-semibold" style="flex:1 1 150px">Mata pelajaran<select id="mf" class="inp mt-1"><option value="">Semua mapel</option></select></label>
          <label class="text-sm font-semibold" style="flex:1 1 150px">Tampilan<select id="tm" class="inp mt-1"><option value="ringkasan">Ringkasan angka</option><option value="hari">Per hari</option></select></label>
          <label class="text-sm font-semibold" style="flex:1 1 140px">Periode<select id="pm" class="inp mt-1"><option value="bulan">Per bulan</option><option value="rentang">Rentang</option><option value="semester">Per semester</option></select></label>
          <label class="text-sm font-semibold" id="p-bulan" style="flex:1 1 150px">Bulan<input id="bl" type="month" class="inp mt-1"></label>
          <span id="p-rentang" class="hidden flex gap-2" style="flex:2 1 300px"><label class="text-sm font-semibold" style="flex:1">Dari<input id="dr" type="date" class="inp mt-1"></label><label class="text-sm font-semibold" style="flex:1">Sampai<input id="sp" type="date" class="inp mt-1"></label></span>
          <label class="text-sm font-semibold hidden" id="p-semester" style="flex:1.2 1 170px">Semester<select id="ta" class="inp mt-1"></select></label>
        </div>
      </div>
    </div>
    <div id="kosong" class="hidden card p-6 text-center text-gray-500"></div>
    <div id="isi" class="hidden">
      <div id="ring" class="rk-ss mb-2"></div>
      <p id="cat" class="rk-context"></p>
      <div class="rk-formula"><span class="ms">info</span><div><b>Cara menghitung persentase kehadiran</b><span>Persentase = (hadir + terlambat) ÷ (hadir + terlambat + alpa). Izin dan sakit tidak masuk perhitungan; keterlambatan dihitung pada mata pelajaran pertama hari itu.</span></div></div>
      <div id="sk" class="hidden card p-3 mb-3 bg-blue-50 border-blue-200 text-blue-800 text-sm"></div>
      <div class="rk-tb">
        <input id="cr" class="inp" style="width:240px;max-width:100%" type="search" placeholder="Cari nama atau NIS" aria-label="Cari nama atau NIS">
        <select id="ur" class="inp" style="width:210px;max-width:100%" aria-label="Urutkan"><option value="nama">Urut nama</option><option value="persen">Kehadiran terendah</option><option value="alpa">Alpa terbanyak</option><option value="terlambat">Terlambat terbanyak</option></select>
        <button type="button" class="btn" id="hp" aria-pressed="false" aria-controls="rv hv" title="Filter siswa yang perlu ditinjau"><span class="ms">warning</span><span id="hpt">Perlu perhatian</span></button>
      </div>
      <div id="hv" class="hidden"><div class="flex flex-wrap items-center gap-2 mb-3"><button type="button" class="btn" id="pk-"><span class="ms">chevron_left</span>Minggu lalu</button><b id="pk-l" class="px-2"></b><button type="button" class="btn" id="pk+">Minggu depan<span class="ms">chevron_right</span></button><button type="button" class="btn" id="pk0">Minggu ini</button></div><div class="rk-lg" id="hl"></div><div class="card overflow-x-auto"><table class="pk-tbl"><thead id="hh"></thead><tbody id="hb"></tbody></table></div><p class="rk-scroll-hint">Geser tabel ke samping untuk melihat semua hari.</p></div>
      <div id="rv" class="card overflow-x-auto"><table class="tbl"><thead><tr><th>Siswa</th><th>Hadir</th><th>Terlambat</th><th>Izin</th><th>Sakit</th><th>Alpa</th><th>Kehadiran</th><th>Perhatian</th></tr></thead><tbody id="tb"></tbody></table></div><p class="rk-scroll-hint">Geser tabel ke samping untuk melihat semua kolom.</p>
      <p id="jm" class="text-xs text-gray-500 mt-2"></p>
      <div id="pg" class="rk-pg"></div>
    </div>`;
  $('#bl').value = bulanIni; $('#dr').value = bulanIni + '-01'; $('#sp').value = hariIni;

  const jam = iso => fmtJam(iso, zona);
  const modePeriode = () => $('#pm').value;
  function labelPerhatian(judul, jumlah) {
    const tombol = $('#hp');
    tombol.classList.toggle('btn-p', hanyaPerhatian);
    tombol.setAttribute('aria-pressed', String(hanyaPerhatian));
    tombol.title = hanyaPerhatian ? 'Tampilkan semua siswa' : 'Filter siswa yang perlu ditinjau';
    $('#hpt').textContent = hanyaPerhatian ? 'Tampilkan semua (' + jumlah + ')' : judul + ' (' + jumlah + ')';
  }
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
  /* ---------- halaman (client-side): potong daftar siswa dan gambar nomor halaman ---------- */
  function potong(arr) {
    const total = arr.length, jml = Math.max(1, Math.ceil(total / PER_HALAMAN));
    if (halaman > jml) halaman = jml;
    const kecil = total <= PER_HALAMAN, tampil = kecil || semua ? arr : arr.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);
    const dari = total ? (kecil || semua ? 1 : (halaman - 1) * PER_HALAMAN + 1) : 0, sampai = dari + tampil.length - 1;
    if (kecil) { $('#pg').innerHTML = ''; return tampil; }
    const nomor = []; for (let i = 1; i <= jml; i++) if (i === 1 || i === jml || Math.abs(i - halaman) <= 1) nomor.push(i);
    const tombol = nomor.map((n, i) => (i && n - nomor[i - 1] > 1 ? '<span class="gap">&hellip;</span>' : '') + `<button type="button" class="btn ${n === halaman ? 'btn-p' : ''}" data-h="${n}" ${n === halaman ? 'aria-current="page"' : ''}>${n}</button>`).join('');
    $('#pg').innerHTML = `<span class="text-sm text-gray-500">${semua ? `Menampilkan semua ${total} siswa` : `Menampilkan ${dari}&ndash;${sampai} dari ${total} siswa`}</span>
      ${semua ? '' : `<span class="nm"><button type="button" class="btn" data-h="${halaman - 1}" ${halaman <= 1 ? 'disabled' : ''}><span class="ms">chevron_left</span></button>${tombol}<button type="button" class="btn" data-h="${halaman + 1}" ${halaman >= jml ? 'disabled' : ''}><span class="ms">chevron_right</span></button></span>`}
      <button type="button" class="btn" data-semua="1"><span class="ms">${semua ? 'view_agenda' : 'unfold_more'}</span>${semua ? `Tampilkan per halaman (${PER_HALAMAN})` : 'Tampilkan semua'}</button>`;
    return tampil;
  }
  /* angka nol dipudarkan; angka berisi diberi warna statusnya supaya siswa bermasalah langsung terlihat */
  const ang = (n, w) => n ? `<b style="color:${w}">${n}</b>` : '<span class="rk-nol">0</span>';
  function gambar() {
    const r = hasil, a = r.ambang, s = r.ringkasan;
    const kt = (lb, n, ik, w, tebal) => `<div class="rk-sc" style="--w:${w}"><div><div class="lb">${lb}</div><div class="n" ${tebal ? `style="color:${tebal}"` : ''}>${n}</div></div><div class="ik"><span class="ms">${ik}</span></div></div>`;
    $('#ring').innerHTML = kt('Kehadiran', persenRekap(s.persen), 'monitoring', '#0F766E', s.persen !== null && s.persen < a.kehadiran ? '#B91C1C' : '#15803D')
      + kt(esc(STATUS_LABEL.HADIR), s.hadir, 'how_to_reg', '#16A34A') + kt(esc(STATUS_LABEL.TERLAMBAT), s.terlambat, 'schedule', '#F97316')
      + kt(esc(STATUS_LABEL.IZIN), s.izin, 'description', '#3B82F6') + kt(esc(STATUS_LABEL.SAKIT), s.sakit, 'medical_services', '#8B5CF6') + kt(esc(STATUS_LABEL.ALPA), s.alpa, 'person_off', '#EF4444');
    $('#cat').textContent = r.kelas.nama + (r.mapel ? ' · ' + r.mapel.nama : '') + ' · ' + tampilPeriode(r.periode) + ' · ' + r.totalSesi + ' sesi tertutup.';
    $('#rpt-range').textContent = tampilPeriode(r.periode);
    $('#rpt-scope').textContent = r.kelas.nama + (r.mapel ? ' · ' + r.mapel.nama : '');
    $('#sk').classList.toggle('hidden', !r.hanyaMapelSaya);
    $('#sk').textContent = r.hanyaMapelSaya ? 'Anda mengajar di kelas ini tetapi bukan wali kelasnya, jadi angka di bawah hanya untuk mata pelajaran Anda.' : '';
    if ($('#tm').value !== 'hari') labelPerhatian('Perlu perhatian', r.siswa.filter(x => x.perhatian.length).length);
    const q = cari.toLowerCase();
    let baris = r.siswa.filter(x => (!q || x.nama.toLowerCase().includes(q) || x.nis.toLowerCase().includes(q)) && (!hanyaPerhatian || $('#tm').value === 'hari' || x.perhatian.length));
    const kunci = { nama: (x, y) => x.nama.localeCompare(y.nama, 'id'), persen: (x, y) => (x.persen ?? 101) - (y.persen ?? 101), alpa: (x, y) => y.alpa - x.alpa, terlambat: (x, y) => y.terlambat - x.terlambat }[urut];
    baris = [...baris].sort(kunci);
    const modeHari = $('#tm').value === 'hari', tampil = modeHari ? baris : potong(baris);
    $('#tb').innerHTML = baris.length ? tampil.map(x => `<tr class="cursor-pointer" data-s="${x.id}"><td>${selSiswa(x)}</td>
      <td>${ang(x.hadir, '#15803D')}</td><td>${ang(x.terlambat, '#C2410C')}</td><td>${ang(x.izin, '#1D4ED8')}</td><td>${ang(x.sakit, '#6D28D9')}</td><td>${ang(x.alpa, '#B91C1C')}</td>
      <td>${x.persen === null ? '<span class="rk-nol">-</span>' : `<b style="color:${x.persen < a.kehadiran ? '#B91C1C' : '#15803D'}">${x.persen}%</b><div class="rk-bar"><i style="width:${x.persen}%;background:${x.persen < a.kehadiran ? '#EF4444' : '#16A34A'}"></i></div>`}</td>
      <td>${x.perhatian.map(p => `<span class="st st-ALPA" style="margin:1px">${esc(alasanRingkas(p, x, a))}</span>`).join('') || '<span class="text-gray-300">-</span>'}</td></tr>`).join('')
      : '<tr><td colspan="8" class="text-center text-gray-400 py-10">Tidak ada siswa yang cocok.</td></tr>';
    // Foto dilayani endpoint berizin; 204 berarti belum ada foto dan inisial tetap ditampilkan.
    if (user.role === 'KEPSEK') muatFotoSiswa(tampil);
    $('#jm').textContent = `${baris.length} dari ${r.siswa.length} siswa. Klik baris untuk melihat riwayat per sesi.`;
    gambarHari(baris);
  }
  // Sel nama siswa: avatar (inisial; diganti foto bila ada) + nama + NIS. Dipakai tampilan Ringkasan dan Per hari.
  const selSiswa = x => `<div class="rk-siswa"><span class="rk-avatar" data-foto-siswa="${x.id}" aria-hidden="true">${esc(String(x.nama || '?').trim().split(/\s+/).slice(0, 2).map(v => v[0] || '').join('').toUpperCase())}</span><span class="rk-siswa-info"><b>${esc(x.nama)}</b>${x.aktif === false ? ' <span class="st">nonaktif</span>' : ''}<small>${esc(x.nis)}</small></span></div>`;
  const pasangFoto = (id, url) => root.querySelectorAll(`[data-foto-siswa="${id}"]`).forEach(t => { t.textContent = ''; t.style.backgroundImage = `url("${url}")`; t.classList.add('has-photo'); });
  // Foto dilayani endpoint berizin; 204 berarti belum ada foto dan inisial tetap ditampilkan.
  // Hasil disimpan per siswa, jadi saat tabel digambar ulang (urut, cari, halaman, ganti tampilan) foto langsung dipasang lagi tanpa unduh ulang.
  async function muatFotoSiswa(daftar) {
    await Promise.all(daftar.map(async siswa => {
      if (fotoCache.has(siswa.id)) { const u = fotoCache.get(siswa.id); if (u) pasangFoto(siswa.id, u); return; }
      fotoCache.set(siswa.id, null);
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(API + `/foto/siswa/${siswa.id}`, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
        if (res.status === 204 || !res.ok) return;
        const url = URL.createObjectURL(await res.blob());
        fotoCache.set(siswa.id, url); pasangFoto(siswa.id, url);
      } catch (_) { /* Inisial menjadi fallback bila foto gagal dimuat. */ }
    }));
  }

  function gambarHari(baris) {
    const mode = $('#tm').value === 'hari';
    if (mode) $('#pg').innerHTML = '';
    if (mode && !harian) labelPerhatian('Bermasalah pekan ini', 0);
    $('#hv').classList.toggle('hidden', !mode); $('#rv').classList.toggle('hidden', mode); $('#jm').classList.toggle('hidden', mode);
    if (!mode) return;
    const d0 = $('#dr').value, d1 = $('#sp').value, pekan = modePeriode() === 'rentang' && d0 && d1 && d1 <= tambahHr(d0, 6);
    $('#pk-l').textContent = pekan ? `${fmtTanggal(d0)} - ${fmtTanggal(d1)}` : '';
    const kosong = msg => { $('#hh').innerHTML = ''; $('#hb').innerHTML = `<tr><td colspan="9" style="text-align:center;white-space:normal;padding:40px 10px" class="${msg.merah ? 'text-red-600' : 'text-gray-400'}">${esc(msg.t)}</td></tr>`; $('#hl').innerHTML = ''; };
    if (!harian) return kosong({ t: 'Memuat...' });
    if (harian.galat) return kosong({ t: harian.galat, merah: true });
    $('#hh').closest('table').classList.toggle('pk-tetap', pekan);
    const ids = new Set(baris.map(x => x.id)), tgl = pekan ? [0, 1, 2, 3, 4].map(i => tambahHr(seninDari(d0), i)) : harian.tanggal;
    if (!harian.tanggal.length) return kosong({ t: 'Belum ada sesi yang ditutup pada periode ini.' });
    $('#hh').innerHTML = `<tr><th>Siswa</th>${tgl.map(t => `<th>${hariPendek(t)}</th>`).join('')}</tr>`;
    const masalah = x => tgl.some(t => { const h = x.hari[t]; return h && (h.bolos > 0 || h.ringkasan.alpa > 0 || h.ringkasan.terlambat > 0); });
    const berat = x => tgl.some(t => { const h = x.hari[t]; if (!h) return false; const n = h.sesi.length; return h.bolos > 0 || (h.ringkasan.hadir + h.ringkasan.terlambat === 0 && h.ringkasan.alpa === n); });
    const urutId = new Map(baris.map((x, i) => [x.id, i])), semuaList = harian.siswa.filter(x => ids.has(x.id)).sort((x, y) => urutId.get(x.id) - urutId.get(y.id));
    labelPerhatian('Bermasalah pekan ini', semuaList.filter(masalah).length);
    const list = potong(hanyaPerhatian ? semuaList.filter(masalah) : semuaList);
    $('#hb').innerHTML = list.length ? list.map(x => `<tr class="cursor-pointer ${berat(x) ? 'pk-bad' : ''}" data-s="${x.id}"><td>${selSiswa(x)}</td>${tgl.map(t => { const h = x.hari[t];
        if (!h) return '<td><span class="text-gray-300">-</span></td>';
        const r = h.ringkasan, hadirAda = r.hadir + r.terlambat > 0, n = h.sesi.length;
        const cat = !hadirAda && r.alpa === n ? ['Tidak masuk', '#B91C1C'] : h.bolos ? [`Bolos ${h.bolos} mapel`, '#B91C1C'] : r.terlambat ? ['Terlambat', '#B45309'] : r.sakit === n ? ['Sakit', '#6D28D9'] : r.izin === n ? ['Izin', '#1D4ED8'] : null;
        return `<td>${h.sesi.map(kotakStatus).join('')}${cat ? `<span class="pk-cat" style="color:${cat[1]}">${cat[0]}</span>` : ''}</td>`; }).join('')}</tr>`).join('')
      : `<tr><td colspan="9" style="text-align:center;padding:40px 10px" class="text-gray-400">Tidak ada siswa yang cocok.</td></tr>`;
    if (user.role === 'KEPSEK') muatFotoSiswa(list);
    $('#hl').innerHTML = LEGENDA + (harian.hanyaMapelSaya ? '<span class="rk-lgt">Hanya mapel Anda yang ditampilkan.</span>' : '') + '<span class="rk-lgt">Klik baris untuk detail siswa.</span>';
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
      ${hari ? '<div id="hv2" class="overflow-y-auto text-sm" style="max-height:48vh"><p class="text-gray-400 py-8 text-center">Memuat...</p></div><div class="rk-lg" style="margin:0">' + LEGENDA + '</div>' : `<div class="overflow-x-auto" style="max-height:48vh"><table class="tbl"><thead><tr><th>Tanggal</th><th>Mata pelajaran</th><th>Status</th><th>Absen</th><th>Sumber / catatan</th>${bolehKoreksi ? '<th></th>' : ''}</tr></thead><tbody>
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
  function bukaEkspor() {
    const kls = $('#kf').selectedOptions[0]?.textContent || '';
    const dlg = dialogBaru(`<div class="p-6 grid gap-4" style="grid-template-columns:minmax(0,1fr)"><div><h2 class="text-lg font-extrabold flex items-center gap-2"><span class="ms" style="color:#15803D">download</span>Ekspor Excel</h2>
      <p class="text-sm text-gray-500 mt-1">Mengikuti periode dan mata pelajaran yang sedang dipilih di halaman ini.</p></div>
      <label class="text-sm font-semibold">Isi ekspor<select id="xm" class="inp mt-1" style="width:100%"><option value="ringkasan">Ringkasan per siswa</option><option value="harian">Kolom per tanggal</option><option value="detail">Detail per sesi</option></select></label>
      <label class="text-sm font-semibold">Cakupan<select id="xc" class="inp mt-1" style="width:100%"><option value="kelas">Kelas ini saja (${esc(kls)})</option><option value="semua">Semua kelas yang boleh saya lihat</option></select></label>
      <div class="flex justify-end gap-2"><button type="button" class="btn" data-x>Batal</button><button type="button" class="btn btn-p" id="xk"><span class="ms">download</span>Unduh Excel</button></div></div>`, 480);
    dlg.querySelector('[data-x]').onclick = () => dlg.close();
    dlg.querySelector('#xk').onclick = () => ekspor(dlg.querySelector('#xm').value, dlg.querySelector('#xc').value === 'semua', dlg.querySelector('#xk'), dlg);
  }
  async function ekspor(mode, semua, b, dlg) {
    const per = qPeriode(); if (!per) return;
    const kid = $('#kf').value, mid = $('#mf').value;
    if (!semua && !kid) { toast('Pilih kelas terlebih dulu'); return; }
    b.disabled = true;
    try {
      const blob = await apiBlob(`/rekap/ekspor?mode=${mode}${semua ? '' : '&kelasId=' + kid}${mid ? '&mapelId=' + mid : ''}&${per}`);
      const kls = semua ? 'semua-kelas' : bersihNama($('#kf').selectedOptions[0].textContent);
      unduhBlob(blob, `rekap-${mode}-${kls}-${labelPeriode()}.xlsx`); toast('Berkas Excel diunduh'); dlg.close();
    } catch (e) { toast(errText(e)); b.disabled = false; }
  }

  /* ---------- Pemasangan ---------- */
  const tampilMode = () => { const m = modePeriode(); $('#p-bulan').classList.toggle('hidden', m !== 'bulan'); $('#p-rentang').classList.toggle('hidden', m !== 'rentang'); $('#p-semester').classList.toggle('hidden', m !== 'semester'); };
  $('#pm').onchange = () => { periodeSebelum = null; halaman = 1; tampilMode(); muat(); };
  for (const id of ['#kf', '#mf', '#bl', '#dr', '#sp', '#ta']) $(id).onchange = () => { halaman = 1; muat(); };
  $('#ekb').onclick = bukaEkspor;
  if ($('#cetak-rekap')) $('#cetak-rekap').onclick = () => {
    if (!hasil) { toast('Belum ada data rekap untuk dicetak'); return; }
    if ($('#tm').value === 'hari') { toast('Pilih tampilan Ringkasan angka untuk mencetak tabel rekap'); return; }
    window.print();
  };
  $('#pg').onclick = e => {
    if (e.target.closest('[data-semua]')) { semua = !semua; halaman = 1; if (hasil) gambar(); return; }
    const b = e.target.closest('button[data-h]'); if (!b || b.disabled) return;
    halaman = +b.dataset.h; if (hasil) gambar();
    ($('#tm').value === 'hari' ? $('#hv') : $('#rv')).scrollIntoView({ block: 'start' });
  };
  $('#cr').oninput = e => { cari = e.target.value.trim(); halaman = 1; if (hasil) gambar(); };
  $('#ur').onchange = e => { urut = e.target.value; halaman = 1; if (hasil) gambar(); };
  $('#hp').onclick = () => { hanyaPerhatian = !hanyaPerhatian; halaman = 1; $('#hp').classList.toggle('btn-p', hanyaPerhatian); $('#hp').setAttribute('aria-pressed', String(hanyaPerhatian)); if (hasil) gambar(); };
  $('#tb').onclick = e => { const tr = e.target.closest('tr[data-s]'); if (tr) detail(+tr.dataset.s); };
  $('#hb').onclick = e => { const tr = e.target.closest('tr[data-s]'); if (tr) detail(+tr.dataset.s); };
  const setPekan = m => { if ($('#pm').value !== 'rentang') periodeSebelum = $('#pm').value; $('#pm').value = 'rentang'; tampilMode(); $('#dr').value = m; $('#sp').value = tambahHr(m, 4); muat(); };
  const pekanIni = () => seninDari($('#dr').value || hariIni);
  $('#pk-').onclick = () => setPekan(tambahHr(pekanIni(), -7)); $('#pk\\+').onclick = () => setPekan(tambahHr(pekanIni(), 7)); $('#pk0').onclick = () => setPekan(seninDari(hariIni));
  $('#tm').onchange = () => { harian = null; halaman = 1; if ($('#tm').value === 'hari') setPekan(seninDari($('#sp').value || hariIni)); else if (periodeSebelum && $('#pm').value === 'rentang') { $('#pm').value = periodeSebelum; periodeSebelum = null; tampilMode(); muat(); } else if (hasil) gambar(); };

  (async () => {
    try { zona = (await api('/pengaturan')).zonaWaktu || ''; } catch (e) { /* jam memakai zona perangkat */ }
    const [k, m, t] = await Promise.all([api('/rekap/kelas-saya').catch(() => ({ data: [] })), api('/mapel?limit=100').catch(() => ({ data: [] })), api('/tahun-ajaran?limit=100').catch(() => ({ data: [] }))]);
    kelas = k.data;
    $('#mf').insertAdjacentHTML('beforeend', m.data.map(x => `<option value="${x.id}">${esc(x.nama)}</option>`).join(''));
    $('#ta').innerHTML = t.data.map(x => `<option value="${x.id}" ${x.aktif ? 'selected' : ''}>${esc(x.nama)} ${esc(cap(x.semester))}</option>`).join('');
    if (!kelas.length) {
      $('#kosong').classList.remove('hidden');
      $('#kosong').textContent = user.role === 'GURU' ? 'Belum ada kelas yang Anda walikan atau ajar, jadi belum ada rekap untuk ditampilkan.' : 'Belum ada kelas pada tahun ajaran aktif.';
      $('#ekb').disabled = true; return;
    }
    $('#kf').innerHTML = kelas.map(x => `<option value="${x.id}">${esc(x.nama)}${user.role === 'GURU' && x.wali ? ' (wali kelas)' : ''}</option>`).join('');
    const awal = params.get('kelas'); if (awal && kelas.some(x => String(x.id) === awal)) $('#kf').value = awal;
    muat();
  })();
}