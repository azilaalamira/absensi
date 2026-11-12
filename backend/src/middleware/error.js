import { HttpError } from '../lib/http.js';

export const notFound = (req, res) => res.status(404).json({ message: 'Endpoint tidak ditemukan' });

export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message, errors: err.details, code: err.kode });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'JSON tidak valid' });
  if (err.name === 'MulterError') return res.status(400).json({ message: err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran berkas terlalu besar (maksimal 2 MB)' : 'Unggahan berkas tidak valid' });
  if (err.code === 'P2002') return res.status(409).json({ message: 'Data sudah ada (duplikat)', fields: err.meta?.target });
  if (err.code === 'P2025') return res.status(404).json({ message: 'Data tidak ditemukan' });
  if (err.code === 'P2003') return res.status(409).json({ message: 'Data terkait tidak valid atau masih dipakai data lain' });
  if (err.name === 'PrismaClientValidationError') return res.status(400).json({ message: 'Data tidak valid' });
  console.error(err);
  res.status(500).json({ message: 'Terjadi kesalahan pada server' });
}
