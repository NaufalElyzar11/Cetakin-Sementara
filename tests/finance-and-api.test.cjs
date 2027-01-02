'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const finance = require('../finance-core.js');
const catalogCore = require('../catalog-core.js');
const { server } = require('../server.js');

test('Kalkulator HPP Jasa 3D Print sesuai dengan baseline Excel (Bracket 4 pcs, 180g+20g, 6 jam, layer 0.20mm)', () => {
  const res = finance.calculateJasaPrint({
    units: 4,
    petgGrams: 180,
    supportGrams: 20,
    printHours: 6,
    activeHours: 1.5,
    otherCost: 3000,
    discountBatch: 0,
    layer: 0.20,
    sellingPriceUnit: 30000
  });

  assert.equal(res.billableGrams, 200);
  assert.equal(res.baseRatePerGram, 600);
  assert.equal(res.baseTariffBatch, 120000);
  assert.equal(res.suggestedPriceUnit, 30000);
  assert.equal(res.hppBatch, 72380);
  assert.equal(res.hppUnit, 18095);
  assert.equal(res.actualProfitBatch, 47620);
  assert.equal(res.tariffStatus, 'Memenuhi target');

  const dino = finance.calculateJasaPrint({
    units: 1,
    petgGrams: 12,
    supportGrams: 0,
    printHours: 0.75,
    activeHours: 0.1,
    packagingBatch: 0,
    otherCost: 0,
    discountBatch: 0,
    layer: 0.20,
    sellingPriceUnit: 12000
  });
  assert.equal(dino.hppBatch, 5143);
  assert.equal(dino.suggestedPriceUnit, 10000);
});

test('Kalkulator HPP Clicker 5 Tombol (termasuk opsi charm Seri Cafe) & Robotika menghasilkan HPP dan Harga Saran valid', () => {
  const clicker = finance.calculateClicker({
    buttons: 5,
    units: 1
  });
  assert.equal(clicker.activeSellingUnit, 36000);
  assert.ok(clicker.hppUnit > 25000 && clicker.hppUnit < 31000);
  assert.ok(clicker.profitUnit > 5000);

  const withCharms = finance.calculateClicker({
    buttons: 4,
    units: 1,
    charms: ['charm-cokelat', 'charm-beruang']
  });
  assert.equal(withCharms.charmSellingUnit, 13000);
  assert.equal(withCharms.activeSellingUnit, 43000);
  assert.equal(withCharms.charmHardwareCostUnit, 1000);
  assert.ok(withCharms.hppUnit > finance.calculateClicker({ buttons: 4, units: 1 }).hppUnit + 6000);
  assert.ok(withCharms.profitUnit > 10000);

  const robo = finance.calculateRobotikaItem({
    units: 10,
    buyPriceUnit: 48000,
    shippingAllocationUnit: 2500,
    packagingUnit: 1000,
    targetMargin: 0.30
  });
  assert.equal(robo.hppUnit, 51500);
  assert.equal(robo.hppBatch, 515000);
  assert.ok(robo.suggestedPriceUnit >= 73500);

  // Verifikasi 94 Preset Ter-Audit Robotika
  assert.equal(finance.ROBOTIKA_PRESETS.length, 94);

  // 1. Uno R3 (O18/O06)
  const uno = finance.calculateRobotikaItem({ presetSku: 'UNO' });
  assert.equal(uno.buyPriceUnit, 51819);
  assert.equal(uno.shippingAllocationUnit, 8694);
  assert.equal(uno.packagingUnit, 200);
  assert.equal(uno.fullCostUnit, 60713);
  assert.equal(uno.suggestedPriceUnit, 80000);
  assert.equal(uno.costStatus, 'MENUTUP + SURPLUS');

  // 2. ESP32 (O16)
  const esp = finance.calculateRobotikaItem({ presetSku: 'ESP' });
  assert.equal(esp.buyPriceUnit, 65000);
  assert.equal(esp.shippingAllocationUnit, 8808);
  assert.equal(esp.fullCostUnit, 74008);
  assert.equal(esp.suggestedPriceUnit, 93550);

  // 3. SP20 (Spacer 20mm flagged 'BELUM MENUTUP')
  const sp20 = finance.calculateRobotikaItem({ presetSku: 'SP20', sellingPriceUnit: 2050 });
  assert.equal(sp20.buyPriceUnit, 2937);
  assert.equal(sp20.fullCostUnit, 3137);
  assert.equal(sp20.costStatus, 'BELUM MENUTUP');
  assert.ok(sp20.profitBatch < 0);
});

