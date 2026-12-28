'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Script } = require('node:vm');

const adminPath = path.join(__dirname, '../admin.js');
const adminSource = fs.readFileSync(adminPath, 'utf8');

test('Entire admin browser script compiles before any login handler can run', () => {
  assert.doesNotThrow(() => new Script(adminSource, { filename: adminPath }));
});

test('Browser finance formulas only gain cost settings and presets after loading admin config', () => {
  const browser = {};
  const financePath = path.join(__dirname, '../finance-core.js');
  new Script(fs.readFileSync(financePath, 'utf8'), { filename: financePath }).runInNewContext(browser);
  assert.equal(browser.CetakinFinance.DEFAULT_SETTINGS, null);
  assert.equal(browser.CetakinFinance.ROBOTIKA_PRESETS.length, 0);
  assert.equal(Object.keys(browser.CetakinFinance.CLICKER_PRESETS).length, 0);

  const serverFinance = require('../finance-core.js');
  const hydrated = browser.CetakinFinance.create(serverFinance);
  assert.equal(hydrated.calculateClicker({ buttons: 5, units: 1 }).hppUnit, serverFinance.calculateClicker({ buttons: 5, units: 1 }).hppUnit);
  assert.equal(hydrated.ROBOTIKA_PRESETS.length, serverFinance.ROBOTIKA_PRESETS.length);
});

test('Admin startup installs the login submit handler without a saved session', () => {
  const listeners = new Map();
  const loginForm = {
    addEventListener(event, handler) {
      listeners.set(event, handler);
    }
  };
  const context = {
    document: {
      querySelector(selector) {
        return selector === '#login-form' ? loginForm : null;
      },
      querySelectorAll() {
        return [];
      }
    },
    localStorage: {
      getItem() {
        return null;
      }
    },
    fetch() {
      assert.fail('Opening the login screen must not request authenticated data');
    }
  };

  new Script(adminSource, { filename: adminPath }).runInNewContext(context);

  assert.equal(typeof listeners.get('submit'), 'function');
});

test('3D print calculator shows batch costs and copies the estimated wage to the order form', () => {
  const values = {
    '#cj-name': 'Among Us', '#cj-units': '3', '#cj-layer': '0.16', '#cj-petg': '85.64',
    '#cj-support': '0', '#cj-hours': '5', '#cj-active-hours': '0.5', '#cj-packaging': '0',
    '#cj-other': '1500', '#cj-discount': '0', '#cj-sell-unit': '15000'
  };
  const expectedCosts = {
    '#cj-res-fil': 12846, '#cj-res-elec': 1200, '#cj-res-mach': 11300,
    '#cj-res-labor': 5000, '#cj-res-fail': 3185, '#cj-res-hpp-batch': 35031
  };
  const selectors = [
    ...Object.keys(expectedCosts), '#cj-res-suggested-unit', '#cj-res-batch-total',
    '#cj-res-hpp-unit', '#cj-res-breakeven', '#cj-res-grams', '#cj-res-base-tariff',
    '#cj-res-profit', '#cj-res-margin', '#cj-res-status', '#active-unit-pill',
    '#active-unit-title', '#calc-box-jasa-3d', '#calc-box-clicker', '#calc-box-robotika', '#ord-wage'
  ];
  const elements = new Map(selectors.map((selector) => [selector, {}]));
  for (const [selector, value] of Object.entries(values)) elements.set(selector, { value });

  const listeners = new Map();
  for (const selector of ['#calc-jasa-form', '#cj-save-order-btn']) {
    elements.set(selector, {
      addEventListener(event, handler) { listeners.set(`${selector}:${event}`, handler); }
    });
  }
  new Script(adminSource, { filename: adminPath }).runInNewContext({
    document: {
      querySelector: (selector) => elements.get(selector) ?? null,
      querySelectorAll: () => []
    },
    localStorage: { getItem: () => null },
    window: { CetakinFinance: require('../finance-core.js'), scrollTo() {} }
  });

  listeners.get('#calc-jasa-form:input')();
  const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
  for (const [selector, amount] of Object.entries(expectedCosts)) {
    assert.equal(elements.get(selector).textContent, rupiah.format(amount), selector);
  }

  listeners.get('#cj-save-order-btn:click')();
  assert.equal(Number(elements.get('#ord-wage').value), 5000);
});

