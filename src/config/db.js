'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const financeCore = require('../../finance-core.js');

const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_FILE = path.join(DATA_DIR, 'cetakin-db.json');
const SEED_FILE = path.join(DATA_DIR, 'catalog-seed.json');
const runningOnVercel = process.env.VERCEL === '1';
const hosted = runningOnVercel || process.env.NODE_ENV === 'production';
const localPasswords = { owner: 'cetakin123', admin3d: 'print123', adminrobo: 'robo123' };

// Konfigurasi Cloud Database Gratis (Supabase PostgreSQL atau Upstash/Vercel KV)
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || process.env.SUPABASE_ANON_KEY || '';
const SUPABASE_TABLE = process.env.SUPABASE_TABLE || 'cetakin_state';
const STATE_DOC_ID = process.env.CETAKIN_STATE_ID || 'main_state';

const KV_URL = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

// Hash lama (SHA-256 bergaram tetap) hanya untuk mencocokkan akun lama; diganti scrypt saat login berikutnya.
function legacyHash(password) {
  return crypto.createHash('sha256').update(`cetakin_salt_${password}`).digest('hex');
}
// scrypt dengan garam acak per password. Format: scrypt$N$r$p$garam$hash (base64url).
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const N = 16384, r = 8, p = 1;
  const hash = crypto.scryptSync(String(password), salt, 32, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}
function verifyPassword(stored, password) {
  const value = String(stored || '');
  if (value.startsWith('scrypt$')) {
    const [, N, r, p, salt, hash] = value.split('$');
    const expected = Buffer.from(hash || '', 'base64url');
    if (!expected.length) return false;
    const actual = crypto.scryptSync(String(password), Buffer.from(salt || '', 'base64url'), expected.length, { N: Number(N), r: Number(r), p: Number(p) });
    return crypto.timingSafeEqual(actual, expected);
  }
  const legacy = Buffer.from(legacyHash(password));
  const saved = Buffer.from(value);
  return saved.length === legacy.length && crypto.timingSafeEqual(saved, legacy);
}
const needsRehash = (stored) => !String(stored || '').startsWith('scrypt$');

function isDisallowedPassword(password) {
  return hosted && Object.values(localPasswords).includes(password);
}

function initialPassword(username, configured) {
  if (configured && !isDisallowedPassword(configured)) return configured;
  return hosted ? crypto.randomBytes(32).toString('hex') : localPasswords[username];
}

