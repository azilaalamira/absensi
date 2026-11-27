export class HttpError extends Error {
  constructor(status, message, details, kode) { super(message); this.status = status; this.details = details; this.kode = kode; }
}
export const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const conv = {
  s: v => (typeof v === 'string' && v.trim() ? v.trim() : null),
  i: v => ((typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isInteger(Number(v)) ? Number(v) : null),
  b: v => (typeof v === 'boolean' ? v : null),
  n: v => ((typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v)) ? Number(v) : null), // bilangan desimal (koordinat)
  d: v => { const x = typeof v === 'string' ? new Date(v) : null; return x && !isNaN(x) ? x : null; },
  t: v => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null),
};

/** spec: { field: 's' | 'i' | 'b' | 'd' | 't' | 'e:A|B' } ; akhiran '?' = opsional. Hanya field di spec yang diterima. */
export function parse(spec, body = {}, partial = false) {
  const data = {}, errors = {};
  for (const [key, def] of Object.entries(spec)) {
    const optional = def.endsWith('?'), type = optional ? def.slice(0, -1) : def, v = body?.[key];
    if (v === undefined) { if (!partial && !optional) errors[key] = 'wajib diisi'; continue; }
    if (v === null || v === '') { if (optional) data[key] = null; else errors[key] = 'wajib diisi'; continue; }
    const out = type.startsWith('e:') ? (type.slice(2).split('|').includes(v) ? v : null) : conv[type](v);
    if (out === null) errors[key] = 'tidak valid'; else data[key] = out;
  }
  if (Object.keys(errors).length) throw new HttpError(400, 'Data tidak valid', errors);
  return data;
}