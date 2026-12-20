'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const { requireAuth } = require('../middleware/auth.js');
const { DB_CONFLICT } = require('../config/db.js');
const authController = require('../controllers/authController.js');
const catalogController = require('../controllers/catalogController.js');
const financeController = require('../controllers/financeController.js');
const orderStatusController = require('../controllers/orderStatusController.js');
const adminDataController = require('../controllers/adminDataController.js');
const uploadController = require('../controllers/uploadController.js');
const waClickController = require('../controllers/waClickController.js');

const router = express.Router();

// Jika simpan bentrok dengan admin lain (DB_CONFLICT), jalankan ulang handler dengan data terbaru.
// Aman karena setiap handler membaca database dari awal dan baru menjawab setelah simpan berhasil.
function retryOnConflict(handler, attempts = 3) {
  return (req, res, next) => {
    let tries = 0;
    const run = () => {
      tries += 1;
      const done = (err) => {
        if (err && err.code === DB_CONFLICT && tries < attempts && !res.headersSent) return run();
        return next(err);
      };
      Promise.resolve(handler(req, res, done)).catch(done);
    };
    run();
  };
}

// Rate limiter khusus login untuk mencegah brute-force password
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 menit
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Terlalu banyak percobaan login. Silakan coba lagi beberapa menit.' }
});

// 1. Root & Healthcheck Endpoints
router.get(['/', ''], (req, res) => {
  res.json({
    ok: true,
    service: 'cetakin-cloud-erp',
    status: 'online',
    timestamp: new Date().toISOString()
  });
});

router.get('/health', (req, res) => {
  res.json({ ok: true, status: 'healthy', service: 'cetakin-cloud-erp', timestamp: new Date().toISOString() });
});

// 2. Public Catalog Endpoint
router.get('/catalog', catalogController.getPublicCatalog);

// Cek status pesanan oleh pelanggan. Kode acak 8 karakter; limiter menahan tebak-tebakan massal.
const orderStatusLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Terlalu banyak pengecekan. Coba lagi beberapa menit lagi.' }
});
router.get('/order-status', orderStatusLimiter, orderStatusController.getOrderStatus);

// Hitungan klik tombol WhatsApp; limiter menahan angka palsu dari satu pengunjung.
const waClickLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Terlalu banyak permintaan.' }
});
router.post('/wa-click', waClickLimiter, waClickController.recordClick);

// 3. Auth Routes
router.post('/auth/login', loginLimiter, retryOnConflict(authController.login));
router.get('/auth/me', requireAuth, authController.getMe);
router.post('/auth/password', requireAuth, retryOnConflict(authController.updatePassword));
router.post('/auth/logout-others', requireAuth, retryOnConflict(authController.logoutOthers));

// 4. Admin Catalog CRUD Routes
router.get('/admin/catalog', requireAuth, catalogController.getAdminCatalog);
router.post('/admin/catalog', requireAuth, retryOnConflict(catalogController.createProduct));
router.put('/admin/catalog/:id', requireAuth, retryOnConflict(catalogController.updateProduct));
router.delete('/admin/catalog/:id', requireAuth, retryOnConflict(catalogController.deleteProduct));
router.post('/admin/catalog-image', requireAuth, uploadController.uploadProductImage);

// 4b. Riwayat aktivitas, Sampah, dan cadangan
router.get('/admin/activity', requireAuth, adminDataController.getActivity);
router.get('/admin/wa-clicks', requireAuth, waClickController.getReport);
router.get('/admin/trash', requireAuth, adminDataController.getTrash);
router.post('/admin/trash/:id/restore', requireAuth, retryOnConflict(adminDataController.restoreTrash));
router.delete('/admin/trash/:id', requireAuth, retryOnConflict(adminDataController.deleteTrash));
router.get('/admin/backups', requireAuth, adminDataController.getBackups);
router.get('/admin/backups/:name', requireAuth, adminDataController.downloadBackup);
router.post('/admin/backups/:name/restore', requireAuth, retryOnConflict(adminDataController.restoreBackup));
router.post('/admin/backups-file/restore', requireAuth, retryOnConflict(adminDataController.restoreFromFile));

// 5. Finance & Shared QRIS ERP Routes
router.get('/finance/dashboard', requireAuth, retryOnConflict(financeController.getDashboard));
router.post('/finance/orders', requireAuth, retryOnConflict(financeController.createOrder));
router.put('/finance/orders/:id', requireAuth, retryOnConflict(financeController.updateOrder));
router.delete('/finance/orders/:id', requireAuth, retryOnConflict(financeController.deleteOrder));

router.post('/finance/mutations', requireAuth, retryOnConflict(financeController.createMutation));
router.delete('/finance/mutations/:id', requireAuth, retryOnConflict(financeController.deleteMutation));

router.post('/finance/qris-payout', requireAuth, retryOnConflict(financeController.processQrisPayout));

router.post('/finance/wages', requireAuth, retryOnConflict(financeController.createWage));
router.delete('/finance/wages/:id', requireAuth, retryOnConflict(financeController.deleteWage));

router.put('/finance/settings', requireAuth, retryOnConflict(financeController.updateSettings));

module.exports = router;
