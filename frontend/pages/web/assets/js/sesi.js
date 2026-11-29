/* Pengelola sesi absensi per mata pelajaran: daftar jadwal hari ini, buka/tutup sesi, QR dinamis, pantau siswa, koreksi manual.
   Dipakai oleh guru/sesi.html dan admin/qr.html. Wadah: <div id="sesi">. Butuh api.js, ui.js, absensi.js, layout.js (dimuat lebih dulu). */
async function mulaiSesi({ admin = false } = {}) {
  const root = document.getElementById('sesi');
  if (!root || !localStorage.getItem('token')) return;
  let zona = 'Asia/Jakarta', jadwal = [], libur = null, tanggal = '', kelasFilter = '', saring = 'semua';
  let sesiId = null, d = null, kodeKini = null, tPoll = null, tQr = null, sibuk = false, bacaSaja = false;
  // Sesi guru lain di kelas perwalian: kartu bernuansa biru dan hanya memantau (server tetap menolak buka/tutup/QR selain pengampu atau admin).
  document.head.insertAdjacentHTML('beforeend', '<style>.jd.pantau{background:#EFF6FF;border:1px dashed #60A5FA}.jd.pantau.aktif{border-color:#16A34A}.bagian-h{display:flex;align-items:center;gap:8px;font-size:17px;font-weight:800;margin:4px 0 4px}.bagian-p{font-size:13px;color:#64748B;margin-bottom:10px}.chip-pantau{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:800;color:#1D4ED8;background:#DBEAFE;border-radius:999px;padding:2px 10px}</style>');
  const $ = s => root.querySelector(s);

  root.innerHTML = `
    <div id="bar" class="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div><p id="tgl" class="font-bold"></p><p class="text-sm text-gray-500">Pilih jadwal lalu buka sesi. QR berganti otomatis tiap 30 detik.</p></div>
      <div class="flex flex-wrap gap-2">${admin ? '<select id="kf" class="inp" style="max-width:220px"><option value="">Semua kelas</option></select>' : ''}
        <button id="rf" class="btn"><span class="ms">refresh</span>Muat ulang</button></div>
    </div>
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
    const kartu = j => {
      const s = j.sesi, st = !s ? 'BELUM_DIBUKA' : s.aktif ? 'DIBUKA' : 'DITUTUP', info = `<p class="font-bold">${esc(j.mapel.nama)}</p><p class="text-sm text-gray-500">${esc(j.kelas.nama)}${j.ruang ? ' &middot; ' + esc(j.ruang) : ''}${admin ? '<br>' + esc(j.guru.nama) : ''}</p>`;
      if (!j.milik) return `<div class="jd pantau ${s?.aktif ? 'aktif' : ''}"><div class="flex items-start justify-between gap-2"><div><p class="jam">${esc(j.jamMulai)} - ${esc(j.jamSelesai)}</p>${info}
        <p class="text-sm text-gray-500">Pengajar: ${esc(j.guru.nama)}</p></div>${lencana(st)}</div>
        <div class="flex flex-wrap items-center gap-2"><span class="chip-pantau"><span class="ms" style="font-size:14px">visibility</span>Hanya memantau</span>
        ${s ? `<button class="btn" data-lihat="${s.id}"><span class="ms">fact_check</span>Lihat kehadiran</button>` : '<span class="text-xs text-gray-500">Menunggu guru pengajar membuka sesi</span>'}</div></div>`;
      const tombol = s ? `<button class="btn ${s.aktif ? 'btn-p' : ''}" data-lihat="${s.id}"><span class="ms">${s.aktif ? 'qr_code_2' : 'fact_check'}</span>${s.aktif ? 'Kelola sesi' : 'Lihat kehadiran'}</button>`
        : `<button class="btn btn-p" data-buka="${j.jadwalId}"><span class="ms">play_circle</span>Buka sesi</button>`;
      return `<div class="jd ${s?.aktif ? 'aktif' : ''}"><div class="flex items-start justify-between gap-2"><div><p class="jam">${esc(j.jamMulai)} - ${esc(j.jamSelesai)}</p>${info}</div>${lencana(st)}</div><div>${tombol}</div></div>`;
    };
    const kisi = c => `<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">${c}</div>`;
    const milikSaya = jadwal.filter(j => j.milik), pantau = jadwal.filter(j => !j.milik);
    if (!jadwal.length) { $('#libur').classList.add('hidden'); $('#jd').innerHTML = kosongHtml(); if (!admin) isiBerikutnya(); return; }
    if (!pantau.length) { $('#jd').innerHTML = kisi(milikSaya.map(kartu).join('')); return; }
    const kelasWali = [...new Set(pantau.map(j => j.kelas.nama))].join(', ');
    $('#jd').innerHTML = `<h2 class="bagian-h"><span class="ms" style="color:#16A34A">co_present</span>Sesi yang saya ajar</h2><p class="bagian-p">Jadwal mengajar Anda. Hanya di sini Anda bisa membuka sesi, menampilkan QR, dan menutup sesi.</p>
      ${milikSaya.length ? kisi(milikSaya.map(kartu).join('')) : '<p class="text-gray-500 mb-2">Tidak ada jadwal mengajar Anda hari ini.</p>'}
      <h2 class="bagian-h" style="margin-top:28px"><span class="ms" style="color:#2563EB">visibility</span>Kelas perwalian ${esc(kelasWali)} (hanya memantau)</h2>
      <p class="bagian-p">Anda wali kelas ini. Sesi di bawah diampu guru lain, jadi Anda hanya melihat apakah sesinya sudah dibuka dan siapa yang sudah absen.</p>${kisi(pantau.map(kartu).join(''))}`;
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
    else if (t.id === 'rf') { muatJadwal(); muatDetail(); }
    else if (t.id === 'fs') { const el = $('#qb'); (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.()) ?.catch?.(() => toast('Layar penuh tidak didukung browser ini')); }
  });
  if (admin) {
    try { const k = await api('/kelas?limit=100'); $('#kf').insertAdjacentHTML('beforeend', k.data.map(x => `<option value="${x.id}">${esc(x.nama)}</option>`).join('')); } catch (e) {}
    $('#kf').onchange = e => { kelasFilter = e.target.value; muatJadwal(); };
  }
  try { zona = (await api('/pengaturan')).zonaWaktu || zona; } catch (e) {}
  await muatJadwal();
  // Dari beranda guru: sesi.html?sesi=ID langsung membuka panel sesi tersebut.
  const qSesi = Number(new URLSearchParams(location.search).get('sesi'));
  if (qSesi) { history.replaceState(null, '', location.pathname); await pilih(qSesi); }
  setInterval(() => { if (!document.hidden && !sibuk) muatJadwal(); }, 30000); // daftar jadwal ikut diperbarui (mis. sesi ditutup otomatis)
}