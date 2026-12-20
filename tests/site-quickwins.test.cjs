'use strict';

// Sitemap produk, data terstruktur, hitungan klik WhatsApp, kategori baku, dan halaman 404.
const fs = require('node:fs');
const path = require('node:path');
const { createServer } = require('node:http');
const { once } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');
const page = require('../src/controllers/productPageController.js');
const { productSitemap } = require('../src/controllers/sitemapController.js');
const { canonicalCategory } = require('../src/services/categories.js');
const clicks = require('../src/services/wa-clicks.js');
const { readSideDoc } = require('../src/config/db.js');
const handleVercel = require('../api/index.js');

const root = path.join(__dirname, '..');
const schemaOf = (html) => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);

test('kategori lama dan beda huruf disatukan, kategori baru dibiarkan', () => {
  assert.equal(canonicalCategory('aktuator'), 'Motor & Servo');
  assert.equal(canonicalCategory('Baterai'), 'Baterai & Holder');
  assert.equal(canonicalCategory('isolasi Kabel'), 'Isolasi Kabel');
  assert.equal(canonicalCategory(' Push  Button '), 'Saklar & Push Button');
  assert.equal(canonicalCategory('Modul Relay'), 'Modul Relay');
  assert.equal(canonicalCategory(undefined), '');
});

test('data terstruktur produk memuat harga dan stok, dan teksnya tidak bisa menutup script', () => {
  const template = fs.readFileSync(path.join(root, 'produk.html'), 'utf8');
  const product = { id: 'sg90', type: 'robotika', category: 'aktuator', name: 'Servo </script><b>$& SG90', price: 15000, stock: 0, active: true, image_url: 'https://x.test/a.webp', description: 'Servo mini', cost_price: 9999 };
  const meta = page.productMeta(product);
  const html = page.applyMeta(template, { ...meta, schema: page.productSchema(product, meta) });
  const schema = schemaOf(html);
  assert.equal(schema.name, product.name);
  assert.equal(schema.category, 'Motor & Servo');
  assert.equal(schema.offers.price, '15000');
  assert.equal(schema.offers.priceCurrency, 'IDR');
  assert.match(schema.offers.availability, /OutOfStock$/);
  assert.doesNotMatch(html, /9999/, 'HPP tidak boleh ikut');
  assert.match(page.productSchema({ ...product, stock: 2 }).offers.availability, /InStock$/);
});

test('sitemap hanya memuat produk yang tampil di katalog', () => {
  const xml = productSitemap([
    { id: 'a&b', type: 'robotika', category: 'Sensor', name: 'A', active: true, updated_at: '2026-12-01' },
    { id: 'mati', type: 'robotika', category: 'Sensor', name: 'B', active: false },
    { id: 'tanpa-kategori', type: 'robotika', category: ' ', name: 'C', active: true },
  ]);
  assert.equal(xml.match(/<url>/g).length, 1);
  assert.match(xml, /id=a%26b<\/loc><lastmod>2026-12-01</);
});

test('klik WhatsApp dihitung per hari dan diringkas 30 hari', () => {
  const now = Date.parse('2026-12-19T03:00:00Z');
  assert.equal(clicks.dayOf(Date.parse('2026-12-18T17:00:00Z')), '2026-12-19', 'tanggal mengikuti WITA');
  assert.equal(clicks.sourceKey({ page: 'clicker' }), 'page:clicker');
  assert.equal(clicks.sourceKey({ product: '01-044' }), 'product:01-044');
  assert.equal(clicks.sourceKey({ cart: true }), 'cart');
  for (const bad of [null, {}, { page: 'constructor' }, { page: 'x' }, { product: '<b>' }, { product: 'a'.repeat(61) }]) assert.equal(clicks.sourceKey(bad), null);

  let doc = null;
  for (const key of ['product:01-044', 'product:01-044', 'cart', 'page:clicker', 'product:palsu']) doc = clicks.addClick(doc, key, '2026-12-19');
  doc = clicks.addClick(doc, 'cart', '2026-10-01');
  const result = clicks.report([doc, null], [{ id: '01-044', name: 'HC-SR04' }], { now });
  assert.equal(result.total, 4, 'kode palsu dan hari lama tidak dihitung');
  assert.deepEqual(result.products, [{ id: '01-044', name: 'HC-SR04', count: 2 }]);
  assert.deepEqual(result.sources[0], { name: 'Halaman produk', count: 2 });

  let full = { days: { d: Object.fromEntries(Array.from({ length: clicks.MAX_KEYS_PER_DAY }, (_, i) => [`product:${i}`, 1])) } };
  assert.equal(clicks.addClick(full, 'product:baru', 'd'), null);
  assert.equal(clicks.addClick(full, 'product:1', 'd').days.d['product:1'], 2);
});

test('server: sitemap, klik, noindex produk hilang, dan halaman 404', async (t) => {
  const name = clicks.docName(clicks.dayOf());
  const file = path.join(root, 'data', 'side', `${name}.json`);
  const before = fs.existsSync(file) ? fs.readFileSync(file) : null;
  const server = createServer(handleVercel);
  t.after(() => {
    server.close();
    if (before) fs.writeFileSync(file, before); else fs.rmSync(file, { force: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  const sitemap = await fetch(`${base}/sitemap-produk.xml`);
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.headers.get('content-type'), /xml/);
  const listed = (await sitemap.text()).match(/<url>/g).length;
  const catalog = await (await fetch(`${base}/api/catalog`)).json();
  assert.equal(listed, catalog.products.length);
  assert.ok(!catalog.products.some((p) => p.type === 'robotika' && p.category !== canonicalCategory(p.category)));

  const post = (body) => fetch(`${base}/api/wa-click`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const count = async () => (await readSideDoc(name))?.days?.[clicks.dayOf()]?.['page:projek'] || 0;
  const start = await count();
  assert.equal((await post({ page: 'projek' })).status, 204);
  assert.equal(await count(), start + 1);
  assert.equal((await post({ page: 'tidak-dikenal' })).status, 400);
  assert.equal((await fetch(`${base}/api/admin/wa-clicks`)).status, 401);

  assert.equal((await fetch(`${base}/produk.html?id=tidak-ada`)).headers.get('x-robots-tag'), 'noindex');
  assert.equal((await fetch(`${base}/produk.html`)).headers.get('x-robots-tag'), null);

  const lost = await fetch(`${base}/panduan/tidak-ada`, { headers: { Accept: 'text/html' } });
  assert.equal(lost.status, 404);
  const html = await lost.text();
  assert.match(html, /Halaman ini tidak ada/);
  assert.doesNotMatch(html, /(?:href|src)="\.\.?\//, 'tautan relatif rusak di alamat bertingkat');
  assert.match(html, /name="robots" content="noindex"/);
  assert.match((await fetch(`${base}/gambar-hilang.png`)).headers.get('content-type'), /text\/plain/);
});