test('Kode Talangan Gabungan TL-3D membagi cicilan secara proporsional ke Mesin (~86.5%) dan Modal (~13.5%)', () => {
  const fakeDb = {
    settings: {
      ...finance.DEFAULT_SETTINGS,
      openingAdvances3D: [
        { code: 'TL-MESIN', owner: 'Teman', amount: 6383500, note: 'Mesin' },
        { code: 'TL-MODAL', owner: 'Saya', amount: 1000000, note: 'Modal' }
      ]
    },
    orders: [],
    mutations: [
      {
        id: 'TRX-TEST-01',
        unit: '3d-print',
        date: '2026-10-20',
        type: 'Cicilan talangan',
        amount: 738350,
        advanceCode: 'TL-3D',
        fromAccount: 'Bank usaha',
        toAccount: 'Saya'
      }
    ],
    wages: [],
    allocations: []
  };

  const summary = finance.computeUnitSummary(fakeDb, '3d-print');
  const mesin = summary.advances.find((a) => a.code === 'TL-MESIN');
  const modal = summary.advances.find((a) => a.code === 'TL-MODAL');

  assert.equal(mesin.repaid, 638350);
  assert.equal(modal.repaid, 100000);
  assert.equal(mesin.remaining, 6383500 - 638350);
  assert.equal(modal.remaining, 1000000 - 100000);
  assert.ok(mesin.repaid > modal.repaid * 6, 'Porsi cicilan mesin harus ~6x lebih besar dari modal');
});

