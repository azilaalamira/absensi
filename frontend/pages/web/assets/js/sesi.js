/* Pengelola sesi absensi per mata pelajaran: daftar jadwal hari ini, buka/tutup sesi, QR dinamis, pantau siswa, koreksi manual.
   Dipakai oleh guru/sesi.html dan admin/qr.html. Wadah: <div id="sesi">. Butuh api.js, ui.js, absensi.js, layout.js (dimuat lebih dulu). */
async function mulaiSesi({ admin = false } = {}) {
  const root = document.getElementById('sesi');
  if (!root || !localStorage.getItem('token')) return;
  let zona = 'Asia/Jakarta', jadwal = [], libur = null, tanggal = '', kelasFilter = '', saring = 'semua', filterJd = '', cariJd = '', guruFilter = '', sudahGulir = false;
  let pantauBuka = false, cariSiswa = '', urut = 'baru', qBerlaku = 0, qPeriode = 30, tCd = null; const judulAsli = document.title.replace(/^\(\d+\) Sesi belum dibuka - /, '');
  const bukaGrup = new Set(), BATAS_TELAT = 10, BUKA_AWAL = 15; // jam yang sudah lewat dilipat; sesi belum dibuka >= BATAS_TELAT menit setelah jam mulai ditandai merah
  let sesiId = null, d = null, kodeKini = null, tPoll = null, tQr = null, sibuk = false, bacaSaja = false;
  // Sesi guru lain di kelas perwalian: kartu bernuansa biru dan hanya memantau (server tetap menolak buka/tutup/QR selain pengampu atau admin).
  document.head.insertAdjacentHTML('beforeend', '<style>.jd.pantau{background:#EFF6FF;border:1px dashed #60A5FA}.jd.pantau.aktif{border-color:#16A34A}.bagian-h{display:flex;align-items:center;gap:8px;font-size:17px;font-weight:800;margin:4px 0 4px}.bagian-p{font-size:13px;color:#64748B;margin-bottom:10px}.chip-pantau{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:800;color:#1D4ED8;background:#DBEAFE;border-radius:999px;padding:2px 10px}.sx-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}.sx-fl{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.sx-cari{position:relative}.sx-cari .ms{position:absolute;left:11px;top:50%;transform:translateY(-50%);font-size:20px;color:#9ca3af;pointer-events:none}.sx-cari .inp{padding-left:38px;width:240px;max-width:100%}.sx-fl .inp,.sx-fl .btn{height:42px}.sx-ks{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-bottom:18px}@media(max-width:1180px){.sx-ks{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:700px){.sx-ks{grid-template-columns:repeat(2,minmax(0,1fr))}}.sx-sc .lb{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sx-sc>div:first-child{min-width:0}.sx-sc .sb{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sx-sc{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fff;border:0;border-radius:18px;padding:14px 16px;border-bottom:4px solid var(--w);box-shadow:0 2px 12px -4px rgba(15,23,42,.14);text-align:left;font:inherit;cursor:pointer;transition:transform .15s,box-shadow .15s;width:100%}.sx-sc:hover{transform:translateY(-1px);box-shadow:0 8px 20px -8px rgba(15,23,42,.25)}.sx-sc.on{outline:2px solid var(--w);outline-offset:2px}.sx-sc .lb{font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#475569}.sx-sc .n{font-size:28px;font-weight:800;line-height:1.1;color:#0f172a}.sx-sc .sb{font-size:11px;color:#94a3b8}.sx-sc .ik{flex:none;width:46px;height:46px;border-radius:13px;background:var(--w);color:#fff;display:grid;place-items:center}.sx-sc .ik .ms{font-size:25px}.sx-fi.hidden,.sx-ks.hidden,.btn.hidden{display:none}.sx-fi{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:13px;color:#475569;margin:-4px 0 14px}.sx-fi button{border:0;background:none;color:#15803D;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:0}.sx-g{scroll-margin-top:16px;display:flex;align-items:center;gap:10px;margin:18px 0 10px}.sx-g:first-child{margin-top:0}.sx-jam{font-size:16px;font-weight:800;color:#0f172a}.sx-n{font-size:12px;font-weight:600;color:#64748b}.sx-g::after{content:"";flex:1;height:1px;background:#e2e8f0}.sx-now{font-size:11px;font-weight:800;color:#15803D;background:#DCFCE7;padding:2px 9px;border-radius:999px}.jd.f-berlangsung{background:#F0FDF4;border:2px solid #16A34A}.jd.f-sekarang{border:2px solid #60A5FA}.jd.f-terlewat{border-color:#FDBA74}.jd.f-selesai{background:#F8FAFC}.sx-pr{display:grid;gap:5px}.sx-pr .tx{display:flex;justify-content:space-between;gap:8px;font-size:12px;color:#475569;font-weight:600}.sx-pr .bar{height:7px;border-radius:99px;background:#E2E8F0;overflow:hidden}.sx-pr .bar i{display:block;height:100%;background:#16A34A;border-radius:99px}.sx-pr .ket{font-size:11px;color:#64748b}.sx-lp{width:100%;background:none;border:0;padding:0;font:inherit;cursor:pointer;text-align:left}.sx-lp:hover .sx-jam{color:#15803D}.sx-cv{font-size:20px;color:#64748b}.sx-c{font-size:11px;font-weight:800;border-radius:999px;padding:2px 9px;white-space:nowrap}.sx-c.o{background:#FFEDD5;color:#C2410C}.sx-c.s{background:#F1F5F9;color:#475569}.sx-c.m{background:#FEE2E2;color:#B91C1C}.sx-cari.hidden,.sx-ban.hidden{display:none}.sx-ban{display:grid;gap:8px;background:#FFF7ED;border:1.5px solid #FDBA74;border-radius:16px;padding:12px 14px;margin-bottom:14px}.sx-ban h3{margin:0;font-size:13px;font-weight:800;color:#C2410C;display:flex;align-items:center;gap:6px}.sx-ban .r{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:13px;color:#7C2D12}.sx-ban .btn{height:34px;padding:0 12px}.sx-ph{width:100%;display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:#fff;border:1px solid #BFDBFE;border-radius:14px;padding:12px 14px;font:inherit;cursor:pointer;text-align:left;margin-top:24px}.sx-ph:hover{background:#EFF6FF}.sx-ph b{font-size:15px;font-weight:800;color:#1E3A8A;display:flex;align-items:center;gap:8px}.sx-ph small{font-size:12px;color:#64748b}.sx-ph .ms.cv{margin-left:auto;color:#64748b}.sx-hero{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;background:linear-gradient(135deg,#065F46,#16A34A);color:#fff;border-radius:20px;padding:16px 20px;margin-bottom:14px;box-shadow:0 8px 22px -10px rgba(6,95,70,.6)}.sx-hero.w{background:linear-gradient(135deg,#B45309,#F59E0B)}.sx-hero .lb{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.9}.sx-hero h3{margin:2px 0 0;font-size:20px;font-weight:800;line-height:1.25}.sx-hero p{margin:2px 0 0;font-size:13px;opacity:.95}.sx-hero .btn{background:#fff;color:#15803D;border-color:#fff;height:46px;padding:0 20px;font-size:15px;font-weight:800}.sx-hero.w .btn{color:#B45309}@media(max-width:560px){.sx-hero .btn{width:100%;justify-content:center}}.qc{width:100%;max-width:340px;height:6px;border-radius:99px;background:#E2E8F0;overflow:hidden}.qc i{display:block;height:100%;width:100%;background:#16A34A;border-radius:99px;transition:width .25s linear,background .25s}.qc.s i{background:#F59E0B}.qcT{font-size:12px;font-weight:700;color:#475569;font-variant-numeric:tabular-nums}.qrbox:fullscreen .qc{max-width:min(70vh,80vw);height:10px}.qrbox:fullscreen .qcT{font-size:18px}.sx-cs{position:relative;flex:1;min-width:180px;max-width:280px}.sx-cs .ms{position:absolute;left:11px;top:50%;transform:translateY(-50%);font-size:19px;color:#94a3b8;pointer-events:none}.sx-cs .inp{padding-left:38px;height:38px;width:100%}.qa{height:30px;padding:0 9px;font-size:12px;font-weight:700;border-radius:9px}.qa.h{color:#15803D;border-color:#BBF7D0;background:#F0FDF4}.qa.i{color:#1D4ED8;border-color:#BFDBFE;background:#EFF6FF}.qa.s{color:#7E22CE;border-color:#E9D5FF;background:#FAF5FF}.sx-aksi{display:flex;gap:6px;align-items:center;flex-wrap:nowrap}.btn-ghd{color:#64748b;background:transparent;border-color:transparent;text-decoration:underline;text-underline-offset:3px;padding-left:8px;padding-right:8px}.btn-ghd:hover{color:#B91C1C;background:#FEF2F2}</style>');
  const $ = s => root.querySelector(s);

  root.innerHTML = `
    <div id="bar" class="sx-bar">
      <div><p id="tgl" class="font-bold"></p><p class="text-sm text-gray-500">Pilih jadwal lalu buka sesi. QR berganti otomatis tiap 30 detik.</p></div>
      <div class="sx-fl"><div class="sx-cari"><span class="ms">search</span><input id="cj" class="inp" type="search" placeholder="Cari mapel, guru, kelas" aria-label="Cari jadwal"></div>${admin ? '<select id="kf" class="inp" style="width:160px"><option value="">Semua kelas</option></select><select id="gf" class="inp" style="width:180px" aria-label="Filter guru"><option value="">Semua guru</option></select>' : ''}
        <button id="kn" class="btn hidden" title="Gulir ke jam pelajaran yang sedang berjalan"><span class="ms">my_location</span>Ke sekarang</button>
        <button id="rf" class="btn" title="Muat ulang jadwal" aria-label="Muat ulang jadwal" style="width:42px;padding:0;justify-content:center"><span class="ms">refresh</span></button></div>
    </div>
    <div id="ks" class="sx-ks hidden"></div>
    <div id="fi" class="sx-fi hidden"></div>
    <div id="libur" class="hidden card p-4 mb-4 bg-yellow-50 border-yellow-200 text-yellow-800 font-semibold"></div>
    <section id="pn" class="hidden grid gap-4 lg:grid-cols-[minmax(0,380px)_1fr] items-start mb-6">
      <div id="kiri" class="grid gap-3">
        <div id="qb" class="qrbox"><img id="qi" alt="QR absensi" hidden><div id="qs" class="spin"></div><div id="qk" class="kode" hidden></div>
          <div id="qc" class="qc" hidden aria-hidden="true"><i></i></div><div id="qcT" class="qcT" hidden aria-live="off"></div>
          <p id="qt" class="text-sm text-gray-500 text-center">Memuat QR...</p></div>
        <div class="flex flex-wrap gap-2 justify-center"><button id="fs" class="btn"><span class="ms">fullscreen</span>Layar penuh (proyektor)</button></div>
      </div>
      <div class="card p-4 grid gap-3">
        <div class="flex flex-wrap items-start justify-between gap-3"><div id="inf"></div>
          <div class="flex flex-wrap items-center gap-2"><button id="xp" class="btn" title="Sembunyikan panel ini" aria-label="Sembunyikan panel" style="width:42px;padding:0;justify-content:center"><span class="ms">close</span></button><button id="bt" class="btn btn-ghd" title="Hanya untuk sesi yang terbuka tidak sengaja. Bisa selama belum ada siswa yang absen."><span class="ms">undo</span>Batalkan sesi</button>
          <button id="tp" class="btn btn-d"><span class="ms">stop_circle</span>Tutup sesi</button></div></div>
        <div id="ct" class="flex flex-wrap gap-2"></div>
        <div class="flex flex-wrap items-center gap-2 text-sm"><span id="fl" class="flex flex-wrap gap-2"></span>
          <div class="sx-cs"><span class="ms">search</span><input id="cs" class="inp" type="search" placeholder="Cari nama atau NIS" aria-label="Cari siswa"></div>
          <select id="us" class="inp" style="width:auto;height:38px" aria-label="Urutkan siswa"><option value="baru">Terbaru absen</option><option value="nama">Nama A-Z</option></select></div>
        <div class="overflow-x-auto"><table class="tbl"><thead><tr><th>Nama</th><th>Status</th><th>Waktu</th><th>Sumber</th><th style="width:1%">Aksi</th></tr></thead><tbody id="tb"></tbody></table></div>
      </div>
    </section>
    <div id="jd" class="mb-6"></div>`;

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
      if (admin) { const gs = new Map(jadwal.map(j => [String(j.guru.id), j.guru.nama])), gf = $('#gf'); if (guruFilter && !gs.has(guruFilter)) guruFilter = '';
        gf.innerHTML = '<option value="">Semua guru</option>' + [...gs].sort((a, b) => a[1].localeCompare(b[1], 'id')).map(([id, n]) => `<option value="${id}" ${id === guruFilter ? 'selected' : ''}>${esc(n)}</option>`).join(''); }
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
  const HP = () => matchMedia('(max-width:640px)').matches; // tampilan HP: tab saring, daftar datar, banner satu baris
  matchMedia('(max-width:640px)').addEventListener('change', () => { if (jadwal.length) gambarJadwal(); });
  function gambarJadwal() {
    const hp = HP();
    $('#tgl').textContent = tanggal ? fmtHariPanjang(tanggal) : '';
    $('#libur').classList.toggle('hidden', !libur); if (libur) $('#libur').textContent = `Tidak ada pelajaran hari ini: ${libur}`;
    const sekarang = new Intl.DateTimeFormat('en-GB', { timeZone: zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
    const fase = j => { const s = j.sesi; if (s) return s.aktif ? 'berlangsung' : 'selesai'; return sekarang >= j.jamSelesai ? 'terlewat' : sekarang >= j.jamMulai ? 'sekarang' : 'nanti'; };
    const FASE_CHIP = {
      berlangsung: '<span class="st st-DIBUKA">Berlangsung</span>', selesai: '<span class="st">Selesai</span>', nanti: '<span class="st">Belum dibuka</span>',
      sekarang: '<span class="st" style="background:#DBEAFE;color:#1D4ED8" title="Jam pelajaran ini sedang berjalan">Jam ini</span>',
      terlewat: '<span class="st" style="background:#FFEDD5;color:#C2410C" title="Jam pelajaran sudah lewat dan sesi belum dibuka"><span class="ms" style="font-size:14px">schedule</span>Terlewat</span>' };
    const menit = h => { const [a, b] = String(h).split(':'); return (+a) * 60 + (+b); };
    const telat = j => (!j.sesi && sekarang >= j.jamMulai && sekarang < j.jamSelesai ? menit(sekarang) - menit(j.jamMulai) : 0);
    const mnt = h => menit(h) - menit(sekarang), hhmmMin = (h, k) => { const m = menit(h) - k; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
    // Aturan buka: paling awal BUKA_AWAL menit sebelum jam mulai; guru tidak bisa membuka setelah jam pelajaran berakhir (admin masih bisa, dengan konfirmasi).
    const tombolBuka = j => { const awal = mnt(j.jamMulai) > BUKA_AWAL, lewat = !admin && sekarang >= j.jamSelesai;
      return lewat ? '<span class="st" style="background:#F1F5F9;color:#475569" title="Jam pelajaran sudah berakhir. Hubungi admin bila perlu."><span class="ms" style="font-size:14px">lock</span>Tidak dapat dibuka</span>'
        : awal ? `<button class="btn" disabled title="Sesi bisa dibuka ${BUKA_AWAL} menit sebelum jam mulai"><span class="ms">schedule</span>Bisa dibuka mulai ${hhmmMin(j.jamMulai, BUKA_AWAL)}</button>`
        : `<button class="btn btn-p" data-buka="${j.jadwalId}"><span class="ms">play_circle</span>Buka sesi</button>`; };
    const chipFase = (j, f) => (f === 'sekarang' && telat(j) >= BATAS_TELAT ? `<span class="st" style="background:#FEE2E2;color:#B91C1C" title="Jam pelajaran sudah berjalan ${telat(j)} menit dan sesi belum dibuka"><span class="ms" style="font-size:14px">notification_important</span>Belum dibuka ${telat(j)} mnt</span>` : FASE_CHIP[f]);
    // ---- kartu ringkasan (bisa diklik untuk menyaring) ----
    const fj = jadwal.map(fase), cocokFase = (k, f) => (k === 'akan' ? f === 'nanti' || f === 'sekarang' : f === k), milikSemua = jadwal.filter(j => j.milik), fjM = jadwal.map((j, i) => (j.milik ? fj[i] : null)).filter(Boolean), hit = k => fjM.filter(x => cocokFase(k, x)).length, lewat = hit('terlewat'), jamIni = fjM.filter(x => x === 'sekarang').length;
    const sc = (k, lb, n, sb, ik, w) => `<button type="button" class="sx-sc ${filterJd === k ? 'on' : ''}" data-fj="${k}" style="--w:${w}"><div><div class="lb">${lb}</div><div class="n">${n}</div><div class="sb">${sb}</div></div><div class="ik"><span class="ms">${ik}</span></div></button>`;
    const tabsHp = [['', 'Semua', jadwal.length], ['berlangsung', 'Berlangsung', fj.filter(f => f === 'berlangsung').length], ['akan', 'Akan datang', fj.filter(f => f === 'nanti' || f === 'sekarang').length], ['terlewat', 'Terlewat', fj.filter(f => f === 'terlewat').length], ['selesai', 'Selesai', fj.filter(f => f === 'selesai').length]]
      .map(([k, l, n]) => `<button type="button" class="sx-tb ${filterJd === k ? 'on' : ''} ${n ? '' : 'nol'}" data-fj="${k}">${l}<b>${n}</b></button>`).join('');
    $('#ks').classList.toggle('sx-tabs', hp);
    $('#ks').innerHTML = hp ? tabsHp : sc('', 'Jadwal hari ini', milikSemua.length, admin ? 'semua sesi' : 'sesi yang saya ajar', 'calendar_view_day', '#16A34A') + sc('berlangsung', 'Berlangsung', hit('berlangsung'), 'sesi sedang dibuka', 'play_circle', '#2563EB')
      + sc('terlewat', 'Terlewat', lewat, lewat ? 'belum dibuka' : 'tidak ada', 'schedule', lewat ? '#F97316' : '#94A3B8')
      + sc('akan', 'Akan datang', hit('akan'), jamIni ? `${jamIni} jam ini` : 'belum dimulai', 'pending_actions', '#0891B2') + sc('selesai', 'Selesai', hit('selesai'), 'sesi ditutup', 'task_alt', '#8B5CF6');
    $('#ks').classList.toggle('hidden', !milikSemua.length);
    const kartu = j => {
      const s = j.sesi, f = fase(j), r = j.ringkasan, nama = `${hp ? `<span class="sx-t">${esc(j.jamMulai)}&ndash;${esc(j.jamSelesai)}</span>` : ''}<p class="font-bold">${esc(j.mapel.nama)}</p><p class="text-sm text-gray-500">${esc(j.kelas.nama)}${j.ruang ? ' &middot; ' + esc(j.ruang) : ''}${admin || !j.milik ? '<br>' + esc(j.guru.nama) : ''}</p>`;
      let prog = '';
      if (s && r && r.total) {
        const h = r.hadir + r.terlambat, pct = Math.round(h / r.total * 100);
        const sisa = f === 'berlangsung' && s.berakhirPada ? Math.max(0, Math.round((new Date(s.berakhirPada).getTime() - Date.now()) / 60000)) : null;
        prog = `<div class="sx-pr"><div class="tx"><span>Hadir ${h}/${r.total}</span><span>${pct}%</span></div><div class="bar"><i style="width:${pct}%"></i></div>
          <div class="ket">${f === 'berlangsung' ? `${r.total - r.hadir - r.terlambat - r.izin - r.sakit - r.alpa > 0 ? `<b>${r.total - r.hadir - r.terlambat - r.izin - r.sakit - r.alpa} belum absen</b> &middot; ` : ''}${r.izin + r.sakit ? `${r.izin + r.sakit} izin/sakit &middot; ` : ''}${sisa !== null ? (sisa > 0 ? `sisa ${sisa} menit` : 'segera ditutup') + ' &middot; ' : ''}tutup otomatis ${s.berakhirPada ? jamZ(s.berakhirPada) : ''}` : `${r.terlambat ? r.terlambat + ' terlambat &middot; ' : ''}${r.izin + r.sakit ? r.izin + ' izin, ' + r.sakit + ' sakit &middot; ' : ''}${r.alpa} alpa`}</div></div>`;
      }
      if (!j.milik) return `<div class="jd pantau f-${f} ${s?.aktif ? 'aktif' : ''}"><div class="flex items-start justify-between gap-2"><div>${nama}</div>${FASE_CHIP[f]}</div>${prog}
        <div class="flex flex-wrap items-center gap-2"><span class="chip-pantau"><span class="ms" style="font-size:14px">visibility</span>${hp ? 'Guru lain &middot; hanya lihat' : 'Hanya memantau'}</span>
        ${s ? (s.id === sesiId && !$('#pn').classList.contains('hidden') ? '<span class="text-xs font-bold" style="color:#15803D">Sedang ditampilkan di panel atas</span>' : `<button class="btn" data-lihat="${s.id}"><span class="ms">fact_check</span>Lihat kehadiran</button>`) : `<span class="text-xs text-gray-500">Menunggu guru pengajar membuka sesi${f === 'sekarang' && telat(j) >= BATAS_TELAT ? ` (sudah ${telat(j)} menit)` : ''}</span>`}</div></div>`;
      const tombol = s ? (s.id === sesiId && !$('#pn').classList.contains('hidden') ? '<span class="st" style="background:#DCFCE7;color:#15803D"><span class="ms" style="font-size:14px">arrow_upward</span>Sedang dikelola di panel atas</span>'
        : `<button class="btn ${s.aktif ? 'btn-p' : ''}" data-lihat="${s.id}"><span class="ms">${s.aktif ? 'qr_code_2' : 'fact_check'}</span>${s.aktif ? 'Kelola sesi' : 'Lihat kehadiran'}</button>`)
        : tombolBuka(j);
      return `<div class="jd f-${f}"><div class="flex items-start justify-between gap-2"><div style="min-width:0">${nama}</div>${chipFase(j, f)}</div>${prog}<div>${tombol}</div></div>`;
    };
    // ---- saring + kelompokkan per jam pelajaran ----
    const kt = cariJd.toLowerCase(), cocok = (j, i) => (!filterJd || cocokFase(filterJd, fj[i]))
      && (!guruFilter || String(j.guru.id) === guruFilter) && (!kt || [j.mapel.nama, j.guru.nama, j.kelas.nama, j.ruang || ''].some(x => x.toLowerCase().includes(kt)));
    const tampil = jadwal.filter((j, i) => cocok(j, i));
    const kelompok = (daftar, bag = '') => {
      if (!daftar.length) return '<p class="text-gray-500 py-6 text-center">Tidak ada jadwal yang cocok dengan pencarian atau filter ini.</p>';
      if (hp) { // HP: daftar datar, yang perlu tindakan di atas (berlangsung, jam ini, akan datang), lalu selesai dan terlewat
        const pr = { berlangsung: 0, sekarang: 1, nanti: 2, selesai: 3, terlewat: 4 };
        return `<div class="grid gap-3">${[...daftar].sort((a, b) => (pr[fase(a)] - pr[fase(b)]) || a.jamMulai.localeCompare(b.jamMulai)).map(kartu).join('')}</div>`;
      }
      const peta = new Map(); daftar.forEach(j => { const k = `${j.jamMulai}|${j.jamSelesai}`; (peta.get(k) || peta.set(k, []).get(k)).push(j); });
      return [...peta.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, isi]) => { const [m, s] = k.split('|'), kini = sekarang >= m && sekarang < s, id = bag + k;
        const fs = isi.map(fase), lalu = s <= sekarang && !fs.includes('berlangsung'), lipat = lalu && !aktifFilter && !bukaGrup.has(id), n = x => fs.filter(f => f === x).length;
        const ring = lalu ? `${n('selesai') ? `<span class="sx-c s">${n('selesai')} selesai</span>` : ''}${n('terlewat') ? `<span class="sx-c o">${n('terlewat')} terlewat</span>` : ''}` : '';
        const merah = isi.filter(j => j.milik && telat(j) >= BATAS_TELAT).length;
        const kepala = `<span class="sx-jam">${esc(m)} &ndash; ${esc(s)}</span><span class="sx-n">${isi.length} kelas</span>${kini ? '<span class="sx-now">Sekarang</span>' : ''}${ring}${merah ? `<span class="sx-c m">${merah} belum dibuka</span>` : ''}`;
        return (lalu && !aktifFilter ? `<button type="button" class="sx-g sx-lp" data-grup="${esc(id)}" aria-expanded="${!lipat}" title="${lipat ? 'Tampilkan' : 'Lipat'} jam pelajaran ini">${kepala}<span class="ms sx-cv">${lipat ? 'expand_more' : 'expand_less'}</span></button>` : `<div class="sx-g">${kepala}</div>`)
          + (lipat ? '' : `<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">${isi.map(kartu).join('')}</div>`); }).join('');
    };
    const milikSaya = tampil.filter(j => j.milik), pantau = tampil.filter(j => !j.milik);
    const aktifFilter = !!(filterJd || kt || guruFilter);
    $('#fi').classList.toggle('hidden', !aktifFilter || !jadwal.length);
    if (aktifFilter) $('#fi').innerHTML = `<span class="ms" style="font-size:18px;color:#15803D">filter_alt</span><span>Menampilkan <b>${tampil.length}</b> dari ${jadwal.length} jadwal</span><button type="button" id="rs">Reset filter</button>`;
    const sedikit = !admin && milikSemua.length <= 6; // guru dengan jadwal sedikit tidak perlu pencarian / tombol "Ke sekarang"
    $('.sx-cari').classList.toggle('hidden', sedikit);
    $('#kn').classList.toggle('hidden', sedikit || !jadwal.some(j => sekarang >= j.jamMulai && sekarang < j.jamSelesai));
    if (!sudahGulir && jadwal.length) { sudahGulir = true; const el = $('#jd .sx-now')?.closest('.sx-g'); if (el && el.getBoundingClientRect().top > innerHeight * 0.55) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150); }
    if (!jadwal.length) { $('#libur').classList.add('hidden'); $('#jd').innerHTML = kosongHtml(); if (!admin) isiBerikutnya(); return; }
    // Pengingat: sesi milik sendiri yang jamnya sudah lewat dan belum dibuka (tidak terlihat bila grup jamnya terlipat)
    const lupa = jadwal.filter(j => j.milik && !j.sesi && sekarang >= j.jamSelesai).sort((x, y) => x.jamMulai.localeCompare(y.jamMulai));
    let banner = !admin && lupa.length ? (hp ? `<div class="sx-ban one"><span class="ms" style="font-size:20px;color:#C2410C">notification_important</span><span><b>${lupa.length} sesi terlewat</b> dan tidak bisa dibuka lagi. Hubungi admin bila siswa perlu dicatat hadir.</span></div>` : `<div class="sx-ban"><h3><span class="ms" style="font-size:18px">notification_important</span>${lupa.length} sesi terlewat tidak dapat dibuka</h3>
      <p class="text-xs" style="color:#9A3412;margin:-2px 0 6px">Jam pelajaran sudah berakhir, sehingga sesi tidak dapat dibuka kembali oleh guru. Hubungi admin bila siswa perlu dicatat hadir.</p>
      ${lupa.slice(0, 3).map(j => `<div class="r"><span><b>${esc(j.mapel.nama)}</b> &middot; ${esc(j.kelas.nama)} &middot; ${esc(j.jamMulai)}&ndash;${esc(j.jamSelesai)}</span><span class="st" style="background:#FFEDD5;color:#9A3412">Tidak dapat dibuka</span></div>`).join('')}
      ${lupa.length > 3 ? `<span class="text-xs" style="color:#9A3412">+${lupa.length - 3} lainnya ada di daftar di bawah.</span>` : ''}</div>`) : '';
    // Judul tab (hanya sesi yang masih bisa dibuka, jam belum berakhir): pengingat bagi guru yang membiarkan halaman ini terbuka (jam sudah berjalan >= BATAS_TELAT menit atau terlewat, sesi belum dibuka)
    if (!admin) { const n = jadwal.filter(j => j.milik && !j.sesi && telat(j) >= BATAS_TELAT).length; document.title = n ? `(${n}) Sesi belum dibuka - ${judulAsli}` : judulAsli; }
    // Kartu aksi untuk guru: sesi yang sedang berlangsung, atau jam ini yang belum dibuka, atau yang berikutnya.
    const mulaiMnt = j => menit(j.jamMulai) - menit(sekarang), tekan = j => { const n = mulaiMnt(j); return n >= 60 ? `${Math.floor(n / 60)} jam${n % 60 ? ' ' + (n % 60) + ' menit' : ''}` : `${n} menit`; };
    const own = jadwal.filter(j => j.milik).map(j => ({ j, f: fase(j) })), calon = own.find(x => x.f === 'berlangsung') || own.filter(x => x.f === 'sekarang').sort((a, b) => a.j.jamMulai.localeCompare(b.j.jamMulai))[0] || own.filter(x => x.f === 'nanti').sort((a, b) => a.j.jamMulai.localeCompare(b.j.jamMulai))[0];
    let hero = '';
    const panelBuka = !$('#pn').classList.contains('hidden');
    if (!admin && calon && !aktifFilter && !(panelBuka && calon.f === 'berlangsung' && calon.j.sesi?.id === sesiId)) {
      const { j, f } = calon, r = j.ringkasan, sisa = f === 'berlangsung' && j.sesi.berakhirPada ? Math.max(0, Math.round((new Date(j.sesi.berakhirPada).getTime() - Date.now()) / 60000)) : null, lt = telat(j);
      const label = f === 'berlangsung' ? 'Sedang berlangsung' : f === 'sekarang' ? (lt >= BATAS_TELAT ? `Jam pelajaran ini · belum dibuka ${lt} menit` : 'Jam pelajaran ini · sesi belum dibuka') : 'Sesi berikutnya';
      const ket = f === 'berlangsung' ? `${r ? `Hadir ${r.hadir + r.terlambat}/${r.total}` : 'Sesi dibuka'}${sisa !== null ? ` &middot; sisa ${sisa} menit` : ''}` : f === 'sekarang' ? `Berakhir pukul ${esc(j.jamSelesai)}` : `Mulai ${tekan(j)} lagi`;
      hero = `<div class="sx-hero ${f === 'sekarang' && lt >= BATAS_TELAT ? 'w' : ''}"><div style="min-width:0"><div class="lb">${label}</div><h3>${esc(j.mapel.nama)} &middot; ${esc(j.kelas.nama)}</h3><p>${esc(j.jamMulai)}&ndash;${esc(j.jamSelesai)}${j.ruang ? ' &middot; ' + esc(j.ruang) : ''} &middot; ${ket}</p></div>
        ${f === 'berlangsung' ? `<button type="button" class="btn" data-lihat="${j.sesi.id}"><span class="ms">qr_code_2</span>Kelola sesi</button>` : tombolBuka(j)}</div>`;
    }
    banner = hero + banner;
    if (!jadwal.some(j => !j.milik)) { $('#jd').innerHTML = banner + kelompok(milikSaya); return; }
    const kelasWali = [...new Set(jadwal.filter(j => !j.milik).map(j => j.kelas.nama))].join(', ');
    const nPantau = pantau.length, nBelum = jadwal.filter(j => !j.milik && !j.sesi && sekarang >= j.jamMulai).length, bukaP = pantauBuka || aktifFilter;
    if (hp) { // HP: dua bagian terbuka, tanpa lipatan
      $('#jd').innerHTML = banner + `<h2 class="bagian-h">Sesi saya <span class="sx-n">${milikSemua.length} sesi</span></h2>${milikSaya.length ? kelompok(milikSaya) : '<p class="text-gray-500 mb-2">Tidak ada jadwal mengajar Anda yang cocok.</p>'}
        <h2 class="bagian-h" style="margin-top:22px">Kelas wali ${esc(kelasWali)}</h2><p class="bagian-p">Sesi ini diampu guru lain. Anda bisa melihat siapa yang sudah absen.</p>${pantau.length ? kelompok(pantau, 'p') : '<p class="text-gray-500">Tidak ada jadwal yang cocok.</p>'}`;
      return;
    }
    $('#jd').innerHTML = banner + `<h2 class="bagian-h"><span class="ms" style="color:#16A34A">co_present</span>Sesi yang saya ajar <span class="sx-n">${milikSemua.length} sesi</span></h2><p class="bagian-p">Jadwal mengajar Anda. Hanya di sini Anda bisa membuka sesi, menampilkan QR, dan menutup sesi.</p>
      ${milikSaya.length ? kelompok(milikSaya) : '<p class="text-gray-500 mb-2">Tidak ada jadwal mengajar Anda yang cocok.</p>'}
      <button type="button" class="sx-ph" data-pantau="1" aria-expanded="${bukaP}"><b><span class="ms" style="color:#2563EB">visibility</span>Kelas perwalian ${esc(kelasWali)} (hanya memantau)</b><small>${jadwal.filter(j => !j.milik).length} sesi guru lain${nBelum ? ` &middot; <span style="color:#475569;font-weight:700">${nBelum} belum dibuka</span>` : ''}</small><span class="ms cv">${bukaP ? 'expand_less' : 'expand_more'}</span></button>
      ${bukaP ? `<p class="bagian-p" style="margin-top:10px">Anda wali kelas ini. Sesi di bawah diampu guru lain, jadi Anda hanya melihat apakah sesinya sudah dibuka dan siapa yang sudah absen.</p>${pantau.length ? kelompok(pantau, 'p') : '<p class="text-gray-500">Tidak ada jadwal yang cocok.</p>'}` : ''}`;
  }

  /* ---------- buka / pilih sesi ---------- */
  const jamKini = () => new Intl.DateTimeFormat('en-GB', { timeZone: zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  /* Jadwal yang jamnya sudah lewat: minta konfirmasi dulu supaya tidak terbuka tanpa sengaja. */
  const konfirmasiTerlewat = j => new Promise(res => {
    let ya = false;
    const dlg = dialogBaru(`<div class="p-6 grid gap-3"><div class="flex items-start gap-3"><span class="ms" style="color:#C2410C;font-size:28px">schedule</span><div><h2 class="text-lg font-extrabold">Jam pelajaran ini sudah lewat</h2>
      <p class="text-sm text-gray-600 mt-1"><b>${esc(j.mapel.nama)}</b> &middot; ${esc(j.kelas.nama)}<br>Jadwal ${esc(j.jamMulai)}&ndash;${esc(j.jamSelesai)}, sekarang pukul ${esc(jamKini())}.</p></div></div>
      <p class="text-sm bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl p-3">Sesi akan dibuka mulai sekarang. Gunakan ini hanya bila memang perlu, misalnya guru lupa membuka sesi pada jamnya.</p>
      <div class="flex justify-end gap-2"><button type="button" class="btn" data-b>Batal</button><button type="button" class="btn btn-p" data-y><span class="ms">play_circle</span>Tetap buka sesi</button></div></div>`, 460);
    dlg.querySelector('[data-b]').onclick = () => dlg.close(); dlg.querySelector('[data-y]').onclick = () => { ya = true; dlg.close(); };
    dlg.addEventListener('close', () => res(ya));
  });
  async function bukaCek(jadwalId) {
    const j = jadwal.find(x => x.jadwalId === jadwalId);
    if (j && !j.sesi && jamKini() >= j.jamSelesai && !(await konfirmasiTerlewat(j))) return;
    buka(jadwalId);
  }
  async function buka(jadwalId) {
    if (sibuk) return; sibuk = true;
    try { const s = await api('/sesi/buka', { method: 'POST', body: { jadwalId } }); await pilih(s.id); muatJadwal(); }
    catch (e) { galat(e); } finally { sibuk = false; }
  }
  function tutupPanel() {
    clearTimeout(tQr); clearInterval(tPoll); qBerlaku = 0; sesiId = null; d = null; $('#pn').classList.add('hidden');
    if (document.fullscreenElement) document.exitFullscreen?.(); gambarJadwal(); scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function pilih(id) {
    sesiId = id; kodeKini = null; saring = 'semua'; qBerlaku = 0; cariSiswa = ''; $('#cs').value = ''; urut = 'baru'; $('#us').value = 'baru';
    const item = jadwal.find(x => x.sesi && x.sesi.id === id); bacaSaja = !!item && !item.milik;
    $('#kiri').hidden = bacaSaja; $('#pn').style.gridTemplateColumns = bacaSaja ? 'minmax(0,1fr)' : '';
    clearTimeout(tQr); clearInterval(tPoll);
    $('#pn').classList.remove('hidden'); $('#qi').hidden = true; $('#qk').hidden = true; $('#qc').hidden = true; $('#qcT').hidden = true; $('#qs').hidden = false; $('#qt').textContent = 'Memuat QR...';
    await muatDetail(); gambarJadwal();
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
    const kunci = cariSiswa.toLowerCase();
    const rank = s => s.waktuAbsen ? new Date(s.waktuAbsen).getTime() : s.status !== 'BELUM' ? 0 : -1; // tercatat (berjam) dulu, lalu tercatat manual, lalu belum absen
    const rows = d.siswa.filter(s => (saring === 'semua' || s.status === 'BELUM') && (!kunci || s.nama.toLowerCase().includes(kunci) || String(s.nis).toLowerCase().includes(kunci)))
      .sort((x, y) => (urut === 'baru' ? rank(y) - rank(x) : 0) || x.nama.localeCompare(y.nama, 'id'));
    const aksi = s => ['HADIR', 'IZIN', 'SAKIT'].filter(k => k !== s.status).map(k => `<button class="btn qa ${k === 'HADIR' ? 'h' : k === 'IZIN' ? 'i' : 's'}" data-q="${k}" data-k="${s.id}" title="Ubah menjadi ${esc(STATUS_LABEL[k])}">${esc(STATUS_LABEL[k])}</button>`).join('');
    $('#tb').innerHTML = rows.length ? rows.map(s => `<tr><td>${esc(s.nama)}<br><span class="text-xs text-gray-400">${esc(s.nis)}</span></td><td>${lencana(s.status)}</td>
      <td>${s.waktuAbsen ? jamZ(s.waktuAbsen) : '-'}</td><td class="text-xs text-gray-500">${s.sumber ? esc(SUMBER_LABEL[s.sumber] || s.sumber) : '-'}${s.catatan ? '<br>' + esc(s.catatan) : ''}</td>
      <td ${bacaSaja ? 'hidden' : ''}><div class="sx-aksi">${aksi(s)}<button class="btn qa" data-k="${s.id}" title="Koreksi status (lainnya)" aria-label="Koreksi status"><span class="ms" style="font-size:16px">edit</span></button></div></td></tr>`).join('')
      : `<tr><td colspan="5" class="text-center text-gray-400 py-8">${kunci ? 'Tidak ada siswa yang cocok dengan pencarian.' : saring === 'belum' ? 'Semua siswa sudah tercatat.' : 'Belum ada siswa di kelas ini.'}</td></tr>`;
    if (!aktif) { clearInterval(tPoll); clearTimeout(tQr); qBerlaku = 0; }
  }

  /* ---------- QR dinamis ---------- */
  // Hitung mundur pergantian kode QR (bar + detik).
  const detakQr = () => {
    const bar = $('#qc'), tx = $('#qcT'); if (!bar || bar.hidden || !qBerlaku) return;
    const sisa = Math.max(0, qBerlaku - Date.now()); bar.firstElementChild.style.width = Math.min(100, sisa / (qPeriode * 1000) * 100) + '%'; bar.classList.toggle('s', sisa < 8000);
    tx.textContent = sisa > 0 ? `Kode berganti dalam ${Math.ceil(sisa / 1000)} detik` : 'Memperbarui kode...';
  };
  tCd = setInterval(detakQr, 250);
  async function muatQr() {
    clearTimeout(tQr); const id = sesiId; if (!id) return;
    try {
      const q = await api(`/sesi/${id}/qr`); if (id !== sesiId) return;
      if (q.kode !== kodeKini) { kodeKini = q.kode; $('#qi').src = q.png; $('#qk').textContent = kodeRapi(q.kode); }
      $('#qi').hidden = false; $('#qk').hidden = false; $('#qs').hidden = true; $('#qc').hidden = false; $('#qcT').hidden = false;
      qPeriode = q.periodeDetik || 30; { const sisaMs = new Date(q.berlakuHingga).getTime() - Date.now(); qBerlaku = Date.now() + (sisaMs > 0 && sisaMs <= qPeriode * 1000 ? sisaMs : qPeriode * 1000); } // jam HP yang meleset tidak merusak hitungan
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
  const konfirmasi = ({ judul, isi, tombol, ikon = 'warning', bahaya = false }) => new Promise(res => {
    let ya = false;
    const dlg = dialogBaru(`<div class="p-6 grid gap-4"><div class="flex items-start gap-3"><span class="ms" style="font-size:30px;color:${bahaya ? '#DC2626' : '#C2410C'}">${ikon}</span>
      <div><h2 class="text-lg font-extrabold">${esc(judul)}</h2><div class="text-sm text-gray-600 mt-2 grid gap-2">${isi}</div></div></div>
      <div class="flex justify-end gap-2"><button type="button" class="btn" data-b>Kembali</button><button type="button" class="btn ${bahaya ? 'btn-d' : 'btn-p'}" data-y>${esc(tombol)}</button></div></div>`, 480);
    dlg.querySelector('[data-b]').onclick = () => dlg.close(); dlg.querySelector('[data-y]').onclick = () => { ya = true; dlg.close(); };
    dlg.addEventListener('close', () => res(ya));
  });
  async function tutup() {
    if (!d || sibuk) return;
    const belum = d.ringkasan?.BELUM ?? 0;
    if (!(await konfirmasi({ judul: 'Tutup sesi sekarang?', ikon: 'stop_circle', tombol: 'Ya, tutup sesi', bahaya: true,
      isi: `<p><b>${esc(d.mapel)}</b> &middot; ${esc(d.kelas.nama)}</p><p>${belum ? `<b>${belum} siswa yang belum absen</b> akan ditandai <b>Alpa</b> (kecuali yang izin/sakit sudah disetujui).` : 'Semua siswa sudah tercatat.'}</p><p>QR tidak berlaku lagi setelah sesi ditutup.</p>` }))) return;
    sibuk = true;
    try { const r = await api(`/sesi/${sesiId}/tutup`, { method: 'POST' }); toast(`Sesi ditutup. ${r.alpa} siswa ditandai Alpa.`); await muatDetail(); muatJadwal(); }
    catch (e) { galat(e); } finally { sibuk = false; }
  }
  async function batal() {
    if (!d || sibuk) return;
    if (!(await konfirmasi({ judul: 'Batalkan sesi ini?', ikon: 'undo', tombol: 'Ya, batalkan sesi', bahaya: true,
      isi: `<p><b>${esc(d.mapel)}</b> &middot; ${esc(d.kelas.nama)}</p><p>Sesi <b>dihapus</b> dan jadwal kembali berstatus &ldquo;Belum dibuka&rdquo;. Gunakan hanya bila sesi terbuka tidak sengaja.</p><p class="text-xs text-gray-500">Bila ingin menghentikan sesi yang sudah berjalan, pilih <b>Tutup sesi</b>. Membatalkan tidak bisa dilakukan setelah ada siswa yang absen.</p>` }))) return;
    sibuk = true;
    try { const r = await api(`/sesi/${sesiId}/batal`, { method: 'POST' }); toast(r.message); sesiId = null; d = null; clearTimeout(tQr); clearInterval(tPoll); $('#pn').classList.add('hidden'); await muatJadwal(); }
    catch (e) { galat(e); muatDetail(); } finally { sibuk = false; }
  }
  const CATATAN = { HADIR: 'Hadir di kelas, tidak dapat memindai QR', TERLAMBAT: 'Hadir terlambat di kelas', IZIN: 'Izin, diberitahukan kepada guru', SAKIT: 'Sakit, diberitahukan kepada guru', ALPA: 'Tidak hadir tanpa keterangan' };
  function koreksi(siswaId, awal) {
    const s = d.siswa.find(x => x.id === siswaId); if (!s) return;
    const dlg = dialogBaru(`<form class="p-6 grid gap-4"><h2 class="text-lg font-extrabold">Koreksi kehadiran</h2>
      <p class="text-sm text-gray-600"><b>${esc(s.nama)}</b> &middot; ${esc(d.mapel)}</p>
      <label class="text-sm font-semibold">Status<select name="status" class="inp mt-1">${['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA'].map(k =>
        `<option value="${k}" ${(awal || s.status) === k ? 'selected' : ''}>${esc(STATUS_LABEL[k])}</option>`).join('')}</select></label>
      <label class="text-sm font-semibold">Catatan (wajib)<textarea name="catatan" class="inp mt-1" rows="3" maxlength="300" required placeholder="Contoh: siswa tidak membawa HP, hadir di kelas">${awal ? esc(CATATAN[awal]) : ''}</textarea></label>
      <p class="er text-sm text-red-600 hidden"></p>
      <div class="flex justify-end gap-2"><button type="button" class="btn" data-b>Batal</button><button class="btn btn-p">Simpan</button></div></form>`, 460);
    dlg.querySelector('[data-b]').onclick = () => dlg.close();
    { const f = dlg.querySelector('form'); let ubah = false; f.catatan.oninput = () => { ubah = true; };
      f.status.onchange = () => { if (!ubah || !f.catatan.value.trim()) { f.catatan.value = CATATAN[f.status.value] || ''; ubah = false; } };
      if (awal) setTimeout(() => { f.catatan.focus(); f.catatan.select(); }, 50); }
    dlg.querySelector('form').onsubmit = async e => {
      e.preventDefault(); const f = e.target, tb = f.querySelector('.btn-p'); tb.disabled = true;
      try { await api(`/sesi/${sesiId}/siswa/${siswaId}`, { method: 'PUT', body: { status: f.status.value, catatan: f.catatan.value.trim() } }); dlg.close(); toast('Kehadiran dikoreksi'); muatDetail(); }
      catch (x) { const er = f.querySelector('.er'); er.textContent = errText(x); er.classList.remove('hidden'); tb.disabled = false; }
    };
  }

  root.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.buka) bukaCek(+t.dataset.buka);
    else if (t.dataset.pantau) { pantauBuka = !pantauBuka; gambarJadwal(); }
    else if (t.dataset.grup) { bukaGrup.has(t.dataset.grup) ? bukaGrup.delete(t.dataset.grup) : bukaGrup.add(t.dataset.grup); gambarJadwal(); }
    else if (t.dataset.lihat) pilih(+t.dataset.lihat);
    else if (t.dataset.k) koreksi(+t.dataset.k, t.dataset.q);
    else if (t.dataset.f) { saring = t.dataset.f; gambarPanel(); }
    else if (t.id === 'xp') tutupPanel();
    else if (t.id === 'tp') tutup();
    else if (t.id === 'bt') batal();
    else if (t.dataset.fj !== undefined) { filterJd = t.dataset.fj; gambarJadwal(); }
    else if (t.id === 'rs') { filterJd = ''; cariJd = ''; guruFilter = ''; $('#cj').value = ''; if ($('#gf')) $('#gf').value = ''; gambarJadwal(); }
    else if (t.id === 'kn') { filterJd = ''; cariJd = ''; guruFilter = ''; $('#cj').value = ''; if ($('#gf')) $('#gf').value = ''; gambarJadwal(); $('#jd .sx-now')?.closest('.sx-g')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (t.id === 'rf') { muatJadwal(); muatDetail(); }
    else if (t.id === 'fs') { const el = $('#qb'); (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.()) ?.catch?.(() => toast('Layar penuh tidak didukung browser ini')); }
  });
  if (admin) {
    try { const k = await api('/kelas?limit=100'); $('#kf').insertAdjacentHTML('beforeend', k.data.map(x => `<option value="${x.id}">${esc(x.nama)}</option>`).join('')); } catch (e) {}
    $('#kf').onchange = e => { kelasFilter = e.target.value; muatJadwal(); };
    $('#gf').onchange = e => { guruFilter = e.target.value; gambarJadwal(); };
  }
  $('#cj').oninput = e => { cariJd = e.target.value.trim(); gambarJadwal(); };
  $('#cs').oninput = e => { cariSiswa = e.target.value.trim(); if (d) gambarPanel(); };
  $('#us').onchange = e => { urut = e.target.value; if (d) gambarPanel(); };
  try { zona = (await api('/pengaturan')).zonaWaktu || zona; } catch (e) {}
  await muatJadwal();
  // Dari beranda guru: sesi.html?sesi=ID langsung membuka panel sesi tersebut.
  const qSesi = Number(new URLSearchParams(location.search).get('sesi'));
  if (qSesi) { history.replaceState(null, '', location.pathname); await pilih(qSesi); }
  let detak = 0; // tab di latar belakang tetap diperbarui tiap 60 dtk (untuk guru) supaya judul tab bisa mengingatkan
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !sibuk) muatJadwal(); });
  setInterval(() => { detak++; if (!sibuk && (!document.hidden || (!admin && detak % 2 === 0))) muatJadwal(); }, 30000); // daftar jadwal ikut diperbarui (mis. sesi ditutup otomatis)
}