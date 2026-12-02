import ExcelJS from 'exceljs';
import { prisma } from '../db.js';
import { HttpError } from './http.js';
import { batasJadwal } from './akses.js';
import { rekapKelas, whereSesi } from './rekap.js';
import { formatWaktu, akhirBulan } from './waktu.js';

const MAKS_BARIS = 50000;
const KODE = { HADIR: 'H', TERLAMBAT: 'T', IZIN: 'I', SAKIT: 'S', ALPA: 'A' };
const tglId = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const slug = s => String(s).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'kelas';
/** Periode untuk nama berkas: satu bulan penuh -> "2026-12", selain itu "2026-12-01_sd_2026-12-15". */
const labelPeriode = ({ dari, sampai }) => (dari.slice(8) === '01' && sampai === akhirBulan(dari) ? dari.slice(0, 7) : `${dari}_sd_${sampai}`);
function namaSheet(nama, dipakai) {
  const dasar = String(nama).replace(/[\[\]:*?/\\]/g, '-').slice(0, 28) || 'Kelas';
  let n = dasar, i = 2; while (dipakai.has(n.toLowerCase())) n = `${dasar.slice(0, 26)}-${i++}`;
  dipakai.add(n.toLowerCase()); return n;
}
const kepala = (ws, judul, baris) => {
  ws.addRow([judul]).font = { bold: true, size: 14 };
  for (const b of baris) ws.addRow([b]);
  ws.addRow([]);
};
const header = (ws, cols) => {
  const r = ws.addRow(cols);

  r.height = 25;
  r.font = {
    bold: true,
    color: { argb: 'FFFFFFFF' },
    size: 11
  };
  r.alignment = {
    horizontal: 'center',
    vertical: 'middle'
  };

  r.eachCell(c => {
    c.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF166534' }
    };

    c.border = {
      bottom: { style: 'medium', color: { argb: 'FF14532D' } }
    };
  });

  ws.views = [{ state: 'frozen', ySplit: r.number }];
  ws.autoFilter = {
    from: { row: r.number, column: 1 },
    to: { row: r.number, column: cols.length }
  };
};

const formatBaris = (ws, mulai, akhir, jumlahKolom) => {
  for (let i = mulai; i <= akhir; i++) {
    const r = ws.getRow(i);

    r.height = 21;

    if ((i - mulai) % 2 === 1) {
      r.eachCell({ includeEmpty: true }, c => {
        c.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF0FDF4' }
        };
      });
    }

    r.eachCell({ includeEmpty: true }, c => {
      c.alignment = {
        vertical: 'middle',
        horizontal: 'center'
      };

      c.border = {
        bottom: {
          style: 'hair',
          color: { argb: 'FFE2E8F0' }
        }
      };
    });
  }
};

const formatPersentase = (ws, kolom, mulai, akhir) => {
  for (let i = mulai; i <= akhir; i++) {
    const c = ws.getCell(i, kolom);
    const nilai = Number(c.value);

    if (!Number.isFinite(nilai)) continue;

    c.font = {
      bold: true,
      color: {
        argb: nilai >= 90 ? 'FF15803D'
          : nilai >= 75 ? 'FFB45309'
          : 'FFDC2626'
      }
    };

    c.alignment = {
      horizontal: 'center',
      vertical: 'middle'
    };

    c.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: {
        argb: nilai >= 90 ? 'FFDCFCE7'
          : nilai >= 75 ? 'FFFEF3C7'
          : 'FFFEE2E2'
      }
    };
  }
};

