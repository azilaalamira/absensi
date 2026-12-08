import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { authRouter } from './routes/auth.js';
import { pengguna } from './routes/pengguna.js';
import { imporSiswa } from './routes/imporSiswa.js';
import { imporMapel } from './routes/imporMapel.js';
import { imporKelas } from './routes/imporKelas.js';
import { imporGuru } from './routes/imporGuru.js';
import { siswaMassal } from './routes/siswaMassal.js';
import { sesi } from './routes/sesi.js';
import { rekap } from './routes/rekap.js';
import { dashboard } from './routes/dashboard.js';
import { audit } from './routes/audit.js';
import { pengajuan } from './routes/pengajuan.js';
import { saya, absen } from './routes/saya.js';
import { master } from './routes/master.js';
import { foto } from './routes/foto.js';
import { publik } from './routes/publik.js';
import { notFound, errorHandler } from './middleware/error.js';

export const app = express();
// Di belakang reverse proxy (Nginx, Cloudflare) set TRUST_PROXY=1; tanpa ini semua pengguna terlihat berasal dari satu IP sehingga pembatas login memblokir satu sekolah sekaligus.
if (process.env.TRUST_PROXY) app.set('trust proxy', /^\d+$/.test(process.env.TRUST_PROXY) ? Number(process.env.TRUST_PROXY) : process.env.TRUST_PROXY);
// Frontend (folder ../frontend) ikut disajikan dari server ini, sehingga halaman dan API satu alamat: cukup SATU tunnel/domain untuk uji coba,
// tanpa CORS dan tanpa :3000. Dipasang sebelum helmet() karena CSP bawaan helmet memblokir skrip inline dan CDN yang dipakai halaman.
// Nonaktifkan dengan SERVE_FRONTEND=0 bila frontend dilayani server lain (Nginx, Pages, dsb).
const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend');
if (process.env.SERVE_FRONTEND !== '0' && fs.existsSync(frontendDir)) {
  // Semua halaman ditandai "jangan diterjemahkan": browser HP (Chrome/Opera/Samsung) kadang menerjemahkan otomatis dan mengubah nama ikon
  // (mis. arrow_forward -> "PANAH_MAJU") sehingga ikon berubah menjadi teks panjang dan tata letak rusak. Ditambahkan di sini agar tidak perlu mengubah tiap file HTML.
  app.get(/^\/frontend\/.+\.html$/i, (req, res, next) => {
    const berkas = path.resolve(frontendDir, '.' + decodeURIComponent(req.path).slice('/frontend'.length));
    if (!berkas.startsWith(frontendDir + path.sep)) return next();
    fs.readFile(berkas, 'utf8', (err, html) => {
      if (err) return next();
      html = html.replace(/<html(?![^>]*\btranslate=)/i, '<html translate="no"').replace(/<head([^>]*)>/i, '<head$1><meta name="google" content="notranslate">');
      res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Language': 'id', 'Cache-Control': 'no-cache' }).send(html);
    });
  });
  app.use('/frontend', express.static(frontendDir, { index: false }));
  app.get('/', (req, res) => res.redirect('/frontend/pages/landing/index.html'));
}
app.use(helmet());
app.use(cors({ origin: (process.env.CORS_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean) }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/publik', publik); // tanpa login, hanya angka agregat
app.use('/api/auth', authRouter);
app.use('/api/pengguna', pengguna);
app.use('/api/siswa/impor', imporSiswa); // harus sebelum master agar tidak ditangkap /siswa/:id
app.use('/api/mapel/impor', imporMapel); // idem: sebelum master agar tidak ditangkap /mapel/:id
app.use('/api/kelas/impor', imporKelas); // idem: sebelum master agar tidak ditangkap /kelas/:id
app.use('/api/guru/impor', imporGuru); // idem: sebelum master agar tidak ditangkap /guru/:id
app.use('/api/siswa', siswaMassal); // aksi massal siswa (pindah kelas, naik kelas, reset, ekspor): sebelum master
app.use('/api/sesi', sesi);
app.use('/api/saya', saya);
app.use('/api/pengajuan', pengajuan);
app.use('/api/foto', foto);
app.use('/api/rekap', rekap);
app.use('/api/dashboard', dashboard);
app.use('/api/audit', audit);
app.use('/api/absen', absen);
app.use('/api', master);

app.use(notFound);
app.use(errorHandler);