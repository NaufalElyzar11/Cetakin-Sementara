'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createServer, get } = require('node:http');
const { once } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');
const page = require('../src/controllers/productPageController.js');
const { loadDb } = require('../src/config/db.js');
const handleVercel = require('../api/index.js');

const template = fs.readFileSync(path.join(__dirname, '..', 'produk.html'), 'utf8');
const metaContent = (html, attr, name) => html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`))?.[1];

test('tag pratinjau produk memakai nama, harga, deskripsi, dan foto produk', () => {
  const product = { id: '01-001', type: 'robotika', name: 'Arduino Uno', price: 80000, unit: 'pcs', active: true, image_url: 'https://i.ibb.co.com/abc/uno.webp', description: 'Arduino Uno untuk belajar pemrograman dan merakit proyek elektronika, mulai dari lampu otomatis sampai robot sederhana. Bisa digunakan sebagai pusat kendali.' };
  const html = page.applyMeta(template, page.productMeta(product));
  assert.match(html, /<title>Arduino Uno – Rp80\.000 \| Cetakin<\/title>/);
  assert.equal(metaContent(html, 'property', 'og:title'), 'Arduino Uno – Rp80.000 | Cetakin');
  assert.equal(metaContent(html, 'property', 'og:image'), 'https://i.ibb.co.com/abc/uno.webp');
  assert.equal(metaContent(html, 'property', 'og:image:alt'), 'Arduino Uno');
  assert.equal(metaContent(html, 'property', 'og:url'), 'https://www.cetak-in.my.id/produk.html?id=01-001');
  assert.match(html, /<link rel="canonical" href="https:\/\/www\.cetak-in\.my\.id\/produk\.html\?id=01-001">/);
  assert.doesNotMatch(html, /og:image:width/);
  const head = html.match(/<head>([\s\S]*?)<\/head>/)[1];
  assert.doesNotMatch(head, /<meta[^>]*<|>>/, 'setiap tag meta ditutup; tag rusak memunculkan teks ">" di halaman');
  const description = metaContent(html, 'property', 'og:description');
  assert.ok(description.startsWith('Rp80.000 · Arduino Uno untuk belajar'));
  assert.ok(description.length < 175 && description.endsWith('…'));
  // Bagian halaman lain tidak berubah.
  assert.equal(html.replace(/<head>[\s\S]*<\/head>/, ''), template.replace(/<head>[\s\S]*<\/head>/, ''));
});

test('teks produk di-escape dan foto non-https tidak dipakai', () => {
  const product = { id: 'x"1', type: 'gantungan', name: 'Ganci <b>"Kucing"</b>', price: 15000, unit: 'm', active: true, image_url: 'data:image/png;base64,AAAA', description: '' };
  const html = page.applyMeta(template, page.productMeta(product));
  assert.match(html, /<title>Ganci &lt;b&gt;&quot;Kucing&quot;&lt;\/b&gt; – Rp15\.000 \/ m \| Cetakin<\/title>/);
  assert.equal(metaContent(html, 'property', 'og:image'), 'https://www.cetak-in.my.id/assets/og/og-robotika.jpg');
  assert.equal(metaContent(html, 'property', 'og:url'), 'https://www.cetak-in.my.id/produk.html?id=x%221');
  assert.match(metaContent(html, 'property', 'og:description'), /^Rp15\.000 \/ m · Gantungan kunci dari Cetakin/);
});

test('produk nonaktif atau tidak ada memakai tag umum', () => {
  const catalog = [{ id: 'a', name: 'A', active: false }, { id: 'b', name: 'B', active: true }];
  assert.equal(page.findProduct(catalog, 'a'), null);
  assert.equal(page.findProduct(catalog, 'zzz'), null);
  assert.equal(page.findProduct(catalog, 'b').name, 'B');
});

test('server mengirim produk.html dengan tag produk lewat handler Vercel', async (t) => {
  const db = await loadDb();
  const product = db.catalog.find((item) => item.active && /^https:/.test(item.image_url || '') && item.name);
  assert.ok(product, 'butuh satu produk aktif berfoto di data lokal');
  const server = createServer(handleVercel);
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const fetchPage = (url) => new Promise((resolve, reject) => {
    get({ host: '127.0.0.1', port: server.address().port, path: url }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject);
  });
  const withProduct = await fetchPage(`/produk.html?id=${encodeURIComponent(product.id)}`);
  assert.equal(withProduct.status, 200);
  assert.match(withProduct.headers['content-type'], /text\/html/);
  assert.equal(metaContent(withProduct.body, 'property', 'og:image'), product.image_url);
  assert.match(withProduct.body, /id="product-detail"/);
  const plain = await fetchPage('/produk.html');
  assert.equal(plain.status, 200);
  assert.equal(plain.body, template);
  const missing = await fetchPage('/produk.html?id=tidak-ada');
  assert.equal(missing.body, template);
});
