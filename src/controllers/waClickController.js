'use strict';

const { loadDb, readSideDoc, updateSideDoc } = require('../config/db.js');
const clicks = require('../services/wa-clicks.js');

// POST /api/wa-click — publik, dikirim contact.js saat tombol WhatsApp diklik.
async function recordClick(req, res) {
  const key = clicks.sourceKey(req.body);
  if (!key) return res.status(400).json({ ok: false, error: 'Sumber klik tidak dikenal.' });
  const day = clicks.dayOf();
  try {
    await updateSideDoc(clicks.docName(day), (doc) => clicks.addClick(doc, key, day));
  } catch (err) {
    // Hitungan yang gagal tidak boleh mengganggu pengunjung; WhatsApp tetap terbuka.
    console.error('[KLIK WA]', err.message);
    return res.status(503).json({ ok: false, error: 'Klik belum tercatat.' });
  }
  return res.status(204).end();
}

// GET /api/admin/wa-clicks — ringkasan 30 hari untuk dashboard admin.
async function getReport(req, res, next) {
  try {
    const now = Date.now();
    const days = 30;
    const names = new Set([clicks.docName(clicks.dayOf(now)), clicks.docName(clicks.dayOf(now - (days - 1) * 86400000))]);
    const [db, ...docs] = await Promise.all([loadDb(), ...[...names].map((name) => readSideDoc(name))]);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, ...clicks.report(docs, db.catalog, { days, now }) });
  } catch (err) {
    return next(err);
  }
}

module.exports = { recordClick, getReport };