test('3D print calculator appends multiple different jobs to the same order without overwriting and accumulates totals and wages', () => {
  const fields = {
    '#cj-name': 'Cetak Ukuran S', '#cj-units': '1', '#cj-layer': '0.20', '#cj-petg': '30',
    '#cj-support': '0', '#cj-hours': '1.5', '#cj-active-hours': '0.2', '#cj-packaging': '700',
    '#cj-other': '0', '#cj-discount': '0', '#cj-sell-unit': '20000',
    '#cc-buttons': '3', '#cc-units': '2', '#cc-petg': '28.5', '#cc-support': '3',
    '#cc-print-hours': '2.1', '#cc-active-hours': '0.1', '#cc-sell-unit': '21000',
    '#ord-netbill': '0', '#ord-hpp': '0', '#ord-qty': '1', '#ord-product-name': '', '#ord-wage': '0'
  };
  const displaySelectors = [
    '#cj-res-fil', '#cj-res-elec', '#cj-res-mach', '#cj-res-labor', '#cj-res-fail', '#cj-res-hpp-batch',
    '#cj-res-suggested-unit', '#cj-res-batch-total', '#cj-res-hpp-unit', '#cj-res-breakeven',
    '#cj-res-grams', '#cj-res-base-tariff', '#cj-res-profit', '#cj-res-margin', '#cj-res-status',
    '#cc-res-suggested', '#cc-res-hpp-unit', '#cc-res-hpp-batch', '#cc-res-profit',
    '#cc-res-switch', '#cc-res-cord', '#cc-res-ring', '#cc-res-pack',
    '#active-unit-pill', '#active-unit-title', '#calc-box-jasa-3d', '#calc-box-clicker', '#calc-box-robotika', '#ord-wage-field'
  ];

  const listeners = new Map();
  const makeEl = (initial = {}) => ({
    ...initial,
    addEventListener(event, handler) {
      listeners.set(`${initial._selector}:${event}`, handler);
    }
  });

  const elements = new Map();
  for (const selector of displaySelectors) elements.set(selector, makeEl({ _selector: selector }));
  for (const [selector, value] of Object.entries(fields)) elements.set(selector, makeEl({ _selector: selector, value }));
  for (const selector of ['#calc-jasa-form', '#calc-clicker-form', '#cj-save-order-btn', '#cc-save-order-btn']) {
    elements.set(selector, makeEl({ _selector: selector }));
  }

  const instrumentedSource = adminSource.replace(
    '  initSession();',
    '  globalThis.calcTest = { state, removeOrderFormItemAt, resetOrderFormItems };\n  initSession();'
  );
  const context = {
    document: {
      querySelector: (selector) => elements.get(selector) ?? null,
      querySelectorAll: () => []
    },
    localStorage: { getItem: () => null },
    window: { CetakinFinance: require('../finance-core.js'), scrollTo() {} }
  };
  new Script(instrumentedSource, { filename: adminPath }).runInNewContext(context);

  const financeCore = require('../finance-core.js');
  const job1 = financeCore.calculateJasaPrint({
    units: 1, layer: '0.20', petgGrams: 30, supportGrams: 0, printHours: 1.5, activeHours: 0.2,
    packagingBatch: 700, otherCost: 0, discountBatch: 0, sellingPriceUnit: 20000
  });

  // 1. Tambahkan jasa ukuran pertama
  listeners.get('#calc-jasa-form:input')();
  listeners.get('#cj-save-order-btn:click')();
  assert.equal(context.calcTest.state.orderFormItems.length, 1);
  assert.match(context.calcTest.state.orderFormItems[0].productName, /Cetak Ukuran S/);
  assert.equal(Number(elements.get('#ord-netbill').value), 20000);
  assert.equal(Number(elements.get('#ord-wage').value), job1.laborBatch);

  // 2. Ubah ke ukuran & berat kedua, lalu klik tambah ke pesanan lagi -> harus menambah, bukan menimpa
  elements.get('#cj-name').value = 'Cetak Ukuran M';
  elements.get('#cj-units').value = '2';
  elements.get('#cj-layer').value = '0.16';
  elements.get('#cj-petg').value = '75';
  elements.get('#cj-hours').value = '4';
  elements.get('#cj-active-hours').value = '0.5';
  elements.get('#cj-sell-unit').value = '35000';
  const job2 = financeCore.calculateJasaPrint({
    units: 2, layer: '0.16', petgGrams: 75, supportGrams: 0, printHours: 4, activeHours: 0.5,
    packagingBatch: 700, otherCost: 0, discountBatch: 0, sellingPriceUnit: 35000
  });
  listeners.get('#calc-jasa-form:input')();
  listeners.get('#cj-save-order-btn:click')();

  // 3. Ubah ke ukuran & berat ketiga, lalu klik tambah ke pesanan lagi
  elements.get('#cj-name').value = 'Cetak Ukuran L';
  elements.get('#cj-units').value = '1';
  elements.get('#cj-layer').value = '0.28';
  elements.get('#cj-petg').value = '140';
  elements.get('#cj-hours').value = '5.5';
  elements.get('#cj-active-hours').value = '0.8';
  elements.get('#cj-sell-unit').value = '65000';
  const job3 = financeCore.calculateJasaPrint({
    units: 1, layer: '0.28', petgGrams: 140, supportGrams: 0, printHours: 5.5, activeHours: 0.8,
    packagingBatch: 700, otherCost: 0, discountBatch: 0, sellingPriceUnit: 65000
  });
  listeners.get('#calc-jasa-form:input')();
  listeners.get('#cj-save-order-btn:click')();

  assert.equal(context.calcTest.state.orderFormItems.length, 3);
  assert.match(context.calcTest.state.orderFormItems[0].productName, /Cetak Ukuran S/);
  assert.match(context.calcTest.state.orderFormItems[1].productName, /Cetak Ukuran M/);
  assert.match(context.calcTest.state.orderFormItems[2].productName, /Cetak Ukuran L/);
  assert.equal(Number(elements.get('#ord-qty').value), 1 + 2 + 1);
  assert.equal(Number(elements.get('#ord-netbill').value), 20000 + (2 * 35000) + 65000);
  assert.equal(Number(elements.get('#ord-wage').value), job1.laborBatch + job2.laborBatch + job3.laborBatch);

  // 4. Hapus item kedua -> hanya item #2 terhapus dan upah berkurang tepat sebesar upah item #2
  context.calcTest.removeOrderFormItemAt(1);
  assert.equal(context.calcTest.state.orderFormItems.length, 2);
  assert.match(context.calcTest.state.orderFormItems[0].productName, /Cetak Ukuran S/);
  assert.match(context.calcTest.state.orderFormItems[1].productName, /Cetak Ukuran L/);
  assert.equal(Number(elements.get('#ord-netbill').value), 20000 + 65000);
  assert.equal(Number(elements.get('#ord-wage').value), job1.laborBatch + job3.laborBatch);

  // 5. Tambah Clicker di divisi 3D Print yang sama -> ikut menambah ke daftar, tidak menimpa
  listeners.get('#calc-clicker-form:input')();
  listeners.get('#cc-save-order-btn:click')();
  assert.equal(context.calcTest.state.orderFormItems.length, 3);
  assert.match(context.calcTest.state.orderFormItems[2].productName, /Clicker Custom 3 Tombol/);

  // 6. Reset form mengosongkan daftar dan mengembalikan upah ke 0
  context.calcTest.resetOrderFormItems();
  assert.equal(context.calcTest.state.orderFormItems.length, 1);
  assert.equal(context.calcTest.state.orderFormItems[0].productName, '');
  assert.equal(Number(elements.get('#ord-wage').value), 0);
});
