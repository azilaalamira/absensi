/* Tabel CRUD yang terhubung ke API backend (cari, halaman, tambah, ubah, hapus). Konfigurasi ada di tiap halaman admin. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => (s ? s.charAt(0) + s.slice(1).toLowerCase() : '');
const AKTIF = [{ value: 'true', label: 'Aktif' }, { value: 'false', label: 'Nonaktif' }];

async function createCrud(cfg) {
  const root = document.getElementById('crud');
  let rows = [], meta = { page: 1, totalPages: 1, total: 0 }, q = '', page = 1, editId = null, timer;
  const opts = {}, cols = cfg.columns.length + 1;

  root.innerHTML = `
    <div class="flex flex-wrap gap-3 justify-between mb-4">
      <input id="q" class="inp" style="max-width:320px" placeholder="Cari ${esc(cfg.title.toLowerCase())}...">
      <button id="add" class="btn btn-p"><span class="ms">add</span>Tambah ${esc(cfg.title)}</button>
    </div>
    <div class="card overflow-x-auto"><table class="tbl"><thead><tr>
      ${cfg.columns.map(c => `<th>${esc(c.label)}</th>`).join('')}<th style="width:1%">Aksi</th></tr></thead><tbody id="tb"></tbody></table></div>
    <div id="pg" class="flex items-center justify-between mt-3 text-sm text-gray-500"></div>
    <dialog id="dlg"><form id="fm" class="p-6 grid gap-4"><h2 id="dt" class="text-lg font-extrabold"></h2><div id="ff" class="grid gap-3"></div>
      <p id="er" class="text-sm text-red-600 hidden"></p>
      <div class="flex justify-end gap-2"><button type="button" id="cn" class="btn">Batal</button><button class="btn btn-p">Simpan</button></div></form></dialog>`;
  const $ = id => root.querySelector('#' + id), dlg = $('dlg');
  const showErr = m => { $('er').textContent = m || ''; $('er').classList.toggle('hidden', !m); };

  try {
    for (const f of cfg.fields) {
      if (f.from) opts[f.key] = (await api(`/${f.from.path}?limit=100`)).data.map(x => ({ value: x.id, label: f.from.label(x) }));
      else if (f.options) opts[f.key] = f.options.map(o => (typeof o === 'string' ? { value: o, label: o } : o));
    }
  } catch (e) { toast(errText(e)); }

  const cell = (c, r) => {
    let v = c.get ? c.get(r) : r[c.key];
    if (c.bool) return `<span class="bdg ${v ? 'bdg-g' : ''}">${v ? 'Aktif' : 'Nonaktif'}</span>`;
    if (c.date && v) v = String(v).slice(0, 10);
    return esc(v);
  };
  function draw() {
    $('tb').innerHTML = rows.length ? rows.map(r => `<tr>${cfg.columns.map(c => `<td>${cell(c, r)}</td>`).join('')}
      <td class="whitespace-nowrap"><button class="btn" data-e="${r.id}"><span class="ms">edit</span></button>
      <button class="btn btn-d" data-d="${r.id}"><span class="ms">delete</span></button></td></tr>`).join('')
      : `<tr><td colspan="${cols}" class="text-center text-gray-400 py-10">Belum ada data</td></tr>`;
    const last = Math.max(1, meta.totalPages);
    $('pg').innerHTML = `<span>${meta.total} data · halaman ${meta.page} dari ${last}</span>
      <span class="flex gap-2"><button class="btn" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Sebelumnya</button>
      <button class="btn" data-p="${page + 1}" ${page >= last ? 'disabled' : ''}>Berikutnya</button></span>`;
  }
  async function load() {
    try {
      const r = await api(`/${cfg.path}?q=${encodeURIComponent(q)}&page=${page}&limit=20`);
      rows = r.data; meta = r.meta;
      if (!rows.length && page > 1) { page--; return load(); }
      draw();
    } catch (e) { $('tb').innerHTML = `<tr><td colspan="${cols}" class="text-center text-red-600 py-10">${esc(errText(e))}</td></tr>`; }
  }
  const val = (f, r) => f.bool ? String(r[f.key] ?? f.def ?? true) : f.type === 'date' ? String(r[f.key] ?? '').slice(0, 10) : (r[f.key] ?? '');
  function open(id) {
    editId = id; showErr('');
    const r = rows.find(x => x.id === id) || {};
    $('dt').textContent = (id ? 'Ubah ' : 'Tambah ') + cfg.title;
    $('ff').innerHTML = cfg.fields.map(f => {
      const v = val(f, r), req = f.optional ? '' : 'required', o = opts[f.key];
      const input = o
        ? `<select name="${f.key}" class="inp mt-1" ${req}>${f.optional ? '<option value="">- Tidak ada -</option>' : ''}${o.map(x => `<option value="${esc(x.value)}" ${String(x.value) === String(v) ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select>`
        : `<input name="${f.key}" type="${f.type || 'text'}" class="inp mt-1" value="${esc(v)}" ${req}>`;
      return `<label class="text-sm font-semibold">${esc(f.label)}${input}</label>`;
    }).join('');
    dlg.showModal();
  }

  $('q').oninput = e => { clearTimeout(timer); timer = setTimeout(() => { q = e.target.value.trim(); page = 1; load(); }, 300); };
  $('add').onclick = () => open(null);
  $('cn').onclick = () => dlg.close();
  $('pg').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { page = +b.dataset.p; load(); } };
  $('tb').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.e) open(+b.dataset.e);
    if (b.dataset.d && confirm('Hapus data ini?')) {
      try { await api(`/${cfg.path}/${b.dataset.d}`, { method: 'DELETE' }); toast('Data dihapus'); load(); }
      catch (err) { toast(errText(err)); }
    }
  };
  $('fm').onsubmit = async e => {
    e.preventDefault(); showErr('');
    const fd = new FormData(e.target), body = {};
    for (const f of cfg.fields) {
      const raw = fd.get(f.key);
      if (raw === null || raw === '') { if (f.optional) body[f.key] = null; continue; }
      body[f.key] = f.bool ? raw === 'true' : (f.from || f.type === 'number') ? Number(raw) : raw;
    }
    try {
      await api(editId ? `/${cfg.path}/${editId}` : `/${cfg.path}`, { method: editId ? 'PUT' : 'POST', body });
      dlg.close(); toast('Data tersimpan'); load();
    } catch (err) { showErr(errText(err)); }
  };
  load();
}
