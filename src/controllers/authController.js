'use strict';

const { loadDb, saveDb, hashPassword, verifyPassword, needsRehash, isDisallowedPassword } = require('../config/db.js');
const { createToken, authConfigured, forgetSession } = require('../middleware/auth.js');
const audit = require('../services/audit.js');

const MIN_PASSWORD = 8;
const publicUser = (user) => ({ username: user.username, name: user.name, role: user.role, allowedUnits: user.allowedUnits });

async function login(req, res, next) {
  try {
    if (!authConfigured) return res.status(503).json({ ok: false, error: 'Konfigurasi sesi admin belum tersedia.' });
    const { username, password } = req.body || {};
    const inputUser = String(username || '').trim().toLowerCase();
    const inputPass = String(password || '');
    if (isDisallowedPassword(inputPass)) return res.status(401).json({ ok: false, error: 'Username atau password salah.' });
    const db = await loadDb();

    // Dukungan variabel environment Vercel (USN, OWNER_USERNAME, ADMIN_USERNAME, PASS, PASSWORD, OWNER_PASSWORD)
    const envOwnerUser = (process.env.OWNER_USERNAME || process.env.ADMIN_USERNAME || process.env.USN || '').trim().toLowerCase();
    const envOwnerPass = process.env.OWNER_PASSWORD || process.env.ADMIN_PASSWORD || process.env.PASSWORD || process.env.PASS || '';

    // Cari user di database
    let user = (db.users || []).find((u) => u.username === inputUser);

    // Jika username cocok dengan env variable owner di Vercel
    if (!user && envOwnerUser && inputUser === envOwnerUser) {
      user = (db.users || []).find((u) => u.role === 'owner');
    }

    if (!user) {
      return res.status(401).json({ ok: false, error: 'Username atau password salah.' });
    }

    // Validasi password: cocok dengan hash di DB atau langsung cocok dengan env variable Vercel (khusus akun owner)
    const matchesDbHash = verifyPassword(user.passwordHash, inputPass);
    const matchesEnvPass = user.role === 'owner' && Boolean(envOwnerPass && inputPass === envOwnerPass);

    if (!matchesDbHash && !matchesEnvPass) {
      return res.status(401).json({ ok: false, error: 'Username atau password salah.' });
    }

    // Hash lama diganti scrypt sekali, tanpa perlu admin mengganti password.
    if (matchesDbHash && needsRehash(user.passwordHash)) {
      user.passwordHash = hashPassword(inputPass);
      await saveDb(db);
    }

    return res.json({ ok: true, token: createToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
}

async function getMe(req, res) {
  return res.json({ ok: true, user: req.user });
}

async function updatePassword(req, res, next) {
  try {
    const db = await loadDb();
    const user = req.user;
    const { oldPassword, newPassword, targetUsername } = req.body || {};
    const target = (user.role === 'owner' && targetUsername) ? targetUsername : user.username;
    const uRecord = (db.users || []).find((u) => u.username === target);

    if (!uRecord) {
      return res.status(404).json({ ok: false, error: 'User tidak ditemukan.' });
    }
    if (user.role !== 'owner' && !verifyPassword(uRecord.passwordHash, String(oldPassword || ''))) {
      return res.status(400).json({ ok: false, error: 'Password lama tidak sesuai.' });
    }
    if (!newPassword || String(newPassword).length < MIN_PASSWORD) {
      return res.status(400).json({ ok: false, error: `Password baru minimal ${MIN_PASSWORD} karakter.` });
    }
    if (isDisallowedPassword(String(newPassword))) {
      return res.status(400).json({ ok: false, error: 'Pilih password yang berbeda dari password pengembangan.' });
    }

    uRecord.passwordHash = hashPassword(String(newPassword));
    // Semua sesi lama akun ini berhenti berlaku; perangkat yang mengganti password mendapat token baru.
    uRecord.sessionVersion = (Number(uRecord.sessionVersion) || 0) + 1;
    audit.logActivity(db, user, { action: 'auth.password', target: uRecord.username, summary: uRecord.username === user.username ? 'Password diganti; perangkat lain dikeluarkan' : `Password akun "${uRecord.username}" direset oleh owner; semua sesinya dikeluarkan` });
    await saveDb(db);
    forgetSession(uRecord.username);
    return res.json({
      ok: true,
      message: `Password untuk akun "${uRecord.username}" berhasil diperbarui. Perangkat lain yang memakai akun ini sudah dikeluarkan.`,
      token: uRecord.username === user.username ? createToken(uRecord) : undefined
    });
  } catch (err) {
    next(err);
  }
}

// Keluarkan semua perangkat lain dari akun ini. Perangkat yang meminta tetap masuk dengan token baru.
async function logoutOthers(req, res, next) {
  try {
    const db = await loadDb();
    const user = req.user;
    const uRecord = (db.users || []).find((u) => u.username === user.username);
    if (!uRecord) return res.status(404).json({ ok: false, error: 'User tidak ditemukan.' });
    uRecord.sessionVersion = (Number(uRecord.sessionVersion) || 0) + 1;
    audit.logActivity(db, user, { action: 'auth.logout-others', target: uRecord.username, summary: 'Semua perangkat lain dikeluarkan dari akun ini' });
    await saveDb(db);
    forgetSession(uRecord.username);
    return res.json({ ok: true, token: createToken(uRecord), message: 'Semua perangkat lain sudah dikeluarkan.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  login,
  getMe,
  updatePassword,
  logoutOthers
};
