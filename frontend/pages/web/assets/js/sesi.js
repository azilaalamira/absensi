/* Pengelola sesi absensi per mata pelajaran: daftar jadwal hari ini, buka/tutup sesi, QR dinamis, pantau siswa, koreksi manual.
   Dipakai oleh guru/sesi.html dan admin/qr.html. Wadah: <div id="sesi">. Butuh api.js, ui.js, absensi.js, layout.js (dimuat lebih dulu). */
async function mulaiSesi({ admin = false } = {}) {
  const root = document.getElementById('sesi');
  if (!root || !localStorage.getItem('token')) return;
  let zona = 'Asia/Jakarta', jadwal = [], libur = null, tanggal = '', kelasFilter = '', saring = 'semua', filterJd = '', cariJd = '';
  let sesiId = null, d = null, kodeKini = null, tPoll = null, tQr = null, sibuk = false, bacaSaja = false;
  // Sesi guru lain di kelas perwalian: kartu bernuansa biru dan hanya memantau (server tetap menolak buka/tutup/QR selain pengampu atau admin).
  document.head.insertAdjacentHTML('beforeend', '<style>.jd.pantau{background:#EFF6FF;border:1px dashed #60A5FA}.jd.pantau.aktif{border-color:#16A34A}.bagian-h{display:flex;align-items:center;gap:8px;font-size:17px;font-weight:800;margin:4px 0 4px}.bagian-p{font-size:13px;color:#64748B;margin-bottom:10px}.chip-pantau{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:800;color:#1D4ED8;background:#DBEAFE;border-radius:999px;padding:2px 10px}.sx-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}.sx-fl{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.sx-cari{position:relative}.sx-cari .ms{position:absolute;left:11px;top:50%;transform:translateY(-50%);font-size:20px;color:#9ca3af;pointer-events:none}.sx-cari .inp{padding-left:38px;width:210px;max-width:100%}.sx-fl .inp,.sx-fl .btn{height:42px}.sx-ks{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:18px}@media(max-width:900px){.sx-ks{grid-template-columns:repeat(2,minmax(0,1fr))}}.sx-sc{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fff;border:0;border-radius:18px;padding:14px 16px;border-bottom:4px solid var(--w);box-shadow:0 2px 12px -4px rgba(15,23,42,.14);text-align:left;font:inherit;cursor:pointer;transition:transform .15s,box-shadow .15s;width:100%}.sx-sc:hover{transform:translateY(-1px);box-shadow:0 8px 20px -8px rgba(15,23,42,.25)}.sx-sc.on{outline:2px solid var(--w);outline-offset:2px}.sx-sc .lb{font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#475569}.sx-sc .n{font-size:28px;font-weight:800;line-height:1.1;color:#0f172a}.sx-sc .sb{font-size:11px;color:#94a3b8}.sx-sc .ik{flex:none;width:46px;height:46px;border-radius:13px;background:var(--w);color:#fff;display:grid;place-items:center}.sx-sc .ik .ms{font-size:25px}.sx-fi.hidden,.sx-ks.hidden,.btn.hidden{display:none}.sx-fi{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;color:#475569;margin:-4px 0 14px}.sx-fi button{border:0;background:none;color:#15803D;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:0}.sx-g{scroll-margin-top:16px;display:flex;align-items:center;gap:10px;margin:18px 0 10px}.sx-g:first-child{margin-top:0}.sx-jam{font-size:16px;font-weight:800;color:#0f172a}.sx-n{font-size:12px;font-weight:600;color:#64748b}.sx-g::after{content:"";flex:1;height:1px;background:#e2e8f0}.sx-now{font-size:11px;font-weight:800;color:#15803D;background:#DCFCE7;padding:2px 9px;border-radius:999px}.jd.f-berlangsung{background:#F0FDF4;border:2px solid #16A34A}.jd.f-sekarang{border:2px solid #60A5FA}.jd.f-terlewat{border-color:#FDBA74}.jd.f-selesai{background:#F8FAFC}.sx-pr{display:grid;gap:5px}.sx-pr .tx{display:flex;justify-content:space-between;gap:8px;font-size:12px;color:#475569;font-weight:600}.sx-pr .bar{height:7px;border-radius:99px;background:#E2E8F0;overflow:hidden}.sx-pr .bar i{display:block;height:100%;background:#16A34A;border-radius:99px}.sx-pr .ket{font-size:11px;color:#64748b}</style>');
  const $ = s => root.querySelector(s);

  root.innerHTML = `
    <div id="bar" class="sx-bar">
      <div><p id="tgl" class="font-bold"></p><p class="text-sm text-gray-500">Pilih jadwal lalu buka sesi. QR berganti otomatis tiap 30 detik.</p></div>
      <div class="sx-fl"><div class="sx-cari"><span class="ms">search</span><input id="cj" class="inp" type="search" placeholder="Cari mapel, guru, atau kelas" aria-label="Cari jadwal"></div>${admin ? '<select id="kf" class="inp" style="width:160px"><option value="">Semua kelas</option></select>' : ''}
        <button id="kn" class="btn hidden" title="Gulir ke jam pelajaran yang sedang berjalan"><span class="ms">my_location</span>Ke sekarang</button>
        <button id="rf" class="btn" title="Muat ulang jadwal" aria-label="Muat ulang jadwal" style="width:42px;padding:0;justify-content:center"><span class="ms">refresh</span></button></div>
    </div>
    <div id="ks" class="sx-ks hidden"></div>
    <div id="fi" class="sx-fi hidden"></div>
    <div id="libur" class="hidden card p-4 mb-4 bg-yellow-50 border-yellow-200 text-yellow-800 font-semibold"></div>
    <div id="jd" class="mb-6"></div>
    <section id="pn" class="hidden grid gap-4 lg:grid-cols-[minmax(0,380px)_1fr] items-start">
      <div id="kiri" class="grid gap-3">
        <div id="qb" class="qrbox"><img id="qi" alt="QR absensi" hidden><div id="qs" class="spin"></div><div id="qk" class="kode" hidden></div>
          <p id="qt" class="text-sm text-gray-500 text-center">Memuat QR...</p></div>
        <div class="flex flex-wrap gap-2 justify-center"><button id="fs" class="btn"><span class="ms">fullscreen</span>Layar penuh (proyektor)</button></div>
      </div>
      <div class="card p-4 grid gap-3">
        <div class="flex flex-wrap items-start justify-between gap-3"><div id="inf"></div>
          <div class="flex flex-wrap gap-2"><button id="bt" class="btn" title="Hanya bisa selama belum ada siswa yang absen"><span class="ms">undo</span>Batalkan sesi</button>
          <button id="tp" class="btn btn-d"><span class="ms">stop_circle</span>Tutup sesi</button></div></div>
        <div id="ct" class="flex flex-wrap gap-2"></div>
        <div class="flex flex-wrap gap-2 text-sm" id="fl"></div>
        <div class="overflow-x-auto"><table class="tbl"><thead><tr><th>Nama</th><th>Status</th><th>Waktu</th><th>Sumber</th><th style="width:1%">Aksi</th></tr></thead><tbody id="tb"></tbody></table></div>
      </div>
    </section>`;

  const galat = e => toast(errText(e));
  const jamZ = iso => fmtJam(iso, zona);

  /* ---------- daftar jadwal hari ini ---------- */
  async function muatJadwal() {
    try {
      let r, milik = null;
      if (admin) r = await api('/sesi/hari-ini' + (kelasFilter ? `?kelasId=${kelasFilter}` : ''));
      else {
        const [a, b] = await Promise.all([api('/sesi/hari-ini'), api('/sesi/hari-ini?kelasWali=1').catch(() => ({ data: [] }))]);
        r = a; milik = new Set(a.data.map(x => x.jadwalId));
        const ada = new Set(a.data.map(x => x.jadwalId));
        r = { ...a, data: [...a.data, ...b.data.filter(x => !ada.has(x.jadwalId))].sort((x, y) => x.jamMulai.localeCompare(y.jamMulai)) };
      }
      tanggal = r.tanggal; libur = r.hariLibur;
      jadwal = r.data.map(x => ({ ...x, milik: admin || milik.has(x.jadwalId) }));
      gambarJadwal();
    } catch (e) { $('#jd').innerHTML = `<p class="text-red-600">${esc(errText(e))}</p>`; }
  }
  /* ---------- tampilan saat tidak ada jadwal (hari libur / hari tanpa jadwal mengajar) ---------- */
  let minggu = null;
  const HARI_N = ['MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'];
  function kosongHtml() {
    const judul = libur ? 'Hari Libur' : 'Tidak Ada Jadwal Mengajar Hari Ini';
    const isi = libur ? esc(libur) + '. Tidak ada sesi absensi hari ini.' : 'Sesi absensi hanya bisa dibuka pada hari sesuai jadwal mengajar Anda.';
    return `<div class="card p-8 text-center" style="border-radius:24px"><div style="width:60px;height:60px;border-radius:18px;background:#F0FDF4;color:#15803D;display:grid;place-items:center;margin:0 auto 12px"><span class="ms" style="font-size:32px">${libur ? 'beach_access' : 'event_available'}</span></div>
      <p class="text-lg font-extrabold">${judul}</p><p class="text-sm text-gray-500 mt-1" style="max-width:460px;margin:4px auto 0">${isi}</p>
      <div id="bk" class="mt-5"></div>
      ${admin ? '' : '<div class="flex flex-wrap justify-center gap-2 mt-5"><a class="btn btn-p" href="jadwal.html" style="text-decoration:none"><span class="ms">calendar_month</span>Lihat Jadwal Mingguan</a><a class="btn" href="rekap-kelas.html" style="text-decoration:none"><span class="ms">table_chart</span>Rekap Kehadiran</a></div>'}</div>`;
  }
  async function isiBerikutnya() {
    try { if (!minggu) minggu = (await api('/sesi/jadwal-minggu')).data; } catch { return; }
    const el = $('#bk'); if (!el || !minggu.length || !tanggal) return;
    const urut = (a, b) => a.jamMulai.localeCompare(b.jamMulai), dasar = new Date(tanggal + 'T00:00:00Z');
    for (let i = 1; i <= 7; i++) {
      const t = new Date(dasar.getTime() + i * 86400000), h = HARI_N[t.getUTCDay()], isi = minggu.filter(x => x.hari === h).sort(urut);
      if (!isi.length) continue;
      const x = isi[0], tgl = t.toISOString().slice(0, 10), ket = i === 1 ? 'Besok' : i + ' hari lagi';
      el.innerHTML = `<div style="max-width:520px;margin:0 auto;text-align:left;background:#EFF6FF;border:1.5px solid #93C5FD;border-radius:18px;padding:14px 18px">
          <p style="font-size:11px;font-weight:800;letter-spacing:.08em;color:#1D4ED8;text-transform:uppercase">Jadwal mengajar berikutnya &middot; ${ket}</p>
          <p class="font-extrabold" style="font-size:17px;color:#1E3A8A;margin-top:2px">${esc(x.mapel)} &middot; ${esc(x.kelas)}</p>
          <p class="text-sm" style="color:#1E40AF">${esc(fmtHariPanjang(tgl))}, ${esc(x.jamMulai)}-${esc(x.jamSelesai)}${x.ruang ? ' &middot; ' + esc(x.ruang) : ''}${isi.length > 1 ? ' &middot; ' + isi.length + ' sesi hari itu' : ''}</p></div>`;
      return;
    }
  }
  function gambarJadwal() {
    $('#tgl').textContent = tanggal ? fmtHariPanjang(tanggal) : '';
    $('#libur').classList.toggle('hidden', !libur); if (libur) $('#libur').textContent = `Tidak ada pelajaran hari ini: ${libur}`;
    const sekarang = new Intl.DateTimeFormat('en-GB', { timeZone: zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
    const fase = j => { const s = j.sesi; if (s) return s.aktif ? 'berlangsung' : 'selesai'; return sekarang >= j.jamSelesai ? 'terlewat' : sekarang >= j.jamMulai ? 'sekarang' : 'nanti'; };
    const FASE_CHIP = {
      berlangsung: '<span class="st st-DIBUKA">Berlangsung</span>', selesai: '<span class="st">Selesai</span>', nanti: '<span class="st">Belum dibuka</span>',
      sekarang: '<span class="st" style="background:#DBEAFE;color:#1D4ED8" title="Jam pelajaran ini sedang berjalan">Jam ini</span>',
      terlewat: '<span class="st" style="background:#FFEDD5;color:#C2410C" title="Jam pelajaran sudah lewat dan sesi belum dibuka"><span class="ms" style="font-size:14px">schedule</span>Terlewat</span>' };
    // ---- kartu ringkasan (bisa diklik untuk menyaring) ----
    const fj = jadwal.map(fase), hit = k => fj.filter(x => k === 'belum' ? ['nanti', 'sekarang', 'terlewat'].includes(x) : x === k).length, lewat = fj.filter(x => x === 'terlewat').length;
    const sc = (k, lb, n, sb, ik, w) => `<button type="button" class="sx-sc ${filterJd === k ? 'on' : ''}" data-fj="${k}" style="--w:${w}"><div><div class="lb">${lb}</div><div class="n">${n}</div><div class="sb">${sb}</div></div><div class="ik"><span class="ms">${ik}</span></div></button>`;
    $('#ks').innerHTML = sc('', 'Jadwal hari ini', jadwal.length, 'semua sesi', 'calendar_view_day', '#16A34A') + sc('berlangsung', 'Berlangsung', hit('berlangsung'), 'sesi sedang dibuka', 'play_circle', '#2563EB')
      + sc('belum', 'Belum dibuka', hit('belum'), lewat ? `${lewat} sudah terlewat` : 'menunggu dibuka', 'pending_actions', lewat ? '#F59E0B' : '#94A3B8') + sc('selesai', 'Selesai', hit('selesai'), 'sesi ditutup', 'task_alt', '#8B5CF6');
    $('#ks').classList.toggle('hidden', !jadwal.length);
    const kartu = j => {
      const s = j.sesi, f = fase(j), r = j.ringkasan, nama = `<p class="font-bold">${esc(j.mapel.nama)}</p><p class="text-sm text-gray-500">${esc(j.kelas.nama)}${j.ruang ? ' &middot; ' + esc(j.ruang) : ''}${admin || !j.milik ? '<br>' + esc(j.guru.nama) : ''}</p>`;
      let prog = '';
      if (s && r && r.total) {
        const h = r.hadir + r.terlambat, pct = Math.round(h / r.total * 100);
        const sisa = f === 'berlangsung' && s.berakhirPada ? Math.max(0, Math.round((new Date(s.berakhirPada).getTime() - Date.now()) / 60000)) : null;
        prog = `<div class="sx-pr"><div class="tx"><span>Hadir ${h}/${r.total}</span><span>${pct}%</span></div><div class="bar"><i style="width:${pct}%"></i></div>
          <div class="ket">${f === 'berlangsung' ? `${r.izin + r.sakit ? `${r.izin + r.sakit} izin/sakit &middot; ` : ''}${sisa !== null ? (sisa > 0 ? `sisa ${sisa} menit` : 'segera ditutup') + ' &middot; ' : ''}tutup otomatis ${s.berakhirPada ? jamZ(s.berakhirPada) : ''}` : `${r.terlambat ? r.terlambat + ' terlambat &middot; ' : ''}${r.izin + r.sakit ? r.izin + ' izin, ' + r.sakit + ' sakit &middot; ' : ''}${r.alpa} alpa`}</div></div>`;
      }
      if (!j.milik) return `<div class="jd pantau f-${f} ${s?.aktif ? 'aktif' : ''}"><div class="flex items-start justify-between gap-2"><div>${nama}</div>${FASE_CHIP[f]}</div>${prog}
        <div class="flex flex-wrap items-center gap-2"><span class="chip-pantau"><span class="ms" style="font-size:14px">visibility</span>Hanya memantau</span>
        ${s ? `<button class="btn" data-lihat="${s.id}"><span class="ms">fact_check</span>Lihat kehadiran</button>` : '<span class="text-xs text-gray-500">Menunggu guru pengajar membuka sesi</span>'}</div></div>`;
      const tombol = s ? `<button class="btn ${s.aktif ? 'btn-p' : ''}" data-lihat="${s.id}"><span class="ms">${s.aktif ? 'qr_code_2' : 'fact_check'}</span>${s.aktif ? 'Kelola sesi' : 'Lihat kehadiran'}</button>`
        : `<button class="btn btn-p" data-buka="${j.jadwalId}"><span class="ms">play_circle</span>Buka sesi</button>`;
      return `<div class="jd f-${f}"><div class="flex items-start justify-between gap-2"><div style="min-width:0">${nama}</div>${FASE_CHIP[f]}</div>${prog}<div>${tombol}</div></div>`;
    };
    // ---- saring + kelompokkan per jam pelajaran ----
    const kt = cariJd.toLowerCase(), cocok = (j, i) => (!filterJd || (filterJd === 'belum' ? ['nanti', 'sekarang', 'terlewat'].includes(fj[i]) : fj[i] === filterJd))
      && (!kt || [j.mapel.nama, j.guru.nama, j.kelas.nama, j.ruang || ''].some(x => x.toLowerCase().includes(kt)));
    const tampil = jadwal.filter((j, i) => cocok(j, i));
    const kelompok = daftar => {
      if (!daftar.length) return '<p class="text-gray-500 py-6 text-center">Tidak ada jadwal yang cocok dengan pencarian atau filter ini.</p>';
      const peta = new Map(); daftar.forEach(j => { const k = `${j.jamMulai}|${j.jamSelesai}`; (peta.get(k) || peta.set(k, []).get(k)).push(j); });
      return [...peta.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, isi]) => { const [m, s] = k.split('|'), kini = sekarang >= m && sekarang < s;
        return `<div class="sx-g"><span class="sx-jam">${esc(m)} &ndash; ${esc(s)}</span><span class="sx-n">${isi.length} kelas</span>${kini ? '<span class="sx-now">Sekarang</span>' : ''}</div>
          <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">${isi.map(kartu).join('')}</div>`; }).join('');
    };
    const milikSaya = tampil.filter(j => j.milik), pantau = tampil.filter(j => !j.milik);
    const aktifFilter = !!(filterJd || kt);
    $('#fi').classList.toggle('hidden', !aktifFilter || !jadwal.length);
    if (aktifFilter) $('#fi').innerHTML = `<span class="ms" style="font-size:18px;color:#15803D">filter_alt</span><span>Menampilkan <b>${tampil.length}</b> dari ${jadwal.length} jadwal</span><button type="button" id="rs">Reset filter</button>`;
    $('#kn').classList.toggle('hidden', !jadwal.some(j => sekarang >= j.jamMulai && sekarang < j.jamSelesai));
    if (!jadwal.length) { $('#libur').classList.add('hidden'); $('#jd').innerHTML = kosongHtml(); if (!admin) isiBerikutnya(); return; }
    if (!jadwal.some(j => !j.milik)) { $('#jd').innerHTML = kelompok(milikSaya); return; }
    const kelasWali = [...new Set(jadwal.filter(j => !j.milik).map(j => j.kelas.nama))].join(', ');
    $('#jd').innerHTML = `<h2 class="bagian-h"><span class="ms" style="color:#16A34A">co_present</span>Sesi yang saya ajar</h2><p class="bagian-p">Jadwal mengajar Anda. Hanya di sini Anda bisa membuka sesi, menampilkan QR, dan menutup sesi.</p>
      ${milikSaya.length ? kelompok(milikSaya) : '<p class="text-gray-500 mb-2">Tidak ada jadwal mengajar Anda yang cocok.</p>'}
      <h2 class="bagian-h" style="margin-top:28px"><span class="ms" style="color:#2563EB">visibility</span>Kelas perwalian ${esc(kelasWali)} (hanya memantau)</h2>
      <p class="bagian-p">Anda wali kelas ini. Sesi di bawah diampu guru lain, jadi Anda hanya melihat apakah sesinya sudah dibuka dan siapa yang sudah absen.</p>${pantau.length ? kelompok(pantau) : '<p class="text-gray-500">Tidak ada jadwal yang cocok.</p>'}`;
  }

  /* ---------- buka / pilih sesi ---------- */
  async function buka(jadwalId) {
    if (sibuk) return; sibuk = true;
    try { const s = await api('/sesi/buka', { method: 'POST', body: { jadwalId } }); await pilih(s.id); muatJadwal(); }
    catch (e) { galat(e); } finally { sibuk = false; }
  }
  async function pilih(id) {
    sesiId = id; kodeKini = null; saring = 'semua';
    const item = jadwal.find(x => x.sesi && x.sesi.id === id); bacaSaja = !!item && !item.milik;
    $('#kiri').hidden = bacaSaja; $('#pn').style.gridTemplateColumns = bacaSaja ? 'minmax(0,1fr)' : '';
    clearTimeout(tQr); clearInterval(tPoll);
    $('#pn').classList.remove('hidden'); $('#qi').hidden = true; $('#qk').hidden = true; $('#qs').hidden = false; $('#qt').textContent = 'Memuat QR...';
    await muatDetail();
    $('#pn').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (d?.aktif) { if (!bacaSaja) muatQr(); tPoll = setInterval(() => { if (!document.hidden) muatDetail(); }, 4000); }
  }

  /* ---------- panel: detail & daftar siswa ---------- */
  async function muatDetail() {
    if (!sesiId) return;
    const id = sesiId;
    try { const r = await api('/sesi/' + id); if (id !== sesiId) return; d = r; gambarPanel(); }
    catch (e) {
      galat(e);
      if (e.status === 403) { sesiId = null; clearTimeout(tQr); clearInterval(tPoll); $('#pn').classList.add('hidden'); } // bukan sesi milik akun ini: tutup panel, hentikan pemuatan ulang
    }
  }
  function gambarPanel() {
    const aktif = d.aktif;
    $('#inf').innerHTML = `<p class="text-lg font-extrabold">${esc(d.mapel)} &middot; ${esc(d.kelas.nama)}</p>
      <p class="text-sm text-gray-500">${esc(d.jamMulai)} - ${esc(d.jamSelesai)}${d.ruang ? ' &middot; ' + esc(d.ruang) : ''} &middot; ${esc(d.guru)}</p>
      <p class="mt-1">${lencana(aktif ? 'DIBUKA' : 'DITUTUP')} ${aktif && d.berakhirPada ? `<span class="text-xs text-gray-500">ditutup otomatis pukul ${jamZ(d.berakhirPada)}</span>` : ''}</p>
      ${bacaSaja ? '<p class="mt-2"><span class="chip-pantau"><span class="ms" style="font-size:14px">visibility</span>Mode pantau: Anda wali kelas, hanya dapat melihat sesi ini</span></p>' : ''}`;
    $('#tp').hidden = !aktif || bacaSaja; $('#bt').hidden = !aktif || bacaSaja || ((d.ringkasan?.HADIR || 0) + (d.ringkasan?.TERLAMBAT || 0)) > 0; $('#fs').hidden = !aktif; $('#qb').hidden = !aktif;
    $('#tb').closest('table').querySelector('th:last-child').hidden = bacaSaja;
    const r = d.ringkasan, WARNA = { HADIR: 'st-HADIR', TERLAMBAT: 'st-TERLAMBAT', IZIN: 'st-IZIN', SAKIT: 'st-SAKIT', ALPA: 'st-ALPA', BELUM: '' };
    $('#ct').innerHTML = Object.keys(WARNA).map(k => `<div class="cnt st ${WARNA[k]}">${r[k] ?? 0}<small>${esc(STATUS_LABEL[k])}</small></div>`).join('');
    $('#fl').innerHTML = [['semua', `Semua (${d.siswa.length})`], ['belum', `Belum absen (${r.BELUM ?? 0})`]].map(([k, t]) =>
      `<button class="btn ${saring === k ? 'btn-p' : ''}" data-f="${k}">${t}</button>`).join('');
    const rows = d.siswa.filter(s => saring === 'semua' || s.status === 'BELUM');
    $('#tb').innerHTML = rows.length ? rows.map(s => `<tr><td>${esc(s.nama)}<br><span class="text-xs text-gray-400">${esc(s.nis)}</span></td><td>${lencana(s.status)}</td>
      <td>${s.waktuAbsen ? jamZ(s.waktuAbsen) : '-'}</td><td class="text-xs text-gray-500">${s.sumber ? esc(SUMBER_LABEL[s.sumber] || s.sumber) : '-'}${s.catatan ? '<br>' + esc(s.catatan) : ''}</td>
      <td ${bacaSaja ? 'hidden' : ''}><button class="btn" data-k="${s.id}" title="Koreksi status"><span class="ms">edit</span></button></td></tr>`).join('')
      : `<tr><td colspan="5" class="text-center text-gray-400 py-8">${saring === 'belum' ? 'Semua siswa sudah tercatat.' : 'Belum ada siswa di kelas ini.'}</td></tr>`;
    if (!aktif) { clearInterval(tPoll); clearTimeout(tQr); }
  }

  /* ---------- QR dinamis ---------- */
  async function muatQr() {
    clearTimeout(tQr); const id = sesiId; if (!id) return;
    try {
      const q = await api(`/sesi/${id}/qr`); if (id !== sesiId) return;
      if (q.kode !== kodeKini) { kodeKini = q.kode; $('#qi').src = q.png; $('#qk').textContent = kodeRapi(q.kode); }
      $('#qi').hidden = false; $('#qk').hidden = false; $('#qs').hidden = true;
      $('#qt').textContent = `Pindai dengan kamera HP. Tidak bisa memindai? Siswa memasukkan kode di atas. Berganti tiap ${q.periodeDetik} detik.`;
      const sisa = new Date(q.berlakuHingga).getTime() - Date.now();
      tQr = setTimeout(muatQr, Math.min(10000, Math.max(2500, sisa)));
    } catch (e) {
      if (e.status === 409) { $('#qs').hidden = true; $('#qt').textContent = 'Sesi sudah ditutup.'; muatDetail(); muatJadwal(); }
      else if (e.status === 403) { $('#qs').hidden = true; $('#qt').textContent = 'Anda tidak punya akses ke QR sesi ini. Hanya guru pengampu atau admin yang dapat mengelolanya.'; }
      else tQr = setTimeout(muatQr, 5000);
    }
  }

  /* ---------- aksi ---------- */
  async function tutup() {
    if (!d || sibuk) return;
    if (!confirm(`Tutup sesi ${d.mapel} - ${d.kelas.nama}? Siswa yang belum absen akan ditandai Alpa (kecuali ada izin/sakit disetujui).`)) return;
    sibuk = true;
    try { const r = await api(`/sesi/${sesiId}/tutup`, { method: 'POST' }); toast(`Sesi ditutup. ${r.alpa} siswa ditandai Alpa.`); await muatDetail(); muatJadwal(); }
    catch (e) { galat(e); } finally { sibuk = false; }
  }
  async function batal() {
    if (!d || sibuk) return;
    if (!confirm(`Batalkan sesi ${d.mapel} - ${d.kelas.nama}?\n\nGunakan ini hanya bila sesi terbuka tidak sengaja. Sesi dihapus dan jadwal kembali "Belum dibuka". Tidak bisa dilakukan bila sudah ada siswa yang absen.`)) return;
    sibuk = true;
    try { const r = await api(`/sesi/${sesiId}/batal`, { method: 'POST' }); toast(r.message); sesiId = null; d = null; clearTimeout(tQr); clearInterval(tPoll); $('#pn').classList.add('hidden'); await muatJadwal(); }
    catch (e) { galat(e); muatDetail(); } finally { sibuk = false; }
  }
  function koreksi(siswaId) {
    const s = d.siswa.find(x => x.id === siswaId); if (!s) return;
    const dlg = dialogBaru(`<form class="p-6 grid gap-4"><h2 class="text-lg font-extrabold">Koreksi kehadiran</h2>
      <p class="text-sm text-gray-600"><b>${esc(s.nama)}</b> &middot; ${esc(d.mapel)}</p>
      <label class="text-sm font-semibold">Status<select name="status" class="inp mt-1">${['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA'].map(k =>
        `<option value="${k}" ${s.status === k ? 'selected' : ''}>${esc(STATUS_LABEL[k])}</option>`).join('')}</select></label>
      <label class="text-sm font-semibold">Catatan (wajib)<textarea name="catatan" class="inp mt-1" rows="3" maxlength="300" required placeholder="Contoh: siswa tidak membawa HP, hadir di kelas"></textarea></label>
      <p class="er text-sm text-red-600 hidden"></p>
      <div class="flex justify-end gap-2"><button type="button" class="btn" data-b>Batal</button><button class="btn btn-p">Simpan</button></div></form>`, 460);
    dlg.querySelector('[data-b]').onclick = () => dlg.close();
    dlg.querySelector('form').onsubmit = async e => {
      e.preventDefault(); const f = e.target, tb = f.querySelector('.btn-p'); tb.disabled = true;
      try { await api(`/sesi/${sesiId}/siswa/${siswaId}`, { method: 'PUT', body: { status: f.status.value, catatan: f.catatan.value.trim() } }); dlg.close(); toast('Kehadiran dikoreksi'); muatDetail(); }
      catch (x) { const er = f.querySelector('.er'); er.textContent = errText(x); er.classList.remove('hidden'); tb.disabled = false; }
    };
  }

  root.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.buka) buka(+t.dataset.buka);
    else if (t.dataset.lihat) pilih(+t.dataset.lihat);
    else if (t.dataset.k) koreksi(+t.dataset.k);
    else if (t.dataset.f) { saring = t.dataset.f; gambarPanel(); }
    else if (t.id === 'tp') tutup();
    else if (t.id === 'bt') batal();
    else if (t.dataset.fj !== undefined) { filterJd = t.dataset.fj; gambarJadwal(); }
    else if (t.id === 'rs') { filterJd = ''; cariJd = ''; $('#cj').value = ''; gambarJadwal(); }
    else if (t.id === 'kn') { filterJd = ''; cariJd = ''; $('#cj').value = ''; gambarJadwal(); $('#jd .sx-now')?.closest('.sx-g')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (t.id === 'rf') { muatJadwal(); muatDetail(); }
    else if (t.id === 'fs') { const el = $('#qb'); (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.()) ?.catch?.(() => toast('Layar penuh tidak didukung browser ini')); }
  });
  if (admin) {
    try { const k = await api('/kelas?limit=100'); $('#kf').insertAdjacentHTML('beforeend', k.data.map(x => `<option value="${x.id}">${esc(x.nama)}</option>`).join('')); } catch (e) {}
    $('#kf').onchange = e => { kelasFilter = e.target.value; muatJadwal(); };
  }
  $('#cj').oninput = e => { cariJd = e.target.value.trim(); gambarJadwal(); };
  try { zona = (await api('/pengaturan')).zonaWaktu || zona; } catch (e) {}
  await muatJadwal();
  // Dari beranda guru: sesi.html?sesi=ID langsung membuka panel sesi tersebut.
  const qSesi = Number(new URLSearchParams(location.search).get('sesi'));
  if (qSesi) { history.replaceState(null, '', location.pathname); await pilih(qSesi); }
  setInterval(() => { if (!document.hidden && !sibuk) muatJadwal(); }, 30000); // daftar jadwal ikut diperbarui (mis. sesi ditutup otomatis)
}