/** Membangun berkas .xlsx. Waktu ditampilkan dalam zona waktu sekolah. Hanya kelas/mapel yang boleh diakses peran (lihat `akses`). */
export async function buatEkspor({ mode, kelas, periode, mapelId, peng, akses }) {
  const wb = new ExcelJS.Workbook(); wb.creator = 'Sistem Informasi Kehadiran'; wb.created = new Date();
  const dipakai = new Set(), zona = peng.zonaWaktu, dibuat = `Dibuat: ${formatWaktu(new Date(), zona)} (${zona})`;
  const sheetBanding = mode === 'ringkasan' && kelas.length > 1 ? wb.addWorksheet('Perbandingan') : null, barisBanding = [];
  const mapel = mapelId ? (await prisma.mataPelajaran.findUnique({ where: { id: mapelId } }))?.nama : null;

  for (const k of kelas) {
    const batas = batasJadwal(akses, k.id);
    const sesi = whereSesi({ ...periode, kelasId: k.id, ...(mapelId && { mapelId }), ...batas });
    const ws = wb.addWorksheet(namaSheet(k.nama, dipakai));
    const ket = [`Periode: ${tglId(periode.dari)} s.d. ${tglId(periode.sampai)}`, `Mata pelajaran: ${mapel || 'Semua'}${batas.guruId ? ' (hanya mapel yang Anda ajar)' : ''}`, dibuat];
    const hasil = await rekapKelas({ kelasId: k.id, ...periode, mapelId, ...batas }, peng);

    if (mode === 'ringkasan') {
      kepala(ws, `Rekap Kehadiran Kelas ${k.nama}`, [...ket, `Total sesi ditutup: ${hasil.totalSesi}`]);
      header(ws, ['No', 'NIS', 'Nama', 'JK', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpa', 'Total Sesi', '% Kehadiran']);
const barisAwal = ws.rowCount + 1;

hasil.siswa.forEach((s, i) => {
  ws.addRow([
    i + 1, s.nis, s.nama, s.jk,
    s.hadir, s.terlambat, s.izin,
    s.sakit, s.alpa, s.total, s.persen ?? ''
  ]);
});

const barisAkhir = ws.rowCount;

formatBaris(ws, barisAwal, barisAkhir, 11);
formatPersentase(ws, 11, barisAwal, barisAkhir);
      barisBanding.push({ nama: k.nama, siswa: hasil.siswa.length, sesi: hasil.totalSesi, ...hasil.ringkasan, perhatian: hasil.siswa.filter(x => x.perhatian.length).length });
      const t = hasil.ringkasan; ws.addRow(['', '', 'Total', '', t.hadir, t.terlambat, t.izin, t.sakit, t.alpa, t.total, t.persen ?? '']).font = { bold: true };
      ws.columns = [6, 14, 30, 6, 9, 11, 7, 8, 7, 11, 14].map(width => ({ width }));
    } else if (mode === 'harian') {
      if (await prisma.kehadiran.count({ where: { sesi } }) > MAKS_BARIS) throw new HttpError(400, 'Data terlalu besar untuk diekspor, persempit periode');
      const rows = await prisma.kehadiran.findMany({ where: { sesi }, select: { siswaId: true, status: true, sesi: { select: { tanggal: true } } } });
      const peta = new Map(), tanggal = new Set();
      for (const r of rows) {
        const d = r.sesi.tanggal.toISOString().slice(0, 10), key = r.siswaId + '|' + d;
        tanggal.add(d);
        if (!peta.has(key)) peta.set(key, {});
        peta.get(key)[r.status] = (peta.get(key)[r.status] || 0) + 1;
      }
      const hari = [...tanggal].sort();
      kepala(ws, `Rekap Kehadiran Harian Kelas ${k.nama}`, [...ket, 'Sel berisi jumlah sesi per status pada tanggal itu: H=Hadir, T=Terlambat, I=Izin, S=Sakit, A=Alpa (contoh "H3 T1 A1").']);
      header(ws, ['No', 'NIS', 'Nama', ...hari.map(d => `${d.slice(8)}/${d.slice(5, 7)}`), 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpa', '% Kehadiran']);
      hasil.siswa.forEach((s, i) => ws.addRow([i + 1, s.nis, s.nama, ...hari.map(d => { const c = peta.get(s.id + '|' + d); return c ? Object.entries(KODE).filter(([st]) => c[st]).map(([st, kd]) => `${kd}${c[st]}`).join(' ') : ''; }), s.hadir, s.terlambat, s.izin, s.sakit, s.alpa, s.persen ?? '']));
      ws.columns = [6, 14, 30, ...hari.map(() => 11), 8, 10, 6, 7, 6, 13].map(width => ({ width }));
    } else {
      if (await prisma.kehadiran.count({ where: { sesi } }) > MAKS_BARIS) throw new HttpError(400, 'Data terlalu besar untuk diekspor, persempit periode');
      const rows = await prisma.kehadiran.findMany({ where: { sesi }, include: { siswa: true, sesi: { include: { jadwal: { include: { mapel: true, guru: true } } } } },
        orderBy: [{ sesi: { tanggal: 'asc' } }, { sesi: { jadwal: { jamMulai: 'asc' } } }, { siswa: { nama: 'asc' } }] });
      kepala(ws, `Detail Kehadiran per Sesi Kelas ${k.nama}`, ket);
      header(ws, ['Tanggal', 'Jam Mulai', 'Mata Pelajaran', 'Guru', 'NIS', 'Nama', 'Status', `Waktu Absen (${zona})`, 'Sumber', 'Catatan']);
      for (const r of rows) ws.addRow([tglId(r.sesi.tanggal.toISOString().slice(0, 10)), r.sesi.jadwal.jamMulai, r.sesi.jadwal.mapel.nama, r.sesi.jadwal.guru.nama, r.siswa.nis, r.siswa.nama, r.status, formatWaktu(r.waktuAbsen, zona), r.sumber, r.catatan || '']);
      ws.columns = [12, 10, 22, 22, 12, 28, 11, 22, 12, 36].map(width => ({ width }));
    }
  }
  if (sheetBanding) {
    kepala(sheetBanding, 'Perbandingan Kehadiran Antar Kelas', [`Periode: ${tglId(periode.dari)} s.d. ${tglId(periode.sampai)}`, `Mata pelajaran: ${mapel || 'Semua'}`, dibuat]);
    header(sheetBanding, ['No', 'Kelas', 'Siswa', 'Total Sesi', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpa', '% Kehadiran', 'Perlu Perhatian']);
    const awal = sheetBanding.rowCount + 1;
    [...barisBanding].sort((x, y) => (y.persen ?? -1) - (x.persen ?? -1)).forEach((b, i) => sheetBanding.addRow([i + 1, b.nama, b.siswa, b.sesi, b.hadir, b.terlambat, b.izin, b.sakit, b.alpa, b.persen ?? '', b.perhatian]));
    formatBaris(sheetBanding, awal, sheetBanding.rowCount, 11); formatPersentase(sheetBanding, 10, awal, sheetBanding.rowCount);
    sheetBanding.columns = [6, 20, 9, 11, 9, 11, 7, 8, 7, 14, 16].map(width => ({ width }));
  }
  /* Contoh nama: rekap-DEMO-X-A-2026-12.xlsx, rekap-semua-kelas-2026-12.xlsx, rekap-DEMO-X-A-2026-12-harian.xlsx */
  const nama = `rekap-${kelas.length === 1 ? slug(kelas[0].nama) : 'semua-kelas'}-${labelPeriode(periode)}${mode === 'ringkasan' ? '' : '-' + mode}.xlsx`;
  return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), nama };
}