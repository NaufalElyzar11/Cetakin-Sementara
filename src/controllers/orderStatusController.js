'use strict';

const { loadDb } = require('../config/db.js');
const financeCore = require('../../finance-core.js');
const orderStatus = require('../../order-status-core.js');

// GET /api/order-status?kode=CTK-XXXX-XXXX — publik, dibatasi rate limiter di router.
async function getOrderStatus(req, res, next) {
  try {
    res.set('Cache-Control', 'no-store');
    const code = orderStatus.normalizeCode(req.query.kode || req.query.code);
    if (!code) return res.status(400).json({ ok: false, error: 'Format kode tidak dikenali. Contoh: CTK-AB2C-D3EF.' });
    const db = await loadDb();
    const raw = (db.orders || []).find((o) => o.trackingCode === code);
    if (!raw) return res.status(404).json({ ok: false, error: 'Kode tidak ditemukan. Periksa lagi kode di nota.' });
    // Hitung pembayaran dengan aturan yang sama seperti dashboard admin.
    const summary = financeCore.computeUnitSummary(db, raw.unit, null);
    const order = (summary.orders || []).find((o) => o.id === raw.id) || raw;
    return res.json({ ok: true, order: orderStatus.publicView(order) });
  } catch (err) {
    next(err);
  }
}

module.exports = { getOrderStatus };
