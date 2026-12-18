'use strict';

const { loadDb, saveDb } = require('../config/db.js');
const { canAccessUnit } = require('../middleware/auth.js');
const financeCore = require('../../finance-core.js');
const crypto = require('crypto');
const orderStatus = require('../../order-status-core.js');
const audit = require('../services/audit.js');

const randomInt = (max) => crypto.randomInt(max);

function parseDecimalNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  const text = String(value ?? '').trim().replace(',', '.');
  if (!text) return NaN;
  const num = Number(text);
  return Number.isFinite(num) ? num : NaN;
}

function roundQty(value) {
  const num = parseDecimalNumber(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function normalizeOrderQty(value) {
  const rounded = roundQty(value);
  return rounded > 0 ? Math.max(0.01, rounded) : 1;
}

function normalizeUnit(value) {
  const cleaned = String(value ?? '').trim().toLowerCase();
  if (!cleaned || cleaned.length > 16 || !/^[a-z0-9/%.-]+$/.test(cleaned)) return 'pcs';
  return cleaned;
}

function formatQty(value) {
  const num = roundQty(value);
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2, useGrouping: false }).format(num);
}

function formatItemSummary(item) {
  const qtyText = formatQty(item.quantity);
  return item.unit && item.unit !== 'pcs'
    ? `${item.productName} (${qtyText} ${item.unit})`
    : `${item.productName} (${qtyText}x)`;
}

const normalizePhone = orderStatus.normalizePhone;

function orderSequenceFromId(id, prefix) {
  const value = String(id || '');
  if (!value.startsWith(prefix)) return 0;
  const suffix = value.slice(prefix.length);
  if (!/^\d+$/.test(suffix)) return 0;
  const sequence = Number(suffix);
  return Number.isSafeInteger(sequence) ? sequence : 0;
}

function highestOrderSequence(db, unit, prefix) {
  const savedSequence = Number(db.orderSequences?.[unit]);
  let highest = Number.isSafeInteger(savedSequence) && savedSequence > 0 ? savedSequence : 0;
  for (const order of db.orders || []) {
    highest = Math.max(highest, orderSequenceFromId(order.id, prefix));
  }
  // Mutasi dan upah tetap menjadi jejak ID pesanan yang sudah dihapus.
  for (const entry of [...(db.mutations || []), ...(db.wages || [])]) {
    highest = Math.max(highest, orderSequenceFromId(entry.orderId, prefix));
  }
  return highest;
}

function rememberOrderSequence(db, unit, sequence) {
  if (!db.orderSequences || typeof db.orderSequences !== 'object' || Array.isArray(db.orderSequences)) {
    db.orderSequences = {};
  }
  db.orderSequences[unit] = sequence;
}

