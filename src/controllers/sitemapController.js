'use strict';

// Sitemap produk dibuat dari katalog, jadi produk baru langsung ikut tanpa mengubah file.
const { loadDb } = require('../config/db.js');
const { SITE_URL, isListable } = require('./productPageController.js');

const escapeXml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

function productSitemap(catalog) {
  const rows = (catalog || []).filter(isListable).map((item) => {
    const date = /^\d{4}-\d{2}-\d{2}/.exec(String(item.updated_at || ''))?.[0];
    const url = escapeXml(`${SITE_URL}/produk.html?id=${encodeURIComponent(item.id)}`);
    return `  <url><loc>${url}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>\n`;
}

async function getProductSitemap(req, res, next) {
  try {
    const xml = productSitemap((await loadDb()).catalog);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
    return res.send(xml);
  } catch (err) {
    return next(err);
  }
}

module.exports = { getProductSitemap, productSitemap };
