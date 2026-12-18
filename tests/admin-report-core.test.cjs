'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const report = require('../admin-report-core.js');
const tables = require('../admin-table-core.js');
const finance = require('../finance-core.js');

const orders = [
  { id: 'A', status: 'Selesai', date: '2026-10-28', completedDate: '2026-11-02', netBill: 50000, adjustedHpp: 20000, productName: 'Clicker 3 tombol', quantity: 2 },
  { id: 'B', status: 'Selesai', date: '2026-12-01', netBill: 30000, adjustedHpp: 10000, items: [
    { productId: '01-044', productName: 'HC-SR04', quantity: 2, price: 10000, subtotal: 20000 },
    { productId: '01-034', productName: 'Servo SG90', quantity: 1, price: 10000, subtotal: 10000 },
  ] },
  { id: 'C', status: 'Batal', date: '2026-12-05', netBill: 40000, adjustedHpp: 15000, productName: 'Ganci' },
  { id: 'D', status: 'Proses', date: '2026-12-06', netBill: 90000, adjustedHpp: 30000, productName: 'Casing' },
  { id: 'E', status: 'Selesai', date: '2026-12-10', netBill: 25000, adjustedHpp: 5000, productId: '01-044', productName: 'HC-SR04', quantity: 1 },
];

test('monthlyTotals fills empty months and recognises revenue by completion month', () => {
  const months = report.monthlyTotals(orders, { endMonth: '2026-12', count: 3 });
  assert.deepEqual(months.map((m) => m.month), ['2026-10', '2026-11', '2026-12']);
  assert.equal(months[0].revenue, 0); // A finished in November, not October
  assert.equal(months[1].revenue, 50000);
  assert.equal(months[2].revenue, 55000); // B + E; D still in progress
  assert.equal(months[2].hpp, 10000 + 15000 + 5000); // cancelled C keeps its cost
  assert.equal(months[2].profit, 25000);
  assert.equal(months[2].completed, 2);
  assert.equal(months[1].label, 'Nov 2026');
});

test('monthlyTotals crosses year boundaries and defaults to the latest month', () => {
  assert.deepEqual(report.monthlyTotals([], { endMonth: '2027-02', count: 4 }).map((m) => m.month), ['2026-11', '2026-12', '2027-01', '2027-02']);
  assert.equal(report.monthlyTotals(orders, { count: 1 })[0].month, '2026-12');
});

test('the monthly sums match the KPI numbers from finance-core', () => {
  const db = { settings: {}, mutations: [], wages: [], allocations: [], orders: orders.map(({ adjustedHpp, ...o }) => ({ ...o, unit: 'robotika', initialHpp: adjustedHpp })) };
  const summary = finance.computeUnitSummary(db, 'robotika', '2026-12');
  const [december] = report.monthlyTotals(summary.orders, { endMonth: '2026-12', count: 1 });
  assert.equal(december.revenue, summary.recognizedRevenue);
  assert.equal(december.hpp, summary.recognizedHpp);
});

test('topProducts splits multi-item orders and merges the same product', () => {
  const top = report.topProducts(orders);
  assert.deepEqual(top.map((p) => [p.name, p.revenue, p.quantity, p.orders]), [
    ['Clicker 3 tombol', 50000, 2, 1],
    ['HC-SR04', 45000, 3, 2],
    ['Servo SG90', 10000, 1, 1],
  ]);
  assert.deepEqual(report.topProducts(orders, { month: '2026-11' }).map((p) => p.name), ['Clicker 3 tombol']);
  assert.equal(report.topProducts(orders, { limit: 1 }).length, 1);
});

test('CSV uses semicolons, BOM, quoting and blocks spreadsheet formulas', () => {
  const csv = report.toCsv([{ label: 'Nama', value: (r) => r.name }, { label: 'Nilai', value: (r) => r.value }], [
    { name: 'Budi; "Toko"', value: 15000 },
    { name: '=HYPERLINK("x")', value: -2500 },
    { name: 'Baris\nbaru', value: null },
  ]);
  assert.ok(csv.startsWith('\uFEFFNama;Nilai\r\n'));
  assert.match(csv, /"Budi; ""Toko""";15000\r\n/);
  assert.match(csv, /"'=HYPERLINK\(""x""\)";-2500\r\n/);
  assert.match(csv, /"Baris\nbaru";\r\n$/);
});

test('order export covers every filtered row, not only the visible page', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ id: `X-${i}`, status: 'Selesai', date: `2026-12-${String(i % 28 + 1).padStart(2, '0')}`, netBill: 1000 }));
  const filters = { ...tables.createState(), pageSize: 10 };
  assert.equal(tables.selectRows(many, 'orders', filters).rows.length, 10);
  const all = tables.filterRows(many, 'orders', filters);
  assert.equal(all.length, 30);
  const lines = report.ordersCsv(all).replace(/\r\n$/, '').split('\r\n');
  assert.equal(lines.length, 31);
  assert.match(lines[0], /^\uFEFFID;Tanggal;/);
  assert.equal(report.fileName('pesanan', '3d-print', '2026-12'), 'cetakin_pesanan_3d-print_2026-12.csv');
  assert.equal(report.fileName('mutasi-kas', 'robotika', ''), 'cetakin_mutasi-kas_robotika_semua.csv');
});
