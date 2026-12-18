'use strict';

// Fitur admin: simpan bersyarat (anti saling timpa), cadangan harian, sesi, password scrypt,
// riwayat & Sampah, nomor WhatsApp, stok menipis, dan unggah foto.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');

const DB_PATH = require.resolve('../src/config/db.js');
const AUTH_PATH = require.resolve('../src/middleware/auth.js');

// Muat ulang db.js + auth.js dengan Supabase palsu, lalu kembalikan modul & env semula.
async function withSupabase(run) {
  const saved = { db: require.cache[DB_PATH], auth: require.cache[AUTH_PATH], fetch: global.fetch };
  const envKeys = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'KV_REST_API_URL', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'VERCEL'];
  const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  for (const key of envKeys) delete process.env[key];
  process.env.SUPABASE_URL = 'https://contoh.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'kunci-tes';

  const rows = new Map();
  const calls = [];
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  global.fetch = async (url, options = {}) => {
    const method = options.method || 'GET';
    const u = new URL(url);
    calls.push(`${method} ${u.search}`);
    const id = u.searchParams.get('id');
    if (method === 'GET' && id?.startsWith('like.')) {
      const prefix = decodeURIComponent(id.slice(5)).replace(/\*$/, '');
      return reply(200, [...rows.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ id: key })));
    }
    if (method === 'GET') {
      const row = rows.get(decodeURIComponent(id.slice(3)));
      return reply(200, row ? [{ data: structuredClone(row) }] : []);
    }
    if (method === 'POST') {
      const body = JSON.parse(options.body);
      rows.set(body.id, body.data);
      return reply(201, []);
    }
    if (method === 'PATCH') {
      const key = decodeURIComponent(id.slice(3));
      const expected = u.searchParams.get('data->>updatedAt');
      const current = rows.get(key);
      const matches = expected === 'is.null' ? current?.updatedAt == null : expected === `eq.${current?.updatedAt}`;
      if (!matches) return reply(200, []);
      rows.set(key, JSON.parse(options.body).data);
      return reply(200, [{ id: key }]);
    }
    if (method === 'DELETE') {
      const list = decodeURIComponent(id).replace(/^in\.\(|\)$/g, '').split(',').map((item) => item.replace(/"/g, ''));
      for (const key of list) rows.delete(key);
      return reply(204, []);
    }
    return reply(404, {});
  };

  delete require.cache[DB_PATH];
  delete require.cache[AUTH_PATH];
  try {
    await run({ db: require(DB_PATH), auth: require(AUTH_PATH), rows, calls });
  } finally {
    global.fetch = saved.fetch;
    for (const key of envKeys) { if (savedEnv[key] === undefined) delete process.env[key]; else process.env[key] = savedEnv[key]; }
    if (saved.db) require.cache[DB_PATH] = saved.db; else delete require.cache[DB_PATH];
    if (saved.auth) require.cache[AUTH_PATH] = saved.auth; else delete require.cache[AUTH_PATH];
  }
}

const seedState = () => ({ updatedAt: '2026-12-01T00:00:00.000Z', settings: {}, catalog: [], orders: [], mutations: [], wages: [], users: [{ username: 'owner', name: 'Owner', role: 'owner', allowedUnits: ['3d-print', 'robotika'], passwordHash: 'x', sessionVersion: 0 }] });

test('two admins editing the same data: the second save is refused instead of overwriting', async () => {
  await withSupabase(async ({ db, rows }) => {
    rows.set('main_state', seedState());
    const first = await db.loadDb();
    const second = await db.loadDb();
    first.orders.push({ id: 'A' });
    await db.saveDb(first);
    second.orders.push({ id: 'B' });
    await assert.rejects(db.saveDb(second), (err) => err.code === db.DB_CONFLICT && err.status === 409);
    assert.deepEqual(rows.get('main_state').orders.map((o) => o.id), ['A']);
    assert.equal(second.updatedAt, '2026-12-01T00:00:00.000Z', 'versi dikembalikan setelah gagal');

    // Setelah memuat ulang, simpan berikutnya berhasil dan memuat kedua perubahan.
    const fresh = await db.loadDb();
    fresh.orders.push({ id: 'B' });
    await db.saveDb(fresh);
    assert.deepEqual(rows.get('main_state').orders.map((o) => o.id), ['A', 'B']);
  });
});

