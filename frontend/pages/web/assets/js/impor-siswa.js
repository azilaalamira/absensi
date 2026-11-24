/* Dialog impor siswa dari Excel: unduh template -> pilih berkas -> pratinjau -> simpan -> catat password awal. */
function bukaImpor(onSelesai) {
  let file = null, tersimpan = false;
  const d = dialogBaru(`<div class="p-6 grid gap-4"><h2 class="text-lg font-extrabold">Impor siswa dari Excel</h2><div id="im" class="grid gap-3"></div><p id="im-er" class="text-sm text-red-600 hidden"></p><div id="im-ft" class="flex flex-wrap justify-end gap-2 no-print"></div></div>`, 820, 'kredensial');
  const body = d.querySelector('#im'), foot = d.querySelector('#im-ft'), er = d.querySelector('#im-er');
  const err = m => { er.textContent = m || ''; er.classList.toggle('hidden', !m); };
  const tombol = (teks, kelas, fn, id) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + kelas; b.textContent = teks; if (id) b.id = id; b.onclick = fn; foot.appendChild(b); return b; };
  d.addEventListener('close', () => { if (tersimpan && onSelesai) onSelesai(); });
  const kirim = mode => { const fd = new FormData(); fd.append('file', file); return api(`/siswa/impor?mode=${mode}`, { method: 'POST', body: fd }); };

  function langkah1() {
    err(''); foot.innerHTML = '';
    body.innerHTML = `<p class="text-sm text-gray-500">Kolom: <b>NIS, Nama, JK</b> (L/P), <b>Kelas</b> (nama kelas pada tahun ajaran aktif; boleh kosong). Maksimal 500 baris, berkas .xlsx maksimal 2 MB.</p>
      <div><button type="button" id="im-tpl" class="btn"><span class="ms">download</span>Unduh template</button></div>
      <label class="text-sm font-semibold">Berkas Excel<input id="im-file" type="file" accept=".xlsx" class="inp mt-1"></label>`;
    d.querySelector('#im-tpl').onclick = async () => { try { unduhBlob(await apiBlob('/siswa/impor/template'), 'template-impor-siswa.xlsx'); } catch (e) { err(errText(e)); } };
    d.querySelector('#im-file').onchange = e => { file = e.target.files[0] || null; pv.disabled = !file; };
    tombol('Batal', '', () => d.close());
    const pv = tombol('Pratinjau', 'btn-p', async () => {
      err(''); pv.disabled = true;
      try { pratinjau(await kirim('pratinjau')); } catch (e) { err(errText(e)); pv.disabled = !file; }
    }, 'im-pv');
    pv.disabled = !file;
  }
  function pratinjau(r) {
    foot.innerHTML = '';
    body.innerHTML = `<div class="flex flex-wrap gap-2"><span class="chip">Total <b>${r.total}</b></span><span class="chip">Valid <b class="text-green-700">${r.valid}</b></span><span class="chip">Gagal <b class="text-red-600">${r.gagal}</b></span></div>
      <p class="text-sm text-gray-500">Baris yang gagal tidak akan disimpan. Perbaiki berkasnya lalu pratinjau ulang, atau simpan yang valid saja.</p>
      <div class="overflow-x-auto" style="max-height:44vh"><table class="tbl"><thead><tr><th>Baris</th><th>NIS</th><th>Nama</th><th>JK</th><th>Kelas</th><th>Status</th></tr></thead><tbody>
      ${r.baris.map(b => `<tr><td>${b.baris}</td><td>${esc(b.nis)}</td><td>${esc(b.nama)}</td><td>${esc(b.jk)}</td><td>${esc(b.kelas)}</td>
        <td>${b.ok ? '<span class="bdg bdg-g">OK</span>' : `<span class="bdg bdg-r">Gagal</span> <span class="text-xs text-red-600">${esc((b.galat || []).join('; '))}</span>`}</td></tr>`).join('')}</tbody></table></div>`;
    tombol('Ganti berkas', '', langkah1);
    const sv = tombol(`Simpan ${r.valid} siswa yang valid`, 'btn-p', async () => {
      err(''); sv.disabled = true;
      try { hasil(await kirim('simpan')); } catch (e) { err(errText(e)); sv.disabled = false; }
    }, 'im-sv');
    sv.disabled = r.valid === 0;
  }
  function hasil(r) {
    tersimpan = true; foot.innerHTML = '';
    body.innerHTML = `<div class="flex flex-wrap gap-2"><span class="chip">Berhasil <b class="text-green-700">${r.berhasil}</b></span><span class="chip">Gagal <b class="text-red-600">${r.gagal}</b></span></div>
      <p class="text-sm bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-xl p-3"><b>Catat sekarang.</b> Password awal hanya ditampilkan sekali dan tidak bisa dilihat lagi. Siswa wajib menggantinya saat login pertama.</p>
      <div id="im-kr"></div>${r.baris_gagal && r.baris_gagal.length ? `<details class="text-sm"><summary class="cursor-pointer font-semibold text-red-600">${r.baris_gagal.length} baris gagal</summary><ul class="mt-2 list-disc pl-5 text-red-600">${r.baris_gagal.map(b => `<li>Baris ${b.baris} (${esc(b.nis)}): ${esc((b.galat || []).join('; '))}</li>`).join('')}</ul></details>` : ''}`;
    if (r.akun_baru && r.akun_baru.length) isiKredensial(d.querySelector('#im-kr'), r.akun_baru.map(a => ({ nama: a.nama, kelas: a.kelas, username: a.nis, password: a.passwordAwal })));
    tombol('Sudah saya catat', 'btn-p', () => d.close());
  }
  langkah1();
}