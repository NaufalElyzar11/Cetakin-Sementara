'use strict';

const http = require('node:http');
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const apiRouter = require('./src/routes/api.js');
const { renderProductPage } = require('./src/controllers/productPageController.js');
const { getProductSitemap } = require('./src/controllers/sitemapController.js');
const { isPublicFile } = require('./src/config/public-files.js');

const PORT = Number(process.env.PORT) || 8080;

const app = express();
app.disable('x-powered-by');
// Di Vercel, IP pengunjung ada di X-Forwarded-For dari proxy Vercel. Tanpa ini semua pengunjung
// terbaca satu IP sehingga rate limiter (login, cek status) berlaku bersama untuk semua orang.
if (process.env.VERCEL) app.set('trust proxy', 1);

// Nonaktifkan CSP & COEP bawaan agar kompatibel dengan inline SVG & OpenStreetMap iframe
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
  })
);

app.use(compression());

// Batas 6MB diperlukan untuk menerima payload foto produk Base64/WebP
app.use(cors());
app.use(express.json({ limit: '6mb' }));
app.use(express.urlencoded({ extended: true, limit: '6mb' }));

app.use('/api', apiRouter);

app.get(['/', '/index.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get(['/admin', '/admin/', '/admin.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'admin.html'));
});

app.get(['/robotika', '/robotika/', '/robotika.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'robotika.html'));
});

app.get(['/cetak-3d', '/cetak-3d/', '/cetak-3d.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'cetak-3d.html'));
});

app.get(['/clicker', '/clicker/', '/clicker.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'clicker.html'));
});

app.get(['/panduan', '/panduan/', '/panduan.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'panduan.html'));
});

app.get(['/projek', '/projek/'], (req, res) => {
  res.redirect(302, '/projek.html');
});

app.get('/projek.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'projek.html'));
});

app.get(['/gantungan-kunci', '/gantungan-kunci/', '/gantungan-kunci.html'], (req, res) => {
  res.redirect(302, '/projek.html');
});

// Diisi server agar link produk yang dibagikan menampilkan nama, harga, dan foto produknya.
app.get(['/produk', '/produk/', '/produk.html'], renderProductPage);

// Daftar alamat semua produk aktif untuk Google (dirujuk dari robots.txt).
app.get('/sitemap-produk.xml', getProductSitemap);

app.get(['/cek', '/cek/', '/cek-pesanan.html'], (req, res) => {
  res.sendFile(path.join(__dirname, 'cek-pesanan.html'));
});

app.use('/api/*', (req, res) => {
  res.status(404).json({ ok: false, error: 'Endpoint API tidak ditemukan.' });
});

app.get(/^\//, (req, res, next) => {
  const file = req.path.slice(1);
  if (!isPublicFile(file)) return next();
  const maxAge = process.env.NODE_ENV === 'production' ? '1h' : 0;
  res.sendFile(file, { root: __dirname, maxAge }, (err) => {
    if (err?.status === 404) next();
    else if (err) next(err);
  });
});

app.use((req, res) => {
  // Permintaan gambar/skrip yang salah cukup dijawab teks singkat.
  if (!req.accepts('html') || /\.(?!html$)[a-z0-9]+$/i.test(req.path)) return res.status(404).type('text').send('404 Tidak ditemukan');
  return res.status(404).sendFile(path.join(__dirname, '404.html'), (err) => {
    if (err && !res.headersSent) res.status(404).type('text').send('404 Halaman tidak ditemukan');
  });
});

app.use((err, req, res, _next) => {
  console.error('[EXPRESS ERROR]', err.message);
  if (req.path.startsWith('/api/')) {
    return res.status(err.status || 400).json({
      ok: false,
      error: err.message || 'Terjadi kesalahan pada server.'
    });
  }
  res.status(500).send('500 Internal Server Error');
});

const server = http.createServer(app);

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Cetakin Server aktif di http://localhost:${PORT}`);
  });
}

module.exports = app;
module.exports.app = app;
module.exports.server = server;