function createInitialState() {
  let catalog = [];
  if (fs.existsSync(SEED_FILE)) {
    try {
      catalog = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
    } catch (e) {
      console.warn('[DB] Gagal membaca catalog-seed.json:', e.message);
    }
  }

  return {
    version: 3,
    updatedAt: new Date().toISOString(),
    users: [
      {
        username: 'owner',
        name: 'Naufal Elyzar (Super Owner)',
        role: 'owner',
        allowedUnits: ['3d-print', 'robotika'],
        passwordHash: hashPassword(initialPassword('owner', process.env.OWNER_PASSWORD))
      },
      {
        username: 'admin3d',
        name: 'M. Fadlianur (Admin 3D Print)',
        role: 'admin_3d',
        allowedUnits: ['3d-print'],
        passwordHash: hashPassword(initialPassword('admin3d', process.env.ADMIN3D_PASSWORD))
      },
      {
        username: 'adminrobo',
        name: 'Partner Robotika (Admin Robotika)',
        role: 'admin_robotika',
        allowedUnits: ['robotika'],
        passwordHash: hashPassword(initialPassword('adminrobo', process.env.ADMINROBO_PASSWORD))
      }
    ],
    settings: { ...financeCore.DEFAULT_SETTINGS },
    catalog,
    orders: [
      {
        id: '01-03-0001',
        unit: '3d-print',
        date: '2026-10-15',
        completedDate: '2026-10-15',
        customer: 'Kawan Fadli 1',
        productName: 'Ganci kustom',
        quantity: 1,
        netBill: 12000,
        status: 'Selesai',
        initialHpp: 11600,
        wageInHpp: 300,
        proofUrl: '',
        notes: 'Pesanan 3D Print / Ganci kustom (dari Spreadsheet Keuangan)'
      },
      {
        id: '01-01-0001',
        unit: '3d-print',
        date: '2026-10-16',
        completedDate: '2026-10-16',
        customer: 'Gya',
        productName: 'Clicker nama',
        quantity: 1,
        netBill: 16300,
        status: 'Selesai',
        initialHpp: 16300,
        wageInHpp: 750,
        proofUrl: '',
        notes: 'Pesanan Clicker nama (dari Spreadsheet Keuangan)'
      },
      {
        id: '01-01-0002',
        unit: '3d-print',
        date: '2026-10-17',
        completedDate: '2026-10-17',
        customer: 'Nadia',
        productName: 'Clicker nama',
        quantity: 1,
        netBill: 21000,
        status: 'Selesai',
        initialHpp: 14479,
        wageInHpp: 750,
        proofUrl: '',
        notes: 'Pesanan Clicker nama (dari Spreadsheet Keuangan)'
      },
      {
        id: '01-03-0002',
        unit: '3d-print',
        date: '2026-10-18',
        completedDate: '2026-10-18',
        customer: 'Kawan Fadli 2',
        productName: 'Ganci Paus',
        quantity: 1,
        netBill: 17000,
        status: 'Selesai',
        initialHpp: 14320,
        wageInHpp: 280,
        proofUrl: '',
        notes: 'Pesanan 3D Print / Ganci Paus (dari Spreadsheet Keuangan)'
      }
    ],
    mutations: [],
    wages: [
      {
        id: 'UPH-0001',
        unit: '3d-print',
        date: '2026-10-15',
        orderId: '01-03-0001',
        worker: 'Teman',
        minutes: 5,
        ratePerHour: 10000,
        task: 'Pengerjaan Ganci kustom (Kawan Fadli 1)'
      },
      {
        id: 'UPH-0002',
        unit: '3d-print',
        date: '2026-10-16',
        orderId: '01-01-0001',
        worker: 'Saya',
        minutes: 5,
        ratePerHour: 10000,
        task: 'Pengerjaan Clicker nama (Gya)'
      },
      {
        id: 'UPH-0003',
        unit: '3d-print',
        date: '2026-10-17',
        orderId: '01-01-0002',
        worker: 'Saya',
        minutes: 5,
        ratePerHour: 10000,
        task: 'Pengerjaan Clicker nama (Nadia)'
      },
      {
        id: 'UPH-0004',
        unit: '3d-print',
        date: '2026-10-18',
        orderId: '01-03-0002',
        worker: 'Teman',
        minutes: 5,
        ratePerHour: 10000,
        task: 'Pengerjaan Ganci Paus (Kawan Fadli 2)'
      }
    ],
    allocations: []
  };
}

let memoryCache = null;
let memoryCacheMtime = 0;

// ---------- Kunci optimistis ----------
// Setiap state yang dibaca diingat `updatedAt`-nya. Saat disimpan, penyimpanan hanya berhasil jika
// data di database masih versi yang sama. Jika admin lain sudah menyimpan lebih dulu, saveDb melempar
// galat DB_CONFLICT (HTTP 409); rute API mengulang request itu dengan data terbaru (lihat src/routes/api.js).
const loadedVersion = new WeakMap();
const DB_CONFLICT = 'DB_CONFLICT';
function conflictError() {
  return Object.assign(new Error('Data baru saja diubah admin lain. Muat ulang halaman lalu coba lagi.'), { status: 409, code: DB_CONFLICT });
}
function remember(state) {
  if (state && typeof state === 'object') loadedVersion.set(state, state.updatedAt ?? null);
  return state;
}

// ---------- Cadangan harian ----------
// Cadangan = isi database sebelum perubahan pertama pada hari itu (WITA), disimpan 30 hari.
const BACKUP_PREFIX = `${STATE_DOC_ID}--backup--`;
const BACKUP_DAYS = 30;
const LOCAL_BACKUP_DIR = path.join(DATA_DIR, 'backups');
const backupKnown = new Set();
function today() {
  // Tanggal Banjarbaru (UTC+8) supaya cadangan berganti tengah malam waktu setempat.
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}
function backupName(id) { return String(id).startsWith(BACKUP_PREFIX) ? String(id).slice(BACKUP_PREFIX.length) : String(id); }
function validBackupName(name) { return /^\d{4}-\d{2}-\d{2}(?:T\d{2}-\d{2}-\d{2}-sebelum-pemulihan)?$/.test(String(name || '')); }
function summarize(state) {
  return {
    updatedAt: state?.updatedAt || null,
    orders: (state?.orders || []).length,
    mutations: (state?.mutations || []).length,
    catalog: (state?.catalog || []).length
  };
}

