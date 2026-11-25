/* Dialog koreksi kehadiran manual (dipakai dashboard dan rekap). Dimuat setelah ui.js dan absensi.js.
   Server yang menentukan siapa boleh: ADMIN, guru pengampu sesi, atau wali kelas siswa. Kepala sekolah hanya melihat, jadi tidak diberi tombolnya. */
const STATUS_KOREKSI = ['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA'];

/** onSaved dipanggil setelah koreksi tersimpan (untuk memuat ulang data di halaman). */
function dialogKoreksi({ sesiId, siswaId, nama, konteks, status, onSaved }) {
  const dlg = dialogBaru(`<form class="p-6 grid gap-4"><h2 class="text-lg font-extrabold">Koreksi kehadiran</h2>
    <p class="text-sm text-gray-600"><b>${esc(nama)}</b>${konteks ? ' &middot; ' + esc(konteks) : ''}</p>
    <label class="text-sm font-semibold">Status<select name="status" class="inp mt-1">${STATUS_KOREKSI.map(k =>
      `<option value="${k}" ${status === k ? 'selected' : ''}>${esc(STATUS_LABEL[k])}</option>`).join('')}</select></label>
    <label class="text-sm font-semibold">Catatan (wajib)<textarea name="catatan" class="inp mt-1" rows="3" maxlength="300" required placeholder="Contoh: siswa tidak membawa HP, hadir di kelas"></textarea></label>
    <p class="text-xs text-gray-500">Koreksi tercatat di log audit beserta nama Anda.</p>
    <p class="er text-sm text-red-600 hidden"></p>
    <div class="flex justify-end gap-2"><button type="button" class="btn" data-b>Batal</button><button class="btn btn-p">Simpan</button></div></form>`, 460);
  dlg.querySelector('[data-b]').onclick = () => dlg.close();
  dlg.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const f = e.target, tb = f.querySelector('.btn-p'), er = f.querySelector('.er'); tb.disabled = true; er.classList.add('hidden');
    try {
      await api(`/sesi/${sesiId}/siswa/${siswaId}`, { method: 'PUT', body: { status: f.status.value, catatan: f.catatan.value.trim() } });
      dlg.close(); toast('Kehadiran dikoreksi'); if (onSaved) onSaved();
    } catch (x) { er.textContent = errText(x); er.classList.remove('hidden'); tb.disabled = false; }
  };
}