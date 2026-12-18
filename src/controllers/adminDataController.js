'use strict';

// Riwayat aktivitas, Sampah, dan cadangan database untuk portal admin.
const { loadDb, saveDb, listBackups, readBackup, backupNow, summarize, backupBackend } = require('../config/db.js');
const { canAccessUnit, canManageCatalogType } = require('../middleware/auth.js');
const audit = require('../services/audit.js');

const access = { canAccessUnit, canManageCatalogType };
// Bagian yang dipulihkan dari cadangan. Akun (password, sesi), riwayat, dan Sampah tetap memakai data terkini
// supaya pemulihan tidak mengunci admin keluar dan tetap tercatat.
const RESTORABLE = ['settings', 'catalog', 'orders', 'mutations', 'wages', 'allocations', 'orderSequences'];
const ownerOnly = (req, res) => {
  if (req.user?.role === 'owner') return false;
  res.status(403).json({ ok: false, error: 'Hanya Super Owner yang dapat mengelola cadangan.' });
  return true;
};
// Salinan untuk diunduh: tanpa akun dan hash password.
const exportable = (state) => { const { users, ...rest } = state || {}; return rest; };

async function getActivity(req, res, next) {
  try {
    const db = await loadDb();
    const entries = (db.activity || []).filter((entry) => audit.canSeeEntry(req.user, entry, access)).slice(0, 300);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, entries });
  } catch (err) { next(err); }
}

function trashView(entry) {
  const days = Math.max(0, audit.TRASH_DAYS - Math.floor((Date.now() - Date.parse(entry.deletedAt)) / 86400000));
  return { id: entry.id, kind: entry.kind, kindLabel: audit.KIND_LABEL[entry.kind] || entry.kind, summary: audit.describe(entry.kind, entry.item), deletedAt: entry.deletedAt, deletedBy: entry.deletedBy, daysLeft: days, unit: entry.unit, type: entry.type };
}

async function getTrash(req, res, next) {
  try {
    const db = await loadDb();
    const entries = (db.trash || []).filter((entry) => Date.now() - Date.parse(entry.deletedAt) < audit.TRASH_DAYS * 86400000 && audit.canSeeEntry(req.user, entry, access)).map(trashView);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, entries, days: audit.TRASH_DAYS });
  } catch (err) { next(err); }
}

async function restoreTrash(req, res, next) {
  try {
    const db = await loadDb();
    audit.purgeTrash(db);
    const idx = (db.trash || []).findIndex((entry) => entry.id === req.params.id);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'Data tidak ada di Sampah (mungkin sudah lewat 30 hari).' });
    const entry = db.trash[idx];
    if (!audit.canSeeEntry(req.user, entry, access) || (entry.kind === 'product' && !canManageCatalogType(req.user, entry.item.type)) || (entry.unit && !canAccessUnit(req.user, entry.unit))) {
      return res.status(403).json({ ok: false, error: 'Akses ditolak.' });
    }
    const key = audit.KINDS[entry.kind];
    if (!key) return res.status(400).json({ ok: false, error: 'Jenis data tidak dikenal.' });
    if (!Array.isArray(db[key])) db[key] = [];
    if (db[key].some((item) => item.id === entry.item.id)) {
      return res.status(409).json({ ok: false, error: `ID ${entry.item.id} sudah dipakai data lain. Ubah atau hapus data itu dulu.` });
    }
    db[key].unshift(entry.item);
    db.trash.splice(idx, 1);
    audit.logActivity(db, req.user, { action: `${entry.kind}.restore`, unit: entry.unit, type: entry.type, target: entry.item.id, summary: `${audit.KIND_LABEL[entry.kind]} dipulihkan dari Sampah: ${audit.describe(entry.kind, entry.item)}` });
    await saveDb(db);
    return res.json({ ok: true, restored: trashView(entry) });
  } catch (err) { next(err); }
}

async function deleteTrash(req, res, next) {
  try {
    if (ownerOnly(req, res)) return;
    const db = await loadDb();
    const idx = (db.trash || []).findIndex((entry) => entry.id === req.params.id);
    if (idx === -1) return res.status(404).json({ ok: false, error: 'Data tidak ada di Sampah.' });
    const [entry] = db.trash.splice(idx, 1);
    audit.logActivity(db, req.user, { action: `${entry.kind}.purge`, unit: entry.unit, type: entry.type, target: entry.item.id, summary: `${audit.KIND_LABEL[entry.kind]} dihapus permanen dari Sampah: ${audit.describe(entry.kind, entry.item)}` });
    await saveDb(db);
    return res.json({ ok: true });
  } catch (err) { next(err); }
}

async function getBackups(req, res, next) {
  try {
    if (ownerOnly(req, res)) return;
    const [db, names] = await Promise.all([loadDb(), listBackups()]);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, backend: backupBackend(), current: summarize(db), backups: names.map((name) => ({ name, manual: name.includes('T') })) });
  } catch (err) { next(err); }
}

async function downloadBackup(req, res, next) {
  try {
    if (ownerOnly(req, res)) return;
    const name = req.params.name;
    const state = name === 'sekarang' ? await loadDb() : await readBackup(name);
    if (!state) return res.status(404).json({ ok: false, error: 'Cadangan tidak ditemukan.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, name: name === 'sekarang' ? new Date().toISOString().slice(0, 10) : name, data: exportable(state) });
  } catch (err) { next(err); }
}

function validState(data) {
  return data && typeof data === 'object' && !Array.isArray(data)
    && ['orders', 'mutations', 'catalog'].every((key) => Array.isArray(data[key]))
    && (data.settings === undefined || (typeof data.settings === 'object' && !Array.isArray(data.settings)));
}

async function applyRestore(req, res, source, label) {
  if (!validState(source)) return res.status(400).json({ ok: false, error: 'Isi cadangan tidak valid (harus ada daftar pesanan, mutasi, dan katalog).' });
  const db = await loadDb();
  const safety = await backupNow(db);
  for (const key of RESTORABLE) {
    if (source[key] !== undefined) db[key] = structuredClone(source[key]);
    else if (key === 'wages' || key === 'allocations') db[key] = [];
  }
  const count = summarize(db);
  audit.logActivity(db, req.user, { action: 'backup.restore', summary: `Database dipulihkan dari ${label} (${count.orders} pesanan, ${count.mutations} mutasi, ${count.catalog} produk). Data sebelum pemulihan disimpan sebagai cadangan ${safety}.` });
  await saveDb(db);
  return res.json({ ok: true, safetyBackup: safety, current: summarize(db) });
}

async function restoreBackup(req, res, next) {
  try {
    if (ownerOnly(req, res)) return;
    const source = await readBackup(req.params.name);
    if (!source) return res.status(404).json({ ok: false, error: 'Cadangan tidak ditemukan.' });
    return await applyRestore(req, res, source, `cadangan ${req.params.name}`);
  } catch (err) { next(err); }
}

async function restoreFromFile(req, res, next) {
  try {
    if (ownerOnly(req, res)) return;
    return await applyRestore(req, res, req.body?.data, 'file cadangan yang diunggah');
  } catch (err) { next(err); }
}

module.exports = { getActivity, getTrash, restoreTrash, deleteTrash, getBackups, downloadBackup, restoreBackup, restoreFromFile, validState, RESTORABLE };
