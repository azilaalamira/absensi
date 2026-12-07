/* Jadwal pelajaran satu minggu (siswa dan guru). Wadah: <div id="jdw">. Dimuat setelah api.js, ui.js, layout.js.
   mulaiJadwal({ url, kolom }): url menghasilkan { data: [{ hari, jamMulai, jamSelesai, mapel, ruang, guru | kelas }] }; kolom 'guru' atau 'kelas' = keterangan di bawah nama mapel.
   penanda: true (halaman guru) = ringkasan hari ini di atas halaman + lencana Selesai / Berikutnya pada jadwal hari ini. */
function mulaiJadwal({ url, kolom, penanda }) {
  const root = document.getElementById('jdw'), user = getUser();
  if (!root || !user || !localStorage.getItem('token')) return;
  const HARI = ['SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'], NAMA = { SENIN: 'Senin', SELASA: 'Selasa', RABU: 'Rabu', KAMIS: 'Kamis', JUMAT: 'Jumat', SABTU: 'Sabtu' };
  const keMenit = s => { const [j, m] = String(s || '').split(':').map(Number); return (j || 0) * 60 + (m || 0); };
  let pilih = 'SEMUA';
  root.innerHTML = '<div class="d-kosong">Memuat jadwal...</div>';

  api(url).then(r => {
    const per = {}; HARI.forEach(h => { per[h] = []; }); r.data.forEach(j => per[j.hari] && per[j.hari].push(j));
    const total = r.data.length, r_data = r.data;
    if (!total) { root.innerHTML = '<div class="d-kosong">Belum ada jadwal pada tahun ajaran aktif.</div>'; return; }
    const pakai = HARI.filter(h => per[h].length || h !== 'SABTU');

    const kartuHari = (h, hariIni, menit) => {
      const aktif = h === hariIni;
      return `<div class="d-kartu" style="${aktif ? 'border:2px solid #16A34A;box-shadow:0 8px 24px -10px rgba(22,163,74,.28)' : ''}">
        <div class="d-hd" style="padding-bottom:10px;border-bottom:1px solid #f1f5f9">
          <div class="flex items-center gap-2"><b class="text-lg">${NAMA[h]}</b>${aktif ? '<span class="st st-HADIR">Hari ini</span>' : ''}</div>
          <span class="text-xs font-bold px-2.5 py-1 rounded-full ${aktif ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-500'}">${per[h].length} sesi</span>
        </div>
        <div class="d-sesi">${per[h].length ? per[h].map(j => {
          const berlangsung = aktif && menit >= keMenit(j.jamMulai) && menit < keMenit(j.jamSelesai);
          const selesai = penanda && aktif && menit >= keMenit(j.jamSelesai), berikut = penanda && aktif && j === (per[h].find(x => menit < keMenit(x.jamMulai)) || null);
          return `<div class="d-ses" style="${berlangsung ? 'background:#f0fdf4;border:1.5px solid #22c55e' : berikut ? 'background:#eff6ff;border:1.5px solid #93c5fd' : 'background:#f8fafc'}${selesai ? ';opacity:.6' : ''}">
            <span class="jm" style="background:#fff;border:1px solid ${berlangsung ? '#86efac' : '#e2e8f0'};color:${berlangsung ? '#15803d' : '#334155'};border-radius:10px;padding:6px 10px;text-align:center;min-width:104px">${esc(j.jamMulai)}&ndash;${esc(j.jamSelesai)}</span>
            <div class="mp">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <b>${esc(j.mapel)}</b>
                ${berlangsung ? '<span class="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-green-600 text-white"><span class="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>Sedang berlangsung</span>' : ''}
                ${berikut ? '<span class="inline-flex items-center text-[11px] font-extrabold px-2 py-0.5 rounded-full" style="background:#2563eb;color:#fff">Berikutnya</span>' : ''}
                ${selesai ? '<span class="inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600">Selesai</span>' : ''}
              </div>
              <span class="inline-flex items-center gap-1 mt-0.5"><span class="ms" style="font-size:14px;color:#64748b">${kolom === 'guru' ? 'person' : 'groups'}</span>${esc(j[kolom] || '-')}${j.ruang ? ` &middot; <span class="ms" style="font-size:14px;color:#64748b">meeting_room</span>${esc(j.ruang)}` : ''}</span>
            </div>
          </div>`;
        }).join('') : '<p class="text-sm text-gray-400 text-center py-6">Tidak ada pelajaran.</p>'}</div>
      </div>`;
    };

    /* Ringkasan jadwal hari ini (khusus guru) */
    const ringkasan = (hariIni, menit) => {
      if (!penanda) return '';
      const kotak = (ikon, isi) => `<div class="flex items-start gap-3 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 flex-1" style="min-width:260px"><span class="ms" style="color:#15803d;font-size:26px">${ikon}</span><div class="text-sm text-green-900">${isi}</div></div>`;
      const hari = hariIni ? per[hariIni] || [] : [];
      if (!hari.length) return kotak('event_available', `<b>Hari ini tidak ada jadwal mengajar.</b><div class="text-xs text-green-800 mt-0.5">${hariIni ? 'Gunakan waktu untuk menyiapkan materi atau memeriksa rekap kehadiran.' : 'Selamat berakhir pekan.'}</div>`);
      const kelas = [...new Set(hari.map(j => j.kelas))], lewat = hari.filter(j => menit >= keMenit(j.jamSelesai)).length, jalan = hari.filter(j => menit >= keMenit(j.jamMulai) && menit < keMenit(j.jamSelesai)).length, nanti = hari.find(j => menit < keMenit(j.jamMulai));
      const bagian = [lewat ? lewat + ' selesai' : '', jalan ? jalan + ' berlangsung' : '', hari.length - lewat - jalan ? (hari.length - lewat - jalan) + ' akan datang' : ''].filter(Boolean).join(' &middot; ');
      return kotak('today', `<b>Hari ini Anda mengajar ${hari.length} sesi di ${kelas.map(esc).join(', ')}</b><div class="text-xs text-green-800 mt-0.5">${bagian}${nanti ? ` &middot; Berikutnya: <b>${esc(nanti.mapel)}</b> (${esc(nanti.kelas)}) pukul ${esc(nanti.jamMulai)}` : ''}</div>`);
    };

    /* Tampilan agenda mingguan (layar lebar): satu baris per hari, sesi berjajar di kanan. Hari tanpa jadwal ditulis jelas, tidak ada kotak kosong. */
    if (!document.getElementById('jw-css')) document.head.insertAdjacentHTML('beforeend', `<style id="jw-css">
      .jw-ag{display:none}
      @media (min-width:900px){.jw-ag{display:grid;gap:12px}.jw-kartu{display:none!important}}
      .jw-r{display:grid;grid-template-columns:132px minmax(0,1fr);gap:14px;align-items:stretch;background:#fff;border:1px solid #e2e8f0;border-radius:20px;padding:12px;box-shadow:0 2px 14px -8px rgba(15,23,42,.18)}
      .jw-r.ini{border:2px solid #16a34a;padding:11px;box-shadow:0 10px 26px -14px rgba(22,163,74,.45)}
      .jw-d{display:flex;flex-direction:column;justify-content:center;gap:4px;padding:10px 16px;border-radius:14px;background:#f1f5f9;color:#0f172a}
      .jw-d b{font-size:17px}.jw-d small{font-size:12px;font-weight:700;color:#64748b}
      .jw-r.ini .jw-d{background:linear-gradient(135deg,#15803d,#22c55e);color:#fff}.jw-r.ini .jw-d small{color:rgba(255,255,255,.85)}
      .jw-r.sepi .jw-d{background:#f8fafc;color:#94a3b8}
      .jw-s{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:10px;align-items:stretch}
      .jw-c{display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px;align-items:center;padding:12px 14px;border-radius:14px;background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #86efac}
      .jw-t{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:92px;font-size:13px;font-weight:800;line-height:1.25;color:#334155;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:8px 10px;text-align:center}
      .jw-t small{font-size:11px;font-weight:600;color:#94a3b8}
      .jw-i{display:grid;gap:4px;min-width:0}
      .jw-i b{font-size:15px;line-height:1.25;color:#0f172a}
      .jw-m{display:flex;flex-wrap:wrap;gap:3px 14px;font-size:12.5px;color:#64748b}
      .jw-m span{display:inline-flex;align-items:center;gap:4px;min-width:0}
      .jw-m .ms{flex:none}
      .jw-c.now{background:#f0fdf4;border-color:#22c55e;border-left-color:#16a34a}.jw-c.now .jw-t{color:#15803d;border-color:#86efac}
      .jw-c.next{background:#eff6ff;border-color:#93c5fd;border-left-color:#2563eb}.jw-c.next .jw-t{color:#1d4ed8;border-color:#bfdbfe}
      .jw-c.done{opacity:.55}
      .jw-i i{font-style:normal;font-size:10.5px;font-weight:800;border-radius:99px;padding:2px 9px;width:fit-content;background:#16a34a;color:#fff}
      .jw-c.next .jw-i i{background:#2563eb}
      .jw-k{display:flex;align-items:center;gap:8px;padding:0 6px;color:#94a3b8;font-size:14px;font-weight:600}
    </style>`);
    const tabelMinggu = (hariIni, menit) => `<div class="jw-ag">${pakai.map(h => {
      const isi = per[h].slice().sort((x, y) => keMenit(x.jamMulai) - keMenit(y.jamMulai)), aktif = h === hariIni;
      return `<div class="jw-r${aktif ? ' ini' : ''}${isi.length ? '' : ' sepi'}"><div class="jw-d"><b>${NAMA[h]}</b><small>${aktif ? 'Hari ini &middot; ' : ''}${isi.length ? isi.length + ' sesi' : 'kosong'}</small></div>
        ${isi.length ? `<div class="jw-s">${isi.map(j => {
          const jalan = aktif && menit >= keMenit(j.jamMulai) && menit < keMenit(j.jamSelesai), selesai = penanda && aktif && menit >= keMenit(j.jamSelesai), berikut = penanda && aktif && j === (per[h].find(x => menit < keMenit(x.jamMulai)) || null);
          return `<div class="jw-c ${jalan ? 'now' : berikut ? 'next' : selesai ? 'done' : ''}"><div class="jw-t">${esc(j.jamMulai)}<small>s/d ${esc(j.jamSelesai)}</small></div><div class="jw-i"><b>${esc(j.mapel)}</b><div class="jw-m"><span><span class="ms" style="font-size:15px">${kolom === 'guru' ? 'person' : 'groups'}</span>${esc(j[kolom] || '-')}</span>${j.ruang ? `<span><span class="ms" style="font-size:15px">meeting_room</span>${esc(j.ruang)}</span>` : ''}</div>${jalan ? '<i>Sedang berlangsung</i>' : berikut ? '<i>Berikutnya</i>' : ''}</div></div>`;
        }).join('')}</div>` : `<div class="jw-k"><span class="ms">event_busy</span>Tidak ada jadwal ${kolom === 'kelas' ? 'mengajar' : 'pelajaran'}</div>`}</div>`;
    }).join('')}</div>`;

    const render = () => {
      const now = new Date(), hariIni = HARI[now.getDay() - 1] || '', menit = now.getHours() * 60 + now.getMinutes();
      const daftar = pilih === 'SEMUA' ? pakai : [pilih];
      const opsi = [['SEMUA', 'Semua Hari'], ...(hariIni && pakai.includes(hariIni) ? [[hariIni, 'Hari Ini (' + NAMA[hariIni] + ')']] : []), ...pakai.filter(h => h !== hariIni).map(h => [h, NAMA[h]])];
      root.innerHTML = `
        <div class="flex flex-wrap items-center justify-end gap-3 mb-4">
          ${ringkasan(hariIni, menit)}
          <div class="d-pills">${opsi.map(([k, lbl]) => `<button type="button" class="d-pill${pilih === k ? ' on' : ''}" data-h="${k}">${lbl}</button>`).join('')}</div>
        </div>
        <div class="d-grid2 ${daftar.length === 1 ? '' : 'jw-kartu'}" style="grid-template-columns:${daftar.length === 1 ? 'minmax(0,680px)' : 'repeat(auto-fill,minmax(min(100%,310px),1fr))'}">
          ${daftar.map(h => kartuHari(h, hariIni, menit)).join('')}
        </div>
        ${daftar.length === 1 ? '' : tabelMinggu(hariIni, menit)}`;
    };

    render();
    setInterval(() => { if (!document.hidden) render(); }, 30000);
    root.onclick = e => {
      const b = e.target.closest('button[data-h]');
      if (!b) return;
      pilih = b.dataset.h;
      render();
    };
  }).catch(e => { root.innerHTML = `<p class="text-center text-red-600 py-6">${esc(errText(e))}</p>`; });
}