test('QRIS langsung cair ke Bank usaha (kas cair) tanpa tertahan di Merchant atau mutasi pencairan manual', () => {
  const fakeDb = {
    settings: {
      ...finance.DEFAULT_SETTINGS,
      minCashReserve3D: 0,
      minCashReserveRobo: 0,
      openingBalances3D: { Merchant: 2500, 'Bank usaha': 10000, 'Kas tunai': 5000 },
      openingBalancesRobo: { Merchant: 0, 'Bank usaha': 0, 'Kas tunai': 0 }
    },
    orders: [
      { id: 'ORD-3D-101', unit: '3d-print', date: '2026-12-20', completedDate: '2026-12-20', customer: 'Ani', productName: 'Cetak A', quantity: 1, netBill: 60000, initialHpp: 25000, wageInHpp: 0, status: 'Selesai' },
      { id: 'ORD-ROBO-101', unit: 'robotika', date: '2026-12-20', completedDate: '2026-12-20', customer: 'Budi', productName: 'ESP32', quantity: 1, netBill: 90000, initialHpp: 60000, wageInHpp: 0, status: 'Selesai' }
    ],
    mutations: [
      // Pembayaran baru QRIS langsung masuk Bank usaha dengan paymentMethod: 'QRIS'
      { id: 'TRX-3D-1', unit: '3d-print', date: '2026-12-20', type: 'Pembayaran pelanggan', orderId: 'ORD-3D-101', fromAccount: 'Pelanggan', toAccount: 'Bank usaha', paymentMethod: 'QRIS', amount: 60000 },
      // Pembayaran historis lama yang masih tercatat ke Merchant
      { id: 'TRX-ROBO-1', unit: 'robotika', date: '2026-12-20', type: 'Pembayaran pelanggan', orderId: 'ORD-ROBO-101', fromAccount: 'Pelanggan', toAccount: 'Merchant', amount: 90000 },
      // Mutasi pencairan manual historis lama (Merchant -> Bank usaha) tidak boleh menggandakan saldo
      { id: 'TRX-ROBO-OLD-PAYOUT', unit: 'robotika', date: '2026-12-21', type: 'Transfer internal', orderId: '', fromAccount: 'Merchant', toAccount: 'Bank usaha', amount: 40000 }
    ],
    wages: [],
    allocations: []
  };

  const sum3D = finance.computeUnitSummary(fakeDb, '3d-print');
  const sumRobo = finance.computeUnitSummary(fakeDb, 'robotika');
  const shared = finance.computeSharedQrisReconciliation(fakeDb);

  // Tidak ada akun penampung Merchant lagi
  assert.equal(sum3D.accountBalances['Merchant'], undefined);
  assert.equal(sumRobo.accountBalances['Merchant'], undefined);
  assert.equal(sum3D.merchantCash, 0);
  assert.equal(sumRobo.merchantCash, 0);

  // Saldo opening Merchant (2500) + Bank usaha (10000) + pemasukan QRIS (60000) langsung masuk Bank usaha
  assert.equal(sum3D.accountBalances['Bank usaha'].opening, 12500);
  assert.equal(sum3D.accountBalances['Bank usaha'].inflow, 60000);
  assert.equal(sum3D.accountBalances['Bank usaha'].balance, 72500);
  assert.equal(sum3D.liquidCash, 77500);
  assert.equal(sum3D.freeCashForAllocation, 77500);

  // Unit robotika: pembayaran lama ke Merchant (90000) langsung cair ke Bank usaha; mutasi transfer lama 40000 tidak menggandakan arus kas
  assert.equal(sumRobo.accountBalances['Bank usaha'].inflow, 90000);
  assert.equal(sumRobo.accountBalances['Bank usaha'].outflow, 0);
  assert.equal(sumRobo.accountBalances['Bank usaha'].balance, 90000);
  assert.equal(sumRobo.liquidCash, 90000);
  assert.equal(sumRobo.freeCashForAllocation, 90000);

  // Rekap 1 QRIS Bersama tetap memisahkan porsi 3D Print vs Robotika tanpa menahan saldo di Merchant
  assert.equal(shared.autoSettled, true);
  assert.equal(shared.totalMerchantBalance, 0);
  assert.equal(shared.unit3D.balance, 62500);
  assert.equal(shared.unitRobotika.balance, 90000);
  assert.equal(shared.totalQrisInflow, 152500);
});