async function getDashboard(req, res, next) {
  try {
    const db = await loadDb();
    const user = req.user;
    const filterMonth = req.query.month || '';
    // Pesanan lama (sebelum ada fitur cek status) diberi kode sekali, lalu disimpan.
    if (orderStatus.assignCodes(db.orders, randomInt) > 0) await saveDb(db);

    const result = {
      ok: true,
      user,
      settings: db.settings || financeCore.DEFAULT_SETTINGS,
      units: {}
    };

    if (req.query.calculator === '1') {
      result.calculatorConfig = {
        DEFAULT_SETTINGS: financeCore.DEFAULT_SETTINGS,
        CLICKER_PRESETS: financeCore.CLICKER_PRESETS,
        ROBOTIKA_PRESETS: canAccessUnit(user, 'robotika') ? financeCore.ROBOTIKA_PRESETS : []
      };
    }

    for (const unit of ['3d-print', 'robotika']) {
      if (!canAccessUnit(user, unit)) continue;
      const summary = financeCore.computeUnitSummary(db, unit, filterMonth || null);
      // Tagihan belum lunas selalu dihitung dari semua bulan, tidak ikut filter bulan.
      const all = filterMonth ? financeCore.computeUnitSummary(db, unit, null) : summary;
      summary.unpaidOrders = all.orders
        .filter((o) => o.status !== 'Batal' && Number(o.remainingBill) > 0)
        .map((o) => ({ id: o.id, date: o.date, customer: o.customer, customerPhone: o.customerPhone || '', productName: o.productName, status: o.status, effectiveBill: o.effectiveBill ?? o.netBill, netPaid: o.netPaid, remainingBill: o.remainingBill, trackingCode: o.trackingCode || '', stage: o.stage || '' }))
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
      result.units[unit] = summary;
    }
    if (user.role === 'owner') {
      result.sharedQris = financeCore.computeSharedQrisReconciliation(db);
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.json(result);
  } catch (err) {
    next(err);
  }
}

async function createOrder(req, res, next) {
  try {
    const db = await loadDb();
    const user = req.user;
    const body = req.body || {};
    const unit = body.unit === 'robotika' ? 'robotika' : '3d-print';

    if (!canAccessUnit(user, unit)) {
      return res.status(403).json({ ok: false, error: 'Anda tidak memiliki akses ke divisi ini.' });
    }

    const prefix = unit === '3d-print' ? 'ORD-3D-' : 'ORD-ROBO-';
    const sequence = highestOrderSequence(db, unit, prefix);
    const id = String(body.id || '').trim() || `${prefix}${String(sequence + 1).padStart(3, '0')}`;

    if ((db.orders || []).some((o) => o.id === id)) {
      return res.status(400).json({ ok: false, error: `ID Pesanan "${id}" sudah ada.` });
    }
    if ([...(db.mutations || []), ...(db.wages || [])].some((entry) => entry.orderId === id)) {
      return res.status(400).json({ ok: false, error: 'ID pesanan pernah digunakan dalam riwayat mutasi atau upah. Gunakan ID baru.' });
    }

    const customerPhone = normalizePhone(body.customerPhone);
    if (customerPhone === null) {
      return res.status(400).json({ ok: false, error: 'Nomor WhatsApp pelanggan tidak valid. Contoh: 0812 3456 7890.' });
    }

    const netBill = Math.max(0, Math.round(Number(body.netBill) || 0));
    const initialHpp = Math.max(0, Math.round(Number(body.initialHpp) || 0));
    const wageInHpp = Math.max(0, Math.round(Number(body.wageInHpp) || 0));
    const status = ['Proses', 'Selesai', 'Batal'].includes(body.status) ? body.status : 'Proses';
    const date = body.date || new Date().toISOString().slice(0, 10);
    const completedDate = status === 'Selesai' ? (body.completedDate || date) : (body.completedDate || '');

    const rawItems = Array.isArray(body.items) && body.items.length > 0 ? body.items : null;
    const findCatalogProd = (prodId) => (prodId ? (db.catalog || []).find((p) => p.id === prodId) : null);
    const items = rawItems
      ? rawItems.map((it) => {
          const itProductId = String(it.productId || '').trim();
          const prod = findCatalogProd(itProductId);
          const itQty = normalizeOrderQty(it.quantity);
          const itPrice = Math.max(0, Math.round(Number(it.price) || 0));
          const itHpp = Math.max(0, Math.round(Number(it.hpp) || 0));
          const itUnit = normalizeUnit(it.unit || prod?.unit);
          return {
            productId: itProductId,
            productName: String(it.productName || 'Komponen').trim(),
            quantity: itQty,
            unit: itUnit,
            price: itPrice,
            hpp: itHpp,
            subtotal: Math.max(0, Math.round(Number(it.subtotal) || (itQty * itPrice)))
          };
        })
      : (() => {
          const singleProductId = String(body.productId || '').trim();
          const prod = findCatalogProd(singleProductId);
          const singleQty = normalizeOrderQty(body.quantity);
          return [{
            productId: singleProductId,
            productName: String(body.productName || 'Pesanan').trim(),
            quantity: singleQty,
            unit: normalizeUnit(body.itemUnit || prod?.unit),
            price: Math.max(0, Math.round(Number(body.price || (Number(body.netBill) || 0) / singleQty))),
            hpp: Math.max(0, Math.round(Number(body.hpp || (Number(body.initialHpp) || 0) / singleQty))),
            subtotal: Math.max(0, Math.round(Number(body.netBill) || 0))
          }];
        })();

    const totalQuantity = roundQty(items.reduce((sum, it) => sum + it.quantity, 0));
    const summaryProductName = String(body.productName || '').trim() || items.map((it) => formatItemSummary(it)).join(', ');

    const newOrder = {
      id,
      unit,
      date,
      completedDate,
      customer: String(body.customer || 'Pelanggan').trim(),
      customerPhone,
      productName: summaryProductName,
      productId: items[0]?.productId || String(body.productId || '').trim(),
      quantity: totalQuantity,
      netBill,
      status,
      initialHpp,
      wageInHpp,
      proofUrl: String(body.proofUrl || '').trim(),
      notes: String(body.notes || '').trim(),
      items,
      trackingCode: orderStatus.newCode(db.orders, randomInt),
      stage: 'antri',
      stageUpdatedAt: new Date().toISOString()
    };

    if (body.deductStock) {
      for (const it of items) {
        if (it.productId) {
          const prod = (db.catalog || []).find((p) => p.id === it.productId);
          if (prod) {
            prod.stock = Math.max(0, roundQty((parseDecimalNumber(prod.stock) || 0) - it.quantity));
            prod.updated_at = date;
          }
        }
      }
    }

    if (body.autoRecordPayment && Number(body.paidAmount) > 0) {
      const payAccount = ['Merchant', 'Bank usaha', 'Kas tunai'].includes(body.paymentAccount)
        ? body.paymentAccount
        : 'Merchant';
      const trxPrefix = unit === '3d-print' ? 'TRX-3D-' : 'TRX-ROBO-';
      const trxCount = (db.mutations || []).filter((m) => m.unit === unit).length;
      db.mutations.push({
        id: `${trxPrefix}${String(trxCount + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`,
        unit,
        date,
        type: 'Pembayaran pelanggan',
        orderId: id,
        description: `Pembayaran ${newOrder.productName} (${newOrder.customer})`,
        fromAccount: 'Pelanggan',
        toAccount: payAccount,
        amount: Math.round(Number(body.paidAmount)),
        party: '',
        fundPot: 'Operasional',
        allocationMonth: '',
        proofUrl: newOrder.proofUrl
      });
    }

    if (unit === '3d-print' && body.autoRecordWage && Number(body.activeMinutes) > 0) {
      const uphCount = (db.wages || []).filter((w) => w.unit === unit).length;
      db.wages.push({
        id: `UPH-3D-${String(uphCount + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`,
        unit: '3d-print',
        date,
        orderId: id,
        worker: body.worker === 'Partner' ? 'Partner' : 'Saya',
        minutes: Math.round(Number(body.activeMinutes)),
        ratePerHour: Number(db.settings?.laborRatePerHour) || 15000,
        task: `Pengerjaan ${newOrder.productName}`
      });
    }

    db.orders.unshift(newOrder);
    rememberOrderSequence(db, unit, Math.max(sequence, orderSequenceFromId(id, prefix)));
    audit.logActivity(db, user, { action: 'order.create', unit, target: id, summary: `Pesanan ${id} dibuat: ${newOrder.customer}, ${newOrder.productName}, ${audit.rupiah(netBill)}${body.deductStock ? ' (stok dikurangi)' : ''}` });
    await saveDb(db);
    return res.status(201).json({ ok: true, order: newOrder });
  } catch (err) {
    next(err);
  }
}

async function updateOrder(req, res, next) {
  try {
    const db = await loadDb();
    const user = req.user;
    const orderId = req.params.id;
    const idx = (db.orders || []).findIndex((o) => o.id === orderId);

    if (idx === -1) {
      return res.status(404).json({ ok: false, error: 'Pesanan tidak ditemukan.' });
    }
    const existing = db.orders[idx];
    if (!canAccessUnit(user, existing.unit)) {
      return res.status(403).json({ ok: false, error: 'Akses ditolak.' });
    }

    const body = req.body || {};
    const nextStatus = body.status || existing.status;
    if (body.stage !== undefined && !orderStatus.isValidStage(body.stage)) {
      return res.status(400).json({ ok: false, error: 'Tahap pengerjaan tidak dikenal.' });
    }
    const stageChanged = body.stage !== undefined && body.stage !== existing.stage;
    const customerPhone = body.customerPhone !== undefined ? normalizePhone(body.customerPhone) : (existing.customerPhone || '');
    if (customerPhone === null) {
      return res.status(400).json({ ok: false, error: 'Nomor WhatsApp pelanggan tidak valid. Contoh: 0812 3456 7890.' });
    }
    const updated = {
      ...existing,
      customer: body.customer !== undefined ? String(body.customer).trim() : existing.customer,
      customerPhone,
      productName: body.productName !== undefined ? String(body.productName).trim() : existing.productName,
      quantity: body.quantity !== undefined ? normalizeOrderQty(body.quantity) : existing.quantity,
      netBill: body.netBill !== undefined ? Math.max(0, Math.round(Number(body.netBill))) : existing.netBill,
      initialHpp: body.initialHpp !== undefined ? Math.max(0, Math.round(Number(body.initialHpp))) : existing.initialHpp,
      wageInHpp: body.wageInHpp !== undefined ? Math.max(0, Math.round(Number(body.wageInHpp))) : existing.wageInHpp,
      status: nextStatus,
      completedDate: nextStatus === 'Selesai' && !existing.completedDate ? new Date().toISOString().slice(0, 10) : (body.completedDate ?? existing.completedDate),
      notes: body.notes !== undefined ? String(body.notes).trim() : existing.notes,
      items: Array.isArray(body.items) ? body.items : existing.items,
      trackingCode: existing.trackingCode || orderStatus.newCode(db.orders, randomInt),
      stage: body.stage !== undefined ? body.stage : existing.stage,
      stageUpdatedAt: stageChanged || nextStatus !== existing.status ? new Date().toISOString() : existing.stageUpdatedAt
    };

    db.orders[idx] = updated;
    const changes = [];
    if (updated.status !== existing.status) changes.push(`status ${existing.status} → ${updated.status}`);
    if (stageChanged) changes.push(`tahap → ${orderStatus.stageLabel(updated.stage, updated.unit)}`);
    if (Number(updated.netBill) !== Number(existing.netBill)) changes.push(`tagihan ${audit.rupiah(existing.netBill)} → ${audit.rupiah(updated.netBill)}`);
    if (Number(updated.initialHpp) !== Number(existing.initialHpp)) changes.push(`HPP ${audit.rupiah(existing.initialHpp)} → ${audit.rupiah(updated.initialHpp)}`);
    if (updated.customer !== existing.customer) changes.push(`pelanggan "${existing.customer}" → "${updated.customer}"`);
    if (updated.customerPhone !== (existing.customerPhone || '')) changes.push(updated.customerPhone ? 'nomor WhatsApp disimpan' : 'nomor WhatsApp dihapus');
    audit.logActivity(db, user, { action: 'order.update', unit: updated.unit, target: orderId, summary: `Pesanan ${orderId} diubah${changes.length ? `: ${changes.join('; ')}` : ''}` });
    await saveDb(db);
    return res.json({ ok: true, order: updated });
  } catch (err) {
    next(err);
  }
}

async function deleteOrder(req, res, next) {
  try {
    const db = await loadDb();
    const user = req.user;
    const orderId = req.params.id;
    const idx = (db.orders || []).findIndex((o) => o.id === orderId);

    if (idx === -1) return res.status(404).json({ ok: false, error: 'Pesanan tidak ditemukan.' });
    const order = db.orders[idx];
    if (!canAccessUnit(user, order.unit)) return res.status(403).json({ ok: false, error: 'Akses ditolak.' });

    const hasLinkedEntries = [...(db.mutations || []), ...(db.wages || [])]
      .some((entry) => entry.unit === order.unit && entry.orderId === orderId);
    if (hasLinkedEntries) {
      return res.status(409).json({
        ok: false,
        error: 'Pesanan belum bisa dihapus karena masih memiliki mutasi atau rekap upah terkait. Gunakan status Batal, atau tinjau dan selesaikan data terkait terlebih dahulu.'
      });
    }

    const prefix = order.unit === '3d-print' ? 'ORD-3D-' : 'ORD-ROBO-';
    rememberOrderSequence(db, order.unit, highestOrderSequence(db, order.unit, prefix));
    db.orders.splice(idx, 1);
    audit.moveToTrash(db, user, 'order', order);
    audit.logActivity(db, user, { action: 'order.delete', unit: order.unit, target: orderId, summary: `Pesanan dipindah ke Sampah: ${audit.describe('order', order)}` });
    await saveDb(db);
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function createMutation(req, res, next) {
  try {
    const db = await loadDb();
    const user = req.user;
    const body = req.body || {};
    const unit = body.unit === 'robotika' ? 'robotika' : '3d-print';

    if (!canAccessUnit(user, unit)) {
      return res.status(403).json({ ok: false, error: 'Anda tidak memiliki akses ke divisi ini.' });
    }

    const orderId = String(body.orderId || '').trim();
    if (orderId && !(db.orders || []).some((order) => order.id === orderId && order.unit === unit)) {
      return res.status(400).json({ ok: false, error: 'Pesanan tidak ditemukan di divisi ini.' });
    }

    const amount = Math.round(Number(body.amount) || 0);
    if (amount <= 0) {
      return res.status(400).json({ ok: false, error: 'Nominal mutasi harus lebih besar dari Rp 0.' });
    }

    const trxPrefix = unit === '3d-print' ? 'TRX-3D-' : 'TRX-ROBO-';
    const count = (db.mutations || []).filter((m) => m.unit === unit).length;
    const id = String(body.id || '').trim() || `${trxPrefix}${String(count + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`;

    const newMutation = {
      id,
      unit,
      date: body.date || new Date().toISOString().slice(0, 10),
      type: String(body.type || 'Pembayaran pelanggan').trim(),
      orderId,
      description: String(body.description || '').trim(),
      fromAccount: String(body.fromAccount || 'Pelanggan').trim(),
      toAccount: String(body.toAccount || 'Merchant').trim(),
      amount,
      party: String(body.party || '').trim(),
      advanceCode: String(body.advanceCode || '').trim(),
      fundPot: String(body.fundPot || 'Operasional').trim(),
      allocationMonth: String(body.allocationMonth || '').trim(),
      proofUrl: String(body.proofUrl || '').trim()
    };

    db.mutations.unshift(newMutation);
    audit.logActivity(db, user, { action: 'mutation.create', unit, target: id, summary: `Mutasi ${id} dicatat: ${newMutation.type}, ${audit.rupiah(amount)} (${newMutation.fromAccount} → ${newMutation.toAccount})${orderId ? ` untuk ${orderId}` : ''}` });
    await saveDb(db);
    return res.status(201).json({ ok: true, mutation: newMutation });
  } catch (err) {
    next(err);
  }
}

async function deleteMutation(req, res, next) {
  try {
    const db = await loadDb();
    const user = req.user;
    const trxId = req.params.id;
    const idx = (db.mutations || []).findIndex((m) => m.id === trxId);

    if (idx === -1) return res.status(404).json({ ok: false, error: 'Mutasi tidak ditemukan.' });
    if (!canAccessUnit(user, db.mutations[idx].unit)) return res.status(403).json({ ok: false, error: 'Akses ditolak.' });

    const [removed] = db.mutations.splice(idx, 1);
    audit.moveToTrash(db, user, 'mutation', removed);
    audit.logActivity(db, user, { action: 'mutation.delete', unit: removed.unit, target: trxId, summary: `Mutasi dipindah ke Sampah: ${audit.describe('mutation', removed)}` });
    await saveDb(db);
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function processQrisPayout(req, res, next) {
  try {
    const db = await loadDb();
    const user = req.user;
    if (user.role !== 'owner') {
      return res.status(403).json({ ok: false, error: 'Hanya Super Owner yang dapat mencatat pencairan gabungan 1 QRIS.' });
    }

    const body = req.body || {};
    const date = body.date || new Date().toISOString().slice(0, 10);
    const amount3D = Math.max(0, Math.round(Number(body.amount3D) || 0));
    const amountRobo = Math.max(0, Math.round(Number(body.amountRobo) || 0));
    const mdrFee3D = Math.max(0, Math.round(Number(body.mdrFee3D) || 0));
    const mdrFeeRobo = Math.max(0, Math.round(Number(body.mdrFeeRobo) || 0));

    if (amount3D <= 0 && amountRobo <= 0) {
      return res.status(400).json({ ok: false, error: 'Masukkan nominal pencairan minimal pada salah satu bisnis.' });
    }

    const created = [];
    if (amount3D > 0) {
      const net3D = Math.max(0, amount3D - mdrFee3D);
      if (net3D > 0) {
        const m1 = {
          id: `TRX-3D-PAYOUT-${Date.now().toString().slice(-4)}`,
          unit: '3d-print',
          date,
          type: 'Transfer internal',
          orderId: '',
          description: 'Pencairan Saldo QRIS Bersama ke Bank Usaha (Porsi 3D Print)',
          fromAccount: 'Merchant',
          toAccount: 'Bank usaha',
          amount: net3D,
          party: '',
          advanceCode: '',
          fundPot: 'Operasional',
          allocationMonth: '',
          proofUrl: ''
        };
        db.mutations.unshift(m1);
        created.push(m1);
      }
      if (mdrFee3D > 0) {
        const f1 = {
          id: `TRX-3D-MDR-${Date.now().toString().slice(-4)}`,
          unit: '3d-print',
          date,
          type: 'Biaya di luar HPP',
          orderId: '',
          description: 'Potongan MDR QRIS (Porsi 3D Print)',
          fromAccount: 'Merchant',
          toAccount: 'Pemasok',
          amount: mdrFee3D,
          party: '',
          advanceCode: '',
          fundPot: 'Operasional',
          allocationMonth: '',
          proofUrl: ''
        };
        db.mutations.unshift(f1);
        created.push(f1);
      }
    }

    if (amountRobo > 0) {
      const netRobo = Math.max(0, amountRobo - mdrFeeRobo);
      if (netRobo > 0) {
        const m2 = {
          id: `TRX-ROBO-PAYOUT-${Date.now().toString().slice(-4)}`,
          unit: 'robotika',
          date,
          type: 'Transfer internal',
          orderId: '',
          description: 'Pencairan Saldo QRIS Bersama ke Bank Usaha (Porsi Robotika)',
          fromAccount: 'Merchant',
          toAccount: 'Bank usaha',
          amount: netRobo,
          party: '',
          advanceCode: '',
          fundPot: 'Operasional',
          allocationMonth: '',
          proofUrl: ''
        };
        db.mutations.unshift(m2);
        created.push(m2);
      }
      if (mdrFeeRobo > 0) {
        const f2 = {
          id: `TRX-ROBO-MDR-${Date.now().toString().slice(-4)}`,
          unit: 'robotika',
          date,
          type: 'Biaya di luar HPP',
          orderId: '',
          description: 'Potongan MDR QRIS (Porsi Robotika)',
          fromAccount: 'Merchant',
          toAccount: 'Pemasok',
          amount: mdrFeeRobo,
          party: '',
          advanceCode: '',
          fundPot: 'Operasional',
          allocationMonth: '',
          proofUrl: ''
        };
        db.mutations.unshift(f2);
        created.push(f2);
      }
    }

    audit.logActivity(db, user, { action: 'qris.payout', summary: `Pencairan QRIS dicatat: 3D Print ${audit.rupiah(amount3D)} (MDR ${audit.rupiah(mdrFee3D)}), Robotika ${audit.rupiah(amountRobo)} (MDR ${audit.rupiah(mdrFeeRobo)})` });
    await saveDb(db);
    return res.status(201).json({ ok: true, created });
  } catch (err) {
    next(err);
  }
}

async function createWage(req, res, next) {
  try {
    const db = await loadDb();
    const user = req.user;
    const body = req.body || {};
    const unit = body.unit === 'robotika' ? 'robotika' : '3d-print';

    if (!canAccessUnit(user, unit)) {
      return res.status(403).json({ ok: false, error: 'Akses ditolak.' });
    }

    const minutes = Math.max(0, Math.round(Number(body.minutes) || 0));
    const ratePerHour = Math.max(0, Math.round(Number(body.ratePerHour) || db.settings?.laborRatePerHour || 15000));
    const newWage = {
      id: `UPH-${Date.now().toString().slice(-5)}`,
      unit,
      date: body.date || new Date().toISOString().slice(0, 10),
      orderId: String(body.orderId || '').trim(),
      worker: body.worker === 'Partner' ? 'Partner' : 'Saya',
      minutes,
      ratePerHour,
      task: String(body.task || 'Pekerjaan produksi').trim()
    };

    db.wages.unshift(newWage);
    audit.logActivity(db, user, { action: 'wage.create', unit, target: newWage.id, summary: `Upah ${newWage.id} dicatat: ${newWage.worker}, ${minutes} menit${newWage.orderId ? ` untuk ${newWage.orderId}` : ''}` });
    await saveDb(db);
    return res.status(201).json({ ok: true, wage: newWage });
  } catch (err) {
    next(err);
  }
}

async function deleteWage(req, res, next) {
  try {
    const db = await loadDb();
    const user = req.user;
    const wageId = req.params.id;
    const idx = (db.wages || []).findIndex((w) => w.id === wageId);

    if (idx === -1) return res.status(404).json({ ok: false, error: 'Data upah tidak ditemukan.' });
    if (!canAccessUnit(user, db.wages[idx].unit)) return res.status(403).json({ ok: false, error: 'Akses ditolak.' });

    const [removedWage] = db.wages.splice(idx, 1);
    audit.moveToTrash(db, user, 'wage', removedWage);
    audit.logActivity(db, user, { action: 'wage.delete', unit: removedWage.unit, target: wageId, summary: `Upah dipindah ke Sampah: ${audit.describe('wage', removedWage)}` });
    await saveDb(db);
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function updateSettings(req, res, next) {
  try {
    const db = await loadDb();
    const user = req.user;
    if (user.role !== 'owner') {
      return res.status(403).json({ ok: false, error: 'Hanya Super Owner yang dapat mengubah pengaturan parameter usaha.' });
    }

    const body = req.body || {};
    const before = db.settings || financeCore.DEFAULT_SETTINGS;
    db.settings = {
      ...before,
      ...body
    };
    const changed = Object.keys(body).filter((key) => JSON.stringify(before[key]) !== JSON.stringify(db.settings[key]));
    audit.logActivity(db, user, { action: 'settings.update', summary: changed.length ? `Pengaturan diubah: ${changed.map((key) => `${key} ${JSON.stringify(before[key] ?? null)} → ${JSON.stringify(db.settings[key])}`).join('; ').slice(0, 380)}` : 'Pengaturan disimpan tanpa perubahan' });
    await saveDb(db);
    return res.json({ ok: true, settings: db.settings });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  normalizePhone,
  getDashboard,
  createOrder,
  updateOrder,
  deleteOrder,
  createMutation,
  deleteMutation,
  processQrisPayout,
  createWage,
  deleteWage,
  updateSettings
};