// 1. Adapter Supabase REST API (Gratis 500MB tanpa kartu kredit)
async function loadFromSupabase() {
  const url = `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?id=eq.${encodeURIComponent(STATE_DOC_ID)}&select=data`;
  const res = await fetch(url, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`
    }
  });
  if (!res.ok) {
    throw new Error(`Supabase GET gagal (HTTP ${res.status}): ${await res.text()}`);
  }
  const rows = await res.json();
  if (Array.isArray(rows) && rows.length > 0 && rows[0].data) {
    return rows[0].data;
  }
  const initial = createInitialState();
  await saveToSupabase(initial);
  return initial;
}

const supabaseHeaders = (extra = {}) => ({ apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, ...extra });

// Simpan hanya jika data.updatedAt di database masih `expected`. Jika filter JSON tidak didukung
// tabel lama (HTTP 400), jatuh ke upsert biasa agar penyimpanan tidak pernah lebih buruk dari sebelumnya.
async function saveToSupabaseIfUnchanged(stateData, expected) {
  const filter = expected == null ? 'data->>updatedAt=is.null' : `data->>updatedAt=eq.${encodeURIComponent(expected)}`;
  const url = `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?id=eq.${encodeURIComponent(STATE_DOC_ID)}&${filter}&select=id`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: supabaseHeaders({ 'Content-Type': 'application/json', Prefer: 'return=representation' }),
    body: JSON.stringify({ data: stateData, updated_at: stateData.updatedAt })
  });
  if (res.status === 400) {
    console.warn('[DB] Filter versi Supabase ditolak, memakai simpan biasa:', await res.text());
    return saveToSupabase(stateData);
  }
  if (!res.ok) throw new Error(`Supabase PATCH gagal (HTTP ${res.status}): ${await res.text()}`);
  const rows = await res.json().catch(() => []);
  if (!Array.isArray(rows) || rows.length === 0) throw conflictError();
}

async function supabaseRows(query) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?${query}`, { headers: supabaseHeaders() });
  if (!res.ok) throw new Error(`Supabase GET gagal (HTTP ${res.status}): ${await res.text()}`);
  return res.json();
}
async function supabaseUpsertRow(id, data) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}`, {
    method: 'POST',
    headers: supabaseHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }),
    body: JSON.stringify({ id, data, updated_at: new Date().toISOString() })
  });
  if (!res.ok) throw new Error(`Supabase POST cadangan gagal (HTTP ${res.status}): ${await res.text()}`);
}
async function supabaseDeleteRows(ids) {
  if (!ids.length) return;
  const list = ids.map((id) => `"${id.replace(/"/g, '')}"`).join(',');
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?id=in.(${encodeURIComponent(list)})`, { method: 'DELETE', headers: supabaseHeaders() });
  if (!res.ok) throw new Error(`Supabase DELETE cadangan gagal (HTTP ${res.status})`);
}

async function saveToSupabase(stateData) {
  const url = `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates'
    },
    body: JSON.stringify({
      id: STATE_DOC_ID,
      data: stateData,
      updated_at: stateData.updatedAt
    })
  });
  if (!res.ok) {
    throw new Error(`Supabase POST gagal (HTTP ${res.status}): ${await res.text()}`);
  }
}

// 2. Adapter Upstash Redis / Vercel KV REST API (Alternatif Gratis di tab Storage Vercel)
async function loadFromKv() {
  const res = await fetch(`${KV_URL}/get/${encodeURIComponent(STATE_DOC_ID)}`, {
    headers: { Authorization: `Bearer ${KV_TOKEN}` }
  });
  if (!res.ok) {
    throw new Error(`Vercel KV GET gagal (HTTP ${res.status})`);
  }
  const body = await res.json();
  if (body && body.result) {
    return typeof body.result === 'string' ? JSON.parse(body.result) : body.result;
  }
  const initial = createInitialState();
  await saveToKv(initial);
  return initial;
}