test('the first change of the day stores a backup of the data before the change', async () => {
  await withSupabase(async ({ db, rows }) => {
    rows.set('main_state', seedState());
    rows.set('main_state--backup--2020-01-01', seedState()); // jauh lebih tua dari 30 hari
    const state = await db.loadDb();
    state.orders.push({ id: 'A' });
    await db.saveDb(state);
    const names = await db.listBackups();
    assert.equal(names.length, 1, 'cadangan lama dihapus, cadangan hari ini dibuat');
    assert.match(names[0], /^\d{4}-\d{2}-\d{2}$/);
    const backup = await db.readBackup(names[0]);
    assert.deepEqual(backup.orders, [], 'cadangan berisi data sebelum perubahan');

    const again = await db.loadDb();
    again.orders.push({ id: 'B' });
    await db.saveDb(again);
    assert.equal((await db.listBackups()).length, 1, 'hanya satu cadangan per hari');
    assert.equal(await db.readBackup('../main_state'), null, 'nama cadangan divalidasi');

    const manual = await db.backupNow(again);
    assert.match(manual, /sebelum-pemulihan$/);
    assert.ok((await db.listBackups()).includes(manual));
  });
});

test('raising the session version signs out old tokens on the next request', async () => {
  await withSupabase(async ({ db, auth, rows }) => {
    rows.set('main_state', seedState());
    const user = (await db.loadDb()).users[0];
    const token = auth.createToken(user);
    const call = async () => {
      let status = 200, nextErr;
      const res = { status(code) { status = code; return this; }, json() { return this; } };
      await auth.requireAuth({ headers: { authorization: `Bearer ${token}` } }, res, (err) => { nextErr = err; });
      assert.equal(nextErr, undefined);
      return status;
    };
    assert.equal(await call(), 200);
    const state = await db.loadDb();
    state.users[0].sessionVersion = 1;
    await db.saveDb(state);
    assert.equal(await call(), 200, 'masih ter-cache sampai cache dihapus');
    auth.forgetSession('owner');
    assert.equal(await call(), 401);
  });
});

test('passwords use salted scrypt and old SHA-256 hashes still log in once', () => {
  const db = require('../src/config/db.js');
  const hash = db.hashPassword('rahasia-baru');
  assert.match(hash, /^scrypt\$16384\$8\$1\$/);
  assert.notEqual(hash, db.hashPassword('rahasia-baru'), 'garam acak');
  assert.ok(db.verifyPassword(hash, 'rahasia-baru'));
  assert.ok(!db.verifyPassword(hash, 'salah'));
  assert.ok(!db.needsRehash(hash));

  const legacy = crypto.createHash('sha256').update('cetakin_salt_lama123').digest('hex');
  assert.ok(db.verifyPassword(legacy, 'lama123'));
  assert.ok(!db.verifyPassword(legacy, 'lama124'));
  assert.ok(db.needsRehash(legacy));
  assert.ok(!db.verifyPassword('', ''));
});

test('activity log is capped and the trash keeps items for 30 days with matching access', () => {
  const audit = require('../src/services/audit.js');
  const owner = { username: 'owner', role: 'owner' };
  const robo = { username: 'adminrobo', role: 'admin_robotika' };
  const access = { canAccessUnit: (u, unit) => u.role === 'owner' || (u.role === 'admin_robotika' && unit === 'robotika'), canManageCatalogType: (u, type) => u.role === 'owner' || (u.role === 'admin_robotika' && type === 'robotika') };
  const db = {};
  for (let i = 0; i < audit.ACTIVITY_LIMIT + 5; i += 1) audit.logActivity(db, owner, { action: 'x', summary: String(i) });
  assert.equal(db.activity.length, audit.ACTIVITY_LIMIT);
  assert.equal(db.activity[0].summary, String(audit.ACTIVITY_LIMIT + 4), 'terbaru di atas');

  const order = audit.moveToTrash(db, owner, 'order', { id: 'CTK-R-001', unit: 'robotika', customer: 'Budi', netBill: 5000 });
  const print = audit.moveToTrash(db, owner, 'order', { id: 'CTK-P-001', unit: '3d-print', customer: 'Ani', netBill: 5000 });
  const ganci = audit.moveToTrash(db, owner, 'product', { id: '02-001', type: 'gantungan-kunci', name: 'Ganci' });
  assert.ok(audit.canSeeEntry(robo, order, access));
  assert.ok(!audit.canSeeEntry(robo, print, access));
  assert.ok(!audit.canSeeEntry(robo, ganci, access));
  assert.ok(audit.canSeeEntry(owner, ganci, access));
  assert.match(audit.describe('order', order.item), /CTK-R-001 · Budi/);

  db.trash[2].deletedAt = new Date(Date.now() - 31 * 86400000).toISOString();
  assert.equal(audit.purgeTrash(db), 1);
  assert.equal(db.trash.length, 2);
});

