'use strict';

// Unggah foto produk dari admin. Di produksi foto disimpan di Supabase Storage (bucket publik),
// sehingga database hanya menyimpan alamatnya. Saat pengembangan lokal tanpa Supabase, foto ditulis ke
// assets/catalog/uploads/. Jika keduanya tidak tersedia, server menjawab 501 dan admin.js memakai cara lama
// (foto disimpan sebagai data base64 di database).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || process.env.SUPABASE_ANON_KEY || '';
const BUCKET = process.env.SUPABASE_BUCKET || 'produk';
const runningOnVercel = process.env.VERCEL === '1';
const LOCAL_DIR = path.join(__dirname, '..', '..', 'assets', 'catalog', 'uploads');
const MAX_BYTES = 3 * 1024 * 1024;
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function parseImage(dataUrl) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!match) return null;
  const bytes = Buffer.from(match[2], 'base64');
  // Periksa tanda tangan file agar yang diunggah benar-benar gambar.
  const signature = { 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47] }[match[1]];
  if (signature && !signature.every((b, i) => bytes[i] === b)) return null;
  if (match[1] === 'image/webp' && bytes.toString('ascii', 8, 12) !== 'WEBP') return null;
  return { type: match[1], ext: TYPES[match[1]], bytes };
}

function fileName(ext) {
  const day = new Date().toISOString().slice(0, 10);
  return `${day}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
}

async function uploadProductImage(req, res, next) {
  try {
    if (!['owner', 'admin_3d', 'admin_robotika'].includes(req.user?.role)) return res.status(403).json({ ok: false, error: 'Akses ditolak.' });
    const image = parseImage(req.body?.dataUrl);
    if (!image) return res.status(400).json({ ok: false, error: 'File harus berupa foto JPG, PNG, atau WebP.' });
    if (image.bytes.length > MAX_BYTES) return res.status(413).json({ ok: false, error: 'Foto terlalu besar (maksimal 3 MB setelah dikompres).' });
    const name = fileName(image.ext);

    if (SUPABASE_URL && SUPABASE_KEY) {
      const objectPath = `katalog/${name}`;
      const upload = await fetch(`${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(BUCKET)}/${objectPath}`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': image.type, 'cache-control': '31536000', 'x-upsert': 'false' },
        body: image.bytes
      });
      if (!upload.ok) {
        const text = await upload.text();
        console.error('[UPLOAD] Supabase Storage gagal:', upload.status, text);
        // Bucket belum dibuat atau kunci tidak berhak menulis: 501 agar admin.js memakai cara lama.
        const notReady = upload.status < 500;
        return res.status(notReady ? 501 : 502).json({ ok: false, storage: false, error: notReady ? `Bucket "${BUCKET}" belum siap di Supabase Storage.` : 'Gagal mengunggah foto ke penyimpanan. Coba lagi.' });
      }
      return res.status(201).json({ ok: true, url: `${SUPABASE_URL}/storage/v1/object/public/${encodeURIComponent(BUCKET)}/${objectPath}` });
    }

    if (!runningOnVercel) {
      fs.mkdirSync(LOCAL_DIR, { recursive: true });
      fs.writeFileSync(path.join(LOCAL_DIR, name), image.bytes);
      return res.status(201).json({ ok: true, url: `./assets/catalog/uploads/${name}` });
    }

    return res.status(501).json({ ok: false, storage: false, error: 'Penyimpanan foto belum diatur.' });
  } catch (err) {
    next(err);
  }
}

module.exports = { uploadProductImage, parseImage };
