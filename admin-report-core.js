// Laporan dashboard admin: ringkasan per bulan, produk terlaris, dan ekspor CSV.
// Fungsi murni; dipakai admin.js dan tes Node. Angka mengikuti finance-core.computeUnitSummary:
// omzet diakui saat pesanan Selesai (bulan selesai), HPP pesanan Batal tetap dihitung sebagai biaya.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CetakinAdminReport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
  const monthOf = (order) => String(order.completedDate || order.date || '').slice(0, 7);
  const isMonth = (text) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(text));

  function monthLabel(month) {
    const [year, m] = String(month).split('-');
    return `${MONTHS[Number(m) - 1] || m} ${year}`;
  }

  function shiftMonth(month, delta) {
    const [year, m] = month.split('-').map(Number);
    const index = year * 12 + (m - 1) + delta;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
  }

  // Omzet, HPP, laba kotor, dan jumlah pesanan selesai untuk `count` bulan yang berakhir di `endMonth`.
  // Bulan tanpa pesanan tetap muncul dengan nilai 0 agar sumbu waktu tidak melompat.
  function monthlyTotals(orders, { endMonth, count = 6 } = {}) {
    const rows = Array.isArray(orders) ? orders : [];
    const latest = rows.map(monthOf).filter(isMonth).sort().pop();
    const end = isMonth(endMonth) ? endMonth : latest || new Date().toISOString().slice(0, 7);
    const months = Array.from({ length: Math.max(1, Math.min(24, count)) }, (_, i) => shiftMonth(end, i - (count - 1)));
    const byMonth = new Map(months.map((month) => [month, { month, label: monthLabel(month), revenue: 0, hpp: 0, profit: 0, completed: 0 }]));
    for (const order of rows) {
      const bucket = byMonth.get(monthOf(order));
      if (!bucket) continue;
      const hpp = num(order.adjustedHpp ?? order.initialHpp);
      if (order.status === 'Selesai') {
        bucket.revenue += Math.max(0, num(order.netBill));
        bucket.hpp += hpp;
        bucket.completed += 1;
      } else if (order.status === 'Batal') {
        bucket.hpp += hpp;
      }
    }
    for (const bucket of byMonth.values()) bucket.profit = bucket.revenue - bucket.hpp;
    return [...byMonth.values()];
  }

  // Produk dengan omzet terbesar dari pesanan Selesai. Pesanan multi-item dipecah per item.
  function topProducts(orders, { month = '', limit = 5 } = {}) {
    const totals = new Map();
    for (const order of Array.isArray(orders) ? orders : []) {
      if (order.status !== 'Selesai') continue;
      if (month && monthOf(order) !== month) continue;
      const items = Array.isArray(order.items) && order.items.length
        ? order.items
        : [{ productId: order.productId, productName: order.productName, quantity: order.quantity, subtotal: order.netBill }];
      for (const item of items) {
        const name = String(item.productName || 'Tanpa nama').trim();
        const key = String(item.productId || '').trim() || name.toLocaleLowerCase('id');
        const entry = totals.get(key) || { key, name, revenue: 0, quantity: 0, orders: 0 };
        entry.revenue += Math.max(0, num(item.subtotal ?? num(item.price) * num(item.quantity)));
        entry.quantity += Math.max(0, num(item.quantity) || 1);
        entry.orders += 1;
        totals.set(key, entry);
      }
    }
    return [...totals.values()]
      .sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity || a.name.localeCompare(b.name, 'id'))
      .slice(0, Math.max(1, limit));
  }

  // CSV untuk Excel berbahasa Indonesia: pemisah titik koma, UTF-8 dengan BOM, baris CRLF.
  // Angka ditulis polos (tanpa titik ribuan) agar tetap terbaca sebagai angka.
  function toCsv(columns, rows) {
    const cell = (value) => {
      let text = value === null || value === undefined ? '' : String(value);
      // Cegah formula injection saat dibuka di spreadsheet.
      if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
      return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const lines = [columns.map((column) => cell(column.label)).join(';')];
    for (const row of rows) lines.push(columns.map((column) => cell(column.value(row))).join(';'));
    return `\uFEFF${lines.join('\r\n')}\r\n`;
  }

  const ORDER_COLUMNS = [
    { label: 'ID', value: (o) => o.id },
    { label: 'Tanggal', value: (o) => o.date },
    { label: 'Tanggal selesai', value: (o) => o.completedDate },
    { label: 'Pelanggan', value: (o) => o.customer },
    { label: 'Produk', value: (o) => o.productName },
    { label: 'Jumlah', value: (o) => o.quantity },
    { label: 'Tagihan (Rp)', value: (o) => Math.round(num(o.effectiveBill ?? o.netBill)) },
    { label: 'HPP (Rp)', value: (o) => Math.round(num(o.adjustedHpp ?? o.initialHpp)) },
    { label: 'Dibayar (Rp)', value: (o) => Math.round(num(o.netPaid)) },
    { label: 'Sisa tagihan (Rp)', value: (o) => Math.round(num(o.remainingBill)) },
    { label: 'Laba diakui (Rp)', value: (o) => Math.round(num(o.profit)) },
    { label: 'Status', value: (o) => o.status },
    { label: 'Catatan', value: (o) => o.notes },
  ];

  const MUTATION_COLUMNS = [
    { label: 'ID', value: (m) => m.id },
    { label: 'Tanggal', value: (m) => m.date },
    { label: 'Jenis', value: (m) => m.type },
    { label: 'Keterangan', value: (m) => m.description },
    { label: 'ID pesanan', value: (m) => m.orderId },
    { label: 'Dari akun', value: (m) => m.fromAccount },
    { label: 'Ke akun', value: (m) => m.toAccount },
    { label: 'Nominal (Rp)', value: (m) => Math.round(num(m.amount)) },
    { label: 'Pos dana', value: (m) => m.fundPot },
  ];

  function ordersCsv(orders) { return toCsv(ORDER_COLUMNS, orders || []); }
  function mutationsCsv(mutations) { return toCsv(MUTATION_COLUMNS, mutations || []); }

  function fileName(kind, unit, month) {
    const safe = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    return ['cetakin', safe(kind), safe(unit), safe(month) || 'semua'].filter(Boolean).join('_') + '.csv';
  }

  // Batas stok menipis: min_stock produk, atau DEFAULT_MIN_STOCK bila kosong. 0 = tidak diperingatkan.
  const DEFAULT_MIN_STOCK = 2;
  function stockThreshold(product) {
    const raw = product && product.min_stock;
    if (raw === '' || raw === null || raw === undefined) return DEFAULT_MIN_STOCK;
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 ? num : DEFAULT_MIN_STOCK;
  }
  function stockLevel(product) {
    const stock = Number(product.stock) || 0, limit = stockThreshold(product);
    if (limit <= 0) return 'ok';
    if (stock <= 0) return 'empty';
    return stock <= limit ? 'low' : 'ok';
  }
  const unitCatalogType = (unit) => (unit === 'robotika' ? 'robotika' : 'gantungan-kunci');
  // Produk aktif yang habis atau menipis; yang habis di atas, lalu yang paling dekat habis.
  function lowStock(catalog, type) {
    return (catalog || [])
      .filter((p) => p.active && (!type || p.type === type) && stockLevel(p) !== 'ok')
      .map((p) => ({ id: p.id, name: p.name, stock: Number(p.stock) || 0, unit: p.unit || 'pcs', threshold: stockThreshold(p), level: stockLevel(p) }))
      .sort((a, b) => (a.level === b.level ? a.stock / a.threshold - b.stock / b.threshold : a.level === 'empty' ? -1 : 1));
  }
  // Umur tagihan dalam hari, dihitung dari tanggal pesanan.
  function daysSince(date, today = new Date().toISOString().slice(0, 10)) {
    const a = Date.parse(`${String(date).slice(0, 10)}T00:00:00Z`), b = Date.parse(`${today}T00:00:00Z`);
    return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.round((b - a) / 86400000)) : 0;
  }

  return { monthlyTotals, topProducts, toCsv, ordersCsv, mutationsCsv, fileName, monthLabel, shiftMonth, DEFAULT_MIN_STOCK, stockThreshold, stockLevel, unitCatalogType, lowStock, daysSince };
});
