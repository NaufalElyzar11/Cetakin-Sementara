'use strict';

// Hitungan klik tombol WhatsApp per hari. Hanya angka per halaman/produk yang disimpan:
// tanpa isi pesan, nomor, alamat IP, atau pengenal pengunjung.
const PAGES = {
  beranda: 'Beranda', 'cetak-3d': 'Cetak 3D', clicker: 'Clicker Lab', robotika: 'Katalog robotika',
  'kalkulator-daya': 'Kalkulator daya', panduan: 'Panduan', projek: 'Jasa projek',
  'cek-pesanan': 'Cek pesanan', lainnya: 'Halaman lain'
};
const MAX_KEYS_PER_DAY = 300;

// Tanggal Banjarbaru (UTC+8).
const dayOf = (time = Date.now()) => new Date(time + 8 * 3600 * 1000).toISOString().slice(0, 10);
const docName = (day) => `klik-wa-${day.slice(0, 7)}`;

function sourceKey(body) {
  if (!body || typeof body !== 'object') return null;
  if (body.cart === true) return 'cart';
  if (body.product !== undefined) return /^[a-z0-9-]{1,60}$/i.test(String(body.product)) ? `product:${body.product}` : null;
  return Object.hasOwn(PAGES, String(body.page)) ? `page:${body.page}` : null;
}

function addClick(doc, key, day) {
  const days = { ...(doc?.days || {}) };
  const counts = { ...(days[day] || {}) };
  const known = Object.hasOwn(counts, key);
  if (!known && Object.keys(counts).length >= MAX_KEYS_PER_DAY) return null;
  counts[key] = (known ? counts[key] : 0) + 1;
  days[day] = counts;
  return { ...doc, days };
}

// Ringkasan `days` hari terakhir termasuk hari ini.
function report(docs, catalog, { days = 30, now = Date.now() } = {}) {
  const from = dayOf(now - (days - 1) * 86400000);
  const to = dayOf(now);
  const totals = new Map();
  for (const doc of docs) {
    for (const [day, counts] of Object.entries(doc?.days || {})) {
      if (day < from || day > to) continue;
      for (const [key, count] of Object.entries(counts)) totals.set(key, (totals.get(key) || 0) + (Number(count) || 0));
    }
  }
  const names = new Map((catalog || []).map((item) => [item.id, String(item.name || item.id)]));
  const sources = [];
  const products = [];
  let total = 0;
  let productTotal = 0;
  for (const [key, count] of totals) {
    const split = key.indexOf(':');
    const kind = split < 0 ? key : key.slice(0, split);
    const id = key.slice(split + 1);
    if (kind === 'product') {
      // Kode yang tidak ada di katalog (tautan lama atau iseng) tidak ikut dihitung.
      if (!names.has(id)) continue;
      productTotal += count;
      products.push({ id, name: names.get(id), count });
    } else if (kind === 'cart') sources.push({ name: 'Keranjang', count });
    else if (Object.hasOwn(PAGES, id)) sources.push({ name: PAGES[id], count });
    else continue;
    total += count;
  }
  if (productTotal) sources.push({ name: 'Halaman produk', count: productTotal });
  const order = (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'id');
  return { days, from, to, total, sources: sources.sort(order), products: products.sort(order).slice(0, 10) };
}

module.exports = { PAGES, MAX_KEYS_PER_DAY, dayOf, docName, sourceKey, addClick, report };
