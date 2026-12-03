/* Halaman rekap kehadiran: rekap per kelas, detail per siswa (per sesi / per tanggal), perbandingan antar kelas, tren, koreksi, ekspor Excel dan cetak PDF. Wadah: <div id="rekap">.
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


const CSS_ANALITIK = `<style>
.rk-go{width:30px;color:#94A3B8;text-align:right}.rk-go .ms{font-size:20px}tr[data-s]:hover .rk-go,tr[data-k]:hover .rk-go{color:#15803D}
.an-t td:first-child,.an-t th:first-child{min-width:170px;white-space:normal}.an-bar{display:flex;align-items:center;gap:8px;min-width:230px}.an-trk{position:relative;flex:1;height:12px;border-radius:99px;background:#E2E8F0;overflow:visible}.an-trk>i{position:absolute;left:0;top:0;height:100%;border-radius:99px}.an-trk>u{position:absolute;top:-4px;bottom:-4px;width:0;border-left:2px dashed #475569;text-decoration:none}.an-val{width:52px;text-align:right;font-weight:800;font-size:14px}
.an-seg{display:inline-flex;border:1px solid #CBD5E1;border-radius:12px;overflow:hidden;background:#fff}.an-seg button{padding:8px 14px;font-size:13px;font-weight:700;color:#475569;background:#fff;border:0;cursor:pointer}.an-seg button.on{background:#16A34A;color:#fff}
.an-card{background:#fff;border:1px solid #E2E8F0;border-radius:18px;padding:16px;box-shadow:0 2px 10px -4px rgba(15,23,42,.1)}.an-card h3{font-size:15px;font-weight:800;color:#0F172A;margin:0 0 2px}.an-card p.sub{font-size:12px;color:#64748B;margin:0 0 10px}
.an-svg{width:100%;height:auto;display:block}.an-svg text{font-family:inherit}
.an-low{display:flex;flex-wrap:wrap;gap:8px}.an-low span{display:inline-flex;flex-direction:column;border:1px solid #FECACA;background:#FEF2F2;border-radius:12px;padding:6px 12px;font-size:12px;color:#7F1D1D}.an-low b{font-size:15px}
.an-lg{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12px;color:#475569;margin-top:8px;align-items:center}.an-lg i{display:inline-block;width:18px;height:0;border-top:2px solid #15803D;vertical-align:middle;margin-right:5px}.an-lg i.d{border-top:2px dashed #475569}
#lap{display:none}
.rk-sc{padding:10px 14px}.rk-sc .n{font-size:24px}.rk-sc .ik{width:36px;height:36px}.rk-ss{gap:10px}.rk-top{margin-bottom:12px}.rk-tb{margin-bottom:10px}
.srt{cursor:pointer;user-select:none;white-space:nowrap}.srt::after{content:'\\2195';opacity:.35;margin-left:4px;font-size:11px}.srt.asc::after{content:'\\25B2';opacity:1;color:#15803D}.srt.dsc::after{content:'\\25BC';opacity:1;color:#15803D}.srt:hover{color:#15803D}
.rk-q{width:38px;height:38px;border-radius:50%;border:1px solid #CBD5E1;background:#fff;font-weight:800;color:#2563EB;cursor:pointer;font-size:16px}.rk-q[aria-expanded=true]{background:#EFF6FF;border-color:#93C5FD}
#infp.hidden{display:none}#isi:not(.rk-kosong)>#em{display:none}#isi.rk-kosong>:not(#em){display:none!important}
#em .eb{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:14px}
@media print{
 body.pl>*:not(#lap){display:none!important}
 body.pl{background:#fff!important}
 body.pl #lap{display:block!important;color:#111827;font-size:10.5pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}
 #lap .lp-sec{break-after:page;page-break-after:always}#lap .lp-sec:last-child{break-after:auto;page-break-after:auto}
 #lap .lp-head{text-align:center;border-bottom:3px double #111827;padding-bottom:8px;margin-bottom:12px}#lap .lp-head b{display:block;font-size:15pt;letter-spacing:.04em}#lap .lp-head small{font-size:9pt;color:#4B5563}
 #lap h1{font-size:13pt;text-align:center;margin:6px 0 10px;text-transform:uppercase}
 #lap .lp-meta{margin:0 0 10px;border-collapse:collapse;font-size:10pt}#lap .lp-meta td{padding:1px 10px 1px 0;vertical-align:top}#lap .lp-meta td:first-child{width:130px;color:#374151}
 #lap .lp-tbl{width:100%;border-collapse:collapse}#lap .lp-tbl th,#lap .lp-tbl td{border:1px solid #6B7280;padding:3.5px 6px;font-size:9.5pt;text-align:center}#lap .lp-tbl th{background:#E5E7EB!important}#lap .lp-tbl td.l{text-align:left}#lap .lp-tbl tr{break-inside:avoid;page-break-inside:avoid}#lap .lp-tbl tfoot td{font-weight:700;background:#F3F4F6!important}#lap .lp-tbl td.bad{color:#B91C1C;font-weight:700}
 #lap .lp-note{font-size:8.5pt;color:#4B5563;margin:8px 0 0}
 #lap .lp-ttd{display:flex;justify-content:space-between;margin-top:26px;font-size:10pt;break-inside:avoid;page-break-inside:avoid}#lap .lp-ttd div{width:44%;text-align:center}#lap .lp-ttd .gr{height:62px}#lap .lp-ttd u{display:inline-block;min-width:180px;text-decoration:none;border-bottom:1px solid #111827}
 @page{size:A4 portrait;margin:14mm}
}
</style>`;
document.head.insertAdjacentHTML('beforeend', CSS_ANALITIK);

function mulaiRekap() {
  const root = document.getElementById('rekap'), user = getUser();
  if (!root || !user || !localStorage.getItem('token')) return;
  const bolehKoreksi = user.role !== 'KEPSEK', $ = s => root.querySelector(s);
  const params = new URLSearchParams(location.search);
  const bulanIni = new Date().toLocaleDateString('sv-SE').slice(0, 7), hariIni = new Date().toLocaleDateString('sv-SE');
  let zona = '', harian = null, kelas = [], hasil = null, sortK = 'nama', sortD = 1, cari = '', hanyaPerhatian = false, halaman = 1, semua = false, periodeSebelum = null, siswaAwal = params.get('siswa'), seq = 0, fotoCache = new Map(), dataBanding = null, dataTren = null, tkelas = '', satuanTren = 'auto', urutBanding = 'rendah';

  document.head.insertAdjacentHTML('beforeend', `<style>.rk-top{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;margin-bottom:16px;align-items:start}.rk-fg{display:flex;flex-wrap:wrap;gap:12px}.rk-fg>*{min-width:0}.rk-fg .inp{width:100%}.pk-tetap{table-layout:fixed}.pk-tetap td:first-child,.pk-tetap th:first-child{width:200px;min-width:200px}.pk-bad td:first-child{box-shadow:inset 4px 0 0 #EF4444}.pk-bad td{background:#FFFBFB}.rk-h{display:flex;align-items:center;gap:8px;font-size:15px;color:#1f2937}.rk-h .ms{color:#15803d;font-size:20px}.rk-ss{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.rk-sc{display:flex;align-items:center;justify-content:space-between;gap:8px;background:#fff;border-radius:16px;padding:14px 16px;border:1px solid #e2e8f0;border-bottom:4px solid var(--w);box-shadow:0 2px 10px -4px rgba(15,23,42,.1)}.rk-sc .lb{font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#475569}.rk-sc .n{font-size:28px;font-weight:800;line-height:1.15;color:#0f172a}.rk-sc .ik{flex:none;width:40px;height:40px;border-radius:12px;background:var(--w);color:#fff;display:grid;place-items:center}.rk-sc .ik .ms{font-size:22px}.rk-nol{color:#cbd5e1}.rk-bar{height:5px;border-radius:99px;background:#e2e8f0;margin-top:5px;width:64px;overflow:hidden}.rk-bar>i{display:block;height:100%;border-radius:99px}@media(min-width:1100px){#rv.card,#hv .card:has(.pk-tetap){overflow:visible}#rv thead th,.pk-tetap thead th{position:sticky;top:0;z-index:6;box-shadow:inset 0 -1px 0 #E2E8F0}.pk-tetap thead th{background:#fff;border-bottom:0}#rv thead th{background:#F0FDF4}#rv thead th:first-child,.pk-tetap thead th:first-child{border-top-left-radius:18px}#rv thead th:last-child,.pk-tetap thead th:last-child{border-top-right-radius:18px}}.rk-lg{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:9px 14px;margin-bottom:12px;font-size:12px;color:#475569}.rk-lg:empty{display:none}.rk-lgi{display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center;color:#1E293B;font-weight:600}.rk-lgt{color:#64748B}.rk-pg{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-top:12px}.rk-pg:empty{display:none}.rk-pg .nm{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.rk-pg .btn{min-width:38px;justify-content:center;padding:6px 10px}.rk-pg .gap{color:#94a3b8;padding:0 2px}.rk-tb{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:12px}.rk-siswa{display:flex;align-items:center;gap:10px;min-width:170px}.rk-avatar{width:34px;height:34px;flex:none;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:#DCFCE7;color:#166534;font-size:11px;font-weight:800;background-size:cover;background-position:center;border:1px solid #D1FAE5}.rk-avatar.has-photo{background-color:#F1F5F9}.rk-siswa-info{display:flex;flex-direction:column;align-items:flex-start;gap:2px}.rk-siswa-info small{font-size:11px;color:#64748B}.rk-range{display:flex;align-items:center;gap:9px;padding:7px 11px;background:#F0FDF4;border:1px solid #BBF7D0;border-radius:12px;color:#166534}.rk-range>.ms{font-size:20px}.rk-range>span:last-child{display:flex;flex-direction:column;gap:1px}.rk-range b{font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#15803D}.rk-range small{font-size:12px;font-weight:800;color:#14532D}.rk-range em{font-size:10px;font-style:normal;color:#64748B}.rk-context{padding:10px 13px;margin:0 0 10px;border:1px solid #E2E8F0;background:#F8FAFC;border-radius:11px;color:#475569;font-size:13px;font-weight:600}.rk-formula{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;margin:0 0 14px;border:1px solid #BFDBFE;border-left:4px solid #3B82F6;background:#EFF6FF;border-radius:12px;color:#334155;font-size:13px;line-height:1.5}.rk-formula>.ms{flex:none;color:#2563EB;font-size:20px}.rk-formula b{display:block;color:#1E3A8A;margin-bottom:2px}.rk-scroll-hint{display:none}
    @media(max-width:720px){.rk-range{width:100%}#rv{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}#rv .tbl{min-width:780px}#hv .card{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.pk-tbl{min-width:740px}.rk-scroll-hint{display:block;margin:5px 2px 12px;color:#64748B;font-size:11px}}
    </style>`);
  root.innerHTML = `
    <div class="rk-top">
      <div class="card p-4 grid gap-3">
        <div class="flex items-center justify-between gap-3 flex-wrap"><div class="rk-h"><span class="ms">tune</span><b>Tampilan rekap</b></div>
          <div class="flex items-center gap-2 flex-wrap"><div class="rk-range"><span class="ms">date_range</span><span><b>Periode laporan</b><small id="rpt-range">Pilih filter</small><em id="rpt-scope"></em></span></div><button type="button" class="btn" id="cetak-rekap" style="padding:9px 14px"><span class="ms">print</span>Cetak / PDF</button><button type="button" class="btn btn-p" id="ekb" style="padding:9px 18px"><span class="ms">download</span>Ekspor Excel</button></div></div>
        <div class="rk-fg">
          <label class="text-sm font-semibold" style="flex:1.3 1 180px">Kelas<select id="kf" class="inp mt-1"></select></label>
          <label class="text-sm font-semibold" style="flex:1 1 150px">Mata pelajaran<select id="mf" class="inp mt-1"><option value="">Semua mapel</option></select></label>
          <label class="text-sm font-semibold" style="flex:1 1 150px">Tampilan<select id="tm" class="inp mt-1"><option value="ringkasan">Ringkasan angka</option><option value="hari">Per hari</option><option value="banding">Bandingkan kelas</option><option value="tren">Tren kehadiran</option></select></label>
          <label class="text-sm font-semibold" style="flex:1 1 140px">Periode<select id="pm" class="inp mt-1"><option value="bulan">Per bulan</option><option value="rentang">Rentang</option><option value="semester">Per semester</option></select></label>
          <label class="text-sm font-semibold" id="p-bulan" style="flex:1 1 150px">Bulan<input id="bl" type="month" class="inp mt-1"></label>
          <span id="p-rentang" class="hidden flex gap-2" style="flex:2 1 300px"><label class="text-sm font-semibold" style="flex:1">Dari<input id="dr" type="date" class="inp mt-1"></label><label class="text-sm font-semibold" style="flex:1">Sampai<input id="sp" type="date" class="inp mt-1"></label></span>
          <label class="text-sm font-semibold hidden" id="p-semester" style="flex:1.2 1 170px">Semester<select id="ta" class="inp mt-1"></select></label>
        </div>
      </div>
    </div>
    <div id="kosong" class="hidden card p-6 text-center text-gray-500"></div>
    <div id="isi" class="hidden">
      <div id="em" class="card p-8 text-center"></div>
      <div id="ring" class="rk-ss mb-2"></div>
      <div id="sk" class="hidden card p-3 mb-3 bg-blue-50 border-blue-200 text-blue-800 text-sm"></div>
      <div class="rk-tb">
        <input id="cr" class="inp" style="width:240px;max-width:100%" type="search" placeholder="Cari nama atau NIS" aria-label="Cari nama atau NIS">
        <select id="ur" class="inp" style="width:210px;max-width:100%" aria-label="Urutkan"><option value="" hidden>Urutan tabel</option><option value="nama">Urut nama</option><option value="persen">Kehadiran terendah</option><option value="alpa">Alpa terbanyak</option><option value="terlambat">Terlambat terbanyak</option></select>
        <button type="button" class="btn" id="hp" aria-pressed="false" aria-controls="rv hv" title="Filter siswa yang perlu ditinjau"><span class="ms">warning</span><span id="hpt">Perlu perhatian</span></button>
        <button type="button" class="rk-q" id="inf" aria-expanded="false" aria-controls="infp" title="Cara menghitung persentase dan batas perlu perhatian">?</button>
      </div>
      <div id="infp" class="rk-formula hidden"></div>
      <div id="hv" class="hidden"><div class="flex flex-wrap items-center gap-2 mb-3"><button type="button" class="btn" id="pk-"><span class="ms">chevron_left</span>Minggu lalu</button><b id="pk-l" class="px-2"></b><button type="button" class="btn" id="pk+">Minggu depan<span class="ms">chevron_right</span></button><button type="button" class="btn" id="pk0">Minggu ini</button></div><div class="rk-lg" id="hl"></div><div class="card overflow-x-auto"><table class="pk-tbl"><thead id="hh"></thead><tbody id="hb"></tbody></table></div><p class="rk-scroll-hint">Geser tabel ke samping untuk melihat semua hari.</p></div>
      <div id="rv" class="card overflow-x-auto"><table class="tbl"><thead><tr><th class="srt" data-u="nama">Siswa</th><th class="srt" data-u="hadir">Hadir</th><th class="srt" data-u="terlambat">Terlambat</th><th class="srt" data-u="izin">Izin</th><th class="srt" data-u="sakit">Sakit</th><th class="srt" data-u="alpa">Alpa</th><th class="srt" data-u="persen">Kehadiran</th><th>Perhatian</th><th></th></tr></thead><tbody id="tb"></tbody></table></div><p class="rk-scroll-hint">Geser tabel ke samping untuk melihat semua kolom.</p>
      <p id="jm" class="text-xs text-gray-500 mt-2"></p>
      <div id="pg" class="rk-pg"></div>
    </div>
    <div id="av" class="hidden"><div id="av-bar" class="rk-tb"></div><div id="av-ring" class="rk-ss mb-3"></div><div id="av-body"></div></div>`;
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
  const bersihKapital = t => String(t || '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const labelPeriode = () => { const m = modePeriode(); return m === 'bulan' ? $('#bl').value : m === 'semester' ? bersihKapital($('#ta').selectedOptions[0]?.textContent) : `${$('#dr').value}_sd_${$('#sp').value}`; };
  const namaKelasDipilih = () => (kelas.find(x => String(x.id) === $('#kf').value) || {}).nama || '';
  /* Contoh: rekap-DEMO-X-A-2026-12.xlsx, rekap-semua-kelas-2026-12.xlsx, rekap-DEMO-X-A-2026-12-harian.xlsx */
  const namaBerkas = (mode, semuaKelas) => `rekap-${semuaKelas ? 'semua-kelas' : bersihKapital(namaKelasDipilih()) || 'kelas'}-${labelPeriode()}${mode === 'ringkasan' ? '' : '-' + mode}.xlsx`;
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
    $('#rpt-range').textContent = tampilPeriode(r.periode);
    $('#rpt-scope').textContent = r.kelas.nama + (r.mapel ? ' · ' + r.mapel.nama : '') + ' · ' + r.totalSesi + ' sesi tertutup';
    $('#infp').innerHTML = `<span class="ms">info</span><div><b>Cara menghitung</b><span>Persentase = (hadir + terlambat) &divide; (hadir + terlambat + alpa). Izin dan sakit tidak dihitung; keterlambatan dihitung pada mata pelajaran pertama hari itu.<br><b style="display:inline">Perlu perhatian</b> bila kehadiran di bawah ${a.kehadiran}% (dinilai setelah minimal 5 sesi), terlambat ${a.terlambat}&times; atau lebih, atau alpa ${a.alpa}&times; atau lebih. Batas ini diatur admin di Pengaturan Kehadiran.</span></div>`;
    $('#hp').title = `Kehadiran < ${a.kehadiran}%, terlambat ≥ ${a.terlambat}×, atau alpa ≥ ${a.alpa}×`;
    $('#isi').classList.toggle('rk-kosong', r.totalSesi === 0); if (r.totalSesi === 0) gambarKosong(r);
    $('#sk').classList.toggle('hidden', !r.hanyaMapelSaya);
    $('#sk').textContent = r.hanyaMapelSaya ? 'Anda mengajar di kelas ini tetapi bukan wali kelasnya, jadi angka di bawah hanya untuk mata pelajaran Anda.' : '';
    if ($('#tm').value !== 'hari') labelPerhatian('Perlu perhatian', r.siswa.filter(x => x.perhatian.length).length);
    const q = cari.toLowerCase();
    let baris = r.siswa.filter(x => (!q || x.nama.toLowerCase().includes(q) || x.nis.toLowerCase().includes(q)) && (!hanyaPerhatian || $('#tm').value === 'hari' || x.perhatian.length));
    const nilai = { nama: (x, y) => x.nama.localeCompare(y.nama, 'id'), persen: (x, y) => (x.persen ?? 101) - (y.persen ?? 101) };
    for (const f of ['hadir', 'terlambat', 'izin', 'sakit', 'alpa']) nilai[f] = (x, y) => x[f] - y[f];
    baris = [...baris].sort((x, y) => sortD * nilai[sortK](x, y) || x.nama.localeCompare(y.nama, 'id'));
    root.querySelectorAll('#rv th[data-u]').forEach(th => { th.classList.toggle('asc', th.dataset.u === sortK && sortD === 1); th.classList.toggle('dsc', th.dataset.u === sortK && sortD === -1); });
    $('#ur').value = ARAH_AWAL[sortK] === sortD && [...$('#ur').options].some(o => o.value === sortK) ? sortK : '';
    const modeHari = $('#tm').value === 'hari', tampil = modeHari ? baris : potong(baris);
    $('#tb').innerHTML = baris.length ? tampil.map(x => `<tr class="cursor-pointer" data-s="${x.id}"><td>${selSiswa(x)}</td>
      <td>${ang(x.hadir, '#15803D')}</td><td>${ang(x.terlambat, '#C2410C')}</td><td>${ang(x.izin, '#1D4ED8')}</td><td>${ang(x.sakit, '#6D28D9')}</td><td>${ang(x.alpa, '#B91C1C')}</td>
      <td>${x.persen === null ? '<span class="rk-nol">-</span>' : `<b style="color:${x.persen < a.kehadiran ? '#B91C1C' : '#15803D'}">${x.persen}%</b><div class="rk-bar"><i style="width:${x.persen}%;background:${x.persen < a.kehadiran ? '#EF4444' : '#16A34A'}"></i></div>`}</td>
      <td>${x.perhatian.map(p => `<span class="st st-ALPA" style="margin:1px">${esc(alasanRingkas(p, x, a))}</span>`).join('') || '<span class="text-gray-300">-</span>'}</td><td class="rk-go"><span class="ms">chevron_right</span></td></tr>`).join('')
      : '<tr><td colspan="9" class="text-center text-gray-400 py-10">Tidak ada siswa yang cocok.</td></tr>';
    // Foto dilayani endpoint berizin; 204 berarti belum ada foto dan inisial tetap ditampilkan.
    if (user.role === 'KEPSEK') muatFotoSiswa(tampil);
    $('#jm').textContent = `${baris.length} dari ${r.siswa.length} siswa. Klik siswa untuk melihat detail per tanggal dan per mata pelajaran. Perlu perhatian: kehadiran di bawah ${a.kehadiran}%, terlambat ${a.terlambat}\u00d7 atau lebih, atau alpa ${a.alpa}\u00d7 atau lebih.`;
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

  const ARAH_AWAL = { nama: 1, persen: 1, hadir: -1, terlambat: -1, izin: -1, sakit: -1, alpa: -1 };
  function gambarKosong(r) {
    const per = modePeriode(), tombol = [];
    if (per !== 'semester' && $('#ta').value) tombol.push(['sem', 'Lihat seluruh semester', 'date_range', true]);
    if (per === 'bulan') tombol.push(['prev', 'Bulan sebelumnya', 'chevron_left']);
    if ($('#mf').value) tombol.push(['mapel', 'Semua mata pelajaran', 'menu_book']);
    if ($('#ta').value) tombol.push(['cari', 'Cari periode terakhir yang ada data', 'search']);
    $('#em').innerHTML = `<span class="ms" style="font-size:40px;color:#94A3B8">event_busy</span><p class="text-lg font-extrabold mt-2">Belum ada data pada periode ini</p>
      <p class="text-sm text-gray-500 mt-1" style="max-width:520px;margin-inline:auto">${esc(r.kelas.nama)}${r.mapel ? ' &middot; ' + esc(r.mapel.nama) : ''} belum punya sesi yang ditutup pada ${tampilPeriode(r.periode)}. Rekap hanya menghitung sesi yang sudah ditutup.</p>
      <div class="eb">${tombol.map(([k, t, ik, p]) => `<button type="button" class="btn ${p ? 'btn-p' : ''}" data-em="${k}"><span class="ms">${ik}</span>${t}</button>`).join('')}</div>`;
  }
  async function aksiKosong(k) {
    if (k === 'sem') { $('#pm').value = 'semester'; tampilMode(); muat(); }
    else if (k === 'prev') { const [y, m] = $('#bl').value.split('-').map(Number), d = new Date(Date.UTC(y, m - 2, 1)); $('#bl').value = d.toISOString().slice(0, 7); muat(); }
    else if (k === 'mapel') { $('#mf').value = ''; muat(); }
    else if (k === 'cari') {
      try {
        const kid = $('#kf').value, mid = $('#mf').value, r = await api(`/rekap/tren?kelasId=${kid}${mid ? '&mapelId=' + mid : ''}&tahunAjaranId=${$('#ta').value}`);
        const akhir = r.hari.filter(h => h.sesi > 0).pop();
        if (!akhir) { toast('Belum ada sesi yang ditutup di semester ini'); return; }
        $('#pm').value = 'bulan'; tampilMode(); $('#bl').value = akhir.tanggal.slice(0, 7); muat();
      } catch (e) { toast(errText(e)); }
    }
  }
  const analitik = () => ['banding', 'tren'].includes($('#tm').value);
  function sinkronTampilan() {
    const an = analitik();
    $('#av').classList.toggle('hidden', !an); if (an) $('#isi').classList.add('hidden');
    $('#kf').closest('label').classList.toggle('hidden', an);
  }
  async function muat() {
    sinkronTampilan();
    if (analitik()) return muatAnalitik();
    const kid = $('#kf').value; if (!kid) return;
    const per = qPeriode(); if (!per) return;
    const ini = ++seq, mid = $('#mf').value;
    $('#kosong').classList.add('hidden'); $('#isi').classList.remove('hidden');
    $('#tb').innerHTML = '<tr><td colspan="9" class="text-center text-gray-400 py-10">Memuat...</td></tr>';
    try {
      const r = await api(`/rekap/kelas?kelasId=${kid}${mid ? '&mapelId=' + mid : ''}&${per}`); if (ini !== seq) return;
      hasil = r; harian = null; gambar();
      if ($('#tm').value === 'hari') { try { const h = await api(`/rekap/kelas-harian?kelasId=${kid}${mid ? '&mapelId=' + mid : ''}&${per}`); if (ini !== seq) return; harian = h; } catch (e) { if (ini !== seq) return; harian = { galat: errText(e) }; } gambar(); }
      if (siswaAwal) { const id = +siswaAwal; siswaAwal = null; if (r.siswa.some(x => x.id === id)) detail(id); }
    } catch (e) { if (ini === seq) $('#tb').innerHTML = `<tr><td colspan="9" class="text-center text-red-600 py-10">${esc(errText(e))}</td></tr>`; }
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
      <div class="flex gap-2"><button type="button" class="btn ${hari ? '' : 'btn-p'}" data-v="sesi">Riwayat per sesi</button><button type="button" class="btn ${hari ? 'btn-p' : ''}" data-v="hari">Per tanggal &amp; mapel</button></div>
      ${hari ? `<label class="text-sm flex items-center gap-2 cursor-pointer"><input type="checkbox" data-msl ${dlg.dataset.masalah ? 'checked' : ''}>Hanya tanggal yang ada alpa, bolos, atau terlambat</label><p id="hv2n" class="text-xs text-gray-500" style="margin:-4px 0 0"></p><div id="hv2" class="overflow-y-auto text-sm" style="max-height:44vh"><p class="text-gray-400 py-8 text-center">Memuat...</p></div><div class="rk-lg" style="margin:0">` + LEGENDA + '</div>' : `<div class="overflow-x-auto" style="max-height:48vh"><table class="tbl"><thead><tr><th>Tanggal</th><th>Mata pelajaran</th><th>Status</th><th>Absen</th><th>Sumber / catatan</th>${bolehKoreksi ? '<th></th>' : ''}</tr></thead><tbody>
      ${r.riwayat.map(k => `<tr><td class="whitespace-nowrap">${fmtTanggal(k.tanggal)}<br><span class="text-xs text-gray-400">${esc(k.jamMulai)}</span></td><td>${esc(k.mapel)}<br><span class="text-xs text-gray-500">${esc(k.guru)}</span></td>
        <td>${lencana(k.status)}</td><td>${k.waktuAbsen ? jam(k.waktuAbsen) : '-'}</td><td class="text-xs text-gray-500">${esc(SUMBER_LABEL[k.sumber] || '')}${k.catatan ? '<br>' + esc(k.catatan) : ''}</td>
        ${bolehKoreksi ? `<td><button type="button" class="btn" data-k="${k.sesiId}" data-st="${esc(k.status)}" data-mp="${esc(k.mapel)}" title="Koreksi status"><span class="ms">edit</span></button></td>` : ''}</tr>`).join('')
        || `<tr><td colspan="${bolehKoreksi ? 6 : 5}" class="text-center text-gray-400 py-8">Belum ada catatan pada periode ini.</td></tr>`}</tbody></table></div>
      <div class="flex items-center justify-between text-sm text-gray-500"><span>${m.total} catatan &middot; halaman ${m.page} dari ${last}</span>
        <span class="flex gap-2"><button type="button" class="btn" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Sebelumnya</button><button type="button" class="btn" data-p="${page + 1}" ${page >= last ? 'disabled' : ''}>Berikutnya</button></span></div>`}`;
    dlg.dataset.hal = page;
    if (hari) isiHariDetail(id, r.periode, dlg);
    if (dlgAda) return;
    dlg.addEventListener('change', e => { if (e.target.matches('[data-msl]')) { dlg.dataset.masalah = e.target.checked ? '1' : ''; detail(id, 1, dlg); } });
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

  /* Tampilan per tanggal: tiap tanggal = kotak status per mapel. Periode lebih dari 62 hari dipotong ke 62 hari terakhir (batas API). */
  async function isiHariDetail(id, periode, dlg) {
    const el = dlg.querySelector('#hv2'), cat = dlg.querySelector('#hv2n');
    const span = Math.round((new Date(periode.sampai + 'T00:00:00Z') - new Date(periode.dari + 'T00:00:00Z')) / 864e5) + 1;
    const dari = span > 62 ? tambahHr(periode.sampai, -61) : periode.dari;
    try {
      const r = await api(`/rekap/siswa/${id}/harian?dari=${dari}&sampai=${periode.sampai}`);
      const masalah = h => h.bolos > 0 || h.ringkasan.alpa > 0 || h.ringkasan.terlambat > 0, hanya = !!dlg.dataset.masalah;
      const list = hanya ? r.hari.filter(masalah) : r.hari;
      cat.textContent = (span > 62 ? `Periode terlalu panjang untuk per tanggal, jadi ditampilkan 62 hari terakhir (${fmtTanggal(dari)} - ${fmtTanggal(periode.sampai)}). ` : '') + `${list.length} tanggal${hanya ? ' bermasalah dari ' + r.hari.length : ''}.`;
      el.innerHTML = list.length ? `<table class="tbl"><tbody>${list.map(h => `<tr><td class="whitespace-nowrap font-semibold" style="text-align:left;vertical-align:top;padding-top:12px">${fmtTanggal(h.tanggal)}<br><span class="text-xs font-normal text-gray-500">${esc(ringkasHari(h.ringkasan))}</span></td>
        <td style="text-align:left">${h.sesi.map(s => `<span class="pil">${kotakStatus(s)}<span>${esc(s.mapel)}<small class="text-gray-400" style="margin-left:5px">${esc(s.jam)}</small></span></span>`).join('')}${h.bolos ? `<br><span class="text-xs font-bold text-red-600">Bolos ${h.bolos} mapel (hadir di mapel lain hari itu)</span>` : ''}</td></tr>`).join('')}</tbody></table>`
        : `<p class="text-gray-400 py-8 text-center">${hanya ? 'Tidak ada tanggal bermasalah pada periode ini.' : 'Belum ada sesi tertutup pada periode ini.'}</p>`;
    } catch (e) { el.innerHTML = `<p class="text-red-600 py-8 text-center">${esc(errText(e))}</p>`; }
  }

  /* ---------- Bandingkan kelas & tren ---------- */
  const warnaPersen = (p, a) => (p === null || p === undefined ? '#94A3B8' : p < a.kehadiran ? '#B91C1C' : '#15803D');
  const kartu = (lb, n, ik, w, warna, sub) => `<div class="rk-sc" style="--w:${w}"><div style="min-width:0"><div class="lb">${lb}</div><div class="n" style="${warna ? 'color:' + warna + ';' : ''}${String(n).length > 8 ? 'font-size:20px' : ''}">${n}</div>${sub ? `<div class="text-xs text-gray-500" style="margin-top:2px">${sub}</div>` : ''}</div><div class="ik"><span class="ms">${ik}</span></div></div>`;
  function infoAnalitik(periode, scope) { $('#rpt-range').textContent = tampilPeriode(periode); $('#rpt-scope').textContent = scope + ($('#mf').value ? ' · ' + $('#mf').selectedOptions[0].textContent : ''); }

  async function muatAnalitik() {
    const per = qPeriode(); if (!per) return;
    const ini = ++seq, mid = $('#mf').value, mode = $('#tm').value;
    $('#kosong').classList.add('hidden');
    $('#av-body').innerHTML = '<div class="card p-8 text-center text-gray-400">Memuat...</div>';
    try {
      if (mode === 'banding') { const r = await api(`/rekap/perbandingan?${mid ? 'mapelId=' + mid + '&' : ''}${per}`); if (ini !== seq) return; dataBanding = r; gambarBanding(); }
      else { const r = await api(`/rekap/tren?${tkelas ? 'kelasId=' + tkelas + '&' : ''}${mid ? 'mapelId=' + mid + '&' : ''}${per}`); if (ini !== seq) return; dataTren = r; gambarTren(); }
    } catch (e) { if (ini === seq) $('#av-body').innerHTML = `<div class="card p-8 text-center text-red-600">${esc(errText(e))}</div>`; }
  }

  function gambarBanding() {
    const r = dataBanding, a = r.ambang, ada = r.kelas.filter(k => k.persen !== null);
    infoAnalitik(r.periode, `${r.kelas.length} kelas`);
    $('#av-bar').innerHTML = `<select id="ub" class="inp" style="width:230px;max-width:100%" aria-label="Urutkan kelas"><option value="rendah">Kehadiran terendah dulu</option><option value="tinggi">Kehadiran tertinggi dulu</option><option value="nama">Urut nama kelas</option><option value="perhatian">Siswa perlu perhatian terbanyak</option></select><span class="text-sm text-gray-500">Klik kelas untuk membuka rekap siswanya.</span>`;
    $('#ub').value = urutBanding;
    if (!r.kelas.length) { $('#av-ring').innerHTML = ''; $('#av-body').innerHTML = '<div class="card p-8 text-center text-gray-500">Tidak ada kelas pada periode ini.</div>'; return; }
    const tinggi = [...ada].sort((x, y) => y.persen - x.persen)[0], rendah = [...ada].sort((x, y) => x.persen - y.persen)[0];
    const bawah = ada.filter(k => k.persen < a.kehadiran).length, perhat = r.kelas.reduce((n, k) => n + k.perhatian, 0);
    $('#av-ring').innerHTML = kartu('Rata-rata semua kelas', persenRekap(r.ringkasan.persen), 'monitoring', '#0F766E', warnaPersen(r.ringkasan.persen, a), `${r.kelas.length} kelas`)
      + kartu('Tertinggi', tinggi ? persenRekap(tinggi.persen) : '-', 'trending_up', '#16A34A', '#15803D', tinggi ? esc(tinggi.nama) : '')
      + kartu('Terendah', rendah ? persenRekap(rendah.persen) : '-', 'trending_down', '#EF4444', rendah ? warnaPersen(rendah.persen, a) : '', rendah ? esc(rendah.nama) : '')
      + kartu(`Di bawah ${a.kehadiran}%`, bawah + ' kelas', 'flag', '#F97316', bawah ? '#B91C1C' : '#15803D', `${perhat} siswa perlu perhatian`);
    const kunci = { rendah: (x, y) => (x.persen ?? 999) - (y.persen ?? 999), tinggi: (x, y) => (y.persen ?? -1) - (x.persen ?? -1), nama: (x, y) => x.nama.localeCompare(y.nama, 'id', { numeric: true }), perhatian: (x, y) => y.perhatian - x.perhatian }[urutBanding];
    const baris = [...r.kelas].sort(kunci);
    $('#av-body').innerHTML = `<div class="card overflow-x-auto"><table class="tbl an-t" style="min-width:900px"><thead><tr><th>Kelas</th><th>Kehadiran</th><th>Hadir</th><th>Terlambat</th><th>Izin</th><th>Sakit</th><th>Alpa</th><th>Perlu perhatian</th><th></th></tr></thead><tbody>
      ${baris.map(k => `<tr class="cursor-pointer" data-kelas="${k.id}"><td><b>${esc(k.nama)}</b><br><small class="text-gray-500">${k.wali ? 'Wali: ' + esc(k.wali) : 'Belum ada wali'} &middot; ${k.jumlahSiswa} siswa${k.hanyaMapelSaya ? ' &middot; mapel Anda' : ''}</small></td>
        <td>${k.persen === null ? '<span class="rk-nol">Belum ada sesi tertutup</span>' : `<div class="an-bar"><div class="an-trk"><i style="width:${k.persen}%;background:${k.persen < a.kehadiran ? '#EF4444' : '#16A34A'}"></i><u style="left:${a.kehadiran}%"></u></div><span class="an-val" style="color:${warnaPersen(k.persen, a)}">${k.persen}%</span></div>`}</td>
        <td>${ang(k.hadir, '#15803D')}</td><td>${ang(k.terlambat, '#C2410C')}</td><td>${ang(k.izin, '#1D4ED8')}</td><td>${ang(k.sakit, '#6D28D9')}</td><td>${ang(k.alpa, '#B91C1C')}</td>
        <td>${k.perhatian ? `<span class="st st-ALPA">${k.perhatian} siswa</span>` : '<span class="rk-nol">0</span>'}</td><td class="rk-go"><span class="ms">chevron_right</span></td></tr>`).join('')}</tbody></table></div>
      <div class="an-lg"><span><i class="d"></i>Garis putus-putus = batas kehadiran ${a.kehadiran}%</span><span>Persentase = (hadir + terlambat) &divide; (hadir + terlambat + alpa). Izin dan sakit tidak dihitung.</span></div>`;
  }

  /* Satu titik per tanggal; periode panjang otomatis dirangkum per pekan (Senin) supaya grafik tetap terbaca. */
  function bucketTren(hari, satuan) {
    if (satuan === 'hari') return hari.map(h => ({ ...h, kunci: h.tanggal }));
    const m = new Map();
    for (const h of hari) { const k = seninDari(h.tanggal); const b = m.get(k) || { kunci: k, tanggal: k, hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0, sesi: 0 }; for (const f of ['hadir', 'terlambat', 'izin', 'sakit', 'alpa', 'sesi']) b[f] += h[f]; m.set(k, b); }
    return [...m.values()].sort((x, y) => x.kunci.localeCompare(y.kunci)).map(b => { const d = b.hadir + b.terlambat + b.alpa; return { ...b, persen: d ? Math.round(((b.hadir + b.terlambat) / d) * 1000) / 10 : null }; });
  }
  const tglPendek = t => { const d = new Date(t + 'T00:00:00Z'); return `${d.getUTCDate()} ${NAMA_BLN[d.getUTCMonth()]}`; };
  function svgTren(titik, a, satuan) {
    const W = Math.max(300, Math.min(760, Math.round(($('#av').clientWidth || 760) - 34))), H = W < 500 ? 250 : 300, L = 40, R = 14, T = 16, B = 38, pw = W - L - R, ph = H - T - B;
    const nilai = titik.map(t => t.persen), lo = Math.max(0, Math.floor((Math.min(...nilai, a.kehadiran) - 5) / 10) * 10), langkah = (100 - lo) > 50 ? 20 : 10;
    const x = i => L + (titik.length === 1 ? pw / 2 : (i / (titik.length - 1)) * pw), y = v => T + (1 - (v - lo) / (100 - lo)) * ph;
    let g = ''; for (let v = lo; v <= 100; v += langkah) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#E2E8F0"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#64748B">${v}%</text>`;
    const n = titik.length, tik = Math.min(n, W < 500 ? 4 : 7), idx = [...new Set(Array.from({ length: tik }, (_, k) => Math.round(k * (n - 1) / Math.max(1, tik - 1))))];
    const xl = idx.map(i => `<text x="${x(i)}" y="${H - 14}" text-anchor="${n > 1 && i === n - 1 ? 'end' : n > 1 && i === 0 ? 'start' : 'middle'}" font-size="11" fill="#64748B">${satuan === 'pekan' ? 'Pkn ' : ''}${tglPendek(titik[i].tanggal)}</text>`).join('');
    const garis = titik.map((t, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(t.persen).toFixed(1)}`).join(' ');
    const area = n > 1 ? `<path d="${garis} L${x(n - 1).toFixed(1)},${y(lo)} L${x(0).toFixed(1)},${y(lo)} Z" fill="#16A34A" opacity=".08"/>` : '';
    const r = n > 60 ? 2.2 : n > 30 ? 3 : 4;
    const pt = titik.map((t, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(t.persen).toFixed(1)}" r="${r}" fill="${t.persen < a.kehadiran ? '#EF4444' : '#16A34A'}" stroke="#fff" stroke-width="1.5"><title>${satuan === 'pekan' ? 'Pekan ' : ''}${fmtTanggal(t.tanggal)}: ${t.persen}% (hadir ${t.hadir}, terlambat ${t.terlambat}, izin ${t.izin}, sakit ${t.sakit}, alpa ${t.alpa})</title></circle>`).join('');
    const ya = y(a.kehadiran);
    return `<svg class="an-svg" style="max-height:340px" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik tren persentase kehadiran">${g}<line x1="${L}" x2="${W - R}" y1="${ya}" y2="${ya}" stroke="#475569" stroke-dasharray="6 4"/><text x="${W - R}" y="${ya - 6}" text-anchor="end" font-size="11" font-weight="700" fill="#475569">Batas ${a.kehadiran}%</text>${area}<path d="${garis}" fill="none" stroke="#15803D" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${pt}${xl}</svg>`;
  }
  function gambarTren() {
    const r = dataTren, a = r.ambang, nama = r.kelas ? r.kelas.nama : (tkelas ? '' : 'Semua kelas');
    infoAnalitik(r.periode, nama);
    const hari = r.hari.filter(h => h.persen !== null), satuan = satuanTren === 'auto' ? (hari.length > 31 ? 'pekan' : 'hari') : satuanTren;
    $('#av-bar').innerHTML = `<select id="tk" class="inp" style="width:230px;max-width:100%" aria-label="Kelas"><option value="">Semua kelas${user.role === 'GURU' ? ' saya' : ''}</option>${kelas.map(k => `<option value="${k.id}" ${String(k.id) === tkelas ? 'selected' : ''}>${esc(k.nama)}</option>`).join('')}</select>
      <span class="an-seg" id="sat"><button type="button" data-sat="hari" class="${satuan === 'hari' ? 'on' : ''}">Per hari</button><button type="button" data-sat="pekan" class="${satuan === 'pekan' ? 'on' : ''}">Per pekan</button></span>`;
    const s = r.ringkasan;
    if (!hari.length) { $('#av-ring').innerHTML = ''; $('#av-body').innerHTML = '<div class="card p-8 text-center text-gray-500">Belum ada sesi yang ditutup pada periode ini, jadi belum ada tren yang bisa digambar.</div>'; return; }
    const titik = bucketTren(hari, satuan), uru = [...titik].sort((x, y) => x.persen - y.persen), tt = uru[uru.length - 1], tr = uru[0];
    const satuanTeks = satuan === 'pekan' ? 'pekan' : 'hari', ket = t => (satuan === 'pekan' ? 'Pekan ' : '') + tglPendek(t.tanggal);
    $('#av-ring').innerHTML = kartu('Rata-rata periode', persenRekap(s.persen), 'monitoring', '#0F766E', warnaPersen(s.persen, a), `${hari.length} hari ada sesi`)
      + kartu('Tertinggi', tt.persen + '%', 'trending_up', '#16A34A', '#15803D', ket(tt))
      + kartu('Terendah', tr.persen + '%', 'trending_down', '#EF4444', warnaPersen(tr.persen, a), ket(tr))
      + kartu('Alpa', s.alpa, 'person_off', '#F97316', '', `${s.terlambat} terlambat`);
    const rendah = [...hari].sort((x, y) => x.persen - y.persen).slice(0, 5).filter(h => h.persen < 100);
    $('#av-body').innerHTML = `<div class="an-card"><h3>Persentase kehadiran per ${satuanTeks}</h3><p class="sub">${esc(nama || 'Kelas terpilih')} &middot; ${tampilPeriode(r.periode)}${satuan === 'pekan' ? ' &middot; satu titik = satu pekan (Senin&ndash;Jumat)' : ''}</p>${svgTren(titik, a, satuan)}
      <div class="an-lg"><span><i></i>Persentase kehadiran</span><span><i class="d"></i>Batas ${a.kehadiran}%</span><span>Titik merah = di bawah batas. Arahkan kursor ke titik untuk rincian.</span></div></div>
      ${rendah.length ? `<div class="an-card mt-3"><h3>Tanggal dengan kehadiran terendah</h3><p class="sub">Cocok untuk dicek: biasanya ada kegiatan sekolah, cuaca buruk, atau hari sebelum/sesudah libur.</p><div class="an-low">${rendah.map(h => `<span><b>${h.persen}%</b>${fmtTanggal(h.tanggal)} &middot; alpa ${h.alpa}, terlambat ${h.terlambat}</span>`).join('')}</div></div>` : ''}`;
  }

  /* ---------- Ekspor & cetak ---------- */
  function bukaEkspor(awal) {
    const kls = namaKelasDipilih(), semuaAwal = analitik();
    const dlg = dialogBaru(`<div class="p-6 grid gap-4" style="grid-template-columns:minmax(0,1fr)"><div><h2 class="text-lg font-extrabold flex items-center gap-2"><span class="ms" style="color:#15803D">download</span>Ekspor &amp; cetak laporan</h2>
      <p class="text-sm text-gray-500 mt-1">Mengikuti periode dan mata pelajaran yang sedang dipilih di halaman ini.</p></div>
      <label class="text-sm font-semibold">Format<select id="xf" class="inp mt-1" style="width:100%"><option value="xlsx">Excel (.xlsx)</option><option value="cetak">Cetak / simpan PDF (untuk kepala sekolah &amp; arsip)</option></select></label>
      <label class="text-sm font-semibold" id="xmw">Isi Excel<select id="xm" class="inp mt-1" style="width:100%"><option value="ringkasan">Ringkasan per siswa</option><option value="harian">Kolom per tanggal</option><option value="detail">Detail per sesi</option></select></label>
      <label class="text-sm font-semibold">Cakupan<select id="xc" class="inp mt-1" style="width:100%"><option value="kelas" ${semuaAwal ? '' : 'selected'}>Satu kelas${kls ? ' (' + esc(kls) + ')' : ''}</option><option value="semua" ${semuaAwal ? 'selected' : ''}>Semua kelas yang boleh saya lihat</option></select></label>
      <p class="text-xs text-gray-500" id="xn" style="margin-top:-6px"></p>
      <div class="flex justify-end gap-2"><button type="button" class="btn" data-x>Batal</button><button type="button" class="btn btn-p" id="xk"></button></div></div>`, 500);
    const $d = s => dlg.querySelector(s);
    const segar = () => {
      const cetak = $d('#xf').value === 'cetak', semuaKelas = $d('#xc').value === 'semua';
      $d('#xmw').classList.toggle('hidden', cetak);
      $d('#xk').innerHTML = cetak ? '<span class="ms">print</span>Buka halaman cetak' : '<span class="ms">download</span>Unduh Excel';
      $d('#xn').textContent = cetak ? (semuaKelas ? 'Halaman pertama berisi perbandingan antar kelas, lalu satu halaman per kelas lengkap dengan kolom tanda tangan. Di jendela cetak pilih "Simpan sebagai PDF".' : 'Satu halaman daftar siswa per kelas dengan kolom tanda tangan. Di jendela cetak pilih "Simpan sebagai PDF".')
        : `Nama berkas: ${namaBerkas($d('#xm').value, semuaKelas)}${semuaKelas && $d('#xm').value === 'ringkasan' ? ' (ada sheet Perbandingan di depan)' : ''}`;
    };
    $d('#xf').value = awal === 'cetak' ? 'cetak' : 'xlsx';
    for (const id of ['#xf', '#xm', '#xc']) $d(id).onchange = segar;
    segar();
    $d('[data-x]').onclick = () => dlg.close();
    $d('#xk').onclick = () => { const semuaKelas = $d('#xc').value === 'semua'; if ($d('#xf').value === 'cetak') cetakLaporan(semuaKelas, $d('#xk'), dlg); else ekspor($d('#xm').value, semuaKelas, $d('#xk'), dlg); };
  }
  async function ekspor(mode, semuaKelas, b, dlg) {
    const per = qPeriode(); if (!per) return;
    const kid = $('#kf').value, mid = $('#mf').value;
    if (!semuaKelas && !kid) { toast('Pilih kelas terlebih dulu'); return; }
    b.disabled = true;
    try {
      const blob = await apiBlob(`/rekap/ekspor?mode=${mode}${semuaKelas ? '' : '&kelasId=' + kid}${mid ? '&mapelId=' + mid : ''}&${per}`);
      unduhBlob(blob, namaBerkas(mode, semuaKelas)); toast('Berkas Excel diunduh'); dlg.close();
    } catch (e) { toast(errText(e)); b.disabled = false; }
  }
  /* Laporan cetak: dibangun di #lap (anak langsung body) lalu window.print(); CSS cetak menyembunyikan semua yang lain. */
  async function cetakLaporan(semuaKelas, b, dlg) {
    const per = qPeriode(); if (!per) return;
    const kid = $('#kf').value, mid = $('#mf').value, mp = mid ? 'mapelId=' + mid + '&' : '';
    if (!semuaKelas && !kid) { toast('Pilih kelas terlebih dulu'); return; }
    b.disabled = true; b.textContent = 'Menyiapkan laporan...';
    try {
      let banding = null, ids = [kid];
      if (semuaKelas) { banding = await api(`/rekap/perbandingan?${mp}${per}`); ids = banding.kelas.filter(k => k.totalSesi > 0).map(k => k.id); }
      if (!ids.length) throw new Error('Tidak ada sesi tertutup pada periode ini untuk dicetak');
      const hasilKelas = [];
      for (let i = 0; i < ids.length; i += 4) hasilKelas.push(...await Promise.all(ids.slice(i, i + 4).map(id => api(`/rekap/kelas?kelasId=${id}&${mp}${per}`))));
      const tgCetak = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
      const kop = judul => `<div class="lp-head"><b>SMKN 7 MAKASSAR</b><small>Sistem Informasi Kehadiran Siswa (SIHADIR)</small></div><h1>${judul}</h1>`;
      const meta = (r, ekstra = '') => `<table class="lp-meta"><tr><td>Periode</td><td>: ${tampilPeriode(r.periode)}</td></tr><tr><td>Mata pelajaran</td><td>: ${esc(r.mapel ? r.mapel.nama : 'Semua mata pelajaran')}</td></tr>${ekstra}<tr><td>Tanggal cetak</td><td>: ${tgCetak}</td></tr></table>`;
      const sel = (n, ik) => (ik ? `<td class="bad">${n}</td>` : `<td>${n}</td>`);
      const ttd = wali => `<div class="lp-ttd"><div>Mengetahui,<br>Kepala Sekolah<div class="gr"></div><u>&nbsp;</u></div><div>Makassar, ${tgCetak}<br>${wali ? 'Wali Kelas' : 'Dibuat oleh'}<div class="gr"></div><u>${wali ? esc(wali) : '&nbsp;'}</u></div></div>`;
      const catatan = a => `<p class="lp-note">Persentase kehadiran = (Hadir + Terlambat) &divide; (Hadir + Terlambat + Alpa). Izin dan sakit tidak dihitung. Warna merah = di bawah batas ${a.kehadiran}%. Hanya sesi yang sudah ditutup yang dihitung.</p>`;
      let html = '';
      if (banding) {
        const a = banding.ambang, t = banding.ringkasan, urut = [...banding.kelas].sort((x, y) => x.nama.localeCompare(y.nama, 'id', { numeric: true }));
        html += `<section class="lp-sec">${kop('Perbandingan Kehadiran Antar Kelas')}${meta({ periode: banding.periode, mapel: mid ? { nama: $('#mf').selectedOptions[0].textContent } : null })}
          <table class="lp-tbl"><thead><tr><th>No</th><th>Kelas</th><th>Wali kelas</th><th>Siswa</th><th>Sesi</th><th>H</th><th>T</th><th>I</th><th>S</th><th>A</th><th>Kehadiran</th><th>Perlu perhatian</th></tr></thead><tbody>
          ${urut.map((k, i) => `<tr><td>${i + 1}</td><td class="l">${esc(k.nama)}</td><td class="l">${esc(k.wali || '-')}</td><td>${k.jumlahSiswa}</td><td>${k.totalSesi}</td><td>${k.hadir}</td><td>${k.terlambat}</td><td>${k.izin}</td><td>${k.sakit}</td><td>${k.alpa}</td>${sel(persenRekap(k.persen), k.persen !== null && k.persen < a.kehadiran)}<td>${k.perhatian}</td></tr>`).join('')}</tbody>
          <tfoot><tr><td colspan="5" class="l">Seluruh kelas</td><td>${t.hadir}</td><td>${t.terlambat}</td><td>${t.izin}</td><td>${t.sakit}</td><td>${t.alpa}</td><td>${persenRekap(t.persen)}</td><td>${urut.reduce((n, k) => n + k.perhatian, 0)}</td></tr></tfoot></table>${catatan(a)}${ttd(null)}</section>`;
      }
      for (const r of hasilKelas) {
        const a = r.ambang, t = r.ringkasan;
        html += `<section class="lp-sec">${kop('Rekap Kehadiran Siswa Kelas ' + esc(r.kelas.nama))}${meta(r, `<tr><td>Wali kelas</td><td>: ${esc(r.kelas.wali ? r.kelas.wali.nama : '-')}</td></tr><tr><td>Sesi ditutup</td><td>: ${r.totalSesi}</td></tr>`)}
          <table class="lp-tbl"><thead><tr><th>No</th><th>NIS</th><th>Nama</th><th>JK</th><th>Hadir</th><th>Terlambat</th><th>Izin</th><th>Sakit</th><th>Alpa</th><th>Kehadiran</th></tr></thead><tbody>
          ${r.siswa.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.nis)}</td><td class="l">${esc(x.nama)}${x.aktif === false ? ' (nonaktif)' : ''}</td><td>${esc(x.jk)}</td><td>${x.hadir}</td><td>${x.terlambat}</td><td>${x.izin}</td><td>${x.sakit}</td><td>${x.alpa}</td>${sel(persenRekap(x.persen), x.persen !== null && x.persen < a.kehadiran)}</tr>`).join('')}</tbody>
          <tfoot><tr><td colspan="4" class="l">Total kelas</td><td>${t.hadir}</td><td>${t.terlambat}</td><td>${t.izin}</td><td>${t.sakit}</td><td>${t.alpa}</td><td>${persenRekap(t.persen)}</td></tr></tfoot></table>${catatan(a)}${ttd(r.kelas.wali ? r.kelas.wali.nama : '')}</section>`;
      }
      let lap = document.getElementById('lap'); if (!lap) { lap = document.createElement('div'); lap.id = 'lap'; document.body.appendChild(lap); }
      lap.innerHTML = html; dlg.close();
      const judulAsli = document.title; document.title = namaBerkas('ringkasan', semuaKelas).replace(/\.xlsx$/, '');
      document.body.classList.add('pl');
      window.addEventListener('afterprint', () => { document.body.classList.remove('pl'); document.title = judulAsli; lap.innerHTML = ''; }, { once: true });
      setTimeout(() => window.print(), 200);
    } catch (e) { toast(errText(e)); b.disabled = false; b.innerHTML = '<span class="ms">print</span>Buka halaman cetak'; }
  }

  /* ---------- Pemasangan ---------- */
  const tampilMode = () => { const m = modePeriode(); $('#p-bulan').classList.toggle('hidden', m !== 'bulan'); $('#p-rentang').classList.toggle('hidden', m !== 'rentang'); $('#p-semester').classList.toggle('hidden', m !== 'semester'); };
  $('#pm').onchange = () => { periodeSebelum = null; halaman = 1; tampilMode(); muat(); };
  for (const id of ['#kf', '#mf', '#bl', '#dr', '#sp', '#ta']) $(id).onchange = () => { halaman = 1; muat(); };
  $('#cetak-rekap').onclick = () => bukaEkspor('cetak');
  $('#ekb').onclick = () => bukaEkspor('xlsx');
  $('#av').onclick = e => {
    const tr = e.target.closest('tr[data-kelas]');
    if (tr) { $('#kf').value = tr.dataset.kelas; $('#tm').value = 'ringkasan'; halaman = 1; harian = null; muat(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const sat = e.target.closest('[data-sat]'); if (sat) { satuanTren = sat.dataset.sat; if (dataTren) gambarTren(); }
  };
  $('#av').onchange = e => {
    if (e.target.id === 'ub') { urutBanding = e.target.value; if (dataBanding) gambarBanding(); }
    else if (e.target.id === 'tk') { tkelas = e.target.value; muatAnalitik(); }
  };
  $('#pg').onclick = e => {
    if (e.target.closest('[data-semua]')) { semua = !semua; halaman = 1; if (hasil) gambar(); return; }
    const b = e.target.closest('button[data-h]'); if (!b || b.disabled) return;
    halaman = +b.dataset.h; if (hasil) gambar();
    ($('#tm').value === 'hari' ? $('#hv') : $('#rv')).scrollIntoView({ block: 'start' });
  };
  $('#cr').oninput = e => { cari = e.target.value.trim(); halaman = 1; if (hasil) gambar(); };
  $('#ur').onchange = e => { if (!e.target.value) return; sortK = e.target.value; sortD = ARAH_AWAL[sortK]; halaman = 1; if (hasil) gambar(); };
  $('#rv thead').onclick = e => { const th = e.target.closest('th[data-u]'); if (!th) return; const k = th.dataset.u; if (sortK === k) sortD = -sortD; else { sortK = k; sortD = ARAH_AWAL[k]; } halaman = 1; if (hasil) gambar(); };
  $('#inf').onclick = () => { const buka = $('#infp').classList.toggle('hidden') === false; $('#inf').setAttribute('aria-expanded', String(buka)); };
  $('#em').onclick = e => { const b = e.target.closest('[data-em]'); if (b) aksiKosong(b.dataset.em); };
  $('#hp').onclick = () => { hanyaPerhatian = !hanyaPerhatian; halaman = 1; $('#hp').classList.toggle('btn-p', hanyaPerhatian); $('#hp').setAttribute('aria-pressed', String(hanyaPerhatian)); if (hasil) gambar(); };
  $('#tb').onclick = e => { const tr = e.target.closest('tr[data-s]'); if (tr) detail(+tr.dataset.s); };
  $('#hb').onclick = e => { const tr = e.target.closest('tr[data-s]'); if (tr) detail(+tr.dataset.s); };
  const setPekan = m => { if ($('#pm').value !== 'rentang') periodeSebelum = $('#pm').value; $('#pm').value = 'rentang'; tampilMode(); $('#dr').value = m; $('#sp').value = tambahHr(m, 4); muat(); };
  const pekanIni = () => seninDari($('#dr').value || hariIni);
  $('#pk-').onclick = () => setPekan(tambahHr(pekanIni(), -7)); $('#pk\\+').onclick = () => setPekan(tambahHr(pekanIni(), 7)); $('#pk0').onclick = () => setPekan(seninDari(hariIni));
  $('#tm').onchange = () => {
    const m = $('#tm').value; harian = null; halaman = 1;
    if (m === 'hari') setPekan(seninDari($('#sp').value || hariIni));
    else if (periodeSebelum && $('#pm').value === 'rentang') { $('#pm').value = periodeSebelum; periodeSebelum = null; tampilMode(); muat(); }
    else muat();
  };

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
    if (t.data.some(x => x.aktif)) { $('#pm').value = 'semester'; tampilMode(); }
    const bp = params.get('bulan'); if (/^\d{4}-(0[1-9]|1[0-2])$/.test(bp || '')) { $('#pm').value = 'bulan'; tampilMode(); $('#bl').value = bp; }
    const tp = params.get('tampilan'); if (['banding', 'tren'].includes(tp)) $('#tm').value = tp;
    muat();
  })();
}