import ExcelJS from 'exceljs';

export const MAKS_BARIS = 500;
const KOLOM = { nis: ['nis', 'nisn', 'nis/nisn'], nama: ['nama', 'nama siswa'], jk: ['jk', 'jenis kelamin', 'l/p'], kelas: ['kelas', 'nama kelas'] };
const JK = { l: 'L', 'laki-laki': 'L', 'laki laki': 'L', pria: 'L', p: 'P', perempuan: 'P', wanita: 'P' };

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

/** Baca berkas .xlsx -> [{ baris, nis, nama, jk, kelas }]. Melempar Error berpesan jelas bila format salah. */
export async function bacaExcel(buffer) {
  if (!buffer || buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) throw new Error('Berkas harus berformat Excel (.xlsx)');
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer); } catch { throw new Error('Berkas Excel tidak dapat dibaca. Gunakan format .xlsx'); }
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('Berkas Excel kosong');
  const kol = {};
  ws.getRow(1).eachCell((c, n) => {
    const h = teks(c.value).toLowerCase();
    for (const [k, alias] of Object.entries(KOLOM)) if (alias.includes(h) && !kol[k]) kol[k] = n;
  });
  const hilang = ['nis', 'nama', 'jk'].filter(k => !kol[k]);
  if (hilang.length) throw new Error(`Kolom wajib tidak ditemukan di baris pertama: ${hilang.map(k => k.toUpperCase()).join(', ')}`);
  const rows = [];
  for (let n = 2; n <= ws.rowCount; n++) {
    const r = ws.getRow(n), v = k => (kol[k] ? teks(r.getCell(kol[k]).value) : '');
    const item = { baris: n, nis: v('nis'), nama: v('nama'), jk: v('jk'), kelas: v('kelas') };
    if (item.nis || item.nama || item.jk || item.kelas) rows.push(item); // lewati baris kosong
    if (rows.length > MAKS_BARIS) throw new Error(`Maksimal ${MAKS_BARIS} baris per impor. Pecah berkas menjadi beberapa bagian`);
  }
  if (!rows.length) throw new Error('Tidak ada data siswa pada berkas');
  return rows;
}

/**
 * Validasi baris. `kelasMap`: Map(namaKelasHurufKecil -> id | null bila ambigu). `nisAda`: Set NIS/username yang sudah dipakai.
 * Mengembalikan [{ baris, nis, nama, jk, kelas, kelasId, ok, galat: [] }].
 */
export function validasi(rows, kelasMap, nisAda) {
  const terlihat = new Set();
  return rows.map(r => {
    const galat = [];
    const jk = JK[r.jk.toLowerCase()];
    if (!r.nis) galat.push('NIS wajib diisi');
    else if (!/^[A-Za-z0-9]{3,20}$/.test(r.nis)) galat.push('NIS tidak valid (3-20 huruf/angka, tanpa spasi)');
    else if (nisAda.has(r.nis)) galat.push('NIS sudah terdaftar');
    else if (terlihat.has(r.nis)) galat.push('NIS ganda di dalam berkas');
    if (r.nis) terlihat.add(r.nis);
    if (!r.nama) galat.push('Nama wajib diisi'); else if (r.nama.length > 100) galat.push('Nama terlalu panjang (maks 100 karakter)');
    if (!jk) galat.push('JK harus L atau P');
    let kelasId = null;
    if (r.kelas) {
      const id = kelasMap.get(r.kelas.toLowerCase());
      if (id === undefined) galat.push(`Kelas "${r.kelas}" tidak ditemukan pada tahun ajaran aktif`);
      else if (id === null) galat.push(`Kelas "${r.kelas}" ambigu (ada di lebih dari satu tahun ajaran aktif)`);
      else kelasId = id;
    }
    return { ...r, jk: jk || r.jk, kelasId, ok: galat.length === 0, galat };
  });
}

/** Berkas contoh untuk diunduh admin. */
export async function buatTemplate() {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Siswa');
  ws.columns = [{ header: 'NIS', key: 'nis', width: 16 }, { header: 'Nama', key: 'nama', width: 30 }, { header: 'JK', key: 'jk', width: 8 }, { header: 'Kelas', key: 'kelas', width: 14 }];
  ws.getRow(1).font = { bold: true };
  ws.getColumn('nis').numFmt = '@'; // format teks agar angka 0 di depan tidak hilang
  ws.addRow({ nis: '2026001', nama: 'Contoh Siswa', jk: 'L', kelas: 'X-A' });
  const wsInfo = wb.addWorksheet('Petunjuk');
  [['Isi satu siswa per baris pada sheet "Siswa". Jangan ubah judul kolom.'], ['NIS: 3-20 huruf/angka, unik. Password awal dibuat acak oleh sistem (dibagikan admin), wajib diganti saat login pertama.'],
    ['JK: L atau P.'], ['Kelas: opsional, harus sama dengan nama kelas pada tahun ajaran aktif.'], [`Maksimal ${MAKS_BARIS} baris per berkas.`]].forEach(x => wsInfo.addRow(x));
  wsInfo.getColumn(1).width = 90;
  return Buffer.from(await wb.xlsx.writeBuffer());
}


/** Daftar akun hasil impor (NIS + password awal) untuk dibagikan ke siswa/wali kelas. Berisi sheet "Gagal" bila ada baris yang ditolak. */
export async function buatDaftarAkun(akun, gagal) {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Akun Baru');
  ws.columns = [{ header: 'NIS (username)', key: 'nis', width: 18 }, { header: 'Nama', key: 'nama', width: 30 }, { header: 'Kelas', key: 'kelas', width: 14 }, { header: 'Password Awal', key: 'sandi', width: 18 }];
  ws.getRow(1).font = { bold: true }; ws.getColumn('nis').numFmt = '@';
  akun.forEach(a => ws.addRow({ nis: a.nis, nama: a.nama, kelas: a.kelas || '', sandi: a.passwordAwal }));
  if (gagal.length) {
    const wg = wb.addWorksheet('Gagal');
    wg.columns = [{ header: 'Baris', key: 'baris', width: 8 }, { header: 'NIS', key: 'nis', width: 18 }, { header: 'Nama', key: 'nama', width: 30 }, { header: 'Alasan', key: 'galat', width: 60 }];
    wg.getRow(1).font = { bold: true };
    gagal.forEach(g => wg.addRow({ baris: g.baris, nis: g.nis, nama: g.nama, galat: (g.galat || []).join('; ') }));
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
