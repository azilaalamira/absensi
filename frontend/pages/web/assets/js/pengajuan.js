/* Fitur izin/sakit: lencana, lihat lampiran, dan halaman persetujuan (wali kelas & admin).
   Dimuat setelah absensi.js dan layout.js. Halaman siswa (izin.html) hanya memakai pembantu di bagian atas. */
const JENIS_LABEL = { IZIN: 'Izin', SAKIT: 'Sakit' };
const STATUS_PENG = { MENUNGGU: 'Menunggu', DISETUJUI: 'Disetujui', DITOLAK: 'Ditolak', DIBATALKAN: 'Dibatalkan' };
const WARNA_PENG = { DISETUJUI: 'HADIR', DITOLAK: 'ALPA' }; // memakai kelas warna yang sudah ada di absensi.css
const lencanaPeng = s => `<span class="st st-${esc(WARNA_PENG[s] || s)}">${esc(STATUS_PENG[s] || s)}</span>`;
const lencanaJenis = j => `<span class="st st-${esc(j)}">${esc(JENIS_LABEL[j] || j)}</span>`;
const ukuranTeks = b => (b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB');

/** Rentang tanggal pengajuan: "28 Nov 2026" (satu hari) atau "28 Nov 2026 - 30 Nov 2026" + jumlah hari. */
const rentang = p => {
  const a = String(p.tanggalMulai).slice(0, 10), b = String(p.tanggalSelesai || p.tanggalMulai).slice(0, 10);
  if (a === b) return { teks: fmtTanggal(p.tanggalMulai), hari: 1 };
  const n = Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000) + 1;
  return { teks: `${fmtTanggal(p.tanggalMulai)} &ndash; ${fmtTanggal(p.tanggalSelesai)}`, hari: n };
};
/** Satu tombol ringkas di tabel: nama berkas pertama (klik = pratinjau) + "+N". */
const lampiranRingkas = p => {
  if (!p.lampiran.length) return '<span class="text-gray-400">-</span>';
  const l = p.lampiran[0], lebih = p.lampiran.length - 1;
  return `<button type="button" class="btn" style="padding:4px 10px;font-size:12px;max-width:150px" data-peng="${p.id}" data-lamp="${l.id}" title="${esc(l.namaFile)}"><span class="ms" style="font-size:16px">${l.tipe === 'application/pdf' ? 'picture_as_pdf' : 'image'}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:84px">${esc(l.namaFile)}</span></button>${lebih ? ` <span class="text-xs text-gray-500">+${lebih}</span>` : ''}`;
};

/** Deretan tombol lampiran milik satu pengajuan (klik -> lihatLampiran lewat klikLampiran). */
const tombolLampiran = p => (p.lampiran || []).map(l => `<button type="button" class="btn" style="padding:4px 10px;font-size:13px" data-peng="${p.id}" data-lamp="${l.id}">
  <span class="ms" style="font-size:18px">${l.tipe === 'application/pdf' ? 'picture_as_pdf' : 'image'}</span>${esc(l.namaFile)} <span class="text-gray-400">(${ukuranTeks(l.ukuran)})</span></button>`).join('');

/** Pasang di handler klik: bila yang diklik tombol lampiran, buka pratinjau dan kembalikan true. cari(id) -> pengajuan. */
function klikLampiran(e, cari) {
  const b = e.target.closest('button[data-lamp]'); if (!b) return false;
  const p = cari(+b.dataset.peng), l = p && p.lampiran.find(x => x.id === +b.dataset.lamp);
  if (l) lihatLampiran(p.id, l);
  return true;
}
/** Lampiran dilindungi token, jadi diambil lewat fetch lalu ditampilkan sebagai blob (tidak bisa dibuka lewat tautan biasa). */
async function lihatLampiran(pengajuanId, l) {
  let blob;
  try { blob = await apiBlob(`/pengajuan/${pengajuanId}/lampiran/${l.id}`); } catch (e) { toast(errText(e)); return; }
  const u = URL.createObjectURL(blob), pdf = l.tipe === 'application/pdf';
  const d = dialogBaru(`<div class="p-4 grid gap-3"><div class="flex items-center justify-between gap-3"><b class="truncate">${esc(l.namaFile)}</b><button type="button" class="btn" data-x>Tutup</button></div>
    ${pdf ? `<iframe src="${u}" title="${esc(l.namaFile)}" style="width:100%;height:70vh;border:0;border-radius:8px;background:#f1f5f9"></iframe>`
      : `<img src="${u}" alt="${esc(l.namaFile)}" style="max-width:100%;max-height:70vh;margin:auto;object-fit:contain">`}
    <div class="flex justify-end"><button type="button" class="btn" data-u><span class="ms">download</span>Unduh</button></div></div>`, 860);
  d.querySelector('[data-x]').onclick = () => d.close();
  d.querySelector('[data-u]').onclick = () => unduhBlob(blob, l.namaFile);
  d.addEventListener('close', () => URL.revokeObjectURL(u));
}