test('API Server: Role Guard, CRUD Katalog, Keuangan 2 Divisi, dan Rekonsiliasi 1 QRIS Bersama', async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Cek Katalog Publik CSV
    const pubCsvRes = await fetch(`${base}/api/catalog?format=csv`);
    assert.equal(pubCsvRes.status, 200);
    const csvText = await pubCsvRes.text();
    assert.ok(csvText.includes('id,type,name,category'));
    assert.ok(!csvText.includes('cost_price')); // HPP tidak boleh bocor ke publik
    const publicCatalog = await (await fetch(`${base}/api/catalog`)).json();
    assert.ok(publicCatalog.products.length > 0);
    const publicFields = new Set('id type name category origin price stock unit image_url description material dimensions weight_grams active featured updated_at group'.split(' '));
    for (const product of publicCatalog.products) {
      assert.ok(Object.keys(product).every((key) => publicFields.has(key)));
      assert.equal(product.active, true);
    }
    assert.equal((await fetch(`${base}/api/finance/dashboard?calculator=1`)).status, 401);

    // 2. Login sebagai Super Owner, Admin 3D, dan Admin Robotika
    const login = async (username, password) => {
      const r = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      return r.json();
    };

    const ownerAuth = await login('owner', 'cetakin123');
    const admin3dAuth = await login('admin3d', 'print123');
    const adminRoboAuth = await login('adminrobo', 'robo123');

    assert.equal(ownerAuth.ok, true);
    assert.equal(admin3dAuth.ok, true);
    assert.equal(adminRoboAuth.ok, true);

    // 3. Cek pembatasan Role pada Dashboard Keuangan
    const dash3D = await (await fetch(`${base}/api/finance/dashboard?calculator=1`, {
      headers: { Authorization: `Bearer ${admin3dAuth.token}` }
    })).json();
    assert.ok(dash3D.units['3d-print']);
    assert.equal(dash3D.units['robotika'], undefined); // Admin 3D tidak boleh melihat keuangan Robotika
    assert.deepEqual(dash3D.calculatorConfig.ROBOTIKA_PRESETS, []);

    const dashRobo = await (await fetch(`${base}/api/finance/dashboard?calculator=1`, {
      headers: { Authorization: `Bearer ${adminRoboAuth.token}` }
    })).json();
    assert.ok(dashRobo.units['robotika']);
    assert.equal(dashRobo.units['3d-print'], undefined); // Admin Robotika tidak boleh melihat keuangan 3D Print
    assert.equal(dashRobo.calculatorConfig.ROBOTIKA_PRESETS.length, finance.ROBOTIKA_PRESETS.length);

    const dashOwner = await (await fetch(`${base}/api/finance/dashboard`, {
      headers: { Authorization: `Bearer ${ownerAuth.token}` }
    })).json();
    assert.ok(dashOwner.units['3d-print']);
    assert.ok(dashOwner.units['robotika']);
    assert.ok(dashOwner.sharedQris);
    assert.equal(dashOwner.sharedQris.autoSettled, true);
    assert.equal(dashOwner.sharedQris.totalMerchantBalance, 0);
    assert.ok(dashOwner.units['3d-print'].accountBalances['Bank usaha'].balance >= 2500);
    assert.equal(dashOwner.units['3d-print'].accountBalances['Merchant'], undefined);

    // Endpoint pencairan QRIS manual menolak karena QRIS sudah otomatis langsung cair ke kas usaha
    const manualPayoutRes = await fetch(`${base}/api/finance/qris-payout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerAuth.token}`
      },
      body: JSON.stringify({ amount3D: 10000 })
    });
    assert.equal(manualPayoutRes.status, 400);

    // 4. Cek pembatasan Role pada CRUD Katalog
    const forbiddenCreate = await fetch(`${base}/api/admin/catalog`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${admin3dAuth.token}`
      },
      body: JSON.stringify({
        id: 'test-forbidden-robo',
        type: 'robotika',
        name: 'Sensor Test',
        category: 'Sensor',
        price: 15000,
        stock: 5
      })
    });
    assert.equal(forbiddenCreate.status, 403); // Admin 3D ditolak membuat item Robotika

    // 5. Admin Robotika membuat / mengupdate katalog dengan harga / HPP tidak genap (cth: 15431)
    const testId1 = 'test-robo-exact-' + Date.now();
    const testId2 = 'test-robo-servo-' + Date.now();

    const nonRoundCatalogRes = await fetch(`${base}/api/admin/catalog`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminRoboAuth.token}`
      },
      body: JSON.stringify({
        id: testId1,
        type: 'robotika',
        name: 'Sensor Suhu DS18B20 Presisi',
        category: 'Sensor',
        price: 24789,
        cost_price: 15431,
        stock: 20
      })
    });
    assert.equal(nonRoundCatalogRes.status, 201);
    const nonRoundCat = await nonRoundCatalogRes.json();
    assert.equal(nonRoundCat.product.cost_price, 15431);
    assert.equal(nonRoundCat.product.price, 24789);

    const invalidUpdate = await fetch(`${base}/api/admin/catalog/${testId1}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminRoboAuth.token}` },
      body: JSON.stringify({ category: '  ' })
    });
    assert.equal(invalidUpdate.status, 400);
    const currentCatalog = await (await fetch(`${base}/api/catalog`)).json();
    assert.equal(currentCatalog.products.find((product) => product.id === testId1).category, 'Sensor');

    // Buat item kedua untuk tes multi-item order
    const catItem2Res = await fetch(`${base}/api/admin/catalog`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminRoboAuth.token}`
      },
      body: JSON.stringify({
        id: testId2,
        type: 'robotika',
        name: 'Micro Servo SG90 Metal',
        category: 'Motor & Servo',
        price: 35000,
        cost_price: 22000,
        stock: 15
      })
    });
    assert.equal(catItem2Res.status, 201);

    // 6. Admin Robotika menginput pesanan multi-item sekaligus dalam 1 nota
    const multiOrderRes = await fetch(`${base}/api/finance/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminRoboAuth.token}`
      },
      body: JSON.stringify({
        unit: 'robotika',
        date: '2026-10-25',
        customer: 'Pak Hendra (Laboratorium IoT)',
        items: [
          {
            productId: testId1,
            productName: 'Sensor Suhu DS18B20 Presisi',
            quantity: 3,
            price: 24789,
            hpp: 15431
          },
          {
            productId: testId2,
            productName: 'Micro Servo SG90 Metal',
            quantity: 2,
            price: 35000,
            hpp: 22000
          }
        ],
        netBill: (3 * 24789) + (2 * 35000), // 74367 + 70000 = 144367
        initialHpp: (3 * 15431) + (2 * 22000), // 46293 + 44000 = 90293
        status: 'Selesai',
        deductStock: true,
        autoRecordPayment: true,
        paymentAccount: 'QRIS',
        paidAmount: 144367
      })
    });

    assert.equal(multiOrderRes.status, 201);
    const multiOrderData = await multiOrderRes.json();
    assert.equal(multiOrderData.ok, true);
    assert.equal(multiOrderData.order.items.length, 2);
    assert.equal(multiOrderData.order.quantity, 5); // 3 + 2
    assert.equal(multiOrderData.order.netBill, 144367);
    assert.equal(multiOrderData.order.initialHpp, 90293);

    // Pembayaran QRIS langsung tercatat masuk Bank usaha (kas cair) tanpa perlu mutasi pencairan
    const roboDashAfterPay = await (await fetch(`${base}/api/finance/dashboard`, {
      headers: { Authorization: `Bearer ${adminRoboAuth.token}` }
    })).json();
    const orderPayMut = (roboDashAfterPay.units.robotika.mutations || []).find((m) => m.orderId === multiOrderData.order.id);
    assert.ok(orderPayMut);
    assert.equal(orderPayMut.toAccount, 'Bank usaha');
    assert.equal(orderPayMut.paymentMethod, 'QRIS');
    assert.ok(roboDashAfterPay.units.robotika.liquidCash >= 144367);

    // Verifikasi stok katalog terpotong otomatis untuk SEMUA barang dalam order
    const catCheck1 = await (await fetch(`${base}/api/admin/catalog`, {
      headers: { Authorization: `Bearer ${adminRoboAuth.token}` }
    })).json();
    const item1 = catCheck1.products.find((p) => p.id === testId1);
    const item2 = catCheck1.products.find((p) => p.id === testId2);
    assert.equal(item1.stock, 20 - 3); // 17
    assert.equal(item2.stock, 15 - 2); // 13

    // 7. Produk kabel per meter dengan stok & penjualan desimal (mis. 1.5 m, 0.5 m, 0.3 m)
    const cableId = 'test-robo-kabel-' + Date.now();
    const createCableRes = await fetch(`${base}/api/admin/catalog`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminRoboAuth.token}`
      },
      body: JSON.stringify({
        id: cableId,
        type: 'robotika',
        name: 'Kabel AWG 22 Merah',
        category: 'Kabel',
        price: 5000,
        cost_price: 2750,
        unit: 'm',
        stock: 10.5
      })
    });
    assert.equal(createCableRes.status, 201);
    const createdCable = await createCableRes.json();
    assert.equal(createdCable.product.unit, 'm');
    assert.equal(createdCable.product.stock, 10.5);

    // Pastikan /api/catalog?format=csv dapat diparse bersih oleh catalog-core.js dengan stok desimal
    const csvWithCable = await (await fetch(`${base}/api/catalog?format=csv`)).text();
    const parsedPublic = catalogCore.productsFromCSV(csvWithCable);
    const publicCable = parsedPublic.find((p) => p.id === cableId);
    assert.ok(publicCable);
    assert.equal(publicCable.unit, 'm');
    assert.equal(publicCable.stock, 10.5);

    // Pesanan 1.5 meter kabel -> stok berkurang 10.5 - 1.5 = 9
    const cableOrderRes = await fetch(`${base}/api/finance/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminRoboAuth.token}`
      },
      body: JSON.stringify({
        unit: 'robotika',
        date: '2026-12-04',
        customer: 'Pembeli Kabel',
        items: [
          {
            productId: cableId,
            productName: 'Kabel AWG 22 Merah',
            quantity: 1.5,
            unit: 'm',
            price: 5000,
            hpp: 2750
          }
        ],
        netBill: 7500,
        initialHpp: 4125,
        status: 'Selesai',
        deductStock: true,
        autoRecordPayment: false
      })
    });
    assert.equal(cableOrderRes.status, 201);
    const cableOrderData = await cableOrderRes.json();
    assert.equal(cableOrderData.order.quantity, 1.5);
    assert.equal(cableOrderData.order.items[0].quantity, 1.5);
    assert.equal(cableOrderData.order.items[0].unit, 'm');
    assert.match(cableOrderData.order.productName, /1,5 m/);

    // Pesanan kedua 0.3 meter -> stok berkurang 9 - 0.3 = 8.7 (tanpa floating-point drift)
    const cableOrder2Res = await fetch(`${base}/api/finance/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminRoboAuth.token}`
      },
      body: JSON.stringify({
        unit: 'robotika',
        date: '2026-12-04',
        customer: 'Pembeli Kabel 2',
        items: [
          {
            productId: cableId,
            productName: 'Kabel AWG 22 Merah',
            quantity: 0.3,
            unit: 'm',
            price: 5000,
            hpp: 2750
          }
        ],
        netBill: 1500,
        initialHpp: 825,
        status: 'Selesai',
        deductStock: true,
        autoRecordPayment: false
      })
    });
    assert.equal(cableOrder2Res.status, 201);
    const cableOrder2Data = await cableOrder2Res.json();

    const catAfterCable = await (await fetch(`${base}/api/admin/catalog`, {
      headers: { Authorization: `Bearer ${adminRoboAuth.token}` }
    })).json();
    const updatedCable = catAfterCable.products.find((p) => p.id === cableId);
    assert.equal(updatedCable.stock, 8.7);

    // Update stok memakai format koma Indonesia ('12,5') tetap tersimpan 12.5
    const commaUpdateRes = await fetch(`${base}/api/admin/catalog/${encodeURIComponent(cableId)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminRoboAuth.token}`
      },
      body: JSON.stringify({ stock: '12,5' })
    });
    assert.equal(commaUpdateRes.status, 200);
    assert.equal((await commaUpdateRes.json()).product.stock, 12.5);

    // Bersihkan data tes kabel agar idempotent
    for (const ordId of [cableOrderData?.order?.id, cableOrder2Data?.order?.id]) {
      if (ordId) {
        await fetch(`${base}/api/finance/orders/${encodeURIComponent(ordId)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminRoboAuth.token}` }
        });
      }
    }
    await fetch(`${base}/api/admin/catalog/${encodeURIComponent(cableId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminRoboAuth.token}` }
    });

    // Bersihkan data tes agar idempotent
    if (multiOrderData?.order?.id) {
      const roboDashCheck = await (await fetch(`${base}/api/finance/dashboard`, {
        headers: { Authorization: `Bearer ${adminRoboAuth.token}` }
      })).json();
      const relatedMuts = (roboDashCheck.units.robotika.mutations || []).filter((m) => m.orderId === multiOrderData.order.id);
      for (const m of relatedMuts) {
        await fetch(`${base}/api/finance/mutations/${encodeURIComponent(m.id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminRoboAuth.token}` }
        });
      }
      await fetch(`${base}/api/finance/orders/${encodeURIComponent(multiOrderData.order.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminRoboAuth.token}` }
      });
    }
    await fetch(`${base}/api/admin/catalog/${encodeURIComponent(testId1)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminRoboAuth.token}` }
    });
    await fetch(`${base}/api/admin/catalog/${encodeURIComponent(testId2)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminRoboAuth.token}` }
    });

  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
