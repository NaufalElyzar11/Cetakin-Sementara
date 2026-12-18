'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Script } = require('node:vm');
const status = require('../order-status-core.js');
const finance = require('../finance-core.js');
const { canAccessUnit } = require('../src/middleware/auth.js');

const owner = { role: 'owner', allowedUnits: ['3d-print', 'robotika'] };

// Jalankan controller asli terhadap state terisolasi, bukan database bisnis.
function loadController(file, getDb, onSave) {
  const filename = path.join(__dirname, '../src/controllers', file);
  const deps = {
    '../config/db.js': { loadDb: async () => getDb(), saveDb: async (next) => onSave(next) },
    '../middleware/auth.js': { canAccessUnit },
    '../../finance-core.js': finance,
    '../../order-status-core.js': status,
    '../services/audit.js': require('../src/services/audit.js'),
    crypto,
  };
  const module = { exports: {} };
  new Script(`(function(require, module, exports) {\n${fs.readFileSync(filename, 'utf8')}\n})`, { filename })
    .runInThisContext()((name) => {
      assert.ok(Object.hasOwn(deps, name), `Unexpected dependency: ${name}`);
      return deps[name];
    }, module, module.exports);
  return module.exports;
}

function fixture(orders = []) {
  let db = { settings: {}, orders: structuredClone(orders), mutations: [], wages: [], allocations: [], catalog: [] };
  let saves = 0;
  const getDb = () => db;
  const onSave = (next) => { db = next; saves += 1; };
  const controllers = { ...loadController('financeController.js', getDb, onSave), ...loadController('orderStatusController.js', getDb, onSave) };
  return {
    get db() { return db; },
    get saves() { return saves; },
    async call(method, { body = {}, params = {}, query = {}, user = owner } = {}) {
      const res = {
        statusCode: 200, headers: {},
        set(key, value) { this.headers[key] = value; return this; },
        setHeader(key, value) { this.headers[key] = value; },
        status(code) { this.statusCode = code; return this; },
        json(data) { this.body = data; return this; },
      };
      await controllers[method]({ body, params, query, user }, res, (error) => { throw error; });
      return res;
    },
  };
}

const sequence = (values) => { let i = 0; return () => values[i++ % values.length]; };

test('codes avoid look-alike characters and stay unique', () => {
  const code = status.generateCode(sequence([0, 1, 2, 3, 4, 5, 6, 7]));
  assert.equal(code, 'CTK-ABCD-EFGH');
  assert.doesNotMatch(status.ALPHABET, /[IL0O1]/);
  const taken = new Set([code]);
  const second = status.generateCode(sequence([0, 1, 2, 3, 4, 5, 6, 7, 30, 30, 30, 30, 30, 30, 30, 30]), taken);
  assert.equal(second, 'CTK-9999-9999');
});

test('normalizeCode accepts loose typing and rejects impossible codes', () => {
  assert.equal(status.normalizeCode(' ctk-ab2c-d3ef '), 'CTK-AB2C-D3EF');
  assert.equal(status.normalizeCode('ab2cd3ef'), 'CTK-AB2C-D3EF');
  assert.equal(status.normalizeCode('CTK AB2C D3EF'), 'CTK-AB2C-D3EF');
  assert.equal(status.normalizeCode('CTK-AB2C-D3E'), '');
  assert.equal(status.normalizeCode('CTK-AB0C-D3EF'), '', 'O/0 never appear in codes');
  assert.equal(status.normalizeCode(''), '');
});

test('stages follow the finance status and build the timeline', () => {
  assert.equal(status.stageOf({ status: 'Proses' }), 'antri');
  assert.equal(status.stageOf({ status: 'Proses', stage: 'siap' }), 'siap');
  assert.equal(status.stageOf({ status: 'Selesai', stage: 'antri' }), 'selesai');
  assert.equal(status.stageOf({ status: 'Batal', stage: 'dikirim' }), 'batal');
  assert.equal(status.stageLabel('dikerjakan', '3d-print'), 'Sedang dicetak');
  assert.equal(status.stageLabel('dikerjakan', 'robotika'), 'Sedang disiapkan');
  const steps = status.steps('dikirim', '3d-print');
  assert.deepEqual(steps.map((s) => [s.done, s.current]), [[true, false], [true, false], [false, true], [false, false]]);
  assert.equal(steps[2].label, 'Dalam pengiriman');
  assert.ok(status.steps('selesai', 'robotika').every((s) => s.done && !s.current));
});

test('the public view hides private fields', () => {
  const view = status.publicView({
    id: 'ORD-3D-001', unit: '3d-print', trackingCode: 'CTK-ABCD-EFGH', customer: 'Budi Santoso Putra Wijaya',
    status: 'Proses', stage: 'dikerjakan', netBill: 50000, netPaid: 20000, remainingBill: 30000,
    initialHpp: 21000, notes: 'pelanggan cerewet', proofUrl: 'https://x/bukti.jpg', productName: 'Clicker', quantity: 2,
  });
  assert.equal(view.customer, 'B*** S*** P***');
  assert.deepEqual(view.payment, { status: 'partial', total: 50000, remaining: 30000 });
  const json = JSON.stringify(view);
  for (const secret of ['ORD-3D-001', 'Budi', 'cerewet', 'bukti', '21000']) assert.ok(!json.includes(secret), `leaked ${secret}`);
});

