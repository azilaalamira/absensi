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