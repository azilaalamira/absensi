/* Tabel CRUD yang terhubung ke API backend (cari, filter, halaman, tambah, ubah, hapus, aksi tambahan).
   Konfigurasi ada di tiap halaman admin. Opsi cfg:
   path, title, columns[{key|get, label, bool, date}], fields[{key, label, type, options|from, optional, bool, def, onlyCreate, onlyEdit}],
   filter{key,label,options}, buttons[{icon,label,run(reload)}], actions[{icon,title,when(r),run(r,reload)}], canEdit(r), canDelete(r), deleteMsg. */
async function createCrud(cfg) {
  const root = document.getElementById('crud');
  let rows = [], meta = { page: 1, totalPages: 1, total: 0 }, q = '', flt = cfg.filter ? new URLSearchParams(location.search).get(cfg.filter.key) || '' : '', page = 1, editId = null, timer;
  const opts = {}, cols = cfg.columns.length + 1, acts = cfg.actions || [], btns = cfg.buttons || [];
  const ok = (fn, r) => (typeof fn === 'function' ? fn(r) : true);

  root.innerHTML = `
    <div class="flex flex-wrap gap-3 justify-between mb-4">
      <div class="flex flex-wrap gap-2"><input id="q" class="inp" style="max-width:280px" placeholder="Cari ${esc(cfg.title.toLowerCase())}...">
        ${cfg.filter ? `<select id="flt" class="inp" style="max-width:200px"><option value="">${esc(cfg.filter.label)}</option>${(cfg.filter.options || []).map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</select>` : ''}</div>
      <div class="flex flex-wrap gap-2">${btns.map((b, i) => `<button class="btn" data-xb="${i}"><span class="ms">${b.icon}</span>${esc(b.label)}</button>`).join('')}
        <button id="add" class="btn btn-p"><span class="ms">add</span>Tambah ${esc(cfg.title)}</button></div>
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
    if (cfg.filter?.from) opts.__filter = (await api("/" + cfg.filter.from.path + "?limit=100")).data.map(x => ({ value: cfg.filter.from.value ? cfg.filter.from.value(x) : x.id, label: cfg.filter.from.label(x), active: cfg.filter.from.active?.(x) }));
    for (const f of cfg.fields) {
      if (f.from) opts[f.key] = (await api(`/${f.from.path}?limit=100`)).data.map(x => ({ value: x.id, label: f.from.label(x) }));
      else if (f.options) opts[f.key] = f.options.map(o => (typeof o === 'string' ? { value: o, label: o } : o));
    }
  } catch (e) { toast(errText(e)); }
  if (cfg.filter) {
    const filterOptions = opts.__filter || cfg.filter.options || [];
    $("flt").innerHTML = '<option value="">' + esc(cfg.filter.label) + '</option>' + filterOptions.map(o => '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>').join("");
    if (!flt && cfg.filter.defaultActive) flt = String(filterOptions.find(o => o.active)?.value || "");
    $("flt").value = flt;
  }

  const cell = (c, r) => {
    let v = c.get ? c.get(r) : r[c.key];
    if (c.bool) return `<span class="bdg ${v ? 'bdg-g' : ''}">${v ? 'Aktif' : 'Nonaktif'}</span>`;
    if (c.date && v) v = String(v).slice(0, 10);
    return esc(v);
  };
  const aksi = r => `<button class="btn" data-e="${r.id}" ${ok(cfg.canEdit, r) ? '' : 'hidden'} title="Ubah"><span class="ms">edit</span></button>
    ${acts.map((a, i) => (ok(a.when, r) ? `<button class="btn" data-a="${i}" data-id="${r.id}" title="${esc(a.title)}"><span class="ms">${a.icon}</span></button>` : '')).join('')}
    <button class="btn btn-d" data-d="${r.id}" ${ok(cfg.canDelete, r) ? '' : 'hidden'} title="Hapus"><span class="ms">delete</span></button>`;
  function draw() {
    $('tb').innerHTML = rows.length ? rows.map(r => `<tr>${cfg.columns.map(c => `<td>${cell(c, r)}</td>`).join('')}<td class="whitespace-nowrap">${aksi(r)}</td></tr>`).join('')
      : `<tr><td colspan="${cols}" class="text-center text-gray-400 py-10">Belum ada data</td></tr>`;
    const last = Math.max(1, meta.totalPages);
    $('pg').innerHTML = `<span>${meta.total} data &middot; halaman ${meta.page} dari ${last}</span>
      <span class="flex gap-2"><button class="btn" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Sebelumnya</button>
      <button class="btn" data-p="${page + 1}" ${page >= last ? 'disabled' : ''}>Berikutnya</button></span>`;
  }
  async function load() {
    try {
      const r = await api(`/${cfg.path}?q=${encodeURIComponent(q)}${cfg.filter && flt ? `&${cfg.filter.key}=${encodeURIComponent(flt)}` : ''}&page=${page}&limit=20`);
      rows = r.data; meta = r.meta;
      if (!rows.length && page > 1) { page--; return load(); }
      draw();
    } catch (e) { $('tb').innerHTML = `<tr><td colspan="${cols}" class="text-center text-red-600 py-10">${esc(errText(e))}</td></tr>`; }
  }
  const val = (f, r) => f.bool ? String(r[f.key] ?? f.def ?? true) : f.type === 'date' ? String(r[f.key] ?? '').slice(0, 10) : (r[f.key] ?? '');
  const aktif = () => cfg.fields.filter(f => (editId ? !f.onlyCreate : !f.onlyEdit));
  function open(id) {
    editId = id; showErr('');
    const r = rows.find(x => x.id === id) || {};
    $('dt').textContent = (id ? 'Ubah ' : 'Tambah ') + cfg.title;
    $('ff').innerHTML = aktif().map(f => {
      const v = val(f, r), req = f.optional ? '' : 'required', o = opts[f.key];
      const input = o
        ? `<select name="${f.key}" class="inp mt-1" ${req}>${f.optional ? '<option value="">- Tidak ada -</option>' : ''}${o.map(x => `<option value="${esc(x.value)}" ${String(x.value) === String(v) ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select>`
        : `<input name="${f.key}" type="${f.type || 'text'}" class="inp mt-1" value="${esc(v)}" ${req} ${f.type === 'password' ? 'autocomplete="new-password" minlength="8"' : ''}>`;
      return `<label class="text-sm font-semibold">${esc(f.label)}${input}</label>`;
    }).join('');
    dlg.showModal();
  }

  $('q').oninput = e => { clearTimeout(timer); timer = setTimeout(() => { q = e.target.value.trim(); page = 1; load(); }, 300); };
  if (cfg.filter) $('flt').onchange = e => { flt = e.target.value; page = 1; load(); };
  $('add').onclick = () => open(null);
  $('cn').onclick = () => dlg.close();
  root.querySelectorAll('[data-xb]').forEach(b => { b.onclick = () => btns[+b.dataset.xb].run(load); });
  $('pg').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { page = +b.dataset.p; load(); } };
  $('tb').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    try {
      if (b.dataset.e) open(+b.dataset.e);
      else if (b.dataset.a !== undefined) await acts[+b.dataset.a].run(rows.find(r => r.id === +b.dataset.id), load);
      else if (b.dataset.d && confirm(typeof cfg.deleteMsg === 'function' ? cfg.deleteMsg(rows.find(r => r.id === +b.dataset.d)) : cfg.deleteMsg || 'Hapus data ini?')) { await api(`/${cfg.path}/${b.dataset.d}`, { method: 'DELETE' }); toast('Data dihapus'); window.dispatchEvent(new CustomEvent('crud-data-changed', { detail: { path: cfg.path } })); load(); }
    } catch (err) { toast(errText(err)); }
  };
  $('fm').onsubmit = async e => {
    e.preventDefault(); showErr('');
    const fd = new FormData(e.target), body = {};
    for (const f of aktif()) {
      const raw = fd.get(f.key);
      if (raw === null || raw === '') { if (f.optional) body[f.key] = null; continue; }
      body[f.key] = f.bool ? raw === 'true' : (f.from || f.type === 'number') ? Number(raw) : raw;
    }
    try {
      const res = await api(editId ? `/${cfg.path}/${editId}` : `/${cfg.path}`, { method: editId ? 'PUT' : 'POST', body });
      dlg.close(); toast('Data tersimpan'); window.dispatchEvent(new CustomEvent('crud-data-changed', { detail: { path: cfg.path } })); load();
      // Akun siswa/guru baru: password awal hanya ada di jawaban ini, jadi langsung ditampilkan ke admin.
      if (res && res.passwordAwal) tampilKredensial([{ nama: res.nama, username: res.nis || res.nip || res.username, password: res.passwordAwal }], 'Akun baru dibuat');
    } catch (err) { showErr(errText(err)); }
  };
  load();
}