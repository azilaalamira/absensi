import ExcelJS from 'exceljs';

export const MAKS_BARIS = 200;
const KOLOM = {
  kode: ['kode', 'kode mapel', 'kode mata pelajaran'],
  nama: ['nama', 'nama mapel', 'nama mata pelajaran'],
  jam: ['jam', 'jam per minggu', 'jam/minggu', 'jp', 'alokasi', 'alokasi jam'],
  kelompok: ['kelompok', 'kategori'],
};
const KELOMPOK = { umum: 'UMUM', kejuruan: 'KEJURUAN', produktif: 'KEJURUAN' };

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
  return String(v).trim();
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

/** Baca berkas .xlsx atau .csv -> [{ baris, kode, nama, jam, kelompok }]. Melempar Error berpesan jelas bila format salah. */
export async function bacaBerkas(buffer, namaBerkas = '') {
  if (!buffer || !buffer.length) throw new Error('Berkas kosong');
  let tabel; // array of array teks, baris pertama = judul
  if (buffer.length > 3 && buffer[0] === 0x50 && buffer[1] === 0x4b) {
    const wb = new ExcelJS.Workbook();
    try { await wb.xlsx.load(buffer); } catch { throw new Error('Berkas Excel tidak dapat dibaca. Gunakan format .xlsx atau .csv'); }
    const ws = wb.worksheets[0];
    if (!ws) throw new Error('Berkas Excel kosong');
    tabel = []; ws.eachRow({ includeEmpty: true }, (r, n) => { const sel = []; for (let k = 1; k <= Math.max(ws.columnCount, 6); k++) sel.push(teks(r.getCell(k).value)); tabel[n - 1] = sel; });
    tabel = Array.from(tabel, x => x || []);
  } else if (/\.csv$/i.test(namaBerkas)) tabel = bacaCsv(buffer);
  else throw new Error('Berkas harus berformat Excel (.xlsx) atau CSV (.csv)');

  const kol = {};
  (tabel[0] || []).forEach((h, i) => { const t = String(h).toLowerCase(); for (const [k, alias] of Object.entries(KOLOM)) if (alias.includes(t) && kol[k] === undefined) kol[k] = i; });
  const hilang = ['kode', 'nama', 'jam'].filter(k => kol[k] === undefined);
  if (hilang.length) throw new Error(`Kolom wajib tidak ditemukan di baris pertama: ${hilang.map(k => ({ kode: 'Kode', nama: 'Nama', jam: 'Jam per Minggu' })[k]).join(', ')}`);
  const rows = [];
  for (let n = 1; n < tabel.length; n++) {
    const r = tabel[n] || [], v = k => (kol[k] === undefined ? '' : String(r[kol[k]] ?? '').trim());
    const item = { baris: n + 1, kode: v('kode'), nama: v('nama'), jam: v('jam'), kelompok: v('kelompok') };
    if (item.kode || item.nama || item.jam || item.kelompok) rows.push(item); // lewati baris kosong
    if (rows.length > MAKS_BARIS) throw new Error(`Maksimal ${MAKS_BARIS} baris per impor. Pecah berkas menjadi beberapa bagian`);
  }
  if (!rows.length) throw new Error('Tidak ada data mata pelajaran pada berkas');
  return rows;
}

/** Validasi baris. `kodeAda`: Set kode (huruf besar) yang sudah terdaftar. -> [{ baris, kode, nama, jam, kelompok, ok, galat: [] }] */
export function validasi(rows, kodeAda) {
  const terlihat = new Set();
  return rows.map(r => {
    const galat = [], kode = r.kode.toUpperCase(), jam = Number(String(r.jam).replace(',', '.'));
    if (!kode) galat.push('Kode wajib diisi');
    else if (!/^[A-Z0-9._-]{2,20}$/.test(kode)) galat.push('Kode tidak valid (2-20 huruf/angka/titik/strip, tanpa spasi)');
    else if (kodeAda.has(kode)) galat.push('Kode sudah terdaftar');
    else if (terlihat.has(kode)) galat.push('Kode ganda di dalam berkas');
    if (kode) terlihat.add(kode);
    if (!r.nama) galat.push('Nama wajib diisi'); else if (r.nama.length > 100) galat.push('Nama terlalu panjang (maks 100 karakter)');
    if (!r.jam || !Number.isInteger(jam) || jam < 1 || jam > 40) galat.push('Jam per minggu harus bilangan bulat 1-40');
    const kelompok = r.kelompok ? KELOMPOK[r.kelompok.toLowerCase()] : 'UMUM';
    if (!kelompok) galat.push('Kelompok harus Umum atau Kejuruan');
    return { ...r, kode, jam: Number.isInteger(jam) ? jam : r.jam, kelompok: kelompok || r.kelompok, ok: galat.length === 0, galat };
  });
}

/** Berkas contoh untuk diunduh admin. */
export async function buatTemplate() {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Mata Pelajaran');
  ws.columns = [{ header: 'Kode', key: 'kode', width: 14 }, { header: 'Nama', key: 'nama', width: 34 }, { header: 'Jam per Minggu', key: 'jam', width: 16 }, { header: 'Kelompok', key: 'kelompok', width: 14 }];
  ws.getRow(1).font = { bold: true };
  ws.addRow({ kode: 'MTK', nama: 'Matematika', jam: 4, kelompok: 'Umum' });
  ws.addRow({ kode: 'PBO', nama: 'Pemrograman Berorientasi Objek', jam: 6, kelompok: 'Kejuruan' });
  const info = wb.addWorksheet('Petunjuk');
  [['Isi satu mata pelajaran per baris pada sheet "Mata Pelajaran". Jangan ubah judul kolom.'], ['Kode: 2-20 huruf/angka (otomatis huruf besar), unik.'], ['Jam per Minggu: bilangan bulat 1-40 (jam pelajaran per minggu).'],
    ['Kelompok: Umum atau Kejuruan. Boleh dikosongkan (dianggap Umum).'], [`Maksimal ${MAKS_BARIS} baris per berkas. Format .xlsx atau .csv.`]].forEach(x => info.addRow(x));
  info.getColumn(1).width = 90;
  return Buffer.from(await wb.xlsx.writeBuffer());
}