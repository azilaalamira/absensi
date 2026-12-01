import ExcelJS from 'exceljs';

export const MAKS_BARIS = 200;
const KOLOM = {
  nama: ['nama', 'nama kelas', 'kelas'],
  tingkat: ['tingkat'],
  jurusan: ['jurusan', 'program keahlian', 'kompetensi keahlian'],
  nip: ['nip', 'nip wali', 'nip wali kelas', 'wali', 'wali kelas'],
};
const TINGKAT = { x: 'X', 10: 'X', xi: 'XI', 11: 'XI', xii: 'XII', 12: 'XII' };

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

/** Baca berkas .xlsx atau .csv -> [{ baris, nama, tingkat, jurusan, nip }]. Melempar Error berpesan jelas bila format salah. */
export async function bacaBerkas(buffer, namaBerkas = '') {
  if (!buffer || !buffer.length) throw new Error('Berkas kosong');
  let tabel;
  if (buffer.length > 3 && buffer[0] === 0x50 && buffer[1] === 0x4b) {
    const wb = new ExcelJS.Workbook();
    try { await wb.xlsx.load(buffer); } catch { throw new Error('Berkas Excel tidak dapat dibaca. Gunakan format .xlsx atau .csv'); }
    const ws = wb.worksheets[0];
    if (!ws) throw new Error('Berkas Excel kosong');
    tabel = []; ws.eachRow({ includeEmpty: true }, (r, n) => { const sel = []; for (let k = 1; k <= Math.max(ws.columnCount, 4); k++) sel.push(teks(r.getCell(k).value)); tabel[n - 1] = sel; });
    tabel = Array.from(tabel, x => x || []);
  } else if (/\.csv$/i.test(namaBerkas)) tabel = bacaCsv(buffer);
  else throw new Error('Berkas harus berformat Excel (.xlsx) atau CSV (.csv)');

  const kol = {};
  (tabel[0] || []).forEach((h, i) => { const t = String(h).toLowerCase(); for (const [k, alias] of Object.entries(KOLOM)) if (alias.includes(t) && kol[k] === undefined) kol[k] = i; });
  const hilang = ['nama', 'tingkat'].filter(k => kol[k] === undefined);
  if (hilang.length) throw new Error(`Kolom wajib tidak ditemukan di baris pertama: ${hilang.map(k => ({ nama: 'Nama Kelas', tingkat: 'Tingkat' })[k]).join(', ')}`);
  const rows = [];
  for (let n = 1; n < tabel.length; n++) {
    const r = tabel[n] || [], v = k => (kol[k] === undefined ? '' : String(r[kol[k]] ?? '').trim());
    const item = { baris: n + 1, nama: v('nama'), tingkat: v('tingkat'), jurusan: v('jurusan'), nip: v('nip') };
    if (item.nama || item.tingkat || item.jurusan || item.nip) rows.push(item);
    if (rows.length > MAKS_BARIS) throw new Error(`Maksimal ${MAKS_BARIS} baris per impor. Pecah berkas menjadi beberapa bagian`);
  }
  if (!rows.length) throw new Error('Tidak ada data kelas pada berkas');
  return rows;
}

/**
 * Validasi baris.
 *  namaAda : Set nama kelas (huruf kecil) yang sudah ada di tahun ajaran tujuan
 *  guruByNip: Map nip -> { id, nama, aktif }
 *  waliAda : Map guruId -> nama kelas yang sudah diwali guru itu di tahun ajaran tujuan
 */
export function validasi(rows, namaAda, guruByNip, waliAda) {
  const terlihat = new Set(), waliTerlihat = new Map();
  return rows.map(r => {
    const galat = [], nama = r.nama.replace(/\s+/g, ' ').trim(), kunci = nama.toLowerCase(), tingkat = TINGKAT[r.tingkat.toLowerCase()];
    if (!nama) galat.push('Nama kelas wajib diisi');
    else if (nama.length > 50) galat.push('Nama kelas terlalu panjang (maks 50 karakter)');
    else if (namaAda.has(kunci)) galat.push('Nama kelas sudah ada di tahun ajaran ini');
    else if (terlihat.has(kunci)) galat.push('Nama kelas ganda di dalam berkas');
    if (nama) terlihat.add(kunci);
    if (!tingkat) galat.push('Tingkat harus X, XI, atau XII');
    if (r.jurusan.length > 100) galat.push('Jurusan terlalu panjang (maks 100 karakter)');
    let wali = null, waliGuruId = null;
    if (r.nip) {
      const g = guruByNip.get(r.nip);
      if (!g) galat.push(`NIP wali ${r.nip} tidak ditemukan`);
      else if (!g.aktif) galat.push(`${g.nama} tidak aktif`);
      else if (waliAda.has(g.id)) galat.push(`${g.nama} sudah menjadi wali kelas ${waliAda.get(g.id)}`);
      else if (waliTerlihat.has(g.id)) galat.push(`${g.nama} sudah menjadi wali ${waliTerlihat.get(g.id)} di berkas ini`);
      else { wali = g.nama; waliGuruId = g.id; waliTerlihat.set(g.id, nama || `baris ${r.baris}`); }
    }
    return { ...r, nama, tingkat: tingkat || r.tingkat, wali, waliGuruId, ok: galat.length === 0, galat };
  });
}

/** Berkas contoh untuk diunduh admin. */
export async function buatTemplate() {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Kelas');
  ws.columns = [{ header: 'Nama Kelas', key: 'nama', width: 18 }, { header: 'Tingkat', key: 'tingkat', width: 10 }, { header: 'Jurusan', key: 'jurusan', width: 44 }, { header: 'NIP Wali Kelas', key: 'nip', width: 22 }];
  ws.getRow(1).font = { bold: true };
  ws.getColumn('nip').numFmt = '@';
  ws.addRow({ nama: 'X RPL 1', tingkat: 'X', jurusan: 'Pengembangan Perangkat Lunak dan Gim', nip: '' });
  ws.addRow({ nama: 'XI TKJ 1', tingkat: 'XI', jurusan: 'Teknik Jaringan Komputer dan Telekomunikasi', nip: '' });
  const info = wb.addWorksheet('Petunjuk');
  [['Isi satu kelas per baris pada sheet "Kelas". Jangan ubah judul kolom.'], ['Nama Kelas: unik di dalam tahun ajaran yang dipilih saat impor.'], ['Tingkat: X, XI, atau XII.'],
    ['Jurusan: boleh dikosongkan.'], ['NIP Wali Kelas: boleh dikosongkan. Harus NIP guru aktif yang belum menjadi wali kelas lain pada tahun ajaran yang sama.'],
    [`Maksimal ${MAKS_BARIS} baris per berkas. Format .xlsx atau .csv. Tahun ajaran tujuan dipilih di layar impor, bukan di berkas.`]].forEach(x => info.addRow(x));
  info.getColumn(1).width = 100;
  return Buffer.from(await wb.xlsx.writeBuffer());
}