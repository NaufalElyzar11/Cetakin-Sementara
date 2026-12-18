'use strict';

// Halaman produk dengan tag pratinjau link (Open Graph) per produk.
// WhatsApp, Facebook, dan Instagram tidak menjalankan JavaScript, jadi judul, deskripsi,
// dan foto produk harus sudah ada di HTML yang dikirim server.
const fs = require('node:fs/promises');
const path = require('node:path');
const { loadDb } = require('../config/db.js');

const SITE_URL = 'https://www.cetak-in.my.id';
const TEMPLATE = path.join(__dirname, '..', '..', 'produk.html');

const escapeAttr = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const rupiah = (amount) => `Rp${new Intl.NumberFormat('id-ID').format(Math.max(0, Math.round(Number(amount) || 0)))}`;

function findProduct(catalog, id) {
  if (!id || typeof id !== 'string' || id.length > 80) return null;
  return (catalog || []).find((item) => item && item.id === id && item.active && String(item.name || '').trim()) || null;
}

function shorten(text, max) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, '')}…`;
}

// Tag yang dipakai untuk satu produk. Foto hanya dipakai jika alamatnya https (bukan data URL).
function productMeta(product) {
  const unit = String(product.unit || 'pcs').trim().toLowerCase();
  const price = `${rupiah(product.price)}${unit && unit !== 'pcs' ? ` / ${unit}` : ''}`;
  const kind = product.type === 'robotika' ? 'Komponen robotika' : 'Gantungan kunci';
  const description = shorten(product.description, 150) || `${kind} dari Cetakin Banjarbaru. Cek stok lalu pesan lewat WhatsApp.`;
  const image = /^https:\/\/[^\s"'<>]+$/i.test(String(product.image_url || '').trim()) ? String(product.image_url).trim() : null;
  return {
    title: `${String(product.name).trim()} – ${price} | Cetakin`,
    description: `${price} · ${description}`,
    url: `${SITE_URL}/produk.html?id=${encodeURIComponent(product.id)}`,
    image,
    imageAlt: String(product.name).trim(),
  };
}

// Ganti tag di produk.html. Tag yang tidak ditemukan dibiarkan; HTML lain tidak disentuh.
function applyMeta(html, meta) {
  const attr = (value) => escapeAttr(value);
  let out = html
    .replace(/<title>[^<]*<\/title>/, `<title>${attr(meta.title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${attr(meta.description)}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${attr(meta.url)}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${attr(meta.title)}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${attr(meta.description)}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${attr(meta.url)}$2`);
  if (meta.image) {
    out = out
      .replace(/(<meta property="og:image" content=")[^"]*(">)/, `$1${attr(meta.image)}$2\n  <meta property="og:image:alt" content="${attr(meta.imageAlt)}">`)
      // Ukuran foto produk tidak diketahui; ukuran 1200×630 milik gambar umum dihapus.
      .replace(/\s*<meta property="og:image:width" content="[^"]*">/, '')
      .replace(/\s*<meta property="og:image:height" content="[^"]*">/, '')
      .replace(/(<meta name="twitter:card" content=")[^"]*(")/, '$1summary$2');
  }
  return out;
}

async function renderProductPage(req, res, next) {
  try {
    const html = await fs.readFile(TEMPLATE, 'utf8');
    const id = typeof req.query.id === 'string' ? req.query.id : '';
    let product = null;
    if (id) {
      try { product = findProduct((await loadDb()).catalog, id); }
      catch (err) { console.error('[PRODUCT PAGE]', err.message); }
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    // CDN Vercel menyimpan halaman 5 menit per alamat; browser selalu meminta ulang.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=600');
    return res.send(product ? applyMeta(html, productMeta(product)) : html);
  } catch (err) {
    return next(err);
  }
}

module.exports = { renderProductPage, productMeta, applyMeta, findProduct };
