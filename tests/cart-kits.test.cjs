'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../catalog-core.js');
const kits = require('../kits.js');
const guides = require('../guide-index.js');
const seed = require('../data/catalog-seed.json');

const product = (id, price, stock, name = `Produk ${id}`) => ({ id, type: 'robotika', name, group: 'Sensor', price, stock });

test('sanitizeCart merges duplicates, drops invalid rows, and caps quantity', () => {
  const cart = core.sanitizeCart([
    { id: '01-044', qty: 2 }, { id: '01-044', qty: 3 }, { id: 'BAD ID', qty: 1 }, { id: '01-001', qty: 0 },
    { id: '01-002', qty: 'x' }, { id: '01-003', qty: 5000 }, null, 'teks',
  ]);
  assert.deepEqual(cart, [{ id: '01-044', qty: 5 }, { id: '01-003', qty: 999 }]);
  assert.deepEqual(core.sanitizeCart('bukan array'), []);
});

test('cartLines reads live price and stock, reports missing and clamped lines', () => {
  const products = [product('a-1', 10000, 3), product('b-2', 2500, 0)];
  const summary = core.cartLines([{ id: 'a-1', qty: 5 }, { id: 'b-2', qty: 1 }, { id: 'hilang', qty: 1 }], products);
  assert.equal(summary.lines[0].qty, 3);
  assert.equal(summary.lines[0].requested, 5);
  assert.equal(summary.lines[1].qty, 0);
  assert.equal(summary.total, 30000);
  assert.equal(summary.count, 3);
  assert.equal(summary.adjusted, true);
  assert.deepEqual(summary.missing, ['hilang']);
});

test('cartMessage lists every orderable line with a total and optional kit names', () => {
  const products = [product('a-1', 10000, 3, 'Sensor A'), product('b-2', 2500, 10, 'Kabel B')];
  const summary = core.cartLines([{ id: 'a-1', qty: 2 }, { id: 'b-2', qty: 4 }], products);
  const message = core.cartMessage(summary, false, ['Kit Uji']);
  assert.match(message, /1\. Sensor A\n   Kode: a-1 · 2 pcs/);
  assert.match(message, /2\. Kabel B/);
  assert.match(message, /Termasuk paket: Kit Uji/);
  assert.match(message, /Total produk: Rp\s?30\.000/);
  assert.match(core.cartMessage(summary, true), /simulasi/);
  assert.throws(() => core.cartMessage(core.cartLines([], products), false), /kosong/);
});

test('cart supports decimal meter quantities while keeping pcs items whole', () => {
  const cable = { ...product('kabel-1', 5000, 8.5, 'Kabel AWG 22'), unit: 'm' };
  const sensor = product('sensor-1', 20000, 4, 'Sensor Jarak');
  const merged = core.sanitizeCart([
    { id: 'kabel-1', qty: 1.5 },
    { id: 'kabel-1', qty: 0.5 },
    { id: 'sensor-1', qty: 2.7 },
  ]);
  assert.deepEqual(merged, [{ id: 'kabel-1', qty: 2 }, { id: 'sensor-1', qty: 2.7 }]);

  const summary = core.cartLines([{ id: 'kabel-1', qty: 1.5 }, { id: 'sensor-1', qty: 2.7 }], [cable, sensor]);
  assert.equal(summary.lines[0].qty, 1.5);
  assert.equal(summary.lines[0].subtotal, 7500);
  assert.equal(summary.lines[1].qty, 2);
  assert.equal(summary.lines[1].subtotal, 40000);
  assert.equal(summary.adjusted, true);
  assert.equal(summary.total, 47500);

  const message = core.cartMessage(summary, false);
  assert.match(message, /Kode: kabel-1 · 1,5 m × Rp\s?5\.000 = Rp\s?7\.500/);
  assert.match(message, /Kode: sensor-1 · 2 pcs × Rp\s?20\.000 = Rp\s?40\.000/);
});

test('kitSummary totals available items and flags missing or short stock', () => {
  const kit = { items: [{ id: 'a-1', qty: 2 }, { id: 'b-2', qty: 3 }, { id: 'hilang', qty: 1 }] };
  const summary = core.kitSummary(kit, [product('a-1', 10000, 5), product('b-2', 1000, 2)]);
  assert.equal(summary.complete, false);
  assert.deepEqual(summary.items.map((item) => item.available), [true, false, false]);
  assert.equal(summary.total, 23000);
});

test('every kit uses unique ids, valid quantities, known guides, and active seed products', () => {
  const ids = new Set();
  const guideIds = new Set(guides.guides.map((guide) => guide.id));
  const active = new Map(seed.filter((item) => item.active).map((item) => [item.id, item]));
  for (const kit of kits) {
    assert.ok(!ids.has(kit.id), kit.id); ids.add(kit.id);
    assert.ok(kit.name && kit.summary && kit.items.length, kit.id);
    for (const guide of kit.guides) assert.ok(guideIds.has(guide), `${kit.id}: panduan ${guide}`);
    for (const item of kit.items) {
      assert.ok(Number.isInteger(item.qty) && item.qty > 0, `${kit.id}: ${item.id}`);
      assert.ok(active.has(item.id), `${kit.id}: produk ${item.id} tidak aktif di data awal`);
    }
  }
});