async function saveToKv(stateData) {
  const res = await fetch(`${KV_URL}/set/${encodeURIComponent(STATE_DOC_ID)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KV_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(stateData)
  });
  if (!res.ok) {
    throw new Error(`Vercel KV SET gagal (HTTP ${res.status})`);
  }
}

async function loadDb() {
  return remember(await loadState());
}

async function loadState() {
  // Prioritas 1: Supabase Cloud Database (jika SUPABASE_URL & SUPABASE_KEY diatur)
  if (SUPABASE_URL && SUPABASE_KEY) {
    try {
      memoryCache = await loadFromSupabase();
      return memoryCache;
    } catch (err) {
      console.error('[DB] Gagal memuat dari Supabase, menggunakan fallback:', err.message);
    }
  }

  // Prioritas 2: Vercel KV / Upstash Redis (jika KV_REST_API_URL diatur)
  if (KV_URL && KV_TOKEN) {
    try {
      memoryCache = await loadFromKv();
      return memoryCache;
    } catch (err) {
      console.error('[DB] Gagal memuat dari Vercel KV, menggunakan fallback:', err.message);
    }
  }

  if (runningOnVercel) throw Object.assign(new Error('Database cloud belum tersedia.'), { status: 503 });

  // Prioritas 3: File JSON Lokal (untuk development di komputer lokal)
  if (!fs.existsSync(DATA_DIR)) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    } catch (_) {}
  }

  if (fs.existsSync(DB_FILE)) {
    try {
      const stat = fs.statSync(DB_FILE);
      if (memoryCache && stat.mtimeMs === memoryCacheMtime) {
        return memoryCache;
      }
      memoryCache = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      memoryCacheMtime = stat.mtimeMs;
      if (!Array.isArray(memoryCache.catalog) || memoryCache.catalog.length === 0) {
        const init = createInitialState();
        memoryCache.catalog = init.catalog;
      }
      return memoryCache;
    } catch (e) {
      console.warn('[DB] File cetakin-db.json rusak, membuat ulang state awal:', e.message);
    }
  }

  if (memoryCache) return memoryCache;

  memoryCache = createInitialState();
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(memoryCache, null, 2));
    memoryCacheMtime = fs.statSync(DB_FILE).mtimeMs;
  } catch (_) {}
  return memoryCache;
}

// options.force: simpan tanpa memeriksa versi (dipakai pemulihan cadangan setelah pemeriksaan sendiri).
async function saveDb(newState, options = {}) {
  const known = loadedVersion.has(newState);
  const expected = known ? loadedVersion.get(newState) : undefined;
  const previous = newState.updatedAt;
  let stamp = new Date().toISOString();
  // Versi harus selalu berubah, walau dua simpan terjadi pada milidetik yang sama.
  if (stamp === previous) stamp = new Date(Date.parse(stamp) + 1).toISOString();
  const checked = known && !options.force;

  if (SUPABASE_URL && SUPABASE_KEY) {
    try {
      await backupBeforeChange(() => loadFromSupabase());
      newState.updatedAt = stamp;
      if (checked) await saveToSupabaseIfUnchanged(newState, expected);
      else await saveToSupabase(newState);
      memoryCache = newState;
      remember(newState);
      return newState;
    } catch (err) {
      newState.updatedAt = previous;
      if (err.code === DB_CONFLICT) throw err;
      console.error('[DB] Gagal menyimpan ke Supabase:', err.message);
    }
  }
  newState.updatedAt = stamp;
  memoryCache = newState;

  // Vercel KV tidak punya simpan bersyarat lewat REST biasa: perubahan terakhir tetap menang.
  if (KV_URL && KV_TOKEN) {
    try {
      await backupBeforeChange(() => loadFromKv());
      await saveToKv(newState);
      remember(newState);
      return newState;
    } catch (err) {
      console.error('[DB] Gagal menyimpan ke Vercel KV:', err.message);
    }
  }

  if (runningOnVercel) throw Object.assign(new Error('Database cloud belum dapat menyimpan perubahan.'), { status: 503 });

  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      let onDisk = null;
      try { onDisk = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch (_) { onDisk = null; }
      if (checked && onDisk && (onDisk.updatedAt ?? null) !== expected) {
        newState.updatedAt = previous;
        throw conflictError();
      }
      if (onDisk) await backupBeforeChange(async () => onDisk);
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(newState, null, 2));
    memoryCacheMtime = fs.statSync(DB_FILE).mtimeMs;
    remember(newState);
  } catch (err) {
    if (err.code === DB_CONFLICT) throw err;
    console.warn('[DB] Tidak dapat menulis file lokal (read-only filesystem):', err.message);
  }
  return newState;
}

// ---------- Cadangan: tulis, daftar, baca ----------
function backend() {
  if (SUPABASE_URL && SUPABASE_KEY) return 'supabase';
  if (KV_URL && KV_TOKEN) return 'kv';
  return runningOnVercel ? 'none' : 'file';
}

async function writeBackup(name, state) {
  const kind = backend();
  if (kind === 'supabase') return supabaseUpsertRow(`${BACKUP_PREFIX}${name}`, state);
  if (kind === 'kv') {
    const res = await fetch(`${KV_URL}/set/${encodeURIComponent(`${BACKUP_PREFIX}${name}`)}?EX=${(BACKUP_DAYS + 5) * 86400}`, {
      method: 'POST', headers: { Authorization: `Bearer ${KV_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(state)
    });
    if (!res.ok) throw new Error(`Vercel KV cadangan gagal (HTTP ${res.status})`);
    return;
  }
  if (kind === 'file') {
    fs.mkdirSync(LOCAL_BACKUP_DIR, { recursive: true });
    fs.writeFileSync(path.join(LOCAL_BACKUP_DIR, `${name}.json`), JSON.stringify(state));
  }
}

