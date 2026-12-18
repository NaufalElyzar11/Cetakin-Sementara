// Status pesanan untuk pelanggan: kode cek acak, tahap pengerjaan, dan data publik yang aman dibagikan.
// Dipakai server (src/controllers/orderStatusController.js), admin.js, dan halaman cek-pesanan.html.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CetakinOrderStatus = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Tanpa I, L, O, 0, 1 agar tidak salah baca saat diketik dari nota.
  const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const CODE_LENGTH = 8; // 31^8 ≈ 8,5 × 10^11 kemungkinan
  const PREFIX = 'CTK';
  const SITE_URL = 'https://www.cetak-in.my.id';

  // Tahap selama status keuangan masih "Proses". Selesai/Batal mengikuti status pesanan.
  const WORK_STAGES = ['antri', 'dikerjakan', 'siap', 'dikirim'];

  function generateCode(randomInt, existing = new Set()) {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      let body = '';
      for (let i = 0; i < CODE_LENGTH; i += 1) body += ALPHABET[randomInt(ALPHABET.length)];
      const code = `${PREFIX}-${body.slice(0, 4)}-${body.slice(4)}`;
      if (!existing.has(code)) return code;
    }
    throw new Error('Gagal membuat kode cek unik.');
  }

  // Beri kode ke pesanan yang belum punya (pesanan lama). Mengembalikan jumlah yang diubah.
  function assignCodes(orders, randomInt) {
    const list = Array.isArray(orders) ? orders : [];
    const codes = new Set(list.map((o) => o.trackingCode).filter(Boolean));
    let changed = 0;
    for (const order of list) {
      if (order.trackingCode) continue;
      order.trackingCode = generateCode(randomInt, codes);
      codes.add(order.trackingCode);
      changed += 1;
    }
    return changed;
  }

  function newCode(orders, randomInt) {
    return generateCode(randomInt, new Set((orders || []).map((o) => o.trackingCode).filter(Boolean)));
  }

  // Terima ketikan bebas: huruf kecil, spasi, tanpa awalan atau tanda hubung.
  function normalizeCode(input) {
    let raw = String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (raw.startsWith(PREFIX) && raw.length === PREFIX.length + CODE_LENGTH) raw = raw.slice(PREFIX.length);
    if (raw.length !== CODE_LENGTH || [...raw].some((ch) => !ALPHABET.includes(ch))) return '';
    return `${PREFIX}-${raw.slice(0, 4)}-${raw.slice(4)}`;
  }

  function statusUrl(code, base = SITE_URL) {
    return `${base.replace(/\/$/, '')}/cek?kode=${encodeURIComponent(code)}`;
  }

  function stageOf(order) {
    if (!order) return 'antri';
    if (order.status === 'Selesai') return 'selesai';
    if (order.status === 'Batal') return 'batal';
    return WORK_STAGES.includes(order.stage) ? order.stage : 'antri';
  }

  function isValidStage(stage) {
    return WORK_STAGES.includes(stage);
  }

  function workLabel(unit) {
    return unit === 'robotika' ? 'Sedang disiapkan' : 'Sedang dicetak';
  }

  function stageLabel(stage, unit) {
    return {
      antri: 'Dalam antrean',
      dikerjakan: workLabel(unit),
      siap: 'Siap diambil',
      dikirim: 'Dalam pengiriman',
      selesai: 'Selesai',
      batal: 'Dibatalkan',
    }[stage] || 'Dalam antrean';
  }

  // Empat langkah linimasa. Langkah ke-3 berganti label antara "siap diambil" dan "dikirim".
  function steps(stage, unit) {
    const rank = { antri: 0, dikerjakan: 1, siap: 2, dikirim: 2, selesai: 3 }[stage] ?? 0;
    const third = stage === 'dikirim' ? 'Dalam pengiriman' : 'Siap diambil / dikirim';
    return [
      { id: 'antri', label: 'Pesanan diterima' },
      { id: 'dikerjakan', label: workLabel(unit) },
      { id: 'siap', label: third },
      { id: 'selesai', label: 'Selesai' },
    ].map((step, index) => ({ ...step, done: index < rank || stage === 'selesai', current: index === rank && stage !== 'selesai' }));
  }

  // "Budi Santoso" → "B*** S***". Pelanggan cukup mengenali, orang lain tidak dapat nama lengkap.
  function maskName(name) {
    const words = String(name || '').trim().split(/\s+/).filter(Boolean).slice(0, 3);
    if (!words.length) return 'Pelanggan';
    return words.map((word) => `${word[0].toUpperCase()}***`).join(' ');
  }

  const UNIT_LABELS = { '3d-print': 'Jasa cetak 3D & gantungan kunci', robotika: 'Komponen robotika' };

  // Hanya bidang yang aman dilihat siapa pun yang memegang kode: tanpa HPP, catatan internal, bukti bayar, atau nama lengkap.
  function publicView(order) {
    const stage = stageOf(order);
    const cancelled = stage === 'batal';
    const bill = cancelled ? 0 : Math.max(0, Number(order.effectiveBill ?? order.netBill) || 0);
    const paid = Math.max(0, Number(order.netPaid) || 0);
    const remaining = cancelled ? 0 : Math.max(0, Number(order.remainingBill ?? bill - paid) || 0);
    const items = Array.isArray(order.items) && order.items.length
      ? order.items.map((it) => ({ name: String(it.productName || 'Pesanan'), quantity: Number(it.quantity) || 1, unit: String(it.unit || 'pcs') }))
      : [{ name: String(order.productName || 'Pesanan'), quantity: Number(order.quantity) || 1, unit: 'pcs' }];
    return {
      code: order.trackingCode,
      unit: UNIT_LABELS[order.unit] || 'Cetakin',
      customer: maskName(order.customer),
      date: order.date || '',
      completedDate: stage === 'selesai' ? order.completedDate || '' : '',
      stageUpdatedAt: order.stageUpdatedAt || '',
      stage,
      stageLabel: stageLabel(stage, order.unit),
      steps: cancelled ? [] : steps(stage, order.unit),
      items,
      payment: {
        status: cancelled ? 'cancelled' : remaining <= 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
        total: bill,
        remaining,
      },
    };
  }

  // Nomor WhatsApp pelanggan → format internasional tanpa "+" (6281234567890). '' = kosong, null = tidak valid.
  function normalizePhone(value) {
    let digits = String(value ?? '').replace(/[^\d]/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
    else if (digits.startsWith('8')) digits = `62${digits}`;
    return /^\d{9,15}$/.test(digits) ? digits : null;
  }

  const rupiah = (amount) => `Rp${new Intl.NumberFormat('id-ID').format(Math.round(Number(amount) || 0))}`;

  // Pesan WhatsApp untuk pelanggan: tahap pengerjaan, link cek status, dan sisa tagihan bila ada.
  function whatsappText(order) {
    const stage = stageOf(order);
    const lines = [`Halo Kak ${String(order.customer || '').trim() || 'pelanggan'}, ini dari Cetakin.`, '', `Pesanan: ${order.productName || '-'}`, `Status: ${stageLabel(stage, order.unit)}`];
    if (order.trackingCode) lines.push(`Cek status kapan saja: ${statusUrl(order.trackingCode)}`);
    const remaining = Number(order.remainingBill) || 0;
    if (order.status !== 'Batal' && remaining > 0) lines.push('', `Sisa tagihan: ${rupiah(remaining)}`);
    lines.push('', 'Terima kasih!');
    return lines.join('\n');
  }
  function whatsappUrl(order) {
    const phone = normalizePhone(order.customerPhone);
    return `https://wa.me/${phone || ''}?text=${encodeURIComponent(whatsappText(order))}`;
  }

  return { ALPHABET, CODE_LENGTH, WORK_STAGES, SITE_URL, generateCode, assignCodes, newCode, normalizeCode, statusUrl, stageOf, isValidStage, stageLabel, steps, maskName, publicView, normalizePhone, whatsappText, whatsappUrl };
});