/** Halaman persetujuan. admin=false: wali kelas (server hanya mengirim siswa kelas perwaliannya). admin=true: semua kelas. Wadah: <div id="peng">. */
function mulaiPersetujuan({ admin }) {
  const root = document.getElementById('peng'), user = getUser();
  if (!root || !user || !localStorage.getItem('token') || user.role !== (admin ? 'ADMIN' : 'GURU')) return;
  const $ = s => root.querySelector(s), LIMIT = 15;
  const TAB = [['', 'Semua'], ['MENUNGGU', 'Menunggu'], ['DISETUJUI', 'Disetujui'], ['DITOLAK', 'Ditolak'], ['DIBATALKAN', 'Dibatalkan']];
  let status = 'MENUNGGU', jenis = '', q = '', kelasId = '', page = 1, rows = [], zona = '', seq = 0, tanda = '', waktuCari = 0;

  document.head.insertAdjacentHTML('beforeend', '<style>.st-DIBATALKAN{background:#F1F5F9;color:#475569}.pr-r-w>td{background:#FFFAF0}.pr-r-ok>td{background:#F7FDF9}.pr-r-no>td{background:#FEF6F6}.pr-r-bt>td{background:#F8FAFC}.pr-ss{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px;margin-bottom:18px}.pr-sc{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fff;border-radius:18px;padding:16px 18px;border:1px solid #e2e8f0;border-bottom:4px solid var(--w);box-shadow:0 2px 12px -4px rgba(15,23,42,.1);text-align:left;font:inherit;color:inherit}button.pr-sc{cursor:pointer}button.pr-sc:hover{box-shadow:0 6px 18px -8px rgba(15,23,42,.25)}.pr-sc .lb{font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#475569}.pr-sc .n{font-size:30px;font-weight:800;line-height:1.15;color:#0f172a}.pr-sc .sb{font-size:11px;color:#94a3b8}.pr-sc .ik{flex:none;width:48px;height:48px;border-radius:14px;background:var(--w);color:#fff;display:grid;place-items:center}.pr-sc .ik .ms{font-size:26px}.pr-sc.on{outline:2px solid var(--w);outline-offset:2px}button.pr-sc{transition:transform .15s,box-shadow .15s}button.pr-sc:hover{transform:translateY(-1px)}.pr-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:16px}.pr-tab{display:inline-flex;gap:2px;padding:4px;background:#F1F5F9;border-radius:14px;max-width:100%;overflow-x:auto}.pr-tab button{border:0;background:transparent;padding:8px 14px;border-radius:10px;font:inherit;font-size:14px;font-weight:600;color:#475569;cursor:pointer;white-space:nowrap}.pr-tab button:hover{color:#0f172a}.pr-tab button.on{background:#16A34A;color:#fff;box-shadow:0 2px 6px -2px rgba(22,163,74,.6)}.pr-fl{display:flex;flex-wrap:wrap;gap:8px;margin-left:auto}.pr-bar .inp{height:42px}.pr-act{display:flex;gap:6px;align-items:center;white-space:nowrap}.pr-act .btn{height:38px}.pr-i{width:38px;padding:0;justify-content:center}.pr-i .ms{font-size:20px}.pr-ok{background:#F0FDF4;border-color:#86EFAC;color:#15803D}.pr-ok:hover{background:#16A34A;border-color:#16A34A;color:#fff}.pr-no{color:#DC2626}.pr-no:hover{background:#FEF2F2;border-color:#FCA5A5}.pr-lp{display:inline-flex;align-items:center;gap:8px;padding:4px 10px 4px 4px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;max-width:190px;font:inherit;cursor:pointer;text-align:left}.pr-lp:hover{border-color:#86EFAC;background:#F0FDF4}.pr-lp .th{width:38px;height:38px;border-radius:9px;background:#DBEAFE center/cover no-repeat;color:#1D4ED8;display:grid;place-items:center;flex:none}.pr-lp .th.pdf{background:#FEE2E2;color:#DC2626}.pr-lp .th.ok .ms{display:none}.pr-lp .tx{display:grid;min-width:0}.pr-lp .nm{font-size:12px;font-weight:600;color:#1f2937;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100px}.pr-lp .sz{font-size:11px;color:#94a3b8}.pr-lm{display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700;white-space:nowrap}.pr-lm .ms{font-size:15px}.lm-g{background:#F1F5F9;color:#475569}.lm-y{background:#FEF3C7;color:#B45309}.lm-r{background:#FEE2E2;color:#B91C1C}</style>');
  root.innerHTML = `
    <div id="rg" class="pr-ss"></div>
    <div class="pr-bar">
      <div class="pr-tab" id="tab">${TAB.map(([v, t]) => `<button type="button" class="${v === status ? 'on' : ''}" data-s="${v}">${t}</button>`).join('')}</div>
      <span class="pr-fl">
        <input id="cari" class="inp" style="width:190px;max-width:100%" type="search" placeholder="Cari nama atau NIS" aria-label="Cari nama atau NIS">
        <select id="jn" class="inp" style="width:130px" aria-label="Jenis"><option value="">Semua jenis</option><option value="IZIN">Izin</option><option value="SAKIT">Sakit</option></select>
        ${admin ? '<select id="kf" class="inp" style="width:170px" aria-label="Kelas"><option value="">Semua kelas</option></select>' : ''}
      </span>
    </div>
    <div id="pm" class="pr-m"></div>
    <div class="card overflow-x-auto pr-d"><table class="tbl"><thead id="th"></thead><tbody id="tb"><tr><td colspan="7" class="text-center text-gray-400 py-10">Memuat...</td></tr></tbody></table></div>
    <div id="pg" class="flex items-center justify-between mt-3 text-sm text-gray-500"></div>`;

  const cari = id => rows.find(x => x.id === id);
  const jam = iso => fmtJam(iso, zona);

  const thumb = new Map(); // "pengajuanId/lampiranId" -> object URL pratinjau kecil (lampiran dilindungi token, jadi lewat fetch)
  const lampiranThumb = p => {
    if (!p.lampiran.length) return '<span class="text-gray-400">-</span>';
    const l = p.lampiran[0], lebih = p.lampiran.length - 1, pdf = l.tipe === 'application/pdf';
    return `<button type="button" class="pr-lp" data-peng="${p.id}" data-lamp="${l.id}" title="${esc(l.namaFile)}"><span class="th ${pdf ? 'pdf' : ''}" ${pdf ? '' : `data-th="${p.id}/${l.id}"`}><span class="ms">${pdf ? 'picture_as_pdf' : 'image'}</span></span><span class="tx"><span class="nm">${esc(l.namaFile)}</span><span class="sz">${ukuranTeks(l.ukuran)}</span></span></button>${lebih ? ` <span class="text-xs text-gray-500">+${lebih}</span>` : ''}`;
  };
  function pasangThumb(kunci, url) { $('#tb').querySelectorAll(`[data-th="${kunci}"]`).forEach(e => { e.style.backgroundImage = `url(${url})`; e.classList.add('ok'); }); }
  async function muatThumb() {
    const antri = [...new Set([...$('#tb').querySelectorAll('[data-th]')].map(e => e.dataset.th))];
    antri.forEach(k => { if (thumb.get(k)) pasangThumb(k, thumb.get(k)); });
    const belum = antri.filter(k => !thumb.has(k));
    for (let i = 0; i < belum.length; i += 3) {
      await Promise.all(belum.slice(i, i + 3).map(async k => {
        thumb.set(k, null);
        try { const [pid, lid] = k.split('/'); const u = URL.createObjectURL(await apiBlob(`/pengajuan/${pid}/lampiran/${lid}`)); thumb.set(k, u); pasangThumb(k, u); } catch (e) { thumb.delete(k); }
      }));
    }
  }
  /** Lama pengajuan menunggu keputusan: makin lama makin merah. */
  function lamaMenunggu(p) {
    const jamN = Math.max(0, Math.floor((Date.now() - new Date(p.createdAt).getTime()) / 3600000)), hari = Math.floor(jamN / 24);
    const [teks, kelas, ik] = jamN < 1 ? ['Baru masuk', 'lm-g', 'schedule'] : jamN < 24 ? [`${jamN} jam`, 'lm-g', 'schedule'] : [`${hari} hari`, hari >= 3 ? 'lm-r' : 'lm-y', hari >= 3 ? 'warning' : 'schedule'];
    return `<span class="pr-lm ${kelas}" title="Diajukan ${esc(fmtTanggal(p.createdAt))} pukul ${esc(jam(p.createdAt))}"><span class="ms">${ik}</span>${teks}</span>`;
  }
  function tandaiKartu() { $('#rg').querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === status)); }

  function render(m) {
    const semua = status === '', tunggu = status === 'MENUNGGU', kolom = 7;
    $('#th').innerHTML = `<tr><th>Siswa</th><th>Jenis</th><th>Tanggal</th><th>Alasan</th><th>Lampiran</th>${tunggu ? '<th>Menunggu</th>' : '<th>Status</th>'}<th>Aksi</th></tr>`;
    const lebarAlasan = tunggu ? 300 : 240, AKSEN = { MENUNGGU: ['#F59E0B', 'pr-r-w'], DISETUJUI: ['#16A34A', 'pr-r-ok'], DITOLAK: ['#DC2626', 'pr-r-no'], DIBATALKAN: ['#94A3B8', 'pr-r-bt'] };
    $('#tb').innerHTML = rows.length ? rows.map(p => `<tr class="${(AKSEN[p.status] || [])[1] || ''}">
      <td style="min-width:150px;box-shadow:inset 4px 0 0 ${(AKSEN[p.status] || ['#94A3B8'])[0]}"><b>${esc(p.siswa.nama)}</b><br><span class="text-xs text-gray-500">${esc(p.siswa.nis)}${p.siswa.kelas ? ' &middot; ' + esc(p.siswa.kelas.nama) : ''}</span></td>
      <td>${lencanaJenis(p.jenis)}</td>
      <td class="whitespace-nowrap">${(() => { const g = rentang(p); return g.teks; })()}<br><span class="text-xs text-gray-500">${(() => { const g = rentang(p); return g.hari > 1 ? `<b style="color:#1D4ED8">${g.hari} hari</b> &middot; ` : ''; })()}diajukan ${jam(p.createdAt)}</span></td>
      <td><div style="max-width:${lebarAlasan}px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.35;cursor:pointer" data-t="${p.id}" title="${esc(p.alasan)}">${esc(p.alasan)}</div></td>
      <td class="whitespace-nowrap">${lampiranThumb(p)}</td>
      ${tunggu ? `<td>${lamaMenunggu(p)}</td>` : `<td>${lencanaPeng(p.status)}</td>`}
      <td><div class="pr-act">${p.status === 'MENUNGGU'
        ? `<button type="button" class="btn" data-t="${p.id}">Tinjau</button><button type="button" class="btn pr-i pr-no" data-q="tolak" data-id="${p.id}" title="Tolak" aria-label="Tolak"><span class="ms">close</span></button><button type="button" class="btn pr-i pr-ok" data-q="setujui" data-id="${p.id}" title="Setujui" aria-label="Setujui"><span class="ms">check</span></button>`
        : `<button type="button" class="btn" data-t="${p.id}">Lihat</button>`}</div></td></tr>`).join('')
      : (() => { const bersih = status === 'MENUNGGU' && !q && !jenis && !kelasId;
        return `<tr><td colspan="${kolom}" class="text-center py-12"><div style="width:56px;height:56px;border-radius:18px;background:${bersih ? '#F0FDF4' : '#F1F5F9'};color:${bersih ? '#15803D' : '#64748B'};display:grid;place-items:center;margin:0 auto 10px"><span class="ms" style="font-size:30px">${bersih ? 'task_alt' : 'search_off'}</span></div>
          <p class="font-extrabold">${bersih ? 'Semua pengajuan sudah diproses' : 'Tidak ada pengajuan yang cocok'}</p>
          <p class="text-sm text-gray-500 mt-1">${bersih ? 'Tidak ada pengajuan izin atau sakit yang menunggu keputusan.' : 'Coba ubah kata kunci, jenis, atau tab status.'}</p></td></tr>`; })();
    // Tampilan HP: satu kartu per pengajuan (tabel disembunyikan lewat mobile.css)
    $('#pm').innerHTML = rows.length ? rows.map(p => {
      const g = rentang(p), tg = p.status === 'MENUNGGU', l0 = p.lampiran[0];
      const ini = p.siswa.nama.split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase();
      return `<article class="pk ${tg ? 'w' : p.status === 'DISETUJUI' ? 's-ok' : p.status === 'DITOLAK' ? 's-no' : 's-bt'}"><div class="pk-h"><span class="pk-av">${esc(ini)}</span><div class="pk-n"><b>${esc(p.siswa.nama)}</b><small>${esc(p.siswa.nis)}${p.siswa.kelas ? ' &middot; ' + esc(p.siswa.kelas.nama) : ''}</small></div>${lencanaJenis(p.jenis)}</div>
        <p class="pk-a" data-t="${p.id}">${esc(p.alasan)}</p>
        <div class="pk-m"><span><span class="ms">event</span>${g.teks}${g.hari > 1 ? ` &middot; <b>${g.hari} hari</b>` : ''}</span><span><span class="ms">schedule</span>diajukan ${jam(p.createdAt)}</span>${l0 ? `<button type="button" data-peng="${p.id}" data-lamp="${l0.id}"><span class="ms">attach_file</span>${p.lampiran.length} lampiran</button>` : ''}${tg ? lamaMenunggu(p) : lencanaPeng(p.status)}</div>
        <div class="pk-x">${tg ? `<button type="button" class="btn" data-t="${p.id}">Tinjau</button><button type="button" class="btn pk-no" data-q="tolak" data-id="${p.id}">Tolak</button><button type="button" class="btn pk-ok" data-q="setujui" data-id="${p.id}">Setujui</button>` : `<button type="button" class="btn" data-t="${p.id}">Lihat detail</button>`}</div></article>`;
    }).join('') : `<div class="pk-kosong"><span class="ms">${status === 'MENUNGGU' && !q && !jenis && !kelasId ? 'task_alt' : 'search_off'}</span><p><b>${status === 'MENUNGGU' && !q && !jenis && !kelasId ? 'Semua pengajuan sudah diproses' : 'Tidak ada pengajuan yang cocok'}</b></p><p>${status === 'MENUNGGU' && !q && !jenis && !kelasId ? 'Tidak ada izin atau sakit yang menunggu.' : 'Coba ubah kata kunci atau tab status.'}</p></div>`;
    const last = Math.max(1, m.totalPages);
    $('#pg').innerHTML = `<span>${m.total} pengajuan &middot; halaman ${m.page} dari ${last}</span><span class="flex gap-2"><button type="button" class="btn" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Sebelumnya</button><button type="button" class="btn" data-p="${page + 1}" ${page >= last ? 'disabled' : ''}>Berikutnya</button></span>`;
    muatThumb();
  }

  /** diam=true: pembaruan otomatis di latar belakang (tidak menggambar ulang bila data sama, tidak menampilkan galat). */
  async function muat(diam) {
    const ini = ++seq, qs = new URLSearchParams({ page, limit: LIMIT });
    if (status) qs.set('status', status); if (jenis) qs.set('jenis', jenis); if (q) qs.set('q', q); if (kelasId) qs.set('kelasId', kelasId);
    try {
      const r = await api('/pengajuan?' + qs); if (ini !== seq) return;
      if (!r.data.length && page > 1) { page = Math.max(1, r.meta.totalPages); return muat(diam); }
      const t = JSON.stringify(r); if (diam && t === tanda) return;
      tanda = t; rows = r.data; render(r.meta);
    } catch (e) { if (!diam && ini === seq) $('#tb').innerHTML = `<tr><td colspan="6" class="text-center text-red-600 py-10">${esc(errText(e))}</td></tr>`; }
  }
  const dariAwal = () => { page = 1; tanda = ''; muat(); };

  /* ---------- kartu ringkasan ---------- */
  async function muatRingkasan() {
    try {
      const [mu, se, to, hi] = await Promise.all(['MENUNGGU', 'DISETUJUI', 'DITOLAK'].map(x => api(`/pengajuan?status=${x}&limit=1`)).concat(api('/pengajuan?status=DISETUJUI&limit=100')));
      const hariIni = new Intl.DateTimeFormat('en-CA', zona ? { timeZone: zona } : undefined).format(new Date());
      const ini = hi.data.filter(p => String(p.tanggalMulai).slice(0, 10) <= hariIni && String(p.tanggalSelesai || p.tanggalMulai).slice(0, 10) >= hariIni);
      const sk = ini.filter(p => p.jenis === 'SAKIT').length;
      const kartu = (lb, n, sub, ik, w, tab) => `<${tab ? 'button type="button" data-tab="' + tab + '" title="Tampilkan pengajuan ' + STATUS_PENG[tab].toLowerCase() + '"' : 'div'} class="pr-sc" style="--w:${w}"><div><div class="lb">${lb}</div><div class="n">${n}</div><div class="sb">${sub}</div></div><div class="ik"><span class="ms">${ik}</span></div></${tab ? 'button' : 'div'}>`;
      $('#rg').innerHTML = kartu('Perlu diproses', mu.meta.total, 'menunggu keputusan', 'hourglass_top', mu.meta.total ? '#F59E0B' : '#94A3B8', 'MENUNGGU')
        + kartu('Disetujui', se.meta.total, 'seluruh riwayat', 'check_circle', '#16A34A', 'DISETUJUI')
        + kartu('Ditolak', to.meta.total, 'seluruh riwayat', 'cancel', '#EF4444', 'DITOLAK')
        + kartu('Tidak masuk hari ini', ini.length, ini.length ? `${sk} sakit &middot; ${ini.length - sk} izin (disetujui)` : 'tidak ada yang izin/sakit', 'medical_services', '#8B5CF6');
      tandaiKartu();
    } catch (e) { /* kartu opsional: abaikan galat */ }
  }
  $('#rg').onclick = e => { const b = e.target.closest('button[data-tab]'); if (b) { const t = $('#tab').querySelector(`button[data-s="${b.dataset.tab}"]`); if (t) t.click(); } };

  /* ---------- setujui / tolak cepat dari tabel (pengajuan tanpa lampiran) ---------- */
  function cepat(p, aksi) {
    const setuju = aksi === 'setujui', g = rentang(p);
    const dlg = dialogBaru(`<form class="p-6 grid gap-3">
      <h2 class="text-lg font-extrabold">${setuju ? 'Setujui' : 'Tolak'} pengajuan ${esc((JENIS_LABEL[p.jenis] || p.jenis).toLowerCase())}?</h2>
      <p class="text-sm"><b>${esc(p.siswa.nama)}</b> &middot; NIS ${esc(p.siswa.nis)}${p.siswa.kelas ? ' &middot; ' + esc(p.siswa.kelas.nama) : ''}</p>
      <p class="text-sm text-gray-500">${g.teks}${g.hari > 1 ? ` (${g.hari} hari)` : ''}</p>
      <p class="text-sm whitespace-pre-wrap break-words bg-gray-50 rounded-xl p-3" style="max-height:30vh;overflow:auto">${esc(p.alasan)}</p>
      ${p.lampiran.length ? `<div><p class="text-xs font-bold uppercase text-gray-400 mb-1">Lampiran (periksa dulu sebelum memutuskan)</p><div class="flex flex-wrap gap-2">${tombolLampiran(p)}</div></div>` : ''}
      <label class="text-sm font-semibold">Catatan untuk siswa (opsional)<textarea name="catatan" class="inp mt-1" rows="2" maxlength="500"></textarea></label>
      <p class="er text-sm text-red-600 hidden"></p>
      <div class="flex justify-end gap-2"><button type="button" class="btn" data-b>Batal</button><button type="submit" class="btn ${setuju ? 'btn-p' : 'btn-d'}">${setuju ? 'Ya, setujui' : 'Ya, tolak'}</button></div></form>`, 520);
    dlg.querySelector('[data-b]').onclick = () => dlg.close();
    dlg.addEventListener('click', e => klikLampiran(e, () => p));
    dlg.querySelector('form').onsubmit = async ev => {
      ev.preventDefault();
      const f = ev.target, er = f.querySelector('.er'), tombol = f.querySelectorAll('button');
      tombol.forEach(x => x.disabled = true); er.classList.add('hidden');
      try {
        const r = await api(`/pengajuan/${p.id}/${aksi}`, { method: 'POST', body: { catatan: f.catatan.value.trim() || undefined } });
        dlg.close();
        if (setuju) { const k = r.kehadiran || {}, n = (k.dibuat || 0) + (k.dikoreksi || 0); toast(n ? `Disetujui. ${n} catatan kehadiran diperbarui.` : 'Disetujui. Catatan kehadiran terisi otomatis saat sesi dibuka.'); } else toast('Pengajuan ditolak');
      } catch (x) {
        if (x.status !== 409) { tombol.forEach(y => y.disabled = false); er.textContent = errText(x); er.classList.remove('hidden'); return; }
        dlg.close(); toast(errText(x)); // sudah diproses / dibatalkan siswa: cukup segarkan daftar
      }
      tanda = ''; muat(); muatRingkasan();
    };
  }

  function tinjau(id) {
    const p = cari(id); if (!p) return;
    const menunggu = p.status === 'MENUNGGU';
    const dlg = dialogBaru(`<form class="p-6 grid gap-4">
      <div class="flex items-start justify-between gap-3"><h2 class="text-lg font-extrabold">Pengajuan ${esc((JENIS_LABEL[p.jenis] || p.jenis).toLowerCase())}</h2>${lencanaPeng(p.status)}</div>
      <div class="text-sm grid gap-1"><p><b>${esc(p.siswa.nama)}</b> &middot; NIS ${esc(p.siswa.nis)}${p.siswa.kelas ? ' &middot; ' + esc(p.siswa.kelas.nama) : ''}</p>
        <p class="text-gray-500">Untuk tanggal ${(() => { const g = rentang(p); return g.teks + (g.hari > 1 ? ` (${g.hari} hari)` : ''); })()} &middot; diajukan pukul ${jam(p.createdAt)}</p></div>
      <div><p class="text-xs font-bold uppercase text-gray-400 mb-1">Alasan</p><p class="text-sm whitespace-pre-wrap break-words bg-gray-50 rounded-xl p-3" style="max-height:30vh;overflow:auto">${esc(p.alasan)}</p></div>
      <div><p class="text-xs font-bold uppercase text-gray-400 mb-1">Lampiran</p>${p.lampiran.length ? `<div class="flex flex-wrap gap-2" id="lm">${tombolLampiran(p)}</div>` : '<p class="text-sm text-gray-400">Tidak ada lampiran.</p>'}</div>
      ${menunggu ? `<label class="text-sm font-semibold">Catatan untuk siswa (opsional)<textarea name="catatan" class="inp mt-1" rows="3" maxlength="500" placeholder="Contoh: semoga lekas sembuh"></textarea></label>
        <p class="text-xs text-gray-500">Bila disetujui, siswa dicatat Izin/Sakit pada semua sesi mapel hari itu dan tidak dihitung Alpa.</p>
        <p class="er text-sm text-red-600 hidden"></p>
        <div class="flex flex-wrap justify-end gap-2"><button type="button" class="btn" data-b>Tutup</button><button type="button" class="btn btn-d" data-a="tolak">Tolak</button><button type="button" class="btn btn-p" data-a="setujui">Setujui</button></div>`
      : `<div class="text-sm bg-gray-50 rounded-xl p-3 grid gap-1">${p.diprosesOleh ? `<p>Diproses oleh <b>${esc(p.diprosesOleh)}</b>${p.diprosesPada ? ' pukul ' + jam(p.diprosesPada) : ''}</p>` : '<p class="text-gray-500">Dibatalkan oleh siswa.</p>'}
        ${p.catatanProses ? `<p class="whitespace-pre-wrap break-words">Catatan: ${esc(p.catatanProses)}</p>` : ''}</div>
        <div class="flex justify-end"><button type="button" class="btn" data-b>Tutup</button></div>`}
    </form>`, 560);
    dlg.querySelector('[data-b]').onclick = () => dlg.close();
    dlg.addEventListener('click', e => klikLampiran(e, () => p));
    dlg.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
      const aksi = b.dataset.a, f = dlg.querySelector('form'), er = f.querySelector('.er'), tombol = f.querySelectorAll('button');
      tombol.forEach(x => x.disabled = true); er.classList.add('hidden');
      try {
        const r = await api(`/pengajuan/${p.id}/${aksi}`, { method: 'POST', body: { catatan: f.catatan.value.trim() || undefined } });
        dlg.close();
        if (aksi === 'setujui') { const k = r.kehadiran || {}, n = (k.dibuat || 0) + (k.dikoreksi || 0); toast(n ? `Disetujui. ${n} catatan kehadiran diperbarui.` : 'Disetujui. Catatan kehadiran terisi otomatis saat sesi dibuka.'); }
        else toast('Pengajuan ditolak');
        tanda = ''; muat(); muatRingkasan();
      } catch (x) {
        tombol.forEach(y => y.disabled = false); er.textContent = errText(x); er.classList.remove('hidden');
        if (x.status === 409) { tanda = ''; muat(); } // sudah diproses / dibatalkan siswa: segarkan daftar di belakang
      }
    });
  }

  $('#tab').onclick = e => { const b = e.target.closest('button[data-s]'); if (!b) return; status = b.dataset.s; $('#tab').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); tandaiKartu(); dariAwal(); };
  $('#jn').onchange = e => { jenis = e.target.value; dariAwal(); };
  $('#cari').oninput = e => { clearTimeout(waktuCari); waktuCari = setTimeout(() => { q = e.target.value.trim(); dariAwal(); }, 350); };
  if (admin) $('#kf').onchange = e => { kelasId = e.target.value; dariAwal(); };
  $('#pg').onclick = e => { const b = e.target.closest('button[data-p]'); if (b && !b.disabled) { page = +b.dataset.p; tanda = ''; muat(); } };
  $('#pm').onclick = e => $('#tb').onclick(e);
  $('#tb').onclick = e => {
    if (klikLampiran(e, cari)) return;
    const q = e.target.closest('button[data-q]'); if (q) { const p = cari(+q.dataset.id); if (p) cepat(p, q.dataset.q); return; }
    const b = e.target.closest('[data-t]'); if (b) tinjau(+b.dataset.t);
  };

  (async () => {
    api('/pengaturan').then(p => { zona = p.zonaWaktu || ''; tanda = ''; muat(true); muatRingkasan(); }).catch(() => muatRingkasan());
    if (admin) { try { const k = await api('/kelas?limit=100'); $('#kf').insertAdjacentHTML('beforeend', k.data.map(x => `<option value="${x.id}">${esc(x.nama)}</option>`).join('')); } catch (e) {} }
    muat();
    setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]')) { muat(true); muatRingkasan(); } }, 30000);
  })();
}