async function listBackups() {
  const kind = backend();
  let names = [];
  if (kind === 'supabase') {
    names = (await supabaseRows(`select=id&id=like.${encodeURIComponent(`${BACKUP_PREFIX}*`)}`)).map((row) => backupName(row.id));
  } else if (kind === 'kv') {
    const res = await fetch(`${KV_URL}/keys/${encodeURIComponent(`${BACKUP_PREFIX}*`)}`, { headers: { Authorization: `Bearer ${KV_TOKEN}` } });
    if (res.ok) names = ((await res.json()).result || []).map(backupName);
  } else if (kind === 'file' && fs.existsSync(LOCAL_BACKUP_DIR)) {
    names = fs.readdirSync(LOCAL_BACKUP_DIR).filter((file) => file.endsWith('.json')).map((file) => file.slice(0, -5));
  }
  return names.filter(validBackupName).sort().reverse();
}

async function readBackup(name) {
  if (!validBackupName(name)) return null;
  const kind = backend();
  if (kind === 'supabase') {
    const rows = await supabaseRows(`select=data&id=eq.${encodeURIComponent(`${BACKUP_PREFIX}${name}`)}`);
    return rows[0]?.data || null;
  }
  if (kind === 'kv') {
    const res = await fetch(`${KV_URL}/get/${encodeURIComponent(`${BACKUP_PREFIX}${name}`)}`, { headers: { Authorization: `Bearer ${KV_TOKEN}` } });
    const body = res.ok ? await res.json() : null;
    return body?.result ? (typeof body.result === 'string' ? JSON.parse(body.result) : body.result) : null;
  }
  const file = path.join(LOCAL_BACKUP_DIR, `${name}.json`);
  return kind === 'file' && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}

async function deleteBackups(names) {
  const kind = backend();
  if (kind === 'supabase') return supabaseDeleteRows(names.map((name) => `${BACKUP_PREFIX}${name}`));
  if (kind === 'file') for (const name of names) fs.rmSync(path.join(LOCAL_BACKUP_DIR, `${name}.json`), { force: true });
  // KV: kunci cadangan kedaluwarsa sendiri (EX).
}

// Dipanggil sebelum setiap simpan. Sekali per hari per server: jika cadangan hari ini belum ada,
// simpan isi database saat ini (sebelum perubahan), lalu hapus cadangan yang lebih tua dari 30 hari.
// Kegagalan cadangan tidak pernah membatalkan penyimpanan utama.
async function backupBeforeChange(readCurrent) {
  const day = today();
  if (backupKnown.has(day)) return;
  try {
    const names = await listBackups();
    if (!names.includes(day)) {
      const current = await readCurrent();
      if (current) await writeBackup(day, current);
    }
    const cutoff = new Date(Date.parse(`${day}T00:00:00Z`) - BACKUP_DAYS * 86400000).toISOString().slice(0, 10);
    await deleteBackups(names.filter((name) => name.slice(0, 10) < cutoff));
    backupKnown.add(day);
  } catch (err) {
    console.error('[DB] Cadangan harian gagal:', err.message);
  }
}