test('new orders get a code and a stage; old orders are backfilled once', async () => {
  const api = fixture([{ id: 'ORD-3D-001', unit: '3d-print', date: '2026-12-01', status: 'Proses', netBill: 1000, initialHpp: 500, customer: 'Lama' }]);
  await api.call('getDashboard');
  const oldCode = api.db.orders[0].trackingCode;
  assert.match(oldCode, /^CTK-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(api.saves, 1);
  await api.call('getDashboard');
  assert.equal(api.db.orders[0].trackingCode, oldCode, 'backfill is stable');
  assert.equal(api.saves, 1, 'no extra save once every order has a code');

  const created = await api.call('createOrder', { body: { unit: '3d-print', date: '2026-12-02', productName: 'Ganci', netBill: 15000, initialHpp: 6000, status: 'Proses' } });
  assert.equal(created.statusCode, 201);
  assert.match(created.body.order.trackingCode, /^CTK-/);
  assert.notEqual(created.body.order.trackingCode, oldCode);
  assert.equal(created.body.order.stage, 'antri');
});

test('admins move the stage; unknown stages are refused', async () => {
  const api = fixture([{ id: 'ORD-3D-001', unit: '3d-print', date: '2026-12-01', status: 'Proses', netBill: 1000, initialHpp: 500, trackingCode: 'CTK-ABCD-EFGH' }]);
  const bad = await api.call('updateOrder', { params: { id: 'ORD-3D-001' }, body: { stage: 'hilang' } });
  assert.equal(bad.statusCode, 400);
  const ok = await api.call('updateOrder', { params: { id: 'ORD-3D-001' }, body: { stage: 'siap' } });
  assert.equal(ok.statusCode, 200);
  assert.equal(api.db.orders[0].stage, 'siap');
  assert.ok(api.db.orders[0].stageUpdatedAt);
  assert.equal(api.db.orders[0].trackingCode, 'CTK-ABCD-EFGH', 'code never changes');
});

test('the public endpoint finds orders by code with the same payment math as admin', async () => {
  const api = fixture([{ id: 'ORD-ROBO-001', unit: 'robotika', date: '2026-12-01', status: 'Proses', stage: 'dikerjakan', netBill: 40000, initialHpp: 20000, customer: 'Sari Dewi', trackingCode: 'CTK-ABCD-EFGH', productName: 'HC-SR04', quantity: 2 }]);
  api.db.mutations.push({ id: 'TRX-1', unit: 'robotika', date: '2026-12-01', type: 'Pembayaran pelanggan', orderId: 'ORD-ROBO-001', amount: 15000, fromAccount: 'Pelanggan', toAccount: 'Merchant' });

  const found = await api.call('getOrderStatus', { query: { kode: 'abcd efgh' } });
  assert.equal(found.statusCode, 200);
  assert.equal(found.headers['Cache-Control'], 'no-store');
  assert.equal(found.body.order.stageLabel, 'Sedang disiapkan');
  assert.equal(found.body.order.customer, 'S*** D***');
  assert.deepEqual(found.body.order.payment, { status: 'partial', total: 40000, remaining: 25000 });

  assert.equal((await api.call('getOrderStatus', { query: { kode: 'CTK-ZZZZ-ZZZZ' } })).statusCode, 404);
  assert.equal((await api.call('getOrderStatus', { query: { kode: 'ORD-ROBO-001' } })).statusCode, 400, 'internal ids are not accepted');
  assert.equal(api.saves, 0, 'checking status never writes');
});

test('unpaid orders ignore the month filter, deleted orders go to the trash, phones are validated', async () => {
  const api = fixture();
  const bad = await api.call('createOrder', { body: { unit: '3d-print', date: '2026-10-02', customer: 'Ani', customerPhone: '12', productName: 'Ganci', netBill: 15000, initialHpp: 6000, status: 'Proses' } });
  assert.equal(bad.statusCode, 400);
  const old = await api.call('createOrder', { body: { unit: '3d-print', date: '2026-10-02', customer: 'Ani', customerPhone: '0812 3456 7890', productName: 'Ganci', netBill: 15000, initialHpp: 6000, status: 'Proses' } });
  assert.equal(old.body.order.customerPhone, '6281234567890');
  await api.call('createOrder', { body: { unit: '3d-print', date: '2026-12-02', customer: 'Budi', productName: 'Clicker', netBill: 40000, initialHpp: 9000, status: 'Proses', autoRecordPayment: true, paymentAccount: 'Merchant', paidAmount: 40000 } });
  const cancelled = await api.call('createOrder', { body: { unit: '3d-print', date: '2026-11-02', customer: 'Cici', productName: 'Ganci', netBill: 15000, initialHpp: 6000, status: 'Batal' } });

  const dash = await api.call('getDashboard', { query: { month: '2026-12' } });
  const unpaid = dash.body.units['3d-print'].unpaidOrders;
  assert.deepEqual(unpaid.map((o) => o.customer), ['Ani'], 'lunas dan batal tidak ikut; bulan lama tetap muncul');
  assert.equal(unpaid[0].remainingBill, 15000);

  const del = await api.call('deleteOrder', { params: { id: cancelled.body.order.id } });
  assert.equal(del.statusCode, 200);
  assert.equal(api.db.trash[0].item.id, cancelled.body.order.id);
  assert.ok(api.db.activity.some((entry) => entry.target === cancelled.body.order.id));
});