test('restoring a backup keeps accounts, history and trash', () => {
  const data = require('../src/controllers/adminDataController.js');
  assert.ok(data.validState({ orders: [], mutations: [], catalog: [] }));
  assert.ok(!data.validState({ orders: [], mutations: [] }));
  assert.ok(!data.validState({ orders: [], mutations: [], catalog: [], settings: [] }));
  for (const key of ['users', 'activity', 'trash']) assert.ok(!data.RESTORABLE.includes(key), key);
});

test('customer WhatsApp numbers are normalised and the message links to the status page', () => {
  const status = require('../order-status-core.js');
  assert.equal(status.normalizePhone('0812-3456-7890'), '6281234567890');
  assert.equal(status.normalizePhone('+62 812 3456 789'), '628123456789');
  assert.equal(status.normalizePhone('81234567890'), '6281234567890');
  assert.equal(status.normalizePhone(''), '');
  assert.equal(status.normalizePhone('12'), null);

  const order = { customer: 'Budi', productName: 'Clicker 3 tombol', unit: '3d-print', status: 'Proses', stage: 'siap', trackingCode: 'CTK-ABCD-EFGH', remainingBill: 25000, customerPhone: '0812 3456 7890' };
  const text = status.whatsappText(order);
  assert.match(text, /Halo Kak Budi/);
  assert.match(text, /cek\?kode=CTK-ABCD-EFGH|CTK-ABCD-EFGH/);
  assert.match(text, /Sisa tagihan: Rp25\.000/);
  assert.doesNotMatch(status.whatsappText({ ...order, remainingBill: 0 }), /Sisa tagihan/);
  assert.doesNotMatch(status.whatsappText({ ...order, status: 'Batal' }), /Sisa tagihan/);
  assert.match(status.whatsappUrl(order), /^https:\/\/wa\.me\/6281234567890\?text=Halo/);
  assert.match(status.whatsappUrl({ ...order, customerPhone: '' }), /^https:\/\/wa\.me\/\?text=/);
});

test('low stock follows each product limit, skips hidden products and puts empty stock first', () => {
  const report = require('../admin-report-core.js');
  const catalog = [
    { id: 'a', name: 'Cukup', type: 'robotika', active: true, stock: 5 },
    { id: 'b', name: 'Menipis', type: 'robotika', active: true, stock: 2 },
    { id: 'c', name: 'Habis', type: 'robotika', active: true, stock: 0 },
    { id: 'd', name: 'Pre-order', type: 'robotika', active: true, stock: 0, min_stock: 0 },
    { id: 'e', name: 'Disembunyikan', type: 'robotika', active: false, stock: 0 },
    { id: 'f', name: 'Kabel', type: 'robotika', active: true, stock: 4.5, unit: 'meter', min_stock: 5 },
    { id: 'g', name: 'Ganci', type: 'gantungan-kunci', active: true, stock: 1 }
  ];
  assert.deepEqual(report.lowStock(catalog, 'robotika').map((p) => p.id), ['c', 'f', 'b']);
  assert.deepEqual(report.lowStock(catalog, report.unitCatalogType('3d-print')).map((p) => p.id), ['g']);
  assert.equal(report.stockThreshold({ min_stock: '' }), report.DEFAULT_MIN_STOCK);
  assert.equal(report.daysSince('2026-12-01', '2026-12-19'), 18);
});

test('uploaded photos must really be images', () => {
  const { parseImage } = require('../src/controllers/uploadController.js');
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]).toString('base64');
  assert.equal(parseImage(`data:image/jpeg;base64,${jpeg}`).ext, 'jpg');
  assert.equal(parseImage(`data:image/png;base64,${jpeg}`), null, 'isi bukan PNG');
  assert.equal(parseImage('data:image/svg+xml;base64,PHN2Zz4='), null, 'SVG ditolak');
  assert.equal(parseImage('https://contoh.com/a.jpg'), null);
  assert.ok(path.isAbsolute(__dirname));
});