// Cadangan manual (sebelum pemulihan). Mengembalikan nama cadangan.
async function backupNow(state, label = 'sebelum-pemulihan') {
  const stamp = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 19).replace(/:/g, '-');
  const name = `${stamp}-${label}`;
  await writeBackup(name, state);
  return name;
}

// ---------- Dokumen samping ----------
// Data kecil di luar database utama (mis. hitungan klik), sehingga perubahannya tidak bentrok dengan
// admin yang sedang menyimpan dan tidak memicu cadangan. `rev` mencegah dua penulisan saling menimpa.
const SIDE_PREFIX = `${STATE_DOC_ID}--side--`;
const LOCAL_SIDE_DIR = path.join(DATA_DIR, 'side');
function sideId(name) {
  if (!/^[a-z0-9-]{1,60}$/.test(name)) throw new Error(`Nama dokumen samping tidak valid: ${name}`);
  return `${SIDE_PREFIX}${name}`;
}

async function readSideDoc(name) {
  const id = sideId(name);
  const kind = backend();
  if (kind === 'supabase') return (await supabaseRows(`select=data&id=eq.${encodeURIComponent(id)}`))[0]?.data || null;
  if (kind === 'kv') {
    const res = await fetch(`${KV_URL}/get/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${KV_TOKEN}` } });
    if (!res.ok) throw new Error(`Vercel KV GET gagal (HTTP ${res.status})`);
    const { result } = await res.json();
    return result ? (typeof result === 'string' ? JSON.parse(result) : result) : null;
  }
  if (kind === 'none') throw Object.assign(new Error('Database cloud belum tersedia.'), { status: 503 });
  const file = path.join(LOCAL_SIDE_DIR, `${name}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}

// Mengembalikan false bila dokumen sudah diubah permintaan lain.
async function writeSideDoc(name, doc, expectedRev) {
  const id = sideId(name);
  const kind = backend();
  if (kind === 'supabase') {
    const isNew = expectedRev === null;
    const body = { data: doc, updated_at: new Date().toISOString() };
    const query = isNew ? '' : `?id=eq.${encodeURIComponent(id)}&data->>rev=eq.${expectedRev}&select=id`;
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}${query}`, {
      method: isNew ? 'POST' : 'PATCH',
      headers: supabaseHeaders({ 'Content-Type': 'application/json', Prefer: isNew ? 'return=minimal' : 'return=representation' }),
      body: JSON.stringify(isNew ? { id, ...body } : body)
    });
    if (isNew && res.status === 409) return false;
    if (!res.ok) throw new Error(`Supabase dokumen samping gagal (HTTP ${res.status}): ${await res.text()}`);
    if (isNew) return true;
    const rows = await res.json();
    return Array.isArray(rows) && rows.length > 0;
  }
  if (kind === 'kv') {
    const res = await fetch(`${KV_URL}/set/${encodeURIComponent(id)}`, {
      method: 'POST', headers: { Authorization: `Bearer ${KV_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(doc)
    });
    if (!res.ok) throw new Error(`Vercel KV SET gagal (HTTP ${res.status})`);
    return true;
  }
  fs.mkdirSync(LOCAL_SIDE_DIR, { recursive: true });
  fs.writeFileSync(path.join(LOCAL_SIDE_DIR, `${name}.json`), JSON.stringify(doc));
  return true;
}

// change(doc) mengembalikan dokumen baru, atau null bila tidak ada yang perlu disimpan.
async function updateSideDoc(name, change, attempts = 5) {
  for (let i = 0; i < attempts; i += 1) {
    const current = await readSideDoc(name);
    const next = change(current);
    if (!next) return current;
    const rev = current ? Number(current.rev) || 0 : null;
    const saved = { ...next, rev: (rev || 0) + 1 };
    if (await writeSideDoc(name, saved, rev)) return saved;
    await new Promise((resolve) => setTimeout(resolve, 30 + Math.random() * 120));
  }
  throw new Error(`Dokumen samping ${name} terus diubah permintaan lain.`);
}

module.exports = {
  loadDb,
  saveDb,
  readSideDoc,
  updateSideDoc,
  DB_CONFLICT,
  listBackups,
  readBackup,
  backupNow,
  summarize,
  backupBackend: backend,
  hashPassword,
  verifyPassword,
  needsRehash,
  isDisallowedPassword,
  createInitialState
};
