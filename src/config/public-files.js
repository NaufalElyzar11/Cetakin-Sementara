'use strict';

const publicFiles = new Set([
  '404.html', 'admin.html', 'cek-pesanan.html', 'cetak-3d.html', 'clicker.html', 'index.html', 'kalkulator-daya.html', 'panduan.html', 'produk.html', 'projek.html', 'robotika.html',
  'admin.css', 'catalog.css', 'cek-pesanan.css', 'cetak-3d.css', 'clicker.css', 'guide.css', 'power.css', 'projek.css', 'styles.css',
  'admin.js', 'admin-report-core.js', 'admin-report.js', 'admin-table-core.js', 'analytics-init.js', 'app.js', 'catalog-core.js', 'catalog.js', 'cetak-3d.js', 'kits.js', 'clicker-assets.js',
  'cetak-3d-core.js', 'cetak-3d-viewer.js', 'cetak-3d-worker.js',
  'cek-pesanan.js', 'clicker-3d.js', 'clicker-core.js', 'clicker-gallery.js', 'clicker.js', 'order-status-core.js', 'contact.js', 'power-core.js', 'power.js', 'finance-core.js', 'guide-core.js', 'guide-data.js',
  'guide-index.js', 'guide.js', 'site-config.js', 'data/products-demo.csv',
  'robots.txt', 'sitemap.xml'
]);
const publicDirectories = ['assets', 'panduan'];
const publicAsset = /^assets\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:avif|gif|ico|jpe?g|png|svg|webp|ttf|woff2?)$/i;
const clicker3dAsset = /^assets\/clicker\/3d\/[a-z0-9-]+\.c3d$/;
const fontLicense = /^assets\/clicker\/[a-z0-9_-]+-OFL\.txt$/i;
const guidePage = /^panduan\/[a-z0-9-]+\.html$/;

function isPublicFile(file) {
  return publicFiles.has(file) || publicAsset.test(file) || clicker3dAsset.test(file) || fontLicense.test(file) || guidePage.test(file);
}

module.exports = { isPublicFile, publicDirectories, publicFiles };
