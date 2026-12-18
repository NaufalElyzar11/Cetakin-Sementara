(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CetakinCatalog = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const REQUIRED = ['id', 'type', 'name', 'category', 'origin', 'price', 'stock', 'image_url', 'description', 'active'];
  const TYPES = ['robotika', 'gantungan-kunci'];
  const SORTS = ['featured', 'price-low', 'price-high', 'name'];
  const DECIMAL_UNITS = new Set(['m', 'meter', 'cm', 'mm', 'kg', 'gram', 'g', 'liter', 'l', 'ml']);
  const HALF_STEP_UNITS = new Set(['m', 'meter', 'kg', 'liter', 'l']);
  const money = (value) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);

  function parseDecimal(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
    const text = String(value ?? '').trim().replace(',', '.');
    if (!text) return NaN;
    const num = Number(text);
    return Number.isFinite(num) ? num : NaN;
  }

  function roundQty(value) {
    const num = parseDecimal(value);
    if (!Number.isFinite(num)) return 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  function normalizeUnit(value) {
    const cleaned = String(value ?? '').trim().toLowerCase();
    if (!cleaned || cleaned.length > 16 || !/^[a-z0-9/%.-]+$/.test(cleaned)) return 'pcs';
    return cleaned;
  }

  function isDecimalUnit(unit) {
    return DECIMAL_UNITS.has(normalizeUnit(unit));
  }

  function qtyStep(unit) {
    return HALF_STEP_UNITS.has(normalizeUnit(unit)) ? 0.5 : 1;
  }

  function formatQty(value) {
    return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2, useGrouping: false }).format(roundQty(value));
  }

  function parseCSV(text) {
    text = String(text).replace(/^\uFEFF/, '');
    if (/^\s*</.test(text)) throw new Error('Sumber data mengembalikan halaman web, bukan CSV.');
    const rows = []; let row = [], field = '', quoted = false, afterQuote = false;
    const endField = () => { row.push(field); field = ''; afterQuote = false; };
    const endRow = () => { endField(); if (row.some((value) => value.trim() !== '')) rows.push(row); row = []; };
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (quoted) {
        if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (char === '"') { quoted = false; afterQuote = true; }
        else field += char;
      } else if (char === '"' && field === '' && !afterQuote) quoted = true;
      else if (char === ',') endField();
      else if (char === '\n' || char === '\r') { if (char === '\r' && text[i + 1] === '\n') i++; endRow(); }
      else if (afterQuote && char.trim()) throw new Error('Format CSV tidak valid setelah tanda kutip.');
      else if (!afterQuote) field += char;
    }
    if (quoted) throw new Error('Tanda kutip CSV belum ditutup.');
    if (field || row.length || afterQuote) endRow();
    if (!rows.length) throw new Error('CSV kosong.');
    const headers = rows.shift().map((value) => value.trim().toLowerCase());
    if (new Set(headers).size !== headers.length) throw new Error('Nama kolom CSV berulang.');
    if (REQUIRED.some((header) => !headers.includes(header))) throw new Error('Kolom katalog belum lengkap. Gunakan template Cetakin.');
    return rows.map((cells, index) => {
      if (cells.length !== headers.length) throw new Error(`Jumlah kolom pada baris ${index + 2} tidak sesuai.`);
      return Object.fromEntries(headers.map((header, i) => [header, cells[i].trim()]));
    });
  }

  // Nama untuk tampilan: judul yang hampir seluruhnya huruf besar dirapikan, singkatan & kode tetap.
  const SHORT_WORDS = { AIR: 'Air', CAR: 'Car', DOT: 'Dot', FOR: 'for', TO: 'to', ON: 'On', OFF: 'Off' };
  function displayName(name) {
    const text = String(name || '').replace(/\s+/g, ' ').trim();
    const letters = text.replace(/[^a-z]/gi, '');
    if (!letters || letters.replace(/[^A-Z]/g, '').length / letters.length < .7) return text;
    return text.split(' ').map((word) => {
      if (SHORT_WORDS[word]) return SHORT_WORDS[word];
      return /^[A-Z]{4,}$/.test(word) ? word[0] + word.slice(1).toLowerCase() : word;
    }).join(' ');
  }

  function safeImage(value) {
    if (!value) return './assets/catalog/placeholder.svg';
    if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[a-zA-Z0-9+/=]+$/i.test(value)) return value;
    if (/^\.\/assets\/[a-zA-Z0-9_./-]+$/.test(value) && !value.includes('..')) return value;
    try { const url = new URL(value); if (url.protocol === 'https:' && !url.username && !url.password) return url.href; } catch (_) { /* use fallback */ }
    return './assets/catalog/placeholder.svg';
  }

  function productsFromCSV(text) {
    const seen = new Set(); const products = [];
    parseCSV(text).forEach((row, index) => {
      if (!['true', 'false'].includes(row.active.toLowerCase())) throw new Error(`active pada baris ${index + 2} harus TRUE atau FALSE.`);
      if (row.active.toLowerCase() === 'false') return;
      const integer = (value) => /^\d+$/.test(value) && Number.isSafeInteger(Number(value));
      const stockNumber = (value) => /^\d+(?:\.\d{1,2})?$/.test(value) && Number.isFinite(Number(value)) && Number(value) <= Number.MAX_SAFE_INTEGER;
      if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(row.id) || seen.has(row.id)) throw new Error(`ID tidak valid atau berulang pada baris ${index + 2}.`);
      if (!TYPES.includes(row.type) || !row.name || !row.description) throw new Error(`Data produk pada baris ${index + 2} belum lengkap.`);
      if (!integer(row.price) || Number(row.price) <= 0 || Number(row.price) > Math.floor(Number.MAX_SAFE_INTEGER / 999) || !stockNumber(row.stock)) throw new Error(`Harga/stok pada baris ${index + 2} tidak valid.`);
      const group = row.type === 'robotika' ? row.category : row.origin;
      if (!group) throw new Error(`Kategori atau asal desain kosong pada baris ${index + 2}.`);
      seen.add(row.id);
      products.push({ ...row, group, unit: normalizeUnit(row.unit), price: Number(row.price), stock: roundQty(Number(row.stock)), image: safeImage(row.image_url), featured: row.featured?.toLowerCase() === 'true' });
    });
    return products;
  }

  function searchText(text) {
    return String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('id')
      .replace(/\besp[\s-]+32\b/g, 'esp32')
      .replace(/\b(?:usb[\s-]+(?:type[\s-]*)?c|type[\s-]*c)\b/g, 'usb typec')
      .replace(/\bultrasonic\b/g, 'ultrasonik')
      .replace(/\b(?:rain|raindrops?)\b/g, 'hujan')
      .replace(/\b[a-z0-9]+(?:[-‐‑][a-z0-9]+)+\b/g, (word) => word.replace(/[-‐‑]/g, /\d/.test(word) ? '' : ' '));
  }

  function matchesSearch(product, terms) {
    if (!terms.length) return true;
    const searchable = searchText(`${product.name} ${product.id} ${product.group} ${product.description}`);
    return terms.every((term) => searchable.includes(term));
  }

  function filterProducts(products, filters) {
    const terms = searchText(filters.q || '').match(/[\p{L}\p{N}]+/gu) || [];
    const result = products.filter((product) =>
      (!filters.type || product.type === filters.type) &&
      (!filters.group || product.group === filters.group) &&
      (!filters.ready || product.stock > 0) &&
      (filters.min === null || filters.min === undefined || product.price >= filters.min) &&
      (filters.max === null || filters.max === undefined || product.price <= filters.max) &&
      matchesSearch(product, terms)
    );
    const sort = SORTS.includes(filters.sort) ? filters.sort : 'featured';
    result.sort((a, b) => {
      if (sort === 'price-low') return a.price - b.price || a.name.localeCompare(b.name, 'id');
      if (sort === 'price-high') return b.price - a.price || a.name.localeCompare(b.name, 'id');
      if (sort === 'name') return a.name.localeCompare(b.name, 'id');
      return Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name, 'id');
    });
    return result;
  }

  function orderMessage(product, quantity, link, demo) {
    const unit = normalizeUnit(product.unit);
    const decimalAllowed = isDecimalUnit(unit);
    const parsed = parseDecimal(quantity);
    const qty = roundQty(parsed);
    const max = decimalAllowed ? Math.min(product.stock, 999) : Math.min(Math.floor(product.stock), 999);
    const valid = decimalAllowed
      ? (Number.isFinite(parsed) && qty >= 0.01 && qty <= max && Math.abs(parsed - qty) < 1e-9)
      : (Number.isInteger(quantity) && quantity >= 1 && quantity <= max);
    if (!valid) throw new Error('Jumlah pesanan melebihi stok atau tidak valid.');
    const intro = demo ? 'Halo Kak, saya sedang mencoba contoh katalog Cetakin. Berikut simulasi pesanan saya:' : `Halo Kak, saya ingin memesan "${product.name}" dari Cetakin.`;
    const unitPriceText = unit !== 'pcs' ? `${money(product.price)} / ${unit}` : money(product.price);
    return `${intro}\n\nProduk: ${product.name}\nKode: ${product.id}\nJumlah: ${formatQty(qty)} ${unit}\nHarga satuan di katalog: ${unitPriceText}\nSubtotal produk: ${money(Math.round(product.price * qty))}\nTautan produk: ${link}\n\nMohon informasi total pembayaran termasuk ongkir dan langkah pemesanan selanjutnya. Terima kasih.`;
  }

  const MAX_CART_LINES = 40;
  // Keranjang hanya menyimpan id dan jumlah; harga, nama, dan stok selalu dibaca ulang dari katalog terbaru.
  function sanitizeCart(raw) {
    if (!Array.isArray(raw)) return [];
    const merged = new Map();
    for (const item of raw) {
      if (!item || typeof item.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(item.id)) continue;
      const parsed = parseDecimal(item.qty);
      const qty = roundQty(parsed);
      if (!Number.isFinite(parsed) || qty < 0.01) continue;
      merged.set(item.id, Math.min(999, roundQty((merged.get(item.id) || 0) + qty)));
      if (merged.size >= MAX_CART_LINES) break;
    }
    return [...merged].map(([id, qty]) => ({ id, qty }));
  }

  function cartLines(cart, products) {
    const byId = new Map(products.map((product) => [product.id, product]));
    const lines = []; const missing = []; let adjusted = false;
    for (const { id, qty } of sanitizeCart(cart)) {
      const product = byId.get(id);
      if (!product) { missing.push(id); continue; }
      const unit = normalizeUnit(product.unit);
      const decimalAllowed = isDecimalUnit(unit);
      const max = decimalAllowed ? Math.min(product.stock, 999) : Math.min(Math.floor(product.stock), 999);
      const baseQty = decimalAllowed ? qty : Math.floor(qty);
      const allowed = Math.max(0, roundQty(Math.min(baseQty, max)));
      if (allowed !== qty) adjusted = true;
      lines.push({ product, qty: allowed, requested: qty, subtotal: Math.round(product.price * allowed) });
    }
    const total = lines.reduce((sum, line) => sum + line.subtotal, 0);
    const count = roundQty(lines.reduce((sum, line) => sum + line.qty, 0));
    return { lines, missing, adjusted, total, count };
  }

  function cartMessage(summary, demo, kitNames = []) {
    const lines = summary.lines.filter((line) => line.qty > 0);
    if (!lines.length) throw new Error('Keranjang kosong atau stok produk habis.');
    const intro = demo ? 'Halo Kak, saya sedang mencoba contoh katalog Cetakin. Berikut simulasi pesanan saya:' : 'Halo Kak, saya ingin memesan komponen berikut dari Cetakin:';
    const items = lines.map((line, index) => `${index + 1}. ${line.product.name}\n   Kode: ${line.product.id} · ${formatQty(line.qty)} ${normalizeUnit(line.product.unit)} × ${money(line.product.price)} = ${money(line.subtotal)}`);
    const total = lines.reduce((sum, line) => sum + line.subtotal, 0);
    const kits = kitNames.length ? `\nTermasuk paket: ${kitNames.join(', ')}\n` : '';
    return `${intro}\n\n${items.join('\n')}\n${kits}\nTotal produk: ${money(total)}\n\nMohon konfirmasi ketersediaan stok serta total pembayaran termasuk ongkir. Terima kasih.`;
  }

  function kitSummary(kit, products) {
    const byId = new Map(products.map((product) => [product.id, product]));
    const items = kit.items.map((item) => {
      const product = byId.get(item.id) || null;
      const available = Boolean(product && product.stock >= item.qty);
      return { ...item, product, available, subtotal: product ? Math.round(product.price * item.qty) : 0 };
    });
    return { items, total: items.reduce((sum, item) => sum + item.subtotal, 0), complete: items.every((item) => item.available) };
  }
  return { parseCSV, productsFromCSV, safeImage, displayName, filterProducts, orderMessage, money, SORTS, sanitizeCart, cartLines, cartMessage, kitSummary, normalizeUnit, isDecimalUnit, qtyStep, roundQty, formatQty, parseDecimal };
});
