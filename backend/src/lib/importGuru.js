import ExcelJS from 'exceljs';

export const MAKS_BARIS = 200;
const KOLOM = { nip: ['nip', 'nip (username)', 'username'], nama: ['nama', 'nama guru'], email: ['email', 'e-mail', 'surel'] };
export const NIP_RE = /^[A-Za-z0-9._-]{3,30}$/, EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Nilai sel Excel bisa berupa teks, angka, rich text, rumus atau tautan -> jadikan teks biasa. */
function teks(v) {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map(x => x.text).join('').trim();
    if ('result' in v) return teks(v.result);
    if ('text' in v) return teks(v.text);
    return '';
  }
  return typeof v === 'number' && Number.isInteger(v) ? v.toLocaleString('fullwide', { useGrouping: false }) : String(v).trim();
}

/** Pecah teks CSV menjadi baris-baris sel. Pemisah (koma / titik koma / tab) dideteksi dari baris pertama; tanda kutip ganda didukung. */
function bacaCsv(buffer) {
  const isi = buffer.toString('utf8').replace(/^﻿/, '');
  const awal = isi.split(/\r?\n/)[0] || '';
  const pemisah = [';', '\t', ','].map(p => [p, awal.split(p).length]).sort((a, b) => b[1] - a[1])[0][0];
  const hasil = []; let sel = '', baris = [], kutip = false;
  for (let i = 0; i < isi.length; i++) {
    const c = isi[i];
    if (kutip) { if (c === '"') { if (isi[i + 1] === '"') { sel += '"'; i++; } else kutip = false; } else sel += c; }
    else if (c === '"') kutip = true;
    else if (c === pemisah) { baris.push(sel.trim()); sel = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && isi[i + 1] === '\n') i++; baris.push(sel.trim()); hasil.push(baris); baris = []; sel = ''; }
    else sel += c;
  }
  if (sel || baris.length) { baris.push(sel.trim()); hasil.push(baris); }
  return hasil;
}

/** Baca berkas .xlsx atau .csv -> [{ baris, nip, nama, email }]. */
export async function bacaBerkas(buffer, namaBerkas = '') {
  if (!buffer || !buffer.length) throw new Error('Berkas kosong');
  let tabel;
  if (buffer.length > 3 && buffer[0] === 0x50 && buffer[1] === 0x4b) {
    const wb = new ExcelJS.Workbook();
    try { await wb.xlsx.load(buffer); } catch { throw new Error('Berkas Excel tidak dapat dibaca. Gunakan format .xlsx atau .csv'); }
    const ws = wb.worksheets[0];
    if (!ws) throw new Error('Berkas Excel kosong');
    tabel = []; ws.eachRow({ includeEmpty: true }, (r, n) => { const sel = []; for (let k = 1; k <= Math.max(ws.columnCount, 3); k++) sel.push(teks(r.getCell(k).value)); tabel[n - 1] = sel; });
    tabel = Array.from(tabel, x => x || []);
  } else if (/\.csv$/i.test(namaBerkas)) tabel = bacaCsv(buffer);
  else throw new Error('Berkas harus berformat Excel (.xlsx) atau CSV (.csv)');

  const kol = {};
  (tabel[0] || []).forEach((h, i) => { const t = String(h).toLowerCase(); for (const [k, alias] of Object.entries(KOLOM)) if (alias.includes(t) && kol[k] === undefined) kol[k] = i; });
  const hilang = ['nip', 'nama'].filter(k => kol[k] === undefined);
  if (hilang.length) throw new Error(`Kolom wajib tidak ditemukan di baris pertama: ${hilang.map(k => ({ nip: 'NIP', nama: 'Nama' })[k]).join(', ')}`);
  const rows = [];
  for (let n = 1; n < tabel.length; n++) {
    const r = tabel[n] || [], v = k => (kol[k] === undefined ? '' : String(r[kol[k]] ?? '').trim());
    const item = { baris: n + 1, nip: v('nip'), nama: v('nama'), email: v('email') };
    if (item.nip || item.nama || item.email) rows.push(item);
    if (rows.length > MAKS_BARIS) throw new Error(`Maksimal ${MAKS_BARIS} baris per impor. Pecah berkas menjadi beberapa bagian`);
  }
  if (!rows.length) throw new Error('Tidak ada data guru pada berkas');
  return rows;
}

/** Validasi baris. `nipAda`: Set username (NIP) yang sudah terdaftar sebagai akun. */
export function validasi(rows, nipAda) {
  const terlihat = new Set();
  return rows.map(r => {
    const galat = [], nama = r.nama.replace(/\s+/g, ' ').trim();
    if (!r.nip) galat.push('NIP wajib diisi');
    else if (!NIP_RE.test(r.nip)) galat.push('NIP 3-30 karakter: huruf, angka, titik, strip (tanpa spasi)');
    else if (nipAda.has(r.nip)) galat.push('NIP sudah terdaftar');
    else if (terlihat.has(r.nip)) galat.push('NIP ganda di dalam berkas');
    if (r.nip) terlihat.add(r.nip);
    if (!nama) galat.push('Nama wajib diisi'); else if (nama.length > 100) galat.push('Nama terlalu panjang (maks 100 karakter)');
    if (r.email && (r.email.length > 100 || !EMAIL_RE.test(r.email))) galat.push('Format email tidak valid');
    return { ...r, nama, ok: galat.length === 0, galat };
  });
}

/** Berkas contoh untuk diunduh admin. */
export async function buatTemplate() {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Guru');
  ws.columns = [{ header: 'NIP', key: 'nip', width: 24 }, { header: 'Nama', key: 'nama', width: 36 }, { header: 'Email', key: 'email', width: 32 }];
  ws.getRow(1).font = { bold: true }; ws.getColumn('nip').numFmt = '@';
  ws.addRow({ nip: '198501012010011001', nama: 'Contoh Guru, S.Pd.', email: 'contoh@sekolah.sch.id' });
  const info = wb.addWorksheet('Petunjuk');
  [['Isi satu guru per baris pada sheet "Guru". Jangan ubah judul kolom.'], ['NIP: jadi username login guru. 3-30 karakter (huruf, angka, titik, strip), unik. Format kolom NIP sebagai Teks agar angka panjang tidak berubah.'],
    ['Nama: wajib.'], ['Email: boleh dikosongkan.'], ['Password awal dibuat otomatis dan ditampilkan SEKALI setelah impor. Guru wajib menggantinya saat login pertama.'],
    [`Maksimal ${MAKS_BARIS} baris per berkas. Format .xlsx atau .csv.`]].forEach(x => info.addRow(x));
  info.getColumn(1).width = 110;
  return Buffer.from(await wb.xlsx.writeBuffer());
}