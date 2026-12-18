'use strict';

// Riwayat aktivitas admin dan "Sampah" (data terhapus yang masih bisa dipulihkan).
// Keduanya disimpan di dokumen state yang sama: db.activity dan db.trash.

const ACTIVITY_LIMIT = 1000;
const TRASH_DAYS = 30;
const KINDS = Object.freeze({ order: 'orders', mutation: 'mutations', wage: 'wages', product: 'catalog' });
const KIND_LABEL = Object.freeze({ order: 'Pesanan', mutation: 'Mutasi kas', wage: 'Upah', product: 'Produk' });

const rupiah = (amount) => `Rp${new Intl.NumberFormat('id-ID').format(Math.round(Number(amount) || 0))}`;
const nowIso = () => new Date().toISOString();

function randomId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

// entry: { action, summary, unit?, type?, target? }. unit = '3d-print'|'robotika'; type = jenis katalog.
function logActivity(db, user, entry) {
  if (!Array.isArray(db.activity)) db.activity = [];
  db.activity.unshift({
    id: randomId('ACT'),
    at: nowIso(),
    user: user?.username || 'sistem',
    name: user?.name || user?.username || 'Sistem',
    action: String(entry.action || ''),
    summary: String(entry.summary || '').slice(0, 400),
    unit: entry.unit || '',
    type: entry.type || '',
    target: entry.target ? String(entry.target) : ''
  });
  if (db.activity.length > ACTIVITY_LIMIT) db.activity.length = ACTIVITY_LIMIT;
}

function purgeTrash(db, now = Date.now()) {
  if (!Array.isArray(db.trash)) { db.trash = []; return 0; }
  const before = db.trash.length;
  db.trash = db.trash.filter((entry) => now - Date.parse(entry.deletedAt) < TRASH_DAYS * 86400000);
  return before - db.trash.length;
}

function moveToTrash(db, user, kind, item) {
  purgeTrash(db);
  const entry = { id: randomId('TRASH'), kind, item, deletedAt: nowIso(), deletedBy: user?.username || 'sistem', unit: item.unit || '', type: kind === 'product' ? item.type : '' };
  db.trash.unshift(entry);
  return entry;
}

// Hak akses mengikuti hak menghapus data aslinya.
function canSeeEntry(user, entry, access) {
  if (!user) return false;
  if (user.role === 'owner') return true;
  if (entry.unit) return access.canAccessUnit(user, entry.unit);
  if (entry.type) return access.canManageCatalogType(user, entry.type);
  return entry.user === user.username;
}

function describe(kind, item) {
  if (kind === 'order') return `${item.id} · ${item.customer || '-'} · ${item.productName || ''} · ${rupiah(item.netBill)}`;
  if (kind === 'mutation') return `${item.id} · ${item.type || ''} · ${rupiah(item.amount)}${item.description ? ` · ${item.description}` : ''}`;
  if (kind === 'wage') return `${item.id} · ${item.worker || ''} · ${item.minutes || 0} menit${item.task ? ` · ${item.task}` : ''}`;
  if (kind === 'product') return `${item.id} · ${item.name || ''} · ${rupiah(item.price)}`;
  return String(item.id || '');
}

// Ringkasan perubahan produk yang penting bagi pemilik: harga, HPP, stok, status tampil, nama.
function productChanges(before, after) {
  const changes = [];
  if (before.name !== after.name) changes.push(`nama "${before.name}" → "${after.name}"`);
  if (Number(before.price) !== Number(after.price)) changes.push(`harga ${rupiah(before.price)} → ${rupiah(after.price)}`);
  if (Number(before.cost_price || 0) !== Number(after.cost_price || 0)) changes.push(`HPP ${rupiah(before.cost_price)} → ${rupiah(after.cost_price)}`);
  if (Number(before.stock) !== Number(after.stock)) changes.push(`stok ${before.stock} → ${after.stock}`);
  if (Boolean(before.active) !== Boolean(after.active)) changes.push(after.active ? 'ditampilkan' : 'disembunyikan');
  if (String(before.min_stock ?? '') !== String(after.min_stock ?? '')) changes.push(`batas stok menipis ${before.min_stock ?? '-'} → ${after.min_stock ?? '-'}`);
  if (String(before.image_url || '') !== String(after.image_url || '')) changes.push('foto diganti');
  return changes;
}

module.exports = { ACTIVITY_LIMIT, TRASH_DAYS, KINDS, KIND_LABEL, logActivity, moveToTrash, purgeTrash, canSeeEntry, describe, productChanges, rupiah };
